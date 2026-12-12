-- 022_urgencia_fotos.sql — En las urgencias son obligatorias al menos 1 foto y una descripción de la avería (20 caracteres o más).
-- Repite la función de 019 añadiendo esa comprobación. Se puede ejecutar varias veces.
create or replace function public.trg_job_seguridad() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  -- Valores que nunca decide el cliente
  new.price := case when new.type = 'urgencia' then precio_urgencia(new.category) else null end;
  new.urgency := case when new.type = 'urgencia' then 'urgente'
                      when new.urgency in ('pronto','semana','flexible') then new.urgency else 'semana' end;
  new.cumplido := null; new.ausencia := null; new.ausencia_at := null; new.plazo_avisado := false;
  new.accepted_at := null; new.finished_at := null; new.created_at := now();
  if uid is null then return new; end if;  -- tareas internas

  if not fotos_ok(new.photos, uid) then raise exception 'Foto no válida'; end if;
  if new.type = 'urgencia' then
    if length(trim(coalesce(new.description, ''))) < 20 then
      raise exception 'Describe la avería con un poco más de detalle (qué pasa, dónde, desde cuándo).'; end if;
    if coalesce(array_length(new.photos, 1), 0) = 0 then
      raise exception 'En una urgencia hay que añadir al menos una foto de la avería.'; end if;
  end if;
  -- Límites contra el abuso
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
revoke execute on function public.trg_job_seguridad() from public, anon, authenticated;
