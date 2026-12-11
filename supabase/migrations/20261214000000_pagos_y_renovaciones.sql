-- Pagos y renovaciones: precios por plan, forma de pago de cada membresía, solicitudes de renovación
-- desde la app (transferencia o pago en el gimnasio) y pago en línea con Flow.

create type public.forma_pago as enum ('efectivo', 'transferencia', 'debito', 'credito', 'en_linea');
/** Cómo avisa el cliente desde la app que va a pagar fuera de línea. */
create type public.medio_solicitud as enum ('transferencia', 'en_gimnasio');
create type public.estado_pago_en_linea as enum ('pendiente', 'pagado', 'rechazado', 'anulado');

-- Las membresías registradas antes de esta migración quedan sin forma de pago.
alter table public.membresias add column forma_pago public.forma_pago;

/** Precio vigente de cada plan; lo fija el administrador y se usa en la app y al renovar. */
create table public.precios_planes (
  plan public.plan_membresia primary key,
  monto integer not null check (monto > 0),
  actualizado_por uuid not null references public.perfiles (id),
  actualizado_en timestamptz not null default now()
);

/** Cuenta a la que los clientes transfieren. Una sola fila. */
create table public.datos_transferencia (
  id boolean primary key default true check (id),
  banco text not null check (length(btrim(banco)) > 0),
  tipo_cuenta text not null check (length(btrim(tipo_cuenta)) > 0),
  numero_cuenta text not null check (length(btrim(numero_cuenta)) > 0),
  titular text not null check (length(btrim(titular)) > 0),
  rut_titular text not null check (rut_titular = public.normalizar_rut(rut_titular)),
  correo text not null check (correo ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  actualizado_por uuid not null references public.perfiles (id),
  actualizado_en timestamptz not null default now()
);

/** El cliente avisa desde la app que va a renovar pagando por transferencia o en el gimnasio. */
create table public.solicitudes_renovacion (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  plan public.plan_membresia not null,
  medio public.medio_solicitud not null,
  creada_en timestamptz not null default now(),
  -- Se cierra al registrar la renovación (en la web o por un pago en línea).
  atendida_en timestamptz,
  membresia_id bigint references public.membresias (id)
);
-- Una sola solicitud abierta por cliente: una nueva reemplaza a la anterior.
create unique index solicitud_abierta on public.solicitudes_renovacion (cliente_id) where atendida_en is null;

/** Pago en línea con Flow. `id` es la orden del comercio (commerceOrder). */
create table public.pagos_en_linea (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  plan public.plan_membresia not null,
  monto integer not null check (monto > 0),
  estado public.estado_pago_en_linea not null default 'pendiente',
  token text unique,
  orden_flow bigint,
  creado_en timestamptz not null default now(),
  confirmado_en timestamptz,
  membresia_id bigint references public.membresias (id),
  check ((estado = 'pagado') = (membresia_id is not null))
);
create index pagos_en_linea_cliente on public.pagos_en_linea (cliente_id, creado_en desc);

alter table public.precios_planes enable row level security;
alter table public.datos_transferencia enable row level security;
alter table public.solicitudes_renovacion enable row level security;
alter table public.pagos_en_linea enable row level security;

-- Precios y cuenta de transferencia los ve cualquier usuario con sesión (la app los muestra al renovar).
create policy "precios visibles" on public.precios_planes for select to authenticated using (true);
create policy "datos de transferencia visibles" on public.datos_transferencia for select to authenticated using (true);
create policy "solicitudes visibles" on public.solicitudes_renovacion
  for select to authenticated using (public.puede_ver_cliente(cliente_id));
create policy "pagos en línea visibles" on public.pagos_en_linea
  for select to authenticated using (public.puede_ver_cliente(cliente_id));

revoke all on public.precios_planes, public.datos_transferencia, public.solicitudes_renovacion, public.pagos_en_linea from anon, authenticated;
grant select on public.precios_planes, public.datos_transferencia, public.solicitudes_renovacion, public.pagos_en_linea to authenticated;

-- ---------------------------------------------------------------- Renovación

/** Inicio de una renovación: el día siguiente al vencimiento vigente para no perder días; si ya venció, hoy. */
create function public.inicio_renovacion(p_cliente uuid) returns date
language sql stable security definer set search_path = ''
as $$
  select greatest(public.hoy_chile(), coalesce(max(vence) + 1, public.hoy_chile()))
  from public.membresias where cliente_id = p_cliente
$$;

/** Registra la membresía renovada y cierra la solicitud abierta del cliente. Uso interno. */
create function public.agregar_membresia(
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
  update public.solicitudes_renovacion
  set atendida_en = now(), membresia_id = v_membresia
  where cliente_id = p_cliente and atendida_en is null;
  return v_membresia;
end
$$;

drop function public.renovar_membresia(uuid, public.plan_membresia, integer);

/** Renovación pagada en el gimnasio o por transferencia (solo admin). Devuelve el nuevo vencimiento. */
create function public.renovar_membresia(p_cliente uuid, p_plan public.plan_membresia, p_monto integer, p_forma_pago public.forma_pago) returns date
language plpgsql security definer set search_path = ''
as $$
declare
  v_membresia bigint;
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
  if p_monto is null or p_monto < 0 then
    raise exception 'Monto inválido' using errcode = '22023';
  end if;
  v_membresia := public.agregar_membresia(p_cliente, p_plan, p_monto, p_forma_pago, auth.uid());
  return (select vence from public.membresias where id = v_membresia);
end
$$;

-- ---------------------------------------------------------------- Configuración (admin)

create function public.guardar_precio_plan(p_plan public.plan_membresia, p_monto integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar los precios' using errcode = '42501';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El precio debe ser mayor que cero' using errcode = '22023';
  end if;
  insert into public.precios_planes (plan, monto, actualizado_por) values (p_plan, p_monto, auth.uid())
  on conflict (plan) do update set monto = excluded.monto, actualizado_por = excluded.actualizado_por, actualizado_en = now();
end
$$;

create function public.guardar_datos_transferencia(
  p_banco text,
  p_tipo_cuenta text,
  p_numero_cuenta text,
  p_titular text,
  p_rut_titular text,
  p_correo text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_rut text := public.normalizar_rut(p_rut_titular);
  v_correo text := lower(btrim(p_correo));
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar los datos de transferencia' using errcode = '42501';
  end if;
  if v_rut is null then
    raise exception 'RUT del titular inválido' using errcode = '22023';
  end if;
  if v_correo is null or v_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Correo inválido' using errcode = '22023';
  end if;
  if coalesce(btrim(p_banco), '') = '' or coalesce(btrim(p_tipo_cuenta), '') = '' or coalesce(btrim(p_numero_cuenta), '') = '' or coalesce(btrim(p_titular), '') = '' then
    raise exception 'Completa banco, tipo de cuenta, número y titular' using errcode = '22023';
  end if;
  insert into public.datos_transferencia (banco, tipo_cuenta, numero_cuenta, titular, rut_titular, correo, actualizado_por)
  values (btrim(p_banco), btrim(p_tipo_cuenta), btrim(p_numero_cuenta), btrim(p_titular), v_rut, v_correo, auth.uid())
  on conflict (id) do update set
    banco = excluded.banco, tipo_cuenta = excluded.tipo_cuenta, numero_cuenta = excluded.numero_cuenta,
    titular = excluded.titular, rut_titular = excluded.rut_titular, correo = excluded.correo,
    actualizado_por = excluded.actualizado_por, actualizado_en = now();
end
$$;

-- ---------------------------------------------------------------- Desde la app (cliente)

/** El cliente avisa que renovará pagando por transferencia o en el gimnasio. Reemplaza su solicitud abierta. */
create function public.solicitar_renovacion(p_plan public.plan_membresia, p_medio public.medio_solicitud) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo los clientes solicitan renovaciones desde la app' using errcode = '42501';
  end if;
  delete from public.solicitudes_renovacion where cliente_id = auth.uid() and atendida_en is null;
  insert into public.solicitudes_renovacion (cliente_id, plan, medio) values (auth.uid(), p_plan, p_medio);
end
$$;

/** Orden de pago en línea del cliente con el precio vigente del plan. La usa `pagar-membresia`. */
create function public.iniciar_pago_en_linea(p_plan public.plan_membresia) returns table (pago uuid, monto integer, correo text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_monto integer;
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
  select c.correo into v_correo from public.clientes c where c.id = auth.uid();
  if v_correo is null then
    raise exception 'Registra tu correo en tu perfil para pagar en línea' using errcode = '22023';
  end if;
  insert into public.pagos_en_linea (cliente_id, plan, monto) values (auth.uid(), p_plan, v_monto) returning id into v_pago;
  return query select v_pago, v_monto, v_correo;
end
$$;

-- ---------------------------------------------------------------- Flow (solo servidor)

/** Guarda el token y la orden que Flow asignó al crear el pago. */
create function public.asignar_token_pago(p_pago uuid, p_token text, p_orden_flow bigint) returns void
language sql security definer set search_path = ''
as $$ update public.pagos_en_linea set token = p_token, orden_flow = p_orden_flow where id = p_pago and estado = 'pendiente' $$;

/**
 * Aplica el estado que informa Flow (1 pendiente, 2 pagada, 3 rechazada, 4 anulada). Es idempotente:
 * Flow avisa por la confirmación y por el retorno, y solo el primer aviso de pago crea la membresía.
 * Devuelve el estado resultante.
 */
create function public.confirmar_pago_en_linea(p_token text, p_estado_flow integer, p_monto integer) returns public.estado_pago_en_linea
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
    if p_monto <> v_pago.monto then
      raise exception 'El monto pagado no coincide con la orden' using errcode = '22023';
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
  return v_final;
end
$$;

-- ---------------------------------------------------------------- Alta con forma de pago

drop function public.registrar_cliente(uuid, uuid, text, text, date, text, text, public.plan_membresia, date, integer, uuid, boolean);

/** Igual que antes, y la primera membresía guarda cómo se pagó. La llama solo `crear-cliente`. */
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
  p_monto integer,
  p_forma_pago public.forma_pago,
  p_trainer uuid,
  p_consentimiento boolean
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  rol_creador public.rol;
  hoy date := public.hoy_chile();
begin
  select rol into rol_creador from public.perfiles where id = p_creado_por and activo;
  if rol_creador is null or rol_creador = 'cliente' then
    raise exception 'Solo el personal del gimnasio puede crear clientes' using errcode = '42501';
  end if;
  if rol_creador = 'trainer' and p_trainer <> p_creado_por then
    raise exception 'Un trainer solo puede asignarse clientes a sí mismo' using errcode = '42501';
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
  values (p_id, p_plan, p_inicio, public.ultimo_dia(p_plan, p_inicio), p_monto, p_forma_pago, p_creado_por);
  insert into public.asignaciones (cliente_id, trainer_id, desde) values (p_id, p_trainer, hoy);
  insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino)
  values (p_id, p_trainer, 'incluido', hoy, public.ultimo_dia('mensual', hoy));
end
$$;

-- ---------------------------------------------------------------- Permisos

revoke execute on function
  public.inicio_renovacion, public.agregar_membresia, public.asignar_token_pago, public.confirmar_pago_en_linea, public.registrar_cliente
  from public, anon, authenticated;
grant execute on function public.asignar_token_pago, public.confirmar_pago_en_linea, public.registrar_cliente to service_role;

revoke execute on function
  public.renovar_membresia, public.guardar_precio_plan, public.guardar_datos_transferencia, public.solicitar_renovacion, public.iniciar_pago_en_linea
  from public, anon;
grant execute on function
  public.renovar_membresia, public.guardar_precio_plan, public.guardar_datos_transferencia, public.solicitar_renovacion, public.iniciar_pago_en_linea
  to authenticated;
