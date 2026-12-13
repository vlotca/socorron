-- 027: nuevo servicio «Cambio bañera por plato de ducha» (solo presupuesto, nunca urgencia)
create or replace function public.cat_name(c text) returns text language sql immutable as $$
  select case c when 'fontaneria' then 'Fontanería' when 'electricidad' then 'Electricidad'
    when 'albanileria' then 'Albañilería' when 'carpinteria' then 'Carpintería'
    when 'pintura' then 'Pintura' when 'manitas' then 'Manitas'
    when 'banera_ducha' then 'Cambio bañera por plato de ducha' else c end $$;

create or replace function public.trg_cat_sin_urgencia() returns trigger
language plpgsql as $$
begin
  if new.type = 'urgencia' and new.category in ('banera_ducha') then
    raise exception 'Este servicio no se puede pedir como urgencia. Pide presupuesto.';
  end if;
  return new;
end $$;
revoke execute on function public.trg_cat_sin_urgencia() from public, anon, authenticated;

drop trigger if exists cat_sin_urgencia on public.jobs;
create trigger cat_sin_urgencia before insert on public.jobs
  for each row execute function public.trg_cat_sin_urgencia();
