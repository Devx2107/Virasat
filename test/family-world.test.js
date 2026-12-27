import test from 'node:test';
import assert from 'node:assert/strict';
import { familyMarkers } from '../public/family-world.js';

test('the courtyard only uses supplied memories and does not invent or expose their contents', () => {
  const input = Array.from({ length: 8 }, (_, i) => ({ id: `memory-${i}`, content: `private content ${i}` }));
  const markers = familyMarkers(input);
  assert.equal(markers.length, 6);
  assert.deepEqual(markers.map(marker => marker.id), input.slice(0, 6).map(memory => memory.id));
  assert.ok(markers.every(marker => marker.kind === 'unknown' && !marker.revealed && !('content' in marker)));
  assert.deepEqual(familyMarkers([]), []);
});

test('saved discoveries only reveal markers belonging to supplied accessible memories', () => {
  const markers = familyMarkers([{ id: 'visible' }, { id: 'another' }], new Set(['visible', 'inaccessible']));
  assert.deepEqual(markers.map(marker => [marker.id, marker.revealed]), [['visible', true], ['another', false]]);
});
