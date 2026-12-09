-- =====================================================================
--  Migración 05 — Voucher de bienvenida del club (20% en la primera carga)
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Requiere 04_club.sql. Se puede repetir sin problemas. No borra datos.
-- =====================================================================
-- 10.15 Voucher de bienvenida (20% en la primera carga) al sumarse al club
--   Reemplaza al formulario "Regístrate y obtén 20%" que solo guardaba el correo.
alter table public.club_config add column if not exists voucher_bienvenida_pct int not null default 20;
alter table public.club_config add column if not exists dias_voucher_bienvenida int not null default 30;
alter table public.club_config drop constraint if exists club_config_vb_pct_check;
alter table public.club_config add constraint club_config_vb_pct_check check (voucher_bienvenida_pct between 0 and 100);
alter table public.club_config drop constraint if exists club_config_vb_dias_check;
alter table public.club_config add constraint club_config_vb_dias_check check (dias_voucher_bienvenida between 1 and 365);

alter table public.club_vouchers add column if not exists tipo text not null default 'canje';
alter table public.club_vouchers drop constraint if exists club_vouchers_tipo_check;
alter table public.club_vouchers add constraint club_vouchers_tipo_check check (tipo in ('canje','bienvenida','cumpleanos','aceite'));
-- Un solo voucher de bienvenida por socio
create unique index if not exists club_vouchers_bienvenida_uq on public.club_vouchers (user_id) where tipo = 'bienvenida';

-- Genera un código de voucher único (LCV-XXXX-XXXX).
create or replace function public.club_nuevo_codigo()
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_codigo text;
begin
  loop
    v_codigo := 'LCV-' || upper(substr(md5(gen_random_uuid()::text), 1, 4)) || '-'
                       || upper(substr(md5(gen_random_uuid()::text), 1, 4));
    exit when not exists (select 1 from public.club_vouchers where codigo = v_codigo);
  end loop;
  return v_codigo;
end $$;
revoke all on function public.club_nuevo_codigo() from public, anon, authenticated;

-- Crea el voucher de bienvenida (20% en la primera carga) para un socio, si corresponde.
create or replace function public.club_dar_voucher_bienvenida(p_user uuid)
returns public.club_vouchers language plpgsql security definer set search_path = public as $$
declare v_cfg public.club_config; v public.club_vouchers;
begin
  select * into v_cfg from public.club_config where id = 1;
  if v_cfg.voucher_bienvenida_pct <= 0 then return null; end if;
  if exists (select 1 from public.club_vouchers where user_id = p_user and tipo = 'bienvenida') then return null; end if;
  insert into public.club_vouchers (user_id, codigo, tipo, nombre, porcentaje, puntos, condicion, vence_at)
  values (p_user, public.club_nuevo_codigo(), 'bienvenida',
          'Voucher de bienvenida ' || v_cfg.voucher_bienvenida_pct || '%', v_cfg.voucher_bienvenida_pct, 0,
          'Válido para tu primera carga de combustible.',
          ((public.hoy_ar() + v_cfg.dias_voucher_bienvenida + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  returning * into v;
  return v;
end $$;
revoke all on function public.club_dar_voucher_bienvenida(uuid) from public, anon, authenticated;

create or replace function public.club_unirme(p_dni text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_dni text := regexp_replace(coalesce(p_dni, ''), '\D', '', 'g');
  v_num text;
  v_bienvenida int;
  v_voucher public.club_vouchers;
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
  v_voucher := public.club_dar_voucher_bienvenida(v_uid);
  return jsonb_build_object('numero', v_num, 'puntos', v_bienvenida,
                            'voucher', case when v_voucher.id is null then null else to_jsonb(v_voucher) end);
exception when unique_violation then
  raise exception 'Ese DNI ya está asociado a otra cuenta del club.';
end $$;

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

  v_codigo := public.club_nuevo_codigo();

  insert into public.club_vouchers (user_id, codigo, canje_id, nombre, porcentaje, puntos, condicion, vence_at)
  values (v_uid, v_codigo, v_op.id, v_op.nombre, v_op.porcentaje, v_op.puntos, v_op.condicion,
          ((public.hoy_ar() + v_cfg.dias_voucher + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  returning * into v_v;
  return to_jsonb(v_v) || jsonb_build_object('saldo', public.club_saldo_de(v_uid));
end $$;

create or replace function public.club_anular_voucher(p_codigo text, p_devolver boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.club_vouchers;
begin
  perform public.club_exigir_admin();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  if v.estado <> 'vigente' then raise exception 'Solo se pueden anular vouchers vigentes.'; end if;
  update public.club_vouchers set estado = 'anulado' where id = v.id;
  if p_devolver and v.puntos > 0 then
    insert into public.club_lotes (user_id, origen, detalle, puntos, restantes, vence_at)
    values (v.user_id, 'ajuste', 'Devolución del voucher ' || v.codigo, v.puntos, v.puntos, public.club_vence(public.hoy_ar()));
  end if;
  return jsonb_build_object('codigo', v.codigo, 'estado', 'anulado', 'devueltos', case when p_devolver and v.puntos > 0 then v.puntos else 0 end);
end $$;

-- Socios que se sumaron antes de este cambio: también reciben su voucher de bienvenida.
do $$ begin
  perform public.club_dar_voucher_bienvenida(s.user_id)
  from public.club_socios s
  where not exists (select 1 from public.club_vouchers v where v.user_id = s.user_id and v.tipo = 'bienvenida');
end $$;

-- Textos del carrusel que prometían un envío por correo
update public.promociones
   set descripcion = 'Súmate a La Cecilia Club y recibe tu voucher al instante en tu cuenta.',
       enlace = coalesce(enlace, '#club'), boton = coalesce(boton, 'Quiero mi voucher')
 where descripcion ilike '%voucher por correo%'
    or (titulo = '20% en tu primera carga' and enlace is null);
