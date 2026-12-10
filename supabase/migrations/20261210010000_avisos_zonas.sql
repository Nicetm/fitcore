-- El cliente avisa desde la app que una zona a cuidar ya no le molesta; el trainer lo revisa en la web.
-- Si lo aprueba, la zona sale de la última evaluación y la app vuelve a proponer ejercicios que la exigen.

create table public.avisos_zona (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  zona text not null check (zona in ('neck', 'shoulder', 'elbow', 'wrist', 'upper-back', 'ribs', 'lumbar', 'hip', 'knee', 'ankle')),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'rechazado')),
  creado_en timestamptz not null default now(),
  resuelto_por uuid references public.perfiles (id),
  resuelto_en timestamptz
);

-- Un solo aviso pendiente por zona y cliente.
create unique index avisos_zona_pendiente on public.avisos_zona (cliente_id, zona) where estado = 'pendiente';

alter table public.avisos_zona enable row level security;
revoke insert, update, delete on public.avisos_zona from anon, authenticated;

create policy "avisos visibles para el cliente y su personal" on public.avisos_zona
  for select to authenticated using (public.puede_ver_cliente(cliente_id));

/** Zonas a cuidar vigentes: las de la última evaluación del cliente. */
create function public.ultima_evaluacion(p_cliente uuid) returns bigint
language sql stable security definer set search_path = ''
as $$
  select id from public.evaluaciones where cliente_id = p_cliente order by fecha desc, id desc limit 1
$$;

/** El cliente avisa que una zona a cuidar ya no le molesta. */
create function public.avisar_zona_sin_molestia(p_zona text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.clientes where id = auth.uid()) then
    raise exception 'Solo los clientes envían este aviso' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.evaluaciones
    where id = public.ultima_evaluacion(auth.uid()) and p_zona = any (zonas_cuidar)
  ) then
    raise exception 'Esa zona no está entre tus zonas a cuidar' using errcode = '22023';
  end if;
  insert into public.avisos_zona (cliente_id, zona) values (auth.uid(), p_zona)
  on conflict (cliente_id, zona) where estado = 'pendiente' do nothing;
end
$$;

/** El admin o el trainer vigente aprueba (quita la zona de la última evaluación) o rechaza el aviso. */
create function public.resolver_aviso_zona(p_aviso bigint, p_aprobar boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_aviso public.avisos_zona;
begin
  select * into v_aviso from public.avisos_zona where id = p_aviso and estado = 'pendiente' for update;
  if not found then
    raise exception 'El aviso ya fue revisado' using errcode = '22023';
  end if;
  if not public.puede_gestionar(v_aviso.cliente_id) then
    raise exception 'Solo el administrador o el trainer del cliente pueden revisarlo' using errcode = '42501';
  end if;

  if p_aprobar then
    update public.evaluaciones
    set zonas_cuidar = array_remove(zonas_cuidar, v_aviso.zona)
    where id = public.ultima_evaluacion(v_aviso.cliente_id);
  end if;

  update public.avisos_zona
  set estado = case when p_aprobar then 'aprobado' else 'rechazado' end, resuelto_por = auth.uid(), resuelto_en = now()
  where id = p_aviso;
end
$$;

revoke execute on function public.ultima_evaluacion, public.avisar_zona_sin_molestia, public.resolver_aviso_zona from public, anon;
grant execute on function public.avisar_zona_sin_molestia, public.resolver_aviso_zona to authenticated;
