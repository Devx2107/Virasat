-- A discovery is visible only through the same RLS-filtered memory as its source.
create table public.virasat_family_discoveries (
  memory_id uuid primary key references public.virasat_family_memories(id) on delete cascade,
  discovered_by uuid not null references auth.users(id),
  discovered_at timestamptz not null default now()
);
alter table public.virasat_family_discoveries enable row level security;
revoke all on public.virasat_family_discoveries from public, anon, authenticated;
grant select, insert on public.virasat_family_discoveries to authenticated;
create policy discovery_read on public.virasat_family_discoveries for select to authenticated using (
  exists(select 1 from public.virasat_family_memories m where m.id = memory_id)
);
create policy discovery_create on public.virasat_family_discoveries for insert to authenticated with check (
  discovered_by = (select auth.uid()) and exists(select 1 from public.virasat_family_memories m where m.id = memory_id)
);
