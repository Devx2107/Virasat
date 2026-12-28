// The caller supplies only memories and approved artwork visible under RLS.
const slots = [[116,162],[168,166],[252,162],[284,186],[146,204],[228,205]];
const kinds = new Set(['mango','neem','bicycle','charpai','swing','matka','lantern','unknown']);
const colors = new Set(['','red','blue','green','brown','gold','purple']);

export function familyMarkers(memories, discovered = new Set(), artwork = []) {
  const artByMemory = new Map(artwork.map(art => [art.memory_id, art]));
  return memories.slice(0, slots.length).map((memory, index) => {
    const art = artByMemory.get(memory.id);
    const approved = art && kinds.has(art.kind) && colors.has(art.color) && Number.isInteger(art.slot) && art.slot >= 0 && art.slot < slots.length;
    const [x,y] = slots[approved ? art.slot : index];
    return { id: memory.id, kind: approved ? art.kind : 'unknown', label: approved ? String(art.label || 'Memory').slice(0,48) : 'Memory',
      color: approved ? art.color : '', scene: 'courtyard', x, y, revealed: discovered.has(memory.id) };
  });
}
