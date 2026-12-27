-- A separate real-account space. The legacy local demo is not imported here.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists virasat_private;
revoke all on schema virasat_private from public, anon, authenticated;
grant usage on schema virasat_private to authenticated;

create table public.virasat_families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create table public.virasat_family_members (
  family_id uuid not null references public.virasat_families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index on public.virasat_family_members (user_id, family_id);
create table public.virasat_family_memories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.virasat_families(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  content text not null check (length(trim(content)) between 1 and 10000),
  audience text not null check (audience in ('private', 'family')),
  created_at timestamptz not null default now()
);
create index on public.virasat_family_memories (family_id, created_at desc);
create table virasat_private.invitations (
  token_hash text primary key,
  family_id uuid not null references public.virasat_families(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null,
  redeemed_by uuid references auth.users(id),
  redeemed_at timestamptz
);
alter table virasat_private.invitations enable row level security;
revoke all on all tables in schema virasat_private from public, anon, authenticated;

create function virasat_private.is_member(target_family uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.virasat_family_members m
                where m.family_id = target_family and m.user_id = (select auth.uid()));
$$;
revoke all on function virasat_private.is_member(uuid) from public, anon;
grant execute on function virasat_private.is_member(uuid) to authenticated;

alter table public.virasat_families enable row level security;
alter table public.virasat_family_members enable row level security;
alter table public.virasat_family_memories enable row level security;
revoke all on public.virasat_families, public.virasat_family_members, public.virasat_family_memories from public, anon, authenticated;
grant select on public.virasat_families, public.virasat_family_members to authenticated;
grant select, insert, update, delete on public.virasat_family_memories to authenticated;
create policy family_read on public.virasat_families for select to authenticated using (virasat_private.is_member(id));
create policy membership_read on public.virasat_family_members for select to authenticated using (user_id = (select auth.uid()));
create policy memory_read on public.virasat_family_memories for select to authenticated using (
  virasat_private.is_member(family_id) and (audience = 'family' or author_id = (select auth.uid()))
);
create policy memory_create on public.virasat_family_memories for insert to authenticated with check (
  virasat_private.is_member(family_id) and author_id = (select auth.uid())
);
create policy memory_update on public.virasat_family_memories for update to authenticated using (
  virasat_private.is_member(family_id) and author_id = (select auth.uid())
) with check (virasat_private.is_member(family_id) and author_id = (select auth.uid()));
create policy memory_delete on public.virasat_family_memories for delete to authenticated using (
  virasat_private.is_member(family_id) and author_id = (select auth.uid())
);

create function public.virasat_create_family(family_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  insert into public.virasat_families(name, created_by) values (trim(family_name), auth.uid()) returning id into new_id;
  insert into public.virasat_family_members(family_id, user_id) values (new_id, auth.uid());
  return new_id;
end $$;

create function public.virasat_create_invitation(target_family uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare token text;
begin
  if auth.uid() is null or not virasat_private.is_member(target_family) then raise exception 'Family access required'; end if;
  token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into virasat_private.invitations(token_hash, family_id, created_by, expires_at)
    values (encode(extensions.digest(token, 'sha256'), 'hex'), target_family, auth.uid(), now() + interval '7 days');
  return token;
end $$;

create function public.virasat_accept_invitation(invite_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if invite_token !~ '^[0-9a-f]{64}$' then raise exception 'Invalid invitation'; end if;
  update virasat_private.invitations set redeemed_by = auth.uid(), redeemed_at = now()
    where token_hash = encode(extensions.digest(invite_token, 'sha256'), 'hex')
      and redeemed_by is null and expires_at > now()
    returning family_id into target;
  if target is null then raise exception 'Invitation is invalid, expired, or already used'; end if;
  insert into public.virasat_family_members(family_id, user_id) values (target, auth.uid()) on conflict do nothing;
  return target;
end $$;
revoke all on function public.virasat_create_family(text), public.virasat_create_invitation(uuid), public.virasat_accept_invitation(text) from public, anon;
grant execute on function public.virasat_create_family(text), public.virasat_create_invitation(uuid), public.virasat_accept_invitation(text) to authenticated;
