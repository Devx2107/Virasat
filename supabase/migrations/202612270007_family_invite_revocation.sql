-- Invitation revocation for the real-account family space.
-- Keeps token hashes private (exposes only a short prefix for management)
-- and allows the family owner or invitation creator to revoke pending codes.
alter table virasat_private.invitations
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid references auth.users(id);

create or replace function public.virasat_accept_invitation(invite_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if invite_token !~ '^[0-9a-f]{64}$' then raise exception 'Invalid invitation'; end if;
  update virasat_private.invitations set redeemed_by = auth.uid(), redeemed_at = now()
    where token_hash = encode(extensions.digest(invite_token, 'sha256'), 'hex')
      and redeemed_by is null and revoked_at is null and expires_at > now()
    returning family_id into target;
  if target is null then raise exception 'Invitation is invalid, expired, revoked, or already used'; end if;
  insert into public.virasat_family_members(family_id, user_id) values (target, auth.uid()) on conflict do nothing;
  return target;
end $$;

create function public.virasat_list_family_invitations(target_family uuid)
returns table(invite_prefix text, created_by uuid, expires_at timestamptz, can_revoke boolean)
language sql stable security definer set search_path = '' as $$
  select left(i.token_hash, 12), i.created_by, i.expires_at,
         (f.created_by = (select auth.uid()) or i.created_by = (select auth.uid()))
  from virasat_private.invitations i
  join public.virasat_families f on f.id = i.family_id
  where i.family_id = target_family
    and virasat_private.is_member(target_family)
    and i.redeemed_by is null
    and i.revoked_at is null
    and i.expires_at > now()
    and (f.created_by = (select auth.uid()) or i.created_by = (select auth.uid()))
  order by i.expires_at desc;
$$;

create function public.virasat_revoke_family_invitation(target_family uuid, target_prefix text) returns void
language plpgsql security definer set search_path = '' as $$
declare updated_count integer;
begin
  if auth.uid() is null or not virasat_private.is_member(target_family) then
    raise exception 'Family access required';
  end if;
  if target_prefix !~ '^[0-9a-f]{12}$' then
    raise exception 'Invalid invitation reference';
  end if;
  update virasat_private.invitations i
    set revoked_at = now(), revoked_by = auth.uid()
  from public.virasat_families f
  where f.id = i.family_id
    and i.family_id = target_family
    and left(i.token_hash, 12) = target_prefix
    and i.redeemed_by is null
    and i.revoked_at is null
    and (f.created_by = auth.uid() or i.created_by = auth.uid());
  get diagnostics updated_count = row_count;
  if updated_count = 0 then
    raise exception 'Pending invitation not found or already used/revoked';
  end if;
end $$;

revoke all on function public.virasat_list_family_invitations(uuid), public.virasat_revoke_family_invitation(uuid, text) from public, anon;
grant execute on function public.virasat_list_family_invitations(uuid), public.virasat_revoke_family_invitation(uuid, text) to authenticated;
