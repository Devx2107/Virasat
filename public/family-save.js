export async function isFamilyMemoryPublished(client, draft) {
  const { data, error } = await client.from('virasat_family_memories').select('id')
    .eq('id', draft.id).eq('family_id', draft.familyId).eq('author_id', draft.authorId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function publishFamilyMemory(client, draft, encode) {
  const [recording, photo] = await Promise.all([
    draft.audio ? encode(draft.audio) : null,
    draft.photo ? encode(draft.photo) : null,
  ]);
  const { data, error } = await client.rpc('virasat_publish_family_memory', {
    request_id: draft.id,
    target_family: draft.familyId,
    draft_id: draft.cloudId,
    expected_revision: draft.revision,
    transcript: draft.content,
    memory_audience: draft.audience,
    recording,
    recording_type: draft.audio?.type ?? null,
    photo,
    photo_type: draft.photo?.type ?? null,
    photo_caption: draft.caption,
    approved_object: draft.art,
  });
  if (error) throw error;
  return data;
}
