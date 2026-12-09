-- =====================================================================
--  Migración 15 — Endurecimiento de seguridad (revisión de seguridad)
--  Hallazgos que corrige (todos verificados con ataques reales en una copia de la base):
--   · Libro de quejas: el límite "3 por hora" era por teléfono/correo, así que un bot
--     cambiando el teléfono podía mandar cientos de mensajes (y cientos de correos).
--     → ahora hay además un tope GLOBAL por hora y por día.
--   · Suscriptores: aceptaba correos de 100 KB y cualquier cantidad de altas por segundo.
--     → largo máximo 254 (el estándar) y tope GLOBAL por hora y por día.
--   · Las funciones de "disparador" (triggers) quedaban visibles como llamables desde la API.
--     → se les quita el permiso de ejecución directa (los triggers siguen funcionando).
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos.
-- =====================================================================

-- 1) Suscriptores: largo máximo del correo (no se rechazan filas viejas: NOT VALID las deja pasar)
alter table public.suscriptores drop constraint if exists suscriptores_email_largo;
alter table public.suscriptores add constraint suscriptores_email_largo check (length(email) <= 254) not valid;

create index if not exists suscriptores_created_idx on public.suscriptores (created_at);
create index if not exists reclamos_created_idx     on public.reclamos (created_at);

-- 2) Suscriptores: tope global de altas (anti-inundación). Ajusta los números si algún día hace falta.
create or replace function public.suscriptores_tope()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.suscriptores where created_at > now() - interval '1 hour') >= 60
  or (select count(*) from public.suscriptores where created_at > now() - interval '1 day')  >= 300 then
    raise exception 'Hay muchas suscripciones en este momento. Intenta de nuevo más tarde.' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists suscriptores_tope on public.suscriptores;
create trigger suscriptores_tope before insert on public.suscriptores
  for each row execute function public.suscriptores_tope();

-- 3) Libro de quejas: mismo cuerpo que antes + tope global (30 por hora, 150 por día)
create or replace function public.crear_reclamo(
  p_nombre text, p_apellido text, p_telefono text, p_email text,
  p_tipo text, p_sector text, p_detalle text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id   bigint;
  v_num  text;
  v_tel  text := nullif(regexp_replace(trim(coalesce(p_telefono, '')), '\s+', ' ', 'g'), '');
  v_mail text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_dig  text := right(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), 10);
begin
  if length(trim(coalesce(p_nombre, ''))) < 2 then
    raise exception 'Ingresa tu nombre.';
  end if;
  if length(trim(coalesce(p_apellido, ''))) < 2 then
    raise exception 'Ingresa tu apellido.';
  end if;
  if v_tel is null and v_mail is null then
    raise exception 'Ingresa un teléfono o un correo electrónico.';
  end if;

  -- Anti-spam por persona: máximo 3 mensajes por hora con el mismo teléfono o correo.
  if (select count(*) from public.reclamos r
       where r.created_at > now() - interval '1 hour'
         and ((v_mail is not null and r.email = v_mail)
           or (v_tel is not null and right(regexp_replace(coalesce(r.telefono, ''), '\D', '', 'g'), 10) = v_dig))) >= 3 then
    raise exception 'Ya recibimos varios mensajes con estos datos. Intenta de nuevo más tarde.';
  end if;

  -- Anti-inundación global: un bot que cambie de teléfono/correo en cada envío no pasa de aquí.
  if (select count(*) from public.reclamos where created_at > now() - interval '1 hour') >= 30
  or (select count(*) from public.reclamos where created_at > now() - interval '1 day')  >= 150 then
    raise exception 'Estamos recibiendo muchos mensajes en este momento. Intenta de nuevo en un rato o escríbenos por WhatsApp.';
  end if;

  insert into public.reclamos (nombre, apellido, telefono, email, tipo, sector, detalle)
  values (trim(p_nombre), trim(p_apellido), v_tel, v_mail, p_tipo, p_sector, trim(p_detalle))
  returning id into v_id;
  v_num := 'LC-' || extract(year from now())::int || '-' || lpad(v_id::text, 6, '0');
  update public.reclamos set numero = v_num where id = v_id;
  return v_num;
end $$;

grant execute on function public.crear_reclamo(text,text,text,text,text,text,text) to anon, authenticated;

-- 4) Las funciones de disparador no se llaman desde la API: se les quita el permiso de ejecución.
do $$
declare f text;
begin
  foreach f in array array['handle_new_user()','proteger_rol()','marcar_revision()','pedido_marcar_estado()',
                           'tocar_updated_at()','suscriptores_tope()'] loop
    begin
      execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    exception when undefined_function then null;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';
