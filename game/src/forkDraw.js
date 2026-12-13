// The Fork on the sheet: both routes to the gold door drawn at once, each labelled with its
// exact walk and clock. Choosing one collapses the other leg and stamps the seconds it bought,
// and the margin against Sable's ghost is pinned on the board as one itemised plate.

import { PALETTE, FONTS, MAZE_FRAME } from './config.js';

const TEAL = '#0f7d76';
const clampBox = { left: MAZE_FRAME.x + 2, right: MAZE_FRAME.x + MAZE_FRAME.width - 2 };

function chip(ctx, cx, cy, text, color, background = 'rgba(252, 246, 230, 0.96)') {
  ctx.save();
  ctx.font = FONTS.mono(9, 700);
  const w = ctx.measureText(text).width + 8;
  const h = 13;
  const left = Math.min(clampBox.right - w, Math.max(clampBox.left, cx - w / 2));
  const top = Math.min(MAZE_FRAME.y + MAZE_FRAME.height - h - 1, Math.max(MAZE_FRAME.y + 1, cy - h / 2));
  ctx.fillStyle = background;
  ctx.fillRect(left, top, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, w, h);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + w / 2, top + h / 2 + 0.5);
  ctx.restore();
}

/** One route as a band through its cells: solid while live, dashed once collapsed. */
function band(ctx, points, color, live, alpha) {
  if (points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = alpha;
  const cell = points[0].size;
  ctx.lineWidth = cell * (live ? 0.42 : 0.26);
  if (!live) ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.stroke();
  ctx.restore();
}

function cross(ctx, at, size) {
  ctx.save();
  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(at.x - size, at.y - size);
  ctx.lineTo(at.x + size, at.y + size);
  ctx.moveTo(at.x + size, at.y - size);
  ctx.lineTo(at.x - size, at.y + size);
  ctx.stroke();
  ctx.restore();
}

/** The stamp: two clocks and the margin, one plate, every number from the fork itself. */
function stampPlate(ctx, fork) {
  const lines = [
    ['YOU', `${fork.chosen === 'a' ? fork.a.seconds : fork.b.seconds}s`],
    ['SABLE', `${fork.sable.seconds}s`],
    ['MARGIN', `${fork.margin >= 0 ? '-' : '+'}${Math.abs(fork.margin)}s`],
  ];
  const w = 172;
  const h = 46;
  const x = MAZE_FRAME.x + MAZE_FRAME.width - w - 8;
  const y = MAZE_FRAME.y + MAZE_FRAME.height - h - 8;
  ctx.save();
  ctx.fillStyle = 'rgba(29, 40, 64, 0.94)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.textBaseline = 'middle';
  lines.forEach(([label, value], i) => {
    const rowY = y + 11 + i * 12;
    ctx.textAlign = 'left';
    ctx.fillStyle = i === 2 ? PALETTE.goldGlow : 'rgba(241, 228, 195, 0.72)';
    ctx.font = FONTS.mono(8, 700);
    ctx.fillText(label, x + 8, rowY);
    ctx.textAlign = 'right';
    ctx.fillStyle = i === 2 ? PALETTE.goldGlow : PALETTE.paperWhite;
    ctx.font = FONTS.mono(9, 700);
    ctx.fillText(value, x + w - 8, rowY);
  });
  ctx.restore();
}

/**
 * Draw the fork over the maze: gold route A, teal route B, the two prices at each midpoint.
 * After the choice the losing leg is dashed and crossed, with the walk saving it cost, and the
 * margin plate pins YOU, SABLE and the difference while the stamp is live.
 */
export function drawFork(ctx, fork, points, now) {
  if (!fork) return;
  const aLive = fork.chosen !== 'b';
  const bLive = fork.chosen !== 'a';
  band(ctx, points.a, PALETTE.goldDeep, aLive, aLive ? 0.42 : 0.2);
  band(ctx, points.b, TEAL, bLive, bLive ? 0.34 : 0.16);

  const mid = (list) => list[Math.floor(list.length / 2)];
  const aMid = mid(points.a);
  const bMid = mid(points.b);
  const aText = `A ${fork.a.steps} st · ${fork.a.seconds}s · ${fork.a.needsKey ? '1 KEY' : 'OPEN'}`;
  const bText = `B ${fork.b.steps} st · ${fork.b.seconds}s`;
  chip(ctx, aMid.x, aMid.y - aMid.size * 0.72, aText, PALETTE.goldDeep);
  chip(ctx, bMid.x, bMid.y + bMid.size * 0.72, bText, TEAL);

  if (!fork.chosen) {
    // Sable's ghost is a small teal diamond six steps along B, so her line is on the board.
    const ghostIndex = Math.min(points.b.length - 1, fork.sable.ghostSteps);
    const ghost = points.b[ghostIndex];
    ctx.save();
    ctx.fillStyle = TEAL;
    ctx.beginPath();
    ctx.moveTo(ghost.x, ghost.y - 5);
    ctx.lineTo(ghost.x + 5, ghost.y);
    ctx.lineTo(ghost.x, ghost.y + 5);
    ctx.lineTo(ghost.x - 5, ghost.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    chip(ctx, ghost.x, ghost.y - 12, `SABLE -${fork.sable.ghostSteps} ST`, TEAL);
    return;
  }

  const loser = fork.chosen === 'a' ? points.b : points.a;
  const at = mid(loser);
  cross(ctx, at, at.size * 0.26);
  // The collapsed leg's price difference, signed from the data: the walk it would have bought
  // or cost against the one taken.
  const delta = fork.b.seconds - fork.a.seconds;
  chip(ctx, at.x, at.y - at.size * 0.7, fork.chosen === 'a' ? `-${delta}s WALK` : `+${delta}s WALK`, PALETTE.green);
  if (now < fork.stampUntil) stampPlate(ctx, fork);
}
