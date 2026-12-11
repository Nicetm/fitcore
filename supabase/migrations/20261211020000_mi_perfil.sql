-- Cada persona del personal edita sus propios datos desde la web (nombre y WhatsApp).
-- La clave se cambia con Supabase Auth; el correo de ingreso lo administra el gimnasio.

create function public.actualizar_mi_perfil(p_nombre text, p_telefono text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.mi_rol() not in ('admin', 'trainer') then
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

revoke execute on function public.actualizar_mi_perfil from public, anon;
grant execute on function public.actualizar_mi_perfil to authenticated;
