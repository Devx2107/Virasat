import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = mkdtempSync(join(tmpdir(), 'virasat-features-'));
process.env.VIRASAT_DATA_DIR = tempDir;

const { VirasatStore, defaultSeed } = await import('../store.mjs');

test.after(() => {
  try { rmSync(tempDir, { recursive: true, force: true }); } catch {}
});

test('Combined photo + private clip shows link ONLY to viewers who can access both', async () => {
  const store = new VirasatStore();
  store.data = defaultSeed();
  const privateMem = await store.addMemory({
    ownerId: 'dadi',
    audience: 'private',
    transcript: 'Private note about the blue swing cloth.',
    objects: [{ id: 'p1', kind: 'swing', label: 'Secret swing note', x: 140, y: 170 }],
  });
  const fileName = await store.savePhoto(Buffer.from('fake-png-bytes'), 'image/png');
  await store.addPhoto({
    ownerId: 'dadi',
    caption: 'Courtyard photo',
    audience: 'family',
    linkedMemoryId: privateMem.id,
    fileName,
  });

  // Dadi (owner of both) sees the photo AND the linked private clip
  const dadiPhoto = store.snapshotFor('dadi').photos[0];
  assert.equal(dadiPhoto.linkedMemoryId, privateMem.id);
  assert.equal(dadiPhoto.linkedLabel, 'Secret swing note');

  // Chachu (family member, NOT allowed to see privateMem) sees the photo with NO leaked link/label/audio
  const chachuPhoto = store.snapshotFor('chachu').photos[0];
  assert.equal(chachuPhoto.caption, 'Courtyard photo');
  assert.equal(chachuPhoto.linkedMemoryId, null);
  assert.equal(chachuPhoto.linkedLabel, null);
  assert.equal(chachuPhoto.linkedAudioUrl, null);

  // Guest cannot read the family-only photo file at all
  assert.equal(store.canReadPhoto(fileName, 'guest'), false);
  assert.equal(store.canReadPhoto(fileName, 'chachu'), true);
});

test('Memory stores timestamped transcript segments cleanly', async () => {
  const store = new VirasatStore();
  store.data = defaultSeed();
  const mem = await store.addMemory({
    ownerId: 'ananya',
    transcript: 'Line one. Line two.',
    segments: [
      { text: 'Line one.', startSec: 0, endSec: 1.8 },
      { text: 'Line two.', startSec: 1.8, endSec: 3.4 },
    ],
    objects: [{ id: 's1', kind: 'matka', label: 'Matka', x: 180, y: 180 }],
  });
  assert.equal(mem.segments.length, 2);
  assert.equal(mem.segments[1].startSec, 1.8);
});

test('Age-based capsule requires DOB and computes exact birthday release date', async () => {
  const store = new VirasatStore();
  store.data = defaultSeed();
  await assert.rejects(
    () => store.createCapsule({
      ownerId: 'dada',
      recipientIds: ['ananya'],
      triggerType: 'age',
      targetAge: 21,
      contentText: 'Happy 21st!',
    }),
    /date of birth/
  );
  const cap = await store.createCapsule({
    ownerId: 'dada',
    recipientIds: ['ananya'],
    triggerType: 'age',
    recipientDob: '2005-08-15',
    targetAge: 21,
    timezone: 'Asia/Kolkata',
    contentText: 'Happy 21st!',
  });
  assert.equal(cap.releaseAt, '2026-08-15T00:00:00.000Z');
  assert.equal(cap.timezone, 'Asia/Kolkata');
  assert.equal(cap.targetAge, 21);
});
