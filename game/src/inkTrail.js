// The ink trail: every corridor the cartographer walks keeps a line of ink footprints,
// freshest near the nib and fading behind, so a retraced route is plain to see.

import { PALETTE } from './config.js';

const MAX_POINTS = 160;
const MAX_ALPHA_AGE = 90;

export function createTrail() {
  return { points: [] };
}

/** Add one step; stepping straight back erases the last point instead of thickening the line. */
export function pushTrail(trail, index, facing, step) {
  const last = trail.points[trail.points.length - 1];
  if (last && last.index === index) return;
  if (last && trail.points.length > 1 && trail.points[trail.points.length - 2].index === index) {
    trail.points.pop();
    return;
  }
  trail.points.push({ index, facing, step });
  if (trail.points.length > MAX_POINTS) trail.points.shift();
}

/** Remove the last `count` points (the string tool rewinds the route). */
export function rewindTrail(trail, count) {
  for (let i = 0; i < count; i += 1) trail.points.pop();
}

/** Draw the trail in the maze, given a function from a cell index to its rectangle. */
export function drawTrail(ctx, trail, wing, cellRect) {
  const newest = trail.points.length > 0 ? trail.points[trail.points.length - 1].step : 0;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i < trail.points.length; i += 1) {
    const point = trail.points[i];
    const previous = trail.points[i - 1];
    const age = newest - point.step;
    const alpha = Math.max(0.1, 1 - age / MAX_ALPHA_AGE) * 0.55;
    const from = cellRect(previous.index);
    const to = cellRect(point.index);
    ctx.strokeStyle = `rgba(29, 40, 64, ${alpha})`;
    ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    // A footprint tick each side of the corridor, alternating.
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const side = i % 2 === 0 ? 1 : -1;
    const ox = (-dy / len) * 3 * side;
    const oy = (dx / len) * 3 * side;
    ctx.fillStyle = `rgba(29, 40, 64, ${alpha * 0.9})`;
    ctx.beginPath();
    ctx.ellipse(to.x + ox, to.y + oy, 2, 1.2, Math.atan2(dy, dx), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** The quill at the player's cell: a nib triangle turned to the facing, with a feather. */
export function drawQuill(ctx, cx, cy, facing, scale = 1) {
  const angle = { e: 0, s: Math.PI / 2, w: Math.PI, n: -Math.PI / 2 }[facing] ?? 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  // Feather behind the nib.
  ctx.strokeStyle = PALETTE.inkSoft;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.quadraticCurveTo(-9, -7, -15, -3);
  ctx.moveTo(-2, 0);
  ctx.quadraticCurveTo(-9, 7, -15, 3);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.lineTo(-2, 0);
  ctx.stroke();
  // Brass collar and ink nib.
  ctx.fillStyle = PALETTE.brass;
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(2, -4);
  ctx.lineTo(2, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.paperWhite;
  ctx.beginPath();
  ctx.arc(4.6, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
