-- Account-scoped photo attachments for /family memories.
-- Stored in a separate RLS-protected table (not a public bucket) so every
-- read, insert, and delete inherits the parent memory's visibility rules.
create table public.virasat_family_memory_photos (
  memory_id uuid primary key references public.virasat_family_memories(id) on delete cascade,
  photo_base64 text not null check (length(photo_base64) between 1 and 2800000),
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  caption text not null default '' check (char_length(caption) <= 200)
);
alter table public.virasat_family_memory_photos enable row level security;
revoke all on public.virasat_family_memory_photos from public, anon, authenticated;
grant select, insert, delete on public.virasat_family_memory_photos to authenticated;

create policy memory_photo_read on public.virasat_family_memory_photos for select to authenticated using (
  exists(select 1 from public.virasat_family_memories m where m.id = memory_id)
);
create policy memory_photo_create on public.virasat_family_memory_photos for insert to authenticated with check (
  exists(select 1 from public.virasat_family_memories m where m.id = memory_id and m.author_id = (select auth.uid()))
);
create policy memory_photo_delete on public.virasat_family_memory_photos for delete to authenticated using (
  exists(select 1 from public.virasat_family_memories m where m.id = memory_id and m.author_id = (select auth.uid()))
);

-- Content-free revision notifications so family members refresh when a
-- family-visible photo is added or removed, without leaking private changes.
create function virasat_private.memory_photo_revision() returns trigger language plpgsql security definer set search_path = '' as $$
declare source public.virasat_family_memories%rowtype;
begin
  select * into source from public.virasat_family_memories where id = coalesce(new.memory_id, old.memory_id);
  if found then
    if source.audience = 'family' then perform virasat_private.bump_family_revision(source.family_id);
    else perform virasat_private.bump_personal_revision(source.family_id, source.author_id); end if;
  end if;
  return null;
end $$;
create trigger memory_photo_revision after insert or delete on public.virasat_family_memory_photos
for each row execute function virasat_private.memory_photo_revision();
