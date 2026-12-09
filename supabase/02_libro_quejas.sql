-- =====================================================================
--  Migración 02 — Libro de quejas v2 (apellido, teléfono, envío en PDF)
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir sin problemas. No borra datos existentes.
-- =====================================================================
-- ---------------------------------------------------------------------
-- 5. Libro de quejas y sugerencias (público, vía función)
--    Cada mensaje se guarda aquí y la Edge Function "enviar-reclamo"
--    lo envía en PDF al correo institucional.
-- ---------------------------------------------------------------------
create table if not exists public.reclamos (
  id         bigint generated always as identity primary key,
  numero     text unique,
  nombre     text not null check (length(trim(nombre)) between 2 and 80),
  email      text check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  tipo       text not null check (tipo in ('Queja','Sugerencia','Felicitación')),
  sector     text not null check (sector in ('Mini-Mercado','Playa de combustibles')),
  detalle    text not null check (length(trim(detalle)) between 10 and 2000),
  estado     text not null default 'abierto' check (estado in ('abierto','en revisión','resuelto')),
  created_at timestamptz not null default now()
);

-- Campos agregados en la versión 2 (se aplican también a bases ya creadas)
alter table public.reclamos add column if not exists apellido       text not null default '';
alter table public.reclamos add column if not exists telefono       text;
alter table public.reclamos add column if not exists pdf_enviado    boolean not null default false;
alter table public.reclamos add column if not exists pdf_enviado_at timestamptz;
alter table public.reclamos add column if not exists pdf_intento_at timestamptz;
alter table public.reclamos add column if not exists pdf_error      text;
alter table public.reclamos alter column email drop not null;

alter table public.reclamos drop constraint if exists reclamos_apellido_check;
alter table public.reclamos add  constraint reclamos_apellido_check
  check (apellido = '' or length(trim(apellido)) between 2 and 80);
alter table public.reclamos drop constraint if exists reclamos_telefono_check;
alter table public.reclamos add  constraint reclamos_telefono_check
  check (telefono is null or (telefono ~ '^\+?[0-9()\s.-]+$'
         and length(regexp_replace(telefono, '\D', '', 'g')) between 8 and 15));
-- Al menos un dato de contacto: teléfono o correo
alter table public.reclamos drop constraint if exists reclamos_contacto_check;
alter table public.reclamos add  constraint reclamos_contacto_check
  check (num_nonnulls(email, telefono) >= 1);

create index if not exists reclamos_created_idx on public.reclamos (created_at);

alter table public.reclamos enable row level security;
drop policy if exists reclamos_leer   on public.reclamos;
drop policy if exists reclamos_editar on public.reclamos;
drop policy if exists reclamos_borrar on public.reclamos;
create policy reclamos_leer on public.reclamos for select using (public.es_staff());
create policy reclamos_editar on public.reclamos for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy reclamos_borrar on public.reclamos for delete to authenticated
  using (public.es_admin());

-- Versión anterior de la función (5 parámetros): se reemplaza.
drop function if exists public.crear_reclamo(text,text,text,text,text);

-- Devuelve el número de seguimiento sin dar acceso de lectura a la tabla.
create or replace function public.crear_reclamo(
  p_nombre text, p_apellido text, p_telefono text, p_email text,
  p_tipo text, p_sector text, p_detalle text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id   bigint;
  v_num  text;
  v_tel  text := nullif(regexp_replace(trim(coalesce(p_telefono, '')), '\s+', ' ', 'g'), '');
  v_mail text := nullif(lower(trim(coalesce(p_email, ''))), '');
  -- Últimos 10 dígitos: "+54 9 3772 406053" y "3772 406053" cuentan como el mismo número.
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

  -- Anti-spam: máximo 3 mensajes por hora con el mismo teléfono o correo.
  if (select count(*) from public.reclamos r
       where r.created_at > now() - interval '1 hour'
         and ((v_mail is not null and r.email = v_mail)
           or (v_tel is not null and right(regexp_replace(coalesce(r.telefono, ''), '\D', '', 'g'), 10) = v_dig))) >= 3 then
    raise exception 'Ya recibimos varios mensajes con estos datos. Intenta de nuevo más tarde.';
  end if;

  insert into public.reclamos (nombre, apellido, telefono, email, tipo, sector, detalle)
  values (trim(p_nombre), trim(p_apellido), v_tel, v_mail, p_tipo, p_sector, trim(p_detalle))
  returning id into v_id;
  v_num := 'LC-' || extract(year from now())::int || '-' || lpad(v_id::text, 6, '0');
  update public.reclamos set numero = v_num where id = v_id;
  return v_num;
end $$;

grant execute on function public.crear_reclamo(text,text,text,text,text,text,text) to anon, authenticated;
