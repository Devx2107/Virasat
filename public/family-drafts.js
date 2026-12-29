// Save unpublished text separately from visible family memories. A stable ID
// and revision let a retry recognize a successful write whose response was lost.
export async function savePrivateTextDraft(client, draft) {
  const checked = result => { if (result.error) throw result.error; return result.data; };
  const conflict = message => Object.assign(new Error(message), { code: 'PVD01' });
  const table = () => client.from('virasat_family_drafts');
  const fields = 'id,family_id,author_id,content,audience,caption,revision';
  const read = () => table().select(fields).eq('id', draft.id).maybeSingle();
  const row = checked(await read());
  const matches = existing => existing.family_id === draft.familyId && existing.author_id === draft.authorId &&
    existing.content === draft.content && existing.audience === draft.audience && existing.caption === draft.caption;

  if (!row) {
    if (draft.revision != null) throw conflict('This draft is no longer available. Your current text has not been saved.');
    return checked(await table().insert({ id: draft.id, family_id: draft.familyId, author_id: draft.authorId,
      content: draft.content, audience: draft.audience, caption: draft.caption }).select(fields).single());
  }
  if (row.family_id !== draft.familyId || row.author_id !== draft.authorId) throw conflict('This draft belongs to a different account or family.');
  if (draft.revision == null) {
    if (row.revision === 1 && matches(row)) return row;
    throw conflict('This draft already exists and has changed. Review it before saving.');
  }
  if (row.revision !== draft.revision) {
    if (row.revision === draft.revision + 1 && matches(row)) return row;
    throw conflict('This draft changed elsewhere. Your current text has not been overwritten.');
  }
  if (matches(row)) return row;
  const updated = checked(await table().update({ content: draft.content, audience: draft.audience, caption: draft.caption })
    .eq('id', draft.id).eq('revision', draft.revision).select(fields).maybeSingle());
  if (!updated) throw conflict('This draft changed or access was removed. Your current text has not been overwritten.');
  return updated;
}

// Serialize writes and retry an ambiguous write before sending newer edits.
// Each writer is scoped to a single draft, account and family.
export function createPrivateDraftWriter(client, identity, initialRevision = null) {
  let revision = initialRevision, uncertain = null, queue = Promise.resolve();
  async function write(snapshot) {
    const saved = await savePrivateTextDraft(client, { ...identity, ...snapshot, revision });
    revision = saved.revision;
    return saved;
  }
  function enqueue(operation) {
    const result = queue.catch(() => {}).then(async () => {
      if (uncertain) { await write(uncertain); uncertain = null; }
      return operation();
    });
    queue = result;
    return result;
  }
  return {
    save(snapshot) {
      const next = { content: snapshot.content, audience: snapshot.audience, caption: snapshot.caption };
      return enqueue(async () => {
        uncertain = next;
        const saved = await write(next);
        uncertain = null;
        return saved;
      });
    },
    withRevision(operation) { return enqueue(() => operation(revision)); },
    getRevision() { return revision; },
  };
}

// A missing row means the account has not made a voice backup choice yet.
export async function readVoiceBackupPreference(client, userId) {
  const { data, error } = await client.from('virasat_voice_backup_preferences')
    .select('enabled').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data === null ? null : data.enabled;
}

export async function writeVoiceBackupPreference(client, userId, enabled) {
  if (typeof enabled !== 'boolean') throw new TypeError('Voice backup preference must be true or false.');
  const { error } = await client.from('virasat_voice_backup_preferences')
    .upsert({ user_id: userId, enabled }, { onConflict: 'user_id' });
  if (error) throw error;
}

// The database checks current consent and revision under the publication lock.
export async function savePrivateDraftAudio(client, draftId, revision, audioBase64, mimeType) {
  const { error } = await client.rpc('virasat_backup_draft_audio', {
    target_draft: draftId, expected_revision: revision, recording: audioBase64, recording_type: mimeType,
  });
  if (error) throw error;
}
export const privateDraftPageSize = 30;

export async function readPrivateDraftPage(client, familyId, authorId, cursor) {
  let query = client.from('virasat_family_drafts').select('id,content,updated_at')
    .eq('family_id', familyId).eq('author_id', authorId)
    .order('updated_at', { ascending: false }).order('id', { ascending: false });
  if (cursor) {
    query = query.or(`updated_at.lt.${cursor.updated_at},and(updated_at.eq.${cursor.updated_at},id.lt.${cursor.id})`);
  }
  const { data, error } = await query.limit(privateDraftPageSize + 1);
  if (error) throw error;
  const rows = data.slice(0, privateDraftPageSize);
  return { rows, next: data.length > privateDraftPageSize ? rows.at(-1) : null };
}
