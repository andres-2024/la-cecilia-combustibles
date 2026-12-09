-- =====================================================================
--  Migración 13 — Celular obligatorio y opción "No tengo familiares"
--  · El celular se pide al crear la cuenta (se guarda en "Mis datos").
--  · A quienes ya tienen cuenta sin celular, el sitio se lo pide al ingresar
--    (perfil_guardar_celular) y "Mis datos" no se guarda sin celular.
--  · "Mi familia" pasa a ser un paso del perfil: se completa cargando un
--    familiar o marcando "No tengo familiares para cargar".
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Requiere 06, 09 y 10. Se puede repetir. No borra datos.
-- =====================================================================

-- 17.1 "No tengo familiares para cargar"
alter table public.clientes_perfil add column if not exists sin_familia boolean not null default false;

-- 17.2 Al registrarse: nombre, apellido y celular (el celular va a "Mis datos")
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_tel text := regexp_replace(coalesce(new.raw_user_meta_data->>'telefono', ''), '\D', '', 'g');
begin
  insert into public.profiles (id, nombre, apellido, email)
  values (new.id, coalesce(left(trim(new.raw_user_meta_data->>'nombre'), 80), ''),
          coalesce(left(trim(new.raw_user_meta_data->>'apellido'), 80), ''), new.email)
  on conflict (id) do nothing;
  if v_tel ~ '^[0-9]{10}$' then
    insert into public.clientes_perfil (user_id, telefono) values (new.id, v_tel)
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;

-- Quienes se registraron con celular antes de ejecutar esta migración: se copia a "Mis datos".
insert into public.clientes_perfil as p (user_id, telefono)
select u.id, regexp_replace(u.raw_user_meta_data->>'telefono', '\D', '', 'g')
from auth.users u join public.profiles pr on pr.id = u.id
where regexp_replace(coalesce(u.raw_user_meta_data->>'telefono', ''), '\D', '', 'g') ~ '^[0-9]{10}$'
on conflict (user_id) do update set telefono = coalesce(p.telefono, excluded.telefono);

-- 17.3 Guardar solo el celular (aviso al ingresar para cuentas que no lo tienen)
create or replace function public.perfil_guardar_celular(p_telefono text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_tel text := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if v_tel !~ '^[0-9]{10}$' then
    raise exception 'Revisa tu celular: código de área y número suman 10 dígitos (sin 0 ni 15).';
  end if;
  insert into public.clientes_perfil as p (user_id, telefono, updated_at) values (v_uid, v_tel, now())
  on conflict (user_id) do update set telefono = excluded.telefono, updated_at = now();
  return public.perfil_resumen();
end $$;

-- 17.4 Marcar o desmarcar "No tengo familiares para cargar"
create or replace function public.perfil_sin_familia(p_sin boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if coalesce(p_sin, false) and exists (select 1 from public.clientes_familia where user_id = v_uid) then
    raise exception 'Ya tienes familiares cargados. Para marcar esta opción, primero quítalos.';
  end if;
  insert into public.clientes_perfil as p (user_id, sin_familia, updated_at) values (v_uid, coalesce(p_sin, false), now())
  on conflict (user_id) do update set sin_familia = excluded.sin_familia, updated_at = now();
  return public.perfil_resumen();
end $$;

-- Al cargar un familiar, la opción "No tengo familiares" se desmarca sola.
create or replace function public.familia_tras_alta()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.clientes_perfil set sin_familia = false where user_id = new.user_id and sin_familia;
  return null;
end $$;
drop trigger if exists clientes_familia_alta on public.clientes_familia;
create trigger clientes_familia_alta after insert on public.clientes_familia
  for each row execute function public.familia_tras_alta();
revoke all on function public.familia_tras_alta() from public, anon, authenticated;

-- 17.5 "Mis datos" no se guarda sin celular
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
  if p_nombre is not null and (v_nom is null or length(v_nom) < 2 or length(v_nom) > 80) then
    raise exception 'Ingresa tu nombre (entre 2 y 80 letras).';
  end if;
  if p_apellido is not null and (v_ape is null or length(v_ape) < 2 or length(v_ape) > 80) then
    raise exception 'Ingresa tu apellido (entre 2 y 80 letras).';
  end if;
  if v_tel is null then raise exception 'Ingresa tu celular: es obligatorio.'; end if;
  if v_tel !~ '^[0-9]{10}$' then
    raise exception 'Revisa tu celular: código de área y número suman 10 dígitos (sin 0 ni 15).';
  end if;
  if p_nacimiento is not null and (p_nacimiento > v_hoy - interval '16 years' or p_nacimiento < date '1920-01-01') then
    raise exception 'Revisa tu fecha de nacimiento (debes tener 16 años o más).';
  end if;
  select * into v_ant from public.clientes_perfil where user_id = v_uid for update;
  if v_ant.fecha_nacimiento is not null and p_nacimiento is distinct from v_ant.fecha_nacimiento then
    raise exception 'Tu fecha de nacimiento ya está registrada. Si hay un error, pide que la corrijan en la estación.';
  end if;
  if v_nom is not null or v_ape is not null then
    update public.profiles set nombre = coalesce(v_nom, nombre), apellido = coalesce(v_ape, apellido) where id = v_uid;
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

-- 17.6 "Mis datos" devuelve también si marcó "No tengo familiares"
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
    'familia', coalesce((select jsonb_agg(to_jsonb(f) order by f.mes, f.dia, f.id) from public.clientes_familia f where f.user_id = v_uid), '[]'::jsonb),
    'sin_familia', coalesce(v_p.sin_familia, false),
    'premio_nuevo', v_premio,
    'voucher_cumple', case when v_cumple.id is null then null else to_jsonb(v_cumple) end);
end $$;

do $$
declare f text;
begin
  foreach f in array array['perfil_guardar_celular(text)', 'perfil_sin_familia(boolean)', 'perfil_resumen()',
                           'perfil_guardar(text,date,boolean,boolean,text,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
