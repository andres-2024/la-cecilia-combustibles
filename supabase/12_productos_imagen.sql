-- =====================================================================
--  Migración 12 — Fotos de los productos
--  · Cada producto puede tener una foto (en el catálogo reemplaza al ícono).
--  · Las fotos se guardan en el bucket PÚBLICO "productos" (se ven en el
--    sitio sin iniciar sesión). Las sube el personal (encargado o super
--    admin) y solo el super admin las borra.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos.
-- =====================================================================

-- 16.1 Nombre del archivo de la foto (dentro del bucket "productos")
alter table public.productos add column if not exists imagen text;
alter table public.productos drop constraint if exists productos_imagen_check;
alter table public.productos add constraint productos_imagen_check
  check (imagen is null or imagen ~ '^[a-z0-9-]{8,60}\.(webp|jpg|png)$');

-- 16.2 Bucket público para las fotos (máx. 5 MB; el panel las achica antes de subirlas)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists productos_img_subir  on storage.objects;
drop policy if exists productos_img_ver    on storage.objects;
drop policy if exists productos_img_borrar on storage.objects;
create policy productos_img_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'productos' and public.es_staff());
create policy productos_img_ver on storage.objects for select to authenticated
  using (bucket_id = 'productos');
create policy productos_img_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'productos' and public.es_admin());
