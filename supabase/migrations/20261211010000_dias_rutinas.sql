-- Días de la semana de cada rutina (1 = lunes … 7 = domingo). El trainer reparte las rutinas en los
-- días que entrena el cliente; un día puede tener varias, que se hacen en el orden del plan.
-- Vacío = rutina sin día asignado (planes anteriores: la app las rota como antes).

alter table public.rutinas
  add column dias smallint[] not null default '{}'
  check (dias <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]);

/**
 * Guarda el plan completo de un lugar (rutinas y ejercicios en orden) en una transacción.
 * `p_rutinas`: [{ id?, nombre, dias, ejercicios: [{ id?, ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg }] }].
 * Las filas con `id` se actualizan; las nuevas se crean; las que no vienen se eliminan.
 * Un ejercicio conserva su fecha de prescripción si el trainer no cambió ejercicio, carga ni repeticiones,
 * para que la app no pierda la progresión al editar otra parte del plan. Lista vacía = eliminar el plan.
 */
create or replace function public.guardar_plan(p_cliente uuid, p_lugar public.lugar, p_rutinas jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_plan bigint;
  v_rutina bigint;
  v_rutina_ids bigint[];
  v_ejercicio_ids bigint[];
  v_dias smallint[];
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
    if jsonb_typeof(r -> 'dias') is distinct from 'array' or jsonb_array_length(r -> 'dias') = 0 then
      raise exception 'La rutina «%» no tiene días asignados', r ->> 'nombre' using errcode = '22023';
    end if;
    select array_agg(distinct value::smallint order by value::smallint) into v_dias from jsonb_array_elements_text(r -> 'dias');
    if not v_dias <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[] then
      raise exception 'Días inválidos en la rutina «%»', r ->> 'nombre' using errcode = '22023';
    end if;

    v_rutina := null;
    if r ->> 'id' is not null then
      update public.rutinas set orden = r_orden, nombre = btrim(r ->> 'nombre'), dias = v_dias
      where id = (r ->> 'id')::bigint and plan_id = v_plan
      returning id into v_rutina;
    end if;
    if v_rutina is null then
      insert into public.rutinas (plan_id, orden, nombre, dias) values (v_plan, r_orden, btrim(r ->> 'nombre'), v_dias) returning id into v_rutina;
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
