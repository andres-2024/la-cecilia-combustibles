-- =====================================================================
--  Migración 10 — "Mi familia": cumpleaños del grupo familiar
--  · El cliente carga a sus familiares (nombre o apodo, parentesco y
--    cumpleaños) desde "Mis datos". Es opcional.
--  · Datos mínimos: sin apellido, DNI ni contacto del familiar (muchos son
--    menores de edad). Los mensajes se envían siempre al titular de la cuenta.
--  · Panel → Campañas → "Cumpleaños familiares": próximos cumpleaños para
--    que el personal envíe una oferta (no se generan vouchers automáticos).
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run
--  Requiere 06_mis_datos.sql. Se puede repetir. No borra datos.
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
