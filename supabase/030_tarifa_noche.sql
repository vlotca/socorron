-- 030: urgencias a 200 € + IVA de noche (20:00-8:00), fines de semana (sábado y domingo) y festivos; 150 € el resto.
-- Hora de España peninsular. Festivos en la tabla festivos (se pueden añadir más desde el SQL Editor).
-- Se puede ejecutar varias veces.
create table if not exists public.festivos (fecha date primary key, nombre text not null);
alter table public.festivos enable row level security;
drop policy if exists "todos leen" on public.festivos;
create policy "todos leen" on public.festivos for select using (true);
grant select on public.festivos to anon, authenticated;

insert into public.festivos (fecha, nombre) values
  ('2026-01-01','Año Nuevo'), ('2026-01-06','Reyes'), ('2026-04-02','Jueves Santo'), ('2026-04-03','Viernes Santo'),
  ('2026-05-01','Fiesta del Trabajo'), ('2026-08-15','Asunción'), ('2026-10-12','Fiesta Nacional'), ('2026-11-02','Todos los Santos (traslado)'),
  ('2026-12-07','Constitución (traslado)'), ('2026-12-08','Inmaculada'), ('2026-12-25','Navidad'),
  ('2027-01-01','Año Nuevo'), ('2027-01-06','Reyes'), ('2027-03-25','Jueves Santo'), ('2027-03-26','Viernes Santo'),
  ('2027-05-01','Fiesta del Trabajo'), ('2027-08-15','Asunción'), ('2027-10-12','Fiesta Nacional'), ('2027-11-01','Todos los Santos'),
  ('2027-12-06','Constitución'), ('2027-12-08','Inmaculada'), ('2027-12-25','Navidad')
on conflict (fecha) do nothing;

create or replace function public.tarifa_noche(t timestamptz default now()) returns boolean
language sql stable security definer set search_path = public as $$
  select extract(hour from t at time zone 'Europe/Madrid') < 8
      or extract(hour from t at time zone 'Europe/Madrid') >= 20
      or extract(isodow from t at time zone 'Europe/Madrid') in (6, 7)
      or exists (select 1 from festivos where fecha = (t at time zone 'Europe/Madrid')::date)
$$;

-- Si se cambian los precios: cambiar también src/config.js (PRECIO_URGENCIA y PRECIO_URGENCIA_NOCHE)
create or replace function public.precio_urgencia(cat text) returns numeric
language sql stable security definer set search_path = public as $$
  select case when tarifa_noche() then 200::numeric else 150::numeric end
$$;

-- Para que la app enseñe el precio correcto antes de pedir
create or replace function public.tarifa_urgencia() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('noche', tarifa_noche(), 'precio', precio_urgencia(null))
$$;

revoke execute on function public.tarifa_noche(timestamptz), public.precio_urgencia(text), public.tarifa_urgencia() from public, anon;
grant execute on function public.tarifa_urgencia() to authenticated;
