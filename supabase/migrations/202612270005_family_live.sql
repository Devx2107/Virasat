-- Only authenticated members may join or publish presence to their family room.
-- Room payloads contain movement only; discovery rows continue to use their own RLS.
create policy virasat_family_presence_read on realtime.messages
for select to authenticated using (
  extension = 'presence' and exists (
    select 1 from public.virasat_family_members m
    where m.user_id = (select auth.uid())
      and realtime.topic() = 'virasat:family:' || m.family_id::text
  )
);
create policy virasat_family_presence_write on realtime.messages
for insert to authenticated with check (
  extension = 'presence' and exists (
    select 1 from public.virasat_family_members m
    where m.user_id = (select auth.uid())
      and realtime.topic() = 'virasat:family:' || m.family_id::text
  )
);

-- Changes are delivered only to clients allowed by discovery_read. Do not
-- publish DELETE events to clients: Postgres Changes cannot RLS-filter deletes.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                 and schemaname = 'public' and tablename = 'virasat_family_discoveries') then
    alter publication supabase_realtime add table public.virasat_family_discoveries;
  end if;
end $$;
