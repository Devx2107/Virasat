// Live presence contains no memory text or account identifiers. The database
// remains the authority for discovery visibility.
export function peerPositions(state, ownKey) {
  const peers = [];
  for (const [key, entries] of Object.entries(state || {})) {
    if (key === ownKey || !Array.isArray(entries)) continue;
    for (const p of entries) {
      if (p.scene !== 'courtyard' || !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
          p.x < 47 || p.x > 355 || p.y < 116 || p.y > 218 ||
          !['up', 'down', 'left', 'right'].includes(p.facing)) continue;
      peers.push({ scene: 'courtyard', x: p.x, y: p.y, facing: p.facing, name: 'Family member', color: '#9c6c77' });
    }
  }
  return peers;
}

export function createFamilyLive({ client, onPeers, onDiscovery, onStatus, makeKey = () => crypto.randomUUID() }) {
  let channel = null, generation = 0, timer = null, lastSent = 0;
  let position = { scene: 'courtyard', x: 204, y: 188, facing: 'down' };
  function stop() {
    generation++;
    clearTimeout(timer); timer = null;
    if (channel) { client.removeChannel(channel); channel = null; }
    onPeers([]);
    onStatus('Live connection off');
  }
  async function start(familyId, token) {
    stop();
    if (!familyId || !token) return;
    const current = generation, key = makeKey();
    onStatus('Connecting to family world…');
    await client.realtime.setAuth(token);
    if (generation !== current) return;
    const room = client.channel(`virasat:family:${familyId}`, { config: { private: true, presence: { key } } });
    channel = room;
    room.on('presence', { event: 'sync' }, () => {
      if (generation === current) onPeers(peerPositions(room.presenceState(), key));
    });
    room.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'virasat_family_discoveries' }, () => {
      if (generation === current) onDiscovery();
    });
    room.subscribe(async status => {
      if (generation !== current) return;
      if (status === 'SUBSCRIBED') {
        onStatus('Family world live');
        await room.track(position);
        if (generation === current) onDiscovery(); // Close the initial query/subscription race.
      } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
        onPeers([]);
        onStatus('Live connection interrupted; reconnecting…');
      }
    });
  }
  function move(next) {
    position = next;
    if (!channel) return;
    const send = () => { timer = null; lastSent = Date.now(); channel?.track(position); };
    const delay = Math.max(0, 400 - (Date.now() - lastSent));
    if (!timer) timer = setTimeout(send, delay);
  }
  return { start, stop, move };
}
