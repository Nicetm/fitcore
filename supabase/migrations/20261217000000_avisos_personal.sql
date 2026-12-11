-- Avisos para el personal (la campana de la web): lo que los clientes avisaron desde la app y aún
-- espera que alguien lo atienda. Cada aviso desaparece solo cuando se resuelve.
--   Admin:   solicitudes de renovación abiertas (pago por transferencia o en el gimnasio).
--   Trainer: zonas a cuidar que un alumno dice que ya no le molestan, y horarios de acompañamiento
--            que un cliente le reservó y aún no paga.

/**
 * Avisos pendientes de quien consulta, del más reciente al más antiguo. `ver_ficha`: si puede abrir la
 * ficha del cliente (un trainer no ve la de alguien que aún no es su alumno).
 */
create function public.mis_avisos()
returns table (
  tipo text,
  cliente_id uuid,
  cliente text,
  creado_en timestamptz,
  plan public.plan_membresia,
  medio public.medio_solicitud,
  acompanamiento_trainer text,
  zona text,
  bloques jsonb,
  ver_ficha boolean
)
language sql stable security definer set search_path = ''
as $$
  select * from (
    select 'renovacion'::text, s.cliente_id, p.nombre, s.creada_en, s.plan, s.medio, t.nombre, null::text,
      coalesce((
        select jsonb_agg(jsonb_build_object('dia', b.dia, 'hora', b.hora) order by b.dia, b.hora)
        from public.bloques_acompanamiento b where b.solicitud_id = s.id and not public.reserva_vencida(b)
      ), '[]'),
      true
    from public.solicitudes_renovacion s
    join public.perfiles p on p.id = s.cliente_id
    left join public.perfiles t on t.id = s.acompanamiento_trainer
    where s.atendida_en is null and public.es_admin()

    union all

    select 'zona', a.cliente_id, p.nombre, a.creado_en, null, null, null, a.zona, '[]'::jsonb, true
    from public.avisos_zona a
    join public.perfiles p on p.id = a.cliente_id
    where a.estado = 'pendiente' and public.es_trainer_de(a.cliente_id)

    union all

    select 'acompanamiento', b.cliente_id, p.nombre, min(b.reservado_en), null, null, null, null,
      jsonb_agg(jsonb_build_object('dia', b.dia, 'hora', b.hora) order by b.dia, b.hora),
      public.es_trainer_de(b.cliente_id)
    from public.bloques_acompanamiento b
    join public.perfiles p on p.id = b.cliente_id
    where b.trainer_id = auth.uid() and b.solicitud_id is not null and not public.reserva_vencida(b)
      and public.mi_rol() = 'trainer'
    group by b.cliente_id, p.nombre, b.solicitud_id
  ) avisos
  order by 4 desc
$$;

revoke execute on function public.mis_avisos from public, anon;
grant execute on function public.mis_avisos to authenticated;
