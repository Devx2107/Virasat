-- Account-scoped recordings and investigation source lists.
-- Audio is stored in a separate RLS-protected table, not a public bucket.
create table public.virasat_voice_recordings (
  memory_id uuid primary key references public.virasat_family_memories(id) on delete cascade,
  audio_base64 text not null check (length(audio_base64) between 1 and 5600000),
  mime_type text not null check (mime_type in ('audio/webm','audio/ogg','audio/mp4'))
);
alter table public.virasat_voice_recordings enable row level security;
revoke all on public.virasat_voice_recordings from public, anon, authenticated;
grant select, insert, delete on public.virasat_voice_recordings to authenticated;
create policy recording_read on public.virasat_voice_recordings for select to authenticated using (
  exists(select 1 from public.virasat_family_memories m where m.id = memory_id)
);
create policy recording_create on public.virasat_voice_recordings for insert to authenticated with check (
  exists(select 1 from public.virasat_family_memories m where m.id = memory_id and m.author_id = (select auth.uid()))
);
create policy recording_delete on public.virasat_voice_recordings for delete to authenticated using (
  exists(select 1 from public.virasat_family_memories m where m.id = memory_id and m.author_id = (select auth.uid()))
);

create table public.virasat_investigations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.virasat_families(id) on delete cascade,
  owner_id uuid not null references auth.users(id),
  title text not null check (length(trim(title)) between 1 and 120),
  memory_ids uuid[] not null check (cardinality(memory_ids) between 2 and 6),
  created_at timestamptz not null default now()
);
alter table public.virasat_investigations enable row level security;
revoke all on public.virasat_investigations from public, anon, authenticated;
grant select, insert, delete on public.virasat_investigations to authenticated;
create policy investigation_read on public.virasat_investigations for select to authenticated using (
  owner_id = (select auth.uid()) and virasat_private.is_member(family_id)
  and (select count(distinct m.id) from public.virasat_family_memories m where m.family_id = virasat_investigations.family_id and m.id = any(virasat_investigations.memory_ids)) = cardinality(memory_ids)
);
create policy investigation_create on public.virasat_investigations for insert to authenticated with check (
  owner_id = (select auth.uid()) and virasat_private.is_member(family_id)
  and (select count(distinct m.id) from public.virasat_family_memories m where m.family_id = virasat_investigations.family_id and m.id = any(virasat_investigations.memory_ids)) = cardinality(memory_ids)
);
create policy investigation_delete on public.virasat_investigations for delete to authenticated using (owner_id = (select auth.uid()));
