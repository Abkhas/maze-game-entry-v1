// Carves one vault wing from its seed: a braided ink maze with a gold exit at the far end,
// brass keys worth hunting, locked shortcut doors that cut the long way short, and named
// chambers. Every wing is a plain grid of cells, each holding its four walls.

import { hashSeed, mulberry32, shuffled } from './rng.js';
import { WING_SIZES } from './config.js';

// n/e/s/w: the wall's letter, the step across it, and the wall it faces on the next cell.
export const DIRECTIONS = [
  { key: 'n', dx: 0, dy: -1, opposite: 's' },
  { key: 'e', dx: 1, dy: 0, opposite: 'w' },
  { key: 's', dx: 0, dy: 1, opposite: 'n' },
  { key: 'w', dx: -1, dy: 0, opposite: 'e' },
];

const ROOM_NAMES = [
  'THE INK WELL', 'LEDGER HALL', 'THE BRASS CLOSET', 'THE FOG GALLERY', 'THE QUILL STAIR',
  'THE SEAL ROOM', 'THE MAP TABLE', 'THE DROWNED SHELF', 'THE COMPASS ROTUNDA', 'THE INK CELLAR',
  'THE CHAIN WALK', 'THE RED LEDGER', 'THE VAULT MOUTH', 'THE PAPER CISTERN', 'THE GILDED LOCK',
  'THE NORTH STACK', 'THE SOUTH STACK', "THE CARTOGRAPHER'S DESK", 'THE WAX ROOM', 'THE BROKEN SEAL',
  'THE MARGIN', 'THE INDEX', 'THE FOOTNOTE', 'THE BLANK PAGE', 'THE RUBRIC',
  'THE GUTTER', 'THE FLYLEAF', 'THE COLOPHON', 'THE PLATE ROOM', 'THE PRESS',
  'THE QUIRE', 'THE VELLUM HALL', 'THE INK STONE', 'THE PENKNIFE', 'THE SAND BOX',
  'THE STITCHERY', 'THE SPINE', 'THE FOLIO', 'THE CATCHWORD', 'THE ERRATA',
  'THE SIGIL', 'THE GATEHOUSE', 'THE WELL STAIR', 'THE LAMPLIGHT', 'THE COLD PRESS',
];

export function cellIndex(wing, x, y) {
  return y * wing.cols + x;
}

export function inBounds(wing, x, y) {
  return x >= 0 && y >= 0 && x < wing.cols && y < wing.rows;
}

export function cellAt(wing, index) {
  return { x: index % wing.cols, y: Math.floor(index / wing.cols) };
}

export function openNeighbors(wing, index) {
  const { x, y } = cellAt(wing, index);
  const cell = wing.cells[index];
  const out = [];
  for (const dir of DIRECTIONS) {
    if (!cell[dir.key]) out.push({ dir: dir.key, index: cellIndex(wing, x + dir.dx, y + dir.dy) });
  }
  return out;
}

export function wallBetween(wing, index, dirKey) {
  const dir = DIRECTIONS.find((d) => d.key === dirKey);
  const { x, y } = cellAt(wing, index);
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (!inBounds(wing, nx, ny)) return true;
  return wing.cells[index][dirKey];
}

export function carve(wing, index, dirKey) {
  const dir = DIRECTIONS.find((d) => d.key === dirKey);
  const { x, y } = cellAt(wing, index);
  const next = cellIndex(wing, x + dir.dx, y + dir.dy);
  wing.cells[index][dirKey] = false;
  wing.cells[next][dir.opposite] = false;
  return next;
}

/** Steps from `from` to every cell (-1 where a wall keeps it out). */
export function distanceField(wing, from) {
  const dist = new Int32Array(wing.cols * wing.rows).fill(-1);
  dist[from] = 0;
  const queue = [from];
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    for (const step of openNeighbors(wing, index)) {
      if (dist[step.index] !== -1) continue;
      dist[step.index] = dist[index] + 1;
      queue.push(step.index);
    }
  }
  return dist;
}

/** The shortest walk from one cell to another, as a list of cells (empty when walled off). */
export function shortestPath(wing, from, to) {
  if (from === to) return [from];
  const dist = distanceField(wing, from);
  if (dist[to] === -1) return [];
  const path = [to];
  let index = to;
  while (index !== from) {
    const next = openNeighbors(wing, index).find((step) => dist[step.index] === dist[index] - 1);
    if (!next) break;
    index = next.index;
    path.push(index);
  }
  return path.reverse();
}

/** Carve a perfect maze, then braid it: some dead ends open into loops, more on every floor. */
function carveMaze(wing, rand, floor) {
  const total = wing.cols * wing.rows;
  const visited = new Uint8Array(total);
  const start = Math.floor(rand() * total);
  const stack = [start];
  visited[start] = 1;
  while (stack.length > 0) {
    const index = stack[stack.length - 1];
    const { x, y } = cellAt(wing, index);
    // Options are neighbours across a wall that the carve has not reached yet.
    const options = shuffled(rand, DIRECTIONS.filter((dir) => inBounds(wing, x + dir.dx, y + dir.dy)
      && wing.cells[index][dir.key]
      && !visited[cellIndex(wing, x + dir.dx, y + dir.dy)]));
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[0];
    carve(wing, index, dir.key);
    const next = cellIndex(wing, x + dir.dx, y + dir.dy);
    visited[next] = 1;
    stack.push(next);
  }
  // Braiding: each dead end has a chance to open into a loop, so the wing feels like a vault
  // with service passages, not a single thread. Higher floors braid more.
  const braidChance = Math.min(0.55, 0.18 + floor * 0.07);
  for (let index = 0; index < total; index += 1) {
    if (openNeighbors(wing, index).length !== 1) continue;
    if (rand() > braidChance) continue;
    const options = openNeighbors(wing, index);
    if (options.length !== 1) continue;
    const { x, y } = cellAt(wing, index);
    const closed = DIRECTIONS.filter((dir) => {
      if (!inBounds(wing, x + dir.dx, y + dir.dy)) return false;
      return wing.cells[index][dir.key] && openNeighbors(wing, cellIndex(wing, x + dir.dx, y + dir.dy)).length > 1;
    });
    if (closed.length === 0) continue;
    carve(wing, index, closed[Math.floor(rand() * closed.length)].key);
  }
  // A few extra loops, so shortcuts have somewhere to cut through.
  for (let n = 0; n < floor; n += 1) {
    for (let tries = 0; tries < 40; tries += 1) {
      const index = Math.floor(rand() * total);
      const { x, y } = cellAt(wing, index);
      const closed = DIRECTIONS.filter((dir) => {
        if (!inBounds(wing, x + dir.dx, y + dir.dy)) return false;
        return wing.cells[index][dir.key];
      });
      if (closed.length === 0) continue;
      const dir = closed[Math.floor(rand() * closed.length)];
      const other = cellIndex(wing, x + dir.dx, y + dir.dy);
      if (distanceField(wing, index)[other] === 1) continue;
      carve(wing, index, dir.key);
      break;
    }
  }
}

/** Walls whose opening would save the most steps, spread apart, one team per wing. */
function placeShortcutDoors(wing, rand, floor, start, exit) {
  const fromStart = distanceField(wing, start);
  const fromExit = distanceField(wing, exit);
  const longWay = fromStart[exit];
  const candidates = [];
  for (let index = 0; index < wing.cells.length; index += 1) {
    const { x, y } = cellAt(wing, index);
    for (const dir of DIRECTIONS) {
      if (dir.key !== 'e' && dir.key !== 's') continue;
      if (!inBounds(wing, x + dir.dx, y + dir.dy)) continue;
      if (!wing.cells[index][dir.key]) continue;
      const other = cellIndex(wing, x + dir.dx, y + dir.dy);
      const through = Math.min(fromStart[index] + 1 + fromExit[other], fromStart[other] + 1 + fromExit[index]);
      const saving = longWay - Math.min(longWay, through);
      if (saving < 8) continue;
      candidates.push({ a: index, b: other, dir: dir.key, savingSteps: saving });
    }
  }
  candidates.sort((one, two) => two.savingSteps - one.savingSteps);
  const doors = [];
  const pathSet = new Set(shortestPath(wing, start, exit));
  for (const candidate of candidates) {
    if (doors.length >= floor) break;
    // A door is a detour, not a hole in the main route.
    if (pathSet.has(candidate.a) && pathSet.has(candidate.b)) continue;
    const tooClose = doors.some((door) => {
      const ax = door.a % wing.cols;
      const ay = Math.floor(door.a / wing.cols);
      const bx = candidate.a % wing.cols;
      const by = Math.floor(candidate.a / wing.cols);
      return Math.hypot(ax - bx, ay - by) < 4 + floor;
    });
    if (tooClose) continue;
    doors.push({ ...candidate, locked: true, revealed: false });
  }
  // Every wing gets a shortcut: when the filters were too strict, take the best wall anyway.
  if (doors.length === 0 && candidates.length > 0) {
    doors.push({ ...candidates[0], locked: true, revealed: false });
  }
  return { doors, longWay };
}

/** Brass keys hide in dead ends, so a wrong-looking turn can pay for itself. */
function placeKeys(wing, rand, start, exit, count) {
  const fromStart = distanceField(wing, start);
  const deadEnds = [];
  for (let index = 0; index < wing.cells.length; index += 1) {
    if (index === start || index === exit) continue;
    if (openNeighbors(wing, index).length === 1 && fromStart[index] > 0) deadEnds.push(index);
  }
  deadEnds.sort((one, two) => fromStart[one] - fromStart[two]);
  const keys = [];
  const take = [];
  for (let n = 1; n <= count; n += 1) {
    if (deadEnds.length === 0) break;
    const at = Math.min(deadEnds.length - 1, Math.floor((deadEnds.length * n) / (count + 1)));
    const index = deadEnds[at];
    if (take.includes(index)) continue;
    take.push(index);
    keys.push({ index, taken: false, id: `key-${keys.length}` });
  }
  // Any key the dead ends could not hold goes on the long way itself.
  const path = shortestPath(wing, start, exit);
  let cursor = Math.floor(path.length / 2);
  while (keys.length < count && path.length > 2) {
    const index = path[Math.min(path.length - 1, cursor)];
    if (!keys.some((key) => key.index === index) && index !== start && index !== exit) {
      keys.push({ index, taken: false, id: `key-${keys.length}` });
    }
    cursor = (cursor + 7) % path.length;
  }
  return keys;
}

/** Name the chambers: junctions and dead ends, spread across the wing. */
function nameRooms(wing, rand, count) {
  const pool = shuffled(rand, ROOM_NAMES);
  const candidates = [];
  for (let index = 0; index < wing.cells.length; index += 1) {
    const degree = openNeighbors(wing, index).length;
    if (degree === 1) candidates.push({ index, score: 2 });
    else if (degree >= 3) candidates.push({ index, score: 1 });
  }
  const rooms = [];
  for (const candidate of shuffled(rand, candidates)) {
    if (rooms.length >= count) break;
    if (rooms.some((room) => Math.abs(room.index - candidate.index) < 3)) continue;
    rooms.push({ index: candidate.index, name: pool[rooms.length % pool.length] });
  }
  return rooms;
}

export function generateWing(floor, seed) {
  const [cols, rows] = WING_SIZES[floor - 1];
  const rand = mulberry32(hashSeed(seed, floor * 101 + 7));
  const wing = {
    floor,
    cols,
    rows,
    cells: Array.from({ length: cols * rows }, () => ({ n: true, e: true, s: true, w: true })),
    doors: [],
    keys: [],
    rooms: [],
  };
  carveMaze(wing, rand, floor);

  // The entrance is a corner chamber; the exit is the farthest cell from it.
  const corners = [
    cellIndex(wing, 1, 1),
    cellIndex(wing, cols - 2, 1),
    cellIndex(wing, 1, rows - 2),
    cellIndex(wing, cols - 2, rows - 2),
  ];
  let start = corners[Math.floor(rand() * corners.length)];
  const fromStart = distanceField(wing, start);
  // The gold door is the far end of the longest walk from the entrance.
  let exit = start;
  for (let index = 0; index < fromStart.length; index += 1) {
    if (fromStart[index] > fromStart[exit]) exit = index;
  }
  if (fromStart[exit] < Math.floor(wing.cols * 0.5)) {
    // A start boxed in by braids gets a second chance from the least reachable corner.
    let far = start;
    for (const corner of corners) {
      if (distanceField(wing, corner)[exit] > distanceField(wing, far)[exit]) far = corner;
    }
    start = far;
    exit = distanceField(wing, start).reduce((best, value, index, all) => (value > all[best] ? index : best), start);
  }
  const { doors, longWay } = placeShortcutDoors(wing, rand, floor, start, exit);
  wing.start = start;
  wing.exit = exit;
  wing.doors = doors;
  // The Deep Vault carries two keys past the count: the Sluiceway's toll is paid in brass.
  wing.keys = placeKeys(wing, rand, start, exit, floor + 1 + (floor === 5 ? 2 : 0));
  wing.rooms = nameRooms(wing, rand, 4 + floor);
  wing.longWay = longWay;
  wing.path = shortestPath(wing, start, exit);
  return wing;
}

/** A key turns in a lock: the wall between the door's two cells comes down. */
export function openDoor(wing, door) {
  door.locked = false;
  wing.cells[door.a][door.dir] = false;
  const opposite = DIRECTIONS.find((dir) => dir.key === door.dir).opposite;
  wing.cells[door.b][opposite] = false;
}

/** The wing's room name at a cell, when the cell is a named chamber. */
export function roomAt(wing, index) {
  const room = wing.rooms.find((entry) => entry.index === index);
  return room ? room.name : null;
}
