-- Aviso al trainer cuando el alumno marca «No llegué» en un ejercicio: la sesión le aparece en Avisos y en
-- la ficha hasta que la marca revisada. La app ya bajó la exigencia de ese ejercicio para la próxima vez; el
-- trainer decide si además ajusta el plan.

alter table public.sesiones_entrenamiento add column no_llego_revisado_en timestamptz;

/** Ejercicios de la sesión en que no llegó a lo programado, en el orden de la rutina. */
create function public.ejercicios_no_llego(p_ejercicios jsonb) returns text[]
language sql immutable set search_path = ''
as $$
  select coalesce(array_agg(e.item ->> 'nombre' order by e.n), '{}')
  from jsonb_array_elements(p_ejercicios) with ordinality e(item, n)
  where e.item ->> 'esfuerzo' = 'missed'
$$;

/** El trainer del alumno marca revisada una sesión con «No llegué». */
create function public.revisar_no_llego(p_sesion uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_cliente uuid;
begin
  select cliente_id into v_cliente from public.sesiones_entrenamiento where id = p_sesion;
  if v_cliente is null or not public.es_trainer_de(v_cliente) then
    raise exception 'Solo el trainer del alumno revisa sus entrenamientos' using errcode = '42501';
  end if;
  update public.sesiones_entrenamiento set no_llego_revisado_en = now() where id = p_sesion and no_llego_revisado_en is null;
end
$$;

revoke execute on function public.ejercicios_no_llego from public, anon, authenticated;
revoke execute on function public.revisar_no_llego from public, anon;
grant execute on function public.revisar_no_llego to authenticated;

-- ---------------------------------------------------------------- Avisos

/** Como antes, con las sesiones en que el alumno no llegó (`detalle`: rutina y ejercicios). */
drop function public.mis_avisos();
create function public.mis_avisos()
returns table (
  tipo text,
  cliente_id uuid,
  cliente text,
  creado_en timestamptz,
  plan text,
  medio public.medio_solicitud,
  acompanamiento_trainer text,
  zona text,
  bloques jsonb,
  ver_ficha boolean,
  monto integer,
  detalle text
)
language sql stable security definer set search_path = ''
as $$
  select * from (
    select 'renovacion'::text, s.cliente_id, p.nombre, s.creada_en, pl.nombre, s.medio, t.nombre, null::text,
      coalesce((
        select jsonb_agg(jsonb_build_object('dia', b.dia, 'hora', b.hora) order by b.dia, b.hora)
        from public.bloques_acompanamiento b where b.solicitud_id = s.id and not public.reserva_vencida(b)
      ), '[]'),
      true,
      public.monto_solicitud(s),
      null::text
    from public.solicitudes_renovacion s
    join public.perfiles p on p.id = s.cliente_id
    join public.planes_venta pl on pl.id = s.plan_id
    left join public.perfiles t on t.id = s.acompanamiento_trainer
    where s.atendida_en is null
      and ((s.medio = 'transferencia' and public.es_admin()) or (s.medio = 'en_gimnasio' and public.es_caja()))

    union all

    select 'zona', a.cliente_id, p.nombre, a.creado_en, null, null, null, a.zona, '[]'::jsonb, true, null::integer, null::text
    from public.avisos_zona a
    join public.perfiles p on p.id = a.cliente_id
    where a.estado = 'pendiente' and public.es_trainer_de(a.cliente_id)

    union all

    select 'acompanamiento', b.cliente_id, p.nombre, min(b.reservado_en), null, null, null, null,
      jsonb_agg(jsonb_build_object('dia', b.dia, 'hora', b.hora) order by b.dia, b.hora),
      public.es_trainer_de(b.cliente_id),
      null::integer,
      null::text
    from public.bloques_acompanamiento b
    join public.perfiles p on p.id = b.cliente_id
    where b.trainer_id = auth.uid() and b.solicitud_id is not null and not public.reserva_vencida(b)
      and public.mi_rol() = 'trainer'
    group by b.cliente_id, p.nombre, b.solicitud_id

    union all

    select 'no_llego', se.cliente_id, p.nombre, se.terminada_en, null, null, null, null, '[]'::jsonb, true, null::integer,
      se.rutina || ': ' || array_to_string(public.ejercicios_no_llego(se.ejercicios), ', ')
    from public.sesiones_entrenamiento se
    join public.perfiles p on p.id = se.cliente_id
    where se.no_llego_revisado_en is null and cardinality(public.ejercicios_no_llego(se.ejercicios)) > 0
      and public.es_trainer_de(se.cliente_id)
  ) avisos
  order by 4 desc
$$;

revoke execute on function public.mis_avisos from public, anon;
grant execute on function public.mis_avisos to authenticated;
