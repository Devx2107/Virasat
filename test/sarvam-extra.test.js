import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSprite, matchPresetSprite, PRESET_SPRITES } from '../public/pixel-art.js';
import { normalizeObjects } from '../public/model.js';
import { VirasatStore, defaultSeed } from '../store.mjs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('sanitizeSprite validates palette, dimensions, and rejects opaque bricks', () => {
  assert.ok(sanitizeSprite(PRESET_SPRITES.radio), 'radio preset should pass');
  assert.ok(sanitizeSprite(PRESET_SPRITES.sewing), 'sewing preset should pass');
  assert.ok(sanitizeSprite(PRESET_SPRITES.gramophone), 'gramophone preset should pass');
  assert.ok(sanitizeSprite(PRESET_SPRITES.trunk), 'trunk preset should pass');

  // Solid brick must be rejected (transparent edge rule)
  const brick = Array.from({ length: 12 }, () => 'kkkkkkkkkkkk');
  assert.equal(sanitizeSprite(brick), null);

  // Unknown palette chars are sanitized to transparent "."
  const noisy = PRESET_SPRITES.radio.map(row => row.replace('w', 'Z'));
  const cleaned = sanitizeSprite(noisy);
  assert.ok(cleaned);
  assert.ok(!cleaned.join('').includes('Z'));

  // Empty grid rejected
  const empty = Array.from({ length: 12 }, () => '............');
  assert.equal(sanitizeSprite(empty), null);
});

test('matchPresetSprite recognizes heirloom objects from English and Hindi labels', () => {
  assert.equal(matchPresetSprite('Old radio')?.name, 'Vintage radio');
  assert.equal(matchPresetSprite('पुराना रेडियो')?.name, 'Vintage radio');
  assert.equal(matchPresetSprite('Brass sewing box')?.name, 'Sewing box');
  assert.equal(matchPresetSprite('Steel sandook')?.name, 'Steel trunk');
  assert.equal(matchPresetSprite('Unusual kite'), null);
});

test('normalizeObjects preserves sanitized customSprite and strips invalid ones', () => {
  const valid = normalizeObjects([{ id: 'r1', kind: 'unknown', label: 'Old radio', customSprite: PRESET_SPRITES.radio }]);
  assert.equal(valid[0].customSprite?.length, 12);

  const invalid = normalizeObjects([{ id: 'r2', kind: 'unknown', label: 'Bad box', customSprite: ['bad'] }]);
  assert.equal(invalid[0].customSprite, undefined);
});

test('curation draft trim and crosstalk reset approvals while keeping original 7-day expiry', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'virasat-curation-'));
  const store = new VirasatStore();
  store.file = join(dir, 'store.json');
  store.data = defaultSeed();

  const draft = store.data.curationDrafts[0];
  const originalExpiry = draft.expiresAt;
  const v1 = draft.version;

  await store.reviewCurationSegment(draft.id, 'seg-1', 'dadi', 'approve');
  assert.equal(draft.segments[0].state, 'approved');

  // Trim seg-2 resets seg-1 approval and bumps version without extending expiresAt
  await store.reviewCurationSegment(draft.id, 'seg-2', 'chachu', 'trim', { startSec: 2, endSec: 15 });
  assert.equal(draft.version, v1 + 1);
  assert.equal(draft.segments[0].state, 'pending');
  assert.equal(draft.segments[0].approvedVersion, null);
  assert.equal(draft.segments[1].startSec, 2);
  assert.equal(draft.segments[1].endSec, 15);
  assert.equal(draft.expiresAt, originalExpiry);

  // Crosstalk flag omits segment and bumps version again
  await store.reviewCurationSegment(draft.id, 'seg-2', 'chachu', 'crosstalk');
  assert.equal(draft.version, v1 + 2);
  assert.equal(draft.segments[1].overlapWarning, true);
  assert.equal(draft.segments[1].state, 'declined');
  assert.equal(draft.expiresAt, originalExpiry);
  assert.ok(!draft.summary.includes('steel tumbler'));
});
