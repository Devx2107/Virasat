import test from 'node:test';
import assert from 'node:assert/strict';
import { createFamilyLive, peerPositions } from '../public/family-live.js';

test('presence renders only valid courtyard positions and never trusts supplied names', () => {
  const good = { scene: 'courtyard', x: 120, y: 160, facing: 'left', name: 'impersonated', content: 'secret' };
  const peers = peerPositions({ self: [good], other: [good, { ...good, x: Infinity }, { ...good, scene: 'station' }] }, 'self');
  assert.deepEqual(peers, [{ scene: 'courtyard', x: 120, y: 160, facing: 'left', name: 'Family member', color: '#9c6c77' }]);
});

test('private family room subscribes to discovery changes and cleans up on switch', async () => {
  const rooms = [], removed = [], peers = [], statuses = [];
  let discoveries = 0, token;
  const client = {
    realtime: { setAuth: async value => { token = value; } },
    removeChannel: room => removed.push(room),
    channel: (name, options) => {
      const room = { name, options, handlers: {}, sent: [],
        on(type, filter, fn) { this.handlers[type] = { filter, fn }; return this; },
        subscribe(fn) { this.changeStatus = fn; return this; },
        track(data) { this.sent.push(data); return Promise.resolve(); },
        presenceState() { return { other: [{ scene: 'courtyard', x: 100, y: 150, facing: 'up' }] }; },
      };
      rooms.push(room); return room;
    },
  };
  const live = createFamilyLive({ client, onPeers: p => peers.push(p), onStatus: s => statuses.push(s), onDiscovery: () => discoveries++, makeKey: () => 'local-key' });
  await live.start('family-a', 'token-a');
  assert.equal(token, 'token-a');
  assert.equal(rooms[0].name, 'virasat:family:family-a');
  assert.equal(rooms[0].options.config.private, true);
  assert.equal(rooms[0].handlers.postgres_changes.filter.event, 'INSERT');
  await rooms[0].changeStatus('SUBSCRIBED');
  assert.equal(discoveries, 1);
  rooms[0].handlers.presence.fn();
  assert.equal(peers.at(-1).length, 1);
  await live.start('family-b', 'token-b');
  assert.equal(removed[0], rooms[0]);
  rooms[0].handlers.postgres_changes.fn();
  assert.equal(discoveries, 1, 'old room must not trigger updates');
  live.stop();
  assert.equal(removed.at(-1), rooms[1]);
  assert.deepEqual(peers.at(-1), []);
});

test('stale asynchronous authentication cannot reconnect an old family', async () => {
  let resolveAuth, rooms = 0;
  const client = { realtime: { setAuth: () => new Promise(resolve => { resolveAuth = resolve; }) }, removeChannel() {}, channel() { rooms++; } };
  const live = createFamilyLive({ client, onPeers() {}, onStatus() {}, onDiscovery() {}, makeKey: () => 'key' });
  const starting = live.start('family-a', 'token');
  live.stop(); resolveAuth(); await starting;
  assert.equal(rooms, 0);
});
