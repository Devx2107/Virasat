-- Cascades can delete the parent before invoking the memory revision trigger.
-- Publish revisions only while the row required by the foreign key exists.
create or replace function virasat_private.bump_family_revision(target uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.virasat_family_revisions(family_id)
  select f.id from public.virasat_families f where f.id = target
  on conflict (family_id) do update set revision = public.virasat_family_revisions.revision + 1;
$$;

create or replace function virasat_private.bump_personal_revision(target_family uuid, target_user uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.virasat_personal_revisions(family_id, user_id)
  select m.family_id, m.user_id
  from public.virasat_family_members m join public.virasat_families f on f.id = m.family_id
  where m.family_id = target_family and m.user_id = target_user
  on conflict (family_id, user_id) do update set revision = public.virasat_personal_revisions.revision + 1;
$$;

create or replace function public.virasat_remove_family_member(target_family uuid, target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.virasat_families f where f.id = target_family and f.created_by = auth.uid()
  ) or not virasat_private.is_member(target_family) then
    raise exception 'Family owner access required';
  end if;
  if target_user = auth.uid() then raise exception 'The family owner cannot remove themselves'; end if;

  -- Match the addressed-invitation sender's lock. Revoke invitations before
  -- deleting the membership so an acceptance holding the invite can finish first.
  perform pg_advisory_xact_lock(hashtextextended(target_family::text || target_user::text, 2));
  update virasat_private.inbox_invitations i set revoked_at = now()
  where i.family_id = target_family and i.recipient_id = target_user
    and i.accepted_at is null and i.revoked_at is null;

  delete from public.virasat_family_members where family_id = target_family and user_id = target_user;
end $$;
