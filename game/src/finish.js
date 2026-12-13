// What closes a wing and what closes the vault: the wing-clear card with its next-wing
// hook, and the finish sheet with the final clock, the move count, the rank, the wing-by-wing
// recap and the way deeper into the vault.

import { STAGE, MAZE_FRAME, PALETTE, FONTS, formatClock, rankFor, RANK_LADDER } from './config.js';
import { WING_NAMES } from './config.js';
import { totalSeconds } from './run.js';
import { charmLine } from './charms.js';
import { SLUICEWAY } from './sluiceway.js';
import { FORK } from './routeFork.js';

function inkPanel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(29, 40, 64, 0.94)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
  ctx.strokeStyle = 'rgba(241, 228, 195, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 10, y + 10, w - 20, h - 20);
  ctx.restore();
}

export function drawWingClear(ctx, run) {
  // A stamp on the sheet, not a modal: the wing's recap rides the bottom edge of the maze,
  // so the mapped wing stays readable behind the numbers.
  const recap = run.recap[run.recap.length - 1];
  const w = 470;
  const h = 74;
  const x = (STAGE.width - w) / 2;
  const y = MAZE_FRAME.y + MAZE_FRAME.height - h - 10;
  inkPanel(ctx, x, y, w, h);
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.goldGlow;
  ctx.font = FONTS.display(16);
  ctx.fillText(`WING ${recap.floor} MAPPED`, x + 20, y + 24);
  ctx.fillStyle = PALETTE.parchmentLight;
  ctx.font = FONTS.sans(9, 700);
  ctx.fillText(WING_NAMES[recap.floor - 1], x + 150, y + 24);
  const stats = [
    ['CLOCK', formatClock(recap.seconds)],
    ['MOVES', String(recap.moves)],
    ['KEYS', String(recap.keys)],
    ['MAPPED', `${recap.mapped}%`],
  ];
  stats.forEach(([label, value], i) => {
    const cx = x + 20 + i * 112;
    ctx.fillStyle = 'rgba(241, 228, 195, 0.6)';
    ctx.font = FONTS.sans(8, 800);
    ctx.fillText(label, cx, y + 44);
    ctx.fillStyle = PALETTE.parchmentLight;
    ctx.font = FONTS.mono(14, 700);
    ctx.fillText(value, cx, y + 58);
  });
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(241, 228, 195, 0.66)';
  ctx.font = FONTS.mono(9, 700);
  if (recap.floor < 5) {
    ctx.fillText(`NEXT ${recap.floor + 1}/5 · ENTER TO DESCEND`, x + w - 20, y + 58);
  } else {
    ctx.fillText('FLOOR 5/5 · ENTER FOR THE SHEET', x + w - 20, y + 58);
  }
  ctx.restore();
}

/** Whole-second wing clocks that add up to the rounded final time: floors first, then the
 *  leftover seconds go to the wings with the largest fractions. Every row is exact. */
function exactClocks(recap, total) {
  const raw = recap.map((entry) => entry.seconds);
  const clocks = raw.map((value) => Math.floor(value));
  const order = raw
    .map((value, i) => ({ i, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac);
  let left = Math.round(total) - clocks.reduce((sum, value) => sum + value, 0);
  for (let k = 0; left > 0; k += 1, left -= 1) clocks[order[k % order.length].i] += 1;
  return clocks;
}

export function drawFinish(ctx, run) {
  ctx.save();
  // The finish sheet: parchment, an ink frame, and a gold seal in the corner.
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, STAGE.width - 28, STAGE.height - 28);
  ctx.lineWidth = 1;
  ctx.strokeRect(20, 20, STAGE.width - 40, STAGE.height - 40);

  const seconds = totalSeconds(run);
  const rank = rankFor(seconds, run.spec.parSeconds);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = FONTS.display(40);
  ctx.fillText('VAULT MAPPED', 52, 70);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = FONTS.sans(11, 700);
  ctx.fillText(`FIVE WINGS · ${run.spec.namedRooms} NAMED ROOMS · ${run.spec.shortcutDoors} SHORTCUT DOORS · SEED ${run.seed}`, 54, 98);

  // The three numbers that matter, big enough to read at a glance.
  const blocks = [
    { label: 'FINAL TIME', value: formatClock(seconds), w: 250 },
    { label: 'TOTAL MOVES', value: String(run.moves), w: 210 },
    { label: 'WRONG TURNS', value: `${run.wrongTurns} · +${run.penalties}s`, w: 220 },
  ];
  let bx = 52;
  for (const block of blocks) {
    ctx.fillStyle = 'rgba(29, 40, 64, 0.06)';
    ctx.fillRect(bx, 116, block.w, 86);
    ctx.strokeStyle = 'rgba(29, 40, 64, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, 116, block.w, 86);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = FONTS.sans(9.5, 800);
    ctx.fillText(block.label, bx + 12, 134);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = FONTS.mono(34, 700);
    ctx.fillText(block.value, bx + 12, 172);
    bx += block.w + 14;
  }

  // The ledger: the final time split into its exact parts, so no second hides in a total.
  // The reading part is the remainder by construction, and the parts add back to the whole.
  const total = Math.round(seconds * 10) / 10;
  const shownSteps = Math.round(run.stepSeconds * 10) / 10;
  const shownRead = Math.round((total - shownSteps - run.penalties) * 10) / 10;
  const clocks = exactClocks(run.recap, seconds);
  const clockSum = clocks.reduce((sum, value) => sum + value, 0);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = FONTS.mono(9, 700);
  ctx.fillText(`LEDGER ${total}s = STEPS ${shownSteps}s + PENALTIES ${run.penalties}s + READING ${shownRead}s`, 54, 212);
  ctx.fillText(`WING CLOCKS SUM ${formatClock(clockSum)} · FINAL ${formatClock(seconds)}`, 560, 212);

  // The rank seal.
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(880, 160, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = FONTS.display(52);
  ctx.textAlign = 'center';
  ctx.fillText(rank.id, 880, 150);
  ctx.font = FONTS.sans(7.5, 800);
  const sealWords = rank.title.split(' ');
  sealWords.forEach((word, i) => ctx.fillText(word, 880, 182 + i * 10));

  // The wing-by-wing recap.
  const tableY = 226;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = FONTS.sans(10, 800);
  ctx.fillText('WING', 54, tableY);
  ctx.fillText('NAME', 104, tableY);
  ctx.textAlign = 'right';
  ctx.fillText('CLOCK', 600, tableY);
  ctx.fillText('MOVES', 680, tableY);
  ctx.fillText('KEYS', 750, tableY);
  ctx.fillText('MAPPED', 830, tableY);
  ctx.fillText('SAVED', 910, tableY);
  ctx.strokeStyle = 'rgba(29, 40, 64, 0.35)';
  ctx.beginPath();
  ctx.moveTo(52, tableY + 9);
  ctx.lineTo(958, tableY + 9);
  ctx.stroke();
  run.recap.forEach((entry, i) => {
    const rowY = tableY + 26 + i * 20;
    const wingClock = formatClock(clocks[i] ?? entry.seconds);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = FONTS.mono(10, 700);
    ctx.fillText(`${entry.floor}`, 54, rowY);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = FONTS.sans(10, 700);
    ctx.fillText(WING_NAMES[entry.floor - 1], 104, rowY);
    ctx.textAlign = 'right';
    ctx.font = FONTS.mono(10, 700);
    ctx.fillText(wingClock, 600, rowY);
    ctx.fillText(String(entry.moves), 680, rowY);
    ctx.fillText(String(entry.keys), 750, rowY);
    ctx.fillText(`${entry.mapped}%`, 830, rowY);
    ctx.fillText(`${entry.saved}s`, 910, rowY);
  });

  // What the sealed wing cost and what the charms gave: the two lines the recap cannot hold.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = FONTS.mono(9.5, 700);
  const paid = run.sluiceway ? run.sluiceway.paid : 0;
  ctx.fillText(`SLUICEWAY ${paid}/${SLUICEWAY.seals} SEALS PAID · ${paid * SLUICEWAY.toll} KEYS`, 54, 352);
  ctx.fillText(`CHARMS ${run.charms.length}/3 · ${charmLine(run.charms)}`, 54, 368);

  // The Fork stamp: YOU against SABLE, itemised so the margin is the difference of two clocks
  // and not a typed number.
  if (run.forkRecord) {
    const r = run.forkRecord;
    const sx = 52;
    const sy = 476;
    const sw = 470;
    const sh = 76;
    const row = (label, value, right, color, font) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(241, 228, 195, 0.6)';
      ctx.font = FONTS.sans(8, 800);
      ctx.fillText(label, sx + 14, sy + 22 + row.i * 17);
      ctx.fillStyle = color;
      ctx.font = font;
      ctx.fillText(value, sx + 70, sy + 22 + row.i * 17);
      if (right) {
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(241, 228, 195, 0.85)';
        ctx.font = FONTS.mono(10, 700);
        ctx.fillText(right, sx + sw - 14, sy + 22 + row.i * 17);
      }
      row.i += 1;
    };
    row.i = 0;
    inkPanel(ctx, sx, sy, sw, sh);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.goldGlow;
    ctx.font = FONTS.sans(9, 800);
    ctx.fillText(`YOU vs SABLE · WING ${r.floor} · ${FORK.name}`, sx + 14, sy + 7);
    row('YOU', `WALK ${r.you.walk}s + PEN ${r.you.pen}s = ${r.you.clock}s`, r.chosen === 'a' ? 'TOOK A · 1 KEY' : 'TOOK B · KEY KEPT', PALETTE.parchmentLight, FONTS.mono(11, 700));
    row('SABLE', `WALK ${r.sable.walk}s - GHOST ${r.sable.ghost}s = ${r.sable.clock}s`, `GHOST -${FORK.sableGhostSteps} STEPS`, PALETTE.parchmentLight, FONTS.mono(11, 700));
    row('MARGIN', r.margin >= 0 ? `${r.margin}s AHEAD` : `${-r.margin}s BEHIND`, '', PALETTE.goldGlow, FONTS.mono(10, 700));
    ctx.restore();
  }

  // The next-wing hook and the rank ladder.
  const hookY = 400;
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(52, hookY, 470, 62);
  ctx.fillStyle = PALETTE.goldGlow;
  ctx.textAlign = 'left';
  ctx.font = FONTS.sans(11, 800);
  ctx.fillText('NEXT WING', 68, hookY + 20);
  ctx.fillStyle = PALETTE.parchmentLight;
  ctx.font = FONTS.sans(14, 800);
  ctx.fillText('THE HIDDEN STACK · A NEW CARVE, A NEW SEED', 68, hookY + 40);

  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = FONTS.sans(9, 700);
  ctx.fillText('RANK LADDER', 552, hookY + 6);
  let ry = hookY + 22;
  for (const rung of RANK_LADDER) {
    const current = rung.id === rank.id;
    ctx.fillStyle = current ? PALETTE.gold : 'rgba(29, 40, 64, 0.45)';
    ctx.font = FONTS.mono(9, 700);
    ctx.fillText(`${rung.id}`, 552, ry);
    ctx.fillStyle = current ? PALETTE.ink : PALETTE.inkSoft;
    ctx.font = FONTS.sans(9, current ? 800 : 400);
    ctx.fillText(rung.title, 568, ry);
    ry += 13;
  }

  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = FONTS.mono(9, 700);
  ctx.textAlign = 'left';
  ctx.fillText(`PAR ${formatClock(run.spec.parSeconds)} · PRESS ENTER FOR THE NEXT WING · R FOR A FRESH VAULT`, 52, 580);
  ctx.restore();
}
