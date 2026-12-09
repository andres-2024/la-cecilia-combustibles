-- =====================================================================
--  Migración 14 — "Más información" de los productos
--  · Cada producto puede tener un texto ampliado (hasta 1.500 caracteres):
--    características, modo de uso, compatibilidad, recomendaciones…
--  · En el sitio se lee en la ficha del producto (al tocar la tarjeta).
--  · La "descripción" corta de la tarjeta no cambia.
--  · Lo cargan el encargado (al crear) y el super admin (al editar), igual
--    que el resto del producto: no hacen falta permisos nuevos.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos.
-- =====================================================================

-- 18.1 Texto ampliado opcional: características, modo de uso, compatibilidad, etc.
--      La "descripción" sigue siendo la línea corta de la tarjeta; "detalle" se ve al abrir la ficha.
alter table public.productos add column if not exists detalle text not null default '';
alter table public.productos drop constraint if exists productos_detalle_check;
alter table public.productos add constraint productos_detalle_check check (length(detalle) <= 1500);

notify pgrst, 'reload schema';
