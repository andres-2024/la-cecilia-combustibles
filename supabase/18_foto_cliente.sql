-- =====================================================================
--  Migración 18 — Foto de perfil de los clientes
--  · El cliente puede cargar su foto en "Mis datos" (es opcional) y cambiarla
--    o quitarla cuando quiera.
--  · La ven solo el propio cliente y el personal de la estación (vendedor,
--    encargado y super admin). No la ven el público ni los demás clientes.
--  · No agrega tablas ni columnas: solo un espacio de archivos privado.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos.
-- =====================================================================

-- Espacio PRIVADO (public = false): las fotos no tienen dirección pública. Máximo 1 MB;
-- la página las achica a 480 × 480 px antes de subirlas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', false, 1048576, array['image/jpeg','image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists avatares_ver       on storage.objects;
drop policy if exists avatares_subir     on storage.objects;
drop policy if exists avatares_cambiar   on storage.objects;
drop policy if exists avatares_quitar    on storage.objects;

-- VER: el dueño de la foto y el personal (vendedor, encargado y super admin). Nadie más.
create policy avatares_ver on storage.objects for select to authenticated
  using (bucket_id = 'avatares'
         and (name = auth.uid()::text || '/foto' or public.es_personal()));

-- SUBIR, CAMBIAR y QUITAR: cada persona, solo su propia foto. El nombre es siempre
-- "<id del usuario>/foto": así hay una sola por cuenta y no se puede llenar el espacio.
create policy avatares_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'avatares' and name = auth.uid()::text || '/foto');
create policy avatares_cambiar on storage.objects for update to authenticated
  using      (bucket_id = 'avatares' and name = auth.uid()::text || '/foto')
  with check (bucket_id = 'avatares' and name = auth.uid()::text || '/foto');
create policy avatares_quitar on storage.objects for delete to authenticated
  using (bucket_id = 'avatares' and name = auth.uid()::text || '/foto');
