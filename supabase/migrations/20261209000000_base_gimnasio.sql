-- Fase 1: personas, roles, clientes con RUT, membresías, asignación de trainer y acompañamiento.
-- Toda escritura pasa por funciones que validan las reglas del negocio; las tablas solo se leen con RLS.

-- ---------------------------------------------------------------- Tipos

create type public.rol as enum ('admin', 'trainer', 'cliente');
create type public.plan_membresia as enum ('mensual', 'semestral', 'anual');
create type public.tipo_acompanamiento as enum ('incluido', 'pagado');

-- ---------------------------------------------------------------- Utilidades

/** Fecha actual en Chile: los vencimientos se cuentan en días del gimnasio, no en UTC. */
create function public.hoy_chile() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'America/Santiago')::date $$;

/**
 * RUT normalizado («12345678-5», dígito verificador en mayúscula) o null si es inválido.
 * Acepta puntos, guion y espacios. Es la validación que manda: la web y la app solo la adelantan.
 */
create function public.normalizar_rut(entrada text) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  limpio text := upper(regexp_replace(coalesce(entrada, ''), '[^0-9kK]', '', 'g'));
  cuerpo text;
  dv text;
  suma integer := 0;
  factor integer := 2;
  resto integer;
  esperado text;
begin
  if length(limpio) < 2 then
    return null;
  end if;
  cuerpo := ltrim(left(limpio, length(limpio) - 1), '0');
  dv := right(limpio, 1);
  if cuerpo !~ '^[0-9]{1,8}$' then
    return null;
  end if;
  for i in reverse length(cuerpo)..1 loop
    suma := suma + substr(cuerpo, i, 1)::integer * factor;
    factor := case when factor = 7 then 2 else factor + 1 end;
  end loop;
  resto := 11 - (suma % 11);
  esperado := case resto when 11 then '0' when 10 then 'K' else resto::text end;
  if dv <> esperado then
    return null;
  end if;
  return cuerpo || '-' || dv;
end
$$;

/** Último día vigente de una membresía que parte en `inicio`. */
create function public.ultimo_dia(plan public.plan_membresia, inicio date) returns date
language sql immutable set search_path = ''
as $$
  select (inicio + case plan
    when 'mensual' then interval '1 month'
    when 'semestral' then interval '6 months'
    when 'anual' then interval '1 year'
  end - interval '1 day')::date
$$;

-- ---------------------------------------------------------------- Tablas

create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  rol public.rol not null,
  nombre text not null check (length(btrim(nombre)) > 0),
  activo boolean not null default true,
  -- Clave temporal entregada por el gimnasio: se pide cambiarla al entrar.
  debe_cambiar_clave boolean not null default true,
  creado_en timestamptz not null default now()
);

create table public.clientes (
  id uuid primary key references public.perfiles (id) on delete cascade,
  rut text not null unique check (rut = public.normalizar_rut(rut)),
  fecha_nacimiento date,
  telefono text,
  correo text,
  -- Consentimiento explícito para tratar datos de salud (peso, grasa, lesiones, molestias).
  consentimiento_en timestamptz not null,
  creado_por uuid not null references public.perfiles (id)
);

create table public.membresias (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  plan public.plan_membresia not null,
  inicio date not null,
  -- Último día vigente (incluido).
  vence date not null,
  monto integer not null check (monto >= 0),
  registrado_por uuid not null references public.perfiles (id),
  registrado_en timestamptz not null default now(),
  check (vence = public.ultimo_dia(plan, inicio))
);
create index membresias_cliente on public.membresias (cliente_id, vence desc);

create table public.asignaciones (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  trainer_id uuid not null references public.perfiles (id),
  desde date not null,
  hasta date,
  check (hasta is null or hasta >= desde)
);
-- Un solo trainer vigente por cliente.
create unique index asignacion_vigente on public.asignaciones (cliente_id) where hasta is null;
create index asignaciones_trainer on public.asignaciones (trainer_id) where hasta is null;

create table public.acompanamientos (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  trainer_id uuid not null references public.perfiles (id),
  tipo public.tipo_acompanamiento not null,
  inicio date not null,
  termino date not null,
  monto integer check (monto >= 0),
  check (termino >= inicio),
  check ((tipo = 'incluido') = (monto is null))
);
create index acompanamientos_cliente on public.acompanamientos (cliente_id, termino desc);

-- ---------------------------------------------------------------- Permisos de lectura (RLS)

create function public.mi_rol() returns public.rol
language sql stable security definer set search_path = ''
as $$ select rol from public.perfiles where id = auth.uid() and activo $$;

create function public.es_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.mi_rol() = 'admin', false) $$;

/** El usuario actual es el trainer vigente del cliente. */
create function public.es_trainer_de(cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.mi_rol() = 'trainer', false) and exists (
    select 1 from public.asignaciones a
    where a.cliente_id = cliente and a.trainer_id = auth.uid() and a.hasta is null
  )
$$;

/** Personal que puede gestionar al cliente: administrador o su trainer vigente. */
create function public.puede_gestionar(cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select public.es_admin() or public.es_trainer_de(cliente) $$;

create function public.puede_ver_cliente(cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select cliente = auth.uid() or public.puede_gestionar(cliente) $$;

alter table public.perfiles enable row level security;
alter table public.clientes enable row level security;
alter table public.membresias enable row level security;
alter table public.asignaciones enable row level security;
alter table public.acompanamientos enable row level security;

create policy "perfil propio, de sus alumnos o todos para admin" on public.perfiles
  for select to authenticated
  using (id = auth.uid() or public.puede_gestionar(id));

-- El trainer necesita el nombre del personal asignado a sus alumnos (historial de asignaciones).
create policy "personal visible para el personal" on public.perfiles
  for select to authenticated
  using (rol in ('admin', 'trainer') and public.mi_rol() in ('admin', 'trainer'));

create policy "cliente visible" on public.clientes
  for select to authenticated using (public.puede_ver_cliente(id));
create policy "membresías visibles" on public.membresias
  for select to authenticated using (public.puede_ver_cliente(cliente_id));
create policy "asignaciones visibles" on public.asignaciones
  for select to authenticated using (public.puede_ver_cliente(cliente_id));
create policy "acompañamientos visibles" on public.acompanamientos
  for select to authenticated using (public.puede_ver_cliente(cliente_id));

-- Solo lectura desde la API: las escrituras van por las funciones de abajo.
revoke all on public.perfiles, public.clientes, public.membresias, public.asignaciones, public.acompanamientos from anon, authenticated;
grant select on public.perfiles, public.clientes, public.membresias, public.asignaciones, public.acompanamientos to authenticated;

/** Listado de clientes con trainer vigente y última membresía; respeta el RLS de quien consulta. */
create view public.vista_clientes with (security_invoker = true) as
select
  c.id,
  p.nombre,
  c.rut,
  p.activo,
  a.trainer_id,
  t.nombre as trainer_nombre,
  m.plan,
  m.vence
from public.clientes c
join public.perfiles p on p.id = c.id
left join public.asignaciones a on a.cliente_id = c.id and a.hasta is null
left join public.perfiles t on t.id = a.trainer_id
left join lateral (
  select plan, vence from public.membresias where cliente_id = c.id order by vence desc limit 1
) m on true;

revoke all on public.vista_clientes from anon, authenticated;
grant select on public.vista_clientes to authenticated;

-- ---------------------------------------------------------------- Escrituras con reglas del negocio

/**
 * Alta completa de un cliente, en una transacción. La llama solo la función `crear-cliente`
 * (servidor) después de crear el usuario de acceso. Reglas:
 * - Lo crea un admin (asigna a cualquier trainer) o un trainer (se asigna a sí mismo).
 * - Requiere consentimiento de datos de salud.
 * - Crea la membresía, la asignación y el primer mes de acompañamiento incluido.
 */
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

  insert into public.perfiles (id, rol, nombre) values (p_id, 'cliente', btrim(p_nombre));
  insert into public.clientes (id, rut, fecha_nacimiento, telefono, correo, consentimiento_en, creado_por)
  values (p_id, public.normalizar_rut(p_rut), p_fecha_nacimiento, nullif(btrim(p_telefono), ''), nullif(btrim(p_correo), ''), now(), p_creado_por);
  insert into public.membresias (cliente_id, plan, inicio, vence, monto, registrado_por)
  values (p_id, p_plan, p_inicio, public.ultimo_dia(p_plan, p_inicio), p_monto, p_creado_por);
  insert into public.asignaciones (cliente_id, trainer_id, desde) values (p_id, p_trainer, hoy);
  insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino)
  values (p_id, p_trainer, 'incluido', hoy, public.ultimo_dia('mensual', hoy));
end
$$;

/** Alta de personal (admin o trainer). La llama solo la función `crear-personal`. */
create function public.registrar_personal(p_id uuid, p_creado_por uuid, p_nombre text, p_rol public.rol) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.perfiles where id = p_creado_por and rol = 'admin' and activo) then
    raise exception 'Solo un administrador puede crear personal' using errcode = '42501';
  end if;
  if p_rol = 'cliente' then
    raise exception 'Los clientes se crean con su RUT' using errcode = '22023';
  end if;
  insert into public.perfiles (id, rol, nombre) values (p_id, p_rol, btrim(p_nombre));
end
$$;

/**
 * Renovación (solo admin). Si renueva antes de vencer, la nueva membresía parte el día siguiente
 * al vencimiento actual para no perder días; si ya venció, parte hoy.
 */
create function public.renovar_membresia(p_cliente uuid, p_plan public.plan_membresia, p_monto integer) returns date
language plpgsql security definer set search_path = ''
as $$
declare
  inicio date;
  nuevo_vence date;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede registrar renovaciones' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clientes where id = p_cliente) then
    raise exception 'Cliente no encontrado' using errcode = '22023';
  end if;
  select greatest(public.hoy_chile(), coalesce(max(vence) + 1, public.hoy_chile()))
    into inicio from public.membresias where cliente_id = p_cliente;
  nuevo_vence := public.ultimo_dia(p_plan, inicio);
  insert into public.membresias (cliente_id, plan, inicio, vence, monto, registrado_por)
  values (p_cliente, p_plan, inicio, nuevo_vence, p_monto, auth.uid());
  return nuevo_vence;
end
$$;

/** Cambio de trainer (solo admin): cierra la asignación vigente y abre la nueva desde hoy. */
create function public.reasignar_trainer(p_cliente uuid, p_trainer uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  hoy date := public.hoy_chile();
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar el trainer' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfiles where id = p_trainer and rol = 'trainer' and activo) then
    raise exception 'El trainer no existe o no está activo' using errcode = '22023';
  end if;
  if exists (select 1 from public.asignaciones where cliente_id = p_cliente and hasta is null and trainer_id = p_trainer) then
    return;
  end if;
  update public.asignaciones set hasta = hoy where cliente_id = p_cliente and hasta is null;
  insert into public.asignaciones (cliente_id, trainer_id, desde) values (p_cliente, p_trainer, hoy);
end
$$;

/** El usuario cambió su clave temporal por una propia. */
create function public.marcar_clave_cambiada() returns void
language sql security definer set search_path = ''
as $$ update public.perfiles set debe_cambiar_clave = false where id = auth.uid() $$;

-- Las funciones de alta solo se ejecutan desde el servidor (Edge Functions con clave secreta).
revoke execute on function public.registrar_cliente, public.registrar_personal from public, anon, authenticated;
grant execute on function public.registrar_cliente, public.registrar_personal to service_role;

revoke execute on function public.renovar_membresia, public.reasignar_trainer, public.marcar_clave_cambiada from public, anon;
grant execute on function public.renovar_membresia, public.reasignar_trainer, public.marcar_clave_cambiada to authenticated;

revoke execute on function public.mi_rol, public.es_admin, public.es_trainer_de, public.puede_gestionar, public.puede_ver_cliente from public, anon;
grant execute on function public.mi_rol, public.es_admin, public.es_trainer_de, public.puede_gestionar, public.puede_ver_cliente to authenticated;
