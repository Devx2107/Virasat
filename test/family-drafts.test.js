import test from 'node:test';
import assert from 'node:assert/strict';
import { savePrivateTextDraft, createPrivateDraftWriter, readVoiceBackupPreference, writeVoiceBackupPreference, savePrivateDraftAudio } from '../public/family-drafts.js';

function fakeClient() {
  let row = null, loseResponse = false;
  return {
    loseNextResponse() { loseResponse = true; },
    from() {
      let operation = 'read', payload, revision;
      const execute = () => {
        if (operation === 'insert') {
          if (row) return { error: new Error('duplicate') };
          row = { ...payload, revision: 1 };
        } else if (operation === 'update') {
          if (!row || row.revision !== revision) return { data: null };
          row = { ...row, ...payload, revision: row.revision + 1 };
        }
        if (loseResponse && operation !== 'read') { loseResponse = false; return { error: new Error('connection lost') }; }
        return { data: row && { ...row }, error: null };
      };
      return {
        select() { return this; }, eq(key, value) { if (key === 'revision') revision = value; return this; },
        insert(value) { operation = 'insert'; payload = value; return this; },
        update(value) { operation = 'update'; payload = value; return this; },
        maybeSingle: async () => execute(), single: async () => execute(),
      };
    },
  };
}
const draft = { id: 'd', familyId: 'f', authorId: 'a', content: 'First story', audience: 'private', caption: '', revision: null };

test('a lost create response can be retried without creating another draft', async () => {
  const client = fakeClient(); client.loseNextResponse();
  await assert.rejects(savePrivateTextDraft(client, draft), /connection lost/);
  assert.equal((await savePrivateTextDraft(client, draft)).revision, 1);
});

test('a lost update response is recognized, while a conflicting edit is retained', async () => {
  const client = fakeClient(); await savePrivateTextDraft(client, draft);
  const update = { ...draft, content: 'Second story', revision: 1 };
  client.loseNextResponse(); await assert.rejects(savePrivateTextDraft(client, update), /connection lost/);
  assert.equal((await savePrivateTextDraft(client, update)).revision, 2);
  await assert.rejects(savePrivateTextDraft(client, { ...update, content: 'Competing story' }), /changed elsewhere/);
});

test('queued edits recover an uncertain write before saving newer text', async () => {
  const client = fakeClient();
  const writer = createPrivateDraftWriter(client, { id: 'd', familyId: 'f', authorId: 'a' });
  client.loseNextResponse();
  const first = writer.save({ content: 'First', audience: 'private', caption: '' });
  const second = writer.save({ content: 'Second', audience: 'private', caption: '' });
  await assert.rejects(first, /connection lost/);
  assert.equal((await second).content, 'Second');
  assert.equal(writer.getRevision(), 2);
});

test('voice backup has no default consent and stores an explicit account choice', async () => {
  const rows = new Map();
  const client = { from() { let userId; return {
    select() { return this; }, eq(_key, value) { userId = value; return this; },
    async maybeSingle() { return { data: rows.has(userId) ? { enabled: rows.get(userId) } : null }; },
    async upsert(row) { rows.set(row.user_id, row.enabled); return { error: null }; },
  }; } };
  assert.equal(await readVoiceBackupPreference(client, 'a'), null);
  await writeVoiceBackupPreference(client, 'a', false);
  assert.equal(await readVoiceBackupPreference(client, 'a'), false);
  await writeVoiceBackupPreference(client, 'a', true);
  assert.equal(await readVoiceBackupPreference(client, 'a'), true);
  assert.equal(await readVoiceBackupPreference(client, 'b'), null);
  await assert.rejects(writeVoiceBackupPreference(client, 'a', 'yes'), /true or false/);
});

test('voice backup sends the reviewed revision and propagates consent and conflict errors', async () => {
  const client = {
    async rpc(name, params) {
      assert.equal(name, 'virasat_backup_draft_audio');
      assert.deepEqual(params, { target_draft: 'draft', expected_revision: 2, recording: 'YWJj', recording_type: 'audio/webm' });
      return { error: { code: 'PVD01', message: 'The draft changed' } };
    },
  };
  await assert.rejects(savePrivateDraftAudio(client, 'draft', 2, 'YWJj', 'audio/webm'), { code: 'PVD01' });
});
