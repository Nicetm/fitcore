-- Planes de venta: el admin arma el catálogo (nombre, precio, duración en meses, si trae el primer mes con
-- coach, descripción y lo que incluye). Reemplaza los tres planes fijos (`plan_membresia`) y su lista de
-- precios. Lo que incluye es texto para el cliente y la caja: el sistema no lo controla.
-- Un plan que ya se vendió no se borra: se retira de la venta. Cada membresía guarda el nombre y la
-- duración con que se vendió, así un cambio en el catálogo no altera lo ya cobrado.

-- ---------------------------------------------------------------- Catálogo

create table public.planes_venta (
  id bigint generated always as identity primary key,
  nombre text not null check (length(btrim(nombre)) > 0),
  descripcion text check (descripcion is null or length(btrim(descripcion)) > 0),
  precio integer not null check (precio > 0),
  meses smallint not null check (meses between 1 and 24),
  -- Al inscribirse con este plan, el primer mes lo acompaña su trainer sin costo.
  coach_primer_mes boolean not null default false,
  -- Lo que incluye, en el orden en que se muestra. El primer mes con coach no va aquí: sale de `coach_primer_mes`
  -- y se muestra solo al inscribirse, porque al renovar no se repite.
  incluye text[] not null default '{}',
  a_la_venta boolean not null default true,
  -- Nulo: creado por esta migración.
  actualizado_por uuid references public.perfiles (id),
  actualizado_en timestamptz not null default now()
);
create unique index planes_venta_nombre on public.planes_venta (lower(nombre));

alter table public.planes_venta enable row level security;
-- La app y la caja muestran el catálogo; las escrituras van por `guardar_plan_venta`.
create policy "planes visibles" on public.planes_venta for select to authenticated using (true);
revoke all on public.planes_venta from anon, authenticated;
grant select on public.planes_venta to authenticated;

-- Los tres planes fijos pasan al catálogo con su precio vigente. Este año solo se vende el mensual.
insert into public.planes_venta (nombre, descripcion, precio, meses, coach_primer_mes, incluye, a_la_venta)
select 'Mensual', 'Entrena en la sala de máquinas con un plan armado por tu coach.',
  coalesce((select monto from public.precios_planes where plan = 'mensual'), 35000), 1, true,
  array['Sala de máquinas', 'Evaluaciones con tu coach'], true
union all
select 'Semestral', null, coalesce((select monto from public.precios_planes where plan = 'semestral'), 180000), 6, false, '{}', false
union all
select 'Anual', null, coalesce((select monto from public.precios_planes where plan = 'anual'), 320000), 12, false, '{}', false;

/** Último día vigente de algo que dura `p_meses` desde `p_inicio`. */
create function public.ultimo_dia(p_meses integer, p_inicio date) returns date
language sql immutable set search_path = ''
as $$ select (p_inicio + make_interval(months => p_meses) - interval '1 day')::date $$;

/** «Plan Mensual», para la descripción de los ítems de venta. */
create function public.nombre_plan(p_nombre text) returns text
language sql immutable set search_path = ''
as $$ select 'Plan ' || p_nombre $$;

/** El plan, si está a la venta. Uso interno. */
create function public.plan_a_la_venta(p_plan bigint) returns public.planes_venta
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_plan public.planes_venta;
begin
  select * into v_plan from public.planes_venta where id = p_plan and a_la_venta;
  if not found then
    raise exception 'Ese plan no está a la venta' using errcode = '22023';
  end if;
  return v_plan;
end
$$;

-- ---------------------------------------------------------------- Datos existentes

drop view public.vista_clientes;

alter table public.membresias
  add column plan_id bigint references public.planes_venta (id),
  add column plan_nombre text,
  add column meses smallint;
update public.membresias m
set plan_id = p.id, plan_nombre = p.nombre, meses = p.meses
from public.planes_venta p where p.nombre = initcap(m.plan::text);
alter table public.membresias
  alter column plan_id set not null,
  alter column plan_nombre set not null,
  alter column meses set not null,
  drop column plan,
  add check (vence = public.ultimo_dia(meses, inicio));

alter table public.solicitudes_renovacion add column plan_id bigint references public.planes_venta (id);
update public.solicitudes_renovacion s set plan_id = p.id from public.planes_venta p where p.nombre = initcap(s.plan::text);
alter table public.solicitudes_renovacion alter column plan_id set not null, drop column plan;

alter table public.pagos_en_linea add column plan_id bigint references public.planes_venta (id);
update public.pagos_en_linea g set plan_id = p.id from public.planes_venta p where p.nombre = initcap(g.plan::text);
alter table public.pagos_en_linea alter column plan_id set not null, drop column plan;

drop function public.ultimo_dia(public.plan_membresia, date);
drop function public.nombre_plan(public.plan_membresia);
drop function public.agregar_membresia(uuid, public.plan_membresia, integer, public.forma_pago, uuid);
drop function public.solicitar_renovacion(public.plan_membresia, public.medio_solicitud, uuid, jsonb);
drop function public.iniciar_pago_en_linea(public.plan_membresia, uuid, jsonb);
drop function public.registrar_cliente(uuid, uuid, text, text, date, text, text, public.plan_membresia, date, public.forma_pago, uuid, boolean, jsonb);
drop function public.mis_avisos();
drop function public.guardar_precio_plan(public.plan_membresia, integer);
drop table public.precios_planes;
drop type public.plan_membresia;

/** Listado de clientes con trainer vigente y última membresía; respeta el RLS de quien consulta. */
create view public.vista_clientes with (security_invoker = true) as
select
  c.id,
  p.nombre,
  c.rut,
  p.activo,
  a.trainer_id,
  t.nombre as trainer_nombre,
  m.plan_nombre,
  m.vence
from public.clientes c
join public.perfiles p on p.id = c.id
left join public.asignaciones a on a.cliente_id = c.id and a.hasta is null
left join public.perfiles t on t.id = a.trainer_id
left join lateral (
  select plan_nombre, vence from public.membresias where cliente_id = c.id order by vence desc limit 1
) m on true;

revoke all on public.vista_clientes from anon, authenticated;
grant select on public.vista_clientes to authenticated;

-- ---------------------------------------------------------------- Catálogo (admin)

/**
 * Crea (`p_plan` nulo) o edita un plan. `p_incluye`: lo que incluye, en orden; se descartan las líneas
 * vacías. No se retira un plan con avisos de renovación pendientes: hay que resolverlos antes.
 */
create function public.guardar_plan_venta(
  p_plan bigint,
  p_nombre text,
  p_descripcion text,
  p_precio integer,
  p_meses integer,
  p_coach_primer_mes boolean,
  p_incluye text[],
  p_a_la_venta boolean
) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_id bigint;
  v_nombre text := btrim(p_nombre);
  v_incluye text[] := array(select btrim(i) from unnest(coalesce(p_incluye, '{}')) with ordinality u(i, n) where btrim(i) <> '' order by n);
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador edita los planes' using errcode = '42501';
  end if;
  if coalesce(v_nombre, '') = '' then
    raise exception 'Ingresa el nombre del plan' using errcode = '22023';
  end if;
  if exists (select 1 from public.planes_venta where lower(nombre) = lower(v_nombre) and id is distinct from p_plan) then
    raise exception 'Ya hay un plan llamado «%»', v_nombre using errcode = '22023';
  end if;
  if p_precio is null or p_precio <= 0 then
    raise exception 'El precio debe ser mayor que cero' using errcode = '22023';
  end if;
  if p_meses is null or p_meses not between 1 and 24 then
    raise exception 'La duración debe ser de 1 a 24 meses' using errcode = '22023';
  end if;
  if not coalesce(p_a_la_venta, true) and exists (
    select 1 from public.solicitudes_renovacion where plan_id = p_plan and atendida_en is null
  ) then
    raise exception 'Hay avisos de renovación pendientes con este plan: resuélvelos antes de retirarlo' using errcode = '22023';
  end if;

  if p_plan is null then
    insert into public.planes_venta (nombre, descripcion, precio, meses, coach_primer_mes, incluye, a_la_venta, actualizado_por)
    values (v_nombre, nullif(btrim(p_descripcion), ''), p_precio, p_meses, coalesce(p_coach_primer_mes, false), v_incluye,
            coalesce(p_a_la_venta, true), auth.uid())
    returning id into v_id;
  else
    update public.planes_venta
    set nombre = v_nombre, descripcion = nullif(btrim(p_descripcion), ''), precio = p_precio, meses = p_meses,
        coach_primer_mes = coalesce(p_coach_primer_mes, false), incluye = v_incluye, a_la_venta = coalesce(p_a_la_venta, true),
        actualizado_por = auth.uid(), actualizado_en = now()
    where id = p_plan
    returning id into v_id;
    if v_id is null then
      raise exception 'Plan no encontrado' using errcode = '22023';
    end if;
  end if;
  return v_id;
end
$$;

/** Borra un plan que nunca se vendió ni se pidió (por ejemplo, creado por error). Los demás se retiran. */
create function public.eliminar_plan_venta(p_plan bigint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador edita los planes' using errcode = '42501';
  end if;
  if exists (select 1 from public.membresias where plan_id = p_plan)
     or exists (select 1 from public.solicitudes_renovacion where plan_id = p_plan)
     or exists (select 1 from public.pagos_en_linea where plan_id = p_plan) then
    raise exception 'Este plan ya se vendió: retíralo de la venta en vez de borrarlo' using errcode = '22023';
  end if;
  delete from public.planes_venta where id = p_plan;
  if not found then
    raise exception 'Plan no encontrado' using errcode = '22023';
  end if;
end
$$;

-- ---------------------------------------------------------------- Membresía

/**
 * Registra la membresía renovada con el plan `p_plan` y el monto cobrado, guardando el nombre y la
 * duración del plan. Cierra la solicitud abierta del cliente y libera sus horarios reservados. Uso interno.
 */
create function public.agregar_membresia(
  p_cliente uuid,
  p_plan bigint,
  p_monto integer,
  p_forma_pago public.forma_pago,
  p_registrado_por uuid
) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_inicio date := public.inicio_renovacion(p_cliente);
  v_plan public.planes_venta;
  v_membresia bigint;
begin
  select * into strict v_plan from public.planes_venta where id = p_plan;
  insert into public.membresias (cliente_id, plan_id, plan_nombre, meses, inicio, vence, monto, forma_pago, registrado_por)
  values (p_cliente, v_plan.id, v_plan.nombre, v_plan.meses, v_inicio, public.ultimo_dia(v_plan.meses, v_inicio), p_monto, p_forma_pago, p_registrado_por)
  returning id into v_membresia;
  delete from public.bloques_acompanamiento
  where solicitud_id in (select id from public.solicitudes_renovacion where cliente_id = p_cliente and atendida_en is null);
  update public.solicitudes_renovacion
  set atendida_en = now(), membresia_id = v_membresia
  where cliente_id = p_cliente and atendida_en is null;
  return v_membresia;
end
$$;

-- ---------------------------------------------------------------- Acompañamiento (un mes)

create or replace function public.reservar_bloques(p_cliente uuid, p_trainer uuid, p_bloques jsonb, p_solicitud bigint, p_pago uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_inicio date := public.inicio_acompanamiento(p_cliente);
begin
  perform public.insertar_bloques(p_cliente, p_trainer, p_bloques, v_inicio, public.ultimo_dia(1, v_inicio), p_solicitud, p_pago, null);
end
$$;

create or replace function public.horarios_periodo(p_inicio date, p_cliente uuid)
returns table (trainer_id uuid, trainer text, dia smallint, hora smallint, tomado boolean, inicio date, termino date)
language sql stable security definer set search_path = ''
as $$
  with periodo as (select p_inicio as inicio, public.ultimo_dia(1, p_inicio) as termino)
  select d.trainer_id, p.nombre, d.dia, d.hora,
    exists (
      select 1 from public.bloques_acompanamiento b
      where b.trainer_id = d.trainer_id and b.dia = d.dia and b.hora = d.hora and b.cliente_id is distinct from p_cliente
        and daterange(b.inicio, b.termino, '[]') && daterange(periodo.inicio, periodo.termino, '[]')
        and not public.reserva_vencida(b)
    ),
    periodo.inicio, periodo.termino
  from public.disponibilidad_trainer d
  join public.perfiles p on p.id = d.trainer_id and p.rol = 'trainer' and p.activo
  cross join periodo
  order by p.nombre, d.trainer_id, d.dia, d.hora
$$;

create or replace function public.agregar_acompanamiento(p_cliente uuid, p_trainer uuid, p_monto integer, p_pago uuid) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_inicio date;
  v_termino date;
  v_acompanamiento bigint;
begin
  select min(inicio), min(termino) into v_inicio, v_termino from public.bloques_acompanamiento where pago_id = p_pago;
  if v_inicio is null then
    -- Confirmado tarde: el cliente ya pagó, así que el mes se registra igual y el horario se coordina con el trainer.
    v_inicio := public.inicio_acompanamiento(p_cliente);
    v_termino := public.ultimo_dia(1, v_inicio);
  end if;
  insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino, monto, forma_pago)
  values (p_cliente, p_trainer, 'pagado', v_inicio, v_termino, p_monto, 'en_linea')
  returning id into v_acompanamiento;
  update public.bloques_acompanamiento set acompanamiento_id = v_acompanamiento, pago_id = null where pago_id = p_pago;
  perform public.cambiar_trainer_vigente(p_cliente, p_trainer);
  return v_acompanamiento;
end
$$;

-- ---------------------------------------------------------------- Venta

/**
 * Registra una venta en una transacción. Uso interno de `registrar_venta` (caja) y
 * `confirmar_transferencia` (admin, sin caja).
 * `p_items`: [{ tipo: 'plan', plan: id del plan }
 *            | { tipo: 'acompanamiento', trainer, bloques: [{ dia, hora }] }
 *            | { tipo: 'producto', producto, cantidad }]
 * `p_pagos`: [{ forma, monto, recibido?, voucher? }] — deben sumar el total.
 * Los precios salen del catálogo: la caja no fija montos ni descuentos. Renovar el plan cierra el aviso
 * que el cliente haya dejado en la app y libera los horarios que hubiera reservado.
 * Devuelve la venta y, si renovó, hasta cuándo puede entrenar.
 */
create or replace function public.crear_venta(p_cliente uuid, p_items jsonb, p_pagos jsonb, p_boleta text, p_turno bigint)
returns table (venta bigint, vence date)
language plpgsql security definer set search_path = ''
as $$
declare
  v_turno bigint := p_turno;
  v_venta bigint;
  v_total integer := 0;
  v_pagado integer;
  v_vence date;
  v_item jsonb;
  v_pago jsonb;
  v_precio integer;
  v_cantidad integer;
  v_plan public.planes_venta;
  v_producto public.productos;
  v_inicio date;
  v_termino date;
  v_id bigint;
  v_formas public.forma_pago[];
  v_forma public.forma_pago;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene nada' using errcode = '22023';
  end if;
  if jsonb_typeof(p_pagos) is distinct from 'array' or jsonb_array_length(p_pagos) = 0 then
    raise exception 'Indica cómo pagó' using errcode = '22023';
  end if;
  if p_cliente is not null and not exists (select 1 from public.clientes where id = p_cliente) then
    raise exception 'Cliente no encontrado' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_items) i where i ->> 'tipo' = 'plan') > 1
     or (select count(*) from jsonb_array_elements(p_items) i where i ->> 'tipo' = 'acompanamiento') > 1 then
    raise exception 'Solo se renueva un plan y un acompañamiento por venta' using errcode = '22023';
  end if;

  -- Formas de pago válidas antes de tocar nada.
  select array_agg((pg ->> 'forma')::public.forma_pago), sum((pg ->> 'monto')::integer) into v_formas, v_pagado
  from jsonb_array_elements(p_pagos) pg;
  if 'en_linea' = any (v_formas) then
    raise exception 'Los pagos en línea se registran solos al confirmarse' using errcode = '22023';
  end if;
  if 'efectivo' = any (v_formas) and v_turno is null then
    raise exception 'El efectivo entra a la caja: ábrela primero' using errcode = '22023';
  end if;

  insert into public.ventas (cliente_id, canal, cajero, turno_id, total, boleta)
  values (p_cliente, 'caja', auth.uid(), v_turno, 0, nullif(btrim(p_boleta), ''))
  returning id into v_venta;

  -- Lo que haya reservado desde la app se reemplaza por lo que se acuerda en la caja.
  if p_cliente is not null then
    perform public.liberar_reservas(p_cliente);
  end if;

  -- Una forma de pago única queda también en la membresía y el acompañamiento; si se dividió, queda vacía.
  v_forma := case when (select count(distinct f) from unnest(v_formas) f) = 1 then v_formas[1] end;

  for v_item in select * from jsonb_array_elements(p_items) loop
    case v_item ->> 'tipo'
    when 'plan' then
      if p_cliente is null then
        raise exception 'Para renovar un plan elige al cliente' using errcode = '22023';
      end if;
      v_plan := public.plan_a_la_venta((v_item ->> 'plan')::bigint);
      v_id := public.agregar_membresia(p_cliente, v_plan.id, v_plan.precio, v_forma, auth.uid());
      select inicio, membresias.vence into v_inicio, v_vence from public.membresias where id = v_id;
      insert into public.venta_items (venta_id, tipo, descripcion, precio_unitario, monto, membresia_id)
      values (v_venta, 'plan', public.describir_periodo(public.nombre_plan(v_plan.nombre), v_inicio, v_vence), v_plan.precio, v_plan.precio, v_id);
      v_total := v_total + v_plan.precio;

    when 'acompanamiento' then
      if p_cliente is null then
        raise exception 'Para el acompañamiento elige al cliente' using errcode = '22023';
      end if;
      select monto into v_precio from public.precio_acompanamiento;
      if v_precio is null then
        raise exception 'El acompañamiento no tiene precio' using errcode = '22023';
      end if;
      v_inicio := public.inicio_acompanamiento(p_cliente);
      v_termino := public.ultimo_dia(1, v_inicio);
      insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino, monto, forma_pago)
      values (p_cliente, (v_item ->> 'trainer')::uuid, 'pagado', v_inicio, v_termino, v_precio, v_forma)
      returning id into v_id;
      perform public.insertar_bloques(p_cliente, (v_item ->> 'trainer')::uuid, v_item -> 'bloques', v_inicio, v_termino, null, null, v_id);
      perform public.cambiar_trainer_vigente(p_cliente, (v_item ->> 'trainer')::uuid);
      insert into public.venta_items (venta_id, tipo, descripcion, precio_unitario, monto, acompanamiento_id)
      values (
        v_venta, 'acompanamiento',
        public.describir_periodo('Acompañamiento con ' || (select nombre from public.perfiles where id = (v_item ->> 'trainer')::uuid), v_inicio, v_termino),
        v_precio, v_precio, v_id
      );
      v_total := v_total + v_precio;

    when 'producto' then
      v_cantidad := coalesce((v_item ->> 'cantidad')::integer, 1);
      if v_cantidad <= 0 then
        raise exception 'Cantidad inválida' using errcode = '22023';
      end if;
      select * into v_producto from public.productos where id = (v_item ->> 'producto')::bigint and activo for update;
      if not found then
        raise exception 'Producto no disponible' using errcode = '22023';
      end if;
      if v_producto.stock is not null and v_producto.stock < v_cantidad then
        raise exception 'Quedan % de «%»', v_producto.stock, v_producto.nombre using errcode = '22023';
      end if;
      update public.productos set stock = stock - v_cantidad where id = v_producto.id and stock is not null;
      insert into public.venta_items (venta_id, tipo, descripcion, cantidad, precio_unitario, monto, producto_id)
      values (v_venta, 'producto', v_producto.nombre, v_cantidad, v_producto.precio, v_producto.precio * v_cantidad, v_producto.id);
      v_total := v_total + v_producto.precio * v_cantidad;

    else
      raise exception 'Ítem de venta inválido' using errcode = '22023';
    end case;
  end loop;

  if v_pagado is distinct from v_total then
    raise exception 'Los pagos (%) no suman el total (%)', v_pagado, v_total using errcode = '22023';
  end if;
  for v_pago in select * from jsonb_array_elements(p_pagos) loop
    if (v_pago ->> 'forma') = 'efectivo' and (v_pago ->> 'recibido') is not null and (v_pago ->> 'recibido')::integer < (v_pago ->> 'monto')::integer then
      raise exception 'Lo recibido en efectivo no alcanza' using errcode = '22023';
    end if;
    insert into public.venta_pagos (venta_id, forma, monto, recibido, voucher)
    values (
      v_venta, (v_pago ->> 'forma')::public.forma_pago, (v_pago ->> 'monto')::integer,
      case when v_pago ->> 'forma' = 'efectivo' then (v_pago ->> 'recibido')::integer end,
      nullif(btrim(v_pago ->> 'voucher'), '')
    );
  end loop;

  update public.ventas set total = v_total where id = v_venta;
  return query select v_venta, (select max(m.vence) from public.membresias m where m.cliente_id = p_cliente);
end
$$;

create or replace function public.items_de_solicitud(p_solicitud public.solicitudes_renovacion) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_array(jsonb_build_object('tipo', 'plan', 'plan', p_solicitud.plan_id))
    || coalesce((
      select jsonb_build_array(jsonb_build_object(
        'tipo', 'acompanamiento', 'trainer', p_solicitud.acompanamiento_trainer,
        'bloques', jsonb_agg(jsonb_build_object('dia', b.dia, 'hora', b.hora))
      ))
      from public.bloques_acompanamiento b
      where b.solicitud_id = p_solicitud.id and not public.reserva_vencida(b)
      having count(*) > 0
    ), '[]')
$$;

create or replace function public.monto_solicitud(p_solicitud public.solicitudes_renovacion) returns integer
language sql stable security definer set search_path = ''
as $$
  select (select precio from public.planes_venta where id = p_solicitud.plan_id)
    + case when exists (
        select 1 from public.bloques_acompanamiento b where b.solicitud_id = p_solicitud.id and not public.reserva_vencida(b)
      ) then (select monto from public.precio_acompanamiento) else 0 end
$$;

-- ---------------------------------------------------------------- Desde la app (cliente)

/**
 * El cliente avisa que renovará pagando por transferencia o en el gimnasio, con o sin acompañamiento.
 * Reemplaza su solicitud abierta y sus reservas anteriores.
 */
create function public.solicitar_renovacion(
  p_plan bigint,
  p_medio public.medio_solicitud,
  p_acompanamiento_trainer uuid,
  p_bloques jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_plan public.planes_venta;
  v_solicitud bigint;
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo los clientes solicitan renovaciones desde la app' using errcode = '42501';
  end if;
  v_plan := public.plan_a_la_venta(p_plan);
  if p_acompanamiento_trainer is not null and not exists (select 1 from public.precio_acompanamiento) then
    raise exception 'El gimnasio aún no publica el precio del acompañamiento' using errcode = '22023';
  end if;
  perform public.liberar_reservas(auth.uid());
  delete from public.solicitudes_renovacion where cliente_id = auth.uid() and atendida_en is null;
  insert into public.solicitudes_renovacion (cliente_id, plan_id, medio, acompanamiento_trainer)
  values (auth.uid(), v_plan.id, p_medio, p_acompanamiento_trainer)
  returning id into v_solicitud;
  if p_acompanamiento_trainer is not null then
    perform public.reservar_bloques(auth.uid(), p_acompanamiento_trainer, p_bloques, v_solicitud, null);
  end if;
end
$$;

/**
 * Orden de pago en línea con los precios vigentes; `monto` es el total a cobrar y `plan`, el nombre del
 * plan para el detalle de Flow. La usa `pagar-membresia`.
 */
create function public.iniciar_pago_en_linea(p_plan bigint, p_acompanamiento_trainer uuid, p_bloques jsonb)
returns table (pago uuid, monto integer, correo text, plan text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_plan public.planes_venta;
  v_monto_acompanamiento integer;
  v_correo text;
  v_pago uuid;
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo los clientes pagan su plan desde la app' using errcode = '42501';
  end if;
  v_plan := public.plan_a_la_venta(p_plan);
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
  insert into public.pagos_en_linea (cliente_id, plan_id, monto, acompanamiento_trainer, monto_acompanamiento)
  values (auth.uid(), v_plan.id, v_plan.precio, p_acompanamiento_trainer, v_monto_acompanamiento)
  returning id into v_pago;
  if p_acompanamiento_trainer is not null then
    perform public.reservar_bloques(auth.uid(), p_acompanamiento_trainer, p_bloques, null, v_pago);
  end if;
  return query select v_pago, v_plan.precio + coalesce(v_monto_acompanamiento, 0), v_correo, v_plan.nombre;
end
$$;

create or replace function public.confirmar_pago_en_linea(p_token text, p_estado_flow integer, p_monto integer) returns public.estado_pago_en_linea
language plpgsql security definer set search_path = ''
as $$
declare
  v_pago public.pagos_en_linea;
  v_membresia bigint;
  v_acompanamiento bigint;
  v_venta bigint;
  v_final public.estado_pago_en_linea;
  v_m public.membresias;
  v_a public.acompanamientos;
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
    insert into public.ventas (cliente_id, canal, total) values (v_pago.cliente_id, 'en_linea', p_monto) returning id into v_venta;
    if v_pago.acompanamiento_trainer is not null then
      v_acompanamiento := public.agregar_acompanamiento(v_pago.cliente_id, v_pago.acompanamiento_trainer, v_pago.monto_acompanamiento, v_pago.id);
      select * into v_a from public.acompanamientos where id = v_acompanamiento;
      insert into public.venta_items (venta_id, tipo, descripcion, precio_unitario, monto, acompanamiento_id)
      values (v_venta, 'acompanamiento',
        public.describir_periodo('Acompañamiento con ' || (select nombre from public.perfiles where id = v_a.trainer_id), v_a.inicio, v_a.termino),
        v_a.monto, v_a.monto, v_a.id);
    end if;
    -- El plan pudo retirarse de la venta mientras tanto: ya está pagado, así que se registra igual.
    v_membresia := public.agregar_membresia(v_pago.cliente_id, v_pago.plan_id, v_pago.monto, 'en_linea', v_pago.cliente_id);
    select * into v_m from public.membresias where id = v_membresia;
    insert into public.venta_items (venta_id, tipo, descripcion, precio_unitario, monto, membresia_id)
    values (v_venta, 'plan', public.describir_periodo(public.nombre_plan(v_m.plan_nombre), v_m.inicio, v_m.vence), v_m.monto, v_m.monto, v_m.id);
    insert into public.venta_pagos (venta_id, forma, monto) values (v_venta, 'en_linea', p_monto);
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

-- ---------------------------------------------------------------- Alta

/**
 * Alta de un cliente. Es una venta: la hace recepción con la caja abierta y el plan (`p_plan`, a la venta)
 * se cobra al precio del catálogo. El primer pago queda como venta del turno abierto.
 * El cliente tiene un solo trainer (`p_trainer`): le arma el plan y, si el plan trae el primer mes con coach
 * y el cliente lo quiere, lo acompaña en los horarios elegidos (`p_bloques`), reservados con las mismas
 * reglas que el pagado. Sin horarios, no se crea.
 */
create function public.registrar_cliente(
  p_id uuid,
  p_creado_por uuid,
  p_rut text,
  p_nombre text,
  p_fecha_nacimiento date,
  p_telefono text,
  p_correo text,
  p_plan bigint,
  p_inicio date,
  p_forma_pago public.forma_pago,
  p_trainer uuid,
  p_consentimiento boolean,
  p_bloques jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  hoy date := public.hoy_chile();
  v_turno bigint := public.turno_abierto();
  v_plan public.planes_venta;
  v_acompanamiento bigint;
  v_fin_acompanamiento date := public.ultimo_dia(1, p_inicio);
  v_membresia bigint;
  v_venta bigint;
  v_vence date;
begin
  if not exists (select 1 from public.perfiles where id = p_creado_por and rol = 'recepcion' and activo) then
    raise exception 'Solo recepción inscribe clientes: el alta se cobra en la caja' using errcode = '42501';
  end if;
  if v_turno is null then
    raise exception 'Abre la caja antes de inscribir al cliente' using errcode = '22023';
  end if;
  v_plan := public.plan_a_la_venta(p_plan);
  if p_bloques is not null and not v_plan.coach_primer_mes then
    raise exception 'El plan % no incluye el primer mes con coach', v_plan.nombre using errcode = '22023';
  end if;
  if not exists (select 1 from public.perfiles where id = p_trainer and rol = 'trainer' and activo) then
    raise exception 'El trainer asignado no existe o no está activo' using errcode = '22023';
  end if;
  if not coalesce(p_consentimiento, false) then
    raise exception 'Falta el consentimiento para el uso de datos de salud' using errcode = '22023';
  end if;
  if public.normalizar_rut(p_rut) is null then
    raise exception 'RUT inválido' using errcode = '22023';
  end if;
  if p_forma_pago = 'en_linea' then
    raise exception 'Forma de pago inválida para un alta en el gimnasio' using errcode = '22023';
  end if;
  v_vence := public.ultimo_dia(v_plan.meses, p_inicio);

  insert into public.perfiles (id, rol, nombre) values (p_id, 'cliente', btrim(p_nombre));
  insert into public.clientes (id, rut, fecha_nacimiento, telefono, correo, consentimiento_en, creado_por)
  values (p_id, public.normalizar_rut(p_rut), p_fecha_nacimiento, nullif(btrim(p_telefono), ''), nullif(btrim(p_correo), ''), now(), p_creado_por);
  insert into public.membresias (cliente_id, plan_id, plan_nombre, meses, inicio, vence, monto, forma_pago, registrado_por)
  values (p_id, v_plan.id, v_plan.nombre, v_plan.meses, p_inicio, v_vence, v_plan.precio, p_forma_pago, p_creado_por)
  returning id into v_membresia;
  insert into public.asignaciones (cliente_id, trainer_id, desde) values (p_id, p_trainer, hoy);
  if p_bloques is not null then
    insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino)
    values (p_id, p_trainer, 'incluido', p_inicio, v_fin_acompanamiento)
    returning id into v_acompanamiento;
    perform public.insertar_bloques(p_id, p_trainer, p_bloques, p_inicio, v_fin_acompanamiento, null, null, v_acompanamiento);
  end if;

  insert into public.ventas (cliente_id, canal, cajero, turno_id, total)
  values (p_id, 'caja', p_creado_por, v_turno, v_plan.precio)
  returning id into v_venta;
  insert into public.venta_items (venta_id, tipo, descripcion, precio_unitario, monto, membresia_id)
  values (v_venta, 'plan', public.describir_periodo(public.nombre_plan(v_plan.nombre), p_inicio, v_vence), v_plan.precio, v_plan.precio, v_membresia);
  insert into public.venta_pagos (venta_id, forma, monto) values (v_venta, p_forma_pago, v_plan.precio);
end
$$;

-- ---------------------------------------------------------------- Avisos

/** Como antes, con el nombre del plan pedido. */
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
  monto integer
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
      public.monto_solicitud(s)
    from public.solicitudes_renovacion s
    join public.perfiles p on p.id = s.cliente_id
    join public.planes_venta pl on pl.id = s.plan_id
    left join public.perfiles t on t.id = s.acompanamiento_trainer
    where s.atendida_en is null
      and ((s.medio = 'transferencia' and public.es_admin()) or (s.medio = 'en_gimnasio' and public.es_caja()))

    union all

    select 'zona', a.cliente_id, p.nombre, a.creado_en, null, null, null, a.zona, '[]'::jsonb, true, null::integer
    from public.avisos_zona a
    join public.perfiles p on p.id = a.cliente_id
    where a.estado = 'pendiente' and public.es_trainer_de(a.cliente_id)

    union all

    select 'acompanamiento', b.cliente_id, p.nombre, min(b.reservado_en), null, null, null, null,
      jsonb_agg(jsonb_build_object('dia', b.dia, 'hora', b.hora) order by b.dia, b.hora),
      public.es_trainer_de(b.cliente_id),
      null::integer
    from public.bloques_acompanamiento b
    join public.perfiles p on p.id = b.cliente_id
    where b.trainer_id = auth.uid() and b.solicitud_id is not null and not public.reserva_vencida(b)
      and public.mi_rol() = 'trainer'
    group by b.cliente_id, p.nombre, b.solicitud_id
  ) avisos
  order by 4 desc
$$;

-- ---------------------------------------------------------------- Permisos

revoke execute on function public.nombre_plan, public.plan_a_la_venta, public.agregar_membresia, public.registrar_cliente
  from public, anon, authenticated;
grant execute on function public.registrar_cliente to service_role;

revoke execute on function
  public.guardar_plan_venta, public.eliminar_plan_venta, public.solicitar_renovacion, public.iniciar_pago_en_linea, public.mis_avisos
  from public, anon;
grant execute on function
  public.guardar_plan_venta, public.eliminar_plan_venta, public.solicitar_renovacion, public.iniciar_pago_en_linea, public.mis_avisos
  to authenticated;
