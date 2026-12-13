-- 026_llegada.sql — «He llegado» (profesional, con ubicación) y «Está en mi casa» (cliente), con aviso al otro.
-- Se puede ejecutar varias veces.

alter table public.job_address add column if not exists lat double precision;
alter table public.job_address add column if not exists lon double precision;
alter table public.jobs add column if not exists llegada_at timestamptz;
alter table public.jobs add column if not exists llegada_dist int;          -- metros a la dirección (null = sin comprobar)
alter table public.jobs add column if not exists en_casa_at timestamptz;     -- el cliente confirma que está en su casa

-- Distancia en metros entre dos puntos
create or replace function public.distancia_m(lat1 float8, lon1 float8, lat2 float8, lon2 float8) returns int
language sql immutable as $$
  select round(2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2))))::int
$$;

-- El profesional marca que ha llegado. Si la dirección tiene coordenadas, tiene que estar a menos de 2 km (la calle puede ser larga).
create or replace function public.marcar_llegada(job uuid, lat float8 default null, lon float8 default null) returns int
language plpgsql security definer set search_path = public as $$
declare j jobs; a job_address; d int; pname text;
begin
  if not mfa_ok() then raise exception 'Falta el código de verificación'; end if;
  select * into j from jobs where id = job and pro_id = auth.uid() and status = 'aceptado';
  if j.id is null then raise exception 'No se puede marcar'; end if;
  if j.llegada_at is not null then return j.llegada_dist; end if;
  select * into a from job_address where job_id = job;
  if lat is not null and lon is not null and a.lat is not null and a.lon is not null then
    d := distancia_m(lat, lon, a.lat, a.lon);
    if d > 2000 then
      raise exception 'Estás a % km de la dirección del cliente. Márcalo cuando estés allí.', round(d / 1000.0, 1);
    end if;
  end if;
  update jobs set llegada_at = now(), llegada_dist = d where id = job;
  select name into pname from profiles where id = auth.uid();
  perform notify_user(j.client_id, '🚪 ' || coalesce(split_part(pname, ' ', 1), 'El profesional') || ' ha llegado',
    'Está en la puerta para el trabajo de ' || cat_name(j.category) || '.', '#/trabajo/' || j.id);
  return d;
end $$;

-- El cliente confirma que el profesional está en su casa
create or replace function public.confirmar_en_casa(job uuid) returns void
language plpgsql security definer set search_path = public as $$
declare j jobs;
begin
  if not mfa_ok() then raise exception 'Falta el código de verificación'; end if;
  select * into j from jobs where id = job and client_id = auth.uid() and status = 'aceptado';
  if j.id is null then raise exception 'No se puede marcar'; end if;
  if j.en_casa_at is not null then return; end if;
  update jobs set en_casa_at = now() where id = job;
  perform notify_user(j.pro_id, '✅ El cliente confirma que estás en su casa',
    'Trabajo de ' || cat_name(j.category) || '. Cuando termines, márcalo como terminado.', '#/trabajo/' || j.id);
end $$;

-- Nadie cambia estos campos a mano
create or replace function public.trg_job_llegada() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.llegada_at := null; new.llegada_dist := null; new.en_casa_at := null;
  end if;
  return new;
end $$;
drop trigger if exists job_llegada on public.jobs;
create trigger job_llegada before insert on public.jobs for each row execute function public.trg_job_llegada();

-- Ver la llegada (jobs tiene permiso de lectura por tabla; job_address lo controla su política)
revoke execute on function public.marcar_llegada(uuid, float8, float8), public.confirmar_en_casa(uuid),
  public.trg_job_llegada(), public.distancia_m(float8, float8, float8, float8) from public, anon;
revoke execute on function public.trg_job_llegada() from authenticated;
grant execute on function public.marcar_llegada(uuid, float8, float8), public.confirmar_en_casa(uuid) to authenticated;
