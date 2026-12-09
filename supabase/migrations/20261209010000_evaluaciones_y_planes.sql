-- Fase 2: evaluaciones del trainer y planes de entrenamiento (gimnasio y casa).
-- El catálogo de ejercicios vive en el código compartido (packages/shared/src/catalog.ts);
-- aquí se guardan sus identificadores.

create type public.lugar as enum ('gimnasio', 'casa');
create type public.objetivo as enum ('ganar_musculo', 'bajar_grasa', 'recomposicion', 'fuerza', 'salud');

-- ---------------------------------------------------------------- Evaluaciones

create table public.evaluaciones (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  fecha date not null default public.hoy_chile(),
  peso_kg numeric(5, 1) check (peso_kg > 0),
  grasa_pct numeric(4, 1) check (grasa_pct between 0 and 80),
  masa_muscular_kg numeric(5, 1) check (masa_muscular_kg > 0),
  cintura_cm numeric(5, 1) check (cintura_cm > 0),
  cadera_cm numeric(5, 1) check (cadera_cm > 0),
  pecho_cm numeric(5, 1) check (pecho_cm > 0),
  brazo_cm numeric(5, 1) check (brazo_cm > 0),
  muslo_cm numeric(5, 1) check (muslo_cm > 0),
  objetivo public.objetivo not null,
  -- Lesiones o zonas a cuidar: la app nunca propone ejercicios que las exijan.
  zonas_cuidar text[] not null default '{}'
    check (zonas_cuidar <@ array['neck', 'shoulder', 'elbow', 'wrist', 'upper-back', 'ribs', 'lumbar', 'hip', 'knee', 'ankle']),
  dias_semana smallint not null check (dias_semana between 1 and 7),
  horarios text,
  equipo_casa text[] not null default '{}'
    check (equipo_casa <@ array['barbell', 'dumbbell', 'bench', 'rack', 'pullup-bar', 'bands', 'kettlebell', 'trx', 'machine', 'cable']),
  -- Horas de entrenamiento acumuladas hasta la siguiente evaluación (no por semana).
  horas_reevaluacion smallint not null default 20 check (horas_reevaluacion > 0),
  notas text,
  evaluado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now()
);
create index evaluaciones_cliente on public.evaluaciones (cliente_id, fecha desc, id desc);

-- ---------------------------------------------------------------- Planes

/** Un plan vigente por cliente y lugar; el trainer lo edita y la app siempre usa la versión actual. */
create table public.planes (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  lugar public.lugar not null,
  actualizado_por uuid not null references public.perfiles (id),
  actualizado_en timestamptz not null default now(),
  unique (cliente_id, lugar)
);

create table public.rutinas (
  id bigint generated always as identity primary key,
  plan_id bigint not null references public.planes (id) on delete cascade,
  orden smallint not null check (orden >= 0),
  nombre text not null check (length(btrim(nombre)) > 0)
);
create index rutinas_plan on public.rutinas (plan_id, orden);

create table public.ejercicios_rutina (
  id bigint generated always as identity primary key,
  rutina_id bigint not null references public.rutinas (id) on delete cascade,
  orden smallint not null check (orden >= 0),
  ejercicio_id text not null check (ejercicio_id ~ '^[a-z0-9-]+$'),
  series smallint not null check (series between 1 and 10),
  reps_min smallint not null check (reps_min > 0),
  reps_max smallint not null check (reps_max >= reps_min),
  descanso_seg smallint not null check (descanso_seg between 15 and 600),
  -- Carga inicial que indica el trainer (vacía en ejercicios sin peso).
  carga_kg numeric(6, 2) check (carga_kg >= 0),
  -- Cuándo el trainer fijó esta prescripción. La app progresa desde lo hecho después de esta fecha;
  -- si el trainer cambia ejercicio, carga o repeticiones, la app vuelve a partir desde lo indicado.
  prescrito_en timestamptz not null default now()
);
create index ejercicios_rutina_rutina on public.ejercicios_rutina (rutina_id, orden);

-- ---------------------------------------------------------------- Acceso

/** Membresía vigente hoy: sin ella el cliente no puede descargar sus planes. */
create function public.membresia_vigente(cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.membresias where cliente_id = cliente and public.hoy_chile() between inicio and vence) $$;

/** Personal a cargo, o el propio cliente con membresía vigente. */
create function public.puede_ver_plan(cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select public.puede_gestionar(cliente) or (cliente = auth.uid() and public.membresia_vigente(cliente)) $$;

alter table public.evaluaciones enable row level security;
alter table public.planes enable row level security;
alter table public.rutinas enable row level security;
alter table public.ejercicios_rutina enable row level security;

create policy "evaluaciones visibles" on public.evaluaciones
  for select to authenticated using (public.puede_ver_cliente(cliente_id));
create policy "el personal a cargo registra evaluaciones" on public.evaluaciones
  for insert to authenticated with check (public.puede_gestionar(cliente_id) and evaluado_por = auth.uid());

create policy "planes visibles" on public.planes
  for select to authenticated using (public.puede_ver_plan(cliente_id));
create policy "rutinas visibles" on public.rutinas
  for select to authenticated
  using (exists (select 1 from public.planes p where p.id = plan_id and public.puede_ver_plan(p.cliente_id)));
create policy "ejercicios visibles" on public.ejercicios_rutina
  for select to authenticated
  using (exists (
    select 1 from public.rutinas r join public.planes p on p.id = r.plan_id
    where r.id = rutina_id and public.puede_ver_plan(p.cliente_id)
  ));

revoke all on public.evaluaciones, public.planes, public.rutinas, public.ejercicios_rutina from anon, authenticated;
grant select on public.evaluaciones, public.planes, public.rutinas, public.ejercicios_rutina to authenticated;
grant insert on public.evaluaciones to authenticated;

-- ---------------------------------------------------------------- Guardar plan

/**
 * Guarda el plan completo de un lugar (rutinas y ejercicios en orden) en una transacción.
 * `p_rutinas`: [{ id?, nombre, ejercicios: [{ id?, ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg }] }].
 * Las filas con `id` se actualizan; las nuevas se crean; las que no vienen se eliminan.
 * Un ejercicio conserva su fecha de prescripción si el trainer no cambió ejercicio, carga ni repeticiones,
 * para que la app no pierda la progresión al editar otra parte del plan. Lista vacía = eliminar el plan.
 */
create function public.guardar_plan(p_cliente uuid, p_lugar public.lugar, p_rutinas jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_plan bigint;
  v_rutina bigint;
  v_rutina_ids bigint[];
  v_ejercicio_ids bigint[];
  r jsonb;
  e jsonb;
  r_orden integer := 0;
  e_orden integer;
begin
  if not public.puede_gestionar(p_cliente) then
    raise exception 'Solo el administrador o el trainer del cliente pueden editar su plan' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rutinas) is distinct from 'array' then
    raise exception 'Plan inválido' using errcode = '22023';
  end if;

  if jsonb_array_length(p_rutinas) = 0 then
    delete from public.planes where cliente_id = p_cliente and lugar = p_lugar;
    return;
  end if;

  insert into public.planes (cliente_id, lugar, actualizado_por)
  values (p_cliente, p_lugar, auth.uid())
  on conflict (cliente_id, lugar) do update set actualizado_por = excluded.actualizado_por, actualizado_en = now()
  returning id into v_plan;

  select coalesce(array_agg((item ->> 'id')::bigint), '{}') into v_rutina_ids
  from jsonb_array_elements(p_rutinas) item where item ->> 'id' is not null;
  delete from public.rutinas where plan_id = v_plan and id <> all (v_rutina_ids);

  for r in select * from jsonb_array_elements(p_rutinas) loop
    if jsonb_array_length(coalesce(r -> 'ejercicios', '[]')) = 0 then
      raise exception 'La rutina «%» no tiene ejercicios', r ->> 'nombre' using errcode = '22023';
    end if;

    v_rutina := null;
    if r ->> 'id' is not null then
      update public.rutinas set orden = r_orden, nombre = btrim(r ->> 'nombre')
      where id = (r ->> 'id')::bigint and plan_id = v_plan
      returning id into v_rutina;
    end if;
    if v_rutina is null then
      insert into public.rutinas (plan_id, orden, nombre) values (v_plan, r_orden, btrim(r ->> 'nombre')) returning id into v_rutina;
    end if;

    select coalesce(array_agg((item ->> 'id')::bigint), '{}') into v_ejercicio_ids
    from jsonb_array_elements(r -> 'ejercicios') item where item ->> 'id' is not null;
    delete from public.ejercicios_rutina where rutina_id = v_rutina and id <> all (v_ejercicio_ids);

    e_orden := 0;
    for e in select * from jsonb_array_elements(r -> 'ejercicios') loop
      update public.ejercicios_rutina set
        orden = e_orden,
        ejercicio_id = e ->> 'ejercicio_id',
        series = (e ->> 'series')::smallint,
        reps_min = (e ->> 'reps_min')::smallint,
        reps_max = (e ->> 'reps_max')::smallint,
        descanso_seg = (e ->> 'descanso_seg')::smallint,
        carga_kg = (e ->> 'carga_kg')::numeric,
        prescrito_en = case
          when (ejercicio_id, reps_min, reps_max, carga_kg)
            is distinct from (e ->> 'ejercicio_id', (e ->> 'reps_min')::smallint, (e ->> 'reps_max')::smallint, (e ->> 'carga_kg')::numeric)
          then now() else prescrito_en end
      where e ->> 'id' is not null and id = (e ->> 'id')::bigint and rutina_id = v_rutina;

      if not found then
        insert into public.ejercicios_rutina (rutina_id, orden, ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg)
        values (v_rutina, e_orden, e ->> 'ejercicio_id', (e ->> 'series')::smallint, (e ->> 'reps_min')::smallint,
                (e ->> 'reps_max')::smallint, (e ->> 'descanso_seg')::smallint, (e ->> 'carga_kg')::numeric);
      end if;
      e_orden := e_orden + 1;
    end loop;
    r_orden := r_orden + 1;
  end loop;
end
$$;

revoke execute on function public.guardar_plan, public.membresia_vigente, public.puede_ver_plan from public, anon;
grant execute on function public.guardar_plan, public.membresia_vigente, public.puede_ver_plan to authenticated;
