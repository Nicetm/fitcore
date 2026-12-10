-- Recuperación de clave por correo: el cliente pide un código con su RUT y crea una clave nueva.
-- Por eso el correo pasa a ser obligatorio para los clientes nuevos.

-- Correo obligatorio y con formato válido. `not valid` no revisa los clientes ya creados:
-- el personal les completa el correo con `actualizar_contacto`.
alter table public.clientes
  add constraint clientes_correo_obligatorio check (correo is not null) not valid,
  add constraint clientes_correo_formato check (correo ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') not valid;

/** Código de recuperación vigente por cliente. Solo lo usa la función `recuperar-clave` (service_role). */
create table public.recuperaciones_clave (
  cliente_id uuid primary key references public.clientes (id) on delete cascade,
  codigo_hash text not null,
  expira_en timestamptz not null,
  intentos integer not null default 0,
  enviado_en timestamptz not null default now()
);

alter table public.recuperaciones_clave enable row level security;
revoke all on public.recuperaciones_clave from anon, authenticated;

/** El admin o el trainer vigente corrigen el correo y el teléfono del cliente. */
create function public.actualizar_contacto(p_cliente uuid, p_correo text, p_telefono text) returns void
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
  update public.clientes set correo = v_correo, telefono = nullif(btrim(p_telefono), '') where id = p_cliente;
  if not found then
    raise exception 'Cliente no encontrado' using errcode = '22023';
  end if;
end
$$;

revoke execute on function public.actualizar_contacto from public, anon;
grant execute on function public.actualizar_contacto to authenticated;
