-- =====================================================================
--  Migración 08 — El super admin cambia precios sin aprobación
--  · Nuevo: precio_cambiar() (solo super admin), con motivo en el historial.
--  · El super admin puede resolver también sus propias solicitudes.
--  · Un cambio directo resuelve las solicitudes pendientes de ese producto.
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Requiere 07_vendedor.sql. Se puede repetir. No borra datos.
-- =====================================================================

-- Motivo de cada cambio de precio (para los cambios directos del super admin)
alter table public.precio_historial add column if not exists nota text;
alter table public.precio_historial drop constraint if exists precio_historial_nota_check;
alter table public.precio_historial add constraint precio_historial_nota_check check (nota is null or length(nota) <= 300);

-- Registra TODO cambio de precio. Si el cambio es directo (super admin), además resuelve
-- las solicitudes pendientes de ese producto para que no queden desactualizadas.
create or replace function public.precio_registrar_cambio()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_sol bigint := nullif(current_setting('app.solicitud_precio', true), '')::bigint;
begin
  if new.precio is distinct from old.precio then
    insert into public.precio_historial (producto_id, anterior, nuevo, cambiado_por, solicitud_id, nota)
    values (new.id, old.precio, new.precio, auth.uid(), v_sol,
            nullif(left(current_setting('app.precio_nota', true), 300), ''));
    if v_sol is null then
      update public.precio_solicitudes
         set estado = case when precio_nuevo = new.precio then 'aprobada' else 'rechazada' end,
             resuelto_por = auth.uid(), resuelto_at = now(),
             nota = case when precio_nuevo = new.precio then 'Aplicada con un cambio directo del super admin.'
                         else 'Reemplazada por un cambio directo del super admin a $' || case when new.precio = trunc(new.precio) then trunc(new.precio)::text else new.precio::text end || '.' end
       where producto_id = new.id and estado = 'pendiente';
    end if;
  end if;
  return null;
end $$;
revoke all on function public.precio_registrar_cambio() from public, anon, authenticated;

-- Cambio directo de precio: solo el super admin, sin aprobación (queda en el historial con su motivo).
create or replace function public.precio_cambiar(p_producto bigint, p_precio numeric, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_p public.productos;
begin
  perform public.club_exigir_admin();
  select * into v_p from public.productos where id = p_producto for update;
  if v_p.id is null then raise exception 'No existe ese producto.'; end if;
  if p_precio is null or p_precio <= 0 or p_precio > 100000000 then raise exception 'Ingresa un precio válido.'; end if;
  if round(p_precio, 2) = v_p.precio then raise exception 'El precio nuevo es igual al actual.'; end if;
  perform set_config('app.precio_nota', coalesce(left(trim(p_nota), 300), ''), true);
  update public.productos set precio = round(p_precio, 2) where id = p_producto;
  perform set_config('app.precio_nota', '', true);
  return jsonb_build_object('id', v_p.id, 'anterior', v_p.precio, 'nuevo', round(p_precio, 2));
end $$;

-- Aprobar o rechazar: encargado o super admin. El encargado nunca resuelve su propia solicitud;
-- el super admin sí puede (es el único que no necesita aprobación).
create or replace function public.precio_resolver(p_id bigint, p_aprobar boolean, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.precio_solicitudes; v_actual numeric;
begin
  perform public.club_exigir_staff();
  select * into v from public.precio_solicitudes where id = p_id for update;
  if v.id is null or v.estado <> 'pendiente' then raise exception 'Esa solicitud ya fue resuelta.'; end if;
  if v.solicitado_por = auth.uid() and not public.es_admin() then
    raise exception 'No puedes aprobar ni rechazar tu propia solicitud: debe hacerlo otra persona.';
  end if;
  if not p_aprobar and length(trim(coalesce(p_nota, ''))) < 3 then raise exception 'Indica el motivo del rechazo.'; end if;
  if p_aprobar then
    select precio into v_actual from public.productos where id = v.producto_id for update;
    if v_actual is distinct from v.precio_actual then
      raise exception 'El precio cambió desde que se pidió (ahora es %). Rechaza esta solicitud y que se pida una nueva.', v_actual;
    end if;
    perform set_config('app.solicitud_precio', v.id::text, true);
    update public.productos set precio = v.precio_nuevo where id = v.producto_id;
    perform set_config('app.solicitud_precio', '', true);
  end if;
  update public.precio_solicitudes
     set estado = case when p_aprobar then 'aprobada' else 'rechazada' end,
         resuelto_por = auth.uid(), resuelto_at = now(),
         nota = nullif(left(trim(coalesce(p_nota, '')), 300), '')
   where id = p_id;
  return jsonb_build_object('id', p_id, 'estado', case when p_aprobar then 'aprobada' else 'rechazada' end);
end $$;

revoke all on function public.precio_cambiar(bigint,numeric,text) from public, anon;
grant execute on function public.precio_cambiar(bigint,numeric,text) to authenticated;
