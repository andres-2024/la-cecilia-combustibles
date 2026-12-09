-- =====================================================================
--  Migración 09 — Ficha completa de clientes
--  · Apellido por separado (registro y "Mis datos").
--  · Panel → Clientes: nombre, apellido, DNI, N° de socio, puntos, teléfono,
--    correo, cumpleaños, vehículos y permisos de contacto (encargado y super admin).
--  · Suscriptores con los datos de su cuenta.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Requiere 06 y 07. Se puede repetir. No borra datos.
-- =====================================================================

-- 13.1 Apellido por separado (antes se guardaba todo en "nombre")
alter table public.profiles add column if not exists apellido text not null default '';
alter table public.profiles drop constraint if exists profiles_apellido_check;
alter table public.profiles add constraint profiles_apellido_check check (length(apellido) <= 80);

-- Al registrarse se guardan nombre y apellido por separado.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nombre, apellido, email)
  values (new.id, coalesce(left(trim(new.raw_user_meta_data->>'nombre'), 80), ''),
          coalesce(left(trim(new.raw_user_meta_data->>'apellido'), 80), ''), new.email)
  on conflict (id) do nothing;
  return new;
end $$;

-- 13.2 "Mis datos": el cliente también puede corregir su nombre y apellido.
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
revoke all on function public.perfil_guardar(text,date,boolean,boolean,text,text) from public, anon;
grant execute on function public.perfil_guardar(text,date,boolean,boolean,text,text) to authenticated;

-- 13.3 Ficha completa de clientes (solo encargado y super admin)
create or replace function public.clientes_listado(p_texto text default null)
returns table (user_id uuid, nombre text, apellido text, email text, rol text, alta timestamptz,
               dni text, numero text, saldo int, telefono text, fecha_nacimiento date,
               acepta_whatsapp boolean, acepta_email boolean, vehiculos jsonb, pedidos int)
language plpgsql stable security definer set search_path = public as $$
declare v_t text := trim(coalesce(p_texto, '')); v_dig text := regexp_replace(coalesce(p_texto, ''), '\D', '', 'g');
begin
  perform public.club_exigir_staff();
  return query
    select pr.id, pr.nombre, pr.apellido, pr.email, pr.rol, pr.created_at,
           s.dni, s.numero, case when s.user_id is null then null else public.club_saldo_de(pr.id) end,
           cp.telefono, cp.fecha_nacimiento, coalesce(cp.acepta_whatsapp, false), coalesce(cp.acepta_email, false),
           coalesce((select jsonb_agg(jsonb_build_object('tipo', v.tipo, 'marca', v.marca, 'modelo', v.modelo, 'anio', v.anio,
                                                         'combustible', v.combustible, 'km', v.km, 'ultimo_aceite', v.ultimo_aceite)
                                      order by v.created_at)
                     from public.clientes_vehiculos v where v.user_id = pr.id), '[]'::jsonb),
           (select count(*)::int from public.pedidos pe where pe.user_id = pr.id)
    from public.profiles pr
    left join public.club_socios s on s.user_id = pr.id
    left join public.clientes_perfil cp on cp.user_id = pr.id
    where v_t = ''
       or (pr.nombre || ' ' || pr.apellido) ilike '%' || v_t || '%'
       or pr.email ilike '%' || v_t || '%'
       or upper(s.numero) = upper(v_t)
       or (length(v_dig) >= 6 and (s.dni = v_dig or cp.telefono like '%' || v_dig || '%'))
       or exists (select 1 from public.clientes_vehiculos v where v.user_id = pr.id
                  and (v.marca || ' ' || coalesce(v.modelo, '')) ilike '%' || v_t || '%')
    order by pr.created_at desc
    limit 500;
end $$;

-- 13.4 Suscriptores con los datos de su cuenta (si se registraron con el mismo correo)
create or replace function public.suscriptores_listado()
returns table (id bigint, email text, created_at timestamptz, tiene_cuenta boolean, nombre text, apellido text,
               telefono text, dni text, numero text, acepta_email boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.club_exigir_staff();
  return query
    select su.id, su.email, su.created_at, pr.id is not null, pr.nombre, pr.apellido, cp.telefono, s.dni, s.numero,
           coalesce(cp.acepta_email, false)
    from public.suscriptores su
    left join public.profiles pr on lower(pr.email) = lower(su.email)
    left join public.clientes_perfil cp on cp.user_id = pr.id
    left join public.club_socios s on s.user_id = pr.id
    order by su.created_at desc;
end $$;

do $$
declare f text;
begin
  foreach f in array array['clientes_listado(text)', 'suscriptores_listado()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
