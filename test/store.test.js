import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = mkdtempSync(join(tmpdir(), 'virasat-test-'));
process.env.VIRASAT_DATA_DIR = tempDir;

const { VirasatStore } = await import('../store.mjs');

test.after(() => {
  try { rmSync(tempDir, { recursive: true, force: true }); } catch {}
});

test('Private memory never leaks objects, transcripts, or destinations to unauthorized viewers', async () => {
  const store = new VirasatStore();
  await store.init();
  const ananyaView = store.snapshotFor('ananya');
  const chachuView = store.snapshotFor('chachu');
  const guestView = store.snapshotFor('guest');

  // Seed has a private lantern for dadi + ananya only
  assert.ok(ananyaView.objects.some(o => o.label === 'Nana’s brass lantern'));
  assert.equal(chachuView.objects.some(o => o.label === 'Nana’s brass lantern'), false);
  assert.equal(guestView.objects.some(o => o.label === 'Nana’s brass lantern'), false);
  // Guest cannot see family-only Lahore destination
  assert.ok(ananyaView.destinations.some(d => d.id === 'lahore'));
  assert.equal(guestView.destinations.some(d => d.id === 'lahore'), false);
});

test('Family organizer cannot widen another person’s memory audience', async () => {
  const store = new VirasatStore();
  await store.init();
  const mem = await store.addMemory({
    ownerId: 'dadi',
    audience: 'private',
    transcript: 'Just for me.',
    objects: [{ id: 'x', kind: 'matka', label: 'Clay pot', x: 150, y: 180 }],
  });
  await assert.rejects(
    () => store.updateMemoryAudience(mem.id, 'papa', 'family'),
    /Only the storyteller/
  );
  assert.equal(store.snapshotFor('papa').objects.some(o => o.label === 'Clay pot'), false);
});

test('Withdrawal removes unsupported details while keeping independent sources', async () => {
  const store = new VirasatStore();
  await store.init();
  const dadi = await store.addMemory({
    ownerId: 'dadi',
    audience: 'family',
    transcript: 'Dadi remembers a mango tree.',
    objects: [{ id: 'm1', kind: 'mango', label: 'Mango tree', x: 190, y: 160 }],
  });
  const papa = await store.addMemory({
    ownerId: 'papa',
    audience: 'family',
    transcript: 'Papa remembers an unnamed tree.',
    objects: [{ id: 't1', kind: 'unknown', label: 'Tree', x: 190, y: 160 }],
  });
  await store.withdrawMemory(dadi.id, 'dadi');
  const view = store.snapshotFor('ananya');
  assert.equal(view.memories.some(m => m.id === dadi.id), false);
  assert.ok(view.memories.some(m => m.id === papa.id));
  assert.ok(view.objects.some(o => o.label === 'Tree'));
});

test('Memory Guardian can confirm milestone without reading contents, and release is idempotent', async () => {
  const store = new VirasatStore();
  await store.init();
  const past = new Date(Date.now() + 60_000).toISOString();
  const cap = await store.createCapsule({
    ownerId: 'dada',
    recipientIds: ['ananya'],
    visibility: 'hidden',
    triggerType: 'milestone',
    milestone: 'Graduation',
    guardianId: 'papa',
    releaseAt: past,
    contentText: 'Secret graduation note.',
  });

  // Hidden surprise stays invisible to recipient before release
  assert.equal(store.snapshotFor('ananya').capsules.some(c => c.id === cap.id), false);
  // Guardian sees the event & confirm action, NEVER contentText
  const guardianCap = store.snapshotFor('papa').capsules.find(c => c.id === cap.id);
  assert.ok(guardianCap.canConfirmEvent);
  assert.equal(guardianCap.contentText, null);
  assert.equal(guardianCap.canOpen, false);

  // Confirm once
  const first = await store.confirmCapsuleMilestone(cap.id, 'papa', guardianCap.guardianToken);
  assert.equal(first.alreadyReleased, false);
  assert.equal(first.capsule.notificationCount, 1);

  // Fallback timer firing afterwards does NOT re-release or duplicate notification
  store.evaluateCapsules(Date.now() + 120_000);
  const ananyaCap = store.snapshotFor('ananya').capsules.find(c => c.id === cap.id);
  assert.equal(ananyaCap.status, 'released');
  assert.equal(ananyaCap.contentText, 'Secret graduation note.');
  assert.equal(ananyaCap.notificationCount, 1);
});

test('Cancelling a capsule invalidates old guardian confirmation tokens', async () => {
  const store = new VirasatStore();
  await store.init();
  const cap = await store.createCapsule({
    ownerId: 'dada',
    recipientIds: ['ananya'],
    visibility: 'envelope',
    triggerType: 'milestone',
    guardianId: 'papa',
    contentText: 'Changed my mind.',
  });
  const oldToken = store.snapshotFor('papa').capsules.find(c => c.id === cap.id).guardianToken;
  await store.modifyCapsule(cap.id, 'dada', { action: 'cancel' });
  await assert.rejects(
    () => store.confirmCapsuleMilestone(cap.id, 'papa', oldToken),
    /cancelled/
  );
  assert.equal(store.snapshotFor('ananya').capsules.some(c => c.id === cap.id), false);
});

test('Invitation link reveals only the question and keeps museum private', async () => {
  const store = new VirasatStore();
  await store.init();
  const view = store.getInvitationByToken('lahore-cloth-demo');
  assert.equal(view.ownerName, 'Ananya');
  assert.ok(view.question.includes('blue cloth'));
  assert.equal('memories' in view, false);
  assert.equal('capsules' in view, false);
});
