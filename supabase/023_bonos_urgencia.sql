-- 023_bonos_urgencia.sql — Bonos del 10 % en urgencias para clientes que invitan, usuario estrella y comisión apuntada (se calcula: 15 % de la base menos el descuento).
--   · Urgencia 150 € + IVA. Comisión Socorrón 15 % (22,50 €), de momento solo se APUNTA (se cobrará al lanzar).
--   · Cliente que invita a un amigo y este termina su primer trabajo (o se verifica, si es profesional): 1 bono del 10 %
--     para su próxima urgencia (caduca a los 12 meses). El descuento sale de la comisión: el profesional cobra lo mismo.
--   · 5 invitados válidos = usuario estrella: 10 % en todas sus urgencias, insignia y aviso primero a los mejores profesionales.
-- Se puede ejecutar varias veces.

create or replace function public.comision_pct() returns numeric language sql immutable as $$ select 0.15 $$;
create or replace function public.bono_pct() returns numeric language sql immutable as $$ select 0.10 $$;

alter table public.jobs add column if not exists descuento numeric;
alter table public.jobs add column if not exists aviso_fase smallint;
alter table public.profiles add column if not exists estrella boolean not null default false;

create table if not exists public.bonos (
  id bigserial primary key,
  client_id uuid not null references public.profiles on delete cascade,
  invitado_id uuid references public.profiles on delete set null,
  usado_job uuid,
  created_at timestamptz not null default now(),
  caduca_at timestamptz not null default now() + interval '12 months'
);
alter table public.bonos enable row level security;
revoke all on public.bonos from anon, authenticated;
revoke all on sequence public.bonos_id_seq from anon, authenticated;

grant select (estrella) on public.profiles to authenticated, anon;
-- La insignia estrella se ve en el perfil (se añade la columna al final de la vista)
create or replace view public.profiles_rated with (security_invoker = on) as
  select p.id, p.role, p.name, p.apellidos, p.zone, p.zones, p.town, p.trades, p.bio, p.photos, p.avatar, p.available,
         p.verif_status, p.created_at, r.rating, coalesce(r.reviews_count, 0) as reviews_count, p.estrella
  from public.profiles p
  left join (select to_id, avg(stars)::float as rating, count(*) as reviews_count
             from public.reviews group by to_id) r on r.to_id = p.id;

-- Precio de la urgencia con bono (sustituye a la versión de 022)
create or replace function public.trg_job_seguridad() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); base numeric; bono_id bigint;
begin
  new.urgency := case when new.type = 'urgencia' then 'urgente'
                      when new.urgency in ('pronto','semana','flexible') then new.urgency else 'semana' end;
  new.cumplido := null; new.ausencia := null; new.ausencia_at := null; new.plazo_avisado := false;
  new.accepted_at := null; new.finished_at := null; new.created_at := now(); new.aviso_fase := null;
  new.descuento := null; new.price := null;
  if new.type = 'urgencia' then
    base := precio_urgencia(new.category);
    new.descuento := 0;
    if uid is not null then
      if (select estrella from profiles where id = uid) then
        new.descuento := round(base * bono_pct(), 2);
      else
        update bonos set usado_job = new.id
         where id = (select id from bonos where client_id = uid and usado_job is null and caduca_at > now()
                      order by caduca_at limit 1)
        returning id into bono_id;
        if bono_id is not null then new.descuento := round(base * bono_pct(), 2); end if;
      end if;
    end if;
    new.price := base - new.descuento;
  end if;
  if uid is null then return new; end if;  -- tareas internas

  if not fotos_ok(new.photos, uid) then raise exception 'Foto no válida'; end if;
  if new.type = 'urgencia' then
    if length(trim(coalesce(new.description, ''))) < 20 then
      raise exception 'Describe la avería con un poco más de detalle (qué pasa, dónde, desde cuándo).'; end if;
    if coalesce(array_length(new.photos, 1), 0) = 0 then
      raise exception 'En una urgencia hay que añadir al menos una foto de la avería.'; end if;
  end if;
  if (select count(*) from jobs where client_id = uid and status in ('pendiente','abierta')) >= 5 then
    raise exception 'Tienes demasiadas solicitudes abiertas. Espera a que respondan o cancela alguna.'; end if;
  if (select count(*) from jobs where client_id = uid and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'Has hecho muchas solicitudes hoy. Inténtalo mañana.'; end if;
  if new.type = 'urgencia' then
    if exists (select 1 from jobs where client_id = uid and type = 'urgencia' and status = 'abierta') then
      raise exception 'Ya tienes una urgencia abierta.'; end if;
    if (select count(*) from jobs where client_id = uid and type = 'urgencia' and created_at > now() - interval '24 hours') >= 3 then
      raise exception 'Has pedido muchas urgencias hoy.'; end if;
  end if;
  return new;
end $$;

-- Relanzar o convertir urgencias: límite de 019 + recalcular el bono
create or replace function public.trg_job_relanzar() returns trigger
language plpgsql security definer set search_path = public as $$
declare base numeric; bono_id bigint;
begin
  if auth.uid() is not null and old.type = 'urgencia' and old.status = 'caducada' and new.status = 'abierta'
     and (select count(*) from jobs where client_id = old.client_id and type = 'urgencia'
           and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'Has lanzado muchas urgencias hoy.';
  end if;
  if new.type = 'directa' then
    new.descuento := null;
  elsif old.status = 'caducada' and new.status = 'abierta' then
    -- Al caducar se devolvió el bono: se vuelve a reservar si sigue habiendo
    base := precio_urgencia(new.category);
    new.descuento := 0; new.aviso_fase := null;
    if (select estrella from profiles where id = new.client_id) then
      new.descuento := round(base * bono_pct(), 2);
    else
      update bonos set usado_job = new.id
       where id = (select id from bonos where client_id = new.client_id and usado_job is null and caduca_at > now()
                    order by caduca_at limit 1)
      returning id into bono_id;
      if bono_id is not null then new.descuento := round(base * bono_pct(), 2); end if;
    end if;
    new.price := base - new.descuento;
  end if;
  return new;
end $$;

-- Si la urgencia se cancela, caduca o pasa a solicitud normal, el bono vuelve al cliente
create or replace function public.trg_bono_liberar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('cancelado','caducada') or new.type = 'directa' then
    update bonos set usado_job = null where usado_job = new.id;
  end if;
  return new;
end $$;
drop trigger if exists bono_liberar on public.jobs;
create trigger bono_liberar after update of status, type on public.jobs
  for each row when (old.status is distinct from new.status or old.type is distinct from new.type)
  execute function public.trg_bono_liberar();

-- Premios por invitar: profesionales (021) y ahora también clientes
create or replace function public.dar_premio_ref(invitado uuid, p_tipo text) returns void
language plpgsql security definer set search_path = public as $$
declare p profiles; dias int; meses int; n int;
begin
  select * into p from profiles where id = (select referred_by from profiles where id = invitado and not ref_premiado);
  if p.id is null or p.blocked then return; end if;
  if p_tipo = 'cliente' and (select count(*) from ref_premios where pro_id = p.id and tipo = 'cliente'
                            and created_at > now() - interval '30 days') >= 5 then return; end if;
  update profiles set ref_premiado = true where id = invitado;

  if p.role = 'pro' then
    dias := case when p_tipo = 'profesional' then 30 else 7 end;
    meses := case when p_tipo = 'profesional' then 1 else 0 end;
    update profiles set
      prioridad_hasta = least(greatest(coalesce(prioridad_hasta, now()), now()) + make_interval(days => dias), now() + interval '90 days'),
      meses_gratis = least(meses_gratis + meses, 12)
     where id = p.id;
    insert into ref_premios (pro_id, invitado_id, tipo, dias, meses) values (p.id, invitado, p_tipo, dias, meses);
    perform notify_user(p.id, 'Premio por invitar 🎁',
      case when p_tipo = 'profesional'
           then 'Un profesional que invitaste ya está verificado: +30 días de prioridad y +1 mes gratis.'
           else 'Un cliente que invitaste ha terminado su primer trabajo: +7 días de prioridad.' end,
      '#/perfil');
  else
    insert into ref_premios (pro_id, invitado_id, tipo, dias, meses) values (p.id, invitado, p_tipo, 0, 0);
    insert into bonos (client_id, invitado_id) values (p.id, invitado);
    select count(*) into n from ref_premios where pro_id = p.id;
    if n >= 5 and not p.estrella then
      update profiles set estrella = true where id = p.id;
      perform notify_user(p.id, '¡Eres usuario estrella! ⭐',
        'Has traído 5 personas a Socorrón: 10 % de descuento en todas tus urgencias y aviso preferente a los mejores profesionales.',
        '#/perfil');
    else
      perform notify_user(p.id, 'Tienes un bono del 10 % 🎁',
        'Un amigo que invitaste ya ha usado Socorrón. Tu próxima urgencia tendrá un 10 % de descuento.', '#/perfil');
    end if;
  end if;
end $$;

-- Urgencias de usuarios estrella: primero a los profesionales verificados o con 4,5★ o más; al resto, 5 minutos después
create or replace function public.pro_top(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select verif_status = 'verificado' from profiles where id = uid), false)
      or coalesce((select avg(stars) >= 4.5 from reviews where to_id = uid), false)
$$;

create or replace function public.broadcast_urgencia(j jobs) returns void
language plpgsql security definer set search_path = public as $$
declare p record; es_estrella boolean; solo_top boolean;
begin
  select pr.estrella into es_estrella from profiles pr where pr.id = j.client_id;
  solo_top := coalesce(es_estrella, false) and j.aviso_fase is null;
  for p in select id from profiles where role = 'pro' and available and not blocked
            and j.category = any(trades) and j.zone = any(zones) and id <> j.client_id
            and not blocked_between(id, j.client_id) and not pro_busy(id) and pro_missed(id) < 3
            and (not coalesce(es_estrella, false)
                 or (solo_top and pro_top(id))
                 or (j.aviso_fase = 1 and not pro_top(id))) loop
    perform notify_user(p.id, '🚨 Urgencia: ' || cat_name(j.category) || ' · ' || coalesce(j.price::text, '') || ' €'
                               || case when coalesce(es_estrella, false) then ' · ⭐' else '' end,
      coalesce(nullif(j.town, ''), j.zone) || ' · ' || left(j.description, 80) || ' · caduca en ' || urgencia_minutes() || ' min',
      '#/trabajo/' || j.id);
  end loop;
  if solo_top then update jobs set aviso_fase = 1 where id = j.id; end if;
end $$;

create or replace function public.avisar_resto_estrella() returns void
language plpgsql security definer set search_path = public as $$
declare j jobs;
begin
  for j in select * from jobs where type = 'urgencia' and status = 'abierta' and aviso_fase = 1
            and created_at < now() - interval '5 minutes' loop
    perform broadcast_urgencia(j);
    update jobs set aviso_fase = 2 where id = j.id;
  end loop;
end $$;
do $$ begin perform cron.unschedule('socorron-estrella'); exception when others then null; end $$;
select cron.schedule('socorron-estrella', '* * * * *', 'select public.avisar_resto_estrella()');

-- Datos para la tarjeta de invitar
create or replace function public.mis_invitaciones() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'code', p.ref_code,
    'invitados', (select count(*) from profiles x where x.referred_by = p.id),
    'premiados', (select count(*) from ref_premios r where r.pro_id = p.id),
    'prioridad_hasta', case when p.prioridad_hasta > now() then p.prioridad_hasta end,
    'meses_gratis', p.meses_gratis,
    'estrella', p.estrella,
    'bonos', (select count(*) from bonos b where b.client_id = p.id and b.usado_job is null and b.caduca_at > now()))
  from profiles p where p.id = auth.uid() and mfa_ok()
$$;

-- Admin: comisiones apuntadas y descuentos a compensar (urgencias terminadas)
create or replace function public.admin_comisiones() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'No permitido'; end if;
  return (select coalesce(json_agg(x order by x.mes desc, x.pro), '[]') from (
    select to_char(date_trunc('month', j.finished_at), 'YYYY-MM') as mes, p.name as pro, j.pro_id,
           count(*) as urgencias, sum(j.price) as cobrado, sum(coalesce(j.descuento, 0)) as descuentos,
           sum(round((j.price + coalesce(j.descuento, 0)) * comision_pct(), 2) - coalesce(j.descuento, 0)) as comision
      from jobs j join profiles p on p.id = j.pro_id
     where j.type = 'urgencia' and j.status = 'terminado' and j.finished_at is not null
     group by 1, 2, 3) x);
end $$;

revoke execute on function public.trg_bono_liberar(), public.pro_top(uuid), public.avisar_resto_estrella(),
  public.dar_premio_ref(uuid, text), public.trg_job_seguridad(), public.trg_job_relanzar(),
  public.broadcast_urgencia(jobs) from public, anon, authenticated;
revoke execute on function public.comision_pct(), public.bono_pct(), public.mis_invitaciones(), public.admin_comisiones() from public, anon;
grant execute on function public.mis_invitaciones(), public.admin_comisiones() to authenticated;
