-- ISOLATED EMPTY TEST DATABASE ONLY. Never run against a Supabase project.
create role anon;
create role authenticated;
create schema auth;
create schema virasat_private;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth, virasat_private to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.virasat_families (id uuid primary key);
create table public.virasat_family_members (family_id uuid, user_id uuid);
create function virasat_private.is_member(target_family uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.virasat_family_members m where m.family_id = target_family and m.user_id = auth.uid())
$$;
grant execute on function virasat_private.is_member(uuid) to authenticated;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into public.virasat_families values ('10000000-0000-0000-0000-000000000001');
insert into public.virasat_family_members values
  ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');
