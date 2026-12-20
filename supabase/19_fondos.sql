-- =====================================================================
--  Migración 19 — Foto de fondo de las secciones del sitio
--  · Tabla "fondos": una fila por sección (Mini-Mercado y Playa de
--    combustibles) con su foto y qué tan suave se ve. Sin foto, la sección
--    se ve como siempre.
--  · Las fotos se guardan en el bucket PÚBLICO "fondos" (se ven sin iniciar
--    sesión). Las filas ya vienen creadas: solo el super admin las modifica
--    y nadie agrega ni borra filas desde la página.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos.
-- =====================================================================

create table if not exists public.fondos (
  id         bigint generated always as identity primary key,
  seccion    text not null unique check (seccion in ('mercado','playa')),
  imagen     text check (imagen is null or imagen ~ '^[a-z0-9-]{8,60}\.(webp|jpg|png)$'),
  intensidad text not null default 'suave' check (intensidad in ('suave','media','fuerte')),
  activo     boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.fondos (seccion) values ('mercado'), ('playa') on conflict (seccion) do nothing;

alter table public.fondos enable row level security;
drop trigger if exists fondos_updated on public.fondos;
create trigger fondos_updated before update on public.fondos for each row execute function public.tocar_updated_at();
drop policy if exists fondos_leer   on public.fondos;
drop policy if exists fondos_editar on public.fondos;
create policy fondos_leer   on public.fondos for select using (activo or public.es_staff());
create policy fondos_editar on public.fondos for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- Bucket público para las fotos (máx. 5 MB; el panel las achica antes de subirlas)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fondos', 'fondos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists fondos_img_subir  on storage.objects;
drop policy if exists fondos_img_ver    on storage.objects;
drop policy if exists fondos_img_borrar on storage.objects;
create policy fondos_img_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'fondos' and public.es_admin());
create policy fondos_img_ver on storage.objects for select to authenticated
  using (bucket_id = 'fondos');
create policy fondos_img_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'fondos' and public.es_admin());

notify pgrst, 'reload schema';
