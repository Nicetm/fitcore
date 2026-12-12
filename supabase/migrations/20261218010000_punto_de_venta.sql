-- Punto de venta del gimnasio. Hay una sola caja (un cajón de efectivo) y la atiende recepción: quien la
-- abre deja el fondo inicial, y mientras está abierta se vende en ella: renovar plan, acompañamiento con
-- horario, productos o pases, con efectivo (vuelto), débito o crédito (voucher) o transferencia.
-- Al cerrarla, recepción cuenta el efectivo sin ver cuánto debería haber (arqueo ciego); la diferencia
-- la ve el admin, que controla la caja pero no vende en ella.
-- Las transferencias que el cliente avisa desde la app no pasan por la caja: el admin las confirma al
-- verlas en el banco. Toda entrada de dinero queda como venta (también el alta y el pago en línea), así
-- los ingresos y el cuadre salen de una sola fuente. Solo el admin anula ventas, con motivo.
-- Reemplaza `renovar_membresia` y `corregir_membresia`: un error se corrige anulando y vendiendo de nuevo.

-- ---------------------------------------------------------------- Roles

/** Atiende la caja: solo recepción. El admin la controla (ventas, cuadres, anulaciones) sin vender. */
create function public.es_caja() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.mi_rol() = 'recepcion', false) $$;

/** Recepción ve los datos comerciales de todos los clientes (no la salud ni el entrenamiento). */
create or replace function public.puede_ver_cliente(cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select cliente = auth.uid() or public.puede_gestionar(cliente) or public.mi_rol() = 'recepcion' $$;

create policy "clientes visibles para recepción" on public.perfiles
  for select to authenticated using (rol = 'cliente' and public.mi_rol() = 'recepcion');

drop policy "personal visible para el personal" on public.perfiles;
create policy "personal visible para el personal" on public.perfiles
  for select to authenticated
  using (rol in ('admin', 'trainer', 'recepcion') and public.mi_rol() in ('admin', 'trainer', 'recepcion'));

drop policy "disponibilidad visible para el personal" on public.disponibilidad_trainer;
create policy "disponibilidad visible para el personal" on public.disponibilidad_trainer
  for select to authenticated using (public.mi_rol() in ('admin', 'trainer', 'recepcion'));

drop policy "bloques visibles" on public.bloques_acompanamiento;
create policy "bloques visibles" on public.bloques_acompanamiento
  for select to authenticated using (cliente_id = auth.uid() or trainer_id = auth.uid() or public.es_admin() or public.es_caja());

create or replace function public.actualizar_mi_perfil(p_nombre text, p_telefono text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.mi_rol() not in ('admin', 'trainer', 'recepcion') then
    raise exception 'Solo el personal edita su perfil desde la web' using errcode = '42501';
  end if;
  if p_nombre is null or length(btrim(p_nombre)) = 0 then
    raise exception 'El nombre no puede quedar vacío' using errcode = '22023';
  end if;
  if p_telefono is not null and p_telefono !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Teléfono inválido' using errcode = '22023';
  end if;
  update public.perfiles set nombre = btrim(p_nombre), telefono = p_telefono where id = auth.uid();
end
$$;

create or replace function public.actualizar_telefono_personal(p_persona uuid, p_telefono text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.mi_rol() is distinct from 'admin' and p_persona is distinct from auth.uid() then
    raise exception 'Solo el administrador puede cambiar el teléfono de otra persona' using errcode = '42501';
  end if;
  if p_telefono is not null and p_telefono !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Teléfono inválido' using errcode = '22023';
  end if;
  update public.perfiles set telefono = p_telefono where id = p_persona and rol in ('admin', 'trainer', 'recepcion');
  if not found then
    raise exception 'La persona no es parte del personal' using errcode = '22023';
  end if;
end
$$;

-- ---------------------------------------------------------------- Tablas

create type public.canal_venta as enum ('caja', 'en_linea');
create type public.item_venta as enum ('plan', 'acompanamiento', 'producto');
create type public.movimiento_caja as enum ('ingreso', 'retiro');

/**
 * Productos que se venden en el mesón (pase diario, agua, suplementos…). `codigo`: el del código de
 * barras, para venderlo con el lector. `stock` nulo: no se controla.
 */
create table public.productos (
  id bigint generated always as identity primary key,
  nombre text not null unique check (length(btrim(nombre)) > 0),
  codigo text unique check (codigo is null or length(btrim(codigo)) > 0),
  precio integer not null check (precio > 0),
  stock integer check (stock >= 0),
  activo boolean not null default true,
  actualizado_por uuid not null references public.perfiles (id),
  actualizado_en timestamptz not null default now()
);

/** Turno de la caja: se abre con un fondo en efectivo y se cierra contando el cajón. Uno abierto a la vez. */
create table public.turnos_caja (
  id bigint generated always as identity primary key,
  abierto_por uuid not null references public.perfiles (id),
  abierto_en timestamptz not null default now(),
  fondo_inicial integer not null check (fondo_inicial >= 0),
  cerrado_por uuid references public.perfiles (id),
  cerrado_en timestamptz,
  efectivo_esperado integer,
  efectivo_contado integer check (efectivo_contado >= 0),
  notas text,
  check (
    (cerrado_en is null) = (efectivo_contado is null)
    and (cerrado_en is null) = (efectivo_esperado is null)
    and (cerrado_en is null) = (cerrado_por is null)
  )
);
-- Hay un solo cajón: solo un turno abierto.
create unique index turno_abierto on public.turnos_caja ((true)) where cerrado_en is null;

/** Dinero que entra o sale del cajón sin ser venta (cambio, compra de insumos, retiro). */
create table public.movimientos_caja (
  id bigint generated always as identity primary key,
  turno_id bigint not null references public.turnos_caja (id),
  tipo public.movimiento_caja not null,
  monto integer not null check (monto > 0),
  motivo text not null check (length(btrim(motivo)) > 0),
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now()
);

create table public.ventas (
  id bigint generated always as identity primary key,
  -- Sin cliente: venta de productos o pase diario a alguien que no es socio.
  cliente_id uuid references public.clientes (id) on delete set null,
  canal public.canal_venta not null,
  -- Quién la registró (en línea: nadie). Sin turno: transferencia confirmada por el admin o alta sin caja abierta.
  cajero uuid references public.perfiles (id),
  turno_id bigint references public.turnos_caja (id),
  total integer not null check (total >= 0),
  -- Número de la boleta electrónica, si se emitió aparte (con tarjeta el voucher vale como boleta).
  boleta text,
  creada_en timestamptz not null default now(),
  anulada_en timestamptz,
  anulada_por uuid references public.perfiles (id),
  motivo_anulacion text,
  check ((canal = 'caja') = (cajero is not null)),
  check ((anulada_en is null) = (motivo_anulacion is null))
);
create index ventas_creada on public.ventas (creada_en desc);
create index ventas_cliente on public.ventas (cliente_id, creada_en desc);
create index ventas_turno on public.ventas (turno_id);

create table public.venta_items (
  id bigint generated always as identity primary key,
  venta_id bigint not null references public.ventas (id) on delete cascade,
  tipo public.item_venta not null,
  descripcion text not null,
  cantidad integer not null default 1 check (cantidad > 0),
  precio_unitario integer not null check (precio_unitario >= 0),
  monto integer not null check (monto >= 0),
  membresia_id bigint references public.membresias (id) on delete set null,
  acompanamiento_id bigint references public.acompanamientos (id) on delete set null,
  producto_id bigint references public.productos (id),
  check (monto = precio_unitario * cantidad)
);
create index venta_items_venta on public.venta_items (venta_id);

create table public.venta_pagos (
  id bigint generated always as identity primary key,
  venta_id bigint not null references public.ventas (id) on delete cascade,
  forma public.forma_pago not null,
  monto integer not null check (monto > 0),
  -- Efectivo: lo que entregó el cliente; el vuelto es la diferencia.
  recibido integer check (recibido >= monto),
  -- Débito o crédito: número del voucher de la máquina.
  voucher text,
  check (recibido is null or forma = 'efectivo')
);
create index venta_pagos_venta on public.venta_pagos (venta_id);

-- El acompañamiento guarda su forma de pago como la membresía. Los registrados antes quedan sin ella.
alter table public.acompanamientos add column forma_pago public.forma_pago;

alter table public.productos enable row level security;
alter table public.turnos_caja enable row level security;
alter table public.movimientos_caja enable row level security;
alter table public.ventas enable row level security;
alter table public.venta_items enable row level security;
alter table public.venta_pagos enable row level security;

/** Turno abierto de la caja, o nulo si está cerrada. */
create function public.turno_abierto() returns bigint
language sql stable security definer set search_path = ''
as $$ select id from public.turnos_caja where cerrado_en is null $$;

/**
 * El admin ve todas las ventas. Recepción, las del turno abierto (comparten el cajón) y el último pago de
 * cada cliente, para atenderlo; el historial de ingresos es del admin. El cliente, sus compras.
 */
create function public.puede_ver_venta(p_venta bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.ventas v
    where v.id = p_venta and (
      public.es_admin() or v.cliente_id = auth.uid()
      or (public.es_caja() and (
        v.turno_id = public.turno_abierto()
        or v.id = (
          select max(u.id) from public.ventas u
          where u.cliente_id = v.cliente_id and u.anulada_en is null
        )
      ))
    )
  )
$$;

create policy "productos visibles para el admin y la caja" on public.productos for select to authenticated using (public.es_admin() or public.es_caja());
create policy "turnos visibles" on public.turnos_caja for select to authenticated
  using (public.es_admin() or (public.es_caja() and cerrado_en is null));
create policy "movimientos visibles" on public.movimientos_caja for select to authenticated
  using (public.es_admin() or (public.es_caja() and turno_id = public.turno_abierto()));
create policy "ventas visibles" on public.ventas for select to authenticated using (public.puede_ver_venta(id));
create policy "ítems visibles" on public.venta_items for select to authenticated using (public.puede_ver_venta(venta_id));
create policy "pagos de venta visibles" on public.venta_pagos for select to authenticated using (public.puede_ver_venta(venta_id));

revoke all on public.productos, public.turnos_caja, public.movimientos_caja, public.ventas, public.venta_items, public.venta_pagos
  from anon, authenticated;
grant select on public.productos, public.turnos_caja, public.movimientos_caja, public.ventas, public.venta_items, public.venta_pagos
  to authenticated;

-- ---------------------------------------------------------------- Reglas compartidas

/** Deja a `p_trainer` como trainer vigente del cliente (cierra la asignación anterior hoy). Uso interno. */
create function public.cambiar_trainer_vigente(p_cliente uuid, p_trainer uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  hoy date := public.hoy_chile();
begin
  if exists (select 1 from public.asignaciones where cliente_id = p_cliente and hasta is null and trainer_id = p_trainer) then
    return;
  end if;
  update public.asignaciones set hasta = hoy where cliente_id = p_cliente and hasta is null;
  insert into public.asignaciones (cliente_id, trainer_id, desde) values (p_cliente, p_trainer, hoy);
end
$$;

create or replace function public.reasignar_trainer(p_cliente uuid, p_trainer uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar el trainer' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfiles where id = p_trainer and rol = 'trainer' and activo) then
    raise exception 'El trainer no existe o no está activo' using errcode = '22023';
  end if;
  perform public.cambiar_trainer_vigente(p_cliente, p_trainer);
end
$$;

/**
 * Valida y guarda los bloques elegidos (`p_bloques`: [{ dia, hora }], uno por día) a nombre de una
 * solicitud, un pago en línea o un acompañamiento ya pagado. Uso interno.
 */
create function public.insertar_bloques(
  p_cliente uuid, p_trainer uuid, p_bloques jsonb, p_inicio date, p_termino date,
  p_solicitud bigint, p_pago uuid, p_acompanamiento bigint
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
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
  -- Igual que MAX_COMPANION_DAYS en packages/shared/src/companionship.ts.
  if jsonb_array_length(p_bloques) > 3 then
    raise exception 'El acompañamiento es de máximo 3 días por semana' using errcode = '22023';
  end if;

  delete from public.bloques_acompanamiento b2 where public.reserva_vencida(b2);

  for b in select * from jsonb_array_elements(p_bloques) loop
    v_dia := (b ->> 'dia')::smallint;
    v_hora := (b ->> 'hora')::smallint;
    if not exists (select 1 from public.disponibilidad_trainer where trainer_id = p_trainer and dia = v_dia and hora = v_hora) then
      raise exception 'El trainer no atiende el %', public.describir_bloque(v_dia, v_hora) using errcode = '22023';
    end if;
    begin
      insert into public.bloques_acompanamiento (cliente_id, trainer_id, dia, hora, inicio, termino, solicitud_id, pago_id, acompanamiento_id)
      values (p_cliente, p_trainer, v_dia, v_hora, p_inicio, p_termino, p_solicitud, p_pago, p_acompanamiento);
    exception when exclusion_violation then
      raise exception 'El % ya lo tomó otro alumno. Elige otro horario.', public.describir_bloque(v_dia, v_hora) using errcode = '22023';
    end;
  end loop;
end
$$;

create or replace function public.reservar_bloques(p_cliente uuid, p_trainer uuid, p_bloques jsonb, p_solicitud bigint, p_pago uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_inicio date := public.inicio_acompanamiento(p_cliente);
begin
  perform public.insertar_bloques(p_cliente, p_trainer, p_bloques, v_inicio, public.ultimo_dia('mensual', v_inicio), p_solicitud, p_pago, null);
end
$$;

/** «17 dic 2026», el mismo formato de fecha que la web. */
create function public.fecha_corta(p_fecha date) returns text
language sql immutable set search_path = ''
as $$
  select extract(day from p_fecha)::integer || ' '
    || (array['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'])[extract(month from p_fecha)::integer]
    || ' ' || extract(year from p_fecha)::integer
$$;

/** «Plan mensual · 17 dic 2026 – 16 ene 2027». */
create function public.describir_periodo(p_titulo text, p_inicio date, p_termino date) returns text
language sql immutable set search_path = ''
as $$ select p_titulo || ' · ' || public.fecha_corta(p_inicio) || ' – ' || public.fecha_corta(p_termino) $$;

/** «Plan mensual», para la descripción de los ítems. */
create function public.nombre_plan(p_plan public.plan_membresia) returns text
language sql immutable set search_path = ''
as $$ select 'Plan ' || p_plan::text $$;

-- ---------------------------------------------------------------- Horarios de acompañamiento

/**
 * Bloques publicados por los trainers activos para un mes de acompañamiento (`p_inicio` a fin de mes), con
 * los que ya tomó otro alumno en ese período. `p_cliente` no cuenta como «otro» (sus reservas se reemplazan);
 * es nulo en una inscripción, cuando el cliente aún no existe. Uso interno.
 */
create function public.horarios_periodo(p_inicio date, p_cliente uuid)
returns table (trainer_id uuid, trainer text, dia smallint, hora smallint, tomado boolean, inicio date, termino date)
language sql stable security definer set search_path = ''
as $$
  with periodo as (select p_inicio as inicio, public.ultimo_dia('mensual', p_inicio) as termino)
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

/** Bloques para el próximo mes de acompañamiento del cliente. Uso interno. */
create function public.horarios_para(p_cliente uuid)
returns table (trainer_id uuid, trainer text, dia smallint, hora smallint, tomado boolean, inicio date, termino date)
language sql stable security definer set search_path = ''
as $$ select * from public.horarios_periodo(public.inicio_acompanamiento(p_cliente), p_cliente) $$;

/** El cliente, desde la app. Sus propias reservas no cuentan como tomadas: una nueva elección las reemplaza. */
create or replace function public.horarios_acompanamiento()
returns table (trainer_id uuid, trainer text, dia smallint, hora smallint, tomado boolean, inicio date, termino date)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo los clientes contratan acompañamiento desde la app' using errcode = '42501';
  end if;
  return query select * from public.horarios_para(auth.uid());
end
$$;

/** En la caja, para el cliente que se atiende. */
create function public.horarios_acompanamiento_de(p_cliente uuid)
returns table (trainer_id uuid, trainer text, dia smallint, hora smallint, tomado boolean, inicio date, termino date)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.es_caja() then
    raise exception 'Solo la caja consulta horarios para un cliente' using errcode = '42501';
  end if;
  return query select * from public.horarios_para(p_cliente);
end
$$;

/** En la inscripción: horarios para el mes de acompañamiento incluido, que parte con el plan (`p_inicio`). */
create function public.horarios_alta(p_inicio date)
returns table (trainer_id uuid, trainer text, dia smallint, hora smallint, tomado boolean, inicio date, termino date)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.es_caja() then
    raise exception 'Solo recepción inscribe clientes' using errcode = '42501';
  end if;
  return query select * from public.horarios_periodo(p_inicio, null);
end
$$;

-- ---------------------------------------------------------------- Turno de caja

/** Efectivo que debería haber en el cajón: fondo + ventas en efectivo + ingresos − retiros. */
create function public.efectivo_esperado(p_turno bigint) returns integer
language sql stable security definer set search_path = ''
as $$
  select t.fondo_inicial
    + coalesce((
        select sum(p.monto) from public.venta_pagos p join public.ventas v on v.id = p.venta_id
        where v.turno_id = t.id and v.anulada_en is null and p.forma = 'efectivo'
      ), 0)
    + coalesce((select sum(case m.tipo when 'ingreso' then m.monto else -m.monto end) from public.movimientos_caja m where m.turno_id = t.id), 0)
  from public.turnos_caja t where t.id = p_turno
$$;

/**
 * La caja abierta y quién la abrió. Sin filas si está cerrada. No incluye el efectivo esperado: recepción
 * lo cuenta a ciegas al cerrar.
 */
create function public.caja_abierta()
returns table (id bigint, abierto_por text, abierto_en timestamptz, fondo_inicial integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.es_caja() then
    raise exception 'Solo recepción atiende la caja' using errcode = '42501';
  end if;
  return query
  select t.id, p.nombre, t.abierto_en, t.fondo_inicial
  from public.turnos_caja t join public.perfiles p on p.id = t.abierto_por
  where t.cerrado_en is null;
end
$$;

create function public.abrir_turno(p_fondo integer) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_turno bigint;
begin
  if not public.es_caja() then
    raise exception 'Solo recepción atiende la caja' using errcode = '42501';
  end if;
  if public.turno_abierto() is not null then
    raise exception 'La caja ya está abierta' using errcode = '22023';
  end if;
  if p_fondo is null or p_fondo < 0 then
    raise exception 'Efectivo inicial inválido' using errcode = '22023';
  end if;
  insert into public.turnos_caja (abierto_por, fondo_inicial) values (auth.uid(), p_fondo) returning id into v_turno;
  return v_turno;
end
$$;

create function public.registrar_movimiento_caja(p_tipo public.movimiento_caja, p_monto integer, p_motivo text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_turno bigint := public.turno_abierto();
begin
  if not public.es_caja() then
    raise exception 'Solo recepción atiende la caja' using errcode = '42501';
  end if;
  if v_turno is null then
    raise exception 'Abre la caja primero' using errcode = '22023';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'Monto inválido' using errcode = '22023';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'Indica el motivo' using errcode = '22023';
  end if;
  if p_tipo = 'retiro' and p_monto > public.efectivo_esperado(v_turno) then
    raise exception 'No hay tanto efectivo en la caja' using errcode = '22023';
  end if;
  insert into public.movimientos_caja (turno_id, tipo, monto, motivo, creado_por) values (v_turno, p_tipo, p_monto, btrim(p_motivo), auth.uid());
end
$$;

/**
 * Cierra la caja con el efectivo contado (arqueo ciego): guarda el esperado y lo contado, y no le dice
 * a recepción si cuadra. La diferencia la revisa el admin en Ventas.
 */
create function public.cerrar_turno(p_contado integer, p_notas text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_turno bigint := public.turno_abierto();
begin
  if not public.es_caja() then
    raise exception 'Solo recepción atiende la caja' using errcode = '42501';
  end if;
  if v_turno is null then
    raise exception 'La caja no está abierta' using errcode = '22023';
  end if;
  if p_contado is null or p_contado < 0 then
    raise exception 'Ingresa el efectivo contado' using errcode = '22023';
  end if;
  update public.turnos_caja
  set cerrado_en = now(), cerrado_por = auth.uid(), efectivo_esperado = public.efectivo_esperado(v_turno),
      efectivo_contado = p_contado, notas = nullif(btrim(p_notas), '')
  where id = v_turno;
end
$$;

-- ---------------------------------------------------------------- Venta

/**
 * Registra una venta en una transacción. Uso interno de `registrar_venta` (caja) y
 * `confirmar_transferencia` (admin, sin caja).
 * `p_items`: [{ tipo: 'plan', plan }
 *            | { tipo: 'acompanamiento', trainer, bloques: [{ dia, hora }] }
 *            | { tipo: 'producto', producto, cantidad }]
 * `p_pagos`: [{ forma, monto, recibido?, voucher? }] — deben sumar el total.
 * Los precios salen del catálogo: la caja no fija montos ni descuentos. Renovar el plan cierra el aviso
 * que el cliente haya dejado en la app y libera los horarios que hubiera reservado.
 * Devuelve la venta y, si renovó, hasta cuándo puede entrenar.
 */
create function public.crear_venta(p_cliente uuid, p_items jsonb, p_pagos jsonb, p_boleta text, p_turno bigint)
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
  v_plan public.plan_membresia;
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
      v_plan := (v_item ->> 'plan')::public.plan_membresia;
      select monto into v_precio from public.precios_planes where plan = v_plan;
      if v_precio is null then
        raise exception 'El plan % no tiene precio', v_plan using errcode = '22023';
      end if;
      v_id := public.agregar_membresia(p_cliente, v_plan, v_precio, v_forma, auth.uid());
      select inicio, membresias.vence into v_inicio, v_vence from public.membresias where id = v_id;
      insert into public.venta_items (venta_id, tipo, descripcion, precio_unitario, monto, membresia_id)
      values (v_venta, 'plan', public.describir_periodo(public.nombre_plan(v_plan), v_inicio, v_vence), v_precio, v_precio, v_id);
      v_total := v_total + v_precio;

    when 'acompanamiento' then
      if p_cliente is null then
        raise exception 'Para el acompañamiento elige al cliente' using errcode = '22023';
      end if;
      select monto into v_precio from public.precio_acompanamiento;
      if v_precio is null then
        raise exception 'El acompañamiento no tiene precio' using errcode = '22023';
      end if;
      v_inicio := public.inicio_acompanamiento(p_cliente);
      v_termino := public.ultimo_dia('mensual', v_inicio);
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

/** Venta en el mesón (recepción), en la caja abierta. */
create function public.registrar_venta(p_cliente uuid, p_items jsonb, p_pagos jsonb, p_boleta text)
returns table (venta bigint, vence date)
language plpgsql security definer set search_path = ''
as $$
declare
  v_turno bigint := public.turno_abierto();
begin
  if not public.es_caja() then
    raise exception 'Solo recepción registra ventas' using errcode = '42501';
  end if;
  if v_turno is null then
    raise exception 'Abre la caja antes de vender' using errcode = '22023';
  end if;
  return query select * from public.crear_venta(p_cliente, p_items, p_pagos, p_boleta, v_turno);
end
$$;

/**
 * Lo que pidió el cliente desde la app, como ítems de venta: el plan y, si sus horarios siguen
 * reservados, el acompañamiento. Uso interno.
 */
create function public.items_de_solicitud(p_solicitud public.solicitudes_renovacion) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_array(jsonb_build_object('tipo', 'plan', 'plan', p_solicitud.plan))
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

/** Total de lo que pidió desde la app, con los precios vigentes. */
create function public.monto_solicitud(p_solicitud public.solicitudes_renovacion) returns integer
language sql stable security definer set search_path = ''
as $$
  select (select monto from public.precios_planes where plan = p_solicitud.plan)
    + case when exists (
        select 1 from public.bloques_acompanamiento b where b.solicitud_id = p_solicitud.id and not public.reserva_vencida(b)
      ) then (select monto from public.precio_acompanamiento) else 0 end
$$;

/**
 * El cliente avisó desde la app que transfirió. El admin revisa el banco y, si llegó, lo confirma:
 * queda como venta pagada por transferencia (sin caja: no entra al cajón). Devuelve hasta cuándo
 * puede entrenar.
 */
create function public.confirmar_transferencia(p_cliente uuid) returns date
language plpgsql security definer set search_path = ''
as $$
declare
  v_solicitud public.solicitudes_renovacion;
  v_vence date;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador confirma transferencias' using errcode = '42501';
  end if;
  select * into v_solicitud from public.solicitudes_renovacion
  where cliente_id = p_cliente and atendida_en is null and medio = 'transferencia' for update;
  if not found then
    raise exception 'No hay una transferencia por confirmar' using errcode = '22023';
  end if;
  select c.vence into v_vence from public.crear_venta(
    p_cliente, public.items_de_solicitud(v_solicitud),
    jsonb_build_array(jsonb_build_object('forma', 'transferencia', 'monto', public.monto_solicitud(v_solicitud))),
    null, null
  ) c;
  return v_vence;
end
$$;

/** La transferencia no llegó: se descarta el aviso y se liberan los horarios que había reservado. */
create function public.rechazar_transferencia(p_cliente uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador revisa transferencias' using errcode = '42501';
  end if;
  delete from public.bloques_acompanamiento
  where solicitud_id in (select id from public.solicitudes_renovacion where cliente_id = p_cliente and atendida_en is null);
  delete from public.solicitudes_renovacion where cliente_id = p_cliente and atendida_en is null and medio = 'transferencia';
  if not found then
    raise exception 'No hay una transferencia por revisar' using errcode = '22023';
  end if;
end
$$;

/**
 * El admin anula una venta en el mesón (error al registrar o devolución), con motivo. Deshace lo que
 * entregó: quita la membresía y el acompañamiento (si siguen siendo los últimos del cliente) y repone el
 * stock. Si la venta es del turno abierto, el efectivo deja de contarse en la caja.
 */
create function public.anular_venta(p_venta bigint, p_motivo text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_venta public.ventas;
  v_item public.venta_items;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador anula ventas' using errcode = '42501';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception 'Indica el motivo de la anulación' using errcode = '22023';
  end if;
  select * into v_venta from public.ventas where id = p_venta for update;
  if not found then
    raise exception 'Venta no encontrada' using errcode = '22023';
  end if;
  if v_venta.anulada_en is not null then
    raise exception 'La venta ya está anulada' using errcode = '22023';
  end if;
  if v_venta.canal = 'en_linea' then
    raise exception 'Los pagos en línea se devuelven desde Flow' using errcode = '22023';
  end if;

  for v_item in select * from public.venta_items where venta_id = p_venta loop
    if v_item.membresia_id is not null then
      if exists (
        select 1 from public.membresias m, public.membresias actual
        where actual.id = v_item.membresia_id and m.cliente_id = actual.cliente_id and m.vence > actual.vence
      ) then
        raise exception 'El cliente ya renovó después de esta venta: anula primero la más reciente' using errcode = '22023';
      end if;
      delete from public.membresias where id = v_item.membresia_id;
    end if;
    if v_item.acompanamiento_id is not null then
      if exists (
        select 1 from public.acompanamientos a, public.acompanamientos actual
        where actual.id = v_item.acompanamiento_id and a.cliente_id = actual.cliente_id and a.termino > actual.termino
      ) then
        raise exception 'El cliente ya renovó el acompañamiento después de esta venta: anula primero la más reciente' using errcode = '22023';
      end if;
      delete from public.acompanamientos where id = v_item.acompanamiento_id;
    end if;
    if v_item.producto_id is not null then
      update public.productos set stock = stock + v_item.cantidad where id = v_item.producto_id and stock is not null;
    end if;
  end loop;

  update public.ventas set anulada_en = now(), anulada_por = auth.uid(), motivo_anulacion = btrim(p_motivo) where id = p_venta;
end
$$;

-- ---------------------------------------------------------------- Catálogo (admin)

create function public.guardar_producto(p_producto bigint, p_nombre text, p_codigo text, p_precio integer, p_stock integer, p_activo boolean) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_id bigint;
  v_codigo text := nullif(btrim(p_codigo), '');
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador edita los productos' using errcode = '42501';
  end if;
  if coalesce(btrim(p_nombre), '') = '' then
    raise exception 'Ingresa el nombre del producto' using errcode = '22023';
  end if;
  if p_precio is null or p_precio <= 0 then
    raise exception 'El precio debe ser mayor que cero' using errcode = '22023';
  end if;
  if p_stock < 0 then
    raise exception 'Stock inválido' using errcode = '22023';
  end if;
  if v_codigo is not null and exists (select 1 from public.productos where codigo = v_codigo and id is distinct from p_producto) then
    raise exception 'Ese código de barras ya lo tiene otro producto' using errcode = '22023';
  end if;
  if p_producto is null then
    insert into public.productos (nombre, codigo, precio, stock, activo, actualizado_por)
    values (btrim(p_nombre), v_codigo, p_precio, p_stock, coalesce(p_activo, true), auth.uid())
    returning id into v_id;
  else
    update public.productos
    set nombre = btrim(p_nombre), codigo = v_codigo, precio = p_precio, stock = p_stock, activo = coalesce(p_activo, true),
        actualizado_por = auth.uid(), actualizado_en = now()
    where id = p_producto
    returning id into v_id;
    if v_id is null then
      raise exception 'Producto no encontrado' using errcode = '22023';
    end if;
  end if;
  return v_id;
end
$$;

/** Llegó mercadería: se suman unidades al stock de un producto que lo controla. Devuelve el stock nuevo. */
create function public.reponer_stock(p_producto bigint, p_cantidad integer) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_stock integer;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador repone stock' using errcode = '42501';
  end if;
  if p_cantidad is null or p_cantidad <= 0 then
    raise exception 'Indica cuántas unidades llegaron' using errcode = '22023';
  end if;
  update public.productos set stock = stock + p_cantidad, actualizado_por = auth.uid(), actualizado_en = now()
  where id = p_producto and stock is not null
  returning stock into v_stock;
  if v_stock is null then
    raise exception 'Ese producto no controla stock' using errcode = '22023';
  end if;
  return v_stock;
end
$$;

-- ---------------------------------------------------------------- Pagos en línea y alta como ventas

drop function public.agregar_acompanamiento(uuid, uuid, integer, bigint, uuid);

/** Acompañamiento pagado en línea con los bloques que reservó el pago. Uso interno. */
create function public.agregar_acompanamiento(p_cliente uuid, p_trainer uuid, p_monto integer, p_pago uuid) returns bigint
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
    v_termino := public.ultimo_dia('mensual', v_inicio);
  end if;
  insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino, monto, forma_pago)
  values (p_cliente, p_trainer, 'pagado', v_inicio, v_termino, p_monto, 'en_linea')
  returning id into v_acompanamiento;
  update public.bloques_acompanamiento set acompanamiento_id = v_acompanamiento, pago_id = null where pago_id = p_pago;
  perform public.cambiar_trainer_vigente(p_cliente, p_trainer);
  return v_acompanamiento;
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
    v_membresia := public.agregar_membresia(v_pago.cliente_id, v_pago.plan, v_pago.monto, 'en_linea', v_pago.cliente_id);
    select * into v_m from public.membresias where id = v_membresia;
    insert into public.venta_items (venta_id, tipo, descripcion, precio_unitario, monto, membresia_id)
    values (v_venta, 'plan', public.describir_periodo(public.nombre_plan(v_m.plan), v_m.inicio, v_m.vence), v_m.monto, v_m.monto, v_m.id);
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

/**
 * Alta de un cliente. Es una venta: la hace recepción con la caja abierta y el plan se cobra al precio de
 * la lista (la caja no fija montos). El primer pago queda como venta del turno abierto.
 * El cliente tiene un solo trainer (`p_trainer`): le arma el plan y, si toma el mes de acompañamiento
 * incluido, lo acompaña en los horarios elegidos (`p_bloques`), reservados con las mismas reglas que el
 * pagado (publicados por el trainer, un alumno por bloque). Sin horarios, el cliente no lo quiso y no se crea.
 */
drop function public.registrar_cliente(uuid, uuid, text, text, date, text, text, public.plan_membresia, date, integer, public.forma_pago, uuid, boolean);
create function public.registrar_cliente(
  p_id uuid,
  p_creado_por uuid,
  p_rut text,
  p_nombre text,
  p_fecha_nacimiento date,
  p_telefono text,
  p_correo text,
  p_plan public.plan_membresia,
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
  v_acompanamiento bigint;
  v_fin_acompanamiento date := public.ultimo_dia('mensual', p_inicio);
  v_monto integer;
  v_membresia bigint;
  v_venta bigint;
  v_vence date := public.ultimo_dia(p_plan, p_inicio);
begin
  if not exists (select 1 from public.perfiles where id = p_creado_por and rol = 'recepcion' and activo) then
    raise exception 'Solo recepción inscribe clientes: el alta se cobra en la caja' using errcode = '42501';
  end if;
  if v_turno is null then
    raise exception 'Abre la caja antes de inscribir al cliente' using errcode = '22023';
  end if;
  select monto into v_monto from public.precios_planes where plan = p_plan;
  if v_monto is null then
    raise exception 'El plan % no tiene precio', p_plan using errcode = '22023';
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

  insert into public.perfiles (id, rol, nombre) values (p_id, 'cliente', btrim(p_nombre));
  insert into public.clientes (id, rut, fecha_nacimiento, telefono, correo, consentimiento_en, creado_por)
  values (p_id, public.normalizar_rut(p_rut), p_fecha_nacimiento, nullif(btrim(p_telefono), ''), nullif(btrim(p_correo), ''), now(), p_creado_por);
  insert into public.membresias (cliente_id, plan, inicio, vence, monto, forma_pago, registrado_por)
  values (p_id, p_plan, p_inicio, v_vence, v_monto, p_forma_pago, p_creado_por)
  returning id into v_membresia;
  insert into public.asignaciones (cliente_id, trainer_id, desde) values (p_id, p_trainer, hoy);
  if p_bloques is not null then
    insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino)
    values (p_id, p_trainer, 'incluido', p_inicio, v_fin_acompanamiento)
    returning id into v_acompanamiento;
    perform public.insertar_bloques(p_id, p_trainer, p_bloques, p_inicio, v_fin_acompanamiento, null, null, v_acompanamiento);
  end if;

  insert into public.ventas (cliente_id, canal, cajero, turno_id, total)
  values (p_id, 'caja', p_creado_por, v_turno, v_monto)
  returning id into v_venta;
  insert into public.venta_items (venta_id, tipo, descripcion, precio_unitario, monto, membresia_id)
  values (v_venta, 'plan', public.describir_periodo(public.nombre_plan(p_plan), p_inicio, v_vence), v_monto, v_monto, v_membresia);
  insert into public.venta_pagos (venta_id, forma, monto) values (v_venta, p_forma_pago, v_monto);
end
$$;

revoke execute on function public.registrar_cliente from public, anon, authenticated;
grant execute on function public.registrar_cliente to service_role;

-- ---------------------------------------------------------------- Avisos

/**
 * Como antes, con el monto de lo que pidió. Cada aviso le llega a quien lo resuelve: el que viene a pagar,
 * a recepción (lo atiende en la caja); la transferencia, al admin (la confirma al verla en el banco).
 */
drop function public.mis_avisos();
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
  ver_ficha boolean,
  monto integer
)
language sql stable security definer set search_path = ''
as $$
  select * from (
    select 'renovacion'::text, s.cliente_id, p.nombre, s.creada_en, s.plan, s.medio, t.nombre, null::text,
      coalesce((
        select jsonb_agg(jsonb_build_object('dia', b.dia, 'hora', b.hora) order by b.dia, b.hora)
        from public.bloques_acompanamiento b where b.solicitud_id = s.id and not public.reserva_vencida(b)
      ), '[]'),
      true,
      public.monto_solicitud(s)
    from public.solicitudes_renovacion s
    join public.perfiles p on p.id = s.cliente_id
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

-- ---------------------------------------------------------------- Lo que reemplaza la venta

drop function public.renovar_membresia(uuid, public.plan_membresia, integer, public.forma_pago, integer);
drop function public.corregir_membresia(bigint, public.plan_membresia, date, integer, public.forma_pago);

-- ---------------------------------------------------------------- Permisos

revoke execute on function
  public.cambiar_trainer_vigente, public.insertar_bloques, public.agregar_acompanamiento, public.horarios_para, public.horarios_periodo,
  public.fecha_corta, public.describir_periodo, public.nombre_plan, public.efectivo_esperado, public.crear_venta,
  public.items_de_solicitud, public.monto_solicitud
  from public, anon, authenticated;

revoke execute on function
  public.es_caja, public.turno_abierto, public.puede_ver_venta, public.horarios_acompanamiento_de, public.horarios_alta, public.caja_abierta,
  public.abrir_turno, public.registrar_movimiento_caja, public.cerrar_turno, public.registrar_venta, public.anular_venta,
  public.confirmar_transferencia, public.rechazar_transferencia, public.guardar_producto, public.reponer_stock, public.mis_avisos
  from public, anon;
grant execute on function
  public.es_caja, public.turno_abierto, public.puede_ver_venta, public.horarios_acompanamiento_de, public.horarios_alta, public.caja_abierta,
  public.abrir_turno, public.registrar_movimiento_caja, public.cerrar_turno, public.registrar_venta, public.anular_venta,
  public.confirmar_transferencia, public.rechazar_transferencia, public.guardar_producto, public.reponer_stock, public.mis_avisos
  to authenticated;
