-- Datos de demostración para el entorno local (`supabase db reset`). Todo es ficticio.
-- Las fechas son relativas a hoy, así que el demo se ve vigente cada vez que se carga.
--
-- Cuentas (clave de todas: fitcore2026, solo para el entorno local):
--   Administrador: admin@fitcore.local
--   Recepción:     recepcion@fitcore.local (caja del mesón)
--   Trainers:      camila@, matias@, valentina@, diego@, francisca@fitcore.local
--   Clientes:      entran a la app con su RUT (ver la tabla `alumnos` más abajo).

-- ---------------------------------------------------------------- Utilidades del seed

/** RUT normalizado («12345678-5») con su dígito verificador. */
create function pg_temp.rut(cuerpo integer) returns text
language plpgsql immutable
as $$
declare
  suma integer := 0;
  factor integer := 2;
  resto integer;
  n integer := cuerpo;
begin
  while n > 0 loop
    suma := suma + (n % 10) * factor;
    n := n / 10;
    factor := case when factor = 7 then 2 else factor + 1 end;
  end loop;
  resto := 11 - suma % 11;
  return cuerpo || '-' || case resto when 11 then '0' when 10 then 'K' else resto::text end;
end
$$;

/** Usuario de Supabase Auth con correo confirmado y la clave del demo. */
create function pg_temp.usuario(p_id uuid, p_correo text) returns void
language sql
as $$
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_correo,
    extensions.crypt('fitcore2026', extensions.gen_salt('bf')), now(),
    '{"provider": "email", "providers": ["email"]}', '{"email_verified": true}', now(), now(),
    '', '', '', '', '', '', '', ''
  );
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (p_id::text, p_id, jsonb_build_object('sub', p_id::text, 'email', p_correo, 'email_verified', true), 'email', now(), now(), now());
$$;

/** Mediodía en Chile de una fecha, para los registros hechos en el gimnasio. */
create function pg_temp.mediodia(p_fecha date) returns timestamptz
language sql immutable
as $$ select (p_fecha + time '12:00') at time zone 'America/Santiago' $$;

create function pg_temp.trainer(n integer) returns uuid
language sql immutable
as $$ select ('10000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;

create function pg_temp.alumno(n integer) returns uuid
language sql immutable
as $$ select ('20000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;

/**
 * Venta de un ítem (plan, acompañamiento o producto) pagada con una sola forma. En línea no tiene cajero;
 * en el mesón la registra recepción. Devuelve la venta.
 */
create function pg_temp.venta(
  p_cliente uuid, p_tipo public.item_venta, p_descripcion text, p_monto integer, p_forma public.forma_pago,
  p_fecha timestamptz, p_membresia bigint, p_acompanamiento bigint, p_producto bigint, p_cantidad integer, p_turno bigint
) returns bigint
language plpgsql
as $$
declare
  v_venta bigint;
  v_en_linea boolean := p_forma = 'en_linea';
begin
  insert into public.ventas (cliente_id, canal, cajero, turno_id, total, boleta, creada_en)
  values (
    p_cliente,
    (case when v_en_linea then 'en_linea' else 'caja' end)::public.canal_venta,
    case when v_en_linea then null else '30000000-0000-4000-8000-000000000001'::uuid end,
    p_turno, p_monto,
    case when p_forma in ('efectivo', 'transferencia') then (4000 + floor(random() * 500))::integer::text end,
    p_fecha
  )
  returning id into v_venta;
  insert into public.venta_items (venta_id, tipo, descripcion, cantidad, precio_unitario, monto, membresia_id, acompanamiento_id, producto_id)
  values (v_venta, p_tipo, p_descripcion, p_cantidad, p_monto / p_cantidad, p_monto, p_membresia, p_acompanamiento, p_producto);
  insert into public.venta_pagos (venta_id, forma, monto, recibido, voucher)
  values (
    v_venta, p_forma, p_monto,
    case when p_forma = 'efectivo' then ceil(p_monto / 10000.0) * 10000 end,
    case when p_forma in ('debito', 'credito') then lpad((100000 + floor(random() * 899999))::text, 6, '0') end
  );
  return v_venta;
end
$$;

/**
 * Membresías consecutivas desde el alta, una por plan de la lista, con el precio vigente. Cada una con su
 * venta; las renovaciones se pagan dos días antes de que partan.
 */
create function pg_temp.membresias(p_cliente uuid, p_alta date, p_planes text[], p_formas public.forma_pago[]) returns void
language plpgsql
as $$
declare
  v_inicio date := p_alta;
  v_vence date;
  v_fecha timestamptz;
  v_plan public.planes_venta;
  v_id bigint;
  i integer;
begin
  for i in 1 .. array_length(p_planes, 1) loop
    select * into strict v_plan from public.planes_venta where nombre = p_planes[i];
    v_vence := public.ultimo_dia(v_plan.meses, v_inicio);
    v_fecha := pg_temp.mediodia(case when i = 1 then v_inicio else v_inicio - 2 end);
    insert into public.membresias (cliente_id, plan_id, plan_nombre, meses, inicio, vence, monto, forma_pago, registrado_por, registrado_en)
    values (
      p_cliente, v_plan.id, v_plan.nombre, v_plan.meses, v_inicio, v_vence, v_plan.precio, p_formas[i],
      case when p_formas[i] = 'en_linea' then p_cliente else '30000000-0000-4000-8000-000000000001'::uuid end,
      v_fecha
    )
    returning id into v_id;
    perform pg_temp.venta(
      p_cliente, 'plan', public.describir_periodo(public.nombre_plan(v_plan.nombre), v_inicio, v_vence),
      v_plan.precio, p_formas[i], v_fecha, v_id, null, null, 1, null
    );
    v_inicio := v_vence + 1;
  end loop;
end
$$;

-- ---------------------------------------------------------------- Personal

select pg_temp.usuario('00000000-0000-4000-8000-000000000001', 'admin@fitcore.local');
insert into public.perfiles (id, rol, nombre, debe_cambiar_clave, telefono)
values ('00000000-0000-4000-8000-000000000001', 'admin', 'Administrador Demo', false, '+56922223333');

select pg_temp.usuario('30000000-0000-4000-8000-000000000001', 'recepcion@fitcore.local');
insert into public.perfiles (id, rol, nombre, debe_cambiar_clave, telefono)
values ('30000000-0000-4000-8000-000000000001', 'recepcion', 'Daniela Pino', false, '+56933334444');

create temporary table trainers (n integer, nombre text, correo text, telefono text, disponibilidad jsonb);
insert into trainers values
  (1, 'Camila Rojas', 'camila@fitcore.local', '+56987654321',
     '[[1,18],[1,19],[3,18],[3,19],[5,18],[5,19],[2,7],[2,8],[4,7],[4,8]]'),
  (2, 'Matías Fuentes', 'matias@fitcore.local', '+56981112233',
     '[[1,7],[1,8],[1,9],[2,7],[2,8],[2,9],[3,7],[3,8],[3,9],[4,7],[4,8],[4,9],[5,7],[5,8],[5,9]]'),
  (3, 'Valentina Soto', 'valentina@fitcore.local', '+56982223344', '[[1,12],[1,13],[3,12],[3,13],[5,12],[5,13],[6,10],[6,11]]'),
  (4, 'Diego Herrera', 'diego@fitcore.local', '+56983334455', '[[2,19],[2,20],[2,21],[4,19],[4,20],[4,21]]'),
  (5, 'Francisca Muñoz', 'francisca@fitcore.local', '+56984445566',
     '[[1,17],[1,18],[2,17],[2,18],[3,17],[3,18],[4,17],[4,18],[5,17],[5,18]]');

select pg_temp.usuario(pg_temp.trainer(n), correo) from trainers;
insert into public.perfiles (id, rol, nombre, debe_cambiar_clave, telefono)
select pg_temp.trainer(n), 'trainer', nombre, false, telefono from trainers;
insert into public.disponibilidad_trainer (trainer_id, dia, hora)
select pg_temp.trainer(n), (b ->> 0)::smallint, (b ->> 1)::smallint from trainers, jsonb_array_elements(disponibilidad) b;

-- ---------------------------------------------------------------- Precios y cuenta

-- Los planes de venta (Mensual a la venta; Semestral y Anual retirados) los crea la migración.
insert into public.precio_acompanamiento (monto, actualizado_por) values (40000, '00000000-0000-4000-8000-000000000001');
insert into public.datos_transferencia (banco, tipo_cuenta, numero_cuenta, titular, rut_titular, correo, actualizado_por)
values ('Banco de Chile', 'Cuenta corriente', '00-123-45678-09', 'FitCore SpA', pg_temp.rut(76543210), 'pagos@fitcore.cl', '00000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------- Alumnos

/**
 * `alta`: días desde hoy (negativo = pasado). `planes`/`formas`: membresías desde el alta.
 * `trainer_inicial`: si cambió de trainer, el que tuvo los primeros dos meses.
 */
create temporary table alumnos (
  n integer, nombre text, rut_cuerpo integer, nacimiento date, telefono text, correo text,
  trainer integer, trainer_inicial integer, alta date,
  planes text[], formas public.forma_pago[]
);
insert into alumnos values
  (1, 'Tomás Araya Pérez', 18234567, '1994-03-12', '+56911112222', 'tomas.araya@correo.cl', 1, null,
     (public.hoy_chile() + 21 - interval '5 months')::date, '{Mensual,Mensual,Mensual,Mensual,Mensual}', '{efectivo,debito,debito,transferencia,debito}'),
  (2, 'Javiera Contreras Lagos', 19345678, '1997-08-02', '+56922223344', 'javiera.contreras@correo.cl', 1, null,
     (public.hoy_chile() + 96 - interval '7 months')::date, '{Mensual,Semestral}', '{transferencia,credito}'),
  (3, 'Benjamín Rojas Díaz', 17456789, '1990-11-21', '+56933334455', 'benjamin.rojas@correo.cl', 2, null,
     (public.hoy_chile() + 201 - interval '12 months')::date, '{Anual}', '{transferencia}'),
  (4, 'Catalina Muñoz Vera', 20567890, '2000-01-15', '+56944445566', 'catalina.munoz@correo.cl', 2, null,
     (public.hoy_chile() + 4 - interval '3 months')::date, '{Mensual,Mensual,Mensual}', '{efectivo,transferencia,transferencia}'),
  (5, 'Sebastián Torres Silva', 16678901, '1986-06-30', '+56955556677', 'sebastian.torres@correo.cl', 3, 1,
     (public.hoy_chile() - 11 - interval '7 months')::date, '{Semestral,Mensual}', '{debito,efectivo}'),
  (6, 'Fernanda Castro Núñez', 19789012, '1996-04-09', '+56966667788', 'fernanda.castro@correo.cl', 3, null,
     (public.hoy_chile() + 41 - interval '8 months')::date, '{Mensual,Mensual,Semestral}', '{credito,credito,transferencia}'),
  (7, 'Ignacio Morales Reyes', 18890123, '1993-12-05', '+56977778899', 'ignacio.morales@correo.cl', 4, null,
     (public.hoy_chile() + 16 - interval '4 months')::date, '{Mensual,Mensual,Mensual,Mensual,Mensual}', '{efectivo,debito,debito,efectivo,en_linea}'),
  (8, 'Antonia Herrera Gómez', 21901234, '2003-09-18', '+56988889900', 'antonia.herrera@correo.cl', 4, null,
     (public.hoy_chile() + 6 - interval '2 months')::date, '{Mensual,Mensual}', '{efectivo,efectivo}'),
  (9, 'Martín Soto Fuentes', 17012345, '1989-02-27', '+56999990011', 'martin.soto@correo.cl', 5, null,
     (public.hoy_chile() - 74 - interval '3 months')::date, '{Mensual,Mensual,Mensual}', '{efectivo,efectivo,debito}'),
  (10, 'Isidora Vargas Rojas', 20123456, '2001-07-11', '+56900001122', 'isidora.vargas@correo.cl', 5, null,
     public.hoy_chile() - 10, '{Mensual}', '{debito}'),
  -- Cuenta real del dueño para probar la app; se recrea en cada reinicio de la base.
  (11, 'Pablo Santibañes Miranda', 15060791, null, '+56964890184', 'pcsm.cs@gmail.com', 1, null,
     public.hoy_chile() - 3, '{Mensual}', '{efectivo}');

select pg_temp.usuario(pg_temp.alumno(n), lower(pg_temp.rut(rut_cuerpo)) || '@clientes.fitcore.invalid') from alumnos;
insert into public.perfiles (id, rol, nombre, debe_cambiar_clave)
select pg_temp.alumno(n), 'cliente', nombre, false from alumnos;
insert into public.clientes (id, rut, fecha_nacimiento, telefono, correo, consentimiento_en, creado_por)
select pg_temp.alumno(n), pg_temp.rut(rut_cuerpo), nacimiento, telefono, correo, pg_temp.mediodia(alta), '00000000-0000-4000-8000-000000000001'
from alumnos;

select pg_temp.membresias(pg_temp.alumno(n), alta, planes, formas) from alumnos;

-- Ignacio renovó hoy en línea (plan y acompañamiento): su última membresía se registró ahora.
update public.membresias set registrado_en = now()
where id = (select max(id) from public.membresias where cliente_id = pg_temp.alumno(7));
update public.ventas set creada_en = now()
where id = (select max(id) from public.ventas where cliente_id = pg_temp.alumno(7));

-- ---------------------------------------------------------------- Caja

-- Códigos de barras de ejemplo (EAN-13 ficticios); el pase diario no tiene.
insert into public.productos (nombre, codigo, precio, stock, actualizado_por) values
  ('Pase diario', null, 6000, null, '00000000-0000-4000-8000-000000000001'),
  ('Agua 600 ml', '7801234000011', 1000, 48, '00000000-0000-4000-8000-000000000001'),
  ('Bebida isotónica', '7801234000028', 1800, 24, '00000000-0000-4000-8000-000000000001'),
  ('Proteína en sachet', '7801234000035', 2500, 30, '00000000-0000-4000-8000-000000000001'),
  ('Toalla FitCore', '7801234000042', 8000, 10, '00000000-0000-4000-8000-000000000001'),
  ('Pase semanal', null, 25000, null, '00000000-0000-4000-8000-000000000001'),
  ('Barra de proteína', '7801234000059', 2200, 36, '00000000-0000-4000-8000-000000000001'),
  ('Bebida energética', '7801234000066', 2000, 4, '00000000-0000-4000-8000-000000000001'),
  ('Agua 1,5 L', '7801234000073', 1800, 20, '00000000-0000-4000-8000-000000000001'),
  ('Café frío proteico', '7801234000080', 2900, 12, '00000000-0000-4000-8000-000000000001'),
  ('Electrolitos en sobre', '7801234000097', 1200, 40, '00000000-0000-4000-8000-000000000001'),
  ('Shaker FitCore', '7801234000103', 6000, 3, '00000000-0000-4000-8000-000000000001'),
  ('Creatina 300 g', '7801234000110', 24990, 6, '00000000-0000-4000-8000-000000000001'),
  ('Proteína whey 1 kg', '7801234000127', 34990, 5, '00000000-0000-4000-8000-000000000001'),
  ('Pre-entreno 300 g', '7801234000134', 27990, 0, '00000000-0000-4000-8000-000000000001'),
  ('Guantes de entrenamiento', '7801234000141', 12990, 8, '00000000-0000-4000-8000-000000000001'),
  ('Cinturón de levantamiento', '7801234000158', 29990, 2, '00000000-0000-4000-8000-000000000001'),
  ('Banda elástica', '7801234000165', 7990, 15, '00000000-0000-4000-8000-000000000001'),
  ('Candado para casillero', '7801234000172', 4500, 10, '00000000-0000-4000-8000-000000000001'),
  ('Polera FitCore', '7801234000189', 14990, 18, '00000000-0000-4000-8000-000000000001');

-- Turno de ayer, cerrado con $500 de menos, y el de hoy abierto con algunas ventas.
do $$
declare
  v_ayer bigint;
  v_hoy bigint;
  v_agua bigint := (select id from public.productos where nombre = 'Agua 600 ml');
  v_pase bigint := (select id from public.productos where nombre = 'Pase diario');
  v_proteina bigint := (select id from public.productos where nombre = 'Proteína en sachet');
begin
  insert into public.turnos_caja (abierto_por, abierto_en, fondo_inicial)
  values ('30000000-0000-4000-8000-000000000001', pg_temp.mediodia(public.hoy_chile() - 1) - interval '4 hours', 20000)
  returning id into v_ayer;
  perform pg_temp.venta(null, 'producto', 'Pase diario', 6000, 'efectivo', pg_temp.mediodia(public.hoy_chile() - 1), null, null, v_pase, 1, v_ayer);
  perform pg_temp.venta(null, 'producto', 'Agua 600 ml', 2000, 'efectivo', pg_temp.mediodia(public.hoy_chile() - 1) + interval '2 hours', null, null, v_agua, 2, v_ayer);
  insert into public.movimientos_caja (turno_id, tipo, monto, motivo, creado_por, creado_en)
  values (v_ayer, 'retiro', 5000, 'Compra de artículos de aseo', '30000000-0000-4000-8000-000000000001',
          pg_temp.mediodia(public.hoy_chile() - 1) + interval '3 hours');
  update public.turnos_caja
  set cerrado_en = pg_temp.mediodia(public.hoy_chile() - 1) + interval '8 hours',
      cerrado_por = '30000000-0000-4000-8000-000000000001',
      efectivo_esperado = public.efectivo_esperado(v_ayer), efectivo_contado = public.efectivo_esperado(v_ayer) - 500,
      notas = 'Faltan $500; posible vuelto mal entregado.'
  where id = v_ayer;

  insert into public.turnos_caja (abierto_por, abierto_en, fondo_inicial)
  values ('30000000-0000-4000-8000-000000000001', now() - interval '3 hours', 20000)
  returning id into v_hoy;
  perform pg_temp.venta(null, 'producto', 'Proteína en sachet', 5000, 'debito', now() - interval '2 hours', null, null, v_proteina, 2, v_hoy);
  perform pg_temp.venta(null, 'producto', 'Pase diario', 6000, 'efectivo', now() - interval '90 minutes', null, null, v_pase, 1, v_hoy);
  update public.productos set stock = stock - 2 where id in (v_agua, v_proteina);
end
$$;

-- Trainer vigente y, para Sebastián, el que tuvo al comienzo.
insert into public.asignaciones (cliente_id, trainer_id, desde, hasta)
select pg_temp.alumno(n), pg_temp.trainer(trainer_inicial), alta, (alta + interval '2 months')::date from alumnos where trainer_inicial is not null;
insert into public.asignaciones (cliente_id, trainer_id, desde)
select pg_temp.alumno(n), pg_temp.trainer(trainer), case when trainer_inicial is null then alta else (alta + interval '2 months')::date end
from alumnos;

-- Primer mes de acompañamiento incluido con el alta.
insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino, registrado_en)
select pg_temp.alumno(n), pg_temp.trainer(coalesce(trainer_inicial, trainer)), 'incluido', alta, public.ultimo_dia(1, alta), pg_temp.mediodia(alta)
from alumnos;

-- ---------------------------------------------------------------- Acompañamiento pagado

/** `inicio`: días desde hoy. `bloques`: [[día, hora], …] con el trainer vigente del alumno. */
create temporary table acompanamientos_pagados (n integer, inicio integer, registrado integer, bloques jsonb, forma public.forma_pago);
insert into acompanamientos_pagados values
  (1, -10, -11, '[[1,19],[3,19]]', 'debito'),
  (3, -20, -21, '[[1,7],[2,7],[4,7]]', 'transferencia'),
  (6, 0, 0, '[[1,12],[3,12]]', 'efectivo'),
  (7, 0, 0, '[[2,20],[4,20]]', 'en_linea');

do $$
declare
  a record;
  v_inicio date;
  v_id bigint;
  v_venta bigint;
  v_descripcion text;
begin
  for a in select p.*, al.trainer from acompanamientos_pagados p join alumnos al using (n) loop
    v_inicio := public.hoy_chile() + a.inicio;
    insert into public.acompanamientos (cliente_id, trainer_id, tipo, inicio, termino, monto, forma_pago, registrado_en)
    values (pg_temp.alumno(a.n), pg_temp.trainer(a.trainer), 'pagado', v_inicio, public.ultimo_dia(1, v_inicio), 40000, a.forma,
            case when a.registrado = 0 then now() else pg_temp.mediodia(public.hoy_chile() + a.registrado) end)
    returning id into v_id;
    insert into public.bloques_acompanamiento (cliente_id, trainer_id, dia, hora, inicio, termino, acompanamiento_id)
    select pg_temp.alumno(a.n), pg_temp.trainer(a.trainer), (b ->> 0)::smallint, (b ->> 1)::smallint, v_inicio, public.ultimo_dia(1, v_inicio), v_id
    from jsonb_array_elements(a.bloques) b;

    v_descripcion := public.describir_periodo(
      'Acompañamiento con ' || (select nombre from trainers where n = a.trainer), v_inicio, public.ultimo_dia(1, v_inicio)
    );
    if a.forma = 'en_linea' then
      -- Ignacio lo pagó en línea junto con el plan: es parte de la misma venta.
      v_venta := (select max(id) from public.ventas where cliente_id = pg_temp.alumno(a.n));
      insert into public.venta_items (venta_id, tipo, descripcion, precio_unitario, monto, acompanamiento_id)
      values (v_venta, 'acompanamiento', v_descripcion, 40000, 40000, v_id);
      update public.ventas set total = total + 40000 where id = v_venta;
      update public.venta_pagos set monto = monto + 40000 where venta_id = v_venta;
    else
      perform pg_temp.venta(
        pg_temp.alumno(a.n), 'acompanamiento', v_descripcion, 40000, a.forma,
        case when a.registrado = 0 then now() - interval '30 minutes' else pg_temp.mediodia(public.hoy_chile() + a.registrado) end,
        null, v_id, null, 1,
        case when a.registrado = 0 then (select id from public.turnos_caja where cerrado_en is null) end
      );
    end if;
  end loop;
end
$$;

-- Pago en línea de Ignacio: plan mensual más acompañamiento, confirmado por Flow.
insert into public.pagos_en_linea (cliente_id, plan_id, monto, estado, token, orden_flow, creado_en, confirmado_en, membresia_id, acompanamiento_trainer, monto_acompanamiento)
select pg_temp.alumno(7), (select id from public.planes_venta where nombre = 'Mensual'), 35000, 'pagado', 'demo-token-ignacio', 1000123, now() - interval '5 minutes', now(),
  (select max(id) from public.membresias where cliente_id = pg_temp.alumno(7)), pg_temp.trainer(4), 40000;

-- ---------------------------------------------------------------- Solicitudes desde la app

-- Catalina avisó que transfirió para renovar su plan mensual.
insert into public.solicitudes_renovacion (cliente_id, plan_id, medio, creada_en)
values (pg_temp.alumno(4), (select id from public.planes_venta where nombre = 'Mensual'), 'transferencia', now() - interval '3 hours');

-- Antonia pagará en el gimnasio, con acompañamiento de Diego el jueves a las 19:00 (reservado 48 horas).
with solicitud as (
  insert into public.solicitudes_renovacion (cliente_id, plan_id, medio, creada_en, acompanamiento_trainer)
  values (pg_temp.alumno(8), (select id from public.planes_venta where nombre = 'Mensual'), 'en_gimnasio', now() - interval '1 hour', pg_temp.trainer(4))
  returning id
)
insert into public.bloques_acompanamiento (cliente_id, trainer_id, dia, hora, inicio, termino, solicitud_id, reservado_en)
select pg_temp.alumno(8), pg_temp.trainer(4), 4, 19, public.inicio_acompanamiento(pg_temp.alumno(8)),
  public.ultimo_dia(1, public.inicio_acompanamiento(pg_temp.alumno(8))), id, now() - interval '1 hour'
from solicitud;

-- ---------------------------------------------------------------- Evaluaciones

/** `dias`: días desde hoy. Algunos alumnos tienen una evaluación al alta y otra de control. */
create temporary table evaluaciones_demo (
  n integer, dias integer, peso numeric, grasa numeric, musculo numeric, cintura numeric,
  objetivo public.objetivo, zonas text[], dias_semana smallint, horarios text,
  -- Equipo en casa del alumno (se guarda en `clientes`, no en la evaluación).
  equipo text[], horas smallint, notas text
);
insert into evaluaciones_demo values
  (1, -140, 82.0, 22.0, 34.0, 90, 'ganar_musculo', '{}', 3, 'Tardes, después de las 18:00', '{}', 20, null),
  (1, -30, 80.5, 19.5, 35.2, 86, 'ganar_musculo', '{}', 3, 'Tardes, después de las 18:00', '{}', 20, 'Buena técnica en press banca. Subir carga en pierna.'),
  (2, -200, 71.0, 31.0, 25.0, 84, 'bajar_grasa', '{}', 3, 'Mañanas', '{dumbbell,bands}', 20, null),
  (2, -50, 67.8, 28.0, 25.6, 79, 'bajar_grasa', '{}', 3, 'Mañanas', '{dumbbell,bands}', 20, 'Entrena en casa los días que viaja.'),
  (3, -160, 88.0, 18.0, 40.0, 88, 'fuerza', '{}', 4, '07:00 antes del trabajo', '{}', 12, null),
  (3, -40, 89.5, 17.0, 41.5, 87, 'fuerza', '{}', 4, '07:00 antes del trabajo', '{}', 12, 'Preparando marca en sentadilla.'),
  (4, -20, 60.0, 26.0, 22.5, 70, 'recomposicion', '{}', 3, 'Tardes', '{}', 20, null),
  (5, -60, 92.0, 29.0, 33.0, 101, 'salud', '{lumbar}', 2, 'Hora de almuerzo', '{}', 24, 'Hernia lumbar antigua: nada de peso muerto ni sentadilla con barra.'),
  (6, -230, 64.0, 27.0, 24.0, 74, 'recomposicion', '{knee}', 3, 'Mediodía', '{bands,kettlebell}', 20, null),
  (6, -25, 62.5, 24.5, 25.0, 71, 'recomposicion', '{knee}', 3, 'Mediodía', '{bands,kettlebell}', 20, 'Rodilla derecha mejor; seguir sin impacto.'),
  (7, -110, 74.0, 16.0, 35.0, 80, 'ganar_musculo', '{}', 3, 'Noches', '{}', 20, null),
  (7, -35, 76.0, 15.5, 36.5, 80, 'ganar_musculo', '{}', 3, 'Noches', '{}', 20, null),
  (8, -45, 58.0, 25.0, 21.0, 68, 'salud', '{shoulder}', 2, 'Tardes', '{}', 20, 'Molestia en hombro izquierdo al levantar sobre la cabeza.'),
  (9, -160, 85.0, 25.0, 33.0, 95, 'bajar_grasa', '{}', 3, 'Tardes', '{}', 20, null),
  (10, -9, 55.0, 23.0, 21.0, 66, 'ganar_musculo', '{}', 3, 'Tardes', '{}', 20, 'Primera vez en un gimnasio.'),
  (11, -3, null, null, null, null, 'ganar_musculo', '{}', 3, null, '{rack,barbell,dumbbell,bench,bands}', 20, 'Cuenta para probar la app.');

insert into public.evaluaciones (cliente_id, fecha, peso_kg, grasa_pct, masa_muscular_kg, cintura_cm, objetivo, zonas_cuidar, dias_semana, horarios, horas_reevaluacion, notas, evaluado_por, creado_en)
select pg_temp.alumno(e.n), public.hoy_chile() + e.dias, e.peso, e.grasa, e.musculo, e.cintura, e.objetivo, e.zonas, e.dias_semana, e.horarios, e.horas, e.notas,
  pg_temp.trainer(coalesce(case when a.trainer_inicial is not null and public.hoy_chile() + e.dias < (a.alta + interval '2 months')::date then a.trainer_inicial end, a.trainer)),
  pg_temp.mediodia(public.hoy_chile() + e.dias)
from evaluaciones_demo e join alumnos a using (n);

-- El equipo en casa lo marca el alumno en la app: el de su última fila del demo.
update public.clientes c set equipo_casa = e.equipo
from (select distinct on (n) n, equipo from evaluaciones_demo order by n, dias desc) e
where c.id = pg_temp.alumno(e.n);

-- Fernanda avisó desde la app que la rodilla ya no le molesta: lo revisa su trainer.
insert into public.avisos_zona (cliente_id, zona, estado, creado_en) values (pg_temp.alumno(6), 'knee', 'pendiente', now() - interval '1 day');

-- ---------------------------------------------------------------- Planes

create temporary table ejercicios_demo (id text, nombre text, medida text);
insert into ejercicios_demo values
  ('bench-press', 'Press banca con barra', 'load'), ('incline-dumbbell-press', 'Press inclinado con mancuernas', 'load'),
  ('machine-chest-press', 'Press de pecho en máquina', 'load'), ('push-up', 'Flexiones de brazos', 'reps'),
  ('dumbbell-shoulder-press', 'Press militar con mancuernas', 'load'), ('barbell-overhead-press', 'Press militar con barra', 'load'),
  ('lateral-raise', 'Elevaciones laterales', 'load'), ('lat-pulldown', 'Polea al pecho', 'load'), ('pull-up', 'Dominadas', 'reps'),
  ('seated-cable-row', 'Remo en polea baja', 'load'), ('dumbbell-row', 'Remo con mancuerna', 'load'), ('barbell-row', 'Remo con barra', 'load'),
  ('band-row', 'Remo con banda', 'reps'), ('leg-press', 'Prensa de piernas', 'load'), ('back-squat', 'Sentadilla con barra', 'load'),
  ('goblet-squat', 'Sentadilla goblet', 'load'), ('bodyweight-squat', 'Sentadilla libre', 'reps'), ('walking-lunge', 'Estocadas', 'load'),
  ('reverse-lunge', 'Estocadas hacia atrás', 'load'), ('leg-extension', 'Sillón de cuádriceps', 'load'),
  ('romanian-deadlift', 'Peso muerto rumano con mancuernas', 'load'), ('hip-thrust', 'Hip thrust con barra', 'load'),
  ('glute-bridge', 'Puente de glúteos', 'reps'), ('leg-curl', 'Curl femoral', 'load'), ('kettlebell-swing', 'Swing con kettlebell', 'load'),
  ('biceps-curl', 'Curl de bíceps con mancuernas', 'load'), ('cable-triceps-pushdown', 'Extensión de tríceps en polea', 'load'),
  ('front-plank', 'Plancha frontal', 'time'), ('side-plank', 'Plancha lateral', 'time'), ('dead-bug', 'Bicho muerto', 'reps'),
  ('pallof-press', 'Press Pallof en polea', 'load');

/** Una fila por ejercicio: alumno, lugar, rutina (orden, nombre, días) y prescripción. */
create temporary table rutinas_demo (
  n integer, lugar public.lugar, r integer, rutina text, dias smallint[],
  e integer, ejercicio text, series smallint, rmin smallint, rmax smallint, descanso smallint, carga numeric
);
insert into rutinas_demo values
  -- Tomás: torso, pierna y cuerpo completo.
  (1, 'gimnasio', 0, 'Torso', '{1}', 0, 'bench-press', 4, 6, 8, 120, 60),
  (1, 'gimnasio', 0, 'Torso', '{1}', 1, 'barbell-row', 4, 8, 10, 90, 50),
  (1, 'gimnasio', 0, 'Torso', '{1}', 2, 'dumbbell-shoulder-press', 3, 8, 10, 90, 16),
  (1, 'gimnasio', 0, 'Torso', '{1}', 3, 'lat-pulldown', 3, 10, 12, 60, 45),
  (1, 'gimnasio', 0, 'Torso', '{1}', 4, 'lateral-raise', 3, 12, 15, 45, 7),
  (1, 'gimnasio', 1, 'Pierna', '{3}', 0, 'back-squat', 4, 6, 8, 150, 80),
  (1, 'gimnasio', 1, 'Pierna', '{3}', 1, 'romanian-deadlift', 3, 8, 10, 90, 22),
  (1, 'gimnasio', 1, 'Pierna', '{3}', 2, 'leg-press', 3, 10, 12, 90, 140),
  (1, 'gimnasio', 1, 'Pierna', '{3}', 3, 'leg-curl', 3, 10, 12, 60, 40),
  (1, 'gimnasio', 1, 'Pierna', '{3}', 4, 'front-plank', 3, 40, 60, 45, null),
  (1, 'gimnasio', 2, 'Cuerpo completo', '{5}', 0, 'incline-dumbbell-press', 3, 8, 10, 90, 22),
  (1, 'gimnasio', 2, 'Cuerpo completo', '{5}', 1, 'seated-cable-row', 3, 10, 12, 60, 55),
  (1, 'gimnasio', 2, 'Cuerpo completo', '{5}', 2, 'walking-lunge', 3, 10, 12, 60, 14),
  (1, 'gimnasio', 2, 'Cuerpo completo', '{5}', 3, 'biceps-curl', 3, 10, 12, 45, 12),
  (1, 'gimnasio', 2, 'Cuerpo completo', '{5}', 4, 'cable-triceps-pushdown', 3, 10, 12, 45, 25),
  -- Javiera: dos rutinas de cuerpo completo y un plan para la casa.
  (2, 'gimnasio', 0, 'Cuerpo completo A', '{2,6}', 0, 'goblet-squat', 3, 10, 12, 60, 16),
  (2, 'gimnasio', 0, 'Cuerpo completo A', '{2,6}', 1, 'machine-chest-press', 3, 10, 12, 60, 25),
  (2, 'gimnasio', 0, 'Cuerpo completo A', '{2,6}', 2, 'lat-pulldown', 3, 10, 12, 60, 30),
  (2, 'gimnasio', 0, 'Cuerpo completo A', '{2,6}', 3, 'kettlebell-swing', 3, 15, 20, 60, 12),
  (2, 'gimnasio', 0, 'Cuerpo completo A', '{2,6}', 4, 'dead-bug', 3, 10, 12, 45, null),
  (2, 'gimnasio', 1, 'Cuerpo completo B', '{4}', 0, 'leg-press', 3, 12, 15, 60, 70),
  (2, 'gimnasio', 1, 'Cuerpo completo B', '{4}', 1, 'dumbbell-row', 3, 10, 12, 60, 12),
  (2, 'gimnasio', 1, 'Cuerpo completo B', '{4}', 2, 'dumbbell-shoulder-press', 3, 10, 12, 60, 8),
  (2, 'gimnasio', 1, 'Cuerpo completo B', '{4}', 3, 'hip-thrust', 3, 10, 12, 60, 40),
  (2, 'gimnasio', 1, 'Cuerpo completo B', '{4}', 4, 'side-plank', 3, 30, 45, 45, null),
  (2, 'casa', 0, 'Casa con mancuernas', '{}', 0, 'goblet-squat', 3, 12, 15, 60, 10),
  (2, 'casa', 0, 'Casa con mancuernas', '{}', 1, 'push-up', 3, 8, 12, 60, null),
  (2, 'casa', 0, 'Casa con mancuernas', '{}', 2, 'band-row', 3, 12, 15, 60, null),
  (2, 'casa', 0, 'Casa con mancuernas', '{}', 3, 'reverse-lunge', 3, 10, 12, 60, 6),
  (2, 'casa', 0, 'Casa con mancuernas', '{}', 4, 'front-plank', 3, 30, 45, 45, null),
  -- Benjamín: tren superior e inferior, orientado a fuerza.
  (3, 'gimnasio', 0, 'Tren superior', '{1,4}', 0, 'bench-press', 5, 3, 5, 180, 90),
  (3, 'gimnasio', 0, 'Tren superior', '{1,4}', 1, 'barbell-row', 4, 5, 6, 120, 75),
  (3, 'gimnasio', 0, 'Tren superior', '{1,4}', 2, 'barbell-overhead-press', 4, 5, 6, 120, 50),
  (3, 'gimnasio', 0, 'Tren superior', '{1,4}', 3, 'pull-up', 3, 6, 8, 120, null),
  (3, 'gimnasio', 1, 'Tren inferior', '{2,5}', 0, 'back-squat', 5, 3, 5, 180, 120),
  (3, 'gimnasio', 1, 'Tren inferior', '{2,5}', 1, 'romanian-deadlift', 4, 6, 8, 120, 34),
  (3, 'gimnasio', 1, 'Tren inferior', '{2,5}', 2, 'walking-lunge', 3, 8, 10, 90, 22),
  (3, 'gimnasio', 1, 'Tren inferior', '{2,5}', 3, 'pallof-press', 3, 10, 12, 60, 15),
  -- Catalina: glúteos y pierna, espalda y brazos.
  (4, 'gimnasio', 0, 'Glúteos y pierna', '{1,5}', 0, 'hip-thrust', 4, 8, 10, 90, 60),
  (4, 'gimnasio', 0, 'Glúteos y pierna', '{1,5}', 1, 'leg-press', 3, 10, 12, 90, 90),
  (4, 'gimnasio', 0, 'Glúteos y pierna', '{1,5}', 2, 'romanian-deadlift', 3, 10, 12, 90, 14),
  (4, 'gimnasio', 0, 'Glúteos y pierna', '{1,5}', 3, 'leg-extension', 3, 12, 15, 60, 25),
  (4, 'gimnasio', 0, 'Glúteos y pierna', '{1,5}', 4, 'glute-bridge', 3, 15, 20, 45, null),
  (4, 'gimnasio', 1, 'Espalda y brazos', '{3}', 0, 'lat-pulldown', 4, 10, 12, 60, 35),
  (4, 'gimnasio', 1, 'Espalda y brazos', '{3}', 1, 'seated-cable-row', 3, 10, 12, 60, 30),
  (4, 'gimnasio', 1, 'Espalda y brazos', '{3}', 2, 'biceps-curl', 3, 10, 12, 45, 7),
  (4, 'gimnasio', 1, 'Espalda y brazos', '{3}', 3, 'cable-triceps-pushdown', 3, 12, 15, 45, 15),
  -- Sebastián: zona lumbar a cuidar, sin carga axial.
  (5, 'gimnasio', 0, 'Core y espalda', '{2}', 0, 'lat-pulldown', 3, 10, 12, 60, 45),
  (5, 'gimnasio', 0, 'Core y espalda', '{2}', 1, 'seated-cable-row', 3, 10, 12, 60, 45),
  (5, 'gimnasio', 0, 'Core y espalda', '{2}', 2, 'dead-bug', 3, 8, 10, 45, null),
  (5, 'gimnasio', 0, 'Core y espalda', '{2}', 3, 'side-plank', 3, 20, 30, 45, null),
  (5, 'gimnasio', 1, 'Cuerpo completo suave', '{4}', 0, 'leg-press', 3, 12, 15, 90, 80),
  (5, 'gimnasio', 1, 'Cuerpo completo suave', '{4}', 1, 'machine-chest-press', 3, 10, 12, 60, 35),
  (5, 'gimnasio', 1, 'Cuerpo completo suave', '{4}', 2, 'leg-curl', 3, 12, 15, 60, 30),
  (5, 'gimnasio', 1, 'Cuerpo completo suave', '{4}', 3, 'pallof-press', 3, 10, 12, 45, 10),
  -- Fernanda: rodilla a cuidar, sin impacto.
  (6, 'gimnasio', 0, 'Tren superior', '{1,5}', 0, 'machine-chest-press', 3, 10, 12, 60, 25),
  (6, 'gimnasio', 0, 'Tren superior', '{1,5}', 1, 'lat-pulldown', 3, 10, 12, 60, 30),
  (6, 'gimnasio', 0, 'Tren superior', '{1,5}', 2, 'dumbbell-shoulder-press', 3, 10, 12, 60, 7),
  (6, 'gimnasio', 0, 'Tren superior', '{1,5}', 3, 'dumbbell-row', 3, 10, 12, 60, 12),
  (6, 'gimnasio', 0, 'Tren superior', '{1,5}', 4, 'front-plank', 3, 30, 45, 45, null),
  (6, 'gimnasio', 1, 'Cadena posterior', '{3}', 0, 'hip-thrust', 4, 10, 12, 90, 50),
  (6, 'gimnasio', 1, 'Cadena posterior', '{3}', 1, 'leg-curl', 3, 10, 12, 60, 25),
  (6, 'gimnasio', 1, 'Cadena posterior', '{3}', 2, 'glute-bridge', 3, 15, 20, 45, null),
  (6, 'gimnasio', 1, 'Cadena posterior', '{3}', 3, 'pallof-press', 3, 10, 12, 45, 10),
  (6, 'casa', 0, 'Casa sin impacto', '{}', 0, 'glute-bridge', 3, 15, 20, 45, null),
  (6, 'casa', 0, 'Casa sin impacto', '{}', 1, 'band-row', 3, 12, 15, 45, null),
  (6, 'casa', 0, 'Casa sin impacto', '{}', 2, 'kettlebell-swing', 3, 12, 15, 60, 8),
  (6, 'casa', 0, 'Casa sin impacto', '{}', 3, 'dead-bug', 3, 10, 12, 45, null),
  -- Ignacio: rutina dividida en tres días.
  (7, 'gimnasio', 0, 'Pecho y tríceps', '{2}', 0, 'bench-press', 4, 8, 10, 120, 70),
  (7, 'gimnasio', 0, 'Pecho y tríceps', '{2}', 1, 'incline-dumbbell-press', 3, 8, 10, 90, 26),
  (7, 'gimnasio', 0, 'Pecho y tríceps', '{2}', 2, 'machine-chest-press', 3, 10, 12, 60, 50),
  (7, 'gimnasio', 0, 'Pecho y tríceps', '{2}', 3, 'cable-triceps-pushdown', 3, 10, 12, 45, 30),
  (7, 'gimnasio', 1, 'Espalda y bíceps', '{4}', 0, 'pull-up', 4, 6, 10, 120, null),
  (7, 'gimnasio', 1, 'Espalda y bíceps', '{4}', 1, 'barbell-row', 4, 8, 10, 90, 60),
  (7, 'gimnasio', 1, 'Espalda y bíceps', '{4}', 2, 'seated-cable-row', 3, 10, 12, 60, 55),
  (7, 'gimnasio', 1, 'Espalda y bíceps', '{4}', 3, 'biceps-curl', 3, 10, 12, 45, 14),
  (7, 'gimnasio', 2, 'Pierna y hombro', '{6}', 0, 'back-squat', 4, 8, 10, 150, 90),
  (7, 'gimnasio', 2, 'Pierna y hombro', '{6}', 1, 'leg-press', 3, 10, 12, 90, 160),
  (7, 'gimnasio', 2, 'Pierna y hombro', '{6}', 2, 'barbell-overhead-press', 3, 8, 10, 90, 40),
  (7, 'gimnasio', 2, 'Pierna y hombro', '{6}', 3, 'lateral-raise', 3, 12, 15, 45, 10),
  -- Antonia: hombro a cuidar, nada sobre la cabeza.
  (8, 'gimnasio', 0, 'Cuerpo completo', '{1,4}', 0, 'goblet-squat', 3, 10, 12, 60, 12),
  (8, 'gimnasio', 0, 'Cuerpo completo', '{1,4}', 1, 'seated-cable-row', 3, 10, 12, 60, 25),
  (8, 'gimnasio', 0, 'Cuerpo completo', '{1,4}', 2, 'machine-chest-press', 3, 10, 12, 60, 20),
  (8, 'gimnasio', 0, 'Cuerpo completo', '{1,4}', 3, 'glute-bridge', 3, 15, 20, 45, null),
  (8, 'gimnasio', 0, 'Cuerpo completo', '{1,4}', 4, 'dead-bug', 3, 10, 12, 45, null),
  -- Martín: fuerza básica (dejó de venir).
  (9, 'gimnasio', 0, 'Fuerza básica', '{1,3,5}', 0, 'back-squat', 3, 8, 10, 120, 60),
  (9, 'gimnasio', 0, 'Fuerza básica', '{1,3,5}', 1, 'bench-press', 3, 8, 10, 120, 50),
  (9, 'gimnasio', 0, 'Fuerza básica', '{1,3,5}', 2, 'lat-pulldown', 3, 10, 12, 60, 45),
  (9, 'gimnasio', 0, 'Fuerza básica', '{1,3,5}', 3, 'front-plank', 3, 30, 45, 45, null),
  -- Pablo: cuenta de pruebas con rutina todos los días (para probar la app cualquier día) y una para la casa.
  (11, 'gimnasio', 0, 'Torso', '{1,4}', 0, 'bench-press', 4, 8, 10, 120, 40),
  (11, 'gimnasio', 0, 'Torso', '{1,4}', 1, 'lat-pulldown', 3, 10, 12, 90, 40),
  (11, 'gimnasio', 0, 'Torso', '{1,4}', 2, 'dumbbell-shoulder-press', 3, 10, 12, 90, 12),
  (11, 'gimnasio', 0, 'Torso', '{1,4}', 3, 'seated-cable-row', 3, 10, 12, 60, 40),
  (11, 'gimnasio', 0, 'Torso', '{1,4}', 4, 'cable-triceps-pushdown', 3, 12, 15, 45, 20),
  (11, 'gimnasio', 1, 'Pierna', '{2,5}', 0, 'leg-press', 4, 10, 12, 120, 100),
  (11, 'gimnasio', 1, 'Pierna', '{2,5}', 1, 'romanian-deadlift', 3, 10, 12, 90, 16),
  (11, 'gimnasio', 1, 'Pierna', '{2,5}', 2, 'leg-extension', 3, 12, 15, 60, 30),
  (11, 'gimnasio', 1, 'Pierna', '{2,5}', 3, 'leg-curl', 3, 12, 15, 60, 30),
  (11, 'gimnasio', 1, 'Pierna', '{2,5}', 4, 'front-plank', 3, 30, 45, 45, null),
  (11, 'gimnasio', 2, 'Cuerpo completo', '{3,6,7}', 0, 'goblet-squat', 3, 10, 12, 90, 16),
  (11, 'gimnasio', 2, 'Cuerpo completo', '{3,6,7}', 1, 'incline-dumbbell-press', 3, 10, 12, 90, 14),
  (11, 'gimnasio', 2, 'Cuerpo completo', '{3,6,7}', 2, 'dumbbell-row', 3, 10, 12, 60, 16),
  (11, 'gimnasio', 2, 'Cuerpo completo', '{3,6,7}', 3, 'biceps-curl', 3, 10, 12, 45, 10),
  (11, 'gimnasio', 2, 'Cuerpo completo', '{3,6,7}', 4, 'dead-bug', 3, 10, 12, 45, null),
  (11, 'casa', 0, 'Casa con mancuernas', '{}', 0, 'goblet-squat', 3, 12, 15, 60, 10),
  (11, 'casa', 0, 'Casa con mancuernas', '{}', 1, 'push-up', 3, 8, 12, 60, null),
  (11, 'casa', 0, 'Casa con mancuernas', '{}', 2, 'band-row', 3, 12, 15, 60, null),
  (11, 'casa', 0, 'Casa con mancuernas', '{}', 3, 'reverse-lunge', 3, 10, 12, 60, 6),
  (11, 'casa', 0, 'Casa con mancuernas', '{}', 4, 'side-plank', 3, 30, 45, 45, null);
-- Isidora (10) acaba de evaluarse y aún no tiene plan.

insert into public.planes (cliente_id, lugar, actualizado_por, actualizado_en)
select distinct pg_temp.alumno(r.n), r.lugar, pg_temp.trainer(a.trainer),
  pg_temp.mediodia((select public.hoy_chile() + max(e.dias) + 1 from evaluaciones_demo e where e.n = r.n))
from rutinas_demo r join alumnos a using (n);

insert into public.rutinas (plan_id, orden, nombre, dias)
select distinct p.id, r.r, r.rutina, r.dias
from rutinas_demo r join public.planes p on p.cliente_id = pg_temp.alumno(r.n) and p.lugar = r.lugar;

insert into public.ejercicios_rutina (rutina_id, orden, ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg, prescrito_en)
select ru.id, r.e, r.ejercicio, r.series, r.rmin, r.rmax, r.descanso, r.carga, p.actualizado_en
from rutinas_demo r
join public.planes p on p.cliente_id = pg_temp.alumno(r.n) and p.lugar = r.lugar
join public.rutinas ru on ru.plan_id = p.id and ru.orden = r.r;

-- ---------------------------------------------------------------- Sesiones de la app

/**
 * Sesiones en el gimnasio los días de cada rutina, a la hora habitual del alumno, entre `desde` y
 * `hasta` (días desde hoy). `asistencia`: porcentaje de días que vino (repartido de forma fija).
 */
create temporary table actividad (n integer, desde integer, hasta integer, hora integer, asistencia integer);
insert into actividad values
  (1, -42, 0, 19, 90),
  (2, -45, -9, 8, 85),    -- Lleva más de una semana sin venir.
  (3, -40, 0, 7, 95),     -- Ya completó sus horas: toca reevaluar.
  (4, -20, 0, 18, 75),
  (5, -60, -12, 13, 70),  -- Su membresía venció hace 12 días.
  (6, -25, -1, 12, 85),
  (7, -35, -1, 20, 80),
  (8, -45, -1, 19, 60),
  (9, -115, -75, 18, 70); -- Dejó de venir cuando venció.

do $$
declare
  s record;
  v_ejercicios jsonb;
  v_series integer;
  v_duracion integer;
  v_volumen numeric;
  v_inicio timestamptz;
  v_hechas integer;
begin
  for s in
    select a.n, d::date as dia, a.hora, ru.id as rutina_id, ru.nombre as rutina
    from actividad a
    cross join generate_series(public.hoy_chile() + a.desde, public.hoy_chile() + a.hasta, interval '1 day') d
    join public.planes p on p.cliente_id = pg_temp.alumno(a.n) and p.lugar = 'gimnasio'
    join public.rutinas ru on ru.plan_id = p.id and extract(isodow from d)::smallint = any (ru.dias)
    where abs(hashtext(a.n || ':' || d::date)) % 100 < a.asistencia
  loop
    v_inicio := (s.dia + make_time(s.hora, 0, 0)) at time zone 'America/Santiago';
    continue when v_inicio > now();

    select
      jsonb_agg(jsonb_build_object(
        'nombre', ed.nombre,
        'medida', ed.medida,
        'series', (
          select jsonb_agg(jsonb_build_object(
            'kg', coalesce(er.carga_kg, 0),
            'valor', er.reps_min + abs(hashtext(s.dia::text || ':' || er.id || ':' || k)) % (er.reps_max - er.reps_min + 1)
          ))
          from generate_series(1, er.series) k
        ),
        'esfuerzo', (array['easy', 'moderate', 'moderate', 'failure'])[1 + abs(hashtext(s.dia::text || ':' || er.id)) % 4],
        'molestia_leve', null,
        'reemplazo_de', null
      ) order by er.orden),
      sum(er.series),
      sum(er.series * (er.descanso_seg + 40))
    into v_ejercicios, v_series, v_duracion
    from public.ejercicios_rutina er join ejercicios_demo ed on ed.id = er.ejercicio_id
    where er.rutina_id = s.rutina_id;

    select coalesce(sum((serie ->> 'kg')::numeric * (serie ->> 'valor')::numeric), 0) into v_volumen
    from jsonb_array_elements(v_ejercicios) ej, jsonb_array_elements(ej -> 'series') serie
    where ej ->> 'medida' = 'load';

    v_hechas := case when abs(hashtext(s.n || ':' || s.dia || ':hechas')) % 8 = 0 then v_series - 1 else v_series end;

    insert into public.sesiones_entrenamiento (
      id, cliente_id, rutina, lugar, iniciada_en, terminada_en, duracion_seg,
      series_hechas, series_totales, volumen_kg, energia_baja, molestias, ejercicios, recibida_en
    ) values (
      gen_random_uuid(), pg_temp.alumno(s.n), s.rutina, 'gimnasio', v_inicio, v_inicio + make_interval(secs => v_duracion), v_duracion,
      v_hechas, v_series, v_volumen, abs(hashtext(s.n || ':' || s.dia || ':energia')) % 10 = 0,
      case when s.n = 6 and abs(hashtext(s.dia::text)) % 5 = 0 then '[{"zona": "knee", "intensidad": "mild"}]'::jsonb else '[]'::jsonb end,
      v_ejercicios, v_inicio + make_interval(secs => v_duracion)
    );
  end loop;
end
$$;
