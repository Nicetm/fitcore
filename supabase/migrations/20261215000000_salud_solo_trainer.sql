-- Separación de funciones: el administrador lleva la parte comercial (membresías, precios, pagos, datos
-- de contacto y personal); la salud y el entrenamiento (evaluaciones, planes, sesiones, zonas a cuidar)
-- los ven y editan solo el cliente y su trainer vigente. Son datos sensibles: menos personas, menos riesgo.

/** Lectura de salud y entrenamiento: el propio cliente o su trainer vigente (la escritura, solo el trainer). */
create function public.puede_ver_salud(cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select cliente = auth.uid() or public.es_trainer_de(cliente) $$;

revoke execute on function public.puede_ver_salud from public, anon;
grant execute on function public.puede_ver_salud to authenticated;

-- ---------------------------------------------------------------- Lectura

drop policy "evaluaciones visibles" on public.evaluaciones;
create policy "evaluaciones visibles" on public.evaluaciones
  for select to authenticated using (public.puede_ver_salud(cliente_id));

drop policy "el personal a cargo registra evaluaciones" on public.evaluaciones;
create policy "el trainer registra evaluaciones" on public.evaluaciones
  for insert to authenticated with check (public.es_trainer_de(cliente_id) and evaluado_por = auth.uid());

drop policy "sesiones visibles" on public.sesiones_entrenamiento;
create policy "sesiones visibles" on public.sesiones_entrenamiento
  for select to authenticated using (public.puede_ver_salud(cliente_id));

drop policy "avisos visibles para el cliente y su personal" on public.avisos_zona;
create policy "avisos visibles para el cliente y su trainer" on public.avisos_zona
  for select to authenticated using (public.puede_ver_salud(cliente_id));

/** Planes: el trainer vigente, o el propio cliente si su cuenta está activa y con membresía vigente. */
create or replace function public.puede_ver_plan(cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.es_trainer_de(cliente) or (
    cliente = auth.uid() and public.membresia_vigente(cliente)
    and exists (select 1 from public.perfiles where id = cliente and activo)
  )
$$;

-- ---------------------------------------------------------------- Escritura

create or replace function public.resolver_aviso_zona(p_aviso bigint, p_aprobar boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_aviso public.avisos_zona;
begin
  select * into v_aviso from public.avisos_zona where id = p_aviso and estado = 'pendiente' for update;
  if not found then
    raise exception 'El aviso ya fue revisado' using errcode = '22023';
  end if;
  if not public.es_trainer_de(v_aviso.cliente_id) then
    raise exception 'Solo el trainer del cliente puede revisarlo' using errcode = '42501';
  end if;
  if p_aprobar then
    update public.evaluaciones
    set zonas_cuidar = array_remove(zonas_cuidar, v_aviso.zona)
    where id = public.ultima_evaluacion(v_aviso.cliente_id);
  end if;
  update public.avisos_zona
  set estado = case when p_aprobar then 'aprobado' else 'rechazado' end, resuelto_por = auth.uid(), resuelto_en = now()
  where id = p_aviso;
end
$$;

/**
 * Guarda el plan completo de un lugar (rutinas y ejercicios en orden) en una transacción. Solo el trainer vigente.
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
  if not public.es_trainer_de(p_cliente) then
    raise exception 'Solo el trainer del cliente puede editar su plan' using errcode = '42501';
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

-- ---------------------------------------------------------------- Corrección de la membresía (admin)

/**
 * El administrador corrige la última membresía registrada (plan, inicio, monto o forma de pago), por
 * ejemplo si se registró el plan equivocado o el cliente se cambió de plan al pagar. El vencimiento se
 * recalcula. Los pagos en línea no se corrigen: el monto y el plan los confirmó Flow.
 */
create function public.corregir_membresia(
  p_membresia bigint,
  p_plan public.plan_membresia,
  p_inicio date,
  p_monto integer,
  p_forma_pago public.forma_pago
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actual public.membresias;
  v_anterior_vence date;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede corregir membresías' using errcode = '42501';
  end if;
  select * into v_actual from public.membresias where id = p_membresia for update;
  if not found then
    raise exception 'Membresía no encontrada' using errcode = '22023';
  end if;
  if exists (select 1 from public.membresias where cliente_id = v_actual.cliente_id and vence > v_actual.vence) then
    raise exception 'Solo se puede corregir la última membresía del cliente' using errcode = '22023';
  end if;
  if v_actual.forma_pago = 'en_linea' then
    raise exception 'Los pagos en línea no se corrigen: el plan y el monto los confirmó Flow' using errcode = '22023';
  end if;
  if p_forma_pago = 'en_linea' then
    raise exception 'Forma de pago inválida' using errcode = '22023';
  end if;
  if p_monto is null or p_monto < 0 then
    raise exception 'Monto inválido' using errcode = '22023';
  end if;
  select max(vence) into v_anterior_vence from public.membresias where cliente_id = v_actual.cliente_id and id <> p_membresia;
  if v_anterior_vence is not null and p_inicio <= v_anterior_vence then
    raise exception 'El inicio debe ser posterior al %, vencimiento de la membresía anterior', to_char(v_anterior_vence, 'DD-MM-YYYY')
      using errcode = '22023';
  end if;
  update public.membresias
  set plan = p_plan, inicio = p_inicio, vence = public.ultimo_dia(p_plan, p_inicio), monto = p_monto, forma_pago = p_forma_pago
  where id = p_membresia;
end
$$;

revoke execute on function public.corregir_membresia from public, anon;
grant execute on function public.corregir_membresia to authenticated;
