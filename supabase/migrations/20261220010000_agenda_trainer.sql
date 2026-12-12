-- Agenda del trainer: quién ocupa cada bloque de su disponibilidad, para mostrarlo en su grilla.

/**
 * Bloques del trainer con alumno, vigentes o por empezar. `pendiente`: reservado desde la app o en un pago
 * en línea, aún sin pagar. Incluye a quienes todavía no son sus alumnos (reservaron con él para el mes que viene).
 */
create function public.mi_agenda_acompanamiento()
returns table (dia smallint, hora smallint, alumno text, inicio date, termino date, pendiente boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.mi_rol() is distinct from 'trainer' then
    raise exception 'Solo los trainers tienen agenda de acompañamiento' using errcode = '42501';
  end if;
  return query
  select b.dia, b.hora, p.nombre, b.inicio, b.termino, b.acompanamiento_id is null
  from public.bloques_acompanamiento b
  join public.perfiles p on p.id = b.cliente_id
  where b.trainer_id = auth.uid() and b.termino >= public.hoy_chile() and not public.reserva_vencida(b)
  order by b.dia, b.hora, b.inicio;
end
$$;

revoke execute on function public.mi_agenda_acompanamiento from public, anon;
grant execute on function public.mi_agenda_acompanamiento to authenticated;
