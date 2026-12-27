// Place only memories returned by the current user's RLS-filtered query.
// A neutral marker avoids inventing objects or details about a memory.
const slots = [[116,162],[168,166],[252,162],[284,186],[146,204],[228,205]];

export function familyMarkers(memories, discovered = new Set()) {
  return memories.slice(0, slots.length).map((memory, index) => ({
    id: memory.id,
    kind: 'unknown',
    label: 'Memory',
    scene: 'courtyard',
    x: slots[index][0], y: slots[index][1],
    revealed: discovered.has(memory.id),
  }));
}
