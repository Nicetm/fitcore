-- WhatsApp del personal, para que el cliente escriba a su trainer desde la app.
-- Se guarda en formato internacional (+56912345678), el que usa wa.me.

alter table public.perfiles
  add column telefono text check (telefono is null or telefono ~ '^\+[1-9][0-9]{7,14}$');

/** El admin registra el WhatsApp de cualquier persona del personal; cada uno puede cambiar el suyo. */
create function public.actualizar_telefono_personal(p_persona uuid, p_telefono text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.mi_rol() is distinct from 'admin' and p_persona is distinct from auth.uid() then
    raise exception 'Solo el administrador puede cambiar el teléfono de otra persona' using errcode = '42501';
  end if;
  if p_telefono is not null and p_telefono !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Teléfono inválido' using errcode = '22023';
  end if;
  update public.perfiles set telefono = p_telefono where id = p_persona and rol in ('admin', 'trainer');
  if not found then
    raise exception 'La persona no es parte del personal' using errcode = '22023';
  end if;
end
$$;

/** Trainer vigente del cliente que consulta: su nombre y WhatsApp (el cliente no ve los perfiles del personal). */
create function public.mi_trainer() returns table (nombre text, telefono text)
language sql stable security definer set search_path = ''
as $$
  select p.nombre, p.telefono
  from public.asignaciones a
  join public.perfiles p on p.id = a.trainer_id
  where a.cliente_id = auth.uid() and a.hasta is null
$$;

revoke execute on function public.actualizar_telefono_personal, public.mi_trainer from public, anon;
grant execute on function public.actualizar_telefono_personal, public.mi_trainer to authenticated;
