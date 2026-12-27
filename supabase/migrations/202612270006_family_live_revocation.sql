-- Movement is stored per account and delivered via Postgres Changes, which
-- checks row permissions for each event instead of caching channel access.
create table public.virasat_family_positions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  user_id uuid not null,
  x smallint not null check (x between 47 and 355),
  y smallint not null check (y between 116 and 218),
  facing text not null check (facing in ('up', 'down', 'left', 'right')),
  updated_at timestamptz not null default clock_timestamp(),
  unique (family_id, user_id),
  foreign key (family_id, user_id) references public.virasat_family_members(family_id, user_id) on delete cascade
);
create function virasat_private.stamp_position() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
create trigger stamp_position before insert or update on public.virasat_family_positions
for each row execute function virasat_private.stamp_position();
alter table public.virasat_family_positions enable row level security;
revoke all on public.virasat_family_positions from public, anon, authenticated;
grant select, insert, update on public.virasat_family_positions to authenticated;
create policy position_read on public.virasat_family_positions for select to authenticated using (virasat_private.is_member(family_id));
create policy position_insert on public.virasat_family_positions for insert to authenticated with check (user_id = (select auth.uid()) and virasat_private.is_member(family_id));
create policy position_update on public.virasat_family_positions for update to authenticated using (user_id = (select auth.uid()) and virasat_private.is_member(family_id)) with check (user_id = (select auth.uid()) and virasat_private.is_member(family_id));

-- A content-free family revision fires when a family-visible memory changes,
-- including when it becomes private or is deleted. Private-only changes do not
-- generate a family notification. Clients re-read memories under normal RLS.
create table public.virasat_family_revisions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null unique references public.virasat_families(id) on delete cascade,
  revision bigint not null default 1
);
alter table public.virasat_family_revisions enable row level security;
revoke all on public.virasat_family_revisions from public, anon, authenticated;
grant select on public.virasat_family_revisions to authenticated;
create policy revision_read on public.virasat_family_revisions for select to authenticated using (virasat_private.is_member(family_id));
-- An opaque primary key ensures unfilterable DELETE notifications cannot reveal
-- family or account IDs. Private-only edits are visible only to their author.
create table public.virasat_personal_revisions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  user_id uuid not null,
  revision bigint not null default 1,
  unique (family_id, user_id),
  foreign key (family_id, user_id) references public.virasat_family_members(family_id, user_id) on delete cascade
);
alter table public.virasat_personal_revisions enable row level security;
revoke all on public.virasat_personal_revisions from public, anon, authenticated;
grant select on public.virasat_personal_revisions to authenticated;
create policy personal_revision_read on public.virasat_personal_revisions for select to authenticated using (user_id = (select auth.uid()) and virasat_private.is_member(family_id));
create function virasat_private.bump_family_revision(target uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.virasat_family_revisions(family_id) values (target)
  on conflict (family_id) do update set revision = public.virasat_family_revisions.revision + 1;
$$;
revoke all on function virasat_private.bump_family_revision(uuid) from public, anon, authenticated;
create function virasat_private.bump_personal_revision(target_family uuid, target_user uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.virasat_personal_revisions(family_id, user_id) values (target_family, target_user)
  on conflict (family_id, user_id) do update set revision = public.virasat_personal_revisions.revision + 1;
$$;
revoke all on function virasat_private.bump_personal_revision(uuid, uuid) from public, anon, authenticated;
create function virasat_private.memory_revision() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' and old.audience = 'family' then
    perform virasat_private.bump_family_revision(old.family_id);
  end if;
  if tg_op <> 'INSERT' and old.audience = 'private' then
    perform virasat_private.bump_personal_revision(old.family_id, old.author_id);
  end if;
  if tg_op <> 'DELETE' and new.audience = 'family' and
     (tg_op = 'INSERT' or old.audience <> 'family' or new.family_id <> old.family_id) then
    perform virasat_private.bump_family_revision(new.family_id);
  end if;
  if tg_op <> 'DELETE' and new.audience = 'private' and
     (tg_op = 'INSERT' or old.audience <> 'private' or new.family_id <> old.family_id or new.author_id <> old.author_id) then
    perform virasat_private.bump_personal_revision(new.family_id, new.author_id);
  end if;
  return null;
end $$;
create trigger memory_revision after insert or update or delete on public.virasat_family_memories
for each row execute function virasat_private.memory_revision();

-- Only the family creator can see the member list and remove another member.
create function public.virasat_list_family_members(target_family uuid)
returns table(user_id uuid, joined_at timestamptz, is_owner boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.joined_at, (m.user_id = f.created_by)
  from public.virasat_family_members m join public.virasat_families f on f.id = m.family_id
  where m.family_id = target_family and f.created_by = (select auth.uid())
    and virasat_private.is_member(target_family)
  order by m.joined_at;
$$;
create function public.virasat_remove_family_member(target_family uuid, target_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.virasat_families f
      where f.id = target_family and f.created_by = auth.uid())
      or not virasat_private.is_member(target_family) then raise exception 'Family owner access required'; end if;
  if target_user = auth.uid() then raise exception 'The family owner cannot remove themselves'; end if;
  delete from public.virasat_family_members where family_id = target_family and user_id = target_user;
end $$;
revoke all on function public.virasat_list_family_members(uuid), public.virasat_remove_family_member(uuid, uuid) from public, anon;
grant execute on function public.virasat_list_family_members(uuid), public.virasat_remove_family_member(uuid, uuid) to authenticated;

-- Disable new joins to the old cached-authority presence channel. Existing
-- connections must be closed/reloaded as part of the rollout.
drop policy if exists virasat_family_presence_read on realtime.messages;
drop policy if exists virasat_family_presence_write on realtime.messages;
do $$ declare name text; begin
  foreach name in array array['virasat_family_positions', 'virasat_family_revisions', 'virasat_personal_revisions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = name) then
      execute format('alter publication supabase_realtime add table public.%I', name);
    end if;
  end loop;
end $$;
