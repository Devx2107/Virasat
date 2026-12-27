import test from 'node:test';
import assert from 'node:assert/strict';
import { VirasatStore, defaultSeed, evidenceFingerprint } from '../store.mjs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function tempStore() {
  const dir = await mkdtemp(join(tmpdir(), 'virasat-sr-'));
  const store = new VirasatStore();
  store.file = join(dir, 'store.json');
  store.data = defaultSeed();
  return store;
}

test('rejected theory stays dismissed on same evidence and marks fresh evidence when accounts change', async () => {
  const store = await tempStore();
  const id = await store.createInvestigation('ananya', 'Courtyard origins', ['seed-swing-photo', 'seed-lahore-cloth']);
  const visible = store.snapshotFor('ananya').stories.find(s => s.id === id);
  const fp = evidenceFingerprint(visible.accounts);

  await store.saveInvestigationFinding(id, 'ananya', fp, 'Both mention blue cloth.', 'Where did it come from?');
  await store.voteStoryTheory(id, 'ananya', 'dispute');

  const rejectedView = store.snapshotFor('ananya').stories.find(s => s.id === id);
  assert.equal(rejectedView.theoryState, 'rejected');
  assert.equal(rejectedView.hasFreshEvidence, false);

  // Re-submitting on the exact same fingerprint must stay dismissed
  await assert.rejects(
    () => store.saveInvestigationFinding(id, 'ananya', fp, 'Retry same finding.', 'Same?'),
    /rejected on the same evidence/i
  );

  // Adding a new reply changes the fingerprint, allowing reopening
  const inv = await store.createInvitation({ ownerId: 'ananya', question: 'Who wove it?', storyId: id });
  await store.addInvitationReply(inv.token, { speakerName: 'Mausi', text: 'Dada bought it in 1952.', audience: 'family' });
  const freshView = store.snapshotFor('ananya').stories.find(s => s.id === id);
  const freshFp = evidenceFingerprint(freshView.accounts);
  assert.notEqual(freshFp, fp);
  await store.saveInvestigationFinding(id, 'ananya', freshFp, 'Updated with Mausi’s recollection.', 'Any other year remembered?');
  assert.equal(store.snapshotFor('ananya').stories.find(s => s.id === id).theoryState, 'proposed');
});

test('unrelated reply saves as a separate story without altering the original question or accounts', async () => {
  const store = await tempStore();
  const orig = store.data.stories.find(s => s.id === 'story-two-homes');
  const beforeCount = orig.accounts.length;
  const beforeQ = orig.neutralQuestion;

  const created = await store.saveSeparateStory({
    ownerId: 'chachu',
    quote: 'We also had a summer picnic near India Gate in 1971.',
    dateLabel: '1971',
    place: 'Delhi',
    sourceStoryTitle: orig.title,
  });
  assert.ok(created.id.startsWith('story-'));
  assert.equal(created.accounts.length, 1);
  assert.equal(orig.accounts.length, beforeCount);
  assert.equal(orig.neutralQuestion, beforeQ);
});
