-- Names are opted-in account metadata. The directory never reads email addresses
-- into a result and can only list people in the caller's current families.
create function public.virasat_family_people(target_family uuid)
returns table(family_id uuid, user_id uuid, display_name text, joined_at timestamptz, is_owner boolean)
language sql stable security definer set search_path = '' as $$
  select membership.family_id, membership.user_id,
    coalesce(nullif(left(trim(u.raw_user_meta_data->>'family_display_name'), 60), ''),
      'Family member ' || left(membership.user_id::text, 8)),
    membership.joined_at, membership.user_id = f.created_by
  from public.virasat_family_members mine
  join public.virasat_family_members membership on membership.family_id = mine.family_id
  join public.virasat_families f on f.id = mine.family_id
  join auth.users u on u.id = membership.user_id
  where mine.user_id = (select auth.uid()) and (target_family is null or mine.family_id = target_family);
$$;

-- Security invoker keeps every category behind its source table's read policies.
-- Limit the query and results; treat punctuation and wildcard characters literally.
create function public.virasat_search_family(search_text text, target_family uuid)
returns table(kind text, object_id uuid, family_id uuid, family_name text, title text, excerpt text)
language sql stable set search_path = '' as $$
  with query as (select lower(trim(left(search_text, 120))) as term),
  entries(kind, object_id, family_id, title, body, happened_at) as (
    select 'memory', m.id, m.family_id, 'Memory', m.content, m.created_at
      from public.virasat_family_memories m where target_family is null or m.family_id = target_family
    union all
    select 'investigation', i.id, i.family_id, i.title, '', i.created_at
      from public.virasat_investigations i where target_family is null or i.family_id = target_family
    union all
    select 'shared-investigation', s.investigation_id, s.family_id, s.title, '', s.created_at
      from public.virasat_shared_investigations s where s.owner_id <> (select auth.uid())
        and (target_family is null or s.family_id = target_family)
    union all
    select 'question', q.id, q.family_id, 'Question', q.question, q.created_at
      from public.virasat_family_questions q where target_family is null or q.family_id = target_family
    union all
    select 'person', p.user_id, p.family_id, p.display_name, '', p.joined_at
      from public.virasat_family_people(target_family) p
    union all
    select 'discovery', m.id, m.family_id, a.label, m.content, m.created_at
      from public.virasat_family_memory_art a join public.virasat_family_memories m on m.id = a.memory_id
      where target_family is null or m.family_id = target_family
  )
  select e.kind, e.object_id, e.family_id, f.name, e.title,
    case when hits.body_at > 41 then '…' else '' end ||
    substring(e.body from greatest(1, hits.body_at - 40) for 160) ||
    case when length(e.body) >= greatest(1, hits.body_at - 40) + 160 then '…' else '' end
  from entries e join public.virasat_families f on f.id = e.family_id cross join query q
  cross join lateral (select strpos(lower(e.title), q.term) as title_at, strpos(lower(e.body), q.term) as body_at) hits
  where length(q.term) > 0 and (hits.title_at > 0 or hits.body_at > 0)
  order by (hits.title_at > 0) desc, e.happened_at desc, e.object_id, e.family_id, e.kind
  limit 30;
$$;

revoke all on function public.virasat_family_people(uuid), public.virasat_search_family(text,uuid) from public, anon;
grant execute on function public.virasat_family_people(uuid), public.virasat_search_family(text,uuid) to authenticated;
