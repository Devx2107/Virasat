-- Upload against the current draft revision, with the same lock as publication.
-- A recording is immutable within a draft. Retakes can be saved as a new draft.
revoke insert, update, delete on public.virasat_family_draft_audio from authenticated;

create function public.virasat_backup_draft_audio(target_draft uuid, expected_revision bigint, recording text, recording_type text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  draft public.virasat_family_drafts%rowtype;
  backed_up public.virasat_family_draft_audio%rowtype;
begin
  select * into draft from public.virasat_family_drafts d
  where d.id = target_draft and d.author_id = auth.uid() and virasat_private.is_member(d.family_id)
  for update;
  if not found or draft.revision is distinct from expected_revision then
    raise exception using errcode = 'PVD01', message = 'The draft changed or is unavailable.';
  end if;

  -- Serialize with changes to the account's saved preference.
  perform 1 from public.virasat_voice_backup_preferences p where p.user_id = auth.uid() and p.enabled for share;
  if not found then raise exception using errcode = 'PVD02', message = 'Private voice backup is off.'; end if;

  select * into backed_up from public.virasat_family_draft_audio a where a.draft_id = draft.id;
  if found then
    if backed_up.audio_base64 is distinct from recording or backed_up.mime_type is distinct from recording_type then
      raise exception using errcode = 'PVD01', message = 'This draft has a different recording.';
    end if;
    return;
  end if;
  insert into public.virasat_family_draft_audio(draft_id, audio_base64, mime_type)
  values (draft.id, recording, recording_type);
end $$;

-- Publish the reviewed memory, any attachments, and the optional approved
-- discovery together. Delete the private draft only when that transaction succeeds.
create function public.virasat_publish_family_memory(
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

  -- A retry of the same request can arrive before the first response.
  perform pg_advisory_xact_lock(hashtextextended(request_id::text, 0));
  select * into published from public.virasat_family_memories m where m.id = request_id;
  if found then
    if published.author_id = actor and published.family_id = target_family then return published.id; end if;
    raise exception 'Save request unavailable';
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

revoke all on function public.virasat_backup_draft_audio(uuid,bigint,text,text),
  public.virasat_publish_family_memory(uuid,uuid,uuid,bigint,text,text,text,text,text,text,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.virasat_backup_draft_audio(uuid,bigint,text,text),
  public.virasat_publish_family_memory(uuid,uuid,uuid,bigint,text,text,text,text,text,text,text,jsonb)
  to authenticated;
