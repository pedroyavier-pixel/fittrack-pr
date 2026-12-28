-- La aplicación usa operaciones sobre filas. No necesita privilegios de DDL.
-- Respetar la lectura exclusiva de step_days y las tablas internas del servidor.
do $$
declare
  target regclass;
begin
  for target in
    select c.oid::regclass from pg_class c
    where c.relnamespace = 'public'::regnamespace
      and c.relkind = 'r' and starts_with(c.relname, 'fittrack_')
  loop
    execute format('revoke all on table %s from public, anon', target);
    execute format('revoke truncate, references, trigger on table %s from authenticated', target);
    if not (select relrowsecurity from pg_class where oid = target) then
      raise exception 'Falta RLS en %', target;
    end if;
  end loop;
end
$$;

-- Solo lo invocan los triggers ya instalados.
revoke execute on function public.fittrack_touch_updated_at() from public, anon, authenticated;

-- Acceso explícito para los nuevos objetos de la aplicación.
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;
-- PostgreSQL también concede EXECUTE a PUBLIC de forma global al crear funciones.
-- Revocarlo en cada nueva función antes de otorgar permisos específicos por rol.
