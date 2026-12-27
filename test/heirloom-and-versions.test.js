import test from 'node:test';
import assert from 'node:assert/strict';
import { VirasatStore, defaultSeed } from '../store.mjs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function tempStore() {
  const dir = await mkdtemp(join(tmpdir(), 'virasat-hv-'));
  const store = new VirasatStore();
  store.file = join(dir, 'store.json');
  store.data = defaultSeed();
  return store;
}

test('seeded heirloom sewing box and vintage radio render with custom pixel sprites', async () => {
  const store = await tempStore();
  const snap = store.snapshotFor('ananya');
  const sewing = snap.objects.find(o => o.label === 'Sewing box');
  const radio = snap.objects.find(o => o.label === 'Vintage radio');
  assert.ok(sewing && Array.isArray(sewing.customSprite) && sewing.customSprite.length === 12);
  assert.ok(radio && Array.isArray(radio.customSprite) && radio.customSprite.length === 12);
  // Guests must NOT see family-only heirlooms
  const guestSnap = store.snapshotFor('guest');
  assert.equal(guestSnap.objects.some(o => o.label === 'Sewing box'), false);
  assert.equal(guestSnap.objects.some(o => o.label === 'Vintage radio'), false);
});

test('shutter colour versions preserve original account alongside alternate recollection', async () => {
  const store = await tempStore();
  await store.addMemoryVersion('seed-blue-shutters', 'papa', {
    color: 'green',
    quote: 'After the 1982 repaint I remember the shutters being forest green.',
  });
  const shutters = store.snapshotFor('ananya').objects.find(o => o.label === 'Veranda shutters');
  assert.equal(shutters.versions.length, 2);
  assert.equal(shutters.versions[0].color, 'blue');
  assert.equal(shutters.versions[1].color, 'green');
  assert.equal(shutters.versions[1].ownerName, 'Papa');
});

test('replyCount highlights an object when a relative replies to a linked question', async () => {
  const store = await tempStore();
  const inv = await store.createInvitation({ ownerId: 'ananya', question: 'Who made the wedding outfit kept in the Sewing box?' });
  await store.addInvitationReply(inv.token, { speakerName: 'Mausi', text: 'Dadi stitched the gold border herself.', audience: 'family' });
  const sewing = store.snapshotFor('ananya').objects.find(o => o.label === 'Sewing box');
  assert.equal(sewing.replyCount, 1);
  // Guest must not leak family-only replyCount
  const guestSewing = store.snapshotFor('guest').objects.find(o => o.label === 'Sewing box');
  assert.equal(guestSewing, undefined);
});

test('guest cannot add a colour version to a family-only or private memory', async () => {
  const store = await tempStore();
  await assert.rejects(
    () => store.addMemoryVersion('seed-blue-shutters', 'guest', { color: 'red', quote: 'Unauthorized edit' }),
    /permission/i
  );
  await assert.rejects(
    () => store.addMemoryVersion('seed-dadi-private', 'papa', { color: 'red', quote: 'Unauthorized edit' }),
    /permission/i
  );
});
