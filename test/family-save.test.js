import test from 'node:test';
import assert from 'node:assert/strict';
import { publishFamilyMemory } from '../public/family-save.js';

const draft = {
  id: 'stable-request', familyId: 'family', cloudId: 'private-draft', revision: 3,
  content: 'Story', audience: 'family', caption: 'Photo caption',
  audio: { type: 'audio/webm', data: 'voice' }, photo: { type: 'image/png', data: 'picture' },
  art: { kind: 'mango', label: 'Mango tree', color: 'green', slot: 2 },
};
const encode = async blob => blob.data;

test('publish retries one atomic request with the same revision, attachments and approved object', async () => {
  const calls = [];
  const client = { async rpc(name, payload) {
    calls.push({ name, payload });
    return calls.length === 1 ? { error: new Error('response lost') } : { data: draft.id };
  } };
  await assert.rejects(publishFamilyMemory(client, draft, encode), /response lost/);
  assert.equal(await publishFamilyMemory(client, draft, encode), draft.id);
  assert.deepEqual(calls[1], calls[0]);
  assert.deepEqual(calls[0], {
    name: 'virasat_publish_family_memory',
    payload: {
      request_id: draft.id, target_family: draft.familyId, draft_id: draft.cloudId,
      expected_revision: draft.revision, transcript: draft.content, memory_audience: draft.audience,
      recording: 'voice', recording_type: 'audio/webm', photo: 'picture', photo_type: 'image/png',
      photo_caption: draft.caption, approved_object: draft.art,
    },
  });
});

test('an encoding failure does not request publication', async () => {
  const client = { rpc() { assert.fail('encoding failed before publication'); } };
  await assert.rejects(publishFamilyMemory(client, draft, async () => { throw new Error('cannot read attachment'); }), /cannot read attachment/);
});

test('text-only publication sends no recording, photo or discovery', async () => {
  const client = { async rpc(_name, payload) {
    for (const field of ['draft_id', 'expected_revision', 'recording', 'recording_type', 'photo', 'photo_type', 'approved_object']) {
      assert.equal(payload[field], null);
    }
    return { data: draft.id };
  } };
  await publishFamilyMemory(client, { ...draft, cloudId: null, revision: null, audio: null, photo: null, art: null }, encode);
});
