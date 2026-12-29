-- Account-addressed invitations complement the existing transferable codes.
create table virasat_private.inbox_invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.virasat_families(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  recipient_email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz
);
alter table virasat_private.inbox_invitations enable row level security;
revoke all on virasat_private.inbox_invitations from public, anon, authenticated;
create index on virasat_private.inbox_invitations (family_id, recipient_id);
create index on virasat_private.inbox_invitations (sender_id, created_at desc);
create index on virasat_private.inbox_invitations (recipient_id);

create table public.virasat_family_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  family_id uuid not null references public.virasat_families(id) on delete cascade,
  kind text not null check (kind in ('reply','invitation','discovery')),
  object_id uuid not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (kind, object_id, recipient_id)
);
create index on public.virasat_family_notifications (recipient_id, created_at desc, id desc);
create index on public.virasat_family_notifications (family_id);
alter table public.virasat_family_notifications enable row level security;
revoke all on public.virasat_family_notifications from public, anon, authenticated;
grant select on public.virasat_family_notifications to authenticated;
grant update (read_at) on public.virasat_family_notifications to authenticated;

-- The recipient may see a pending invitation before joining. An accepted
-- invitation remains in their inbox while they are still a family member.
create function virasat_private.inbox_invitation(target_id uuid)
returns table(family_name text, accepted boolean)
language sql stable security definer set search_path = '' as $$
  select f.name, i.accepted_at is not null
  from virasat_private.inbox_invitations i join public.virasat_families f on f.id = i.family_id
  where i.id = target_id and i.recipient_id = (select auth.uid()) and i.revoked_at is null
    and ((i.accepted_at is not null and virasat_private.is_member(i.family_id))
      or (i.accepted_at is null and i.expires_at > now() and exists (
        select 1 from public.virasat_family_members m where m.family_id = i.family_id and m.user_id = i.sender_id
      )));
$$;
revoke all on function virasat_private.inbox_invitation(uuid) from public, anon, authenticated;
grant execute on function virasat_private.inbox_invitation(uuid) to authenticated;

create function virasat_private.notification_visible(event_kind text, target_id uuid, target_family uuid)
returns boolean language sql stable set search_path = '' as $$
  select case event_kind
    when 'invitation' then exists (select 1 from virasat_private.inbox_invitation(target_id))
    when 'reply' then exists (
      select 1 from public.virasat_family_question_replies r
      join public.virasat_family_questions q on q.id = r.question_id
      where r.id = target_id and q.family_id = target_family and q.asked_by = (select auth.uid())
    )
    when 'discovery' then exists (
      select 1 from public.virasat_family_memory_art a
      join public.virasat_family_memories m on m.id = a.memory_id
      where m.id = target_id and m.family_id = target_family and m.audience = 'family'
    )
    else false end;
$$;
revoke all on function virasat_private.notification_visible(text,uuid,uuid) from public, anon, authenticated;
grant execute on function virasat_private.notification_visible(text,uuid,uuid) to authenticated;

create policy inbox_read on public.virasat_family_notifications for select to authenticated
  using (recipient_id = (select auth.uid()) and virasat_private.notification_visible(kind, object_id, family_id));
create policy inbox_update on public.virasat_family_notifications for update to authenticated
  using (recipient_id = (select auth.uid()) and virasat_private.notification_visible(kind, object_id, family_id))
  with check (recipient_id = (select auth.uid()) and virasat_private.notification_visible(kind, object_id, family_id));

create function public.virasat_family_inbox(before_time timestamptz default null, before_id uuid default null)
returns table(id uuid, kind text, object_id uuid, target_id uuid, family_id uuid, family_name text,
  created_at timestamptz, read_at timestamptz, accepted boolean)
language sql stable set search_path = '' as $$
  select n.id, n.kind, n.object_id, coalesce(r.question_id, n.object_id), n.family_id,
    coalesce(i.family_name, f.name), n.created_at, n.read_at, coalesce(i.accepted, false)
  from public.virasat_family_notifications n
  left join public.virasat_families f on f.id = n.family_id
  left join public.virasat_family_question_replies r on n.kind = 'reply' and r.id = n.object_id
  left join lateral virasat_private.inbox_invitation(case when n.kind = 'invitation' then n.object_id end) i on true
  where before_time is null or (n.created_at, n.id) < (before_time, before_id)
  order by n.created_at desc, n.id desc
  limit 25;
$$;

create function public.virasat_send_inbox_invitation(target_family uuid, email_address text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sender uuid := auth.uid();
  recipient uuid;
  invitation uuid;
begin
  if not virasat_private.is_member(target_family) then raise exception 'Family access required'; end if;
  if length(trim(coalesce(email_address,''))) not between 3 and 254 then raise exception 'Enter an email address'; end if;
  perform pg_advisory_xact_lock(hashtextextended(sender::text, 1));
  if (select count(*) from virasat_private.inbox_invitations i where i.sender_id = sender
    and i.created_at > now() - interval '1 day') >= 20 then raise exception 'Daily invitation limit reached'; end if;

  select u.id into recipient from auth.users u
  where lower(u.email) = lower(trim(email_address)) and u.email_confirmed_at is not null limit 1;
  if recipient is null or exists (select 1 from public.virasat_family_members m
    where m.family_id = target_family and m.user_id = recipient) then return; end if;

  perform pg_advisory_xact_lock(hashtextextended(target_family::text || recipient::text, 2));
  if exists (select 1 from virasat_private.inbox_invitations i
    join public.virasat_family_members m on m.family_id = i.family_id and m.user_id = i.sender_id
    where i.family_id = target_family and i.recipient_id = recipient and i.accepted_at is null
      and i.revoked_at is null and i.expires_at > now()) then return; end if;
  insert into virasat_private.inbox_invitations(family_id, sender_id, recipient_id, recipient_email)
  values (target_family, sender, recipient, trim(email_address)) returning id into invitation;
  insert into public.virasat_family_notifications(recipient_id, family_id, kind, object_id)
  values (recipient, target_family, 'invitation', invitation);
end $$;

create function public.virasat_accept_inbox_invitation(target_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  invitation virasat_private.inbox_invitations%rowtype;
  actor uuid := auth.uid();
begin
  select * into invitation from virasat_private.inbox_invitations i
  where i.id = target_id and i.recipient_id = actor for update;
  if not found or not exists (select 1 from virasat_private.inbox_invitation(target_id)) then
    raise exception 'Invitation is unavailable';
  end if;
  if invitation.accepted_at is null then
    perform 1 from public.virasat_family_members m
      where m.family_id = invitation.family_id and m.user_id = invitation.sender_id for key share;
    if not found then raise exception 'Invitation is unavailable'; end if;
    insert into public.virasat_family_members(family_id, user_id)
    values (invitation.family_id, actor) on conflict do nothing;
    update virasat_private.inbox_invitations i set accepted_at = now() where i.id = target_id;
  end if;
  update public.virasat_family_notifications n set read_at = coalesce(n.read_at, now())
  where n.kind = 'invitation' and n.object_id = target_id and n.recipient_id = actor;
  return invitation.family_id;
end $$;

create function public.virasat_sent_inbox_invitations(target_family uuid)
returns table(id uuid, email_address text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.recipient_email, i.expires_at from virasat_private.inbox_invitations i
  where i.family_id = target_family and i.sender_id = (select auth.uid())
    and virasat_private.is_member(i.family_id)
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  order by i.created_at desc;
$$;

create function public.virasat_revoke_inbox_invitation(target_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update virasat_private.inbox_invitations i set revoked_at = now()
  where i.id = target_id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    and virasat_private.is_member(i.family_id)
    and (i.sender_id = (select auth.uid()) or exists (
      select 1 from public.virasat_families f where f.id = i.family_id and f.created_by = (select auth.uid())
    ));
  if not found then raise exception 'Pending invitation is unavailable'; end if;
end $$;

revoke all on function public.virasat_family_inbox(timestamptz,uuid), public.virasat_send_inbox_invitation(uuid,text),
  public.virasat_accept_inbox_invitation(uuid), public.virasat_sent_inbox_invitations(uuid),
  public.virasat_revoke_inbox_invitation(uuid) from public, anon, authenticated;
grant execute on function public.virasat_family_inbox(timestamptz,uuid), public.virasat_send_inbox_invitation(uuid,text),
  public.virasat_accept_inbox_invitation(uuid), public.virasat_sent_inbox_invitations(uuid),
  public.virasat_revoke_inbox_invitation(uuid) to authenticated;

-- These events carry references only. Reading resolves current permissions.
create function virasat_private.notify_question_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.virasat_family_notifications(recipient_id, family_id, kind, object_id)
  select q.asked_by, q.family_id, 'reply', new.id
  from public.virasat_family_questions q
  join public.virasat_family_memories m on m.id = new.memory_id and m.family_id = q.family_id
  join public.virasat_family_members member on member.family_id = q.family_id and member.user_id = q.asked_by
  where q.id = new.question_id and m.audience = 'family' and m.author_id <> q.asked_by;
  return new;
end $$;
create trigger notify_question_reply after insert on public.virasat_family_question_replies
for each row execute function virasat_private.notify_question_reply();

create function virasat_private.notify_discovery_for(source_id uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.virasat_family_notifications(recipient_id, family_id, kind, object_id)
  select member.user_id, m.family_id, 'discovery', m.id
  from public.virasat_family_memory_art a
  join public.virasat_family_memories m on m.id = a.memory_id
  join public.virasat_family_members member on member.family_id = m.family_id and member.user_id <> m.author_id
  where m.id = source_id and m.audience = 'family'
  on conflict (kind, object_id, recipient_id) do nothing;
$$;
create function virasat_private.notify_discovery_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.virasat_family_notifications n where n.kind = 'discovery' and n.object_id = old.memory_id;
  elsif tg_table_name = 'virasat_family_memory_art' then
    perform virasat_private.notify_discovery_for(new.memory_id);
  else
    perform virasat_private.notify_discovery_for(new.id);
  end if;
  return null;
end $$;
create trigger notify_approved_discovery after insert or delete on public.virasat_family_memory_art
for each row execute function virasat_private.notify_discovery_change();
create trigger notify_shared_discovery after update of audience on public.virasat_family_memories
for each row when (new.audience = 'family' and old.audience is distinct from new.audience)
execute function virasat_private.notify_discovery_change();

revoke all on function virasat_private.notify_question_reply(), virasat_private.notify_discovery_for(uuid),
  virasat_private.notify_discovery_change() from public, anon, authenticated;
