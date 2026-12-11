-- Acompañamiento personal pagado al renovar desde la app (solo en el gimnasio).
-- Cada trainer publica su disponibilidad semanal en bloques de 1 hora. El cliente elige trainer y bloques
-- (uno por día como máximo) para el mes siguiente a su último acompañamiento. Un bloque admite un solo
-- alumno: lo garantiza la restricción de exclusión, también si dos clientes lo piden a la vez.
-- Mientras el pago está pendiente los bloques quedan reservados: 48 horas para transferir o pagar en el
-- gimnasio; 2 horas para el pago en línea (Flow cierra la orden a la hora, y así alcanza a llegar la
-- confirmación). Al confirmarse el pago, la reserva pasa al acompañamiento y el trainer elegido queda
-- como trainer del cliente.

create extension if not exists btree_gist with schema extensions;

create table public.disponibilidad_trainer (
  trainer_id uuid not null references public.perfiles (id) on delete cascade,
  dia smallint not null check (dia between 1 and 7),
  hora smallint not null check (hora between 0 and 23),
  primary key (trainer_id, dia, hora)
);

/** Precio mensual del acompañamiento. Una sola fila. */
create table public.precio_acompanamiento (
  id boolean primary key default true check (id),
  monto integer not null check (monto > 0),
  actualizado_por uuid not null references public.perfiles (id),
  actualizado_en timestamptz not null default now()
);

alter table public.solicitudes_renovacion add column acompanamiento_trainer uuid references public.perfiles (id);

-- Para la caja del día. Hasta ahora solo existían los acompañamientos incluidos, que no tienen monto.
alter table public.acompanamientos add column registrado_en timestamptz not null default now();

alter table public.pagos_en_linea
  add column acompanamiento_trainer uuid references public.perfiles (id),
  add column monto_acompanamiento integer check (monto_acompanamiento > 0),
  add constraint pago_acompanamiento_completo check ((acompanamiento_trainer is null) = (monto_acompanamiento is null));

comment on column public.pagos_en_linea.monto is 'Precio del plan. Flow cobra este monto más monto_acompanamiento.';

/**
 * Bloque semanal tomado por un cliente durante un período. Pertenece a un acompañamiento ya pagado o
 * está reservado por una solicitud de renovación o un pago en línea pendiente.
 */
create table public.bloques_acompanamiento (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  trainer_id uuid not null references public.perfiles (id),
  dia smallint not null check (dia between 1 and 7),
  hora smallint not null check (hora between 0 and 23),
  inicio date not null,
  termino date not null check (termino >= inicio),
  acompanamiento_id bigint references public.acompanamientos (id) on delete cascade,
  solicitud_id bigint references public.solicitudes_renovacion (id) on delete cascade,
  pago_id uuid references public.pagos_en_linea (id) on delete cascade,
  reservado_en timestamptz not null default now(),
  check (num_nonnulls(acompanamiento_id, solicitud_id, pago_id) = 1),
  constraint bloque_ocupado exclude using gist (
    trainer_id with =, dia with =, hora with =, daterange(inicio, termino, '[]') with &&
  )
);
create index bloques_acompanamiento_cliente on public.bloques_acompanamiento (cliente_id);
create index bloques_acompanamiento_dueno on public.bloques_acompanamiento (acompanamiento_id);

alter table public.disponibilidad_trainer enable row level security;
alter table public.precio_acompanamiento enable row level security;
alter table public.bloques_acompanamiento enable row level security;

-- El cliente ve la disponibilidad con `horarios_acompanamiento` (no ve los perfiles del personal).
create policy "disponibilidad visible para el personal" on public.disponibilidad_trainer
  for select to authenticated using (public.mi_rol() in ('admin', 'trainer'));
create policy "precio del acompañamiento visible" on public.precio_acompanamiento for select to authenticated using (true);
create policy "bloques visibles" on public.bloques_acompanamiento
  for select to authenticated using (cliente_id = auth.uid() or trainer_id = auth.uid() or public.es_admin());

revoke all on public.disponibilidad_trainer, public.precio_acompanamiento, public.bloques_acompanamiento from anon, authenticated;
grant select on public.disponibilidad_trainer, public.precio_acompanamiento, public.bloques_acompanamiento to authenticated;

-- ---------------------------------------------------------------- Reglas internas

/** Cuánto dura la reserva de un bloque mientras se paga. */
create function public.duracion_reserva(p_pago_en_linea boolean) returns interval
language sql immutable set search_path = ''
as $$ select case when p_pago_en_linea then interval '2 hours' else interval '48 hours' end $$;

/** Bloque reservado cuyo plazo para pagar ya pasó: deja de ocupar el horario. */
create function public.reserva_vencida(p_bloque public.bloques_acompanamiento) returns boolean
language sql stable set search_path = ''
as $$
  select p_bloque.acompanamiento_id is null
    and p_bloque.reservado_en < now() - public.duracion_reserva(p_bloque.pago_id is not null)
$$;

/** El acompañamiento nuevo parte hoy o el día siguiente al término del último, y dura un mes. */
create function public.inicio_acompanamiento(p_cliente uuid) returns date
language sql stable security definer set search_path = ''
as $$
  select greatest(public.hoy_chile(), coalesce(max(termino) + 1, public.hoy_chile()))
  from public.acompanamientos where cliente_id = p_cliente
$$;

/** «lunes 19:00». */
create function public.describir_bloque(p_dia smallint, p_hora smallint) returns text
language sql immutable set search_path = ''
as $$
  select (array['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'])[p_dia] || ' ' || lpad(p_hora::text, 2, '0') || ':00'
$$;

/** Una nueva solicitud o un nuevo pago reemplazan las reservas anteriores del cliente. */
create function public.liberar_reservas(p_cliente uuid) returns void
language sql security definer set search_path = ''
as $$ delete from public.bloques_acompanamiento where cliente_id = p_cliente and acompanamiento_id is null $$;

/**
 * Reserva los bloques elegidos (`p_bloques`: [{ dia, hora }]) para el próximo mes de acompañamiento,
 * a nombre de una solicitud o de un pago en línea.
 */
create function public.reservar_bloques(p_cliente uuid, p_trainer uuid, p_bloques jsonb, p_solicitud bigint, p_pago uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_inicio date := public.inicio_acompanamiento(p_cliente);
  v_termino date := public.ultimo_dia('mensual', v_inicio);
  v_dia smallint;
  v_hora smallint;
  b jsonb;
begin
  if not exists (select 1 from public.perfiles where id = p_trainer and rol = 'trainer' and activo) then
    raise exception 'El trainer elegido no está disponible' using errcode = '22023';
  end if;
  if jsonb_typeof(p_bloques) is distinct from 'array' or jsonb_array_length(p_bloques) = 0 then
    raise exception 'Elige al menos un horario' using errcode = '22023';
  end if;
  if (select count(distinct item ->> 'dia') from jsonb_array_elements(p_bloques) item) <> jsonb_array_length(p_bloques) then
    raise exception 'Elige un solo horario por día' using errcode = '22023';
  end if;

  delete from public.bloques_acompanamiento b2 where public.reserva_vencida(b2);

  for b in select * from jsonb_array_elements(p_bloques) loop
    v_dia := (b ->> 'dia')::smallint;
    v_hora := (b ->> 'hora')::smallint;
    if not exists (select 1 from public.disponibilidad_trainer where trainer_id = p_trainer and dia = v_dia and hora = v_hora) then
      raise exception 'El trainer no atiende el %', public.describir_bloque(v_dia, v_hora) using errcode = '22023';
    end if;
    begin
      insert into public.bloques_acompanamiento (cliente_id, trainer_id, dia, hora, inicio, termino, solicitud_id, pago_id)
      values (p_cliente, p_trainer, v_dia, v_hora, v_inicio, v_termino, p_solicitud, p_pago);
    exception when exclusion_violation then
      raise exception 'El % ya lo tomó otro alumno. Elige otro horario.', public.describir_bloque(v_dia, v_hora) using errcode = '22023';
    end;
  end loop;
end
$$;

/**
 * Registra el acompañamiento pagado con los bloques reservados por la solicitud o el pago, y deja al
 * trainer elegido como trainer del cliente. Uso interno.
 */
create function public.agregar_acompanamiento(p_cliente uuid, p_trainer uuid, p_monto integer, p_solicitud bigint, p_pago uuid) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_inicio date;
  v_termino date;
  v_acompanamiento bigint;
  hoy date := public.hoy_chile();
begin
  select min(inicio), min(termino) into v_inicio, v_termino
  from public.bloques_acompanamiento
  where solicitud_id = p_solicitud or pago_id = p_pago;

  if v_inicio is null then
    if p_pago is null then
      raise exception 'La reserva de horarios de esta solicitud venció (48 horas) y otro alumno tomó el horario. Registra la renovación sin acompañamiento o pide al cliente que elija sus horarios de nuevo.'
        using errcode = '22023';
    end if;
    -- Pago en línea confirmado tarde: el cliente ya pagó, así que el mes se registra igual y el horario se coordina con el trainer.
    v_inicio := public.inicio_acompanamiento(p_cliente);
    v_termino := public.ultimo_dia('mensual', v_inicio);
  end if;

  insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino, monto)
  values (p_cliente, p_trainer, 'pagado', v_inicio, v_termino, p_monto)
  returning id into v_acompanamiento;

  update public.bloques_acompanamiento
  set acompanamiento_id = v_acompanamiento, solicitud_id = null, pago_id = null
  where solicitud_id = p_solicitud or pago_id = p_pago;

  if not exists (select 1 from public.asignaciones where cliente_id = p_cliente and hasta is null and trainer_id = p_trainer) then
    update public.asignaciones set hasta = hoy where cliente_id = p_cliente and hasta is null;
    insert into public.asignaciones (cliente_id, trainer_id, desde) values (p_cliente, p_trainer, hoy);
  end if;
  return v_acompanamiento;
end
$$;

/** Igual que antes, y libera los horarios que la solicitud cerrada aún tenga reservados. */
create or replace function public.agregar_membresia(
  p_cliente uuid,
  p_plan public.plan_membresia,
  p_monto integer,
  p_forma_pago public.forma_pago,
  p_registrado_por uuid
) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_inicio date := public.inicio_renovacion(p_cliente);
  v_membresia bigint;
begin
  insert into public.membresias (cliente_id, plan, inicio, vence, monto, forma_pago, registrado_por)
  values (p_cliente, p_plan, v_inicio, public.ultimo_dia(p_plan, v_inicio), p_monto, p_forma_pago, p_registrado_por)
  returning id into v_membresia;
  delete from public.bloques_acompanamiento
  where solicitud_id in (select id from public.solicitudes_renovacion where cliente_id = p_cliente and atendida_en is null);
  update public.solicitudes_renovacion
  set atendida_en = now(), membresia_id = v_membresia
  where cliente_id = p_cliente and atendida_en is null;
  return v_membresia;
end
$$;

-- ---------------------------------------------------------------- Personal

/** El trainer publica su disponibilidad semanal (`p_bloques`: [{ dia, hora }]). No puede quitar bloques con alumnos. */
create function public.guardar_mi_disponibilidad(p_bloques jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ocupado public.bloques_acompanamiento;
begin
  if public.mi_rol() is distinct from 'trainer' then
    raise exception 'Solo los trainers publican su disponibilidad' using errcode = '42501';
  end if;
  if jsonb_typeof(p_bloques) is distinct from 'array' then
    raise exception 'Disponibilidad inválida' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_bloques) item
    where (item ->> 'dia')::smallint not between 1 and 7 or (item ->> 'hora')::smallint not between 0 and 23
  ) then
    raise exception 'Disponibilidad inválida' using errcode = '22023';
  end if;

  select * into v_ocupado from public.bloques_acompanamiento b
  where b.trainer_id = auth.uid() and b.termino >= public.hoy_chile() and not public.reserva_vencida(b)
    and not exists (
      select 1 from jsonb_array_elements(p_bloques) item
      where (item ->> 'dia')::smallint = b.dia and (item ->> 'hora')::smallint = b.hora
    )
  limit 1;
  if found then
    raise exception 'El % tiene un alumno; no puedes quitarlo de tu disponibilidad', public.describir_bloque(v_ocupado.dia, v_ocupado.hora)
      using errcode = '22023';
  end if;

  delete from public.disponibilidad_trainer where trainer_id = auth.uid();
  insert into public.disponibilidad_trainer (trainer_id, dia, hora)
  select distinct auth.uid(), (item ->> 'dia')::smallint, (item ->> 'hora')::smallint from jsonb_array_elements(p_bloques) item;
end
$$;

create function public.guardar_precio_acompanamiento(p_monto integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar los precios' using errcode = '42501';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El precio debe ser mayor que cero' using errcode = '22023';
  end if;
  insert into public.precio_acompanamiento (monto, actualizado_por) values (p_monto, auth.uid())
  on conflict (id) do update set monto = excluded.monto, actualizado_por = excluded.actualizado_por, actualizado_en = now();
end
$$;

drop function public.renovar_membresia(uuid, public.plan_membresia, integer, public.forma_pago);

/**
 * Renovación pagada en el gimnasio o por transferencia (solo admin). Con `p_monto_acompanamiento`
 * registra también el acompañamiento que el cliente pidió desde la app. Devuelve el nuevo vencimiento.
 */
create function public.renovar_membresia(
  p_cliente uuid,
  p_plan public.plan_membresia,
  p_monto integer,
  p_forma_pago public.forma_pago,
  p_monto_acompanamiento integer
) returns date
language plpgsql security definer set search_path = ''
as $$
declare
  v_membresia bigint;
  v_solicitud public.solicitudes_renovacion;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede registrar renovaciones' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clientes where id = p_cliente) then
    raise exception 'Cliente no encontrado' using errcode = '22023';
  end if;
  if p_forma_pago = 'en_linea' then
    raise exception 'Los pagos en línea se registran solos al confirmarse' using errcode = '22023';
  end if;
  if p_monto is null or p_monto < 0 or p_monto_acompanamiento < 0 then
    raise exception 'Monto inválido' using errcode = '22023';
  end if;
  if p_monto_acompanamiento is not null then
    select * into v_solicitud from public.solicitudes_renovacion where cliente_id = p_cliente and atendida_en is null;
    if v_solicitud.acompanamiento_trainer is null then
      raise exception 'El cliente no pidió acompañamiento desde la app' using errcode = '22023';
    end if;
    perform public.agregar_acompanamiento(p_cliente, v_solicitud.acompanamiento_trainer, p_monto_acompanamiento, v_solicitud.id, null);
  end if;
  v_membresia := public.agregar_membresia(p_cliente, p_plan, p_monto, p_forma_pago, auth.uid());
  return (select vence from public.membresias where id = v_membresia);
end
$$;

-- ---------------------------------------------------------------- Desde la app (cliente)

/**
 * Bloques publicados por los trainers activos para el próximo mes de acompañamiento del cliente, y si
 * ya los tomó otro alumno. Las reservas propias no cuentan: una nueva elección las reemplaza.
 */
create function public.horarios_acompanamiento()
returns table (trainer_id uuid, trainer text, dia smallint, hora smallint, tomado boolean, inicio date, termino date)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_inicio date;
  v_termino date;
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo los clientes contratan acompañamiento desde la app' using errcode = '42501';
  end if;
  v_inicio := public.inicio_acompanamiento(auth.uid());
  v_termino := public.ultimo_dia('mensual', v_inicio);
  return query
  select d.trainer_id, p.nombre, d.dia, d.hora,
    exists (
      select 1 from public.bloques_acompanamiento b
      where b.trainer_id = d.trainer_id and b.dia = d.dia and b.hora = d.hora and b.cliente_id <> auth.uid()
        and daterange(b.inicio, b.termino, '[]') && daterange(v_inicio, v_termino, '[]')
        and not public.reserva_vencida(b)
    ),
    v_inicio, v_termino
  from public.disponibilidad_trainer d
  join public.perfiles p on p.id = d.trainer_id and p.rol = 'trainer' and p.activo
  order by p.nombre, d.trainer_id, d.dia, d.hora;
end
$$;

drop function public.solicitar_renovacion(public.plan_membresia, public.medio_solicitud);

/**
 * El cliente avisa que renovará pagando por transferencia o en el gimnasio, con o sin acompañamiento.
 * Reemplaza su solicitud abierta y sus reservas anteriores.
 */
create function public.solicitar_renovacion(
  p_plan public.plan_membresia,
  p_medio public.medio_solicitud,
  p_acompanamiento_trainer uuid,
  p_bloques jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_solicitud bigint;
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo los clientes solicitan renovaciones desde la app' using errcode = '42501';
  end if;
  if p_acompanamiento_trainer is not null and not exists (select 1 from public.precio_acompanamiento) then
    raise exception 'El gimnasio aún no publica el precio del acompañamiento' using errcode = '22023';
  end if;
  perform public.liberar_reservas(auth.uid());
  delete from public.solicitudes_renovacion where cliente_id = auth.uid() and atendida_en is null;
  insert into public.solicitudes_renovacion (cliente_id, plan, medio, acompanamiento_trainer)
  values (auth.uid(), p_plan, p_medio, p_acompanamiento_trainer)
  returning id into v_solicitud;
  if p_acompanamiento_trainer is not null then
    perform public.reservar_bloques(auth.uid(), p_acompanamiento_trainer, p_bloques, v_solicitud, null);
  end if;
end
$$;

drop function public.iniciar_pago_en_linea(public.plan_membresia);

/** Orden de pago en línea con los precios vigentes; `monto` es el total a cobrar. La usa `pagar-membresia`. */
create function public.iniciar_pago_en_linea(p_plan public.plan_membresia, p_acompanamiento_trainer uuid, p_bloques jsonb)
returns table (pago uuid, monto integer, correo text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_monto integer;
  v_monto_acompanamiento integer;
  v_correo text;
  v_pago uuid;
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo los clientes pagan su plan desde la app' using errcode = '42501';
  end if;
  select p.monto into v_monto from public.precios_planes p where p.plan = p_plan;
  if v_monto is null then
    raise exception 'El gimnasio aún no publica el precio de este plan' using errcode = '22023';
  end if;
  if p_acompanamiento_trainer is not null then
    select p.monto into v_monto_acompanamiento from public.precio_acompanamiento p;
    if v_monto_acompanamiento is null then
      raise exception 'El gimnasio aún no publica el precio del acompañamiento' using errcode = '22023';
    end if;
  end if;
  select c.correo into v_correo from public.clientes c where c.id = auth.uid();
  if v_correo is null then
    raise exception 'Registra tu correo en tu perfil para pagar en línea' using errcode = '22023';
  end if;
  perform public.liberar_reservas(auth.uid());
  insert into public.pagos_en_linea (cliente_id, plan, monto, acompanamiento_trainer, monto_acompanamiento)
  values (auth.uid(), p_plan, v_monto, p_acompanamiento_trainer, v_monto_acompanamiento)
  returning id into v_pago;
  if p_acompanamiento_trainer is not null then
    perform public.reservar_bloques(auth.uid(), p_acompanamiento_trainer, p_bloques, null, v_pago);
  end if;
  return query select v_pago, v_monto + coalesce(v_monto_acompanamiento, 0), v_correo;
end
$$;

/** Igual que antes, con el acompañamiento: Flow cobra ambos montos juntos. */
create or replace function public.confirmar_pago_en_linea(p_token text, p_estado_flow integer, p_monto integer) returns public.estado_pago_en_linea
language plpgsql security definer set search_path = ''
as $$
declare
  v_pago public.pagos_en_linea;
  v_membresia bigint;
  v_final public.estado_pago_en_linea;
begin
  select * into v_pago from public.pagos_en_linea where token = p_token for update;
  if not found then
    raise exception 'Pago no encontrado' using errcode = '22023';
  end if;
  if v_pago.estado <> 'pendiente' or p_estado_flow = 1 then
    return v_pago.estado;
  end if;
  if p_estado_flow = 2 then
    if p_monto <> v_pago.monto + coalesce(v_pago.monto_acompanamiento, 0) then
      raise exception 'El monto pagado no coincide con la orden' using errcode = '22023';
    end if;
    if v_pago.acompanamiento_trainer is not null then
      perform public.agregar_acompanamiento(v_pago.cliente_id, v_pago.acompanamiento_trainer, v_pago.monto_acompanamiento, null, v_pago.id);
    end if;
    v_membresia := public.agregar_membresia(v_pago.cliente_id, v_pago.plan, v_pago.monto, 'en_linea', v_pago.cliente_id);
    update public.pagos_en_linea set estado = 'pagado', confirmado_en = now(), membresia_id = v_membresia where id = v_pago.id;
    return 'pagado';
  end if;
  if p_estado_flow not in (3, 4) then
    raise exception 'Estado de Flow desconocido: %', p_estado_flow using errcode = '22023';
  end if;
  v_final := case p_estado_flow when 3 then 'rechazado' else 'anulado' end;
  update public.pagos_en_linea set estado = v_final, confirmado_en = now() where id = v_pago.id;
  delete from public.bloques_acompanamiento where pago_id = v_pago.id;
  return v_final;
end
$$;

/** Flow no alcanzó a crear la orden: el pago no existirá y sus horarios se liberan. Solo servidor. */
create function public.anular_pago_sin_iniciar(p_pago uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.pagos_en_linea set estado = 'anulado', confirmado_en = now() where id = p_pago and estado = 'pendiente' and token is null;
  if found then
    delete from public.bloques_acompanamiento where pago_id = p_pago;
  end if;
end
$$;

-- ---------------------------------------------------------------- Permisos

revoke execute on function public.anular_pago_sin_iniciar from public, anon, authenticated;
grant execute on function public.anular_pago_sin_iniciar to service_role;

revoke execute on function
  public.duracion_reserva, public.reserva_vencida, public.inicio_acompanamiento, public.describir_bloque,
  public.liberar_reservas, public.reservar_bloques, public.agregar_acompanamiento, public.agregar_membresia
  from public, anon, authenticated;

revoke execute on function
  public.guardar_mi_disponibilidad, public.guardar_precio_acompanamiento, public.renovar_membresia,
  public.horarios_acompanamiento, public.solicitar_renovacion, public.iniciar_pago_en_linea
  from public, anon;
grant execute on function
  public.guardar_mi_disponibilidad, public.guardar_precio_acompanamiento, public.renovar_membresia,
  public.horarios_acompanamiento, public.solicitar_renovacion, public.iniciar_pago_en_linea
  to authenticated;
