-- Actividad del cliente en la web (sesiones que sube la app) y gestión de personas
-- (editar datos del cliente, activar y desactivar cuentas).

-- ---------------------------------------------------------------- Sesiones de entrenamiento

/**
 * Sesión terminada en la app. El identificador lo genera el teléfono, así que reenviar la misma
 * sesión (por ejemplo, al recuperar la conexión) no la duplica.
 * `ejercicios`: [{ nombre, medida, series: [{ kg, valor }], esfuerzo?, molestia_leve?, reemplazo_de? }].
 * `molestias`: [{ zona, intensidad }] reportadas ese día.
 */
create table public.sesiones_entrenamiento (
  id uuid primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  rutina text not null check (length(btrim(rutina)) > 0),
  lugar public.lugar not null,
  iniciada_en timestamptz not null,
  terminada_en timestamptz not null check (terminada_en >= iniciada_en),
  duracion_seg integer not null check (duracion_seg >= 0),
  series_hechas smallint not null check (series_hechas >= 0),
  series_totales smallint not null check (series_totales >= series_hechas),
  volumen_kg numeric(10, 2) not null check (volumen_kg >= 0),
  energia_baja boolean not null default false,
  molestias jsonb not null default '[]' check (jsonb_typeof(molestias) = 'array'),
  ejercicios jsonb not null check (jsonb_typeof(ejercicios) = 'array'),
  recibida_en timestamptz not null default now()
);
create index sesiones_cliente on public.sesiones_entrenamiento (cliente_id, iniciada_en desc);

alter table public.sesiones_entrenamiento enable row level security;
revoke all on public.sesiones_entrenamiento from anon, authenticated;
grant select on public.sesiones_entrenamiento to authenticated;

create policy "sesiones visibles" on public.sesiones_entrenamiento
  for select to authenticated using (public.puede_ver_cliente(cliente_id));

/** El cliente sube una sesión terminada. Si ya estaba (reintento), no cambia nada. */
create function public.registrar_sesion(p_sesion jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.clientes c join public.perfiles p on p.id = c.id where c.id = auth.uid() and p.activo) then
    raise exception 'Solo los clientes registran sesiones' using errcode = '42501';
  end if;
  insert into public.sesiones_entrenamiento (
    id, cliente_id, rutina, lugar, iniciada_en, terminada_en, duracion_seg,
    series_hechas, series_totales, volumen_kg, energia_baja, molestias, ejercicios
  ) values (
    (p_sesion ->> 'id')::uuid, auth.uid(), p_sesion ->> 'rutina', (p_sesion ->> 'lugar')::public.lugar,
    (p_sesion ->> 'iniciada_en')::timestamptz, (p_sesion ->> 'terminada_en')::timestamptz, (p_sesion ->> 'duracion_seg')::integer,
    (p_sesion ->> 'series_hechas')::smallint, (p_sesion ->> 'series_totales')::smallint, (p_sesion ->> 'volumen_kg')::numeric,
    coalesce((p_sesion ->> 'energia_baja')::boolean, false), coalesce(p_sesion -> 'molestias', '[]'), p_sesion -> 'ejercicios'
  )
  on conflict (id) do nothing;
end
$$;

/**
 * Resumen de actividad por cliente: última sesión, sesiones de los últimos 30 días y horas
 * entrenadas desde la última evaluación (para saber cuándo toca reevaluar). Respeta el RLS.
 */
create view public.vista_actividad with (security_invoker = true) as
select
  c.id as cliente_id,
  (select max(s.iniciada_en) from public.sesiones_entrenamiento s where s.cliente_id = c.id) as ultima_sesion,
  (select count(*) from public.sesiones_entrenamiento s where s.cliente_id = c.id and s.iniciada_en >= now() - interval '30 days')::integer as sesiones_30_dias,
  e.horas_reevaluacion,
  round(coalesce((
    select sum(s.duracion_seg) from public.sesiones_entrenamiento s
    where s.cliente_id = c.id and e.fecha is not null and s.iniciada_en >= e.fecha
  ), 0) / 3600.0, 1) as horas_desde_evaluacion
from public.clientes c
left join lateral (
  select ev.fecha, ev.horas_reevaluacion from public.evaluaciones ev
  where ev.cliente_id = c.id order by ev.fecha desc, ev.id desc limit 1
) e on true;

grant select on public.vista_actividad to authenticated;

-- ---------------------------------------------------------------- Gestión de personas

/** El personal a cargo corrige el nombre y la fecha de nacimiento del cliente. El RUT no se cambia: es su usuario. */
create function public.actualizar_cliente(p_cliente uuid, p_nombre text, p_fecha_nacimiento date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.puede_gestionar(p_cliente) then
    raise exception 'Solo el administrador o el trainer del cliente pueden editarlo' using errcode = '42501';
  end if;
  if p_nombre is null or length(btrim(p_nombre)) = 0 then
    raise exception 'El nombre no puede quedar vacío' using errcode = '22023';
  end if;
  if p_fecha_nacimiento is not null and (p_fecha_nacimiento > public.hoy_chile() or p_fecha_nacimiento < date '1900-01-01') then
    raise exception 'Fecha de nacimiento inválida' using errcode = '22023';
  end if;
  update public.perfiles set nombre = btrim(p_nombre) where id = p_cliente and rol = 'cliente';
  update public.clientes set fecha_nacimiento = p_fecha_nacimiento where id = p_cliente;
end
$$;

/**
 * El administrador activa o desactiva una cuenta. Desactivada, la persona no entra (web ni app).
 * Un trainer con alumnos no se desactiva: primero hay que reasignarlos. Nadie se desactiva a sí mismo.
 */
create function public.cambiar_estado_persona(p_persona uuid, p_activo boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_rol public.rol;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador activa o desactiva cuentas' using errcode = '42501';
  end if;
  if p_persona = auth.uid() then
    raise exception 'No puedes desactivar tu propia cuenta' using errcode = '22023';
  end if;
  select rol into v_rol from public.perfiles where id = p_persona;
  if v_rol is null then
    raise exception 'La persona no existe' using errcode = '22023';
  end if;
  if not p_activo and v_rol = 'trainer' and exists (select 1 from public.asignaciones where trainer_id = p_persona and hasta is null) then
    raise exception 'El trainer tiene alumnos asignados: reasígnalos antes de desactivarlo' using errcode = '22023';
  end if;
  update public.perfiles set activo = p_activo where id = p_persona;
end
$$;

/** Cliente desactivado: deja de descargar su plan aunque tenga membresía vigente. */
create or replace function public.puede_ver_plan(cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.puede_gestionar(cliente) or (
    cliente = auth.uid() and public.membresia_vigente(cliente)
    and exists (select 1 from public.perfiles where id = cliente and activo)
  )
$$;

revoke execute on function public.registrar_sesion, public.actualizar_cliente, public.cambiar_estado_persona from public, anon;
grant execute on function public.registrar_sesion, public.actualizar_cliente, public.cambiar_estado_persona to authenticated;
