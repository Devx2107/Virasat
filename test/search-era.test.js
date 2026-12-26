import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = mkdtempSync(join(tmpdir(), 'virasat-search-'));
process.env.VIRASAT_DATA_DIR = tempDir;

const { VirasatStore, defaultSeed } = await import('../store.mjs');

test.after(() => {
  try { rmSync(tempDir, { recursive: true, force: true }); } catch {}
});

test('Global search never leaks hidden capsules, sealed contents, private clips, or withdrawn items', async () => {
  const store = new VirasatStore();
  store.data = defaultSeed();

  // Hidden surprise capsule with unique word "heirloomkey"
  await store.createCapsule({
    ownerId: 'dada',
    recipientIds: ['ananya'],
    visibility: 'hidden',
    triggerType: 'milestone',
    guardianId: 'papa',
    title: 'Surprise note',
    contentText: 'The secret heirloomkey is inside the clock.',
  });

  // Recipient and guardian cannot find hidden surprise or its content via search
  assert.equal(store.searchFor('ananya', 'heirloomkey').length, 0);
  assert.equal(store.searchFor('papa', 'heirloomkey').length, 0);
  assert.equal(store.searchFor('ananya', 'Surprise note').length, 0);

  // Guest cannot search private brass lantern or family-only Lahore shop
  assert.equal(store.searchFor('guest', 'brass lantern').length, 0);
  assert.equal(store.searchFor('guest', 'Lahore').length, 0);
  assert.ok(store.searchFor('ananya', 'Lahore').length >= 1);

  // Withdraw memory -> disappears from search immediately
  const m = await store.addMemory({
    ownerId: 'chachu',
    audience: 'family',
    transcript: 'Chachu remembers a copper compass.',
    objects: [{ id: 'c1', kind: 'unknown', label: 'Copper compass', x: 160, y: 190 }],
  });
  assert.ok(store.searchFor('ananya', 'copper compass').length === 1);
  await store.withdrawMemory(m.id, 'chachu');
  assert.equal(store.searchFor('ananya', 'copper compass').length, 0);
});

test('Partial withdrawal keeps independent tree while removing mangoes and derived quotes', async () => {
  const store = new VirasatStore();
  store.data = defaultSeed();
  // Remove seeded mango so we isolate Dadi vs Papa cleanly
  store.data.memories = [];

  const dadi = await store.addMemory({
    ownerId: 'dadi',
    audience: 'family',
    transcript: 'There was a mango tree in the courtyard.',
    objects: [{ id: 'm1', kind: 'mango', label: 'Mango tree', x: 116, y: 162 }],
  });
  await store.addMemory({
    ownerId: 'papa',
    audience: 'family',
    transcript: 'I remember a tree there, not sure what kind.',
    objects: [{ id: 't1', kind: 'unknown', label: 'Tree', x: 116, y: 162 }],
  });
  await store.addMemory({
    ownerId: 'chachu',
    audience: 'family',
    derivedFromMemoryId: dadi.id,
    transcript: 'Dadi told me it was a mango tree.',
    objects: [{ id: 'q1', kind: 'mango', label: 'Quoted mango tree', x: 116, y: 162 }],
  });

  // Before withdrawal: mango is supported
  assert.equal(store.resolveEffectiveObjects('ananya').hasMango, true);

  // Withdraw Dadi -> derived quote also drops, mangoes vanish, Papa's independent generic Tree stays!
  await store.withdrawMemory(dadi.id, 'dadi');
  const after = store.resolveEffectiveObjects('ananya');
  assert.equal(after.hasMango, false);
  assert.equal(after.hasAnyTree, true);
  assert.ok(after.objects.some(o => o.label === 'Tree'));
});
