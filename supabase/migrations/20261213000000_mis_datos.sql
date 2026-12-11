-- El cliente actualiza desde la app su correo (por donde recupera la clave) y su teléfono.
-- Nombre, RUT y fecha de nacimiento los corrige el personal del gimnasio.

create function public.actualizar_mis_datos(p_correo text, p_telefono text) returns void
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
  update public.clientes set correo = v_correo, telefono = p_telefono where id = auth.uid();
end
$$;

revoke execute on function public.actualizar_mis_datos from public, anon;
grant execute on function public.actualizar_mis_datos to authenticated;
