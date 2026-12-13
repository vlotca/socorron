-- 025_validado.sql — Bonos y estrella según lo decidido el 13 dic (ejecutar después de 023 y 024):
--   · Bono del 10 % por cada invitado VALIDADO, es decir, que genera un cobro para Socorrón:
--       - cliente invitado: termina una urgencia o un profesional acepta su solicitud (contacto pagado);
--       - profesional invitado por un cliente: termina una urgencia o acepta una solicitud.
--   · Usuario estrella (5 validados): 5 % en todas sus urgencias (sin el 10 % especial de 024).
--   · Los profesionales que invitan siguen igual (premio cuando su invitado se verifica, ver 021).
-- Se puede ejecutar varias veces.

create or replace function public.reservar_descuento(cli uuid, job uuid, base numeric, out descuento numeric, out tipo text)
language plpgsql security definer set search_path = public as $$
declare p profiles; bono_id bigint;
begin
  descuento := 0; tipo := null;
  select * into p from profiles where id = cli;
  if p.id is null then return; end if;
  update bonos set usado_job = job
   where id = (select id from bonos where client_id = cli and usado_job is null and caduca_at > now()
                order by caduca_at limit 1)
  returning id into bono_id;
  if bono_id is not null then descuento := round(base * bono_pct(), 2); tipo := 'bono'; return; end if;
  if p.estrella then descuento := round(base * 0.05, 2); tipo := 'estrella5'; end if;
end $$;

-- Validación por cobro
create or replace function public.trg_ref_trabajo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.type = 'urgencia' and new.status = 'terminado' and old.status is distinct from 'terminado')
     or (new.type = 'directa' and new.status = 'aceptado' and old.status = 'pendiente') then
    if exists (select 1 from profiles where id = new.client_id and referred_by is not null and not ref_premiado) then
      perform dar_premio_ref(new.client_id, 'cliente');
    end if;
    -- Profesional invitado por un cliente: cuenta cuando genera su primer cobro
    if new.pro_id is not null and exists (
         select 1 from profiles x join profiles inv on inv.id = x.referred_by
          where x.id = new.pro_id and not x.ref_premiado and inv.role = 'cliente') then
      perform dar_premio_ref(new.pro_id, 'profesional');
    end if;
  end if;
  return new;
end $$;

-- La verificación solo premia cuando quien invitó es profesional
create or replace function public.trg_ref_verificado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.verif_status = 'verificado' and old.verif_status is distinct from 'verificado'
     and new.role = 'pro' and new.referred_by is not null and not new.ref_premiado
     and (select role from profiles where id = new.referred_by) = 'pro' then
    perform dar_premio_ref(new.id, 'profesional');
  end if;
  return new;
end $$;

-- Textos de los avisos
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
           else 'Un cliente que invitaste ya ha usado Socorrón: +7 días de prioridad.' end,
      '#/perfil');
  else
    insert into ref_premios (pro_id, invitado_id, tipo, dias, meses) values (p.id, invitado, p_tipo, 0, 0);
    insert into bonos (client_id, invitado_id) values (p.id, invitado);
    select count(*) into n from ref_premios where pro_id = p.id;
    if n >= 5 and not p.estrella then
      update profiles set estrella = true where id = p.id;
      perform notify_user(p.id, '¡Eres usuario estrella! ⭐',
        'Has traído 5 personas a Socorrón: 5 % de descuento en todas tus urgencias y aviso preferente a los mejores profesionales. Además, tienes un bono del 10 % para tu próxima urgencia.',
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
    'estrella_pct', case when p.estrella then 5 else 0 end,
    'bonos', (select count(*) from bonos b where b.client_id = p.id and b.usado_job is null and b.caduca_at > now()))
  from profiles p where p.id = auth.uid() and mfa_ok()
$$;

revoke execute on function public.reservar_descuento(uuid, uuid, numeric), public.trg_ref_trabajo(),
  public.trg_ref_verificado(), public.dar_premio_ref(uuid, text) from public, anon, authenticated;
revoke execute on function public.mis_invitaciones() from public, anon;
grant execute on function public.mis_invitaciones() to authenticated;
