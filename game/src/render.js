// The map itself: parchment floor, ink walls drawn by hand, a gold door at the way out,
// brass keys, barred shortcut doors, the ink trail and the quill. The whole wing fits the
// frame, so the maze is read at a glance like a sheet on a desk.

import { MAZE_FRAME, PALETTE, FONTS } from './config.js';
import { cellAt, roomAt, cellIndex, inBounds, DIRECTIONS, distanceField } from './vaultGen.js';
import { threatCells } from './keeper.js';
import { drawTrail, drawQuill } from './inkTrail.js';
import { drawFork } from './forkDraw.js';
import { mulberry32, hashSeed } from './rng.js';

const paperCache = new Map();

/** The parchment under the maze, drawn once per size and cached. */
function parchmentLayer(width, height) {
  const key = `${width}x${height}`;
  if (paperCache.has(key)) return paperCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillRect(0, 0, width, height);
  const rand = mulberry32(hashSeed(width * 31 + height, 5));
  // Fibres and flecks, faint, never loud enough to fight the walls.
  for (let i = 0; i < Math.floor((width * height) / 900); i += 1) {
    const x = rand() * width;
    const y = rand() * height;
    const len = 3 + rand() * 9;
    ctx.strokeStyle = `rgba(150, 122, 70, ${0.05 + rand() * 0.07})`;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rand() - 0.5) * 2);
    ctx.stroke();
  }
  for (let i = 0; i < Math.floor((width * height) / 2600); i += 1) {
    ctx.fillStyle = `rgba(120, 92, 44, ${0.05 + rand() * 0.08})`;
    ctx.beginPath();
    ctx.arc(rand() * width, rand() * height, 0.6 + rand() * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  paperCache.set(key, canvas);
  return canvas;
}

/** The floor's own texture, drawn once per wing and cached: sand is warm and grainy, wax is
 *  glossy with pooled sheen. It is a look, so nothing here feeds a number. */
const floorCache = new Map();
function floorLayer(wing, metrics, look) {
  const key = `${look}:${wing.floor}:${Math.round(metrics.width)}x${Math.round(metrics.height)}`;
  if (floorCache.has(key)) return floorCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(metrics.width);
  canvas.height = Math.ceil(metrics.height);
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(hashSeed(wing.floor * 17 + look.length, 3));
  const w = metrics.width;
  const h = metrics.height;
  if (look === 'sand') {
    ctx.fillStyle = 'rgba(156, 119, 40, 0.10)';
    ctx.fillRect(0, 0, w, h);
    // Grains and drifted ridges: short warm strokes in rows, like wind over the floor.
    for (let i = 0; i < Math.floor((w * h) / 260); i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 2 + rand() * 7;
      ctx.strokeStyle = `rgba(126, 92, 28, ${0.06 + rand() * 0.1})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len / 2, y - 1.2, x + len, y + (rand() - 0.5) * 1.4);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i += 1) {
      const y = rand() * h;
      ctx.strokeStyle = `rgba(156, 119, 40, ${0.1 + rand() * 0.08})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + 8, w * 0.6, y - 8, w, y + 3);
      ctx.stroke();
    }
  } else {
    // Wax: a pale sheen that runs across the floor in bands, with a few pooled glosses.
    const sheen = ctx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, 'rgba(216, 180, 94, 0.05)');
    sheen.addColorStop(0.5, 'rgba(255, 240, 200, 0.16)');
    sheen.addColorStop(1, 'rgba(216, 180, 94, 0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 18 + rand() * 46;
      const pool = ctx.createRadialGradient(x, y, 0, x, y, rx);
      pool.addColorStop(0, 'rgba(255, 244, 214, 0.18)');
      pool.addColorStop(1, 'rgba(255, 244, 214, 0)');
      ctx.fillStyle = pool;
      ctx.fillRect(x - rx, y - rx, rx * 2, rx * 2);
    }
    ctx.strokeStyle = 'rgba(255, 250, 230, 0.2)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i += 1) {
      const y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + (rand() - 0.5) * 6);
      ctx.stroke();
    }
  }
  floorCache.set(key, canvas);
  return canvas;
}

/** The pixel rectangle of a maze cell for this wing. */
export function mazeMetrics(wing) {
  const cell = Math.min(MAZE_FRAME.width / wing.cols, MAZE_FRAME.height / wing.rows);
  const width = cell * wing.cols;
  const height = cell * wing.rows;
  const x = MAZE_FRAME.x + (MAZE_FRAME.width - width) / 2;
  const y = MAZE_FRAME.y + (MAZE_FRAME.height - height) / 2;
  return { cell, x, y, width, height };
}

export function cellRect(wing, index) {
  const metrics = mazeMetrics(wing);
  const { x, y } = cellAt(wing, index);
  return {
    x: metrics.x + (x + 0.5) * metrics.cell,
    y: metrics.y + (y + 0.5) * metrics.cell,
    size: metrics.cell,
  };
}

/** A hand-inked wall: a wobble from the wall's own coordinates, so it never shimmers. */
function inkLine(ctx, x1, y1, x2, y2, seed) {
  const wobble = (fh) => (fh - 0.5) * 1.5;
  const rand = mulberry32(hashSeed(seed, 11));
  const wobble1 = wobble(rand());
  const wobble2 = wobble(rand());
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.1;
  ctx.beginPath();
  ctx.moveTo(x1 + wobble1, y1 + wobble2);
  ctx.quadraticCurveTo(
    (x1 + x2) / 2 + wobble(rand()),
    (y1 + y2) / 2 + wobble(rand()),
    x2 + wobble(rand()),
    y2 + wobble(rand()),
  );
  ctx.stroke();
  ctx.strokeStyle = 'rgba(29, 40, 64, 0.35)';
  ctx.lineWidth = 5.2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** A small floating label on the sheet: exact text, pinned to a cell, never a range. */
function chip(ctx, cx, cy, text, color, background = 'rgba(252, 246, 230, 0.94)', clamp = null) {
  ctx.save();
  ctx.font = FONTS.mono(9, 700);
  const w = ctx.measureText(text).width + 8;
  const h = 13;
  // A label on the sheet never runs off it: the center is pulled back inside the edges.
  const left = clamp ? Math.min(clamp.right - w, Math.max(clamp.left, cx - w / 2)) : cx - w / 2;
  ctx.fillStyle = background;
  ctx.fillRect(left, cy - h / 2, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(left, cy - h / 2, w, h);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + w / 2, cy + 0.5);
  ctx.restore();
}

function drawExitDoor(ctx, wing, metrics) {
  const cell = metrics.cell;
  const { x, y } = cellAt(wing, wing.exit);
  const cx = metrics.x + (x + 0.5) * cell;
  const cy = metrics.y + (y + 0.5) * cell;
  // The gold glow first, so the door sits on top of it.
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 2.6);
  glow.addColorStop(0, 'rgba(255, 223, 126, 0.85)');
  glow.addColorStop(0.45, 'rgba(214, 161, 29, 0.32)');
  glow.addColorStop(1, 'rgba(214, 161, 29, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 2.6, cy - cell * 2.6, cell * 5.2, cell * 5.2);

  const w = cell * 0.62;
  const h = cell * 0.82;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.fillStyle = PALETTE.goldDeep;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h * 0.16);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  ctx.beginPath();
  ctx.arc(cx + w * 0.22, cy, Math.max(1.4, cell * 0.05), 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.ink;
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldGlow;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(cx - w / 2 + 2, cy - h / 2 + 2, w - 4, h - 4);
}

/** The Sluiceway on the sheet: the gate bars across the gold door, one disc per seal, each
 *  disc filled for the keys already paid, and the exact toll and holding under it. */
function drawGate(ctx, wing, metrics, run) {
  const boss = run.sluiceway;
  if (!boss || boss.seals === 0) return;
  const cell = metrics.cell;
  const { x, y } = cellAt(wing, wing.exit);
  const cx = metrics.x + (x + 0.5) * cell;
  const cy = metrics.y + (y + 0.5) * cell;
  const need = boss.seals * 2;
  ctx.save();
  // The bars: a lattice over the door while the gate holds.
  ctx.strokeStyle = 'rgba(29, 40, 64, 0.85)';
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(cx + i * cell * 0.2, cy - cell * 0.5);
    ctx.lineTo(cx + i * cell * 0.2, cy + cell * 0.5);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.45, cy);
  ctx.lineTo(cx + cell * 0.45, cy);
  ctx.stroke();
  // One disc per seal: paid seals are gold and solid, unpaid seals are rings.
  const paid = 3 - boss.seals;
  for (let i = 0; i < 3; i += 1) {
    const sx = cx + (i - 1) * cell * 0.3;
    const sy = Math.max(metrics.y + 8, cy - cell * 0.62);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(2.6, cell * 0.09), 0, Math.PI * 2);
    if (i < paid) {
      ctx.fillStyle = PALETTE.gold;
      ctx.fill();
    }
    ctx.strokeStyle = i < paid ? PALETTE.goldDeep : PALETTE.red;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // The exact arithmetic at the gate: what it costs, what you carry, what is short.
  const short = Math.max(0, need - run.keysHeld);
  const text = short > 0 ? `GATE ${need} · YOU ${run.keysHeld} · SHORT ${short}` : `GATE ${need} · YOU ${run.keysHeld} · READY`;
  chip(ctx, cx, cy + cell * 0.72, text, short > 0 ? PALETTE.red : PALETTE.green, undefined, {
    left: metrics.x + 4,
    right: metrics.x + metrics.width - 4,
  });
  ctx.restore();
}

function drawExitLabel(ctx, wing, metrics, steps) {
  // Pinned to the sheet's top-right corner: always readable, and it never sits on the door
  // where the gate's discs and toll chip live.
  const text = `EXIT → ${steps} steps`;
  ctx.save();
  ctx.font = FONTS.sans(11, 800);
  const width = ctx.measureText(text).width + 14;
  const left = metrics.x + metrics.width - width - 6;
  const top = metrics.y + 6;
  ctx.fillStyle = 'rgba(252, 246, 230, 0.94)';
  ctx.strokeStyle = PALETTE.goldDeep;
  ctx.lineWidth = 1.4;
  ctx.fillRect(left, top, width, 18);
  ctx.strokeRect(left, top, width, 18);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + width / 2, top + 9);
  ctx.restore();
}

function drawKey(ctx, cx, cy, cell, taken) {
  if (taken) return;
  const s = Math.max(7, cell * 0.34);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.5);
  ctx.strokeStyle = PALETTE.brass;
  ctx.fillStyle = PALETTE.brassLight;
  ctx.lineWidth = Math.max(1.6, cell * 0.08);
  ctx.beginPath();
  ctx.arc(-s * 0.45, 0, s * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s * 0.09, 0);
  ctx.lineTo(s * 0.75, 0);
  ctx.moveTo(s * 0.45, 0);
  ctx.lineTo(s * 0.45, s * 0.34);
  ctx.moveTo(s * 0.68, 0);
  ctx.lineTo(s * 0.68, s * 0.24);
  ctx.stroke();
  ctx.restore();
}

function drawDoor(ctx, wing, metrics, door) {
  const cell = metrics.cell;
  const { x, y } = cellAt(wing, door.a);
  const px = metrics.x + x * cell;
  const py = metrics.y + y * cell;
  const horizontal = door.dir === 'e';
  ctx.save();
  ctx.strokeStyle = door.locked ? PALETTE.brass : PALETTE.green;
  ctx.lineWidth = Math.max(2.2, cell * 0.12);
  ctx.beginPath();
  if (horizontal) {
    ctx.moveTo(px + cell, py + cell * 0.16);
    ctx.lineTo(px + cell, py + cell * 0.84);
  } else {
    ctx.moveTo(px + cell * 0.16, py + cell);
    ctx.lineTo(px + cell * 0.84, py + cell);
  }
  ctx.stroke();
  if (door.locked) {
    const cx = px + cell * (horizontal ? 1 : 0.5);
    const cy = py + cell * (horizontal ? 0.5 : 1);
    ctx.fillStyle = PALETTE.brass;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy - cell * 0.08, cell * 0.07, Math.PI, 0);
    ctx.stroke();
  }
  if (door.revealed) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px + 2, py + 2, cell - 4, cell - 4);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/**
 * The physical breadth of Vess's threat: every cell her reach covers is washed red, and the edge
 * of the reach is a dashed line across each open side, so the breadth is a shape you can read.
 * The wash thickens toward her, ring by ring, so the shape also says how close each cell is.
 * The cells are the same list the rail counts, so the drawing and the number always agree.
 */
function drawThreat(ctx, wing, keeper, metrics) {
  const cells = threatCells(wing, keeper);
  const set = new Set(cells);
  const cell = metrics.cell;
  const dist = distanceField(wing, keeper.index);
  ctx.save();
  // One band per step of reach: the wash gets heavier as the rings close on her, so the
  // breadth reads as a field with a center, not a flat tint.
  for (const index of cells) {
    const { x, y } = cellAt(wing, index);
    const ring = dist[index];
    const alpha = keeper.reach <= 1 ? 0.12 : 0.05 + (0.075 * ring * 2) / keeper.reach;
    ctx.fillStyle = `rgba(161, 42, 29, ${Math.min(0.3, alpha)})`;
    ctx.fillRect(metrics.x + x * cell, metrics.y + y * cell, cell, cell);
  }
  // The reach's frontier: the dashed edge of the whole shape, heavier when you stand in it.
  const inside = cells.includes(keeper.playerIn);
  ctx.strokeStyle = inside ? 'rgba(161, 42, 29, 0.92)' : 'rgba(161, 42, 29, 0.68)';
  ctx.setLineDash(inside ? [7, 3] : [4, 3]);
  ctx.lineWidth = inside ? 1.8 : 1.2;
  for (const index of cells) {
    const { x, y } = cellAt(wing, index);
    for (const dir of DIRECTIONS) {
      if (wing.cells[index][dir.key]) continue;
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (!inBounds(wing, nx, ny) || set.has(cellIndex(wing, nx, ny))) continue;
      const px = metrics.x + x * cell;
      const py = metrics.y + y * cell;
      ctx.beginPath();
      if (dir.key === 'n') { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (dir.key === 's') { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (dir.key === 'w') { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (dir.key === 'e') { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawMaze(ctx, run) {
  const wing = run.wing;
  const metrics = mazeMetrics(wing);
  const cell = metrics.cell;

  // The desk mat and the sheet.
  ctx.fillStyle = PALETTE.parchmentShade;
  ctx.fillRect(MAZE_FRAME.x - 4, MAZE_FRAME.y - 4, MAZE_FRAME.width + 8, MAZE_FRAME.height + 8);
  ctx.drawImage(parchmentLayer(Math.ceil(metrics.width), Math.ceil(metrics.height)), metrics.x, metrics.y, metrics.width, metrics.height);

  // Faint corridor shading, so the open ways read before the walls do.
  for (let index = 0; index < wing.cells.length; index += 1) {
    const { x, y } = cellAt(wing, index);
    const cellData = wing.cells[index];
    const open = (cellData.n ? 0 : 1) + (cellData.e ? 0 : 1) + (cellData.s ? 0 : 1) + (cellData.w ? 0 : 1);
    if (open >= 3) {
      ctx.fillStyle = 'rgba(120, 96, 52, 0.09)';
      ctx.fillRect(metrics.x + x * cell, metrics.y + y * cell, cell, cell);
    }
  }

  // The floor's own footing, laid over the sheet: sand sits warm and grainy, wax shines.
  if (run.feel?.floorLook) {
    ctx.drawImage(floorLayer(wing, metrics, run.feel.floorLook), metrics.x, metrics.y);
  }

  // Her threat breadth, under the walls so the ink stays on top.
  if (run.keeper) drawThreat(ctx, wing, run.keeper, metrics);

  // Named chambers, in small caps along the floor.
  for (const room of wing.rooms) {
    const { x, y } = cellAt(wing, room.index);
    ctx.save();
    ctx.fillStyle = 'rgba(29, 40, 64, 0.5)';
    ctx.font = FONTS.body(Math.max(7, Math.min(9, cell * 0.34)), 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = room.name.replace(/^THE /, '').split(' ');
    const cx = metrics.x + (x + 0.5) * cell;
    const cy = metrics.y + (y + 0.5) * cell;
    words.forEach((word, i) => {
      ctx.fillText(word, cx, cy + (i - (words.length - 1) / 2) * 8 - cell * 0.2);
    });
    ctx.restore();
  }

  // Walls, one ink stroke per wall.
  for (let index = 0; index < wing.cells.length; index += 1) {
    const { x, y } = cellAt(wing, index);
    const px = metrics.x + x * cell;
    const py = metrics.y + y * cell;
    const data = wing.cells[index];
    if (data.n) inkLine(ctx, px, py, px + cell, py, index * 4 + 1);
    if (data.w) inkLine(ctx, px, py, px, py + cell, index * 4 + 2);
    if (y === wing.rows - 1 && data.s) inkLine(ctx, px, py + cell, px + cell, py + cell, index * 4 + 3);
    if (x === wing.cols - 1 && data.e) inkLine(ctx, px + cell, py, px + cell, py + cell, index * 4 + 4);
  }

  // The entrance, inked as a gate.
  const start = cellRect(wing, wing.start);
  ctx.save();
  ctx.strokeStyle = PALETTE.inkSoft;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(start.x, start.y, cell * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = FONTS.sans(Math.max(7, cell * 0.24), 700);
  ctx.textAlign = 'center';
  ctx.fillText('IN', start.x, start.y + cell * 0.52);
  ctx.restore();

  drawExitDoor(ctx, wing, metrics);
  drawGate(ctx, wing, metrics, run);

  for (const door of wing.doors) {
    drawDoor(ctx, wing, metrics, door);
    // The exact seconds a just-opened shortcut bought, floating at its door.
    if (!door.locked && door.saved !== undefined && run.now - door.openedAt < 3) {
      const at = cellRect(wing, door.a);
      chip(ctx, at.x, at.y - cell * 0.42, `-${door.saved}s`, PALETTE.green);
    }
  }
  for (const key of wing.keys) {
    const at = cellRect(wing, key.index);
    drawKey(ctx, at.x, at.y, cell, key.taken);
    if (key.taken && key.takenAt !== undefined && run.now - key.takenAt < 2) {
      chip(ctx, at.x, at.y - cell * 0.42, '+1 KEY', PALETTE.brass);
    }
  }

  // Chalk marks, in the maze as on the map.
  for (const mark of run.tools.chalkMarks) {
    const at = cellRect(wing, mark);
    ctx.save();
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(at.x, at.y, cell * 0.24, 0, Math.PI * 2);
    ctx.moveTo(at.x - 4, at.y - 4);
    ctx.lineTo(at.x + 4, at.y + 4);
    ctx.moveTo(at.x + 4, at.y - 4);
    ctx.lineTo(at.x - 4, at.y + 4);
    ctx.stroke();
    ctx.restore();
  }

  drawTrail(ctx, run.trail, wing, (index) => cellRect(wing, index));

  // The Fork: both ways to the gold door at once, exact-priced, until one leg is chosen.
  if (run.fork) {
    drawFork(ctx, run.fork, {
      a: run.fork.a.cells.map((index) => cellRect(wing, index)),
      b: run.fork.b.cells.map((index) => cellRect(wing, index)),
    }, run.now);
  }

  drawExitLabel(ctx, wing, metrics, run.exitSteps ?? 0);

  // Keeper Vess on the board: a red seal with a pulse ring, so the rival is a presence in
  // the maze rather than a line of text on the rail. Her threat already shows where she is.
  {
    const at = cellRect(wing, run.keeper.index);
    const beat = (Math.sin(run.now * 2.4) + 1) / 2;
    ctx.save();
    ctx.strokeStyle = `rgba(161, 42, 29, ${0.35 - beat * 0.2})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(at.x, at.y, cell * (0.42 + beat * 0.18), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.red;
    ctx.fillStyle = 'rgba(161, 42, 29, 0.2)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(at.x, at.y, cell * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.red;
    ctx.font = FONTS.display(Math.max(7, cell * 0.34));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('V', at.x, at.y + 0.5);
    ctx.restore();
    // Her exact distance to the door, beside the seal: the rival's standing in one number.
    chip(ctx, at.x, at.y - cell * 0.52, `${run.keeper.gap} ${run.keeper.gap === 1 ? 'step' : 'steps'}`, PALETTE.red);
  }
  // The lantern's remaining exact seconds, while it burns.
  if (run.tools.lanternUntil > run.now) {
    const at = cellRect(wing, run.player.index);
    chip(ctx, at.x, at.y - cell * 0.55, `${Math.ceil(run.tools.lanternUntil - run.now)}s`, PALETTE.goldDeep);
  }

  // The quill, nudged by the bump when a wall refuses.
  const at = cellRect(wing, run.player.index);
  const bumpAt = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[run.player.bumpDir] ?? [0, 0];
  const bump = Math.sin(run.player.bump * Math.PI) * cell * 0.08;
  drawQuill(ctx, at.x + bumpAt[0] * bump, at.y + bumpAt[1] * bump, run.player.facing, Math.max(0.7, Math.min(1.3, cell / 26)));
}

/** A short line naming the chamber under the cartographer, for the top bar. */
export function roomUnder(run) {
  return roomAt(run.wing, run.player.index);
}
