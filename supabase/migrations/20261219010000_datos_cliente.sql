-- Datos personales del cliente (nombre, fecha de nacimiento, RUT, correo y teléfono): los corrigen quien lo
-- atiende en el mesón (recepción) y su trainer vigente. El admin lleva la parte comercial y no los edita.
-- El propio cliente sigue corrigiendo los suyos desde la app (`actualizar_mis_datos`).

/** Puede corregir los datos personales del cliente: recepción o su trainer vigente. */
create function public.puede_editar_datos_cliente(p_cliente uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select public.es_caja() or public.es_trainer_de(p_cliente) $$;

create or replace function public.actualizar_cliente(p_cliente uuid, p_nombre text, p_fecha_nacimiento date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.puede_editar_datos_cliente(p_cliente) then
    raise exception 'Solo recepción o el trainer del cliente corrigen sus datos' using errcode = '42501';
  end if;
  if p_nombre is null or length(btrim(p_nombre)) = 0 then
    raise exception 'El nombre no puede quedar vacío' using errcode = '22023';
  end if;
  if p_fecha_nacimiento is not null and (p_fecha_nacimiento > public.hoy_chile() or p_fecha_nacimiento < date '1900-01-01') then
    raise exception 'Fecha de nacimiento inválida' using errcode = '22023';
  end if;
  update public.perfiles set nombre = btrim(p_nombre) where id = p_cliente and rol = 'cliente';
  update public.clientes set fecha_nacimiento = p_fecha_nacimiento where id = p_cliente;
end
$$;

create or replace function public.actualizar_contacto(p_cliente uuid, p_correo text, p_telefono text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_correo text := lower(btrim(p_correo));
begin
  if not public.puede_editar_datos_cliente(p_cliente) then
    raise exception 'Solo recepción o el trainer del cliente corrigen sus datos' using errcode = '42501';
  end if;
  if v_correo is null or v_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Correo inválido' using errcode = '22023';
  end if;
  if p_telefono is not null and p_telefono !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Teléfono inválido' using errcode = '22023';
  end if;
  update public.clientes set correo = v_correo, telefono = p_telefono where id = p_cliente;
  if not found then
    raise exception 'Cliente no encontrado' using errcode = '22023';
  end if;
end
$$;

/** Cambio de RUT: el propio cliente, recepción o su trainer vigente. Solo la llama `cambiar-rut` (service_role). */
create or replace function public.cambiar_rut(p_cliente uuid, p_solicitante uuid, p_rut text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_rut text := public.normalizar_rut(p_rut);
  v_rol public.rol;
begin
  select rol into v_rol from public.perfiles where id = p_solicitante and activo;
  if not (
    (v_rol = 'cliente' and p_solicitante = p_cliente)
    or v_rol = 'recepcion'
    or (v_rol = 'trainer' and exists (
      select 1 from public.asignaciones
      where cliente_id = p_cliente and trainer_id = p_solicitante and hasta is null
    ))
  ) then
    raise exception 'No tienes permiso para cambiar este RUT' using errcode = '42501';
  end if;
  if v_rut is null then
    raise exception 'RUT inválido. Revisa el dígito verificador.' using errcode = '22023';
  end if;
  if exists (select 1 from public.clientes where rut = v_rut and id <> p_cliente) then
    raise exception 'Ya existe un cliente con ese RUT' using errcode = '22023';
  end if;
  update public.clientes set rut = v_rut where id = p_cliente;
  if not found then
    raise exception 'Cliente no encontrado' using errcode = '22023';
  end if;
  return v_rut;
end
$$;

revoke execute on function public.puede_editar_datos_cliente from public, anon;
grant execute on function public.puede_editar_datos_cliente to authenticated;
