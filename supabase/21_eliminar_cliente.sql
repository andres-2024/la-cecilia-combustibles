-- =====================================================================
--  Migración 21 — Eliminar clientes desde el panel
--  · Panel → Clientes → tacho de basura (solo el super admin lo ve).
--  · Borra la cuenta del cliente y TODO lo suyo: datos personales, vehículos, familiares,
--    puntos, vouchers y consumos del club, pedidos y comprobantes. No se puede deshacer.
--  · NO borra: el libro de quejas (es un registro legal y no está atado a la cuenta) ni la
--    lista de suscriptores de novedades (se maneja aparte, en Clientes → Suscriptores).
--  · Solo se pueden eliminar cuentas con rol «cliente». Para eliminar a alguien del personal,
--    primero hay que pasarlo a cliente en Ajustes → Usuarios. Nadie puede eliminarse a sí mismo.
--  · Las fotos y archivos (foto de perfil, tickets, comprobantes) los borra el panel.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Se puede repetir. No borra datos al ejecutarla.
-- =====================================================================

-- 1) EL SUPER ADMIN PUEDE QUITAR LA FOTO DE PERFIL DE UN CLIENTE (al eliminarlo).
drop policy if exists avatares_quitar_admin on storage.objects;
create policy avatares_quitar_admin on storage.objects for delete to authenticated
  using (bucket_id = 'avatares' and public.es_admin());

-- 2) ELIMINAR UN CLIENTE. Devuelve el nombre, para el aviso de "eliminado".
--    Al borrar la cuenta (auth.users), la base borra en cadena todo lo que depende de ella.
create or replace function public.eliminar_cliente(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_rol text; v_nombre text;
begin
  if not public.es_admin() then
    raise exception 'Solo el super admin puede eliminar clientes.';
  end if;
  if p_id is null then raise exception 'Falta indicar qué cliente eliminar.'; end if;
  if p_id = auth.uid() then raise exception 'No puedes eliminar tu propia cuenta.'; end if;
  select rol, nombre into v_rol, v_nombre from public.profiles where id = p_id;
  if not found then
    raise exception 'Ese cliente ya no existe: puede que otra persona lo haya eliminado.';
  end if;
  if v_rol <> 'cliente' then
    raise exception 'Solo se pueden eliminar clientes. Primero pásalo a «Cliente» en Ajustes → Usuarios.';
  end if;
  delete from auth.users where id = p_id;
  return v_nombre;
end $$;
revoke execute on function public.eliminar_cliente(uuid) from public, anon;
grant execute on function public.eliminar_cliente(uuid) to authenticated;

notify pgrst, 'reload schema';
