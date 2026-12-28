-- Save the shared reply, recording and question association atomically.
-- Drafts stay in the browser until the contributor explicitly shares them.
create function public.virasat_voice_reply_to_question(target_question uuid, reply_text text, audio_base64 text, mime_type text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare family uuid; memory uuid;
begin
  if auth.uid() is null or length(trim(coalesce(reply_text,''))) not between 1 and 10000 then raise exception 'Enter a transcript'; end if;
  if mime_type not in ('audio/webm','audio/ogg','audio/mp4') or audio_base64 is null
     or length(audio_base64) not between 4 and 5333336 or audio_base64 !~ '^[A-Za-z0-9+/]+={0,2}$'
     or octet_length(decode(audio_base64,'base64')) > 4000000 then raise exception 'Invalid recording'; end if;
  select q.family_id into family from public.virasat_family_questions q
    where q.id=target_question and virasat_private.is_member(q.family_id) for key share;
  if family is null then raise exception 'Question unavailable'; end if;
  insert into public.virasat_family_memories(family_id,author_id,content,audience)
    values (family,auth.uid(),trim(reply_text),'family') returning id into memory;
  insert into public.virasat_voice_recordings(memory_id,audio_base64,mime_type) values (memory,audio_base64,mime_type);
  insert into public.virasat_family_question_replies(question_id,memory_id) values (target_question,memory);
  return memory;
end $$;
revoke all on function public.virasat_voice_reply_to_question(uuid,text,text,text) from public, anon;
grant execute on function public.virasat_voice_reply_to_question(uuid,text,text,text) to authenticated;
