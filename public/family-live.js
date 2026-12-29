// Postgres Changes checks row permissions for each event; no cached presence channel.
// While an editor is open, keep the author's draft but hide all other sources
// until a fresh RLS-checked read can safely repopulate the view.
export function quarantineSharedMemories(memories, artwork, photos, markers, userId) {
  const own = memories.filter(memory => userId && memory.author_id === userId);
  const ids = new Set(own.map(memory => memory.id));
  return { memories:own, artwork:artwork.filter(item => ids.has(item.memory_id)),
    photos:new Map([...photos].filter(([id]) => ids.has(id))), markers:markers.filter(item => ids.has(item.id)) };
}

export function clearFamilyPanelContent(element) {
  for (const id of ['family-members', 'pending-invites', 'sent-inbox-invites']) element(id).replaceChildren();
  for (const id of ['family-questions', 'investigations', 'shared-investigations']) {
    element(id).replaceChildren();
    element(id).hidden = true;
  }
  for (const id of ['member-controls', 'pending-invites-wrap', 'question-link-wrap', 'recover-questions']) element(id).hidden = true;
  for (const id of ['family-display-name', 'invite-email', 'question-link', 'investigation-title']) element(id).value = '';
  element('invite-result').textContent = '';
}

export const familyInboxPageSize = 25;

export async function readFamilyInbox(client, { cursor = null, pages = 1 } = {}) {
  const rows = [];
  for (let page = 0; page < pages; page++) {
    const { data, error } = await client.rpc('virasat_family_inbox', cursor
      ? { before_time: cursor.created_at, before_id: cursor.id } : {});
    if (error) throw error;
    rows.push(...data);
    cursor = data.length === familyInboxPageSize ? data.at(-1) : null;
    if (!cursor) break;
  }
  return { rows, next: cursor };
}

export function peerPositions(rows, ownUserId, now = Date.now()) {
  return (rows || []).filter(p => p.user_id !== ownUserId && Number.isFinite(p.x) && Number.isFinite(p.y) &&
    p.x >= 47 && p.x <= 355 && p.y >= 116 && p.y <= 218 &&
    ['up', 'down', 'left', 'right'].includes(p.facing) &&
    Number.isFinite(Date.parse(p.updated_at)) && now - Date.parse(p.updated_at) < 9000)
    .map(p => ({ scene: 'courtyard', x: p.x, y: p.y, facing: p.facing, name: 'Family member', color: '#9c6c77' }));
}

export function createFamilyLive({ client, onPeers, onDiscovery, onMemoryChange, onRevoked, onStatus, makeKey = () => crypto.randomUUID() }) {
  let channel = null, generation = 0, heartbeat = null, moveTimer = null, expiry = null, lastSent = 0;
  let position = { x: 204, y: 188, facing: 'down' }, rows = new Map(), busy = false;
  let sendPosition = () => {};
  function stop() {
    generation++;
    clearInterval(heartbeat); clearInterval(expiry); clearTimeout(moveTimer);
    heartbeat = moveTimer = expiry = null;
    if (channel) { client.removeChannel(channel); channel = null; }
    rows = new Map(); busy = false;
    onPeers([]); onStatus('Live connection off');
  }
  async function start(familyId, token, userId) {
    stop();
    if (!familyId || !token || !userId) return;
    const current = generation;
    onStatus('Connecting to family world…');
    await client.realtime.setAuth(token);
    if (generation !== current) return;
    const render = () => onPeers(peerPositions([...rows.values()], userId));
    const syncPositions = async () => {
      const result = await client.from('virasat_family_positions').select('user_id,x,y,facing,updated_at').eq('family_id', familyId);
      if (generation !== current || result.error) return;
      rows = new Map(result.data.map(row => [row.user_id, row])); render();
    };
    const pulse = async () => {
      if (busy || generation !== current) return;
      busy = true;
      try {
        const membership = await client.from('virasat_family_members').select('family_id').eq('family_id', familyId).eq('user_id', userId).maybeSingle();
        if (generation !== current) return;
        if (membership.error) { onStatus('Live connection interrupted; retrying…'); return; }
        if (!membership.data) { stop(); onRevoked(); return; }
        const result = await client.from('virasat_family_positions').upsert({ family_id: familyId, user_id: userId, ...position }, { onConflict: 'family_id,user_id' });
        if (generation === current && result.error) onStatus('Live connection interrupted; retrying…');
      } finally { busy = false; }
    };
    const room = client.channel(`family-changes:${familyId}:${makeKey()}`);
    channel = room;
    const filter = `family_id=eq.${familyId}`;
    for (const event of ['INSERT', 'UPDATE']) {
      room.on('postgres_changes', { event, schema: 'public', table: 'virasat_family_positions', filter }, payload => {
        if (generation !== current) return;
        rows.set(payload.new.user_id, payload.new); render();
      });
      room.on('postgres_changes', { event, schema: 'public', table: 'virasat_family_revisions', filter }, () => {
        if (generation === current) onMemoryChange();
      });
      room.on('postgres_changes', { event, schema: 'public', table: 'virasat_personal_revisions', filter }, () => {
        if (generation === current) onMemoryChange();
      });
    }
    room.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'virasat_family_discoveries' }, () => {
      if (generation === current) onDiscovery();
    });
    room.subscribe(status => {
      if (generation !== current) return;
      if (status === 'SUBSCRIBED') {
        onStatus('Family world live');
        syncPositions(); pulse(); onDiscovery(); onMemoryChange();
      } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
        rows.clear(); render(); onStatus('Live connection interrupted; reconnecting…');
      }
    });
    heartbeat = setInterval(() => { pulse(); syncPositions(); }, 3000);
    expiry = setInterval(render, 1000);
    function sendMove() { moveTimer = null; lastSent = Date.now(); pulse(); }
    sendPosition = next => {
      position = { x: next.x, y: next.y, facing: next.facing };
      if (!moveTimer) moveTimer = setTimeout(sendMove, Math.max(0, 500 - (Date.now() - lastSent)));
    };
  }
  function move(next) { if (channel) sendPosition(next); }
  return { start, stop, move };
}
