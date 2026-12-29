-- An edited offline retry can keep the same request ID. If the earlier
-- request committed, acknowledge only a retry of the same reviewed snapshot.
create or replace function public.virasat_publish_family_memory(
  request_id uuid, target_family uuid, draft_id uuid, expected_revision bigint,
  transcript text, memory_audience text, recording text, recording_type text,
  photo text, photo_type text, photo_caption text, approved_object jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  source public.virasat_family_drafts%rowtype;
  published public.virasat_family_memories%rowtype;
begin
  perform 1 from public.virasat_family_members m
  where m.family_id = target_family and m.user_id = actor for key share;
  if not found then raise exception 'Family access required'; end if;

  perform pg_advisory_xact_lock(hashtextextended(request_id::text, 0));
  select * into published from public.virasat_family_memories m where m.id = request_id;
  if found then
    if published.author_id <> actor or published.family_id <> target_family then
      raise exception 'Save request unavailable';
    end if;
    if published.content is distinct from transcript or published.audience is distinct from memory_audience or exists (
      select 1 from public.virasat_family_memories m
      left join public.virasat_voice_recordings v on v.memory_id = m.id
      left join public.virasat_family_memory_photos p on p.memory_id = m.id
      left join public.virasat_family_memory_art a on a.memory_id = m.id
      where m.id = request_id and (
        v.audio_base64 is distinct from recording
        or v.mime_type is distinct from case when recording is not null then recording_type end
        or p.photo_base64 is distinct from photo
        or p.mime_type is distinct from case when photo is not null then photo_type end
        or p.caption is distinct from case when photo is not null then photo_caption end
        or a.kind is distinct from approved_object->>'kind'
        or a.label is distinct from trim(approved_object->>'label')
        or a.color is distinct from approved_object->>'color'
        or a.slot is distinct from (approved_object->>'slot')::smallint
      )
    ) then
      raise exception using errcode = 'PVD03', message = 'This request already saved a different version.';
    end if;
    return published.id;
  end if;

  if draft_id is not null then
    select * into source from public.virasat_family_drafts d
    where d.id = draft_id and d.family_id = target_family and d.author_id = actor for update;
    if not found or source.revision is distinct from expected_revision then
      raise exception using errcode = 'PVD01', message = 'This draft changed elsewhere or was already published.';
    end if;
    if exists (
      select 1 from public.virasat_family_draft_audio a where a.draft_id = source.id and
      (a.audio_base64 is distinct from recording or a.mime_type is distinct from recording_type)
    ) then
      raise exception using errcode = 'PVD01', message = 'The backed-up recording differs from this review.';
    end if;
  end if;

  insert into public.virasat_family_memories(id, family_id, author_id, content, audience)
  values (request_id, target_family, actor, transcript, memory_audience);
  if recording is not null then
    insert into public.virasat_voice_recordings(memory_id, audio_base64, mime_type)
    values (request_id, recording, recording_type);
  end if;
  if photo is not null then
    insert into public.virasat_family_memory_photos(memory_id, photo_base64, mime_type, caption)
    values (request_id, photo, photo_type, photo_caption);
  end if;
  if approved_object is not null then
    perform public.virasat_approve_memory_art(request_id, transcript, approved_object->>'kind',
      approved_object->>'label', approved_object->>'color', (approved_object->>'slot')::smallint);
  end if;
  if draft_id is not null then
    delete from public.virasat_family_drafts d where d.id = source.id;
  end if;
  return request_id;
end $$;
