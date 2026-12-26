import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = mkdtempSync(join(tmpdir(), 'virasat-gather-'));
process.env.VIRASAT_DATA_DIR = tempDir;

const { VirasatStore, defaultSeed } = await import('../store.mjs');

test.after(() => {
  try { rmSync(tempDir, { recursive: true, force: true }); } catch {}
});

test('First discovery keeps Mum as source, Nana as subject, and shop as unconfirmed memory', async () => {
  const store = new VirasatStore();
  store.data = defaultSeed();
  const parsed = store.parseDiscoveryDraft('Mum said Nana might have had a shop in Lahore.');
  assert.equal(parsed.source.toLowerCase(), 'mum');
  assert.equal(parsed.person.toLowerCase(), 'nana');
  assert.equal(parsed.place, 'Lahore');
  assert.equal(parsed.certainty, 'unconfirmed');
  assert.ok(parsed.questionForRelative.toLowerCase().includes('shop'));

  const idk = store.parseDiscoveryDraft("I don't know");
  assert.equal(idk.certainty, 'open-question');
});

test('Withdrawing consent pauses group recording', async () => {
  const store = new VirasatStore();
  await store.init();
  await store.updateGathering({ actorId: 'dadi', consent: true });
  await store.updateGathering({ actorId: 'dadi', mode: 'group' });
  const paused = await store.updateGathering({ actorId: 'dadi', consent: false });
  assert.equal(paused.mode, 'off');
  assert.ok(paused.pausedReason.includes('withdrew consent'));
});

test('Declining a curation clip rebuilds draft, resets old approvals, and keeps original 7-day expiry', async () => {
  const store = new VirasatStore();
  await store.init();
  const draft = store.data.curationDrafts[0];
  const originalExpiry = draft.expiresAt;
  const createdMs = Date.parse(draft.createdAt);

  // Dadi approves v1
  await store.reviewCurationSegment(draft.id, 'seg-1', 'dadi', 'approve');
  // Cannot publish while Chachu has not approved
  await assert.rejects(() => store.publishCurationDraft(draft.id, 'ananya'), /Waiting for Chachu/);

  // Chachu declines on day 6 — removes his clip, bumps version to 2, resets Dadi's approval, DOES NOT extend expiry
  const day6 = createdMs + 6 * 86400 * 1000;
  const revised = await store.reviewCurationSegment(draft.id, 'seg-2', 'chachu', 'decline', { nowMs: day6 });
  assert.equal(revised.version, 2);
  assert.equal(revised.expiresAt, originalExpiry);
  assert.equal(revised.summary.includes('Chachu'), false);
  const dadiSeg = revised.segments.find(s => s.id === 'seg-1');
  assert.equal(dadiSeg.state, 'pending');
  assert.equal(dadiSeg.approvedVersion, null);

  // Dadi re-approves v2 -> now publish succeeds!
  await store.reviewCurationSegment(draft.id, 'seg-1', 'dadi', 'approve', { nowMs: day6 });
  const published = await store.publishCurationDraft(draft.id, 'ananya', { nowMs: day6 });
  assert.equal(published.draft.status, 'published');
});

test('Curation draft expires strictly 7 days after first draft even after day-6 revision', async () => {
  const store = new VirasatStore();
  store.data = defaultSeed();
  const draft = store.data.curationDrafts[0];
  const createdMs = Date.parse(draft.createdAt);
  // Revise on day 6 without publishing
  await store.reviewCurationSegment(draft.id, 'seg-2', 'chachu', 'decline', { nowMs: createdMs + 6 * 86400 * 1000 });
  const afterExpiry = createdMs + 7 * 86400 * 1000 + 1000;
  await assert.rejects(
    () => store.reviewCurationSegment(draft.id, 'seg-1', 'dadi', 'approve', { nowMs: afterExpiry }),
    /expired after 7 days/
  );
});
