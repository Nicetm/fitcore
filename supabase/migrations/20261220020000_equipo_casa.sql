-- Equipo en casa: lo marca el alumno desde la app (él sabe qué tiene) y el trainer lo ve al armar el plan
-- de casa. Deja de ser parte de la evaluación, que queda para el estado físico y el seguimiento.

alter table public.clientes
  add column equipo_casa text[] not null default '{}'
    -- Igual que HOME_EQUIPMENT en packages/shared/src/catalog.ts.
    check (equipo_casa <@ array['barbell', 'dumbbell', 'bench', 'rack', 'pullup-bar', 'bands', 'kettlebell', 'trx']);

-- Se conserva lo que el trainer anotó en la última evaluación (sin máquinas ni poleas, que no son de casa).
update public.clientes c
set equipo_casa = array(
  select item from unnest(e.equipo_casa) item
  where item = any (array['barbell', 'dumbbell', 'bench', 'rack', 'pullup-bar', 'bands', 'kettlebell', 'trx'])
)
from (
  select distinct on (cliente_id) cliente_id, equipo_casa from public.evaluaciones order by cliente_id, fecha desc, id desc
) e
where e.cliente_id = c.id;

alter table public.evaluaciones drop column equipo_casa;

/** El alumno marca el equipo que tiene en casa (`p_equipo`: lista de HOME_EQUIPMENT). */
create function public.guardar_mi_equipo_casa(p_equipo text[]) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.mi_rol() is distinct from 'cliente' then
    raise exception 'Solo el alumno marca su equipo en casa' using errcode = '42501';
  end if;
  if not coalesce(p_equipo, '{}') <@ array['barbell', 'dumbbell', 'bench', 'rack', 'pullup-bar', 'bands', 'kettlebell', 'trx'] then
    raise exception 'Equipo inválido' using errcode = '22023';
  end if;
  update public.clientes set equipo_casa = array(select distinct unnest(coalesce(p_equipo, '{}'))) where id = auth.uid();
end
$$;

revoke execute on function public.guardar_mi_equipo_casa from public, anon;
grant execute on function public.guardar_mi_equipo_casa to authenticated;
