-- =====================================================================
--  La Cecilia Combustibles — Esquema de base de datos para Supabase
--  Ejecutar completo en: Supabase → SQL Editor → New query → Run
--  Se puede volver a ejecutar sin romper nada (es idempotente).
-- =====================================================================
--  ROLES
--   · visitante (anon) .... ve catálogo, envía libro de quejas, se suscribe
--   · cliente ............. + finaliza pedidos, sube y ve SUS comprobantes
--   · vendedor ............ + ve pedidos y comprobantes, carga puntos, valida
--                             vouchers y PIDE cambios de precio (sección 12)
--   · encargado ........... + CARGA datos y VE comprobantes/pedidos/reclamos
--   · superadmin .......... + MODIFICA y BORRA todo, aprueba comprobantes,
--                             asigna roles
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Perfiles y roles
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  nombre     text not null default '',
  email      text,
  rol        text not null default 'cliente'
             check (rol in ('cliente','encargado','superadmin')),
  created_at timestamptz not null default now()
);

-- Cada usuario nuevo recibe un perfil con rol 'cliente'.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nombre, email)
  values (new.id, coalesce(left(new.raw_user_meta_data->>'nombre', 80), ''), new.email)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Funciones auxiliares de rol. SECURITY DEFINER evita la recursión de
-- políticas al consultar profiles desde las propias políticas.
create or replace function public.mi_rol()
returns text language sql stable security definer set search_path = public as $$
  select rol from public.profiles where id = auth.uid()
$$;

create or replace function public.es_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() in ('encargado','superadmin'), false)
$$;

create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() = 'superadmin', false)
$$;

-- Un super admin no puede cambiarse su propio rol (evita quedarse sin acceso).
-- Desde el SQL Editor (auth.uid() es null) sí se puede, para crear el primero.
create or replace function public.proteger_rol()
returns trigger language plpgsql as $$
begin
  if new.rol is distinct from old.rol and old.id = auth.uid() then
    raise exception 'No puedes cambiar tu propio rol';
  end if;
  new.id := old.id;            -- el id nunca cambia
  new.email := old.email;      -- el email lo maneja Supabase Auth
  return new;
end $$;

drop trigger if exists profiles_proteger_rol on public.profiles;
create trigger profiles_proteger_rol
  before update on public.profiles
  for each row execute function public.proteger_rol();

alter table public.profiles enable row level security;
drop policy if exists profiles_leer   on public.profiles;
drop policy if exists profiles_editar on public.profiles;
create policy profiles_leer on public.profiles for select
  using (id = auth.uid() or public.es_staff());
create policy profiles_editar on public.profiles for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- ---------------------------------------------------------------------
-- 2. Catálogo: productos, promociones, vouchers
-- ---------------------------------------------------------------------
create or replace function public.tocar_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create table if not exists public.productos (
  id          bigint generated always as identity primary key,
  seccion     text not null check (seccion in ('mercado','playa')),
  categoria   text not null check (length(trim(categoria)) between 2 and 40),
  nombre      text not null check (length(trim(nombre)) between 2 and 120),
  descripcion text not null default '' check (length(descripcion) <= 300),
  precio      numeric(12,2) not null check (precio >= 0),
  emoji       text not null default '📦' check (length(emoji) <= 16),
  activo      boolean not null default true,
  creado_por  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.promociones (
  id          bigint generated always as identity primary key,
  titulo      text not null check (length(trim(titulo)) between 2 and 80),
  descripcion text not null default '' check (length(descripcion) <= 200),
  emoji       text not null default '⭐' check (length(emoji) <= 16),
  color       text not null default '#065f46' check (color ~* '^#[0-9a-f]{6}$'),
  orden       int  not null default 0,
  activo      boolean not null default true,
  creado_por  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.vouchers (
  id          bigint generated always as identity primary key,
  nombre      text not null check (length(trim(nombre)) between 2 and 60),
  porcentaje  int  not null check (porcentaje between 1 and 100),
  descripcion text not null default '' check (length(descripcion) <= 200),
  orden       int  not null default 0,
  activo      boolean not null default true,
  creado_por  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Mismas reglas para las 3 tablas del catálogo:
--   leer: todos ven lo activo; el staff ve también lo oculto
--   crear: encargado y superadmin
--   modificar / borrar: solo superadmin
do $$
declare t text;
begin
  foreach t in array array['productos','promociones','vouchers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop trigger if exists %I on public.%I', t||'_updated', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.tocar_updated_at()', t||'_updated', t);
    execute format('drop policy if exists %I on public.%I', t||'_leer', t);
    execute format('drop policy if exists %I on public.%I', t||'_crear', t);
    execute format('drop policy if exists %I on public.%I', t||'_editar', t);
    execute format('drop policy if exists %I on public.%I', t||'_borrar', t);
    execute format('create policy %I on public.%I for select using (activo or public.es_staff())', t||'_leer', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.es_staff())', t||'_crear', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.es_admin()) with check (public.es_admin())', t||'_editar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.es_admin())', t||'_borrar', t);
  end loop;
end $$;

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

-- ---------------------------------------------------------------------
-- 3. Pedidos (solo clientes logueados, vía función segura)
-- ---------------------------------------------------------------------
create table if not exists public.pedidos (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  items      jsonb not null,
  total      numeric(12,2) not null check (total >= 0),
  estado     text not null default 'pendiente'
             check (estado in ('pendiente','pagado','entregado','cancelado')),
  created_at timestamptz not null default now()
);

alter table public.pedidos enable row level security;
drop policy if exists pedidos_leer   on public.pedidos;
drop policy if exists pedidos_editar on public.pedidos;
drop policy if exists pedidos_borrar on public.pedidos;
create policy pedidos_leer on public.pedidos for select
  using (user_id = auth.uid() or public.es_staff());
create policy pedidos_editar on public.pedidos for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy pedidos_borrar on public.pedidos for delete to authenticated
  using (public.es_admin());
-- No hay política de INSERT: los pedidos solo se crean con crear_pedido(),
-- que toma los precios de la base y no los que mande el navegador.

create or replace function public.crear_pedido(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_items jsonb;
  v_total numeric;
  v_id    bigint;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para finalizar el pedido';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 50 then
    raise exception 'Pedido inválido';
  end if;

  select jsonb_agg(jsonb_build_object(
           'producto_id', p.id, 'nombre', p.nombre,
           'precio', p.precio, 'cantidad', i.cantidad)),
         sum(p.precio * i.cantidad)
    into v_items, v_total
  from (select producto_id, sum(cantidad)::int as cantidad
          from jsonb_to_recordset(p_items) as x(producto_id bigint, cantidad int)
         group by producto_id) i
  join public.productos p on p.id = i.producto_id and p.activo
  where i.cantidad between 1 and 99;

  if v_items is null then
    raise exception 'El pedido está vacío o los productos ya no están disponibles';
  end if;

  insert into public.pedidos (user_id, items, total)
  values (auth.uid(), v_items, v_total)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'total', v_total);
end $$;

revoke all on function public.crear_pedido(jsonb) from public, anon;
grant execute on function public.crear_pedido(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Comprobantes de pago (archivo en Storage + registro en tabla)
-- ---------------------------------------------------------------------
create table if not exists public.comprobantes (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  pedido_id    bigint references public.pedidos(id) on delete set null,
  monto        numeric(12,2) not null check (monto > 0),
  concepto     text check (length(concepto) <= 120),
  archivo_path text not null unique,
  archivo_tipo text not null check (archivo_tipo in ('image/jpeg','image/png','image/webp','application/pdf')),
  estado       text not null default 'pendiente'
               check (estado in ('pendiente','aprobado','rechazado')),
  nota         text check (length(nota) <= 300),
  revisado_por uuid references public.profiles(id) on delete set null,
  revisado_at  timestamptz,
  created_at   timestamptz not null default now()
);

alter table public.comprobantes enable row level security;
drop policy if exists comprobantes_leer   on public.comprobantes;
drop policy if exists comprobantes_crear  on public.comprobantes;
drop policy if exists comprobantes_editar on public.comprobantes;
drop policy if exists comprobantes_borrar on public.comprobantes;

create policy comprobantes_leer on public.comprobantes for select
  using (user_id = auth.uid() or public.es_staff());

-- El cliente solo crea comprobantes propios, en estado pendiente,
-- con un archivo dentro de su carpeta y (si indica pedido) de un pedido suyo.
create policy comprobantes_crear on public.comprobantes for insert to authenticated
  with check (
    user_id = auth.uid()
    and estado = 'pendiente' and nota is null
    and revisado_por is null and revisado_at is null
    and archivo_path like auth.uid()::text || '/%'
    and (pedido_id is null or exists (
          select 1 from public.pedidos p where p.id = pedido_id and p.user_id = auth.uid()))
  );

-- Aprobar / rechazar: solo superadmin.
-- >>> Si quieres que el ENCARGADO también apruebe comprobantes,
-- >>> cambia public.es_admin() por public.es_staff() en las 2 apariciones de abajo.
create policy comprobantes_editar on public.comprobantes for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy comprobantes_borrar on public.comprobantes for delete to authenticated
  using (public.es_admin());

create or replace function public.marcar_revision()
returns trigger language plpgsql as $$
begin
  if new.estado is distinct from old.estado then
    new.revisado_por := auth.uid();
    new.revisado_at  := now();
  end if;
  -- Datos del cliente que no se tocan al revisar
  new.user_id := old.user_id;
  new.archivo_path := old.archivo_path;
  new.archivo_tipo := old.archivo_tipo;
  new.monto := old.monto;
  return new;
end $$;

drop trigger if exists comprobantes_revision on public.comprobantes;
create trigger comprobantes_revision
  before update on public.comprobantes
  for each row execute function public.marcar_revision();

-- ---------------------------------------------------------------------
-- 5. Libro de quejas y sugerencias (público, vía función)
--    Cada mensaje se guarda aquí y la Edge Function "enviar-reclamo"
--    lo envía en PDF al correo institucional.
-- ---------------------------------------------------------------------
create table if not exists public.reclamos (
  id         bigint generated always as identity primary key,
  numero     text unique,
  nombre     text not null check (length(trim(nombre)) between 2 and 80),
  email      text check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  tipo       text not null check (tipo in ('Queja','Sugerencia','Felicitación')),
  sector     text not null check (sector in ('Mini-Mercado','Playa de combustibles')),
  detalle    text not null check (length(trim(detalle)) between 10 and 2000),
  estado     text not null default 'abierto' check (estado in ('abierto','en revisión','resuelto')),
  created_at timestamptz not null default now()
);

-- Campos agregados en la versión 2 (se aplican también a bases ya creadas)
alter table public.reclamos add column if not exists apellido       text not null default '';
alter table public.reclamos add column if not exists telefono       text;
alter table public.reclamos add column if not exists pdf_enviado    boolean not null default false;
alter table public.reclamos add column if not exists pdf_enviado_at timestamptz;
alter table public.reclamos add column if not exists pdf_intento_at timestamptz;
alter table public.reclamos add column if not exists pdf_error      text;
alter table public.reclamos alter column email drop not null;

alter table public.reclamos drop constraint if exists reclamos_apellido_check;
alter table public.reclamos add  constraint reclamos_apellido_check
  check (apellido = '' or length(trim(apellido)) between 2 and 80);
alter table public.reclamos drop constraint if exists reclamos_telefono_check;
alter table public.reclamos add  constraint reclamos_telefono_check
  check (telefono is null or (telefono ~ '^\+?[0-9()\s.-]+$'
         and length(regexp_replace(telefono, '\D', '', 'g')) between 8 and 15));
-- Al menos un dato de contacto: teléfono o correo
alter table public.reclamos drop constraint if exists reclamos_contacto_check;
alter table public.reclamos add  constraint reclamos_contacto_check
  check (num_nonnulls(email, telefono) >= 1);

create index if not exists reclamos_created_idx on public.reclamos (created_at);

alter table public.reclamos enable row level security;
drop policy if exists reclamos_leer   on public.reclamos;
drop policy if exists reclamos_editar on public.reclamos;
drop policy if exists reclamos_borrar on public.reclamos;
create policy reclamos_leer on public.reclamos for select using (public.es_staff());
create policy reclamos_editar on public.reclamos for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy reclamos_borrar on public.reclamos for delete to authenticated
  using (public.es_admin());

-- Versión anterior de la función (5 parámetros): se reemplaza.
drop function if exists public.crear_reclamo(text,text,text,text,text);

-- Devuelve el número de seguimiento sin dar acceso de lectura a la tabla.
create or replace function public.crear_reclamo(
  p_nombre text, p_apellido text, p_telefono text, p_email text,
  p_tipo text, p_sector text, p_detalle text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id   bigint;
  v_num  text;
  v_tel  text := nullif(regexp_replace(trim(coalesce(p_telefono, '')), '\s+', ' ', 'g'), '');
  v_mail text := nullif(lower(trim(coalesce(p_email, ''))), '');
  -- Últimos 10 dígitos: "+54 9 3772 406053" y "3772 406053" cuentan como el mismo número.
  v_dig  text := right(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), 10);
begin
  if length(trim(coalesce(p_nombre, ''))) < 2 then
    raise exception 'Ingresa tu nombre.';
  end if;
  if length(trim(coalesce(p_apellido, ''))) < 2 then
    raise exception 'Ingresa tu apellido.';
  end if;
  if v_tel is null and v_mail is null then
    raise exception 'Ingresa un teléfono o un correo electrónico.';
  end if;

  -- Anti-spam: máximo 3 mensajes por hora con el mismo teléfono o correo.
  if (select count(*) from public.reclamos r
       where r.created_at > now() - interval '1 hour'
         and ((v_mail is not null and r.email = v_mail)
           or (v_tel is not null and right(regexp_replace(coalesce(r.telefono, ''), '\D', '', 'g'), 10) = v_dig))) >= 3 then
    raise exception 'Ya recibimos varios mensajes con estos datos. Intenta de nuevo más tarde.';
  end if;

  insert into public.reclamos (nombre, apellido, telefono, email, tipo, sector, detalle)
  values (trim(p_nombre), trim(p_apellido), v_tel, v_mail, p_tipo, p_sector, trim(p_detalle))
  returning id into v_id;
  v_num := 'LC-' || extract(year from now())::int || '-' || lpad(v_id::text, 6, '0');
  update public.reclamos set numero = v_num where id = v_id;
  return v_num;
end $$;

grant execute on function public.crear_reclamo(text,text,text,text,text,text,text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Suscriptores (formulario "Regístrate y obtén 20%")
-- ---------------------------------------------------------------------
create table if not exists public.suscriptores (
  id         bigint generated always as identity primary key,
  email      text not null unique check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  created_at timestamptz not null default now()
);

alter table public.suscriptores enable row level security;
drop policy if exists suscriptores_crear  on public.suscriptores;
drop policy if exists suscriptores_leer   on public.suscriptores;
drop policy if exists suscriptores_borrar on public.suscriptores;
create policy suscriptores_crear on public.suscriptores for insert to anon, authenticated
  with check (true);
create policy suscriptores_leer on public.suscriptores for select using (public.es_staff());
create policy suscriptores_borrar on public.suscriptores for delete to authenticated
  using (public.es_admin());

-- ---------------------------------------------------------------------
-- 7. Storage: bucket privado para comprobantes
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 5242880,
        array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists comprobantes_subir      on storage.objects;
drop policy if exists comprobantes_ver        on storage.objects;
drop policy if exists comprobantes_borrar_obj on storage.objects;

-- Cada cliente sube solo dentro de su carpeta: <user_id>/archivo.ext
create policy comprobantes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes'
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy comprobantes_ver on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.es_staff()));

-- Borrar: el superadmin siempre; el cliente solo un archivo propio que aún
-- no quedó registrado (limpieza si falla el envío). Un comprobante ya
-- enviado no puede ser borrado por el cliente.
create policy comprobantes_borrar_obj on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and (
           public.es_admin()
           or ((storage.foldername(name))[1] = auth.uid()::text
               and not exists (select 1 from public.comprobantes c where c.archivo_path = name))));

-- ---------------------------------------------------------------------
-- 8. Datos iniciales (solo si las tablas están vacías)
-- ---------------------------------------------------------------------
insert into public.productos (seccion, categoria, nombre, descripcion, precio, emoji)
select * from (values
  ('mercado','Hielos','Hielo en cubos 2 kg','Bolsa sellada, ideal para el mate o la heladera.',1800,'🧊'),
  ('mercado','Hielos','Hielo en cubos 5 kg','Formato familiar para reuniones.',3900,'🧊'),
  ('mercado','Bebidas','Gaseosa cola 2,25 L','Bien fría, lista para llevar.',2600,'🥤'),
  ('mercado','Bebidas','Agua mineral 1,5 L','Sin gas, botella retornable.',1100,'💧'),
  ('mercado','Bebidas','Energizante 473 ml','Para el viaje largo.',2400,'⚡'),
  ('mercado','Bebidas','Cerveza lata 473 ml','Para retirar en el local.',1900,'🍺'),
  ('playa','Lubricantes','Aceite 10W-40 1 L','Semisintético para nafteros.',9800,'🛢️'),
  ('playa','Lubricantes','Aceite 5W-30 sintético 4 L','Protección de largo plazo.',42000,'🛢️'),
  ('playa','Lubricantes','Refrigerante 1 L','Listo para usar.',4500,'🧴'),
  ('playa','Combustibles','Voucher carga $20.000','Úsalo en cualquier surtidor.',18000,'⛽'),
  ('playa','Combustibles','Voucher carga $50.000','Ahorra 10% en tu carga.',45000,'⛽')
) v
where not exists (select 1 from public.productos);

insert into public.promociones (titulo, descripcion, emoji, color, orden)
select * from (values
  ('20% en tu primera carga','Súmate a La Cecilia Club y recibe tu voucher al instante en tu cuenta.','⛽','#065f46',1),
  ('Hielo 5 kg + gaseosa','Combo para el fin de semana.','🧊','#0f3d4a',2),
  ('Cambio de aceite','Lubricantes seleccionados con precio especial.','🛢️','#14532d',3),
  ('Bebidas bien frías','Retíralas en el mini-mercado.','🥤','#1e3a2f',4)
) v
where not exists (select 1 from public.promociones);

insert into public.vouchers (nombre, porcentaje, descripcion, orden)
select * from (values
  ('Voucher Clásico',10,'Para tu carga semanal. Válido 30 días.',1),
  ('Voucher Viajero',15,'Ideal para rutas largas. Válido 60 días.',2),
  ('Primera carga',20,'Solo al registrarte por primera vez.',3)
) v
where not exists (select 1 from public.vouchers);

-- ---------------------------------------------------------------------
-- 10. LA CECILIA CLUB — programa de puntos
--   · Al sumarse: puntos de bienvenida + número de socio (tarjeta digital).
--   · Cada consumo suma puntos según el producto (por cada $1.000 completos).
--   · Cada "lote" de puntos vence a los N meses de la compra.
--   · Al canjear se usan primero los puntos que vencen antes.
--   · Todas las reglas se configuran en club_config / club_productos / club_canjes.
--   · Clientes y personal solo escriben a través de funciones: los puntos
--     siempre los calcula la base de datos.
-- ---------------------------------------------------------------------

-- Fecha de hoy en Argentina
create or replace function public.hoy_ar()
returns date language sql stable as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;

-- 10.1 Configuración general (una sola fila)
create table if not exists public.club_config (
  id                int primary key default 1 check (id = 1),
  puntos_bienvenida int not null default 10 check (puntos_bienvenida between 0 and 100000),
  meses_vencimiento int not null default 6  check (meses_vencimiento between 1 and 36),
  dias_voucher      int not null default 15 check (dias_voucher between 1 and 365),
  dias_ticket       int not null default 30 check (dias_ticket between 1 and 365),
  updated_at        timestamptz not null default now()
);
insert into public.club_config (id) values (1) on conflict (id) do nothing;

-- 10.2 Puntos por producto (por cada $1.000 completos)
create table if not exists public.club_productos (
  codigo         text primary key check (codigo ~ '^[a-z0-9_]{2,30}$'),
  nombre         text not null check (length(trim(nombre)) between 2 and 60),
  seccion        text not null check (seccion in ('playa','mercado')),
  puntos_por_mil int  not null check (puntos_por_mil between 0 and 100),
  orden          int  not null default 0,
  activo         boolean not null default true
);
insert into public.club_productos (codigo, nombre, seccion, puntos_por_mil, orden) values
  ('super',       'Nafta Súper',            'playa',   1, 1),
  ('gasoil500',   'Gasoil 500',             'playa',   1, 2),
  ('eurodiesel',  'Euro Diesel',            'playa',   2, 3),
  ('premium',     'Nafta Premium',          'playa',   2, 4),
  ('minimercado', 'Compras en Mini-Mercado','mercado', 1, 5)
on conflict (codigo) do nothing;

-- 10.3 Opciones de canje
create table if not exists public.club_canjes (
  id         bigint generated always as identity primary key,
  nombre     text not null check (length(trim(nombre)) between 2 and 60),
  puntos     int  not null check (puntos between 1 and 1000000),
  porcentaje int  not null check (porcentaje between 1 and 100),
  condicion  text not null default 'Válido para pagos en efectivo.' check (length(condicion) <= 200),
  orden      int  not null default 0,
  activo     boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.club_canjes (nombre, puntos, porcentaje, orden)
select * from (values ('Voucher 5% de descuento', 500, 5, 1), ('Voucher 10% de descuento', 1000, 10, 2)) v
where not exists (select 1 from public.club_canjes);

-- 10.4 Socios (tarjeta digital)
create sequence if not exists public.club_socio_seq;
create table if not exists public.club_socios (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  numero     text not null unique,
  dni        text not null unique check (dni ~ '^[0-9]{7,8}$'),
  created_at timestamptz not null default now()
);

-- 10.5 Consumos (cargas de combustible y compras)
create table if not exists public.club_consumos (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  producto     text not null references public.club_productos(codigo),
  monto        numeric(12,2) not null check (monto > 0 and monto <= 10000000),
  ticket       text not null check (length(trim(ticket)) between 3 and 40),
  fecha        date not null,
  puntos       int  not null default 0 check (puntos >= 0),
  estado       text not null default 'acreditado'
               check (estado in ('pendiente','acreditado','rechazado','anulado')),
  origen       text not null check (origen in ('personal','cliente')),
  archivo_path text unique,
  archivo_tipo text check (archivo_tipo in ('image/jpeg','image/png','image/webp','application/pdf')),
  nota         text check (length(nota) <= 300),
  cargado_por  uuid references public.profiles(id) on delete set null,
  revisado_por uuid references public.profiles(id) on delete set null,
  revisado_at  timestamptz,
  created_at   timestamptz not null default now()
);
-- Un mismo ticket no puede sumar dos veces para el mismo producto.
create unique index if not exists club_consumos_ticket_uq
  on public.club_consumos (producto, upper(regexp_replace(ticket, '\s', '', 'g')))
  where estado in ('pendiente','acreditado');
create index if not exists club_consumos_user_idx on public.club_consumos (user_id, fecha desc);

-- 10.6 Lotes de puntos (cada uno con su vencimiento)
create table if not exists public.club_lotes (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  origen     text not null check (origen in ('bienvenida','consumo','ajuste')),
  consumo_id bigint unique references public.club_consumos(id) on delete cascade,
  detalle    text,
  puntos     int not null check (puntos > 0),
  restantes  int not null check (restantes >= 0),
  anulados   int not null default 0 check (anulados >= 0),
  vence_at   timestamptz not null,
  created_at timestamptz not null default now(),
  check (restantes <= puntos)
);
alter table public.club_lotes add column if not exists anulados int not null default 0;
create index if not exists club_lotes_user_idx on public.club_lotes (user_id, vence_at);

-- 10.7 Vouchers canjeados
create table if not exists public.club_vouchers (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  codigo     text not null unique,
  canje_id   bigint references public.club_canjes(id) on delete set null,
  nombre     text not null,
  porcentaje int  not null,
  puntos     int  not null,
  condicion  text not null,
  estado     text not null default 'vigente' check (estado in ('vigente','usado','anulado')),
  vence_at   timestamptz not null,
  usado_at   timestamptz,
  usado_por  uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists club_vouchers_user_idx on public.club_vouchers (user_id, created_at desc);

-- 10.8 Seguridad (RLS)
alter table public.club_config    enable row level security;
alter table public.club_productos enable row level security;
alter table public.club_canjes    enable row level security;
alter table public.club_socios    enable row level security;
alter table public.club_consumos  enable row level security;
alter table public.club_lotes     enable row level security;
alter table public.club_vouchers  enable row level security;

-- Reglas: todos las ven (se muestran en el sitio); solo el super admin las cambia.
drop policy if exists club_config_leer   on public.club_config;
drop policy if exists club_config_editar on public.club_config;
create policy club_config_leer   on public.club_config for select using (true);
create policy club_config_editar on public.club_config for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

do $$
declare t text;
begin
  foreach t in array array['club_productos','club_canjes'] loop
    execute format('drop policy if exists %I on public.%I', t||'_leer', t);
    execute format('drop policy if exists %I on public.%I', t||'_crear', t);
    execute format('drop policy if exists %I on public.%I', t||'_editar', t);
    execute format('drop policy if exists %I on public.%I', t||'_borrar', t);
    execute format('create policy %I on public.%I for select using (activo or public.es_staff())', t||'_leer', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.es_admin())', t||'_crear', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.es_admin()) with check (public.es_admin())', t||'_editar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.es_admin())', t||'_borrar', t);
  end loop;
end $$;

-- Datos de cada socio: el propio socio y el personal. Nadie escribe directo.
do $$
declare t text;
begin
  foreach t in array array['club_socios','club_consumos','club_lotes','club_vouchers'] loop
    execute format('drop policy if exists %I on public.%I', t||'_leer', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid() or public.es_staff())', t||'_leer', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- 10.9 Funciones internas
-- Vencimiento: N meses después de la fecha de compra (válido hasta el final de ese día).
create or replace function public.club_vence(p_fecha date)
returns timestamptz language sql stable security definer set search_path = public as $$
  select (((p_fecha + make_interval(months => c.meses_vencimiento))::date + 1)::timestamp
          at time zone 'America/Argentina/Buenos_Aires')
  from public.club_config c where c.id = 1
$$;

create or replace function public.club_saldo_de(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(restantes), 0)::int from public.club_lotes
  where user_id = p_user and vence_at > now()
$$;
revoke all on function public.club_saldo_de(uuid) from public, anon, authenticated;

create or replace function public.club_norm_ticket(p text)
returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(p, ''), '\s', '', 'g'))
$$;

-- Busca un socio por número (LCC-000001) o DNI.
create or replace function public.club_socio_por(p_texto text)
returns public.club_socios language sql stable security definer set search_path = public as $$
  select s.* from public.club_socios s
  where upper(s.numero) = upper(trim(coalesce(p_texto, '')))
     or s.dni = regexp_replace(coalesce(p_texto, ''), '\D', '', 'g')
  limit 1
$$;
revoke all on function public.club_socio_por(text) from public, anon, authenticated;

-- 10.9b Voucher de bienvenida: columnas y funciones auxiliares
alter table public.club_config add column if not exists voucher_bienvenida_pct int not null default 20;
alter table public.club_config add column if not exists dias_voucher_bienvenida int not null default 30;
alter table public.club_config drop constraint if exists club_config_vb_pct_check;
alter table public.club_config add constraint club_config_vb_pct_check check (voucher_bienvenida_pct between 0 and 100);
alter table public.club_config drop constraint if exists club_config_vb_dias_check;
alter table public.club_config add constraint club_config_vb_dias_check check (dias_voucher_bienvenida between 1 and 365);

alter table public.club_vouchers add column if not exists tipo text not null default 'canje';
alter table public.club_vouchers drop constraint if exists club_vouchers_tipo_check;
alter table public.club_vouchers add constraint club_vouchers_tipo_check check (tipo in ('canje','bienvenida','cumpleanos','aceite'));
-- Un solo voucher de bienvenida por socio
create unique index if not exists club_vouchers_bienvenida_uq on public.club_vouchers (user_id) where tipo = 'bienvenida';

-- Genera un código de voucher único (LCV-XXXX-XXXX).
create or replace function public.club_nuevo_codigo()
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_codigo text;
begin
  loop
    v_codigo := 'LCV-' || upper(substr(md5(gen_random_uuid()::text), 1, 4)) || '-'
                       || upper(substr(md5(gen_random_uuid()::text), 1, 4));
    exit when not exists (select 1 from public.club_vouchers where codigo = v_codigo);
  end loop;
  return v_codigo;
end $$;
revoke all on function public.club_nuevo_codigo() from public, anon, authenticated;

-- Crea el voucher de bienvenida (20% en la primera carga) para un socio, si corresponde.
create or replace function public.club_dar_voucher_bienvenida(p_user uuid)
returns public.club_vouchers language plpgsql security definer set search_path = public as $$
declare v_cfg public.club_config; v public.club_vouchers;
begin
  select * into v_cfg from public.club_config where id = 1;
  if v_cfg.voucher_bienvenida_pct <= 0 then return null; end if;
  if exists (select 1 from public.club_vouchers where user_id = p_user and tipo = 'bienvenida') then return null; end if;
  insert into public.club_vouchers (user_id, codigo, tipo, nombre, porcentaje, puntos, condicion, vence_at)
  values (p_user, public.club_nuevo_codigo(), 'bienvenida',
          'Voucher de bienvenida ' || v_cfg.voucher_bienvenida_pct || '%', v_cfg.voucher_bienvenida_pct, 0,
          'Válido para tu primera carga de combustible.',
          ((public.hoy_ar() + v_cfg.dias_voucher_bienvenida + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  returning * into v;
  return v;
end $$;
revoke all on function public.club_dar_voucher_bienvenida(uuid) from public, anon, authenticated;

-- 10.10 Funciones del cliente
-- Sumarse al club
create or replace function public.club_unirme(p_dni text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_dni text := regexp_replace(coalesce(p_dni, ''), '\D', '', 'g');
  v_num text;
  v_bienvenida int;
  v_voucher public.club_vouchers;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión para sumarte al club.'; end if;
  if exists (select 1 from public.club_socios where user_id = v_uid) then
    raise exception 'Ya eres parte de La Cecilia Club.';
  end if;
  if v_dni !~ '^[0-9]{7,8}$' then raise exception 'Ingresa un DNI válido (7 u 8 números, sin puntos).'; end if;
  if exists (select 1 from public.club_socios where dni = v_dni) then
    raise exception 'Ese DNI ya está asociado a otra cuenta del club.';
  end if;

  v_num := 'LCC-' || lpad(nextval('public.club_socio_seq')::text, 6, '0');
  insert into public.club_socios (user_id, numero, dni) values (v_uid, v_num, v_dni);

  select puntos_bienvenida into v_bienvenida from public.club_config where id = 1;
  if v_bienvenida > 0 then
    insert into public.club_lotes (user_id, origen, detalle, puntos, restantes, vence_at)
    values (v_uid, 'bienvenida', 'Puntos de bienvenida', v_bienvenida, v_bienvenida, public.club_vence(public.hoy_ar()));
  end if;
  v_voucher := public.club_dar_voucher_bienvenida(v_uid);
  return jsonb_build_object('numero', v_num, 'puntos', v_bienvenida,
                            'voucher', case when v_voucher.id is null then null else to_jsonb(v_voucher) end);
exception when unique_violation then
  raise exception 'Ese DNI ya está asociado a otra cuenta del club.';
end $$;

-- El cliente informa un ticket que no se le acreditó (queda pendiente de revisión).
create or replace function public.club_reclamar_consumo(
  p_producto text, p_monto numeric, p_ticket text, p_fecha date,
  p_archivo_path text, p_archivo_tipo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ppm int;
  v_cfg public.club_config;
  v_id bigint;
  v_puntos int;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if not exists (select 1 from public.club_socios where user_id = v_uid) then
    raise exception 'Primero súmate a La Cecilia Club.';
  end if;
  select * into v_cfg from public.club_config where id = 1;
  select puntos_por_mil into v_ppm from public.club_productos where codigo = p_producto and activo;
  if v_ppm is null then raise exception 'Elige un producto válido.'; end if;
  if p_monto is null or p_monto <= 0 or p_monto > 10000000 then raise exception 'Ingresa un monto válido.'; end if;
  if length(public.club_norm_ticket(p_ticket)) < 3 then raise exception 'Ingresa el número de ticket.'; end if;
  if p_fecha is null or p_fecha > public.hoy_ar() or p_fecha < public.hoy_ar() - v_cfg.dias_ticket then
    raise exception 'La fecha del ticket debe ser de los últimos % días.', v_cfg.dias_ticket;
  end if;
  if coalesce(p_archivo_path, '') not like v_uid::text || '/%' then raise exception 'Adjunta la foto del ticket.'; end if;
  if (select count(*) from public.club_consumos where user_id = v_uid and estado = 'pendiente') >= 10 then
    raise exception 'Tienes muchos tickets en revisión. Espera a que el personal los revise.';
  end if;

  v_puntos := floor(p_monto / 1000)::int * v_ppm;
  insert into public.club_consumos (user_id, producto, monto, ticket, fecha, puntos, estado, origen,
                                    archivo_path, archivo_tipo, cargado_por)
  values (v_uid, p_producto, p_monto, trim(p_ticket), p_fecha, v_puntos, 'pendiente', 'cliente',
          p_archivo_path, p_archivo_tipo, v_uid)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'puntos', v_puntos);
exception when unique_violation then
  raise exception 'Ese ticket ya fue cargado.';
end $$;

-- Canjear puntos por un voucher (se usan primero los puntos que vencen antes).
create or replace function public.club_canjear(p_canje_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_op public.club_canjes;
  v_cfg public.club_config;
  v_saldo int;
  v_falta int;
  v_lote record;
  v_usar int;
  v_codigo text;
  v_v public.club_vouchers;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if not exists (select 1 from public.club_socios where user_id = v_uid) then
    raise exception 'Primero súmate a La Cecilia Club.';
  end if;
  select * into v_op from public.club_canjes where id = p_canje_id and activo;
  if v_op.id is null then raise exception 'Esa opción de canje no está disponible.'; end if;
  select * into v_cfg from public.club_config where id = 1;

  -- Bloquea los lotes del socio para que dos canjes simultáneos no usen los mismos puntos.
  perform 1 from public.club_lotes where user_id = v_uid and restantes > 0 and vence_at > now() for update;
  v_saldo := public.club_saldo_de(v_uid);
  if v_saldo < v_op.puntos then
    raise exception 'Te faltan % puntos para este canje.', v_op.puntos - v_saldo;
  end if;

  v_falta := v_op.puntos;
  for v_lote in select id, restantes from public.club_lotes
                where user_id = v_uid and restantes > 0 and vence_at > now()
                order by vence_at, id loop
    exit when v_falta = 0;
    v_usar := least(v_lote.restantes, v_falta);
    update public.club_lotes set restantes = restantes - v_usar where id = v_lote.id;
    v_falta := v_falta - v_usar;
  end loop;

  v_codigo := public.club_nuevo_codigo();

  insert into public.club_vouchers (user_id, codigo, canje_id, nombre, porcentaje, puntos, condicion, vence_at)
  values (v_uid, v_codigo, v_op.id, v_op.nombre, v_op.porcentaje, v_op.puntos, v_op.condicion,
          ((public.hoy_ar() + v_cfg.dias_voucher + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  returning * into v_v;
  return to_jsonb(v_v) || jsonb_build_object('saldo', public.club_saldo_de(v_uid));
end $$;

-- 10.11 Funciones del personal (encargado y super admin)
create or replace function public.club_exigir_staff()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_staff() then raise exception 'No tienes permiso para realizar esta acción.'; end if;
end $$;
create or replace function public.club_exigir_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un super admin puede realizar esta acción.'; end if;
end $$;

-- Buscar socios por número, DNI, nombre o correo (sin texto: los últimos 50).
create or replace function public.club_buscar_socios(p_texto text default null)
returns table (user_id uuid, numero text, dni text, nombre text, email text, saldo int, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_t text := trim(coalesce(p_texto, ''));
begin
  perform public.club_exigir_staff();
  return query
    select s.user_id, s.numero, s.dni, p.nombre, p.email, public.club_saldo_de(s.user_id), s.created_at
    from public.club_socios s join public.profiles p on p.id = s.user_id
    where v_t = ''
       or upper(s.numero) = upper(v_t)
       or s.dni = regexp_replace(v_t, '\D', '', 'g')
       or p.nombre ilike '%' || v_t || '%'
       or p.email  ilike '%' || v_t || '%'
    order by s.created_at desc
    limit 50;
end $$;

-- Cargar un consumo en el momento (identificando al socio por número o DNI).
create or replace function public.club_registrar_consumo(
  p_socio text, p_producto text, p_monto numeric, p_ticket text, p_fecha date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_s public.club_socios;
  v_ppm int;
  v_cfg public.club_config;
  v_fecha date := coalesce(p_fecha, public.hoy_ar());
  v_puntos int;
  v_id bigint;
begin
  perform public.club_exigir_staff();
  v_s := public.club_socio_por(p_socio);
  if v_s.user_id is null then raise exception 'No encontramos un socio con ese número o DNI.'; end if;
  select * into v_cfg from public.club_config where id = 1;
  select puntos_por_mil into v_ppm from public.club_productos where codigo = p_producto and activo;
  if v_ppm is null then raise exception 'Elige un producto válido.'; end if;
  if p_monto is null or p_monto <= 0 or p_monto > 10000000 then raise exception 'Ingresa un monto válido.'; end if;
  if length(public.club_norm_ticket(p_ticket)) < 3 then raise exception 'Ingresa el número de ticket.'; end if;
  if v_fecha > public.hoy_ar() or v_fecha < public.hoy_ar() - v_cfg.dias_ticket then
    raise exception 'La fecha del ticket debe ser de los últimos % días.', v_cfg.dias_ticket;
  end if;

  v_puntos := floor(p_monto / 1000)::int * v_ppm;
  insert into public.club_consumos (user_id, producto, monto, ticket, fecha, puntos, estado, origen, cargado_por)
  values (v_s.user_id, p_producto, p_monto, trim(p_ticket), v_fecha, v_puntos, 'acreditado', 'personal', auth.uid())
  returning id into v_id;
  if v_puntos > 0 then
    insert into public.club_lotes (user_id, origen, consumo_id, puntos, restantes, vence_at)
    values (v_s.user_id, 'consumo', v_id, v_puntos, v_puntos, public.club_vence(v_fecha));
  end if;
  return jsonb_build_object('id', v_id, 'puntos', v_puntos, 'numero', v_s.numero,
    'nombre', (select nombre from public.profiles where id = v_s.user_id),
    'saldo', public.club_saldo_de(v_s.user_id));
exception when unique_violation then
  raise exception 'Ese ticket ya fue cargado para ese producto.';
end $$;

-- Aprobar o rechazar un ticket informado por el cliente.
create or replace function public.club_resolver_consumo(p_id bigint, p_aprobar boolean, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_c public.club_consumos;
begin
  perform public.club_exigir_staff();
  select * into v_c from public.club_consumos where id = p_id for update;
  if v_c.id is null or v_c.estado <> 'pendiente' then raise exception 'Ese ticket ya fue revisado.'; end if;
  if not p_aprobar and length(trim(coalesce(p_nota, ''))) < 3 then
    raise exception 'Indica el motivo del rechazo.';
  end if;

  update public.club_consumos
     set estado = case when p_aprobar then 'acreditado' else 'rechazado' end,
         nota = nullif(left(trim(coalesce(p_nota, '')), 300), ''),
         revisado_por = auth.uid(), revisado_at = now()
   where id = p_id;
  if p_aprobar and v_c.puntos > 0 then
    insert into public.club_lotes (user_id, origen, consumo_id, puntos, restantes, vence_at)
    values (v_c.user_id, 'consumo', v_c.id, v_c.puntos, v_c.puntos, public.club_vence(v_c.fecha));
  end if;
  return jsonb_build_object('id', p_id, 'estado', case when p_aprobar then 'acreditado' else 'rechazado' end,
                            'puntos', case when p_aprobar then v_c.puntos else 0 end);
end $$;

-- Consultar un voucher por código (para cobrar en la caja).
create or replace function public.club_ver_voucher(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.club_vouchers; v_estado text;
begin
  perform public.club_exigir_staff();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, '')));
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  v_estado := case when v.estado = 'vigente' and v.vence_at <= now() then 'vencido' else v.estado end;
  return to_jsonb(v) || jsonb_build_object(
    'estado_actual', v_estado,
    'socio', (select jsonb_build_object('numero', s.numero, 'dni', s.dni, 'nombre', p.nombre)
              from public.club_socios s join public.profiles p on p.id = s.user_id where s.user_id = v.user_id));
end $$;

-- Marcar un voucher como usado.
create or replace function public.club_usar_voucher(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.club_vouchers;
begin
  perform public.club_exigir_staff();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  if v.estado = 'usado' then raise exception 'Este voucher ya fue usado el %.', to_char(v.usado_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY HH24:MI'); end if;
  if v.estado = 'anulado' then raise exception 'Este voucher fue anulado.'; end if;
  if v.vence_at <= now() then raise exception 'Este voucher está vencido.'; end if;
  update public.club_vouchers set estado = 'usado', usado_at = now(), usado_por = auth.uid() where id = v.id;
  return jsonb_build_object('codigo', v.codigo, 'estado', 'usado', 'porcentaje', v.porcentaje);
end $$;

-- 10.12 Funciones solo para el super admin
-- Anular un consumo acreditado: se quitan los puntos que todavía no se usaron.
create or replace function public.club_anular_consumo(p_id bigint, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_c public.club_consumos; v_quitados int;
begin
  perform public.club_exigir_admin();
  select * into v_c from public.club_consumos where id = p_id for update;
  if v_c.id is null or v_c.estado <> 'acreditado' then raise exception 'Solo se pueden anular consumos acreditados.'; end if;
  select coalesce(restantes, 0) into v_quitados from public.club_lotes where consumo_id = p_id;
  update public.club_lotes set anulados = restantes, restantes = 0 where consumo_id = p_id;
  update public.club_consumos
     set estado = 'anulado', nota = nullif(left(trim(coalesce(p_nota, '')), 300), ''),
         revisado_por = auth.uid(), revisado_at = now()
   where id = p_id;
  return jsonb_build_object('id', p_id, 'puntos_quitados', coalesce(v_quitados, 0));
end $$;

-- Anular un voucher (opcionalmente devolviendo los puntos al socio).
create or replace function public.club_anular_voucher(p_codigo text, p_devolver boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.club_vouchers;
begin
  perform public.club_exigir_admin();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  if v.estado <> 'vigente' then raise exception 'Solo se pueden anular vouchers vigentes.'; end if;
  update public.club_vouchers set estado = 'anulado' where id = v.id;
  if p_devolver and v.puntos > 0 then
    insert into public.club_lotes (user_id, origen, detalle, puntos, restantes, vence_at)
    values (v.user_id, 'ajuste', 'Devolución del voucher ' || v.codigo, v.puntos, v.puntos, public.club_vence(public.hoy_ar()));
  end if;
  return jsonb_build_object('codigo', v.codigo, 'estado', 'anulado', 'devueltos', case when p_devolver and v.puntos > 0 then v.puntos else 0 end);
end $$;

-- Permisos de ejecución: solo usuarios con sesión (cada función valida además el rol).
do $$
declare f text;
begin
  foreach f in array array[
    'club_unirme(text)',
    'club_reclamar_consumo(text,numeric,text,date,text,text)',
    'club_canjear(bigint)',
    'club_buscar_socios(text)',
    'club_registrar_consumo(text,text,numeric,text,date)',
    'club_resolver_consumo(bigint,boolean,text)',
    'club_ver_voucher(text)',
    'club_usar_voucher(text)',
    'club_anular_consumo(bigint,text)',
    'club_anular_voucher(text,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 10.13 Fotos de tickets informados por los clientes (bucket privado)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-tickets', 'club-tickets', false, 5242880,
        array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists club_tickets_subir  on storage.objects;
drop policy if exists club_tickets_ver    on storage.objects;
drop policy if exists club_tickets_borrar on storage.objects;
create policy club_tickets_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'club-tickets' and (storage.foldername(name))[1] = auth.uid()::text);
create policy club_tickets_ver on storage.objects for select to authenticated
  using (bucket_id = 'club-tickets'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.es_staff()));
create policy club_tickets_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'club-tickets' and (
           public.es_admin()
           or ((storage.foldername(name))[1] = auth.uid()::text
               and not exists (select 1 from public.club_consumos c where c.archivo_path = name))));

-- 10.14 Diapositiva del carrusel con enlace al club
alter table public.promociones add column if not exists enlace text;
alter table public.promociones add column if not exists boton  text;
alter table public.promociones drop constraint if exists promociones_enlace_check;
alter table public.promociones add constraint promociones_enlace_check
  check (enlace is null or (length(enlace) <= 300 and enlace ~ '^(#[a-z0-9-]{1,40}|https://[^\s"<>]{3,}[^\s"<>]*)$'));
alter table public.promociones drop constraint if exists promociones_boton_check;
alter table public.promociones add constraint promociones_boton_check
  check (boton is null or length(trim(boton)) between 2 and 30);

insert into public.promociones (titulo, descripcion, emoji, color, orden, enlace, boton)
select 'Súmate a La Cecilia Club', 'Te regalamos 10 puntos por sumarte. Acumula en cada carga y canjéalos por descuentos.',
       '⭐', '#14532d', 0, '#club', 'Quiero sumarme'
where not exists (select 1 from public.promociones where enlace = '#club');

-- Socios que se sumaron antes de este cambio: también reciben su voucher de bienvenida.
do $$ begin
  perform public.club_dar_voucher_bienvenida(s.user_id)
  from public.club_socios s
  where not exists (select 1 from public.club_vouchers v where v.user_id = s.user_id and v.tipo = 'bienvenida');
end $$;

-- Textos del carrusel que prometían un envío por correo
update public.promociones
   set descripcion = 'Súmate a La Cecilia Club y recibe tu voucher al instante en tu cuenta.',
       enlace = coalesce(enlace, '#club'), boton = coalesce(boton, 'Quiero mi voucher')
 where descripcion ilike '%voucher por correo%'
    or (titulo = '20% en tu primera carga' and enlace is null);

-- =====================================================================
-- 11. "Mis datos" del cliente y campañas (cumpleaños y cambio de aceite)
--   · Perfil: celular, fecha de nacimiento y permisos de contacto (Ley 25.326).
--   · Vehículos del cliente, voucher de cumpleaños, puntos por completar
--     el perfil y oferta de aceite. Listados para el personal.
-- =====================================================================
-- 11.1 Reglas nuevas (se editan en Panel → Club → Reglas)
alter table public.club_config add column if not exists puntos_perfil       int not null default 20;
alter table public.club_config add column if not exists voucher_cumple_pct  int not null default 15;
alter table public.club_config add column if not exists dias_voucher_cumple int not null default 30;
alter table public.club_config add column if not exists voucher_aceite_pct  int not null default 10;
alter table public.club_config add column if not exists dias_voucher_aceite int not null default 15;
alter table public.club_config add column if not exists meses_aceite        int not null default 6;
alter table public.club_config drop constraint if exists club_config_campanas_check;
alter table public.club_config add constraint club_config_campanas_check check (
  puntos_perfil between 0 and 100000
  and voucher_cumple_pct between 0 and 100 and dias_voucher_cumple between 1 and 365
  and voucher_aceite_pct between 0 and 100 and dias_voucher_aceite between 1 and 365
  and meses_aceite between 1 and 36);

-- Nuevos tipos de voucher y de lote de puntos
alter table public.club_vouchers add column if not exists periodo text;
alter table public.club_vouchers drop constraint if exists club_vouchers_tipo_check;
alter table public.club_vouchers add constraint club_vouchers_tipo_check
  check (tipo in ('canje','bienvenida','cumpleanos','aceite'));
-- Un solo voucher de cumpleaños por socio y por año
create unique index if not exists club_vouchers_cumple_uq on public.club_vouchers (user_id, periodo) where tipo = 'cumpleanos';

alter table public.club_lotes drop constraint if exists club_lotes_origen_check;
alter table public.club_lotes add constraint club_lotes_origen_check
  check (origen in ('bienvenida','consumo','ajuste','perfil'));

alter table public.profiles add column if not exists apellido text not null default '';

-- 11.2 Perfil del cliente (solo se escribe con perfil_guardar)
create table if not exists public.clientes_perfil (
  user_id               uuid primary key references public.profiles(id) on delete cascade,
  telefono              text check (telefono ~ '^[0-9]{10}$'),          -- código de área + número, sin 0 ni 15
  fecha_nacimiento      date,
  nacimiento_cargado_at timestamptz,
  acepta_whatsapp       boolean not null default false,
  acepta_email          boolean not null default false,
  consentimiento_at     timestamptz,                                    -- última vez que cambió los permisos
  premio_at             timestamptz,                                    -- cuándo recibió los puntos por completar
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- 11.3 Vehículos del cliente
create table if not exists public.clientes_vehiculos (
  id            bigint generated always as identity primary key,
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  tipo          text not null check (tipo in ('auto','camioneta','moto','utilitario','camion')),
  marca         text not null check (length(trim(marca)) between 2 and 40),
  modelo        text check (modelo is null or length(trim(modelo)) between 1 and 60),
  anio          int  check (anio is null or anio between 1950 and 2100),
  combustible   text not null check (combustible in ('nafta','diesel','gnc','hibrido','electrico')),
  km            int  check (km is null or km between 0 and 3000000),
  ultimo_aceite date,                                                   -- mes del último cambio de aceite
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists clientes_vehiculos_user_idx on public.clientes_vehiculos (user_id);

alter table public.clientes_perfil    enable row level security;
alter table public.clientes_vehiculos enable row level security;
revoke all on public.clientes_perfil    from anon;
revoke all on public.clientes_vehiculos from anon;

drop policy if exists clientes_perfil_leer on public.clientes_perfil;
create policy clientes_perfil_leer on public.clientes_perfil for select to authenticated
  using (user_id = auth.uid() or public.es_staff());

drop policy if exists clientes_vehiculos_leer   on public.clientes_vehiculos;
drop policy if exists clientes_vehiculos_crear  on public.clientes_vehiculos;
drop policy if exists clientes_vehiculos_editar on public.clientes_vehiculos;
drop policy if exists clientes_vehiculos_borrar on public.clientes_vehiculos;
create policy clientes_vehiculos_leer   on public.clientes_vehiculos for select to authenticated
  using (user_id = auth.uid() or public.es_staff());
create policy clientes_vehiculos_crear  on public.clientes_vehiculos for insert to authenticated
  with check (user_id = auth.uid());
create policy clientes_vehiculos_editar on public.clientes_vehiculos for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy clientes_vehiculos_borrar on public.clientes_vehiculos for delete to authenticated
  using (user_id = auth.uid());

-- Validaciones de los vehículos: máximo 5 por cliente, fechas coherentes, textos limpios.
create or replace function public.vehiculo_validar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.marca  := trim(new.marca);
  new.modelo := nullif(trim(coalesce(new.modelo, '')), '');
  if new.ultimo_aceite is not null then
    new.ultimo_aceite := date_trunc('month', new.ultimo_aceite)::date;
    if new.ultimo_aceite > public.hoy_ar() then raise exception 'El último cambio de aceite no puede ser una fecha futura.'; end if;
    if new.ultimo_aceite < date '2000-01-01' then raise exception 'Revisa la fecha del último cambio de aceite.'; end if;
  end if;
  if new.anio is not null and new.anio > extract(year from public.hoy_ar())::int + 1 then
    raise exception 'Revisa el año del vehículo.';
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from public.clientes_vehiculos where user_id = new.user_id) >= 5 then
      raise exception 'Puedes cargar hasta 5 vehículos.';
    end if;
  else
    new.user_id := old.user_id;            -- un vehículo no cambia de dueño
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists clientes_vehiculos_validar on public.clientes_vehiculos;
create trigger clientes_vehiculos_validar before insert or update on public.clientes_vehiculos
  for each row execute function public.vehiculo_validar();

-- 11.4 Premio por completar el perfil (teléfono + cumpleaños + un vehículo), una sola vez y solo socios.
create or replace function public.perfil_dar_premio(p_user uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_pts int; v_ok boolean;
begin
  select puntos_perfil into v_pts from public.club_config where id = 1;
  if coalesce(v_pts, 0) <= 0 then return 0; end if;
  if not exists (select 1 from public.club_socios where user_id = p_user) then return 0; end if;
  select p.telefono is not null and p.fecha_nacimiento is not null and p.premio_at is null
     and exists (select 1 from public.clientes_vehiculos v where v.user_id = p_user)
    into v_ok
    from public.clientes_perfil p where p.user_id = p_user for update;
  if not coalesce(v_ok, false) then return 0; end if;
  update public.clientes_perfil set premio_at = now() where user_id = p_user;
  insert into public.club_lotes (user_id, origen, detalle, puntos, restantes, vence_at)
  values (p_user, 'perfil', 'Puntos por completar tus datos', v_pts, v_pts, public.club_vence(public.hoy_ar()));
  return v_pts;
end $$;
revoke all on function public.perfil_dar_premio(uuid) from public, anon, authenticated;

-- 11.5 Voucher de cumpleaños: se entrega en el mes del cumpleaños, uno por año.
--      La fecha debe estar cargada hace 30 días o más (evita que alguien la invente para recibir el regalo).
create or replace function public.club_dar_voucher_cumple(p_user uuid)
returns public.club_vouchers language plpgsql security definer set search_path = public as $$
declare
  v_cfg public.club_config; v_p public.clientes_perfil; v public.club_vouchers;
  v_hoy date := public.hoy_ar();
  v_anio text := extract(year from public.hoy_ar())::text;
begin
  select * into v_cfg from public.club_config where id = 1;
  if v_cfg.voucher_cumple_pct <= 0 then return null; end if;
  if not exists (select 1 from public.club_socios where user_id = p_user) then return null; end if;
  select * into v_p from public.clientes_perfil where user_id = p_user;
  if v_p.fecha_nacimiento is null then return null; end if;
  if extract(month from v_p.fecha_nacimiento) <> extract(month from v_hoy) then return null; end if;
  if v_p.nacimiento_cargado_at > now() - interval '30 days' then return null; end if;
  select * into v from public.club_vouchers where user_id = p_user and tipo = 'cumpleanos' and periodo = v_anio;
  if v.id is not null then return v; end if;
  insert into public.club_vouchers (user_id, codigo, tipo, periodo, nombre, porcentaje, puntos, condicion, vence_at)
  values (p_user, public.club_nuevo_codigo(), 'cumpleanos', v_anio,
          '¡Feliz cumpleaños! ' || v_cfg.voucher_cumple_pct || '% de regalo', v_cfg.voucher_cumple_pct, 0,
          'Regalo de cumpleaños. Válido en una compra, por única vez.',
          ((v_hoy + v_cfg.dias_voucher_cumple + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  on conflict do nothing
  returning * into v;
  if v.id is null then  -- otra sesión lo creó en el mismo instante
    select * into v from public.club_vouchers where user_id = p_user and tipo = 'cumpleanos' and periodo = v_anio;
  end if;
  return v;
end $$;
revoke all on function public.club_dar_voucher_cumple(uuid) from public, anon, authenticated;

-- 11.6 Funciones para el cliente
-- Resumen de "Mis datos". Además entrega lo que corresponda (premio y voucher de cumpleaños).
create or replace function public.perfil_resumen()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_premio int; v_cumple public.club_vouchers; v_p public.clientes_perfil;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  v_premio := public.perfil_dar_premio(v_uid);
  v_cumple := public.club_dar_voucher_cumple(v_uid);
  select * into v_p from public.clientes_perfil where user_id = v_uid;
  return jsonb_build_object(
    'perfil', case when v_p.user_id is null then null else to_jsonb(v_p) end,
    'vehiculos', coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at) from public.clientes_vehiculos v where v.user_id = v_uid), '[]'::jsonb),
    'premio_nuevo', v_premio,
    'voucher_cumple', case when v_cumple.id is null then null else to_jsonb(v_cumple) end);
end $$;

-- Guarda teléfono, fecha de nacimiento y permisos. La fecha de nacimiento se carga una sola vez:
-- después solo la cambia un super admin (protege el regalo de cumpleaños).
create or replace function public.perfil_guardar(p_telefono text, p_nacimiento date,
                                                 p_whatsapp boolean, p_email boolean,
                                                 p_nombre text default null, p_apellido text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tel text := nullif(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), '');
  v_ant public.clientes_perfil;
  v_hoy date := public.hoy_ar();
  v_nom text := nullif(regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g'), '');
  v_ape text := nullif(regexp_replace(trim(coalesce(p_apellido, '')), '\s+', ' ', 'g'), '');
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  -- Nombre y apellido (opcionales en la llamada: si no vienen, no se cambian)
  if p_nombre is not null and (v_nom is null or length(v_nom) < 2 or length(v_nom) > 80) then
    raise exception 'Ingresa tu nombre (entre 2 y 80 letras).';
  end if;
  if p_apellido is not null and (v_ape is null or length(v_ape) < 2 or length(v_ape) > 80) then
    raise exception 'Ingresa tu apellido (entre 2 y 80 letras).';
  end if;
  if v_nom is not null or v_ape is not null then
    update public.profiles set nombre = coalesce(v_nom, nombre), apellido = coalesce(v_ape, apellido) where id = v_uid;
  end if;
  if v_tel is not null and v_tel !~ '^[0-9]{10}$' then
    raise exception 'Revisa tu celular: código de área y número suman 10 dígitos (sin 0 ni 15).';
  end if;
  if p_nacimiento is not null and (p_nacimiento > v_hoy - interval '16 years' or p_nacimiento < date '1920-01-01') then
    raise exception 'Revisa tu fecha de nacimiento (debes tener 16 años o más).';
  end if;
  if coalesce(p_whatsapp, false) and v_tel is null then
    raise exception 'Para recibir beneficios por WhatsApp, ingresa tu celular.';
  end if;
  select * into v_ant from public.clientes_perfil where user_id = v_uid for update;
  if v_ant.fecha_nacimiento is not null and p_nacimiento is distinct from v_ant.fecha_nacimiento then
    raise exception 'Tu fecha de nacimiento ya está registrada. Si hay un error, pide que la corrijan en la estación.';
  end if;

  insert into public.clientes_perfil as p (user_id, telefono, fecha_nacimiento, nacimiento_cargado_at,
                                           acepta_whatsapp, acepta_email, consentimiento_at, updated_at)
  values (v_uid, v_tel, p_nacimiento, case when p_nacimiento is not null then now() end,
          coalesce(p_whatsapp, false), coalesce(p_email, false), now(), now())
  on conflict (user_id) do update set
    telefono = excluded.telefono,
    fecha_nacimiento = coalesce(p.fecha_nacimiento, excluded.fecha_nacimiento),
    nacimiento_cargado_at = coalesce(p.nacimiento_cargado_at, excluded.nacimiento_cargado_at),
    acepta_whatsapp = excluded.acepta_whatsapp,
    acepta_email = excluded.acepta_email,
    consentimiento_at = case when p.acepta_whatsapp is distinct from excluded.acepta_whatsapp
                               or p.acepta_email is distinct from excluded.acepta_email
                             then now() else p.consentimiento_at end,
    updated_at = now();
  return public.perfil_resumen();
end $$;

-- Al agregar un vehículo se revisa si el perfil quedó completo (premio).
create or replace function public.vehiculo_tras_alta()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.perfil_dar_premio(new.user_id);
  return null;
end $$;
drop trigger if exists clientes_vehiculos_premio on public.clientes_vehiculos;
create trigger clientes_vehiculos_premio after insert on public.clientes_vehiculos
  for each row execute function public.vehiculo_tras_alta();

-- 11.7 Funciones para el personal (campañas)
-- Corrige la fecha de nacimiento de un cliente (solo super admin).
create or replace function public.perfil_corregir_nacimiento(p_user uuid, p_nacimiento date)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.club_exigir_admin();
  if p_nacimiento is null or p_nacimiento > public.hoy_ar() - interval '16 years' or p_nacimiento < date '1920-01-01' then
    raise exception 'Revisa la fecha de nacimiento.';
  end if;
  update public.clientes_perfil set fecha_nacimiento = p_nacimiento, updated_at = now() where user_id = p_user;
  if not found then raise exception 'Ese cliente todavía no cargó sus datos.'; end if;
end $$;

-- Cumpleaños de un mes (1 a 12).
create or replace function public.campana_cumpleanos(p_mes int)
returns table (user_id uuid, nombre text, email text, telefono text, numero text, dia int, cumple int,
               acepta_whatsapp boolean, acepta_email boolean, voucher_codigo text, voucher_estado text,
               voucher_pct int, apto_regalo boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_anio int := extract(year from public.hoy_ar())::int;
begin
  perform public.club_exigir_staff();
  if p_mes not between 1 and 12 then raise exception 'Mes inválido.'; end if;
  return query
    select p.user_id, pr.nombre, pr.email, p.telefono, s.numero,
           extract(day from p.fecha_nacimiento)::int,
           v_anio - extract(year from p.fecha_nacimiento)::int,
           p.acepta_whatsapp, p.acepta_email,
           v.codigo, case when v.id is null then null when v.estado = 'vigente' and v.vence_at <= now() then 'vencido' else v.estado end,
           v.porcentaje,
           (s.user_id is not null and p.nacimiento_cargado_at <= now() - interval '30 days')
    from public.clientes_perfil p
    join public.profiles pr on pr.id = p.user_id
    left join public.club_socios s on s.user_id = p.user_id
    left join public.club_vouchers v on v.user_id = p.user_id and v.tipo = 'cumpleanos' and v.periodo = v_anio::text
    where p.fecha_nacimiento is not null and extract(month from p.fecha_nacimiento) = p_mes
    order by extract(day from p.fecha_nacimiento), pr.nombre;
end $$;

-- Vehículos para ofrecer el cambio de aceite.
--   p_estado: 'toca' (pasaron los meses configurados o no hay dato) | 'pronto' (vence en el próximo mes) | 'todos'
create or replace function public.campana_aceite(p_estado text default 'toca', p_tipo text default null, p_combustible text default null)
returns table (vehiculo_id bigint, user_id uuid, nombre text, email text, telefono text, numero text,
               tipo text, marca text, modelo text, anio int, combustible text, km int, ultimo_aceite date,
               proximo date, acepta_whatsapp boolean, acepta_email boolean, ultima_oferta timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_meses int; v_hoy date := public.hoy_ar();
begin
  perform public.club_exigir_staff();
  select meses_aceite into v_meses from public.club_config where id = 1;
  return query
    select x.* from (
      select v.id, v.user_id, pr.nombre, pr.email, p.telefono, s.numero,
             v.tipo, v.marca, v.modelo, v.anio, v.combustible, v.km, v.ultimo_aceite,
             case when v.ultimo_aceite is null then null else (v.ultimo_aceite + make_interval(months => v_meses))::date end as proximo,
             coalesce(p.acepta_whatsapp, false), coalesce(p.acepta_email, false),
             (select max(o.created_at) from public.club_vouchers o where o.user_id = v.user_id and o.tipo = 'aceite')
      from public.clientes_vehiculos v
      join public.profiles pr on pr.id = v.user_id
      left join public.clientes_perfil p on p.user_id = v.user_id
      left join public.club_socios s on s.user_id = v.user_id
      where v.combustible <> 'electrico'
        and (p_tipo is null or v.tipo = p_tipo)
        and (p_combustible is null or v.combustible = p_combustible)
    ) x
    where coalesce(p_estado, 'todos') = 'todos'
       or (p_estado = 'toca'   and (x.proximo is null or x.proximo <= v_hoy))
       or (p_estado = 'pronto' and x.proximo > v_hoy and x.proximo <= (v_hoy + interval '1 month')::date)
    order by x.proximo nulls first, x.nombre;
end $$;

-- Genera (o devuelve) el voucher de cumpleaños de un socio para enviarlo por WhatsApp o correo.
create or replace function public.campana_voucher_cumple(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.club_vouchers;
begin
  perform public.club_exigir_staff();
  if not exists (select 1 from public.club_socios where user_id = p_user) then
    raise exception 'El cliente no es socio del club: invítalo a sumarse para recibir su regalo.';
  end if;
  v := public.club_dar_voucher_cumple(p_user);
  if v.id is null then
    raise exception 'Este cliente todavía no puede recibir el regalo (no es su mes de cumpleaños o cargó la fecha hace menos de 30 días).';
  end if;
  return to_jsonb(v);
end $$;

-- Genera un voucher de descuento en aceite para un socio (como máximo uno cada 60 días).
create or replace function public.campana_voucher_aceite(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_cfg public.club_config; v public.club_vouchers;
begin
  perform public.club_exigir_staff();
  select * into v_cfg from public.club_config where id = 1;
  if v_cfg.voucher_aceite_pct <= 0 then raise exception 'La oferta de aceite está desactivada en las reglas del club.'; end if;
  if not exists (select 1 from public.club_socios where user_id = p_user) then
    raise exception 'El cliente no es socio del club: invítalo a sumarse para recibir la oferta.';
  end if;
  perform 1 from public.club_socios where user_id = p_user for update;   -- evita dos ofertas simultáneas
  select * into v from public.club_vouchers
   where user_id = p_user and tipo = 'aceite' and created_at > now() - interval '60 days'
   order by created_at desc limit 1;
  if v.id is not null then
    if v.estado = 'vigente' and v.vence_at > now() then return to_jsonb(v) || jsonb_build_object('repetido', true); end if;
    raise exception 'Este cliente ya recibió una oferta de aceite en los últimos 60 días.';
  end if;
  insert into public.club_vouchers (user_id, codigo, tipo, periodo, nombre, porcentaje, puntos, condicion, vence_at)
  values (p_user, public.club_nuevo_codigo(), 'aceite', to_char(public.hoy_ar(), 'YYYY-MM'),
          'Cambio de aceite ' || v_cfg.voucher_aceite_pct || '% off', v_cfg.voucher_aceite_pct, 0,
          'Válido en lubricantes y cambio de aceite, por única vez.',
          ((public.hoy_ar() + v_cfg.dias_voucher_aceite + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires'))
  returning * into v;
  return to_jsonb(v);
end $$;

-- Números para planificar campañas.
create or replace function public.campana_resumen()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.club_exigir_staff();
  return jsonb_build_object(
    'clientes',     (select count(*) from public.profiles where rol = 'cliente'),
    'con_perfil',   (select count(*) from public.clientes_perfil),
    'con_telefono', (select count(*) from public.clientes_perfil where telefono is not null),
    'con_cumple',   (select count(*) from public.clientes_perfil where fecha_nacimiento is not null),
    'whatsapp',     (select count(*) from public.clientes_perfil where acepta_whatsapp),
    'email',        (select count(*) from public.clientes_perfil where acepta_email),
    'vehiculos',    (select count(*) from public.clientes_vehiculos),
    'cumple_mes',   (select count(*) from public.clientes_perfil where extract(month from fecha_nacimiento) = extract(month from public.hoy_ar())),
    'por_tipo',     coalesce((select jsonb_object_agg(tipo, n) from (select tipo, count(*) n from public.clientes_vehiculos group by tipo) t), '{}'::jsonb),
    'por_combustible', coalesce((select jsonb_object_agg(combustible, n) from (select combustible, count(*) n from public.clientes_vehiculos group by combustible) t), '{}'::jsonb));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'perfil_resumen()', 'perfil_guardar(text,date,boolean,boolean,text,text)', 'perfil_corregir_nacimiento(uuid,date)',
    'campana_cumpleanos(int)', 'campana_aceite(text,text,text)', 'campana_voucher_cumple(uuid)',
    'campana_voucher_aceite(uuid)', 'campana_resumen()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.vehiculo_validar() from public, anon, authenticated;
revoke all on function public.vehiculo_tras_alta() from public, anon, authenticated;

-- =====================================================================
-- 12. Rol "Vendedor/a", solicitudes de cambio de precio y control por persona
--   · Vendedor: ve pedidos (los marca pagados/entregados) y comprobantes, carga
--     consumos, valida vouchers y pide cambios de precio. No modifica ni borra.
--   · Encargado y super admin aprueban los precios (nunca su propia solicitud).
--   · Historial de precios y reporte por persona (anti-fraude).
-- =====================================================================
-- 12.1 Rol nuevo
alter table public.profiles drop constraint if exists profiles_rol_check;
alter table public.profiles add constraint profiles_rol_check
  check (rol in ('cliente','vendedor','encargado','superadmin'));

create or replace function public.es_vendedor()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() = 'vendedor', false)
$$;
-- Personal de la estación: vendedor, encargado o super admin
create or replace function public.es_personal()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() in ('vendedor','encargado','superadmin'), false)
$$;
create or replace function public.club_exigir_venta()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_personal() then raise exception 'No tienes permiso para realizar esta acción.'; end if;
end $$;

-- 12.2 Lo que el vendedor puede VER (nunca escribir directo)
drop policy if exists pedidos_leer on public.pedidos;
create policy pedidos_leer on public.pedidos for select
  using (user_id = auth.uid() or public.es_personal());

drop policy if exists comprobantes_leer on public.comprobantes;
create policy comprobantes_leer on public.comprobantes for select
  using (user_id = auth.uid() or public.es_personal());

drop policy if exists comprobantes_ver on storage.objects;
create policy comprobantes_ver on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.es_personal()));

-- Nombre y correo solo de quienes hicieron un pedido o enviaron un comprobante (para atenderlos).
drop policy if exists profiles_leer on public.profiles;
create policy profiles_leer on public.profiles for select
  using (id = auth.uid() or public.es_staff()
         or (public.es_vendedor() and (exists (select 1 from public.pedidos p where p.user_id = profiles.id)
                                    or exists (select 1 from public.comprobantes c where c.user_id = profiles.id))));

-- 12.3 Estado de los pedidos: quién y cuándo lo cambió
alter table public.pedidos add column if not exists estado_por uuid references public.profiles(id) on delete set null;
alter table public.pedidos add column if not exists estado_at  timestamptz;
create or replace function public.pedido_marcar_estado()
returns trigger language plpgsql as $$
begin
  if new.estado is distinct from old.estado then new.estado_por := auth.uid(); new.estado_at := now(); end if;
  return new;
end $$;
drop trigger if exists pedidos_estado on public.pedidos;
create trigger pedidos_estado before update on public.pedidos
  for each row execute function public.pedido_marcar_estado();

-- Vendedor y encargado: solo avanzan el pedido (pendiente → pagado → entregado).
-- El super admin puede poner cualquier estado (también cancelar).
create or replace function public.pedido_cambiar_estado(p_id bigint, p_estado text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.pedidos;
begin
  perform public.club_exigir_venta();
  select * into v from public.pedidos where id = p_id for update;
  if v.id is null then raise exception 'No existe ese pedido.'; end if;
  if p_estado not in ('pendiente','pagado','entregado','cancelado') then raise exception 'Estado inválido.'; end if;
  if p_estado = v.estado then return jsonb_build_object('id', v.id, 'estado', v.estado); end if;
  if not public.es_admin() and not ((v.estado = 'pendiente' and p_estado in ('pagado','entregado'))
                                  or (v.estado = 'pagado' and p_estado = 'entregado')) then
    raise exception 'Solo puedes marcar el pedido como pagado o entregado (ahora está %). Para otros cambios, pide ayuda a un super admin.', v.estado;
  end if;
  update public.pedidos set estado = p_estado where id = p_id;
  return jsonb_build_object('id', v.id, 'estado', p_estado);
end $$;

-- 12.4 Club: el vendedor carga consumos y valida vouchers (no anula, no ve reglas ni reportes)
create or replace function public.club_buscar_socios(p_texto text default null)
returns table (user_id uuid, numero text, dni text, nombre text, email text, saldo int, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_t text := trim(coalesce(p_texto, ''));
begin
  perform public.club_exigir_venta();
  return query
    select s.user_id, s.numero, s.dni, p.nombre,
           case when public.es_staff() then p.email end,     -- el vendedor no ve el correo
           public.club_saldo_de(s.user_id), s.created_at
    from public.club_socios s join public.profiles p on p.id = s.user_id
    where v_t = ''
       or upper(s.numero) = upper(v_t)
       or s.dni = regexp_replace(v_t, '\D', '', 'g')
       or p.nombre ilike '%' || v_t || '%'
       or p.email  ilike '%' || v_t || '%'
    order by s.created_at desc
    limit 50;
end $$;

create or replace function public.club_registrar_consumo(
  p_socio text, p_producto text, p_monto numeric, p_ticket text, p_fecha date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_s public.club_socios;
  v_ppm int;
  v_cfg public.club_config;
  v_fecha date := coalesce(p_fecha, public.hoy_ar());
  v_puntos int;
  v_id bigint;
begin
  perform public.club_exigir_venta();
  v_s := public.club_socio_por(p_socio);
  if v_s.user_id is null then raise exception 'No encontramos un socio con ese número o DNI.'; end if;
  if v_s.user_id = auth.uid() then raise exception 'No puedes cargar puntos a tu propia tarjeta: pide a un compañero que lo haga.'; end if;
  select * into v_cfg from public.club_config where id = 1;
  select puntos_por_mil into v_ppm from public.club_productos where codigo = p_producto and activo;
  if v_ppm is null then raise exception 'Elige un producto válido.'; end if;
  if p_monto is null or p_monto <= 0 or p_monto > 10000000 then raise exception 'Ingresa un monto válido.'; end if;
  if length(public.club_norm_ticket(p_ticket)) < 3 then raise exception 'Ingresa el número de ticket.'; end if;
  if v_fecha > public.hoy_ar() or v_fecha < public.hoy_ar() - v_cfg.dias_ticket then
    raise exception 'La fecha del ticket debe ser de los últimos % días.', v_cfg.dias_ticket;
  end if;

  v_puntos := floor(p_monto / 1000)::int * v_ppm;
  insert into public.club_consumos (user_id, producto, monto, ticket, fecha, puntos, estado, origen, cargado_por)
  values (v_s.user_id, p_producto, p_monto, trim(p_ticket), v_fecha, v_puntos, 'acreditado', 'personal', auth.uid())
  returning id into v_id;
  if v_puntos > 0 then
    insert into public.club_lotes (user_id, origen, consumo_id, puntos, restantes, vence_at)
    values (v_s.user_id, 'consumo', v_id, v_puntos, v_puntos, public.club_vence(v_fecha));
  end if;
  return jsonb_build_object('id', v_id, 'puntos', v_puntos, 'numero', v_s.numero,
    'nombre', (select nombre from public.profiles where id = v_s.user_id),
    'saldo', public.club_saldo_de(v_s.user_id));
exception when unique_violation then
  raise exception 'Ese ticket ya fue cargado para ese producto.';
end $$;

create or replace function public.club_ver_voucher(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.club_vouchers; v_estado text;
begin
  perform public.club_exigir_venta();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, '')));
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  v_estado := case when v.estado = 'vigente' and v.vence_at <= now() then 'vencido' else v.estado end;
  return to_jsonb(v) || jsonb_build_object(
    'estado_actual', v_estado,
    'socio', (select jsonb_build_object('numero', s.numero, 'dni', s.dni, 'nombre', p.nombre)
              from public.club_socios s join public.profiles p on p.id = s.user_id where s.user_id = v.user_id));
end $$;

create or replace function public.club_usar_voucher(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.club_vouchers;
begin
  perform public.club_exigir_venta();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  if v.user_id = auth.uid() then raise exception 'No puedes aplicar tu propio voucher: pide a un compañero que lo haga.'; end if;
  if v.estado = 'usado' then raise exception 'Este voucher ya fue usado el %.', to_char(v.usado_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY HH24:MI'); end if;
  if v.estado = 'anulado' then raise exception 'Este voucher fue anulado.'; end if;
  if v.vence_at <= now() then raise exception 'Este voucher está vencido.'; end if;
  update public.club_vouchers set estado = 'usado', usado_at = now(), usado_por = auth.uid() where id = v.id;
  return jsonb_build_object('codigo', v.codigo, 'estado', 'usado', 'porcentaje', v.porcentaje);
end $$;

-- 12.5 Solicitudes de cambio de precio
create table if not exists public.precio_solicitudes (
  id             bigint generated always as identity primary key,
  producto_id    bigint not null references public.productos(id) on delete cascade,
  precio_actual  numeric(12,2) not null,
  precio_nuevo   numeric(12,2) not null check (precio_nuevo > 0 and precio_nuevo <= 100000000),
  motivo         text not null check (motivo in ('desactualizado','error','sin_precio','otro')),
  detalle        text check (length(detalle) <= 300),
  estado         text not null default 'pendiente' check (estado in ('pendiente','aprobada','rechazada','cancelada')),
  solicitado_por uuid default auth.uid() references public.profiles(id) on delete set null,
  resuelto_por   uuid references public.profiles(id) on delete set null,
  resuelto_at    timestamptz,
  nota           text check (length(nota) <= 300),
  created_at     timestamptz not null default now()
);
-- Una sola solicitud pendiente por producto
create unique index if not exists precio_solicitudes_pend_uq on public.precio_solicitudes (producto_id) where estado = 'pendiente';
create index if not exists precio_solicitudes_creado_idx on public.precio_solicitudes (created_at desc);

-- Historial de TODOS los cambios de precio (también los que hace el super admin desde Productos)
create table if not exists public.precio_historial (
  id           bigint generated always as identity primary key,
  producto_id  bigint not null references public.productos(id) on delete cascade,
  anterior     numeric(12,2),
  nuevo        numeric(12,2) not null,
  cambiado_por uuid references public.profiles(id) on delete set null,
  solicitud_id bigint references public.precio_solicitudes(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists precio_historial_creado_idx on public.precio_historial (created_at desc);

alter table public.precio_solicitudes enable row level security;
alter table public.precio_historial   enable row level security;
revoke all on public.precio_solicitudes from anon;
revoke all on public.precio_historial   from anon;
drop policy if exists precio_solicitudes_leer on public.precio_solicitudes;
drop policy if exists precio_historial_leer   on public.precio_historial;
-- Solo lectura para el personal; se escriben únicamente con las funciones de abajo.
create policy precio_solicitudes_leer on public.precio_solicitudes for select to authenticated using (public.es_personal());
create policy precio_historial_leer   on public.precio_historial   for select to authenticated using (public.es_personal());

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
drop trigger if exists productos_precio_historial on public.productos;
create trigger productos_precio_historial after update of precio on public.productos
  for each row execute function public.precio_registrar_cambio();
revoke all on function public.precio_registrar_cambio() from public, anon, authenticated;

create or replace function public.precio_solicitar(p_producto bigint, p_precio numeric, p_motivo text, p_detalle text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_p public.productos; v public.precio_solicitudes; v_det text := nullif(trim(coalesce(p_detalle, '')), '');
begin
  perform public.club_exigir_venta();
  select * into v_p from public.productos where id = p_producto;
  if v_p.id is null then raise exception 'No existe ese producto.'; end if;
  if p_precio is null or p_precio <= 0 or p_precio > 100000000 then raise exception 'Ingresa un precio nuevo válido.'; end if;
  if round(p_precio, 2) = v_p.precio then raise exception 'El precio nuevo es igual al actual.'; end if;
  if p_motivo not in ('desactualizado','error','sin_precio','otro') then raise exception 'Elige el motivo.'; end if;
  if p_motivo = 'otro' and length(coalesce(v_det, '')) < 5 then raise exception 'Explica el motivo (mínimo 5 caracteres).'; end if;
  insert into public.precio_solicitudes (producto_id, precio_actual, precio_nuevo, motivo, detalle)
  values (v_p.id, v_p.precio, round(p_precio, 2), p_motivo, left(v_det, 300))
  returning * into v;
  return to_jsonb(v);
exception when unique_violation then
  raise exception 'Ya hay una solicitud pendiente para este producto. Espera a que la revisen.';
end $$;

-- Aprobar o rechazar: encargado o super admin, nunca la propia.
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

-- Quien pidió el cambio puede cancelarlo mientras esté pendiente.
create or replace function public.precio_cancelar(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.club_exigir_venta();
  update public.precio_solicitudes set estado = 'cancelada', resuelto_por = auth.uid(), resuelto_at = now()
   where id = p_id and estado = 'pendiente' and solicitado_por = auth.uid();
  if not found then raise exception 'Solo puedes cancelar tus propias solicitudes pendientes.'; end if;
end $$;

-- Motivo de cada cambio de precio (para los cambios directos del super admin)
alter table public.precio_historial add column if not exists nota text;
alter table public.precio_historial drop constraint if exists precio_historial_nota_check;
alter table public.precio_historial add constraint precio_historial_nota_check check (nota is null or length(nota) <= 300);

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

-- 12.6 Control por persona (solo encargado y super admin)
-- Resumen de lo que hizo cada integrante del personal en un período.
create or replace function public.control_personal(p_desde date, p_hasta date)
returns table (user_id uuid, nombre text, rol text, consumos int, monto numeric, puntos int, socios int,
               anulados int, vouchers int, descuento_total int, pedidos int, precios_pedidos int)
language plpgsql stable security definer set search_path = public as $$
declare v_ini timestamptz := (p_desde::timestamp at time zone 'America/Argentina/Buenos_Aires');
        v_fin timestamptz := ((p_hasta + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires');
begin
  perform public.club_exigir_staff();
  if p_desde is null or p_hasta is null or p_desde > p_hasta then raise exception 'Revisa las fechas.'; end if;
  return query
    with c as (
      select cc.cargado_por u, count(*) filter (where cc.estado = 'acreditado')::int n,
             coalesce(sum(cc.monto) filter (where cc.estado = 'acreditado'), 0) m,
             coalesce(sum(cc.puntos) filter (where cc.estado = 'acreditado'), 0)::int pts,
             count(distinct cc.user_id) filter (where cc.estado = 'acreditado')::int soc,
             count(*) filter (where cc.estado = 'anulado')::int an
      from public.club_consumos cc
      where cc.origen = 'personal' and cc.created_at >= v_ini and cc.created_at < v_fin group by cc.cargado_por),
    v as (select vv.usado_por u, count(*)::int n, coalesce(sum(vv.porcentaje), 0)::int pct
          from public.club_vouchers vv where vv.usado_at >= v_ini and vv.usado_at < v_fin group by vv.usado_por),
    pe as (select pp.estado_por u, count(*)::int n from public.pedidos pp
           where pp.estado_at >= v_ini and pp.estado_at < v_fin group by pp.estado_por),
    ps as (select sp.solicitado_por u, count(*)::int n from public.precio_solicitudes sp
           where sp.created_at >= v_ini and sp.created_at < v_fin group by sp.solicitado_por)
    select pr.id, pr.nombre, pr.rol, coalesce(c.n, 0), coalesce(c.m, 0), coalesce(c.pts, 0), coalesce(c.soc, 0),
           coalesce(c.an, 0), coalesce(v.n, 0), coalesce(v.pct, 0), coalesce(pe.n, 0), coalesce(ps.n, 0)
    from public.profiles pr
    left join c on c.u = pr.id left join v on v.u = pr.id left join pe on pe.u = pr.id left join ps on ps.u = pr.id
    where pr.rol in ('vendedor','encargado','superadmin') or c.u is not null or v.u is not null
    order by coalesce(c.pts, 0) desc, pr.nombre;
end $$;

-- Señales para revisar: 3 o más cargas el mismo día al mismo socio por la misma persona,
-- o cargas a socios que también son personal de la estación.
create or replace function public.control_alertas(p_desde date, p_hasta date)
returns table (tipo text, fecha date, persona text, socio text, socio_nombre text, cargas int, monto numeric, puntos int)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.club_exigir_staff();
  return query
    select 'Cargas repetidas al mismo socio'::text, c.fecha, pc.nombre, s.numero, ps.nombre,
           count(*)::int, sum(c.monto), sum(c.puntos)::int
    from public.club_consumos c
    join public.profiles pc on pc.id = c.cargado_por
    join public.profiles ps on ps.id = c.user_id
    left join public.club_socios s on s.user_id = c.user_id
    where c.origen = 'personal' and c.estado = 'acreditado' and c.fecha between p_desde and p_hasta
    group by c.fecha, c.cargado_por, pc.nombre, c.user_id, s.numero, ps.nombre
    having count(*) >= 3
    union all
    select 'Carga a un socio que es personal'::text, c.fecha, pc.nombre, s.numero, ps.nombre,
           count(*)::int, sum(c.monto), sum(c.puntos)::int
    from public.club_consumos c
    join public.profiles pc on pc.id = c.cargado_por
    join public.profiles ps on ps.id = c.user_id and ps.rol in ('vendedor','encargado','superadmin')
    left join public.club_socios s on s.user_id = c.user_id
    where c.origen = 'personal' and c.estado = 'acreditado' and c.fecha between p_desde and p_hasta
    group by c.fecha, c.cargado_por, pc.nombre, c.user_id, s.numero, ps.nombre
    order by 2 desc, 1;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'es_vendedor()', 'es_personal()', 'club_exigir_venta()', 'pedido_cambiar_estado(bigint,text)',
    'precio_solicitar(bigint,numeric,text,text)', 'precio_resolver(bigint,boolean,text)', 'precio_cancelar(bigint)', 'precio_cambiar(bigint,numeric,text)',
    'control_personal(date,date)', 'control_alertas(date,date)',
    'club_buscar_socios(text)', 'club_registrar_consumo(text,text,numeric,text,date)',
    'club_ver_voucher(text)', 'club_usar_voucher(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- 13. Ficha completa de clientes (apellido, Panel → Clientes, suscriptores)
-- =====================================================================
-- 13.1 Apellido por separado (antes se guardaba todo en "nombre")
alter table public.profiles add column if not exists apellido text not null default '';
alter table public.profiles drop constraint if exists profiles_apellido_check;
alter table public.profiles add constraint profiles_apellido_check check (length(apellido) <= 80);

-- Al registrarse se guardan nombre y apellido por separado.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nombre, apellido, email)
  values (new.id, coalesce(left(trim(new.raw_user_meta_data->>'nombre'), 80), ''),
          coalesce(left(trim(new.raw_user_meta_data->>'apellido'), 80), ''), new.email)
  on conflict (id) do nothing;
  return new;
end $$;

-- 13.2 "Mis datos": el cliente también puede corregir su nombre y apellido.
drop function if exists public.perfil_guardar(text,date,boolean,boolean);
create or replace function public.perfil_guardar(p_telefono text, p_nacimiento date,
                                                 p_whatsapp boolean, p_email boolean,
                                                 p_nombre text default null, p_apellido text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tel text := nullif(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), '');
  v_ant public.clientes_perfil;
  v_hoy date := public.hoy_ar();
  v_nom text := nullif(regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g'), '');
  v_ape text := nullif(regexp_replace(trim(coalesce(p_apellido, '')), '\s+', ' ', 'g'), '');
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  -- Nombre y apellido (opcionales en la llamada: si no vienen, no se cambian)
  if p_nombre is not null and (v_nom is null or length(v_nom) < 2 or length(v_nom) > 80) then
    raise exception 'Ingresa tu nombre (entre 2 y 80 letras).';
  end if;
  if p_apellido is not null and (v_ape is null or length(v_ape) < 2 or length(v_ape) > 80) then
    raise exception 'Ingresa tu apellido (entre 2 y 80 letras).';
  end if;
  if v_nom is not null or v_ape is not null then
    update public.profiles set nombre = coalesce(v_nom, nombre), apellido = coalesce(v_ape, apellido) where id = v_uid;
  end if;
  if v_tel is not null and v_tel !~ '^[0-9]{10}$' then
    raise exception 'Revisa tu celular: código de área y número suman 10 dígitos (sin 0 ni 15).';
  end if;
  if p_nacimiento is not null and (p_nacimiento > v_hoy - interval '16 years' or p_nacimiento < date '1920-01-01') then
    raise exception 'Revisa tu fecha de nacimiento (debes tener 16 años o más).';
  end if;
  if coalesce(p_whatsapp, false) and v_tel is null then
    raise exception 'Para recibir beneficios por WhatsApp, ingresa tu celular.';
  end if;
  select * into v_ant from public.clientes_perfil where user_id = v_uid for update;
  if v_ant.fecha_nacimiento is not null and p_nacimiento is distinct from v_ant.fecha_nacimiento then
    raise exception 'Tu fecha de nacimiento ya está registrada. Si hay un error, pide que la corrijan en la estación.';
  end if;

  insert into public.clientes_perfil as p (user_id, telefono, fecha_nacimiento, nacimiento_cargado_at,
                                           acepta_whatsapp, acepta_email, consentimiento_at, updated_at)
  values (v_uid, v_tel, p_nacimiento, case when p_nacimiento is not null then now() end,
          coalesce(p_whatsapp, false), coalesce(p_email, false), now(), now())
  on conflict (user_id) do update set
    telefono = excluded.telefono,
    fecha_nacimiento = coalesce(p.fecha_nacimiento, excluded.fecha_nacimiento),
    nacimiento_cargado_at = coalesce(p.nacimiento_cargado_at, excluded.nacimiento_cargado_at),
    acepta_whatsapp = excluded.acepta_whatsapp,
    acepta_email = excluded.acepta_email,
    consentimiento_at = case when p.acepta_whatsapp is distinct from excluded.acepta_whatsapp
                               or p.acepta_email is distinct from excluded.acepta_email
                             then now() else p.consentimiento_at end,
    updated_at = now();
  return public.perfil_resumen();
end $$;
revoke all on function public.perfil_guardar(text,date,boolean,boolean,text,text) from public, anon;
grant execute on function public.perfil_guardar(text,date,boolean,boolean,text,text) to authenticated;

-- 13.3 Ficha completa de clientes (solo encargado y super admin)
create or replace function public.clientes_listado(p_texto text default null)
returns table (user_id uuid, nombre text, apellido text, email text, rol text, alta timestamptz,
               dni text, numero text, saldo int, telefono text, fecha_nacimiento date,
               acepta_whatsapp boolean, acepta_email boolean, vehiculos jsonb, pedidos int)
language plpgsql stable security definer set search_path = public as $$
declare v_t text := trim(coalesce(p_texto, '')); v_dig text := regexp_replace(coalesce(p_texto, ''), '\D', '', 'g');
begin
  perform public.club_exigir_staff();
  return query
    select pr.id, pr.nombre, pr.apellido, pr.email, pr.rol, pr.created_at,
           s.dni, s.numero, case when s.user_id is null then null else public.club_saldo_de(pr.id) end,
           cp.telefono, cp.fecha_nacimiento, coalesce(cp.acepta_whatsapp, false), coalesce(cp.acepta_email, false),
           coalesce((select jsonb_agg(jsonb_build_object('tipo', v.tipo, 'marca', v.marca, 'modelo', v.modelo, 'anio', v.anio,
                                                         'combustible', v.combustible, 'km', v.km, 'ultimo_aceite', v.ultimo_aceite)
                                      order by v.created_at)
                     from public.clientes_vehiculos v where v.user_id = pr.id), '[]'::jsonb),
           (select count(*)::int from public.pedidos pe where pe.user_id = pr.id)
    from public.profiles pr
    left join public.club_socios s on s.user_id = pr.id
    left join public.clientes_perfil cp on cp.user_id = pr.id
    where v_t = ''
       or (pr.nombre || ' ' || pr.apellido) ilike '%' || v_t || '%'
       or pr.email ilike '%' || v_t || '%'
       or upper(s.numero) = upper(v_t)
       or (length(v_dig) >= 6 and (s.dni = v_dig or cp.telefono like '%' || v_dig || '%'))
       or exists (select 1 from public.clientes_vehiculos v where v.user_id = pr.id
                  and (v.marca || ' ' || coalesce(v.modelo, '')) ilike '%' || v_t || '%')
    order by pr.created_at desc
    limit 500;
end $$;

-- 13.4 Suscriptores con los datos de su cuenta (si se registraron con el mismo correo)
create or replace function public.suscriptores_listado()
returns table (id bigint, email text, created_at timestamptz, tiene_cuenta boolean, nombre text, apellido text,
               telefono text, dni text, numero text, acepta_email boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.club_exigir_staff();
  return query
    select su.id, su.email, su.created_at, pr.id is not null, pr.nombre, pr.apellido, cp.telefono, s.dni, s.numero,
           coalesce(cp.acepta_email, false)
    from public.suscriptores su
    left join public.profiles pr on lower(pr.email) = lower(su.email)
    left join public.clientes_perfil cp on cp.user_id = pr.id
    left join public.club_socios s on s.user_id = pr.id
    order by su.created_at desc;
end $$;

do $$
declare f text;
begin
  foreach f in array array['clientes_listado(text)', 'suscriptores_listado()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- 14. "Mi familia": cumpleaños del grupo familiar (campañas)
-- =====================================================================
-- 14.1 Familiares del cliente
create table if not exists public.clientes_familia (
  id                bigint generated always as identity primary key,
  user_id           uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  nombre            text not null check (length(trim(nombre)) between 2 and 40),
  parentesco        text not null check (parentesco in ('hijo','pareja','padre','hermano','nieto','otro')),
  dia               int  not null check (dia between 1 and 31),
  mes               int  not null check (mes between 1 and 12),
  anio              int  check (anio is null or anio between 1900 and 2100),   -- opcional: para saber la edad
  consentimiento_at timestamptz not null default now(),   -- el titular declaró que puede compartir estos datos
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists clientes_familia_user_idx on public.clientes_familia (user_id);
create index if not exists clientes_familia_cumple_idx on public.clientes_familia (mes, dia);

alter table public.clientes_familia enable row level security;
revoke all on public.clientes_familia from anon;

-- El cliente ve y borra los suyos; el encargado y el super admin los ven (campañas).
-- Altas y cambios solo con familia_guardar (pide la autorización del titular).
drop policy if exists clientes_familia_leer   on public.clientes_familia;
drop policy if exists clientes_familia_borrar on public.clientes_familia;
create policy clientes_familia_leer   on public.clientes_familia for select to authenticated
  using (user_id = auth.uid() or public.es_staff());
create policy clientes_familia_borrar on public.clientes_familia for delete to authenticated
  using (user_id = auth.uid());
revoke insert, update on public.clientes_familia from authenticated;

-- Validaciones: fecha que exista, no futura, textos limpios y hasta 10 familiares.
create or replace function public.familia_validar()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_hoy date := public.hoy_ar();
begin
  new.nombre := regexp_replace(trim(new.nombre), '\s+', ' ', 'g');
  -- 29 de febrero es válido (se prueba con un año bisiesto)
  begin
    perform make_date(coalesce(new.anio, 2000), new.mes, new.dia);
  exception when others then
    raise exception 'Esa fecha no existe. Revisa el día y el mes.';
  end;
  if new.anio is not null and (make_date(new.anio, new.mes, new.dia) > v_hoy or new.anio < extract(year from v_hoy)::int - 110) then
    raise exception 'Revisa el año de nacimiento.';
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from public.clientes_familia where user_id = new.user_id) >= 10 then
      raise exception 'Puedes cargar hasta 10 familiares.';
    end if;
  else
    new.user_id := old.user_id;            -- un familiar no cambia de titular
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists clientes_familia_validar on public.clientes_familia;
create trigger clientes_familia_validar before insert or update on public.clientes_familia
  for each row execute function public.familia_validar();

-- Próximo cumpleaños a partir de una fecha (el 29/2 se festeja el 28/2 en años no bisiestos).
create or replace function public.familia_proximo(p_dia int, p_mes int, p_desde date)
returns date language plpgsql immutable as $$
declare a int := extract(year from p_desde)::int; f date;
begin
  for i in 0..1 loop
    begin f := make_date(a + i, p_mes, p_dia);
    exception when others then f := make_date(a + i, p_mes, 28);
    end;
    if f >= p_desde then return f; end if;
  end loop;
  return f;
end $$;

-- 14.2 Funciones para el cliente
-- Alta (p_id null) o cambio de un familiar. p_acepto: el titular autoriza el uso de estos datos.
create or replace function public.familia_guardar(p_id bigint, p_nombre text, p_parentesco text,
                                                  p_dia int, p_mes int, p_anio int, p_acepto boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); f public.clientes_familia;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if not coalesce(p_acepto, false) then
    raise exception 'Para guardar a tu familiar, confirma que autorizas el uso de sus datos.';
  end if;
  if length(trim(coalesce(p_nombre, ''))) not between 2 and 40 then
    raise exception 'Ingresa el nombre o apodo (entre 2 y 40 letras).';
  end if;
  if p_dia is null or p_mes is null then raise exception 'Elige el día y el mes del cumpleaños.'; end if;
  if p_id is null then
    insert into public.clientes_familia (user_id, nombre, parentesco, dia, mes, anio)
    values (v_uid, p_nombre, p_parentesco, p_dia, p_mes, p_anio)
    returning * into f;
  else
    update public.clientes_familia
       set nombre = p_nombre, parentesco = p_parentesco, dia = p_dia, mes = p_mes, anio = p_anio, consentimiento_at = now()
     where id = p_id and user_id = v_uid
    returning * into f;
    if f.id is null then raise exception 'No encontramos ese familiar.'; end if;
  end if;
  return to_jsonb(f);
end $$;

-- "Mis datos" ahora también devuelve la familia.
create or replace function public.perfil_resumen()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_premio int; v_cumple public.club_vouchers; v_p public.clientes_perfil;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  v_premio := public.perfil_dar_premio(v_uid);
  v_cumple := public.club_dar_voucher_cumple(v_uid);
  select * into v_p from public.clientes_perfil where user_id = v_uid;
  return jsonb_build_object(
    'perfil', case when v_p.user_id is null then null else to_jsonb(v_p) end,
    'vehiculos', coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at) from public.clientes_vehiculos v where v.user_id = v_uid), '[]'::jsonb),
    'familia', coalesce((select jsonb_agg(to_jsonb(f) order by f.mes, f.dia, f.id) from public.clientes_familia f where f.user_id = v_uid), '[]'::jsonb),
    'premio_nuevo', v_premio,
    'voucher_cumple', case when v_cumple.id is null then null else to_jsonb(v_cumple) end);
end $$;

-- 14.3 Para el personal: cumpleaños de familiares en los próximos días (1 a 90).
create or replace function public.campana_cumple_familia(p_dias int default 30)
returns table (familiar_id bigint, user_id uuid, nombre text, apellido text, email text, telefono text, numero text,
               acepta_whatsapp boolean, acepta_email boolean, familiar text, parentesco text,
               dia int, mes int, anio int, proximo date, faltan int, cumple int)
language plpgsql stable security definer set search_path = public as $$
declare v_hoy date := public.hoy_ar();
begin
  perform public.club_exigir_staff();
  if p_dias not between 1 and 90 then raise exception 'Elige entre 1 y 90 días.'; end if;
  return query
    select x.* from (
      select f.id as c1, f.user_id as c2, pr.nombre as c3, pr.apellido as c4, pr.email as c5, p.telefono as c6, s.numero as c7,
             coalesce(p.acepta_whatsapp, false) as c8, coalesce(p.acepta_email, false) as c9,
             f.nombre as c10, f.parentesco as c11, f.dia as c12, f.mes as c13, f.anio as c14,
             public.familia_proximo(f.dia, f.mes, v_hoy) as c15,
             (public.familia_proximo(f.dia, f.mes, v_hoy) - v_hoy)::int as c16,
             case when f.anio is null then null
                  else extract(year from public.familia_proximo(f.dia, f.mes, v_hoy))::int - f.anio end as c17
      from public.clientes_familia f
      join public.profiles pr on pr.id = f.user_id
      left join public.clientes_perfil p on p.user_id = f.user_id
      left join public.club_socios s on s.user_id = f.user_id
    ) x
    where x.c16 <= p_dias
    order by x.c16, x.c3;
end $$;

-- Números para planificar campañas (se suman los familiares).
create or replace function public.campana_resumen()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.club_exigir_staff();
  return jsonb_build_object(
    'clientes',     (select count(*) from public.profiles where rol = 'cliente'),
    'con_perfil',   (select count(*) from public.clientes_perfil),
    'con_telefono', (select count(*) from public.clientes_perfil where telefono is not null),
    'con_cumple',   (select count(*) from public.clientes_perfil where fecha_nacimiento is not null),
    'whatsapp',     (select count(*) from public.clientes_perfil where acepta_whatsapp),
    'email',        (select count(*) from public.clientes_perfil where acepta_email),
    'vehiculos',    (select count(*) from public.clientes_vehiculos),
    'cumple_mes',   (select count(*) from public.clientes_perfil where extract(month from fecha_nacimiento) = extract(month from public.hoy_ar())),
    'familiares',   (select count(*) from public.clientes_familia),
    'familia_30',   (select count(*) from public.clientes_familia
                      where public.familia_proximo(dia, mes, public.hoy_ar()) <= public.hoy_ar() + 30),
    'por_tipo',     coalesce((select jsonb_object_agg(tipo, n) from (select tipo, count(*) n from public.clientes_vehiculos group by tipo) t), '{}'::jsonb),
    'por_combustible', coalesce((select jsonb_object_agg(combustible, n) from (select combustible, count(*) n from public.clientes_vehiculos group by combustible) t), '{}'::jsonb));
end $$;

do $$
declare f text;
begin
  foreach f in array array['familia_guardar(bigint,text,text,int,int,int,boolean)', 'perfil_resumen()',
                           'campana_cumple_familia(int)', 'campana_resumen()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.familia_validar() from public, anon, authenticated;

-- =====================================================================
-- 15. Imágenes en las promociones del carrusel (bucket público "promos")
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

-- =====================================================================
-- 16. Fotos de los productos (bucket público "productos")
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

-- =====================================================================
-- 17. Celular obligatorio y opción "No tengo familiares"
-- =====================================================================
-- 17.1 "No tengo familiares para cargar"
alter table public.clientes_perfil add column if not exists sin_familia boolean not null default false;

-- 17.2 Al registrarse: nombre, apellido y celular (el celular va a "Mis datos")
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_tel text := regexp_replace(coalesce(new.raw_user_meta_data->>'telefono', ''), '\D', '', 'g');
begin
  insert into public.profiles (id, nombre, apellido, email)
  values (new.id, coalesce(left(trim(new.raw_user_meta_data->>'nombre'), 80), ''),
          coalesce(left(trim(new.raw_user_meta_data->>'apellido'), 80), ''), new.email)
  on conflict (id) do nothing;
  if v_tel ~ '^[0-9]{10}$' then
    insert into public.clientes_perfil (user_id, telefono) values (new.id, v_tel)
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;

-- Quienes se registraron con celular antes de ejecutar esta migración: se copia a "Mis datos".
insert into public.clientes_perfil as p (user_id, telefono)
select u.id, regexp_replace(u.raw_user_meta_data->>'telefono', '\D', '', 'g')
from auth.users u join public.profiles pr on pr.id = u.id
where regexp_replace(coalesce(u.raw_user_meta_data->>'telefono', ''), '\D', '', 'g') ~ '^[0-9]{10}$'
on conflict (user_id) do update set telefono = coalesce(p.telefono, excluded.telefono);

-- 17.3 Guardar solo el celular (aviso al ingresar para cuentas que no lo tienen)
create or replace function public.perfil_guardar_celular(p_telefono text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_tel text := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if v_tel !~ '^[0-9]{10}$' then
    raise exception 'Revisa tu celular: código de área y número suman 10 dígitos (sin 0 ni 15).';
  end if;
  insert into public.clientes_perfil as p (user_id, telefono, updated_at) values (v_uid, v_tel, now())
  on conflict (user_id) do update set telefono = excluded.telefono, updated_at = now();
  return public.perfil_resumen();
end $$;

-- 17.4 Marcar o desmarcar "No tengo familiares para cargar"
create or replace function public.perfil_sin_familia(p_sin boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if coalesce(p_sin, false) and exists (select 1 from public.clientes_familia where user_id = v_uid) then
    raise exception 'Ya tienes familiares cargados. Para marcar esta opción, primero quítalos.';
  end if;
  insert into public.clientes_perfil as p (user_id, sin_familia, updated_at) values (v_uid, coalesce(p_sin, false), now())
  on conflict (user_id) do update set sin_familia = excluded.sin_familia, updated_at = now();
  return public.perfil_resumen();
end $$;

-- Al cargar un familiar, la opción "No tengo familiares" se desmarca sola.
create or replace function public.familia_tras_alta()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.clientes_perfil set sin_familia = false where user_id = new.user_id and sin_familia;
  return null;
end $$;
drop trigger if exists clientes_familia_alta on public.clientes_familia;
create trigger clientes_familia_alta after insert on public.clientes_familia
  for each row execute function public.familia_tras_alta();
revoke all on function public.familia_tras_alta() from public, anon, authenticated;

-- 17.5 "Mis datos" no se guarda sin celular
create or replace function public.perfil_guardar(p_telefono text, p_nacimiento date,
                                                 p_whatsapp boolean, p_email boolean,
                                                 p_nombre text default null, p_apellido text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tel text := nullif(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), '');
  v_ant public.clientes_perfil;
  v_hoy date := public.hoy_ar();
  v_nom text := nullif(regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g'), '');
  v_ape text := nullif(regexp_replace(trim(coalesce(p_apellido, '')), '\s+', ' ', 'g'), '');
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_nombre is not null and (v_nom is null or length(v_nom) < 2 or length(v_nom) > 80) then
    raise exception 'Ingresa tu nombre (entre 2 y 80 letras).';
  end if;
  if p_apellido is not null and (v_ape is null or length(v_ape) < 2 or length(v_ape) > 80) then
    raise exception 'Ingresa tu apellido (entre 2 y 80 letras).';
  end if;
  if v_tel is null then raise exception 'Ingresa tu celular: es obligatorio.'; end if;
  if v_tel !~ '^[0-9]{10}$' then
    raise exception 'Revisa tu celular: código de área y número suman 10 dígitos (sin 0 ni 15).';
  end if;
  if p_nacimiento is not null and (p_nacimiento > v_hoy - interval '16 years' or p_nacimiento < date '1920-01-01') then
    raise exception 'Revisa tu fecha de nacimiento (debes tener 16 años o más).';
  end if;
  select * into v_ant from public.clientes_perfil where user_id = v_uid for update;
  if v_ant.fecha_nacimiento is not null and p_nacimiento is distinct from v_ant.fecha_nacimiento then
    raise exception 'Tu fecha de nacimiento ya está registrada. Si hay un error, pide que la corrijan en la estación.';
  end if;
  if v_nom is not null or v_ape is not null then
    update public.profiles set nombre = coalesce(v_nom, nombre), apellido = coalesce(v_ape, apellido) where id = v_uid;
  end if;

  insert into public.clientes_perfil as p (user_id, telefono, fecha_nacimiento, nacimiento_cargado_at,
                                           acepta_whatsapp, acepta_email, consentimiento_at, updated_at)
  values (v_uid, v_tel, p_nacimiento, case when p_nacimiento is not null then now() end,
          coalesce(p_whatsapp, false), coalesce(p_email, false), now(), now())
  on conflict (user_id) do update set
    telefono = excluded.telefono,
    fecha_nacimiento = coalesce(p.fecha_nacimiento, excluded.fecha_nacimiento),
    nacimiento_cargado_at = coalesce(p.nacimiento_cargado_at, excluded.nacimiento_cargado_at),
    acepta_whatsapp = excluded.acepta_whatsapp,
    acepta_email = excluded.acepta_email,
    consentimiento_at = case when p.acepta_whatsapp is distinct from excluded.acepta_whatsapp
                               or p.acepta_email is distinct from excluded.acepta_email
                             then now() else p.consentimiento_at end,
    updated_at = now();
  return public.perfil_resumen();
end $$;

-- 17.6 "Mis datos" devuelve también si marcó "No tengo familiares"
create or replace function public.perfil_resumen()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_premio int; v_cumple public.club_vouchers; v_p public.clientes_perfil;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  v_premio := public.perfil_dar_premio(v_uid);
  v_cumple := public.club_dar_voucher_cumple(v_uid);
  select * into v_p from public.clientes_perfil where user_id = v_uid;
  return jsonb_build_object(
    'perfil', case when v_p.user_id is null then null else to_jsonb(v_p) end,
    'vehiculos', coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at) from public.clientes_vehiculos v where v.user_id = v_uid), '[]'::jsonb),
    'familia', coalesce((select jsonb_agg(to_jsonb(f) order by f.mes, f.dia, f.id) from public.clientes_familia f where f.user_id = v_uid), '[]'::jsonb),
    'sin_familia', coalesce(v_p.sin_familia, false),
    'premio_nuevo', v_premio,
    'voucher_cumple', case when v_cumple.id is null then null else to_jsonb(v_cumple) end);
end $$;

do $$
declare f text;
begin
  foreach f in array array['perfil_guardar_celular(text)', 'perfil_sin_familia(boolean)', 'perfil_resumen()',
                           'perfil_guardar(text,date,boolean,boolean,text,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- =====================================================================
-- 18. "Más información" de los productos (ficha del producto)
-- =====================================================================
-- 18.1 Texto ampliado opcional: características, modo de uso, compatibilidad, etc.
--      La "descripción" sigue siendo la línea corta de la tarjeta; "detalle" se ve al abrir la ficha.
alter table public.productos add column if not exists detalle text not null default '';
alter table public.productos drop constraint if exists productos_detalle_check;
alter table public.productos add constraint productos_detalle_check check (length(detalle) <= 1500);

-- ---------------------------------------------------------------------
-- 20. Endurecimiento de seguridad (migración 15)
-- ---------------------------------------------------------------------
-- 1) Suscriptores: largo máximo del correo (no se rechazan filas viejas: NOT VALID las deja pasar)
alter table public.suscriptores drop constraint if exists suscriptores_email_largo;
alter table public.suscriptores add constraint suscriptores_email_largo check (length(email) <= 254) not valid;

create index if not exists suscriptores_created_idx on public.suscriptores (created_at);
create index if not exists reclamos_created_idx     on public.reclamos (created_at);

-- 2) Suscriptores: tope global de altas (anti-inundación). Ajusta los números si algún día hace falta.
create or replace function public.suscriptores_tope()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.suscriptores where created_at > now() - interval '1 hour') >= 60
  or (select count(*) from public.suscriptores where created_at > now() - interval '1 day')  >= 300 then
    raise exception 'Hay muchas suscripciones en este momento. Intenta de nuevo más tarde.' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists suscriptores_tope on public.suscriptores;
create trigger suscriptores_tope before insert on public.suscriptores
  for each row execute function public.suscriptores_tope();

-- 3) Libro de quejas: mismo cuerpo que antes + tope global (30 por hora, 150 por día)
create or replace function public.crear_reclamo(
  p_nombre text, p_apellido text, p_telefono text, p_email text,
  p_tipo text, p_sector text, p_detalle text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_id   bigint;
  v_num  text;
  v_tel  text := nullif(regexp_replace(trim(coalesce(p_telefono, '')), '\s+', ' ', 'g'), '');
  v_mail text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_dig  text := right(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), 10);
begin
  if length(trim(coalesce(p_nombre, ''))) < 2 then
    raise exception 'Ingresa tu nombre.';
  end if;
  if length(trim(coalesce(p_apellido, ''))) < 2 then
    raise exception 'Ingresa tu apellido.';
  end if;
  if v_tel is null and v_mail is null then
    raise exception 'Ingresa un teléfono o un correo electrónico.';
  end if;

  -- Anti-spam por persona: máximo 3 mensajes por hora con el mismo teléfono o correo.
  if (select count(*) from public.reclamos r
       where r.created_at > now() - interval '1 hour'
         and ((v_mail is not null and r.email = v_mail)
           or (v_tel is not null and right(regexp_replace(coalesce(r.telefono, ''), '\D', '', 'g'), 10) = v_dig))) >= 3 then
    raise exception 'Ya recibimos varios mensajes con estos datos. Intenta de nuevo más tarde.';
  end if;

  -- Anti-inundación global: un bot que cambie de teléfono/correo en cada envío no pasa de aquí.
  if (select count(*) from public.reclamos where created_at > now() - interval '1 hour') >= 30
  or (select count(*) from public.reclamos where created_at > now() - interval '1 day')  >= 150 then
    raise exception 'Estamos recibiendo muchos mensajes en este momento. Intenta de nuevo en un rato o escríbenos por WhatsApp.';
  end if;

  insert into public.reclamos (nombre, apellido, telefono, email, tipo, sector, detalle)
  values (trim(p_nombre), trim(p_apellido), v_tel, v_mail, p_tipo, p_sector, trim(p_detalle))
  returning id into v_id;
  v_num := 'LC-' || extract(year from now())::int || '-' || lpad(v_id::text, 6, '0');
  update public.reclamos set numero = v_num where id = v_id;
  return v_num;
end $$;

grant execute on function public.crear_reclamo(text,text,text,text,text,text,text) to anon, authenticated;

-- 4) Las funciones de disparador no se llaman desde la API: se les quita el permiso de ejecución.
do $$
declare f text;
begin
  foreach f in array array['handle_new_user()','proteger_rol()','marcar_revision()','pedido_marcar_estado()',
                           'tocar_updated_at()','suscriptores_tope()'] loop
    begin
      execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    exception when undefined_function then null;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- 9. Crear el primer super admin
--    1) Regístrate en el sitio con tu correo.
--    2) Ejecuta esta línea cambiando el correo:
-- update public.profiles set rol = 'superadmin' where email = 'tu@correo.com';
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 21. Filtros del catálogo: marca y presentación (migración 16)
-- ---------------------------------------------------------------------
alter table public.productos add column if not exists marca text not null default '';
alter table public.productos drop constraint if exists productos_marca_check;
alter table public.productos add constraint productos_marca_check check (length(marca) <= 40);
alter table public.productos add column if not exists presentacion text not null default '';
alter table public.productos drop constraint if exists productos_presentacion_check;
alter table public.productos add constraint productos_presentacion_check check (length(presentacion) <= 20);

-- =====================================================================
-- 22. Marcas con logo (migración 17): círculos de marca del catálogo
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

-- =====================================================================
-- 23. Foto de perfil de los clientes (migración 18): bucket PRIVADO "avatares"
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

notify pgrst, 'reload schema';

-- =====================================================================
-- 24. Foto de fondo de las secciones (migración 19): Mini-Mercado y Playa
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

-- =====================================================================
-- 25. Compras coherentes (migración 20): vouchers de carga, puntos por la web y datos de pago
-- =====================================================================
-- 1) PRODUCTOS QUE SON VOUCHERS DE CARGA: cuánto combustible vale cada uno (vacío = producto común).
alter table public.productos add column if not exists voucher_monto numeric(12,2);
alter table public.productos drop constraint if exists productos_voucher_monto_check;
alter table public.productos add constraint productos_voucher_monto_check
  check (voucher_monto is null or (voucher_monto > 0 and voucher_monto <= 10000000));
-- Los productos que ya se llaman "Voucher … $20.000" toman ese valor (se puede corregir en el panel).
update public.productos
   set voucher_monto = replace(substring(nombre from '([0-9][0-9.]*[0-9])'), '.', '')::numeric
 where voucher_monto is null and nombre ~* '^\s*voucher' and nombre ~ '[0-9][0-9.]*[0-9]'
   and replace(substring(nombre from '([0-9][0-9.]*[0-9])'), '.', '')::numeric between 1000 and 10000000;

-- 2) VOUCHERS: nuevo tipo "carga" (vale un monto en pesos, no un porcentaje) y de qué pedido salió.
alter table public.club_vouchers add column if not exists monto numeric(12,2);
alter table public.club_vouchers add column if not exists pedido_id bigint references public.pedidos(id) on delete set null;
alter table public.club_vouchers drop constraint if exists club_vouchers_tipo_check;
alter table public.club_vouchers add constraint club_vouchers_tipo_check
  check (tipo in ('canje','bienvenida','cumpleanos','aceite','carga'));
create index if not exists club_vouchers_pedido_idx on public.club_vouchers (pedido_id);

-- 3) PUNTOS POR COMPRAS EN LA WEB: un producto del club propio (el super admin cambia cuántos
--    puntos da en Panel → Club → Reglas) y consumos con origen "web".
insert into public.club_productos (codigo, nombre, seccion, puntos_por_mil, orden)
values ('web', 'Compras en la web', 'mercado', 1, 6)
on conflict (codigo) do nothing;
alter table public.club_consumos drop constraint if exists club_consumos_origen_check;
alter table public.club_consumos add constraint club_consumos_origen_check
  check (origen in ('personal','cliente','web'));
alter table public.club_consumos add column if not exists pedido_id bigint references public.pedidos(id) on delete set null;

-- 4) DATOS PARA PAGAR POR TRANSFERENCIA (una sola fila). Los ve cualquiera; los cambia el super admin.
create table if not exists public.tienda_config (
  id         int primary key default 1 check (id = 1),
  alias      text not null default '' check (length(alias) <= 40),
  cbu        text not null default '' check (cbu = '' or cbu ~ '^[0-9]{22}$'),
  titular    text not null default '' check (length(titular) <= 80),
  banco      text not null default '' check (length(banco) <= 60),
  updated_at timestamptz not null default now()
);
insert into public.tienda_config (id) values (1) on conflict (id) do nothing;
alter table public.tienda_config enable row level security;
drop policy if exists tienda_config_leer   on public.tienda_config;
drop policy if exists tienda_config_editar on public.tienda_config;
create policy tienda_config_leer on public.tienda_config for select using (true);
create policy tienda_config_editar on public.tienda_config for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke insert, delete on public.tienda_config from anon, authenticated;
grant select on public.tienda_config to anon, authenticated;
drop trigger if exists tienda_config_updated on public.tienda_config;
create trigger tienda_config_updated before update on public.tienda_config
  for each row execute function public.tocar_updated_at();

-- 5) CREAR PEDIDO: igual que antes, pero guarda si cada producto es un voucher y devuelve cuántos
--    puntos dará la compra (para mostrárselo al cliente en la pantalla de agradecimiento).
create or replace function public.crear_pedido(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_items jsonb;
  v_total numeric;
  v_base  numeric;   -- lo que suma puntos (todo menos los vouchers de carga)
  v_id    bigint;
  v_ppm   int;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para finalizar el pedido';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 50 then
    raise exception 'Pedido inválido';
  end if;

  select jsonb_agg(jsonb_build_object(
           'producto_id', p.id, 'nombre', p.nombre,
           'precio', p.precio, 'cantidad', i.cantidad, 'voucher_monto', p.voucher_monto)),
         sum(p.precio * i.cantidad),
         coalesce(sum(p.precio * i.cantidad) filter (where p.voucher_monto is null), 0)
    into v_items, v_total, v_base
  from (select producto_id, sum(cantidad)::int as cantidad
          from jsonb_to_recordset(p_items) as x(producto_id bigint, cantidad int)
         group by producto_id) i
  join public.productos p on p.id = i.producto_id and p.activo
  where i.cantidad between 1 and 99;

  if v_items is null then
    raise exception 'El pedido está vacío o los productos ya no están disponibles';
  end if;

  insert into public.pedidos (user_id, items, total)
  values (auth.uid(), v_items, v_total)
  returning id into v_id;

  select puntos_por_mil into v_ppm from public.club_productos where codigo = 'web' and activo;
  return jsonb_build_object('id', v_id, 'total', v_total,
    'puntos', floor(v_base / 1000)::int * coalesce(v_ppm, 0),
    'vouchers', (select coalesce(sum((x->>'cantidad')::int), 0) from jsonb_array_elements(v_items) x
                  where (x->>'voucher_monto') is not null));
end $$;
revoke all on function public.crear_pedido(jsonb) from public, anon;
grant execute on function public.crear_pedido(jsonb) to authenticated;

-- 6) AL CONFIRMAR EL PAGO (pedido "pagado" o "entregado"): se entregan los vouchers de carga y,
--    si el cliente es socio del club, se suman sus puntos. Si después se cancela o vuelve a
--    "pendiente", se anulan los vouchers sin usar y los puntos. Lo hace la base, así funciona
--    igual desde el panel o desde cualquier otro lado.
create or replace function public.pedido_beneficios()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_antes boolean := old.estado in ('pagado','entregado');
  v_ahora boolean := new.estado in ('pagado','entregado');
  v_it    jsonb;
  v_monto numeric;
  v_txt   text;
  v_base  numeric := 0;
  v_ppm   int;
  v_pts   int;
  v_cid   bigint;
begin
  if v_ahora and not v_antes then
    -- Vouchers de carga: uno por unidad comprada. Si el pedido ya había estado pagado, se
    -- entregan solo los que falten (los usados se respetan; los anulados no cuentan).
    for v_it in select * from jsonb_array_elements(new.items) loop
      v_monto := coalesce((v_it->>'voucher_monto')::numeric,
                          (select voucher_monto from public.productos where id = (v_it->>'producto_id')::bigint));
      if v_monto > 0 then
        v_txt := '$' || replace(to_char(v_monto, 'FM999,999,999'), ',', '.');
        for k in 1 .. greatest(coalesce((v_it->>'cantidad')::int, 1), 1)
                      - (select count(*) from public.club_vouchers
                          where pedido_id = new.id and monto = v_monto and estado <> 'anulado') loop
          insert into public.club_vouchers
            (user_id, codigo, tipo, nombre, porcentaje, puntos, monto, pedido_id, condicion, vence_at)
          values (new.user_id, public.club_nuevo_codigo(), 'carga', 'Voucher de carga ' || v_txt, 0, 0,
                  v_monto, new.id, 'Vale por ' || v_txt || ' de combustible (pedido N° ' || new.id || ').',
                  ((public.hoy_ar() + 366)::timestamp at time zone 'America/Argentina/Buenos_Aires'));
        end loop;
      else
        v_base := v_base + coalesce((v_it->>'precio')::numeric, 0) * coalesce((v_it->>'cantidad')::int, 0);
      end if;
    end loop;

    -- Puntos del club (solo socios). Los vouchers de carga suman cuando se usan para cargar.
    select puntos_por_mil into v_ppm from public.club_productos where codigo = 'web' and activo;
    if v_base > 0 and coalesce(v_ppm, 0) > 0
       and exists (select 1 from public.club_socios where user_id = new.user_id)
       and not exists (select 1 from public.club_consumos where pedido_id = new.id and estado in ('pendiente','acreditado')) then
      v_pts := floor(v_base / 1000)::int * v_ppm;
      insert into public.club_consumos
        (user_id, producto, monto, ticket, fecha, puntos, estado, origen, cargado_por, pedido_id)
      values (new.user_id, 'web', least(v_base, 10000000), 'WEB-' || new.id, public.hoy_ar(), v_pts,
              'acreditado', 'web', auth.uid(), new.id)
      returning id into v_cid;
      if v_pts > 0 then
        insert into public.club_lotes (user_id, origen, consumo_id, puntos, restantes, vence_at)
        values (new.user_id, 'consumo', v_cid, v_pts, v_pts, public.club_vence(public.hoy_ar()));
      end if;
    end if;

  elsif v_antes and not v_ahora then
    update public.club_vouchers set estado = 'anulado'
     where pedido_id = new.id and estado = 'vigente';
    for v_cid in select id from public.club_consumos where pedido_id = new.id and estado = 'acreditado' loop
      update public.club_lotes set anulados = restantes, restantes = 0 where consumo_id = v_cid;
      update public.club_consumos
         set estado = 'anulado', nota = 'Pedido N° ' || new.id || ' ' || new.estado,
             revisado_por = auth.uid(), revisado_at = now()
       where id = v_cid;
    end loop;
  end if;
  return null;
end $$;
revoke execute on function public.pedido_beneficios() from public, anon, authenticated;
drop trigger if exists pedidos_beneficios on public.pedidos;
create trigger pedidos_beneficios after update of estado on public.pedidos
  for each row execute function public.pedido_beneficios();

-- 7) VALIDAR VOUCHER EN LA CAJA: también muestra el nombre del cliente aunque no sea socio
--    (los vouchers de carga se compran sin sumarse al club).
create or replace function public.club_ver_voucher(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.club_vouchers; v_estado text;
begin
  perform public.club_exigir_venta();
  select * into v from public.club_vouchers where codigo = upper(trim(coalesce(p_codigo, '')));
  if v.id is null then raise exception 'No existe un voucher con ese código.'; end if;
  v_estado := case when v.estado = 'vigente' and v.vence_at <= now() then 'vencido' else v.estado end;
  return to_jsonb(v) || jsonb_build_object(
    'estado_actual', v_estado,
    'socio', coalesce(
      (select jsonb_build_object('numero', s.numero, 'dni', s.dni, 'nombre', p.nombre)
         from public.club_socios s join public.profiles p on p.id = s.user_id where s.user_id = v.user_id),
      (select jsonb_build_object('numero', null, 'dni', null, 'nombre', p.nombre)
         from public.profiles p where p.id = v.user_id)));
end $$;

notify pgrst, 'reload schema';

-- =====================================================================
-- 26. Eliminar clientes desde el panel (migración 21): solo el super admin, solo rol «cliente»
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
