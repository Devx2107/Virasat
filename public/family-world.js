// The caller supplies only memories and approved artwork visible under RLS.
const slots = [[116,162],[168,166],[252,162],[284,186],[146,204],[228,205]];
const kinds = new Set(['mango','neem','bicycle','charpai','swing','matka','lantern','unknown']);
const colors = new Set(['','red','blue','green','brown','gold','purple']);

export function familyMarkers(memories, discovered = new Set(), artwork = []) {
  const artByMemory = new Map(artwork.map(art => [art.memory_id, art]));
  const visible = memories.slice(0, slots.length);
  const assigned = new Map(), used = new Set();
  // Reserve approved positions before placing neutral markers. If two owners
  // chose the same position, the later item uses the next free position.
  for (const memory of visible) {
    const art = artByMemory.get(memory.id);
    const approved = art && kinds.has(art.kind) && colors.has(art.color) && Number.isInteger(art.slot) && art.slot >= 0 && art.slot < slots.length;
    if (approved && !used.has(art.slot)) { assigned.set(memory.id, art.slot); used.add(art.slot); }
  }
  for (const memory of visible) {
    if (!assigned.has(memory.id)) { const free = slots.findIndex((_, index) => !used.has(index)); assigned.set(memory.id, free); used.add(free); }
  }
  return visible.map(memory => {
    const art = artByMemory.get(memory.id);
    const approved = art && kinds.has(art.kind) && colors.has(art.color) && Number.isInteger(art.slot) && art.slot >= 0 && art.slot < slots.length;
    const [x,y] = slots[assigned.get(memory.id)];
    return { id: memory.id, kind: approved ? art.kind : 'unknown', label: approved ? String(art.label || 'Memory').slice(0,48) : 'Memory',
      color: approved ? art.color : '', scene: 'courtyard', x, y, revealed: discovered.has(memory.id) };
  });
}
