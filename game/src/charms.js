// The charms: one hidden in each wing's first named chamber, each one feeding a tool. A charm
// is a real extra charge in the rack for the rest of the run, so the exact count in the hotbar
// is the base rack plus the charms won, and nothing is rounded.

export const CHARM_DEFS = [
  { id: 'chalk', name: 'CHALK CHARM', effect: '+1 chalk', tool: 'chalk' },
  { id: 'compass', name: 'COMPASS CHARM', effect: '+1 compass', tool: 'compass' },
  { id: 'lantern', name: 'LANTERN CHARM', effect: '+1 lantern', tool: 'lantern' },
];

/** The charm for a wing, hidden in its first named chamber that holds nothing else. */
export function placeCharm(wing, floor) {
  const def = CHARM_DEFS[(floor - 1) % CHARM_DEFS.length];
  const taken = new Set([wing.start, wing.exit]);
  for (const key of wing.keys) taken.add(key.index);
  for (const door of wing.doors) {
    taken.add(door.a);
    taken.add(door.b);
  }
  const room = wing.rooms.find((entry) => !taken.has(entry.index));
  return { index: room ? room.index : wing.start, def, taken: false };
}

/** Collect the charm at a cell, once. */
export function collectCharmAt(pickup, index) {
  if (!pickup || pickup.taken || pickup.index !== index) return null;
  pickup.taken = true;
  return pickup.def;
}

/** What the charms won add to a fresh tool rack, tool by tool. */
export function charmBonus(charms) {
  const bonus = {};
  for (const charm of charms) bonus[charm.tool] = (bonus[charm.tool] ?? 0) + 1;
  return bonus;
}

/** One line for the finish sheet: every charm won, in order. */
export function charmLine(charms) {
  if (charms.length === 0) return 'NO CHARMS WON';
  return charms.map((charm) => charm.name).join(' · ');
}
