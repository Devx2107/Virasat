-- Share source selections, never copied AI text: every viewer must still have
-- access to every source. They can generate their own comparison.
create table public.virasat_shared_investigations (
  investigation_id uuid primary key references public.virasat_investigations(id) on delete cascade,
  owner_id uuid not null references auth.users(id),
  family_id uuid not null references public.virasat_families(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  memory_ids uuid[] not null check (cardinality(memory_ids) between 2 and 6),
  created_at timestamptz not null default now()
);
alter table public.virasat_shared_investigations enable row level security;
revoke all on public.virasat_shared_investigations from public, anon, authenticated;
grant select, insert, delete on public.virasat_shared_investigations to authenticated;
create policy shared_investigation_read on public.virasat_shared_investigations for select to authenticated using (
  virasat_private.is_member(family_id) and
  (select count(distinct m.id) from public.virasat_family_memories m where m.family_id = virasat_shared_investigations.family_id and m.audience = 'family' and m.id = any(virasat_shared_investigations.memory_ids)) = cardinality(memory_ids)
);
create policy shared_investigation_create on public.virasat_shared_investigations for insert to authenticated with check (
  owner_id = (select auth.uid()) and virasat_private.is_member(family_id) and
  exists(select 1 from public.virasat_investigations i where i.id = investigation_id and i.owner_id = (select auth.uid()) and i.family_id = virasat_shared_investigations.family_id and i.memory_ids = virasat_shared_investigations.memory_ids and i.title = virasat_shared_investigations.title) and
  (select count(distinct m.id) from public.virasat_family_memories m where m.family_id = virasat_shared_investigations.family_id and m.audience = 'family' and m.id = any(virasat_shared_investigations.memory_ids)) = cardinality(memory_ids)
);
create policy shared_investigation_delete on public.virasat_shared_investigations for delete to authenticated using (owner_id = (select auth.uid()));
