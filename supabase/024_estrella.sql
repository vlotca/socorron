-- 024_estrella.sql — Usuario estrella: 10 % en su primera urgencia como estrella y 5 % en las siguientes.
-- (Antes, en 023: 10 % en todas.) Bonos normales: 10 %, solo urgencias, 12 meses. Ejecutar después de 023.
-- Se puede ejecutar varias veces.

alter table public.profiles add column if not exists estrella_primera_usada boolean not null default false;
alter table public.jobs add column if not exists bono_tipo text check (bono_tipo in ('bono','estrella10','estrella5'));

-- Calcula y reserva el descuento de una urgencia nueva o relanzada
create or replace function public.reservar_descuento(cli uuid, job uuid, base numeric, out descuento numeric, out tipo text)
language plpgsql security definer set search_path = public as $$
declare p profiles; bono_id bigint;
begin
  descuento := 0; tipo := null;
  select * into p from profiles where id = cli;
  if p.id is null then return; end if;
  if p.estrella and not p.estrella_primera_usada then
    update profiles set estrella_primera_usada = true where id = cli;
    descuento := round(base * 0.10, 2); tipo := 'estrella10'; return;
  end if;
  update bonos set usado_job = job
   where id = (select id from bonos where client_id = cli and usado_job is null and caduca_at > now()
                order by caduca_at limit 1)
  returning id into bono_id;
  if bono_id is not null then descuento := round(base * bono_pct(), 2); tipo := 'bono'; return; end if;
  if p.estrella then descuento := round(base * 0.05, 2); tipo := 'estrella5'; end if;
end $$;

create or replace function public.trg_job_seguridad() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); base numeric; d record;
begin
  new.urgency := case when new.type = 'urgencia' then 'urgente'
                      when new.urgency in ('pronto','semana','flexible') then new.urgency else 'semana' end;
  new.cumplido := null; new.ausencia := null; new.ausencia_at := null; new.plazo_avisado := false;
  new.accepted_at := null; new.finished_at := null; new.created_at := now(); new.aviso_fase := null;
  new.descuento := null; new.price := null; new.bono_tipo := null;
  if new.type = 'urgencia' then
    base := precio_urgencia(new.category);
    new.descuento := 0;
    if uid is not null then
      select * into d from reservar_descuento(uid, new.id, base);
      new.descuento := d.descuento; new.bono_tipo := d.tipo;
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

create or replace function public.trg_job_relanzar() returns trigger
language plpgsql security definer set search_path = public as $$
declare base numeric; d record;
begin
  if auth.uid() is not null and old.type = 'urgencia' and old.status = 'caducada' and new.status = 'abierta'
     and (select count(*) from jobs where client_id = old.client_id and type = 'urgencia'
           and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'Has lanzado muchas urgencias hoy.';
  end if;
  if new.type = 'directa' then
    new.descuento := null; new.bono_tipo := null;
  elsif old.status = 'caducada' and new.status = 'abierta' then
    base := precio_urgencia(new.category);
    select * into d from reservar_descuento(new.client_id, new.id, base);
    new.descuento := d.descuento; new.bono_tipo := d.tipo; new.aviso_fase := null;
    new.price := base - new.descuento;
  end if;
  return new;
end $$;

-- Al cancelar, caducar o pasar a solicitud normal se devuelve lo reservado
create or replace function public.trg_bono_liberar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('cancelado','caducada') or new.type = 'directa' then
    update bonos set usado_job = null where usado_job = new.id;
    if old.bono_tipo = 'estrella10' then
      update profiles set estrella_primera_usada = false where id = new.client_id;
    end if;
  end if;
  return new;
end $$;

-- Aviso al hacerse estrella con el texto nuevo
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
        'Has traído 5 personas a Socorrón: 10 % en tu próxima urgencia, 5 % en todas las siguientes y aviso preferente a los mejores profesionales.',
        '#/perfil');
    else
      perform notify_user(p.id, 'Tienes un bono del 10 % 🎁',
        'Un amigo que invitaste ya ha usado Socorrón. Tu próxima urgencia tendrá un 10 % de descuento.', '#/perfil');
    end if;
  end if;
end $$;

create or replace function public.mis_invitaciones() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'code', p.ref_code,
    'invitados', (select count(*) from profiles x where x.referred_by = p.id),
    'premiados', (select count(*) from ref_premios r where r.pro_id = p.id),
    'prioridad_hasta', case when p.prioridad_hasta > now() then p.prioridad_hasta end,
    'meses_gratis', p.meses_gratis,
    'estrella', p.estrella,
    'estrella_pct', case when not p.estrella then 0 when p.estrella_primera_usada then 5 else 10 end,
    'bonos', (select count(*) from bonos b where b.client_id = p.id and b.usado_job is null and b.caduca_at > now()))
  from profiles p where p.id = auth.uid() and mfa_ok()
$$;

revoke execute on function public.reservar_descuento(uuid, uuid, numeric), public.trg_job_seguridad(),
  public.trg_job_relanzar(), public.trg_bono_liberar(), public.dar_premio_ref(uuid, text) from public, anon, authenticated;
revoke execute on function public.mis_invitaciones() from public, anon;
grant execute on function public.mis_invitaciones() to authenticated;
