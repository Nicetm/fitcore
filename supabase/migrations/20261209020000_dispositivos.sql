-- Teléfonos de los clientes para enviar notificaciones (Firebase Cloud Messaging).
-- El cliente registra y quita su propio teléfono; solo el servidor lee los tokens para enviar.

create table public.dispositivos (
  token text primary key check (length(token) between 20 and 4096),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  plataforma text not null check (plataforma in ('android', 'ios')),
  actualizado_en timestamptz not null default now()
);
create index dispositivos_cliente on public.dispositivos (cliente_id);

alter table public.dispositivos enable row level security;
revoke all on public.dispositivos from anon, authenticated;

/**
 * Asocia el teléfono al cliente con sesión iniciada. Si el mismo teléfono lo usaba otra persona,
 * el token pasa al cliente actual para que la anterior no siga recibiendo avisos aquí.
 */
create function public.registrar_dispositivo(p_token text, p_plataforma text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.clientes where id = auth.uid()) then
    raise exception 'Solo los clientes registran su teléfono' using errcode = '42501';
  end if;
  insert into public.dispositivos (token, cliente_id, plataforma)
  values (p_token, auth.uid(), p_plataforma)
  on conflict (token) do update set cliente_id = excluded.cliente_id, plataforma = excluded.plataforma, actualizado_en = now();
end
$$;

/** Al cerrar sesión el teléfono deja de recibir avisos de esa cuenta. */
create function public.quitar_dispositivo(p_token text) returns void
language sql security definer set search_path = ''
as $$ delete from public.dispositivos where token = p_token and cliente_id = auth.uid() $$;

revoke execute on function public.registrar_dispositivo, public.quitar_dispositivo from public, anon;
grant execute on function public.registrar_dispositivo, public.quitar_dispositivo to authenticated;
