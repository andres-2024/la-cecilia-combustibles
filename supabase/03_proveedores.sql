-- =====================================================================
--  Migración 03 — Proveedores de productos (información privada)
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir sin problemas. No borra datos existentes.
-- =====================================================================
-- ---------------------------------------------------------------------
-- 2b. Proveedores de productos (PRIVADO: solo el personal)
--     Va en una tabla aparte porque "productos" es pública: así el proveedor
--     nunca puede leerse desde el sitio, ni siquiera consultando la base directo.
-- ---------------------------------------------------------------------
create table if not exists public.productos_proveedor (
  producto_id bigint primary key references public.productos(id) on delete cascade,
  proveedor   text not null check (length(trim(proveedor)) between 2 and 80),
  updated_at  timestamptz not null default now()
);

alter table public.productos_proveedor enable row level security;
drop trigger if exists productos_proveedor_updated on public.productos_proveedor;
create trigger productos_proveedor_updated before update on public.productos_proveedor
  for each row execute function public.tocar_updated_at();

drop policy if exists prov_leer   on public.productos_proveedor;
drop policy if exists prov_crear  on public.productos_proveedor;
drop policy if exists prov_editar on public.productos_proveedor;
drop policy if exists prov_borrar on public.productos_proveedor;
-- Mismas reglas que el catálogo: el personal ve y carga; solo el super admin modifica y borra.
create policy prov_leer   on public.productos_proveedor for select to authenticated using (public.es_staff());
create policy prov_crear  on public.productos_proveedor for insert to authenticated with check (public.es_staff());
create policy prov_editar on public.productos_proveedor for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy prov_borrar on public.productos_proveedor for delete to authenticated using (public.es_admin());
revoke all on public.productos_proveedor from anon;
