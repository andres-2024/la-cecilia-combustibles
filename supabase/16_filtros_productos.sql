-- =====================================================================
--  Migración 16 — Filtros del catálogo: marca y presentación
--  · Cada producto puede tener MARCA (ej.: YPF, Shell) y PRESENTACIÓN
--    (ej.: 1 L, 4 L, 20 L, 473 ml, 2 kg).
--  · En el sitio, Mini-Mercado y Playa de combustibles permiten filtrar por
--    categoría, marca y presentación, y ordenar por precio.
--  · Son opcionales: si un producto no los tiene, el sitio intenta deducirlos
--    del nombre (ej.: "Aceite YPF Elaion 10W-40 4 L"), y todo sigue funcionando.
--  · Los cargan el encargado (al crear) y el super admin (al editar), igual
--    que el resto del producto: no hacen falta permisos nuevos.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos.
-- =====================================================================

alter table public.productos add column if not exists marca text not null default '';
alter table public.productos drop constraint if exists productos_marca_check;
alter table public.productos add constraint productos_marca_check check (length(marca) <= 40);

alter table public.productos add column if not exists presentacion text not null default '';
alter table public.productos drop constraint if exists productos_presentacion_check;
alter table public.productos add constraint productos_presentacion_check check (length(presentacion) <= 20);

notify pgrst, 'reload schema';
