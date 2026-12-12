-- Gestión del personal por el administrador: editar nombre, rol y WhatsApp, ver el correo con que entra
-- cada uno y restablecer su clave. El correo (usuario de ingreso) lo cambia la Edge Function
-- `editar-personal`, porque vive en el sistema de autenticación.

/** Correo con que entra a la web cada persona del personal. Solo admin. */
create function public.correos_personal()
returns table (id uuid, correo text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador ve los correos del personal' using errcode = '42501';
  end if;
  return query
  select p.id, u.email::text
  from public.perfiles p join auth.users u on u.id = p.id
  where p.rol in ('admin', 'trainer', 'recepcion');
end
$$;

/**
 * Edita a una persona del personal. Reglas al cambiar el rol:
 * - nadie se cambia el rol a sí mismo (no se queda sin acceso por error);
 * - un trainer con alumnos no deja de ser trainer hasta reasignarlos;
 * - siempre queda al menos un administrador activo.
 * Si deja de ser trainer, sus horarios publicados se borran: ya no acompaña.
 */
create function public.editar_personal(p_persona uuid, p_nombre text, p_rol public.rol, p_telefono text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actual public.rol;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador edita al personal' using errcode = '42501';
  end if;
  select rol into v_actual from public.perfiles where id = p_persona;
  if v_actual is null or v_actual = 'cliente' then
    raise exception 'La persona no es del personal' using errcode = '22023';
  end if;
  if p_rol is null or p_rol = 'cliente' then
    raise exception 'Rol inválido' using errcode = '22023';
  end if;
  if coalesce(btrim(p_nombre), '') = '' then
    raise exception 'El nombre no puede quedar vacío' using errcode = '22023';
  end if;
  if p_telefono is not null and p_telefono !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Teléfono inválido' using errcode = '22023';
  end if;

  if p_rol <> v_actual then
    if p_persona = auth.uid() then
      raise exception 'No puedes cambiar tu propio rol' using errcode = '22023';
    end if;
    if v_actual = 'trainer' and exists (select 1 from public.asignaciones where trainer_id = p_persona and hasta is null) then
      raise exception 'El trainer tiene alumnos asignados: reasígnalos antes de cambiarle el rol' using errcode = '22023';
    end if;
    if v_actual = 'admin' and not exists (
      select 1 from public.perfiles where rol = 'admin' and activo and id <> p_persona
    ) then
      raise exception 'Debe quedar al menos un administrador activo' using errcode = '22023';
    end if;
    if v_actual = 'trainer' then
      delete from public.disponibilidad_trainer where trainer_id = p_persona;
      delete from public.bloques_acompanamiento where trainer_id = p_persona and acompanamiento_id is null;
    end if;
  end if;

  update public.perfiles set nombre = btrim(p_nombre), rol = p_rol, telefono = p_telefono where id = p_persona;
end
$$;

/**
 * Quién puede dar una clave temporal a otra persona: el admin a cualquiera menos a sí mismo (usa Mi perfil);
 * el trainer, a sus alumnos.
 */
create function public.puede_restablecer_clave(p_persona uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_persona <> auth.uid() and (
    public.es_admin()
    or exists (select 1 from public.clientes where id = p_persona) and public.puede_gestionar(p_persona)
  )
$$;

revoke execute on function public.correos_personal, public.editar_personal, public.puede_restablecer_clave from public, anon;
grant execute on function public.correos_personal, public.editar_personal, public.puede_restablecer_clave to authenticated;
