-- =====================================================================
--  Migración 20 — Compras coherentes: vouchers de carga, puntos por la web y datos de pago
--  · Un producto puede ser un "voucher de carga" (Panel → Productos → Valor del voucher).
--    Cuando el personal marca el pedido como PAGADO o ENTREGADO, el cliente recibe sus
--    vouchers con código y QR en «Mis vouchers» (aunque no sea socio del club).
--  · Las compras por la web suman puntos del club al confirmarse el pago (producto del club
--    «Compras en la web», 1 punto cada $1.000; se cambia en Panel → Club → Reglas).
--    Si el pedido se cancela, se anulan los vouchers sin usar y esos puntos.
--  · Alias / CBU para pagar por transferencia (Panel → Pedidos → «Datos de pago»).
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos.
-- =====================================================================

-- 1) PRODUCTOS QUE SON VOUCHERS DE CARGA: cuánto combustible vale cada uno (vacío = producto común).
alter table public.productos add column if not exists voucher_monto numeric(12,2);
alter table public.productos drop constraint if exists productos_voucher_monto_check;
alter table public.productos add constraint productos_voucher_monto_check
  check (voucher_monto is null or (voucher_monto > 0 and voucher_monto <= 10000000));
-- Los productos que ya se llaman "Voucher … $20.000" toman ese valor (se puede corregir en el panel).
update public.productos
   set voucher_monto = replace(substring(nombre from '([0-9][0-9.]*[0-9])'), '.', '')::numeric
 where voucher_monto is null and nombre ~* '^\s*voucher' and nombre ~ '[0-9][0-9.]*[0-9]'
   and replace(substring(nombre from '([0-9][0-9.]*[0-9])'), '.', '')::numeric between 1000 and 10000000;

-- 2) VOUCHERS: nuevo tipo "carga" (vale un monto en pesos, no un porcentaje) y de qué pedido salió.
alter table public.club_vouchers add column if not exists monto numeric(12,2);
alter table public.club_vouchers add column if not exists pedido_id bigint references public.pedidos(id) on delete set null;
alter table public.club_vouchers drop constraint if exists club_vouchers_tipo_check;
alter table public.club_vouchers add constraint club_vouchers_tipo_check
  check (tipo in ('canje','bienvenida','cumpleanos','aceite','carga'));
create index if not exists club_vouchers_pedido_idx on public.club_vouchers (pedido_id);

-- 3) PUNTOS POR COMPRAS EN LA WEB: un producto del club propio (el super admin cambia cuántos
--    puntos da en Panel → Club → Reglas) y consumos con origen "web".
insert into public.club_productos (codigo, nombre, seccion, puntos_por_mil, orden)
values ('web', 'Compras en la web', 'mercado', 1, 6)
on conflict (codigo) do nothing;
alter table public.club_consumos drop constraint if exists club_consumos_origen_check;
alter table public.club_consumos add constraint club_consumos_origen_check
  check (origen in ('personal','cliente','web'));
alter table public.club_consumos add column if not exists pedido_id bigint references public.pedidos(id) on delete set null;

-- 4) DATOS PARA PAGAR POR TRANSFERENCIA (una sola fila). Los ve cualquiera; los cambia el super admin.
create table if not exists public.tienda_config (
  id         int primary key default 1 check (id = 1),
  alias      text not null default '' check (length(alias) <= 40),
  cbu        text not null default '' check (cbu = '' or cbu ~ '^[0-9]{22}$'),
  titular    text not null default '' check (length(titular) <= 80),
  banco      text not null default '' check (length(banco) <= 60),
  updated_at timestamptz not null default now()
);
insert into public.tienda_config (id) values (1) on conflict (id) do nothing;
alter table public.tienda_config enable row level security;
drop policy if exists tienda_config_leer   on public.tienda_config;
drop policy if exists tienda_config_editar on public.tienda_config;
create policy tienda_config_leer on public.tienda_config for select using (true);
create policy tienda_config_editar on public.tienda_config for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke insert, delete on public.tienda_config from anon, authenticated;
grant select on public.tienda_config to anon, authenticated;
drop trigger if exists tienda_config_updated on public.tienda_config;
create trigger tienda_config_updated before update on public.tienda_config
  for each row execute function public.tocar_updated_at();

-- 5) CREAR PEDIDO: igual que antes, pero guarda si cada producto es un voucher y devuelve cuántos
--    puntos dará la compra (para mostrárselo al cliente en la pantalla de agradecimiento).
create or replace function public.crear_pedido(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_items jsonb;
  v_total numeric;
  v_base  numeric;   -- lo que suma puntos (todo menos los vouchers de carga)
  v_id    bigint;
  v_ppm   int;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para finalizar el pedido';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 50 then
    raise exception 'Pedido inválido';
  end if;

  select jsonb_agg(jsonb_build_object(
           'producto_id', p.id, 'nombre', p.nombre,
           'precio', p.precio, 'cantidad', i.cantidad, 'voucher_monto', p.voucher_monto)),
         sum(p.precio * i.cantidad),
         coalesce(sum(p.precio * i.cantidad) filter (where p.voucher_monto is null), 0)
    into v_items, v_total, v_base
  from (select producto_id, sum(cantidad)::int as cantidad
          from jsonb_to_recordset(p_items) as x(producto_id bigint, cantidad int)
         group by producto_id) i
  join public.productos p on p.id = i.producto_id and p.activo
  where i.cantidad between 1 and 99;

  if v_items is null then
    raise exception 'El pedido está vacío o los productos ya no están disponibles';
  end if;

  insert into public.pedidos (user_id, items, total)
  values (auth.uid(), v_items, v_total)
  returning id into v_id;

  select puntos_por_mil into v_ppm from public.club_productos where codigo = 'web' and activo;
  return jsonb_build_object('id', v_id, 'total', v_total,
    'puntos', floor(v_base / 1000)::int * coalesce(v_ppm, 0),
    'vouchers', (select coalesce(sum((x->>'cantidad')::int), 0) from jsonb_array_elements(v_items) x
                  where (x->>'voucher_monto') is not null));
end $$;
revoke all on function public.crear_pedido(jsonb) from public, anon;
grant execute on function public.crear_pedido(jsonb) to authenticated;

-- 6) AL CONFIRMAR EL PAGO (pedido "pagado" o "entregado"): se entregan los vouchers de carga y,
--    si el cliente es socio del club, se suman sus puntos. Si después se cancela o vuelve a
--    "pendiente", se anulan los vouchers sin usar y los puntos. Lo hace la base, así funciona
--    igual desde el panel o desde cualquier otro lado.
create or replace function public.pedido_beneficios()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_antes boolean := old.estado in ('pagado','entregado');
  v_ahora boolean := new.estado in ('pagado','entregado');
  v_it    jsonb;
  v_monto numeric;
  v_txt   text;
  v_base  numeric := 0;
  v_ppm   int;
  v_pts   int;
  v_cid   bigint;
begin
  if v_ahora and not v_antes then
    -- Vouchers de carga: uno por unidad comprada. Si el pedido ya había estado pagado, se
    -- entregan solo los que falten (los usados se respetan; los anulados no cuentan).
    for v_it in select * from jsonb_array_elements(new.items) loop
      v_monto := coalesce((v_it->>'voucher_monto')::numeric,
                          (select voucher_monto from public.productos where id = (v_it->>'producto_id')::bigint));
      if v_monto > 0 then
        v_txt := '$' || replace(to_char(v_monto, 'FM999,999,999'), ',', '.');
        for k in 1 .. greatest(coalesce((v_it->>'cantidad')::int, 1), 1)
                      - (select count(*) from public.club_vouchers
                          where pedido_id = new.id and monto = v_monto and estado <> 'anulado') loop
          insert into public.club_vouchers
            (user_id, codigo, tipo, nombre, porcentaje, puntos, monto, pedido_id, condicion, vence_at)
          values (new.user_id, public.club_nuevo_codigo(), 'carga', 'Voucher de carga ' || v_txt, 0, 0,
                  v_monto, new.id, 'Vale por ' || v_txt || ' de combustible (pedido N° ' || new.id || ').',
                  ((public.hoy_ar() + 366)::timestamp at time zone 'America/Argentina/Buenos_Aires'));
        end loop;
      else
        v_base := v_base + coalesce((v_it->>'precio')::numeric, 0) * coalesce((v_it->>'cantidad')::int, 0);
      end if;
    end loop;

    -- Puntos del club (solo socios). Los vouchers de carga suman cuando se usan para cargar.
    select puntos_por_mil into v_ppm from public.club_productos where codigo = 'web' and activo;
    if v_base > 0 and coalesce(v_ppm, 0) > 0
       and exists (select 1 from public.club_socios where user_id = new.user_id)
       and not exists (select 1 from public.club_consumos where pedido_id = new.id and estado in ('pendiente','acreditado')) then
      v_pts := floor(v_base / 1000)::int * v_ppm;
      insert into public.club_consumos
        (user_id, producto, monto, ticket, fecha, puntos, estado, origen, cargado_por, pedido_id)
      values (new.user_id, 'web', least(v_base, 10000000), 'WEB-' || new.id, public.hoy_ar(), v_pts,
              'acreditado', 'web', auth.uid(), new.id)
      returning id into v_cid;
      if v_pts > 0 then
        insert into public.club_lotes (user_id, origen, consumo_id, puntos, restantes, vence_at)
        values (new.user_id, 'consumo', v_cid, v_pts, v_pts, public.club_vence(public.hoy_ar()));
      end if;
    end if;

  elsif v_antes and not v_ahora then
    update public.club_vouchers set estado = 'anulado'
     where pedido_id = new.id and estado = 'vigente';
    for v_cid in select id from public.club_consumos where pedido_id = new.id and estado = 'acreditado' loop
      update public.club_lotes set anulados = restantes, restantes = 0 where consumo_id = v_cid;
      update public.club_consumos
         set estado = 'anulado', nota = 'Pedido N° ' || new.id || ' ' || new.estado,
             revisado_por = auth.uid(), revisado_at = now()
       where id = v_cid;
    end loop;
  end if;
  return null;
end $$;
revoke execute on function public.pedido_beneficios() from public, anon, authenticated;
drop trigger if exists pedidos_beneficios on public.pedidos;
create trigger pedidos_beneficios after update of estado on public.pedidos
  for each row execute function public.pedido_beneficios();

-- 7) VALIDAR VOUCHER EN LA CAJA: también muestra el nombre del cliente aunque no sea socio
--    (los vouchers de carga se compran sin sumarse al club).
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
    'socio', coalesce(
      (select jsonb_build_object('numero', s.numero, 'dni', s.dni, 'nombre', p.nombre)
         from public.club_socios s join public.profiles p on p.id = s.user_id where s.user_id = v.user_id),
      (select jsonb_build_object('numero', null, 'dni', null, 'nombre', p.nombre)
         from public.profiles p where p.id = v.user_id)));
end $$;
