import test from 'node:test';
import assert from 'node:assert/strict';
import { savePrivateTextDraft, createPrivateDraftWriter, readPrivateDraftPage, readVoiceBackupPreference, writeVoiceBackupPreference, savePrivateDraftAudio } from '../public/family-drafts.js';

function fakeClient() {
  let row = null, loseResponse = false, delayedUpdate;
  return {
    loseNextResponse() { loseResponse = true; },
    delayNextUpdate() {
      let release, started;
      const wait = new Promise(resolve => { release = resolve; });
      const applied = new Promise(resolve => { started = resolve; });
      delayedUpdate = { wait, started };
      return { applied, release };
    },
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
        async maybeSingle() {
          const result = execute();
          if (operation === 'update' && delayedUpdate) {
            const delay = delayedUpdate; delayedUpdate = null;
            delay.started();
            await delay.wait;
          }
          return result;
        },
        single: async () => execute(),
      };
    },
  };
}
const draft = { id: 'd', familyId: 'f', authorId: 'a', content: 'First story', audience: 'private', caption: '', revision: null };

test('private drafts use a timestamp and ID cursor to reach older drafts', async () => {
  const updated_at = '2026-12-29T10:00:00+00:00';
  const records = Array.from({ length: 31 }, (_, index) => ({ id: String(31 - index), updated_at }));
  const calls = [];
  const client = {
    from(table) {
      calls.push(['table', table]);
      return {
        select() { return this; },
        eq(...args) { calls.push(['eq', ...args]); return this; },
        order(field, { ascending }) { calls.push(['order', field, ascending]); return this; },
        or(value) { calls.push(['or', value]); return this; },
        async limit(count) {
          calls.push(['limit', count]);
          return { data: calls.some(([type]) => type === 'or') ? records.slice(30) : records };
        },
      };
    },
  };
  const first = await readPrivateDraftPage(client, 'family', 'author');
  assert.equal(first.rows.length, 30);
  assert.deepEqual(first.next, { id: '2', updated_at });
  const second = await readPrivateDraftPage(client, 'family', 'author', first.next);
  assert.deepEqual(second, { rows: [{ id: '1', updated_at }], next: null });
  assert.deepEqual(calls.slice(0, 6), [
    ['table', 'virasat_family_drafts'], ['eq', 'family_id', 'family'], ['eq', 'author_id', 'author'],
    ['order', 'updated_at', false], ['order', 'id', false], ['limit', 31],
  ]);
  assert.deepEqual(calls.at(-2), ['or', `updated_at.lt.${updated_at},and(updated_at.eq.${updated_at},id.lt.2)`]);
});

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

test('audio backup uses the latest same-tab revision and holds later saves until it returns', async () => {
  const client = fakeClient();
  const writer = createPrivateDraftWriter(client, { id: 'd', familyId: 'f', authorId: 'a' });
  const snapshot = content => ({ content, audience: 'private', caption: '' });
  await writer.save(snapshot('First'));

  const update = client.delayNextUpdate();
  const change = writer.save(snapshot('Second'));
  await update.applied;
  assert.equal(writer.getRevision(), 1, 'the committed update response has not arrived');

  let entered, finishUpload;
  const uploading = new Promise(resolve => { entered = resolve; });
  const release = new Promise(resolve => { finishUpload = resolve; });
  const backup = writer.withRevision(async revision => { entered(revision); await release; });
  const next = writer.save(snapshot('Third'));
  update.release();

  assert.equal(await uploading, 2);
  assert.equal((await change).revision, 2);
  assert.equal(writer.getRevision(), 2, 'the third write is still behind the audio upload');
  finishUpload();
  await backup;
  assert.equal((await next).revision, 3);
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
