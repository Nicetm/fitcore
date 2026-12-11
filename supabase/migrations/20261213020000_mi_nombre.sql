-- El cliente también corrige su nombre desde la app.

drop function public.actualizar_mis_datos(text, text, date);

create function public.actualizar_mis_datos(p_nombre text, p_correo text, p_telefono text, p_fecha_nacimiento date) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_correo text := lower(btrim(p_correo));
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo los clientes actualizan sus datos desde la app' using errcode = '42501';
  end if;
  if p_nombre is null or length(btrim(p_nombre)) = 0 then
    raise exception 'El nombre no puede quedar vacío' using errcode = '22023';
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
  update public.perfiles set nombre = btrim(p_nombre) where id = auth.uid();
  update public.clientes
  set correo = v_correo, telefono = p_telefono, fecha_nacimiento = p_fecha_nacimiento
  where id = auth.uid();
end
$$;

revoke execute on function public.actualizar_mis_datos from public, anon;
grant execute on function public.actualizar_mis_datos to authenticated;
