-- =====================================================================
--  Migración 04 — La Cecilia Club (programa de puntos)
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir sin problemas. No borra datos existentes.
--  Requiere haber ejecutado antes schema.sql (y las migraciones 02 y 03).
-- =====================================================================
-- ---------------------------------------------------------------------
-- 10. LA CECILIA CLUB — programa de puntos
--   · Al sumarse: puntos de bienvenida + número de socio (tarjeta digital).
--   · Cada consumo suma puntos según el producto (por cada $1.000 completos).
--   · Cada "lote" de puntos vence a los N meses de la compra.
--   · Al canjear se usan primero los puntos que vencen antes.
--   · Todas las reglas se configuran en club_config / club_productos / club_canjes.
--   · Clientes y personal solo escriben a través de funciones: los puntos
--     siempre los calcula la base de datos.
-- ---------------------------------------------------------------------

-- Fecha de hoy en Argentina
create or replace function public.hoy_ar()
returns date language sql stable as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;

-- 10.1 Configuración general (una sola fila)
create table if not exists public.club_config (
  id                int primary key default 1 check (id = 1),
  puntos_bienvenida int not null default 10 check (puntos_bienvenida between 0 and 100000),
  meses_vencimiento int not null default 6  check (meses_vencimiento between 1 and 36),
  dias_voucher      int not null default 15 check (dias_voucher between 1 and 365),
  dias_ticket       int not null default 30 check (dias_ticket between 1 and 365),
  updated_at        timestamptz not null default now()
);
insert into public.club_config (id) values (1) on conflict (id) do nothing;

-- 10.2 Puntos por producto (por cada $1.000 completos)
create table if not exists public.club_productos (
  codigo         text primary key check (codigo ~ '^[a-z0-9_]{2,30}$'),
  nombre         text not null check (length(trim(nombre)) between 2 and 60),
  seccion        text not null check (seccion in ('playa','mercado')),
  puntos_por_mil int  not null check (puntos_por_mil between 0 and 100),
  orden          int  not null default 0,
  activo         boolean not null default true
);
insert into public.club_productos (codigo, nombre, seccion, puntos_por_mil, orden) values
  ('super',       'Nafta Súper',            'playa',   1, 1),
  ('gasoil500',   'Gasoil 500',             'playa',   1, 2),
  ('eurodiesel',  'Euro Diesel',            'playa',   2, 3),
  ('premium',     'Nafta Premium',          'playa',   2, 4),
  ('minimercado', 'Compras en Mini-Mercado','mercado', 1, 5)
on conflict (codigo) do nothing;

-- 10.3 Opciones de canje
create table if not exists public.club_canjes (
  id         bigint generated always as identity primary key,
  nombre     text not null check (length(trim(nombre)) between 2 and 60),
  puntos     int  not null check (puntos between 1 and 1000000),
  porcentaje int  not null check (porcentaje between 1 and 100),
  condicion  text not null default 'Válido para pagos en efectivo.' check (length(condicion) <= 200),
  orden      int  not null default 0,
  activo     boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.club_canjes (nombre, puntos, porcentaje, orden)
select * from (values ('Voucher 5% de descuento', 500, 5, 1), ('Voucher 10% de descuento', 1000, 10, 2)) v
where not exists (select 1 from public.club_canjes);

-- 10.4 Socios (tarjeta digital)
create sequence if not exists public.club_socio_seq;
create table if not exists public.club_socios (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  numero     text not null unique,
  dni        text not null unique check (dni ~ '^[0-9]{7,8}$'),
  created_at timestamptz not null default now()
);

-- 10.5 Consumos (cargas de combustible y compras)
create table if not exists public.club_consumos (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  producto     text not null references public.club_productos(codigo),
  monto        numeric(12,2) not null check (monto > 0 and monto <= 10000000),
  ticket       text not null check (length(trim(ticket)) between 3 and 40),
  fecha        date not null,
  puntos       int  not null default 0 check (puntos >= 0),
  estado       text not null default 'acreditado'
               check (estado in ('pendiente','acreditado','rechazado','anulado')),
  origen       text not null check (origen in ('personal','cliente')),
  archivo_path text unique,
  archivo_tipo text check (archivo_tipo in ('image/jpeg','image/png','image/webp','application/pdf')),
  nota         text check (length(nota) <= 300),
  cargado_por  uuid references public.profiles(id) on delete set null,
  revisado_por uuid references public.profiles(id) on delete set null,
  revisado_at  timestamptz,
  created_at   timestamptz not null default now()
);
-- Un mismo ticket no puede sumar dos veces para el mismo producto.
create unique index if not exists club_consumos_ticket_uq
  on public.club_consumos (producto, upper(regexp_replace(ticket, '\s', '', 'g')))
  where estado in ('pendiente','acreditado');
create index if not exists club_consumos_user_idx on public.club_consumos (user_id, fecha desc);

-- 10.6 Lotes de puntos (cada uno con su vencimiento)
create table if not exists public.club_lotes (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  origen     text not null check (origen in ('bienvenida','consumo','ajuste')),
  consumo_id bigint unique references public.club_consumos(id) on delete cascade,
  detalle    text,
  puntos     int not null check (puntos > 0),
  restantes  int not null check (restantes >= 0),
  anulados   int not null default 0 check (anulados >= 0),
  vence_at   timestamptz not null,
  created_at timestamptz not null default now(),
  check (restantes <= puntos)
);
alter table public.club_lotes add column if not exists anulados int not null default 0;
create index if not exists club_lotes_user_idx on public.club_lotes (user_id, vence_at);

-- 10.7 Vouchers canjeados
create table if not exists public.club_vouchers (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  codigo     text not null unique,
  canje_id   bigint references public.club_canjes(id) on delete set null,
  nombre     text not null,
  porcentaje int  not null,
  puntos     int  not null,
  condicion  text not null,
  estado     text not null default 'vigente' check (estado in ('vigente','usado','anulado')),
  vence_at   timestamptz not null,
  usado_at   timestamptz,
  usado_por  uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists club_vouchers_user_idx on public.club_vouchers (user_id, created_at desc);

-- 10.8 Seguridad (RLS)
alter table public.club_config    enable row level security;
alter table public.club_productos enable row level security;
alter table public.club_canjes    enable row level security;
alter table public.club_socios    enable row level security;
alter table public.club_consumos  enable row level security;
alter table public.club_lotes     enable row level security;
alter table public.club_vouchers  enable row level security;

-- Reglas: todos las ven (se muestran en el sitio); solo el super admin las cambia.
drop policy if exists club_config_leer   on public.club_config;
drop policy if exists club_config_editar on public.club_config;
create policy club_config_leer   on public.club_config for select using (true);
create policy club_config_editar on public.club_config for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

do $$
declare t text;
begin
  foreach t in array array['club_productos','club_canjes'] loop
    execute format('drop policy if exists %I on public.%I', t||'_leer', t);
    execute format('drop policy if exists %I on public.%I', t||'_crear', t);
    execute format('drop policy if exists %I on public.%I', t||'_editar', t);
    execute format('drop policy if exists %I on public.%I', t||'_borrar', t);
    execute format('create policy %I on public.%I for select using (activo or public.es_staff())', t||'_leer', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.es_admin())', t||'_crear', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.es_admin()) with check (public.es_admin())', t||'_editar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.es_admin())', t||'_borrar', t);
  end loop;
end $$;

-- Datos de cada socio: el propio socio y el personal. Nadie escribe directo.
do $$
declare t text;
begin
  foreach t in array array['club_socios','club_consumos','club_lotes','club_vouchers'] loop
    execute format('drop policy if exists %I on public.%I', t||'_leer', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid() or public.es_staff())', t||'_leer', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- 10.9 Funciones internas
-- Vencimiento: N meses después de la fecha de compra (válido hasta el final de ese día).
create or replace function public.club_vence(p_fecha date)
returns timestamptz language sql stable security definer set search_path = public as $$
  select (((p_fecha + make_interval(months => c.meses_vencimiento))::date + 1)::timestamp
          at time zone 'America/Argentina/Buenos_Aires')
  from public.club_config c where c.id = 1
$$;

create or replace function public.club_saldo_de(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(restantes), 0)::int from public.club_lotes
  where user_id = p_user and vence_at > now()
$$;
revoke all on function public.club_saldo_de(uuid) from public, anon, authenticated;

create or replace function public.club_norm_ticket(p text)
returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(p, ''), '\s', '', 'g'))
$$;

-- Busca un socio por número (LCC-000001) o DNI.
create or replace function public.club_socio_por(p_texto text)
returns public.club_socios language sql stable security definer set search_path = public as $$
  select s.* from public.club_socios s
  where upper(s.numero) = upper(trim(coalesce(p_texto, '')))
     or s.dni = regexp_replace(coalesce(p_texto, ''), '\D', '', 'g')
  limit 1
$$;
revoke all on function public.club_socio_por(text) from public, anon, authenticated;

-- 10.10 Funciones del cliente
-- Sumarse al club
create or replace function public.club_unirme(p_dni text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_dni text := regexp_replace(coalesce(p_dni, ''), '\D', '', 'g');
  v_num text;
  v_bienvenida int;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión para sumarte al club.'; end if;
  if exists (select 1 from public.club_socios where user_id = v_uid) then
    raise exception 'Ya eres parte de La Cecilia Club.';
  end if;
  if v_dni !~ '^[0-9]{7,8}$' then raise exception 'Ingresa un DNI válido (7 u 8 números, sin puntos).'; end if;
  if exists (select 1 from public.club_socios where dni = v_dni) then
    raise exception 'Ese DNI ya está asociado a otra cuenta del club.';
  end if;

  v_num := 'LCC-' || lpad(nextval('public.club_socio_seq')::text, 6, '0');
  insert into public.club_socios (user_id, numero, dni) values (v_uid, v_num, v_dni);

  select puntos_bienvenida into v_bienvenida from public.club_config where id = 1;
  if v_bienvenida > 0 then
    insert into public.club_lotes (user_id, origen, detalle, puntos, restantes, vence_at)
    values (v_uid, 'bienvenida', 'Puntos de bienvenida', v_bienvenida, v_bienvenida, public.club_vence(public.hoy_ar()));
  end if;
  return jsonb_build_object('numero', v_num, 'puntos', v_bienvenida);
exception when unique_violation then
  raise exception 'Ese DNI ya está asociado a otra cuenta del club.';
end $$;

-- El cliente informa un ticket que no se le acreditó (queda pendiente de revisión).
create or replace function public.club_reclamar_consumo(
  p_producto text, p_monto numeric, p_ticket text, p_fecha date,
  p_archivo_path text, p_archivo_tipo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ppm int;
  v_cfg public.club_config;
  v_id bigint;
  v_puntos int;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if not exists (select 1 from public.club_socios where user_id = v_uid) then
    raise exception 'Primero súmate a La Cecilia Club.';
  end if;
  select * into v_cfg from public.club_config where id = 1;
  select puntos_por_mil into v_ppm from public.club_productos where codigo = p_producto and activo;
  if v_ppm is null then raise exception 'Elige un producto válido.'; end if;
  if p_monto is null or p_monto <= 0 or p_monto > 10000000 then raise exception 'Ingresa un monto válido.'; end if;
  if length(public.club_norm_ticket(p_ticket)) < 3 then raise exception 'Ingresa el número de ticket.'; end if;
  if p_fecha is null or p_fecha > public.hoy_ar() or p_fecha < public.hoy_ar() - v_cfg.dias_ticket then
    raise exception 'La fecha del ticket debe ser de los últimos % días.', v_cfg.dias_ticket;
  end if;
  if coalesce(p_archivo_path, '') not like v_uid::text || '/%' then raise exception 'Adjunta la foto del ticket.'; end if;
  if (select count(*) from public.club_consumos where user_id = v_uid and estado = 'pendiente') >= 10 then
    raise exception 'Tienes muchos tickets en revisión. Espera a que el personal los revise.';
  end if;

  v_puntos := floor(p_monto / 1000)::int * v_ppm;
  insert into public.club_consumos (user_id, producto, monto, ticket, fecha, puntos, estado, origen,
                                    archivo_path, archivo_tipo, cargado_por)
  values (v_uid, p_producto, p_monto, trim(p_ticket), p_fecha, v_puntos, 'pendiente', 'cliente',
          p_archivo_path, p_archivo_tipo, v_uid)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'puntos', v_puntos);
exception when unique_violation then
  raise exception 'Ese ticket ya fue cargado.';
end $$;

-- Canjear puntos por un voucher (se usan primero los puntos que vencen antes).
create or replace function public.club_canjear(p_canje_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_op public.club_canjes;
  v_cfg public.club_config;
  v_saldo int;
  v_falta int;
  v_lote record;
  v_usar int;
  v_codigo text;
  v_v public.club_vouchers;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if not exists (select 1 from public.club_socios where user_id = v_uid) then
    raise exception 'Primero súmate a La Cecilia Club.';
  end if;
  select * into v_op from public.club_canjes where id = p_canje_id and activo;
  if v_op.id is null then raise exception 'Esa opción de canje no está disponible.'; end if;
  select * into v_cfg from public.club_config where id = 1;

  -- Bloquea los lotes del socio para que dos canjes simultáneos no usen los mismos puntos.
  perform 1 from public.club_lotes where user_id = v_uid and restantes > 0 and vence_at > now() for update;
  v_saldo := public.club_saldo_de(v_uid);
  if v_saldo < v_op.puntos then
    raise exception 'Te faltan % puntos para este canje.', v_op.puntos - v_saldo;
  end if;

  v_falta := v_op.puntos;
  for v_lote in select id, restantes from public.club_lotes
                where user_id = v_uid and restantes > 0 and vence_at > now()
                order by vence_at, id loop
    exit when v_falta = 0;
    v_usar := least(v_lote.restantes, v_falta);
    update public.club_lotes set restantes = restantes - v_usar where id = v_lote.id;
    v_falta := v_falta - v_usar;
  end loop;

  loop
    v_codigo := 'LCV-' || upper(substr(md5(gen_random_uuid()::text), 1, 4)) || '-'
                       || upper(substr(md5(gen_random_uuid()::text), 1, 4));
    exit when not exists (select 1 from public.club_vouchers where codigo = v_codigo);
  end loop;

  insert into public.club_vouchers (user_id, codigo, canje_id, nombre, porcentaje, puntos, condicion, vence_at)
  values (v_uid, v_codigo, v_op.id, v_op.nombre, v_op.porcentaje, v_op.puntos, v_op.condicion,
          ((public.hoy_ar() + v_cfg.dias_voucher + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  returning * into v_v;
  return to_jsonb(v_v) || jsonb_build_object('saldo', public.club_saldo_de(v_uid));
end $$;

-- 10.11 Funciones del personal (encargado y super admin)
create or replace function public.club_exigir_staff()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_staff() then raise exception 'No tienes permiso para realizar esta acción.'; end if;
end $$;
create or replace function public.club_exigir_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un super admin puede realizar esta acción.'; end if;
end $$;

-- Buscar socios por número, DNI, nombre o correo (sin texto: los últimos 50).
create or replace function public.club_buscar_socios(p_texto text default null)
returns table (user_id uuid, numero text, dni text, nombre text, email text, saldo int, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_t text := trim(coalesce(p_texto, ''));
begin
  perform public.club_exigir_staff();
  return query
    select s.user_id, s.numero, s.dni, p.nombre, p.email, public.club_saldo_de(s.user_id), s.created_at
    from public.club_socios s join public.profiles p on p.id = s.user_id
    where v_t = ''
       or upper(s.numero) = upper(v_t)
       or s.dni = regexp_replace(v_t, '\D', '', 'g')
       or p.nombre ilike '%' || v_t || '%'
       or p.email  ilike '%' || v_t || '%'
    order by s.created_at desc
    limit 50;
end $$;

-- Cargar un consumo en el momento (identificando al socio por número o DNI).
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
  perform public.club_exigir_staff();
  v_s := public.club_socio_por(p_socio);
  if v_s.user_id is null then raise exception 'No encontramos un socio con ese número o DNI.'; end if;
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

-- Aprobar o rechazar un ticket informado por el cliente.
create or replace function public.club_resolver_consumo(p_id bigint, p_aprobar boolean, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_c public.club_consumos;
begin
  perform public.club_exigir_staff();
  select * into v_c from public.club_consumos where id = p_id for update;
  if v_c.id is null or v_c.estado <> 'pendiente' then raise exception 'Ese ticket ya fue revisado.'; end if;
  if not p_aprobar and length(trim(coalesce(p_nota, ''))) < 3 then
    raise exception 'Indica el motivo del rechazo.';
  end if;

  update public.club_consumos
     set estado = case when p_aprobar then 'acreditado' else 'rechazado' end,
         nota = nullif(left(trim(coalesce(p_nota, '')), 300), ''),
         revisado_por = auth.uid(), revisado_at = now()
   where id = p_id;
  if p_aprobar and v_c.puntos > 0 then
    insert into public.club_lotes (user_id, origen, consumo_id, puntos, restantes, vence_at)
    values (v_c.user_id, 'consumo', v_c.id, v_c.puntos, v_c.puntos, public.club_vence(v_c.fecha));
  end if;
  return jsonb_build_object('id', p_id, 'estado', case when p_aprobar then 'acreditado' else 'rechazado' end,
                            'puntos', case when p_aprobar then v_c.puntos else 0 end);
end $$;

-- Consultar un voucher por código (para cobrar en la caja).
create or replace function public.club_ver_voucher(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.club_vouchers; v_estado text;
begin
  perform public.club_exigir_staff();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, '')));
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  v_estado := case when v.estado = 'vigente' and v.vence_at <= now() then 'vencido' else v.estado end;
  return to_jsonb(v) || jsonb_build_object(
    'estado_actual', v_estado,
    'socio', (select jsonb_build_object('numero', s.numero, 'dni', s.dni, 'nombre', p.nombre)
              from public.club_socios s join public.profiles p on p.id = s.user_id where s.user_id = v.user_id));
end $$;

-- Marcar un voucher como usado.
create or replace function public.club_usar_voucher(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.club_vouchers;
begin
  perform public.club_exigir_staff();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  if v.estado = 'usado' then raise exception 'Este voucher ya fue usado el %.', to_char(v.usado_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY HH24:MI'); end if;
  if v.estado = 'anulado' then raise exception 'Este voucher fue anulado.'; end if;
  if v.vence_at <= now() then raise exception 'Este voucher está vencido.'; end if;
  update public.club_vouchers set estado = 'usado', usado_at = now(), usado_por = auth.uid() where id = v.id;
  return jsonb_build_object('codigo', v.codigo, 'estado', 'usado', 'porcentaje', v.porcentaje);
end $$;

-- 10.12 Funciones solo para el super admin
-- Anular un consumo acreditado: se quitan los puntos que todavía no se usaron.
create or replace function public.club_anular_consumo(p_id bigint, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_c public.club_consumos; v_quitados int;
begin
  perform public.club_exigir_admin();
  select * into v_c from public.club_consumos where id = p_id for update;
  if v_c.id is null or v_c.estado <> 'acreditado' then raise exception 'Solo se pueden anular consumos acreditados.'; end if;
  select coalesce(restantes, 0) into v_quitados from public.club_lotes where consumo_id = p_id;
  update public.club_lotes set anulados = restantes, restantes = 0 where consumo_id = p_id;
  update public.club_consumos
     set estado = 'anulado', nota = nullif(left(trim(coalesce(p_nota, '')), 300), ''),
         revisado_por = auth.uid(), revisado_at = now()
   where id = p_id;
  return jsonb_build_object('id', p_id, 'puntos_quitados', coalesce(v_quitados, 0));
end $$;

-- Anular un voucher (opcionalmente devolviendo los puntos al socio).
create or replace function public.club_anular_voucher(p_codigo text, p_devolver boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.club_vouchers;
begin
  perform public.club_exigir_admin();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  if v.estado <> 'vigente' then raise exception 'Solo se pueden anular vouchers vigentes.'; end if;
  update public.club_vouchers set estado = 'anulado' where id = v.id;
  if p_devolver then
    insert into public.club_lotes (user_id, origen, detalle, puntos, restantes, vence_at)
    values (v.user_id, 'ajuste', 'Devolución del voucher ' || v.codigo, v.puntos, v.puntos, public.club_vence(public.hoy_ar()));
  end if;
  return jsonb_build_object('codigo', v.codigo, 'estado', 'anulado', 'devueltos', case when p_devolver then v.puntos else 0 end);
end $$;

-- Permisos de ejecución: solo usuarios con sesión (cada función valida además el rol).
do $$
declare f text;
begin
  foreach f in array array[
    'club_unirme(text)',
    'club_reclamar_consumo(text,numeric,text,date,text,text)',
    'club_canjear(bigint)',
    'club_buscar_socios(text)',
    'club_registrar_consumo(text,text,numeric,text,date)',
    'club_resolver_consumo(bigint,boolean,text)',
    'club_ver_voucher(text)',
    'club_usar_voucher(text)',
    'club_anular_consumo(bigint,text)',
    'club_anular_voucher(text,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 10.13 Fotos de tickets informados por los clientes (bucket privado)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-tickets', 'club-tickets', false, 5242880,
        array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists club_tickets_subir  on storage.objects;
drop policy if exists club_tickets_ver    on storage.objects;
drop policy if exists club_tickets_borrar on storage.objects;
create policy club_tickets_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'club-tickets' and (storage.foldername(name))[1] = auth.uid()::text);
create policy club_tickets_ver on storage.objects for select to authenticated
  using (bucket_id = 'club-tickets'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.es_staff()));
create policy club_tickets_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'club-tickets' and (
           public.es_admin()
           or ((storage.foldername(name))[1] = auth.uid()::text
               and not exists (select 1 from public.club_consumos c where c.archivo_path = name))));

-- 10.14 Diapositiva del carrusel con enlace al club
alter table public.promociones add column if not exists enlace text;
alter table public.promociones add column if not exists boton  text;
alter table public.promociones drop constraint if exists promociones_enlace_check;
alter table public.promociones add constraint promociones_enlace_check
  check (enlace is null or (length(enlace) <= 300 and enlace ~ '^(#[a-z0-9-]{1,40}|https://[^\s"<>]{3,}[^\s"<>]*)$'));
alter table public.promociones drop constraint if exists promociones_boton_check;
alter table public.promociones add constraint promociones_boton_check
  check (boton is null or length(trim(boton)) between 2 and 30);

insert into public.promociones (titulo, descripcion, emoji, color, orden, enlace, boton)
select 'Súmate a La Cecilia Club', 'Te regalamos 10 puntos por sumarte. Acumula en cada carga y canjéalos por descuentos.',
       '⭐', '#14532d', 0, '#club', 'Quiero sumarme'
where not exists (select 1 from public.promociones where enlace = '#club');
