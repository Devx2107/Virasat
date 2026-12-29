-- Unpublished drafts are separate from family-visible memories.
create table public.virasat_family_drafts (
  id uuid primary key,
  family_id uuid not null references public.virasat_families(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  content text not null default '' check (char_length(content) <= 10000),
  audience text not null default 'private' check (audience in ('private', 'family')),
  caption text not null default '' check (char_length(caption) <= 200),
  revision bigint not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index virasat_family_drafts_owner_family on public.virasat_family_drafts (author_id, family_id, updated_at desc);
alter table public.virasat_family_drafts enable row level security;
revoke all on public.virasat_family_drafts from public, anon, authenticated;
grant select, insert, update, delete on public.virasat_family_drafts to authenticated;

create policy draft_select on public.virasat_family_drafts for select to authenticated
  using (author_id = (select auth.uid()) and virasat_private.is_member(family_id));
create policy draft_insert on public.virasat_family_drafts for insert to authenticated
  with check (author_id = (select auth.uid()) and virasat_private.is_member(family_id));
create policy draft_update on public.virasat_family_drafts for update to authenticated
  using (author_id = (select auth.uid()) and virasat_private.is_member(family_id))
  with check (author_id = (select auth.uid()) and virasat_private.is_member(family_id));
create policy draft_delete on public.virasat_family_drafts for delete to authenticated
  using (author_id = (select auth.uid()) and virasat_private.is_member(family_id));

-- The server, not the client, advances the revision for optimistic updates.
create function virasat_private.update_family_draft_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.author_id <> old.author_id or new.family_id <> old.family_id then
    raise exception 'Draft identity cannot be changed';
  end if;
  new.revision := old.revision + 1;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;
create trigger family_draft_revision before update on public.virasat_family_drafts
for each row execute function virasat_private.update_family_draft_revision();

-- Absence of a preference means audio backup is disabled.
create table public.virasat_voice_backup_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false
);
alter table public.virasat_voice_backup_preferences enable row level security;
revoke all on public.virasat_voice_backup_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.virasat_voice_backup_preferences to authenticated;
create policy voice_backup_preference_owner on public.virasat_voice_backup_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.virasat_family_draft_audio (
  draft_id uuid primary key references public.virasat_family_drafts(id) on delete cascade,
  audio_base64 text not null check (length(audio_base64) between 1 and 5400000),
  mime_type text not null check (mime_type in ('audio/webm', 'audio/ogg', 'audio/mp4'))
);
alter table public.virasat_family_draft_audio enable row level security;
revoke all on public.virasat_family_draft_audio from public, anon, authenticated;
grant select, insert, update, delete on public.virasat_family_draft_audio to authenticated;
create policy draft_audio_select on public.virasat_family_draft_audio for select to authenticated
  using (exists (select 1 from public.virasat_family_drafts d where d.id = draft_id and d.author_id = (select auth.uid())));
create policy draft_audio_insert on public.virasat_family_draft_audio for insert to authenticated
  with check (exists (select 1 from public.virasat_family_drafts d where d.id = draft_id and d.author_id = (select auth.uid()))
    and exists (select 1 from public.virasat_voice_backup_preferences p where p.user_id = (select auth.uid()) and p.enabled));
create policy draft_audio_update on public.virasat_family_draft_audio for update to authenticated
  using (exists (select 1 from public.virasat_family_drafts d where d.id = draft_id and d.author_id = (select auth.uid())))
  with check (exists (select 1 from public.virasat_family_drafts d where d.id = draft_id and d.author_id = (select auth.uid()))
    and exists (select 1 from public.virasat_voice_backup_preferences p where p.user_id = (select auth.uid()) and p.enabled));
create policy draft_audio_delete on public.virasat_family_draft_audio for delete to authenticated
  using (exists (select 1 from public.virasat_family_drafts d where d.id = draft_id and d.author_id = (select auth.uid())));
