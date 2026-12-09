-- =====================================================================
--  Migración 06 — "Mis datos" del cliente y campañas
--  · Perfil: teléfono, fecha de nacimiento y permisos de contacto.
--  · Vehículos del cliente (para ofrecer el cambio de aceite).
--  · Voucher de cumpleaños, puntos por completar el perfil y
--    oferta de aceite con descuento.
--  · Listados para el personal: cumpleaños del mes y vehículos que
--    necesitan cambio de aceite.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Requiere 04_club.sql y 05_bienvenida_club.sql. Se puede repetir. No borra datos.
-- =====================================================================

-- 11.1 Reglas nuevas (se editan en Panel → Club → Reglas)
alter table public.club_config add column if not exists puntos_perfil       int not null default 20;
alter table public.club_config add column if not exists voucher_cumple_pct  int not null default 15;
alter table public.club_config add column if not exists dias_voucher_cumple int not null default 30;
alter table public.club_config add column if not exists voucher_aceite_pct  int not null default 10;
alter table public.club_config add column if not exists dias_voucher_aceite int not null default 15;
alter table public.club_config add column if not exists meses_aceite        int not null default 6;
alter table public.club_config drop constraint if exists club_config_campanas_check;
alter table public.club_config add constraint club_config_campanas_check check (
  puntos_perfil between 0 and 100000
  and voucher_cumple_pct between 0 and 100 and dias_voucher_cumple between 1 and 365
  and voucher_aceite_pct between 0 and 100 and dias_voucher_aceite between 1 and 365
  and meses_aceite between 1 and 36);

-- Nuevos tipos de voucher y de lote de puntos
alter table public.club_vouchers add column if not exists periodo text;
alter table public.club_vouchers drop constraint if exists club_vouchers_tipo_check;
alter table public.club_vouchers add constraint club_vouchers_tipo_check
  check (tipo in ('canje','bienvenida','cumpleanos','aceite'));
-- Un solo voucher de cumpleaños por socio y por año
create unique index if not exists club_vouchers_cumple_uq on public.club_vouchers (user_id, periodo) where tipo = 'cumpleanos';

alter table public.club_lotes drop constraint if exists club_lotes_origen_check;
alter table public.club_lotes add constraint club_lotes_origen_check
  check (origen in ('bienvenida','consumo','ajuste','perfil'));

alter table public.profiles add column if not exists apellido text not null default '';

-- 11.2 Perfil del cliente (solo se escribe con perfil_guardar)
create table if not exists public.clientes_perfil (
  user_id               uuid primary key references public.profiles(id) on delete cascade,
  telefono              text check (telefono ~ '^[0-9]{10}$'),          -- código de área + número, sin 0 ni 15
  fecha_nacimiento      date,
  nacimiento_cargado_at timestamptz,
  acepta_whatsapp       boolean not null default false,
  acepta_email          boolean not null default false,
  consentimiento_at     timestamptz,                                    -- última vez que cambió los permisos
  premio_at             timestamptz,                                    -- cuándo recibió los puntos por completar
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- 11.3 Vehículos del cliente
create table if not exists public.clientes_vehiculos (
  id            bigint generated always as identity primary key,
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  tipo          text not null check (tipo in ('auto','camioneta','moto','utilitario','camion')),
  marca         text not null check (length(trim(marca)) between 2 and 40),
  modelo        text check (modelo is null or length(trim(modelo)) between 1 and 60),
  anio          int  check (anio is null or anio between 1950 and 2100),
  combustible   text not null check (combustible in ('nafta','diesel','gnc','hibrido','electrico')),
  km            int  check (km is null or km between 0 and 3000000),
  ultimo_aceite date,                                                   -- mes del último cambio de aceite
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists clientes_vehiculos_user_idx on public.clientes_vehiculos (user_id);

alter table public.clientes_perfil    enable row level security;
alter table public.clientes_vehiculos enable row level security;
revoke all on public.clientes_perfil    from anon;
revoke all on public.clientes_vehiculos from anon;

drop policy if exists clientes_perfil_leer on public.clientes_perfil;
create policy clientes_perfil_leer on public.clientes_perfil for select to authenticated
  using (user_id = auth.uid() or public.es_staff());

drop policy if exists clientes_vehiculos_leer   on public.clientes_vehiculos;
drop policy if exists clientes_vehiculos_crear  on public.clientes_vehiculos;
drop policy if exists clientes_vehiculos_editar on public.clientes_vehiculos;
drop policy if exists clientes_vehiculos_borrar on public.clientes_vehiculos;
create policy clientes_vehiculos_leer   on public.clientes_vehiculos for select to authenticated
  using (user_id = auth.uid() or public.es_staff());
create policy clientes_vehiculos_crear  on public.clientes_vehiculos for insert to authenticated
  with check (user_id = auth.uid());
create policy clientes_vehiculos_editar on public.clientes_vehiculos for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy clientes_vehiculos_borrar on public.clientes_vehiculos for delete to authenticated
  using (user_id = auth.uid());

-- Validaciones de los vehículos: máximo 5 por cliente, fechas coherentes, textos limpios.
create or replace function public.vehiculo_validar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.marca  := trim(new.marca);
  new.modelo := nullif(trim(coalesce(new.modelo, '')), '');
  if new.ultimo_aceite is not null then
    new.ultimo_aceite := date_trunc('month', new.ultimo_aceite)::date;
    if new.ultimo_aceite > public.hoy_ar() then raise exception 'El último cambio de aceite no puede ser una fecha futura.'; end if;
    if new.ultimo_aceite < date '2000-01-01' then raise exception 'Revisa la fecha del último cambio de aceite.'; end if;
  end if;
  if new.anio is not null and new.anio > extract(year from public.hoy_ar())::int + 1 then
    raise exception 'Revisa el año del vehículo.';
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from public.clientes_vehiculos where user_id = new.user_id) >= 5 then
      raise exception 'Puedes cargar hasta 5 vehículos.';
    end if;
  else
    new.user_id := old.user_id;            -- un vehículo no cambia de dueño
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists clientes_vehiculos_validar on public.clientes_vehiculos;
create trigger clientes_vehiculos_validar before insert or update on public.clientes_vehiculos
  for each row execute function public.vehiculo_validar();

-- 11.4 Premio por completar el perfil (teléfono + cumpleaños + un vehículo), una sola vez y solo socios.
create or replace function public.perfil_dar_premio(p_user uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_pts int; v_ok boolean;
begin
  select puntos_perfil into v_pts from public.club_config where id = 1;
  if coalesce(v_pts, 0) <= 0 then return 0; end if;
  if not exists (select 1 from public.club_socios where user_id = p_user) then return 0; end if;
  select p.telefono is not null and p.fecha_nacimiento is not null and p.premio_at is null
     and exists (select 1 from public.clientes_vehiculos v where v.user_id = p_user)
    into v_ok
    from public.clientes_perfil p where p.user_id = p_user for update;
  if not coalesce(v_ok, false) then return 0; end if;
  update public.clientes_perfil set premio_at = now() where user_id = p_user;
  insert into public.club_lotes (user_id, origen, detalle, puntos, restantes, vence_at)
  values (p_user, 'perfil', 'Puntos por completar tus datos', v_pts, v_pts, public.club_vence(public.hoy_ar()));
  return v_pts;
end $$;
revoke all on function public.perfil_dar_premio(uuid) from public, anon, authenticated;

-- 11.5 Voucher de cumpleaños: se entrega en el mes del cumpleaños, uno por año.
--      La fecha debe estar cargada hace 30 días o más (evita que alguien la invente para recibir el regalo).
create or replace function public.club_dar_voucher_cumple(p_user uuid)
returns public.club_vouchers language plpgsql security definer set search_path = public as $$
declare
  v_cfg public.club_config; v_p public.clientes_perfil; v public.club_vouchers;
  v_hoy date := public.hoy_ar();
  v_anio text := extract(year from public.hoy_ar())::text;
begin
  select * into v_cfg from public.club_config where id = 1;
  if v_cfg.voucher_cumple_pct <= 0 then return null; end if;
  if not exists (select 1 from public.club_socios where user_id = p_user) then return null; end if;
  select * into v_p from public.clientes_perfil where user_id = p_user;
  if v_p.fecha_nacimiento is null then return null; end if;
  if extract(month from v_p.fecha_nacimiento) <> extract(month from v_hoy) then return null; end if;
  if v_p.nacimiento_cargado_at > now() - interval '30 days' then return null; end if;
  select * into v from public.club_vouchers where user_id = p_user and tipo = 'cumpleanos' and periodo = v_anio;
  if v.id is not null then return v; end if;
  insert into public.club_vouchers (user_id, codigo, tipo, periodo, nombre, porcentaje, puntos, condicion, vence_at)
  values (p_user, public.club_nuevo_codigo(), 'cumpleanos', v_anio,
          '¡Feliz cumpleaños! ' || v_cfg.voucher_cumple_pct || '% de regalo', v_cfg.voucher_cumple_pct, 0,
          'Regalo de cumpleaños. Válido en una compra, por única vez.',
          ((v_hoy + v_cfg.dias_voucher_cumple + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  on conflict do nothing
  returning * into v;
  if v.id is null then  -- otra sesión lo creó en el mismo instante
    select * into v from public.club_vouchers where user_id = p_user and tipo = 'cumpleanos' and periodo = v_anio;
  end if;
  return v;
end $$;
revoke all on function public.club_dar_voucher_cumple(uuid) from public, anon, authenticated;

-- 11.6 Funciones para el cliente
-- Resumen de "Mis datos". Además entrega lo que corresponda (premio y voucher de cumpleaños).
create or replace function public.perfil_resumen()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_premio int; v_cumple public.club_vouchers; v_p public.clientes_perfil;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  v_premio := public.perfil_dar_premio(v_uid);
  v_cumple := public.club_dar_voucher_cumple(v_uid);
  select * into v_p from public.clientes_perfil where user_id = v_uid;
  return jsonb_build_object(
    'perfil', case when v_p.user_id is null then null else to_jsonb(v_p) end,
    'vehiculos', coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at) from public.clientes_vehiculos v where v.user_id = v_uid), '[]'::jsonb),
    'premio_nuevo', v_premio,
    'voucher_cumple', case when v_cumple.id is null then null else to_jsonb(v_cumple) end);
end $$;

-- Guarda teléfono, fecha de nacimiento y permisos. La fecha de nacimiento se carga una sola vez:
-- después solo la cambia un super admin (protege el regalo de cumpleaños).
drop function if exists public.perfil_guardar(text,date,boolean,boolean);
create or replace function public.perfil_guardar(p_telefono text, p_nacimiento date,
                                                 p_whatsapp boolean, p_email boolean,
                                                 p_nombre text default null, p_apellido text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tel text := nullif(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), '');
  v_ant public.clientes_perfil;
  v_hoy date := public.hoy_ar();
  v_nom text := nullif(regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g'), '');
  v_ape text := nullif(regexp_replace(trim(coalesce(p_apellido, '')), '\s+', ' ', 'g'), '');
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  -- Nombre y apellido (opcionales en la llamada: si no vienen, no se cambian)
  if p_nombre is not null and (v_nom is null or length(v_nom) < 2 or length(v_nom) > 80) then
    raise exception 'Ingresa tu nombre (entre 2 y 80 letras).';
  end if;
  if p_apellido is not null and (v_ape is null or length(v_ape) < 2 or length(v_ape) > 80) then
    raise exception 'Ingresa tu apellido (entre 2 y 80 letras).';
  end if;
  if v_nom is not null or v_ape is not null then
    update public.profiles set nombre = coalesce(v_nom, nombre), apellido = coalesce(v_ape, apellido) where id = v_uid;
  end if;
  if v_tel is not null and v_tel !~ '^[0-9]{10}$' then
    raise exception 'Revisa tu celular: código de área y número suman 10 dígitos (sin 0 ni 15).';
  end if;
  if p_nacimiento is not null and (p_nacimiento > v_hoy - interval '16 years' or p_nacimiento < date '1920-01-01') then
    raise exception 'Revisa tu fecha de nacimiento (debes tener 16 años o más).';
  end if;
  if coalesce(p_whatsapp, false) and v_tel is null then
    raise exception 'Para recibir beneficios por WhatsApp, ingresa tu celular.';
  end if;
  select * into v_ant from public.clientes_perfil where user_id = v_uid for update;
  if v_ant.fecha_nacimiento is not null and p_nacimiento is distinct from v_ant.fecha_nacimiento then
    raise exception 'Tu fecha de nacimiento ya está registrada. Si hay un error, pide que la corrijan en la estación.';
  end if;

  insert into public.clientes_perfil as p (user_id, telefono, fecha_nacimiento, nacimiento_cargado_at,
                                           acepta_whatsapp, acepta_email, consentimiento_at, updated_at)
  values (v_uid, v_tel, p_nacimiento, case when p_nacimiento is not null then now() end,
          coalesce(p_whatsapp, false), coalesce(p_email, false), now(), now())
  on conflict (user_id) do update set
    telefono = excluded.telefono,
    fecha_nacimiento = coalesce(p.fecha_nacimiento, excluded.fecha_nacimiento),
    nacimiento_cargado_at = coalesce(p.nacimiento_cargado_at, excluded.nacimiento_cargado_at),
    acepta_whatsapp = excluded.acepta_whatsapp,
    acepta_email = excluded.acepta_email,
    consentimiento_at = case when p.acepta_whatsapp is distinct from excluded.acepta_whatsapp
                               or p.acepta_email is distinct from excluded.acepta_email
                             then now() else p.consentimiento_at end,
    updated_at = now();
  return public.perfil_resumen();
end $$;

-- Al agregar un vehículo se revisa si el perfil quedó completo (premio).
create or replace function public.vehiculo_tras_alta()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.perfil_dar_premio(new.user_id);
  return null;
end $$;
drop trigger if exists clientes_vehiculos_premio on public.clientes_vehiculos;
create trigger clientes_vehiculos_premio after insert on public.clientes_vehiculos
  for each row execute function public.vehiculo_tras_alta();

-- 11.7 Funciones para el personal (campañas)
-- Corrige la fecha de nacimiento de un cliente (solo super admin).
create or replace function public.perfil_corregir_nacimiento(p_user uuid, p_nacimiento date)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.club_exigir_admin();
  if p_nacimiento is null or p_nacimiento > public.hoy_ar() - interval '16 years' or p_nacimiento < date '1920-01-01' then
    raise exception 'Revisa la fecha de nacimiento.';
  end if;
  update public.clientes_perfil set fecha_nacimiento = p_nacimiento, updated_at = now() where user_id = p_user;
  if not found then raise exception 'Ese cliente todavía no cargó sus datos.'; end if;
end $$;

-- Cumpleaños de un mes (1 a 12).
create or replace function public.campana_cumpleanos(p_mes int)
returns table (user_id uuid, nombre text, email text, telefono text, numero text, dia int, cumple int,
               acepta_whatsapp boolean, acepta_email boolean, voucher_codigo text, voucher_estado text,
               voucher_pct int, apto_regalo boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_anio int := extract(year from public.hoy_ar())::int;
begin
  perform public.club_exigir_staff();
  if p_mes not between 1 and 12 then raise exception 'Mes inválido.'; end if;
  return query
    select p.user_id, pr.nombre, pr.email, p.telefono, s.numero,
           extract(day from p.fecha_nacimiento)::int,
           v_anio - extract(year from p.fecha_nacimiento)::int,
           p.acepta_whatsapp, p.acepta_email,
           v.codigo, case when v.id is null then null when v.estado = 'vigente' and v.vence_at <= now() then 'vencido' else v.estado end,
           v.porcentaje,
           (s.user_id is not null and p.nacimiento_cargado_at <= now() - interval '30 days')
    from public.clientes_perfil p
    join public.profiles pr on pr.id = p.user_id
    left join public.club_socios s on s.user_id = p.user_id
    left join public.club_vouchers v on v.user_id = p.user_id and v.tipo = 'cumpleanos' and v.periodo = v_anio::text
    where p.fecha_nacimiento is not null and extract(month from p.fecha_nacimiento) = p_mes
    order by extract(day from p.fecha_nacimiento), pr.nombre;
end $$;

-- Vehículos para ofrecer el cambio de aceite.
--   p_estado: 'toca' (pasaron los meses configurados o no hay dato) | 'pronto' (vence en el próximo mes) | 'todos'
create or replace function public.campana_aceite(p_estado text default 'toca', p_tipo text default null, p_combustible text default null)
returns table (vehiculo_id bigint, user_id uuid, nombre text, email text, telefono text, numero text,
               tipo text, marca text, modelo text, anio int, combustible text, km int, ultimo_aceite date,
               proximo date, acepta_whatsapp boolean, acepta_email boolean, ultima_oferta timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_meses int; v_hoy date := public.hoy_ar();
begin
  perform public.club_exigir_staff();
  select meses_aceite into v_meses from public.club_config where id = 1;
  return query
    select x.* from (
      select v.id, v.user_id, pr.nombre, pr.email, p.telefono, s.numero,
             v.tipo, v.marca, v.modelo, v.anio, v.combustible, v.km, v.ultimo_aceite,
             case when v.ultimo_aceite is null then null else (v.ultimo_aceite + make_interval(months => v_meses))::date end as proximo,
             coalesce(p.acepta_whatsapp, false), coalesce(p.acepta_email, false),
             (select max(o.created_at) from public.club_vouchers o where o.user_id = v.user_id and o.tipo = 'aceite')
      from public.clientes_vehiculos v
      join public.profiles pr on pr.id = v.user_id
      left join public.clientes_perfil p on p.user_id = v.user_id
      left join public.club_socios s on s.user_id = v.user_id
      where v.combustible <> 'electrico'
        and (p_tipo is null or v.tipo = p_tipo)
        and (p_combustible is null or v.combustible = p_combustible)
    ) x
    where coalesce(p_estado, 'todos') = 'todos'
       or (p_estado = 'toca'   and (x.proximo is null or x.proximo <= v_hoy))
       or (p_estado = 'pronto' and x.proximo > v_hoy and x.proximo <= (v_hoy + interval '1 month')::date)
    order by x.proximo nulls first, x.nombre;
end $$;

-- Genera (o devuelve) el voucher de cumpleaños de un socio para enviarlo por WhatsApp o correo.
create or replace function public.campana_voucher_cumple(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.club_vouchers;
begin
  perform public.club_exigir_staff();
  if not exists (select 1 from public.club_socios where user_id = p_user) then
    raise exception 'El cliente no es socio del club: invítalo a sumarse para recibir su regalo.';
  end if;
  v := public.club_dar_voucher_cumple(p_user);
  if v.id is null then
    raise exception 'Este cliente todavía no puede recibir el regalo (no es su mes de cumpleaños o cargó la fecha hace menos de 30 días).';
  end if;
  return to_jsonb(v);
end $$;

-- Genera un voucher de descuento en aceite para un socio (como máximo uno cada 60 días).
create or replace function public.campana_voucher_aceite(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_cfg public.club_config; v public.club_vouchers;
begin
  perform public.club_exigir_staff();
  select * into v_cfg from public.club_config where id = 1;
  if v_cfg.voucher_aceite_pct <= 0 then raise exception 'La oferta de aceite está desactivada en las reglas del club.'; end if;
  if not exists (select 1 from public.club_socios where user_id = p_user) then
    raise exception 'El cliente no es socio del club: invítalo a sumarse para recibir la oferta.';
  end if;
  perform 1 from public.club_socios where user_id = p_user for update;   -- evita dos ofertas simultáneas
  select * into v from public.club_vouchers
   where user_id = p_user and tipo = 'aceite' and created_at > now() - interval '60 days'
   order by created_at desc limit 1;
  if v.id is not null then
    if v.estado = 'vigente' and v.vence_at > now() then return to_jsonb(v) || jsonb_build_object('repetido', true); end if;
    raise exception 'Este cliente ya recibió una oferta de aceite en los últimos 60 días.';
  end if;
  insert into public.club_vouchers (user_id, codigo, tipo, periodo, nombre, porcentaje, puntos, condicion, vence_at)
  values (p_user, public.club_nuevo_codigo(), 'aceite', to_char(public.hoy_ar(), 'YYYY-MM'),
          'Cambio de aceite ' || v_cfg.voucher_aceite_pct || '% off', v_cfg.voucher_aceite_pct, 0,
          'Válido en lubricantes y cambio de aceite, por única vez.',
          ((public.hoy_ar() + v_cfg.dias_voucher_aceite + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  returning * into v;
  return to_jsonb(v);
end $$;

-- Números para planificar campañas.
create or replace function public.campana_resumen()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.club_exigir_staff();
  return jsonb_build_object(
    'clientes',     (select count(*) from public.profiles where rol = 'cliente'),
    'con_perfil',   (select count(*) from public.clientes_perfil),
    'con_telefono', (select count(*) from public.clientes_perfil where telefono is not null),
    'con_cumple',   (select count(*) from public.clientes_perfil where fecha_nacimiento is not null),
    'whatsapp',     (select count(*) from public.clientes_perfil where acepta_whatsapp),
    'email',        (select count(*) from public.clientes_perfil where acepta_email),
    'vehiculos',    (select count(*) from public.clientes_vehiculos),
    'cumple_mes',   (select count(*) from public.clientes_perfil where extract(month from fecha_nacimiento) = extract(month from public.hoy_ar())),
    'por_tipo',     coalesce((select jsonb_object_agg(tipo, n) from (select tipo, count(*) n from public.clientes_vehiculos group by tipo) t), '{}'::jsonb),
    'por_combustible', coalesce((select jsonb_object_agg(combustible, n) from (select combustible, count(*) n from public.clientes_vehiculos group by combustible) t), '{}'::jsonb));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'perfil_resumen()', 'perfil_guardar(text,date,boolean,boolean,text,text)', 'perfil_corregir_nacimiento(uuid,date)',
    'campana_cumpleanos(int)', 'campana_aceite(text,text,text)', 'campana_voucher_cumple(uuid)',
    'campana_voucher_aceite(uuid)', 'campana_resumen()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.vehiculo_validar() from public, anon, authenticated;
revoke all on function public.vehiculo_tras_alta() from public, anon, authenticated;
