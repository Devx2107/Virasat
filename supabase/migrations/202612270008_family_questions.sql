-- Signed-in family questions. A question is explicitly shared; the private
-- investigation and its sources remain private unless separately shared.
create table public.virasat_family_questions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.virasat_families(id) on delete cascade,
  investigation_id uuid not null references public.virasat_investigations(id) on delete cascade,
  asked_by uuid not null references auth.users(id),
  question text not null check (length(trim(question)) between 1 and 500),
  created_at timestamptz not null default now()
);
create table public.virasat_family_question_replies (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.virasat_family_questions(id) on delete cascade,
  memory_id uuid not null unique references public.virasat_family_memories(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.virasat_family_questions enable row level security;
alter table public.virasat_family_question_replies enable row level security;
revoke all on public.virasat_family_questions, public.virasat_family_question_replies from public, anon, authenticated;
grant select on public.virasat_family_questions, public.virasat_family_question_replies to authenticated;
create policy family_question_read on public.virasat_family_questions for select to authenticated using (virasat_private.is_member(family_id));
create policy family_question_reply_read on public.virasat_family_question_replies for select to authenticated using (
  exists (select 1 from public.virasat_family_questions q join public.virasat_family_memories m on m.id = memory_id
          where q.id = question_id and m.family_id = q.family_id and m.audience = 'family')
);

create function public.virasat_ask_family(target_investigation uuid, question_text text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare family uuid; result uuid;
begin
  if auth.uid() is null or length(trim(coalesce(question_text,''))) not between 1 and 500 then raise exception 'Enter a question of up to 500 characters'; end if;
  select i.family_id into family from public.virasat_investigations i
  where i.id = target_investigation and i.owner_id = auth.uid() and virasat_private.is_member(i.family_id)
    and (select count(distinct m.id) from public.virasat_family_memories m where m.family_id=i.family_id and m.id=any(i.memory_ids) and (m.audience='family' or m.author_id=auth.uid()))=cardinality(i.memory_ids);
  if family is null then raise exception 'Investigation unavailable'; end if;
  insert into public.virasat_family_questions(family_id,investigation_id,asked_by,question)
    values (family,target_investigation,auth.uid(),trim(question_text)) returning id into result;
  return result;
end $$;

create function public.virasat_reply_to_question(target_question uuid, reply_text text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare family uuid; memory uuid;
begin
  if auth.uid() is null or length(trim(coalesce(reply_text,''))) not between 1 and 10000 then raise exception 'Enter a reply'; end if;
  select q.family_id into family from public.virasat_family_questions q where q.id=target_question and virasat_private.is_member(q.family_id) for key share;
  if family is null then raise exception 'Question unavailable'; end if;
  insert into public.virasat_family_memories(family_id,author_id,content,audience) values (family,auth.uid(),trim(reply_text),'family') returning id into memory;
  insert into public.virasat_family_question_replies(question_id,memory_id) values (target_question,memory);
  return memory;
end $$;

create function public.virasat_add_reply_source(target_question uuid, target_reply uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare investigation public.virasat_investigations%rowtype; source_id uuid;
begin
  select i.* into investigation from public.virasat_investigations i join public.virasat_family_questions q on q.investigation_id=i.id
    where q.id=target_question and q.asked_by=auth.uid() and i.owner_id=auth.uid() and q.family_id=i.family_id and virasat_private.is_member(i.family_id) for update of i;
  if investigation.id is null then raise exception 'Investigation unavailable'; end if;
  if (select count(distinct m.id) from public.virasat_family_memories m where m.family_id=investigation.family_id and m.id=any(investigation.memory_ids) and (m.audience='family' or m.author_id=auth.uid())) <> cardinality(investigation.memory_ids) then raise exception 'Some investigation sources are unavailable'; end if;
  select r.memory_id into source_id from public.virasat_family_question_replies r join public.virasat_family_memories m on m.id=r.memory_id
    where r.id=target_reply and r.question_id=target_question and m.family_id=investigation.family_id and m.audience='family';
  if source_id is null then raise exception 'Reply is no longer shared'; end if;
  if source_id=any(investigation.memory_ids) then return; end if;
  if cardinality(investigation.memory_ids)>=6 then raise exception 'An investigation supports at most six sources'; end if;
  delete from public.virasat_shared_investigations where investigation_id=investigation.id;
  update public.virasat_investigations set memory_ids=array_append(memory_ids,source_id), comparison=null, neutral_question=null where id=investigation.id;
end $$;

create function public.virasat_close_question(target_question uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.virasat_family_questions q where q.id=target_question and q.asked_by=auth.uid() and virasat_private.is_member(q.family_id);
end $$;
revoke all on function public.virasat_ask_family(uuid,text), public.virasat_reply_to_question(uuid,text), public.virasat_add_reply_source(uuid,uuid), public.virasat_close_question(uuid) from public, anon;
grant execute on function public.virasat_ask_family(uuid,text), public.virasat_reply_to_question(uuid,text), public.virasat_add_reply_source(uuid,uuid), public.virasat_close_question(uuid) to authenticated;
