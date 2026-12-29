import test from 'node:test';
import assert from 'node:assert/strict';
import { clearFamilyPanelContent, createFamilyLive, peerPositions, quarantineSharedMemories, readFamilyInbox } from '../public/family-live.js';

test('inbox refresh re-reads the loaded pages using the new cursor after incoming or withdrawn notifications', async () => {
  const created_at = '2026-12-29T10:12:00+00:00';
  const old = Array.from({ length: 26 }, (_, index) => ({ id: String(26 - index), created_at }));
  const newest = { id: '27', created_at };
  const visible = [newest, ...old.filter(row => row.id !== '2')];
  const calls = [];
  const client = { async rpc(name, args) {
    assert.equal(name, 'virasat_family_inbox');
    calls.push(args);
    const index = args.before_id ? visible.findIndex(row => row.id === args.before_id) + 1 : 0;
    return { data: visible.slice(index, index + 25) };
  } };
  const result = await readFamilyInbox(client, { pages: 2 });
  assert.deepEqual(result, { rows: visible, next: null });
  assert.deepEqual(calls, [{}, { before_time: created_at, before_id: '3' }]);
});

test('clearing a family removes the old directory, questions and invitation data', () => {
  const lists = ['family-members', 'pending-invites', 'sent-inbox-invites', 'family-questions', 'investigations', 'shared-investigations'];
  const panels = ['member-controls', 'pending-invites-wrap', 'question-link-wrap', 'recover-questions', ...lists.slice(3)];
  const fields = ['family-display-name', 'invite-email', 'question-link', 'investigation-title'];
  const elements = new Map([...lists, ...panels, ...fields, 'invite-result'].map(id => [id, {
    hidden: false, value: 'previous account', textContent: 'previous family',
    children: ['private item'], replaceChildren() { this.children = []; },
  }]));
  const element = id => elements.get(id);
  clearFamilyPanelContent(element);
  for (const id of lists) assert.deepEqual(element(id).children, [], id);
  for (const id of panels) assert.equal(element(id).hidden, true, id);
  for (const id of fields) assert.equal(element(id).value, '', id);
  assert.equal(element('invite-result').textContent, '');
});

test('a shared change hides other sources and related media while preserving the editor’s draft', () => {
  const result = quarantineSharedMemories([{id:'mine',author_id:'me'}, {id:'other',author_id:'relative'}],
    [{memory_id:'mine'},{memory_id:'other'}], new Map([['mine','mine photo'],['other','private photo']]),
    [{id:'mine'},{id:'other'}], 'me');
  assert.deepEqual(result.memories.map(row => row.id), ['mine']);
  assert.deepEqual(result.artwork.map(row => row.memory_id), ['mine']);
  assert.deepEqual([...result.photos.keys()], ['mine']);
  assert.deepEqual(result.markers.map(row => row.id), ['mine']);
  assert.equal(quarantineSharedMemories(result.memories, result.artwork, result.photos, result.markers, null).memories.length, 0);
});

test('avatars reject stale and malformed positions and do not trust labels', () => {
  const now = Date.now(), updated_at = new Date(now).toISOString();
  const good = { user_id: 'other', x: 120, y: 160, facing: 'left', updated_at, name: 'fake' };
  const peers = peerPositions([good, { ...good, user_id: 'self' }, { ...good, x: Infinity }, { ...good, updated_at: new Date(now - 10000).toISOString() }], 'self', now);
  assert.deepEqual(peers, [{ scene: 'courtyard', x: 120, y: 160, facing: 'left', name: 'Family member', color: '#9c6c77' }]);
});

test('live world subscribes to RLS-checked changes and stops removed members', async () => {
  const rooms = [], removed = [], peers = []; let member = true, writes = 0, revoked = 0, changes = 0;
  const client = {
    realtime: { setAuth: async () => {} }, removeChannel: room => removed.push(room),
    channel: name => { const room = { name, handlers: [], on(type, filter, fn) { this.handlers.push({ type, filter, fn }); return this; }, subscribe(fn) { this.status = fn; return this; } }; rooms.push(room); return room; },
    from: table => ({
      select() { return this; }, eq() { return this; },
      maybeSingle: async () => ({ data: member ? { family_id: 'family-a' } : null, error: null }),
      upsert: async () => { writes++; return { error: null }; },
      then(resolve) { resolve({ data: [], error: null }); },
    }),
  };
  const live = createFamilyLive({ client, onPeers: value => peers.push(value), onStatus() {}, onDiscovery() {}, onMemoryChange: () => changes++, onRevoked: () => revoked++, makeKey: () => 'key' });
  await live.start('family-a', 'token', 'self');
  const room = rooms[0];
  assert.equal(room.handlers.filter(x => x.filter.table === 'virasat_personal_revisions').length, 2);
  assert.ok(room.handlers.some(x => x.filter.table === 'virasat_family_revisions'));
  assert.ok(room.handlers.every(x => x.type === 'postgres_changes'));
  room.status('SUBSCRIBED'); await new Promise(resolve => setImmediate(resolve));
  assert.equal(writes, 1); assert.equal(changes, 1);
  member = false;
  live.move({ x: 120, y: 150, facing: 'up' });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(revoked, 1); assert.equal(writes, 1); assert.equal(removed[0], room); assert.deepEqual(peers.at(-1), []);
  room.handlers.find(x => x.filter.table === 'virasat_family_revisions').fn();
  assert.equal(changes, 1);
  live.stop();
});

test('stale authentication cannot reconnect a previously selected family', async () => {
  let resolveAuth, rooms = 0;
  const client = { realtime: { setAuth: () => new Promise(resolve => { resolveAuth = resolve; }) }, removeChannel() {}, channel() { rooms++; } };
  const live = createFamilyLive({ client, onPeers() {}, onStatus() {}, onDiscovery() {}, onMemoryChange() {}, onRevoked() {}, makeKey: () => 'key' });
  const starting = live.start('family-a', 'token', 'self');
  live.stop(); resolveAuth(); await starting;
  assert.equal(rooms, 0);
});
