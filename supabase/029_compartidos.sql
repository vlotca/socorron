-- 029: registro de dónde comparte cada usuario (perfil público o invitación) para verlo en Admin › Compartidos
-- Se puede ejecutar varias veces.
create table if not exists public.compartidos (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  red text not null check (red in ('WhatsApp','Facebook','X','Email','Instagram','YouTube','TikTok','enlace')),
  que text not null check (que in ('perfil','invitacion')),
  created_at timestamptz not null default now()
);
create index if not exists compartidos_user on public.compartidos(user_id, created_at);
alter table public.compartidos enable row level security;
drop policy if exists "apunto lo mío" on public.compartidos;
create policy "apunto lo mío" on public.compartidos for insert to authenticated with check (user_id = auth.uid());
revoke all on public.compartidos from anon, authenticated;
grant insert (red, que) on public.compartidos to authenticated;

-- Límite: 100 al día por usuario (evita llenar la tabla)
create or replace function public.trg_compartidos_limite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.created_at := now();
  if (select count(*) from compartidos where user_id = new.user_id and created_at > now() - interval '1 day') >= 100 then
    return null; -- se ignora sin error
  end if;
  return new;
end $$;
drop trigger if exists compartidos_limite on public.compartidos;
create trigger compartidos_limite before insert on public.compartidos for each row execute function public.trg_compartidos_limite();

-- Admin: por usuario, cuántas veces ha compartido en cada red
create or replace function public.admin_compartidos() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'No permitido'; end if;
  return (select coalesce(json_agg(x order by x.ultimo desc), '[]') from (
    select c.user_id, p.name, p.role, count(*) as total, max(c.created_at) as ultimo,
           (select json_object_agg(red, n) from (select red, count(*) n from compartidos where user_id = c.user_id group by red) r) as redes,
           count(*) filter (where c.que = 'perfil') as perfil, count(*) filter (where c.que = 'invitacion') as invitacion
      from compartidos c join profiles p on p.id = c.user_id
     group by c.user_id, p.name, p.role) x);
end $$;

revoke execute on function public.trg_compartidos_limite() from public, anon, authenticated;
revoke execute on function public.admin_compartidos() from public, anon;
grant execute on function public.admin_compartidos() to authenticated;
