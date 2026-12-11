-- El teléfono del cliente se guarda en formato internacional (+56912345678), igual que el del personal.
-- `not valid`: no revisa los ya guardados; los nuevos y los editados deben cumplirlo.

alter table public.clientes
  add constraint clientes_telefono_formato check (telefono is null or telefono ~ '^\+[1-9][0-9]{7,14}$') not valid;

/** El admin o el trainer vigente corrigen el correo y el teléfono del cliente. */
create or replace function public.actualizar_contacto(p_cliente uuid, p_correo text, p_telefono text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_correo text := lower(btrim(p_correo));
begin
  if not public.puede_gestionar(p_cliente) then
    raise exception 'Solo el administrador o el trainer del cliente pueden cambiar sus datos' using errcode = '42501';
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
