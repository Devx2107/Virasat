import test from 'node:test';
import assert from 'node:assert/strict';
import { familyMarkers } from '../public/family-world.js';

test('approved artwork follows accessible memories and invalid artwork stays neutral', () => {
  const accessible = [{ id: 'allowed' }, { id: 'invalid' }];
  const artwork = [
    { memory_id: 'allowed', kind: 'bicycle', label: 'My bicycle', color: 'red', slot: 3 },
    { memory_id: 'hidden', kind: 'neem', label: 'Secret tree', color: 'green', slot: 2 },
    { memory_id: 'invalid', kind: 'malformed', label: 'Unsafe', color: 'blue', slot: 1 },
  ];
  const markers = familyMarkers(accessible, new Set(['allowed']), artwork);
  assert.deepEqual(markers.map(item => item.id), ['allowed', 'invalid']);
  assert.equal(markers[0].kind, 'bicycle');
  assert.equal(markers[0].color, 'red');
  assert.deepEqual([markers[0].x, markers[0].y], [284, 186]);
  assert.equal(markers[0].revealed, true);
  assert.equal(markers[1].kind, 'unknown');
  assert.equal(markers[1].label, 'Memory');
});
