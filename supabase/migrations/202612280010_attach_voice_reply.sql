-- A contributor can explicitly share and attach their own existing recording.
-- The visibility change and the question link happen together or not at all.
create function public.virasat_attach_voice_reply(target_question uuid, target_memory uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare family uuid; linked uuid; result uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select q.family_id into family from public.virasat_family_questions q
    where q.id=target_question and virasat_private.is_member(q.family_id) for key share;
  if family is null then raise exception 'Question unavailable'; end if;
  perform 1 from public.virasat_family_memories m join public.virasat_voice_recordings v on v.memory_id=m.id
    where m.id=target_memory and m.family_id=family and m.author_id=auth.uid() for update of m;
  if not found then raise exception 'Your recording is unavailable'; end if;
  select question_id into linked from public.virasat_family_question_replies where memory_id=target_memory;
  if linked is not null and linked<>target_question then raise exception 'Recording is already linked to another question'; end if;
  update public.virasat_family_memories set audience='family' where id=target_memory and author_id=auth.uid();
  insert into public.virasat_family_question_replies(question_id,memory_id) values(target_question,target_memory)
    on conflict (memory_id) do nothing returning id into result;
  if result is null then select id into result from public.virasat_family_question_replies where memory_id=target_memory and question_id=target_question; end if;
  return result;
end $$;
revoke all on function public.virasat_attach_voice_reply(uuid,uuid) from public, anon;
grant execute on function public.virasat_attach_voice_reply(uuid,uuid) to authenticated;
