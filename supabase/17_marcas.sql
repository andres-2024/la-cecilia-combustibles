-- =====================================================================
--  Migración 17 — Marcas con logo (círculos de marca del catálogo)
--  · Tabla "marcas": nombre + logo opcional. En el sitio, las marcas de los
--    productos se muestran como círculos; si una marca no tiene logo, el
--    círculo lleva sus iniciales.
--  · Los logos se guardan en el bucket PÚBLICO "marcas" (se ven sin iniciar
--    sesión). Las reglas son las mismas que el resto del catálogo: lo activo
--    lo ve todo el mundo; cargan encargado y super admin; modifica y borra
--    solo el super admin.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos.
-- =====================================================================

create table if not exists public.marcas (
  id         bigint generated always as identity primary key,
  nombre     text not null check (length(trim(nombre)) between 2 and 40),
  imagen     text check (imagen is null or imagen ~ '^[a-z0-9-]{8,60}\.(webp|jpg|png)$'),
  orden      int  not null default 0,
  activo     boolean not null default true,
  creado_por uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Una marca no se repite (sin importar mayúsculas ni espacios de más)
create unique index if not exists marcas_nombre_unico on public.marcas (lower(trim(nombre)));

alter table public.marcas enable row level security;
drop trigger if exists marcas_updated on public.marcas;
create trigger marcas_updated before update on public.marcas for each row execute function public.tocar_updated_at();
drop policy if exists marcas_leer   on public.marcas;
drop policy if exists marcas_crear  on public.marcas;
drop policy if exists marcas_editar on public.marcas;
drop policy if exists marcas_borrar on public.marcas;
create policy marcas_leer   on public.marcas for select using (activo or public.es_staff());
create policy marcas_crear  on public.marcas for insert to authenticated with check (public.es_staff());
create policy marcas_editar on public.marcas for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy marcas_borrar on public.marcas for delete to authenticated using (public.es_admin());

-- Bucket público para los logos (máx. 5 MB; el panel los achica antes de subirlos)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marcas', 'marcas', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists marcas_img_subir  on storage.objects;
drop policy if exists marcas_img_ver    on storage.objects;
drop policy if exists marcas_img_borrar on storage.objects;
create policy marcas_img_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'marcas' and public.es_staff());
create policy marcas_img_ver on storage.objects for select to authenticated
  using (bucket_id = 'marcas');
create policy marcas_img_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'marcas' and public.es_admin());

notify pgrst, 'reload schema';
