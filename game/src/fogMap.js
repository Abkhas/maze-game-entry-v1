// The fog of war: which cells the cartographer has seen, how much of the wing that is,
// and the small ink map on the right rail that fills in as the run goes.

import { PALETTE, FONTS } from './config.js';
import { openNeighbors, cellAt, DIRECTIONS, inBounds, cellIndex } from './vaultGen.js';

export function createFog(wing) {
  return {
    explored: new Uint8Array(wing.cols * wing.rows),
    total: wing.cols * wing.rows,
    lanternRadius: 0,
  };
}

/** Mark every cell within `radius` steps of `index` as seen. */
export function revealAround(fog, wing, index, radius) {
  const { x, y } = cellAt(wing, index);
  for (let ny = y - radius; ny <= y + radius; ny += 1) {
    for (let nx = x - radius; nx <= x + radius; nx += 1) {
      if (!inBounds(wing, nx, ny)) continue;
      if (Math.abs(nx - x) + Math.abs(ny - y) > radius + Math.floor(radius / 2)) continue;
      fog.explored[cellIndex(wing, nx, ny)] = 1;
    }
  }
  // A seen cell shows the walls it shares with its neighbours.
  fog.explored[index] = 1;
}

export function fogCount(fog) {
  let count = 0;
  for (let i = 0; i < fog.explored.length; i += 1) count += fog.explored[i];
  return count;
}

export function fogPercent(fog) {
  return Math.round((fogCount(fog) / fog.total) * 100);
}

/** The number of cells a map of `percent` would show, for staging a frame at an exact fill. */
export function fogTarget(fog, percent) {
  return Math.round((fog.total * percent) / 100);
}

export function drawFogMap(ctx, fog, wing, view, rect) {
  const { x, y, width, height } = rect;
  const cellW = width / wing.cols;
  const cellH = height / wing.rows;

  ctx.save();
  ctx.fillStyle = PALETTE.fogDeep;
  ctx.fillRect(x, y, width, height);

  for (let index = 0; index < wing.cells.length; index += 1) {
    const { x: cx, y: cy } = cellAt(wing, index);
    const px = x + cx * cellW;
    const py = y + cy * cellH;
    if (!fog.explored[index]) {
      ctx.fillStyle = index % 2 === 0 ? PALETTE.fogDeep : PALETTE.fog;
      ctx.fillRect(px, py, cellW + 0.5, cellH + 0.5);
      continue;
    }
    ctx.fillStyle = PALETTE.parchmentLight;
    ctx.fillRect(px, py, cellW + 0.5, cellH + 0.5);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = Math.max(0.8, cellW * 0.16);
    const cell = wing.cells[index];
    ctx.beginPath();
    if (cell.n) { ctx.moveTo(px, py); ctx.lineTo(px + cellW, py); }
    if (cell.s) { ctx.moveTo(px, py + cellH); ctx.lineTo(px + cellW, py + cellH); }
    if (cell.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cellH); }
    if (cell.e) { ctx.moveTo(px + cellW, py); ctx.lineTo(px + cellW, py + cellH); }
    ctx.stroke();
  }

  // Chalk marks stay on the map whatever the fog.
  ctx.strokeStyle = PALETTE.chalk;
  ctx.fillStyle = PALETTE.chalk;
  ctx.lineWidth = 1.6;
  for (const mark of view.chalkMarks ?? []) {
    const { x: mx, y: my } = cellAt(wing, mark);
    ctx.beginPath();
    ctx.arc(x + (mx + 0.5) * cellW, y + (my + 0.5) * cellH, Math.max(2, cellW * 0.3), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Keys show once their chamber is seen; compass-marked doors show through the fog.
  for (const key of wing.keys) {
    if (key.taken || !fog.explored[key.index]) continue;
    const { x: kx, y: ky } = cellAt(wing, key.index);
    ctx.fillStyle = PALETTE.brass;
    ctx.beginPath();
    ctx.arc(x + (kx + 0.5) * cellW, y + (ky + 0.5) * cellH, Math.max(1.8, cellW * 0.24), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const door of wing.doors) {
    const seen = door.revealed || fog.explored[door.a] || fog.explored[door.b];
    if (!seen) continue;
    const { x: dx, y: dy } = cellAt(wing, door.a);
    ctx.strokeStyle = door.locked ? PALETTE.brass : PALETTE.green;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + dx * cellW - 1, y + dy * cellH - 1, cellW + 2, cellH + 2);
  }

  // The exit: a gold ring, faint until its cell is seen.
  const exitCell = cellAt(wing, wing.exit);
  const exitSeen = fog.explored[wing.exit];
  ctx.strokeStyle = exitSeen ? PALETTE.gold : 'rgba(214, 161, 29, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x + (exitCell.x + 0.5) * cellW, y + (exitCell.y + 0.5) * cellH, Math.max(2.4, cellW * 0.34), 0, Math.PI * 2);
  ctx.stroke();

  // The cartographer's own nib.
  const playerCell = cellAt(wing, view.playerIndex);
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.arc(x + (playerCell.x + 0.5) * cellW, y + (playerCell.y + 0.5) * cellH, Math.max(2, cellW * 0.28), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.paperWhite;
  ctx.beginPath();
  ctx.arc(x + (playerCell.x + 0.5) * cellW, y + (playerCell.y + 0.5) * cellH, Math.max(0.8, cellW * 0.1), 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x - 1, y - 1, width + 2, height + 2);
  ctx.restore();
}

/** The legend under the map: what bright and dark mean, in one line. */
export function drawFogLegend(ctx, rect) {
  ctx.save();
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = FONTS.sans(8.5, 600);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BRIGHT: MAPPED', rect.x, rect.y);
  ctx.fillStyle = PALETTE.fog;
  ctx.fillRect(rect.x + 78, rect.y - 4, 7, 7);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText('DARK: UNSEEN', rect.x + 89, rect.y);
  ctx.restore();
}

export { DIRECTIONS, openNeighbors };
