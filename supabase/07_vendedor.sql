-- =====================================================================
--  Migración 07 — Rol "Vendedor/a", solicitudes de cambio de precio y
--  control por persona (anti-fraude)
--  · Vendedor: ve pedidos y los marca pagados/entregados, ve comprobantes,
--    carga consumos del club, valida vouchers y pide cambios de precio.
--    No modifica, borra ni anula nada, y no ve datos de campañas.
--  · Los cambios de precio los aprueban encargados y super admin (nadie aprueba
--    su propia solicitud). Todo cambio de precio queda en un historial.
--  · Nadie puede cargarse puntos ni aplicarse un voucher a sí mismo.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Requiere 04, 05 y 06. Se puede repetir. No borra datos.
-- =====================================================================

-- 12.1 Rol nuevo
alter table public.profiles drop constraint if exists profiles_rol_check;
alter table public.profiles add constraint profiles_rol_check
  check (rol in ('cliente','vendedor','encargado','superadmin'));

create or replace function public.es_vendedor()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() = 'vendedor', false)
$$;
-- Personal de la estación: vendedor, encargado o super admin
create or replace function public.es_personal()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() in ('vendedor','encargado','superadmin'), false)
$$;
create or replace function public.club_exigir_venta()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_personal() then raise exception 'No tienes permiso para realizar esta acción.'; end if;
end $$;

-- 12.2 Lo que el vendedor puede VER (nunca escribir directo)
drop policy if exists pedidos_leer on public.pedidos;
create policy pedidos_leer on public.pedidos for select
  using (user_id = auth.uid() or public.es_personal());

drop policy if exists comprobantes_leer on public.comprobantes;
create policy comprobantes_leer on public.comprobantes for select
  using (user_id = auth.uid() or public.es_personal());

drop policy if exists comprobantes_ver on storage.objects;
create policy comprobantes_ver on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.es_personal()));

-- Nombre y correo solo de quienes hicieron un pedido o enviaron un comprobante (para atenderlos).
drop policy if exists profiles_leer on public.profiles;
create policy profiles_leer on public.profiles for select
  using (id = auth.uid() or public.es_staff()
         or (public.es_vendedor() and (exists (select 1 from public.pedidos p where p.user_id = profiles.id)
                                    or exists (select 1 from public.comprobantes c where c.user_id = profiles.id))));

-- 12.3 Estado de los pedidos: quién y cuándo lo cambió
alter table public.pedidos add column if not exists estado_por uuid references public.profiles(id) on delete set null;
alter table public.pedidos add column if not exists estado_at  timestamptz;
create or replace function public.pedido_marcar_estado()
returns trigger language plpgsql as $$
begin
  if new.estado is distinct from old.estado then new.estado_por := auth.uid(); new.estado_at := now(); end if;
  return new;
end $$;
drop trigger if exists pedidos_estado on public.pedidos;
create trigger pedidos_estado before update on public.pedidos
  for each row execute function public.pedido_marcar_estado();

-- Vendedor y encargado: solo avanzan el pedido (pendiente → pagado → entregado).
-- El super admin puede poner cualquier estado (también cancelar).
create or replace function public.pedido_cambiar_estado(p_id bigint, p_estado text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.pedidos;
begin
  perform public.club_exigir_venta();
  select * into v from public.pedidos where id = p_id for update;
  if v.id is null then raise exception 'No existe ese pedido.'; end if;
  if p_estado not in ('pendiente','pagado','entregado','cancelado') then raise exception 'Estado inválido.'; end if;
  if p_estado = v.estado then return jsonb_build_object('id', v.id, 'estado', v.estado); end if;
  if not public.es_admin() and not ((v.estado = 'pendiente' and p_estado in ('pagado','entregado'))
                                  or (v.estado = 'pagado' and p_estado = 'entregado')) then
    raise exception 'Solo puedes marcar el pedido como pagado o entregado (ahora está %). Para otros cambios, pide ayuda a un super admin.', v.estado;
  end if;
  update public.pedidos set estado = p_estado where id = p_id;
  return jsonb_build_object('id', v.id, 'estado', p_estado);
end $$;

-- 12.4 Club: el vendedor carga consumos y valida vouchers (no anula, no ve reglas ni reportes)
create or replace function public.club_buscar_socios(p_texto text default null)
returns table (user_id uuid, numero text, dni text, nombre text, email text, saldo int, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_t text := trim(coalesce(p_texto, ''));
begin
  perform public.club_exigir_venta();
  return query
    select s.user_id, s.numero, s.dni, p.nombre,
           case when public.es_staff() then p.email end,     -- el vendedor no ve el correo
           public.club_saldo_de(s.user_id), s.created_at
    from public.club_socios s join public.profiles p on p.id = s.user_id
    where v_t = ''
       or upper(s.numero) = upper(v_t)
       or s.dni = regexp_replace(v_t, '\D', '', 'g')
       or p.nombre ilike '%' || v_t || '%'
       or p.email  ilike '%' || v_t || '%'
    order by s.created_at desc
    limit 50;
end $$;

create or replace function public.club_registrar_consumo(
  p_socio text, p_producto text, p_monto numeric, p_ticket text, p_fecha date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_s public.club_socios;
  v_ppm int;
  v_cfg public.club_config;
  v_fecha date := coalesce(p_fecha, public.hoy_ar());
  v_puntos int;
  v_id bigint;
begin
  perform public.club_exigir_venta();
  v_s := public.club_socio_por(p_socio);
  if v_s.user_id is null then raise exception 'No encontramos un socio con ese número o DNI.'; end if;
  if v_s.user_id = auth.uid() then raise exception 'No puedes cargar puntos a tu propia tarjeta: pide a un compañero que lo haga.'; end if;
  select * into v_cfg from public.club_config where id = 1;
  select puntos_por_mil into v_ppm from public.club_productos where codigo = p_producto and activo;
  if v_ppm is null then raise exception 'Elige un producto válido.'; end if;
  if p_monto is null or p_monto <= 0 or p_monto > 10000000 then raise exception 'Ingresa un monto válido.'; end if;
  if length(public.club_norm_ticket(p_ticket)) < 3 then raise exception 'Ingresa el número de ticket.'; end if;
  if v_fecha > public.hoy_ar() or v_fecha < public.hoy_ar() - v_cfg.dias_ticket then
    raise exception 'La fecha del ticket debe ser de los últimos % días.', v_cfg.dias_ticket;
  end if;

  v_puntos := floor(p_monto / 1000)::int * v_ppm;
  insert into public.club_consumos (user_id, producto, monto, ticket, fecha, puntos, estado, origen, cargado_por)
  values (v_s.user_id, p_producto, p_monto, trim(p_ticket), v_fecha, v_puntos, 'acreditado', 'personal', auth.uid())
  returning id into v_id;
  if v_puntos > 0 then
    insert into public.club_lotes (user_id, origen, consumo_id, puntos, restantes, vence_at)
    values (v_s.user_id, 'consumo', v_id, v_puntos, v_puntos, public.club_vence(v_fecha));
  end if;
  return jsonb_build_object('id', v_id, 'puntos', v_puntos, 'numero', v_s.numero,
    'nombre', (select nombre from public.profiles where id = v_s.user_id),
    'saldo', public.club_saldo_de(v_s.user_id));
exception when unique_violation then
  raise exception 'Ese ticket ya fue cargado para ese producto.';
end $$;

create or replace function public.club_ver_voucher(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.club_vouchers; v_estado text;
begin
  perform public.club_exigir_venta();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, '')));
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  v_estado := case when v.estado = 'vigente' and v.vence_at <= now() then 'vencido' else v.estado end;
  return to_jsonb(v) || jsonb_build_object(
    'estado_actual', v_estado,
    'socio', (select jsonb_build_object('numero', s.numero, 'dni', s.dni, 'nombre', p.nombre)
              from public.club_socios s join public.profiles p on p.id = s.user_id where s.user_id = v.user_id));
end $$;

create or replace function public.club_usar_voucher(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.club_vouchers;
begin
  perform public.club_exigir_venta();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  if v.user_id = auth.uid() then raise exception 'No puedes aplicar tu propio voucher: pide a un compañero que lo haga.'; end if;
  if v.estado = 'usado' then raise exception 'Este voucher ya fue usado el %.', to_char(v.usado_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY HH24:MI'); end if;
  if v.estado = 'anulado' then raise exception 'Este voucher fue anulado.'; end if;
  if v.vence_at <= now() then raise exception 'Este voucher está vencido.'; end if;
  update public.club_vouchers set estado = 'usado', usado_at = now(), usado_por = auth.uid() where id = v.id;
  return jsonb_build_object('codigo', v.codigo, 'estado', 'usado', 'porcentaje', v.porcentaje);
end $$;

-- 12.5 Solicitudes de cambio de precio
create table if not exists public.precio_solicitudes (
  id             bigint generated always as identity primary key,
  producto_id    bigint not null references public.productos(id) on delete cascade,
  precio_actual  numeric(12,2) not null,
  precio_nuevo   numeric(12,2) not null check (precio_nuevo > 0 and precio_nuevo <= 100000000),
  motivo         text not null check (motivo in ('desactualizado','error','sin_precio','otro')),
  detalle        text check (length(detalle) <= 300),
  estado         text not null default 'pendiente' check (estado in ('pendiente','aprobada','rechazada','cancelada')),
  solicitado_por uuid default auth.uid() references public.profiles(id) on delete set null,
  resuelto_por   uuid references public.profiles(id) on delete set null,
  resuelto_at    timestamptz,
  nota           text check (length(nota) <= 300),
  created_at     timestamptz not null default now()
);
-- Una sola solicitud pendiente por producto
create unique index if not exists precio_solicitudes_pend_uq on public.precio_solicitudes (producto_id) where estado = 'pendiente';
create index if not exists precio_solicitudes_creado_idx on public.precio_solicitudes (created_at desc);

-- Historial de TODOS los cambios de precio (también los que hace el super admin desde Productos)
create table if not exists public.precio_historial (
  id           bigint generated always as identity primary key,
  producto_id  bigint not null references public.productos(id) on delete cascade,
  anterior     numeric(12,2),
  nuevo        numeric(12,2) not null,
  cambiado_por uuid references public.profiles(id) on delete set null,
  solicitud_id bigint references public.precio_solicitudes(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists precio_historial_creado_idx on public.precio_historial (created_at desc);

alter table public.precio_solicitudes enable row level security;
alter table public.precio_historial   enable row level security;
revoke all on public.precio_solicitudes from anon;
revoke all on public.precio_historial   from anon;
drop policy if exists precio_solicitudes_leer on public.precio_solicitudes;
drop policy if exists precio_historial_leer   on public.precio_historial;
-- Solo lectura para el personal; se escriben únicamente con las funciones de abajo.
create policy precio_solicitudes_leer on public.precio_solicitudes for select to authenticated using (public.es_personal());
create policy precio_historial_leer   on public.precio_historial   for select to authenticated using (public.es_personal());

create or replace function public.precio_registrar_cambio()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_sol bigint := nullif(current_setting('app.solicitud_precio', true), '')::bigint;
begin
  if new.precio is distinct from old.precio then
    insert into public.precio_historial (producto_id, anterior, nuevo, cambiado_por, solicitud_id, nota)
    values (new.id, old.precio, new.precio, auth.uid(), v_sol,
            nullif(left(current_setting('app.precio_nota', true), 300), ''));
    if v_sol is null then
      update public.precio_solicitudes
         set estado = case when precio_nuevo = new.precio then 'aprobada' else 'rechazada' end,
             resuelto_por = auth.uid(), resuelto_at = now(),
             nota = case when precio_nuevo = new.precio then 'Aplicada con un cambio directo del super admin.'
                         else 'Reemplazada por un cambio directo del super admin a $' || case when new.precio = trunc(new.precio) then trunc(new.precio)::text else new.precio::text end || '.' end
       where producto_id = new.id and estado = 'pendiente';
    end if;
  end if;
  return null;
end $$;
drop trigger if exists productos_precio_historial on public.productos;
create trigger productos_precio_historial after update of precio on public.productos
  for each row execute function public.precio_registrar_cambio();
revoke all on function public.precio_registrar_cambio() from public, anon, authenticated;

create or replace function public.precio_solicitar(p_producto bigint, p_precio numeric, p_motivo text, p_detalle text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_p public.productos; v public.precio_solicitudes; v_det text := nullif(trim(coalesce(p_detalle, '')), '');
begin
  perform public.club_exigir_venta();
  select * into v_p from public.productos where id = p_producto;
  if v_p.id is null then raise exception 'No existe ese producto.'; end if;
  if p_precio is null or p_precio <= 0 or p_precio > 100000000 then raise exception 'Ingresa un precio nuevo válido.'; end if;
  if round(p_precio, 2) = v_p.precio then raise exception 'El precio nuevo es igual al actual.'; end if;
  if p_motivo not in ('desactualizado','error','sin_precio','otro') then raise exception 'Elige el motivo.'; end if;
  if p_motivo = 'otro' and length(coalesce(v_det, '')) < 5 then raise exception 'Explica el motivo (mínimo 5 caracteres).'; end if;
  insert into public.precio_solicitudes (producto_id, precio_actual, precio_nuevo, motivo, detalle)
  values (v_p.id, v_p.precio, round(p_precio, 2), p_motivo, left(v_det, 300))
  returning * into v;
  return to_jsonb(v);
exception when unique_violation then
  raise exception 'Ya hay una solicitud pendiente para este producto. Espera a que la revisen.';
end $$;

-- Aprobar o rechazar: encargado o super admin, nunca la propia.
create or replace function public.precio_resolver(p_id bigint, p_aprobar boolean, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.precio_solicitudes; v_actual numeric;
begin
  perform public.club_exigir_staff();
  select * into v from public.precio_solicitudes where id = p_id for update;
  if v.id is null or v.estado <> 'pendiente' then raise exception 'Esa solicitud ya fue resuelta.'; end if;
  if v.solicitado_por = auth.uid() and not public.es_admin() then
    raise exception 'No puedes aprobar ni rechazar tu propia solicitud: debe hacerlo otra persona.';
  end if;
  if not p_aprobar and length(trim(coalesce(p_nota, ''))) < 3 then raise exception 'Indica el motivo del rechazo.'; end if;
  if p_aprobar then
    select precio into v_actual from public.productos where id = v.producto_id for update;
    if v_actual is distinct from v.precio_actual then
      raise exception 'El precio cambió desde que se pidió (ahora es %). Rechaza esta solicitud y que se pida una nueva.', v_actual;
    end if;
    perform set_config('app.solicitud_precio', v.id::text, true);
    update public.productos set precio = v.precio_nuevo where id = v.producto_id;
    perform set_config('app.solicitud_precio', '', true);
  end if;
  update public.precio_solicitudes
     set estado = case when p_aprobar then 'aprobada' else 'rechazada' end,
         resuelto_por = auth.uid(), resuelto_at = now(),
         nota = nullif(left(trim(coalesce(p_nota, '')), 300), '')
   where id = p_id;
  return jsonb_build_object('id', p_id, 'estado', case when p_aprobar then 'aprobada' else 'rechazada' end);
end $$;

-- Quien pidió el cambio puede cancelarlo mientras esté pendiente.
create or replace function public.precio_cancelar(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.club_exigir_venta();
  update public.precio_solicitudes set estado = 'cancelada', resuelto_por = auth.uid(), resuelto_at = now()
   where id = p_id and estado = 'pendiente' and solicitado_por = auth.uid();
  if not found then raise exception 'Solo puedes cancelar tus propias solicitudes pendientes.'; end if;
end $$;

-- Motivo de cada cambio de precio (para los cambios directos del super admin)
alter table public.precio_historial add column if not exists nota text;
alter table public.precio_historial drop constraint if exists precio_historial_nota_check;
alter table public.precio_historial add constraint precio_historial_nota_check check (nota is null or length(nota) <= 300);

-- Cambio directo de precio: solo el super admin, sin aprobación (queda en el historial con su motivo).
create or replace function public.precio_cambiar(p_producto bigint, p_precio numeric, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_p public.productos;
begin
  perform public.club_exigir_admin();
  select * into v_p from public.productos where id = p_producto for update;
  if v_p.id is null then raise exception 'No existe ese producto.'; end if;
  if p_precio is null or p_precio <= 0 or p_precio > 100000000 then raise exception 'Ingresa un precio válido.'; end if;
  if round(p_precio, 2) = v_p.precio then raise exception 'El precio nuevo es igual al actual.'; end if;
  perform set_config('app.precio_nota', coalesce(left(trim(p_nota), 300), ''), true);
  update public.productos set precio = round(p_precio, 2) where id = p_producto;
  perform set_config('app.precio_nota', '', true);
  return jsonb_build_object('id', v_p.id, 'anterior', v_p.precio, 'nuevo', round(p_precio, 2));
end $$;

-- 12.6 Control por persona (solo encargado y super admin)
-- Resumen de lo que hizo cada integrante del personal en un período.
create or replace function public.control_personal(p_desde date, p_hasta date)
returns table (user_id uuid, nombre text, rol text, consumos int, monto numeric, puntos int, socios int,
               anulados int, vouchers int, descuento_total int, pedidos int, precios_pedidos int)
language plpgsql stable security definer set search_path = public as $$
declare v_ini timestamptz := (p_desde::timestamp at time zone 'America/Argentina/Buenos_Aires');
        v_fin timestamptz := ((p_hasta + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires');
begin
  perform public.club_exigir_staff();
  if p_desde is null or p_hasta is null or p_desde > p_hasta then raise exception 'Revisa las fechas.'; end if;
  return query
    with c as (
      select cc.cargado_por u, count(*) filter (where cc.estado = 'acreditado')::int n,
             coalesce(sum(cc.monto) filter (where cc.estado = 'acreditado'), 0) m,
             coalesce(sum(cc.puntos) filter (where cc.estado = 'acreditado'), 0)::int pts,
             count(distinct cc.user_id) filter (where cc.estado = 'acreditado')::int soc,
             count(*) filter (where cc.estado = 'anulado')::int an
      from public.club_consumos cc
      where cc.origen = 'personal' and cc.created_at >= v_ini and cc.created_at < v_fin group by cc.cargado_por),
    v as (select vv.usado_por u, count(*)::int n, coalesce(sum(vv.porcentaje), 0)::int pct
          from public.club_vouchers vv where vv.usado_at >= v_ini and vv.usado_at < v_fin group by vv.usado_por),
    pe as (select pp.estado_por u, count(*)::int n from public.pedidos pp
           where pp.estado_at >= v_ini and pp.estado_at < v_fin group by pp.estado_por),
    ps as (select sp.solicitado_por u, count(*)::int n from public.precio_solicitudes sp
           where sp.created_at >= v_ini and sp.created_at < v_fin group by sp.solicitado_por)
    select pr.id, pr.nombre, pr.rol, coalesce(c.n, 0), coalesce(c.m, 0), coalesce(c.pts, 0), coalesce(c.soc, 0),
           coalesce(c.an, 0), coalesce(v.n, 0), coalesce(v.pct, 0), coalesce(pe.n, 0), coalesce(ps.n, 0)
    from public.profiles pr
    left join c on c.u = pr.id left join v on v.u = pr.id left join pe on pe.u = pr.id left join ps on ps.u = pr.id
    where pr.rol in ('vendedor','encargado','superadmin') or c.u is not null or v.u is not null
    order by coalesce(c.pts, 0) desc, pr.nombre;
end $$;

-- Señales para revisar: 3 o más cargas el mismo día al mismo socio por la misma persona,
-- o cargas a socios que también son personal de la estación.
create or replace function public.control_alertas(p_desde date, p_hasta date)
returns table (tipo text, fecha date, persona text, socio text, socio_nombre text, cargas int, monto numeric, puntos int)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.club_exigir_staff();
  return query
    select 'Cargas repetidas al mismo socio'::text, c.fecha, pc.nombre, s.numero, ps.nombre,
           count(*)::int, sum(c.monto), sum(c.puntos)::int
    from public.club_consumos c
    join public.profiles pc on pc.id = c.cargado_por
    join public.profiles ps on ps.id = c.user_id
    left join public.club_socios s on s.user_id = c.user_id
    where c.origen = 'personal' and c.estado = 'acreditado' and c.fecha between p_desde and p_hasta
    group by c.fecha, c.cargado_por, pc.nombre, c.user_id, s.numero, ps.nombre
    having count(*) >= 3
    union all
    select 'Carga a un socio que es personal'::text, c.fecha, pc.nombre, s.numero, ps.nombre,
           count(*)::int, sum(c.monto), sum(c.puntos)::int
    from public.club_consumos c
    join public.profiles pc on pc.id = c.cargado_por
    join public.profiles ps on ps.id = c.user_id and ps.rol in ('vendedor','encargado','superadmin')
    left join public.club_socios s on s.user_id = c.user_id
    where c.origen = 'personal' and c.estado = 'acreditado' and c.fecha between p_desde and p_hasta
    group by c.fecha, c.cargado_por, pc.nombre, c.user_id, s.numero, ps.nombre
    order by 2 desc, 1;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'es_vendedor()', 'es_personal()', 'club_exigir_venta()', 'pedido_cambiar_estado(bigint,text)',
    'precio_solicitar(bigint,numeric,text,text)', 'precio_resolver(bigint,boolean,text)', 'precio_cancelar(bigint)', 'precio_cambiar(bigint,numeric,text)',
    'control_personal(date,date)', 'control_alertas(date,date)',
    'club_buscar_socios(text)', 'club_registrar_consumo(text,text,numeric,text,date)',
    'club_ver_voucher(text)', 'club_usar_voucher(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
