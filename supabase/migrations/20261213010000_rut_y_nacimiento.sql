-- El cliente también corrige su fecha de nacimiento y su RUT desde la app; el personal, el RUT desde la web.
-- El RUT es el usuario de acceso: lo cambia la función `cambiar-rut`, que actualiza a la vez el acceso.

drop function public.actualizar_mis_datos(text, text);

create function public.actualizar_mis_datos(p_correo text, p_telefono text, p_fecha_nacimiento date) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_correo text := lower(btrim(p_correo));
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo los clientes actualizan sus datos desde la app' using errcode = '42501';
  end if;
  if v_correo is null or v_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Correo inválido' using errcode = '22023';
  end if;
  if p_telefono is not null and p_telefono !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Teléfono inválido' using errcode = '22023';
  end if;
  if p_fecha_nacimiento is not null and (p_fecha_nacimiento > public.hoy_chile() or p_fecha_nacimiento < date '1900-01-01') then
    raise exception 'Fecha de nacimiento inválida' using errcode = '22023';
  end if;
  update public.clientes
  set correo = v_correo, telefono = p_telefono, fecha_nacimiento = p_fecha_nacimiento
  where id = auth.uid();
end
$$;

revoke execute on function public.actualizar_mis_datos from public, anon;
grant execute on function public.actualizar_mis_datos to authenticated;

/**
 * Cambio de RUT. Lo pide el propio cliente o el personal a cargo (admin o su trainer vigente).
 * Solo la llama `cambiar-rut` (service_role), que antes cambia el usuario de acceso.
 */
create function public.cambiar_rut(p_cliente uuid, p_solicitante uuid, p_rut text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_rut text := public.normalizar_rut(p_rut);
  v_rol public.rol;
begin
  select rol into v_rol from public.perfiles where id = p_solicitante and activo;
  if not (
    (v_rol = 'cliente' and p_solicitante = p_cliente)
    or v_rol = 'admin'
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

revoke execute on function public.cambiar_rut from public, anon, authenticated;
grant execute on function public.cambiar_rut to service_role;
