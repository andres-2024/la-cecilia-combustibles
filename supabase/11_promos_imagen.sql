-- =====================================================================
--  Migración 11 — Imágenes en las promociones del carrusel
--  · Cada promoción puede tener una imagen (se muestra de fondo, con el
--    título y el botón encima).
--  · Las imágenes se guardan en el bucket PÚBLICO "promos" (se ven en el
--    sitio sin iniciar sesión). Las sube el personal (encargado o super
--    admin) y solo el super admin las borra.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos.
-- =====================================================================

-- 15.1 Nombre del archivo de la imagen (dentro del bucket "promos")
alter table public.promociones add column if not exists imagen text;
alter table public.promociones drop constraint if exists promociones_imagen_check;
alter table public.promociones add constraint promociones_imagen_check
  check (imagen is null or imagen ~ '^[a-z0-9-]{8,60}\.(webp|jpg|png)$');

-- 15.2 Bucket público para las imágenes (máx. 5 MB; el panel las achica antes de subirlas)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('promos', 'promos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists promos_subir  on storage.objects;
drop policy if exists promos_ver    on storage.objects;
drop policy if exists promos_borrar on storage.objects;
create policy promos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'promos' and public.es_staff());
create policy promos_ver on storage.objects for select to authenticated
  using (bucket_id = 'promos');
create policy promos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'promos' and public.es_admin());
