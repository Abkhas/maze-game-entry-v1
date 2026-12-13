// The whole desk: the top bar with the big numbers, the left rail's decision and rules,
// the right rail's fog map, keeper and rival times, the tool hotbar and the spec strip.
// Every number printed here is read from the run; none is written by hand.

import { STAGE, LAYOUT, MAZE_FRAME, PALETTE, FONTS, TOOLS, formatClock, rankFor } from './config.js';
import { fogPercent, drawFogMap, drawFogLegend } from './fogMap.js';
import { keeperLine, rivalTimes, threatLine } from './keeper.js';
import { nearestDoor, nearestKey, stepsToExit } from './player.js';
import { toolLabel } from './tools.js';
import { specLine } from './spec.js';
import { sluiceLines } from './sluiceway.js';
import { charmLine } from './charms.js';

const LEFT = { x: 8, y: LAYOUT.topBarHeight + LAYOUT.gutter, w: LAYOUT.railWidth - 16 };
const RIGHT = { x: STAGE.width - LAYOUT.railWidth + 8, y: LAYOUT.topBarHeight + LAYOUT.gutter, w: LAYOUT.railWidth - 16 };

function panel(ctx, x, y, w, h, title) {
  ctx.save();
  ctx.fillStyle = 'rgba(252, 246, 230, 0.62)';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.2;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  if (title) {
    ctx.fillStyle = PALETTE.ink;
    ctx.font = FONTS.sans(9.5, 800);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, x + 7, y + 11);
    ctx.strokeStyle = 'rgba(29, 40, 64, 0.35)';
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 20);
    ctx.lineTo(x + w - 6, y + 20);
    ctx.stroke();
  }
  ctx.restore();
}

function wrap(ctx, text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawTopBar(ctx, run) {
  const h = LAYOUT.topBarHeight;
  ctx.save();
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, 0, STAGE.width, h);
  ctx.fillStyle = 'rgba(241, 228, 195, 0.06)';
  ctx.fillRect(0, h - 3, STAGE.width, 3);

  // Title and objective.
  ctx.fillStyle = PALETTE.parchmentLight;
  ctx.font = FONTS.display(14);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText("THE CARTOGRAPHER'S VAULT", 12, 17);
  ctx.fillStyle = 'rgba(241, 228, 195, 0.72)';
  ctx.font = FONTS.sans(8.5, 700);
  ctx.fillText(`${run.objective ?? 'MAP THE WING · REACH THE GOLD DOOR'}`, 12, 33);

  // The big numbers: timer, moves, keys, floor.
  const stats = [
    { label: 'TIMER', value: formatClock(run.elapsed), w: 92, color: run.wrongTurns > 0 ? PALETTE.goldGlow : PALETTE.parchmentLight },
    { label: 'MOVES', value: String(run.moves), w: 70 },
    { label: 'KEYS', value: String(run.keysHeld), w: 58 },
    { label: 'FLOOR', value: `${run.floor}/5`, w: 62 },
  ];
  let x = STAGE.width - 10;
  for (let i = stats.length - 1; i >= 0; i -= 1) {
    const stat = stats[i];
    x -= stat.w;
    ctx.fillStyle = 'rgba(241, 228, 195, 0.55)';
    ctx.font = FONTS.sans(9, 800);
    ctx.textAlign = 'left';
    ctx.fillText(stat.label, x, 13);
    ctx.fillStyle = stat.color ?? PALETTE.parchmentLight;
    ctx.font = FONTS.mono(23, 700);
    ctx.fillText(stat.value, x, 33);
    if (i > 0) {
      ctx.strokeStyle = 'rgba(241, 228, 195, 0.22)';
      ctx.beginPath();
      ctx.moveTo(x - 8, 6);
      ctx.lineTo(x - 8, h - 6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawDecision(ctx, run) {
  const box = { x: LEFT.x, y: LEFT.y, w: LEFT.w, h: 192 };
  panel(ctx, box.x, box.y, box.w, box.h, 'DECISION');

  const door = nearestDoor(run);
  const key = nearestKey(run);
  const saving = door ? Math.round((door.savingSteps * run.secondsPerStep) / 5) * 5 : 0;
  const headline = door ? 'SHORTCUT · 1 KEY' : 'NO SHORTCUT LEFT';
  const lossLine = door
    ? `saves ${saving}s · ${door.steps} steps to it`
    : `the gold door is ${run.exitSteps} steps out`;

  ctx.save();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = FONTS.display(13);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const lines = wrap(ctx, headline, box.w - 14);
  let ty = box.y + 27;
  for (const line of lines.slice(0, 2)) {
    ctx.fillText(line, box.x + 7, ty);
    ty += 15;
  }
  ctx.fillStyle = PALETTE.red;
  ctx.font = FONTS.sans(8.5, 700);
  for (const line of wrap(ctx, lossLine, box.w - 14).slice(0, 2)) {
    ctx.fillText(line, box.x + 7, ty);
    ty += 11;
  }

  // The priced options: exact payoff and exact loss, the safe one marked.
  const options = [];
  if (door) {
    options.push(run.keysHeld > 0
      ? { name: 'TURN THE KEY', payoff: `-${saving}s · door ${door.steps} steps`, loss: 'spends 1 key', safe: false }
      : { name: 'OPEN SHORTCUT', payoff: `-${saving}s · door ${door.steps} steps`, loss: 'needs a brass key', safe: false });
  }
  options.push({
    name: 'CLAIM BRASS KEY',
    payoff: key ? `+1 key · ${key.steps} steps` : 'all keys found',
    loss: key ? 'a dead end likely' : 'none left', safe: false,
  });
  options.push({
    name: 'PUSH ON',
    payoff: `exit ${run.exitSteps} steps`,
    loss: 'no key spent', safe: true,
  });

  ty += 4;
  options.forEach((option, i) => {
    option.n = String(i + 1);
    ctx.fillStyle = option.safe ? 'rgba(62, 107, 68, 0.12)' : 'rgba(214, 161, 29, 0.10)';
    ctx.fillRect(box.x + 5, ty, box.w - 10, 34);
    ctx.strokeStyle = option.safe ? PALETTE.green : 'rgba(29, 40, 64, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(box.x + 5, ty, box.w - 10, 34);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = FONTS.mono(10, 700);
    ctx.fillText(`${option.n}`, box.x + 9, ty + 4);
    ctx.font = FONTS.sans(9, 800);
    ctx.fillText(option.name, box.x + 20, ty + 4);
    if (option.safe) {
      ctx.fillStyle = PALETTE.green;
      ctx.font = FONTS.sans(7.5, 800);
      ctx.textAlign = 'right';
      ctx.fillText('SAFE', box.x + box.w - 9, ty + 5);
      ctx.textAlign = 'left';
    }
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = FONTS.mono(8, 700);
    ctx.fillText(option.payoff, box.x + 9, ty + 17);
    ctx.fillStyle = PALETTE.red;
    ctx.fillText(option.loss, box.x + 9, ty + 26);
    ty += 38;
  });
  ctx.restore();
}

function drawRules(ctx, run) {
  const y = LEFT.y + 200;
  const box = { x: LEFT.x, y, w: LEFT.w, h: 178 };
  panel(ctx, box.x, box.y, box.w, box.h, 'THE LOOP');
  ctx.save();
  ctx.textAlign = 'left';
  const rules = [
    ['KEYS', 'open shortcut doors'],
    ['WRONG TURN', `+${run.wrongTurnPenalty}s on the clock`],
    ['FOOTING', `${run.feel?.footing ?? 'HARD FLAGSTONE'} · ${run.secondsPerStep}s`],
    ['MAP', 'fills as you go'],
    ['STRING', 'back to the junction'],
    ['LANTERN', 'widens the reveal'],
  ];
  let ty = box.y + 30;
  for (const [head, detail] of rules) {
    ctx.fillStyle = PALETTE.ink;
    ctx.font = FONTS.sans(9, 800);
    ctx.fillText(head, box.x + 7, ty);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = FONTS.body(9, 400);
    ctx.fillText(detail, box.x + 7, ty + 10);
    ty += 23;
  }
  ctx.restore();
}

/** The rank seal at the foot of the left rail: where the run stands right now. */
function drawRankSeal(ctx, run) {
  const y = LEFT.y + 200 + 178;
  const box = { x: LEFT.x, y, w: LEFT.w, h: STAGE.height - LAYOUT.hotbarHeight - LAYOUT.footerHeight - y - LAYOUT.gutter };
  panel(ctx, box.x, box.y, box.w, box.h, 'RANK NOW');
  const rank = rankFor(run.elapsed, run.spec.parSeconds);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(box.x + 34, box.y + 52, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = FONTS.display(26);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rank.id, box.x + 34, box.y + 51);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = FONTS.sans(9, 800);
  const title = wrap(ctx, rank.title, box.w - 70);
  title.forEach((line, i) => ctx.fillText(line, box.x + 62, box.y + 40 + i * 12));
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = FONTS.mono(8.5, 700);
  ctx.fillText(`PAR ${formatClock(run.spec.parSeconds)}`, box.x + 8, box.y + 92);
  ctx.fillText(`${run.wrongTurns} WRONG TURNS · ${run.shortcutSaving}s SAVED`, box.x + 8, box.y + 106);
  ctx.restore();
}

function drawRightRail(ctx, run) {
  const mapBox = { x: RIGHT.x, y: RIGHT.y, w: RIGHT.w, h: RIGHT.w + 42 };
  panel(ctx, mapBox.x, mapBox.y, mapBox.w, mapBox.h, 'FOG MAP');
  const percent = fogPercent(run.fog);
  drawFogMap(ctx, run.fog, run.wing, {
    playerIndex: run.player.index,
    chalkMarks: run.tools.chalkMarks,
  }, { x: mapBox.x + 6, y: mapBox.y + 25, width: mapBox.w - 12, height: mapBox.w - 12 });
  ctx.save();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = FONTS.mono(14, 700);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`MAPPED ${percent}%`, mapBox.x + 7, mapBox.y + mapBox.h - 15);
  drawFogLegend(ctx, { x: mapBox.x + 7, y: mapBox.y + mapBox.h - 4 });
  ctx.restore();

  const keeperY = mapBox.y + mapBox.h + 8;
  panel(ctx, RIGHT.x, keeperY, RIGHT.w, 134, 'KEEPER VESS');
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.red;
  ctx.font = FONTS.sans(9, 800);
  ctx.fillText(keeperLine(run.keeper), RIGHT.x + 7, keeperY + 31);
  // The exact breadth of her threat: the same cell list the maze washes red.
  const threat = threatLine(run.wing, run.keeper, run.player.index);
  ctx.fillStyle = PALETTE.inkSoft;
  let threatSize = 8.5;
  ctx.font = FONTS.mono(threatSize, 700);
  while (ctx.measureText(threat).width > RIGHT.w - 14 && threatSize > 6) {
    threatSize -= 0.5;
    ctx.font = FONTS.mono(threatSize, 700);
  }
  ctx.fillText(threat, RIGHT.x + 7, keeperY + 57);
  if (run.keeper.event) {
    ctx.fillStyle = PALETTE.paperWhite;
    ctx.fillRect(RIGHT.x + 5, keeperY + 39, RIGHT.w - 10, 13);
    ctx.fillStyle = PALETTE.red;
    let size = 8.5;
    ctx.font = FONTS.sans(size, 800);
    while (ctx.measureText(run.keeper.event).width > RIGHT.w - 18 && size > 6) {
      size -= 0.5;
      ctx.font = FONTS.sans(size, 800);
    }
    ctx.fillText(run.keeper.event, RIGHT.x + 8, keeperY + 46);
  }
  // The three-row rival table.
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = FONTS.mono(8.5, 700);
  ctx.fillText('WING', RIGHT.x + 7, keeperY + 66);
  ctx.fillText('VESS', RIGHT.x + 70, keeperY + 66);
  ctx.fillText('YOU', RIGHT.x + 132, keeperY + 66);
  let rowY = keeperY + 82;
  for (const row of rivalTimes(run)) {
    const live = row.floor === run.floor;
    ctx.fillStyle = live ? PALETTE.ink : PALETTE.inkSoft;
    ctx.font = FONTS.mono(9.5, live ? 700 : 400);
    ctx.fillText(`${row.floor}`, RIGHT.x + 7, rowY);
    ctx.fillText(formatClock(row.vess), RIGHT.x + 70, rowY);
    ctx.fillText(row.you === null ? '--:--' : formatClock(row.you), RIGHT.x + 132, rowY);
    rowY += 14;
  }
  ctx.restore();

  // The bottom camera: on the gated wing it is the Sluiceway, elsewhere the run's tally.
  const tallyY = keeperY + 142;
  const tallyH = STAGE.height - LAYOUT.hotbarHeight - LAYOUT.footerHeight - tallyY - LAYOUT.gutter;
  if (run.sluiceway) {
    drawSluice(ctx, run, tallyY, tallyH);
    return;
  }
  panel(ctx, RIGHT.x, tallyY, RIGHT.w, tallyH, 'THIS RUN');
  ctx.save();
  ctx.textAlign = 'left';
  const rows = [
    ['KEYS FOUND', `${run.keysFound}`],
    ['KEYS USED', `${run.keysUsed}`],
    ['SHORTCUTS', `${run.shortcutSaving}s saved`],
    ['WRONG TURNS', `${run.wrongTurns} · +${run.penalties}s`],
  ];
  let ty = tallyY + 30;
  for (const [label, value] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = FONTS.sans(8.5, 700);
    ctx.fillText(label, RIGHT.x + 7, ty);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = FONTS.mono(10, 700);
    ctx.textAlign = 'right';
    ctx.fillText(value, RIGHT.x + RIGHT.w - 7, ty);
    ctx.textAlign = 'left';
    ty += 17;
  }
  ctx.restore();
}

/** The Sluiceway in the rail: seals, toll, shortfall, the step count, and the charms won. */
function drawSluice(ctx, run, y, h) {
  panel(ctx, RIGHT.x, y, RIGHT.w, h, 'THE SLUICEWAY');
  const lines = sluiceLines(run.sluiceway, run.keysHeld, stepsToExit(run));
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const rows = [
    [lines.sealLine, PALETTE.red],
    [lines.gateLine, PALETTE.ink],
    [lines.holdLine, lines.ready ? PALETTE.green : PALETTE.red],
    [lines.stepLine, PALETTE.inkSoft],
    [`CHARMS ${run.charms.length}/3 · ${charmLine(run.charms)}`, PALETTE.inkSoft],
  ];
  let ty = y + 30;
  for (const [text, color] of rows) {
    ctx.fillStyle = color;
    let size = 8.5;
    ctx.font = FONTS.mono(size, 700);
    while (ctx.measureText(text).width > RIGHT.w - 14 && size > 6) {
      size -= 0.5;
      ctx.font = FONTS.mono(size, 700);
    }
    ctx.fillText(text, RIGHT.x + 7, ty);
    ty += 13;
  }
  ctx.restore();
}

function drawHotbar(ctx, run) {
  const y = STAGE.height - LAYOUT.hotbarHeight - LAYOUT.footerHeight;
  ctx.save();
  ctx.fillStyle = 'rgba(29, 40, 64, 0.08)';
  ctx.fillRect(MAZE_FRAME.x, y, MAZE_FRAME.width, LAYOUT.hotbarHeight);
  const slotW = MAZE_FRAME.width / TOOLS.length;
  TOOLS.forEach((tool, i) => {
    const x = MAZE_FRAME.x + i * slotW;
    const count = toolLabel(run, tool.id);
    const active = tool.id === 'lantern' && run.tools.lanternUntil > run.now;
    ctx.fillStyle = active ? 'rgba(214, 161, 29, 0.25)' : count > 0 ? 'rgba(252, 246, 230, 0.7)' : 'rgba(252, 246, 230, 0.25)';
    ctx.fillRect(x + 2, y + 2, slotW - 4, LAYOUT.hotbarHeight - 4);
    ctx.strokeStyle = count > 0 ? PALETTE.ink : 'rgba(29, 40, 64, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 2, y + 2, slotW - 4, LAYOUT.hotbarHeight - 4);
    ctx.fillStyle = PALETTE.goldDeep;
    ctx.font = FONTS.mono(11, 700);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1}`, x + 7, y + 13);
    ctx.fillStyle = count > 0 ? PALETTE.ink : PALETTE.inkFaint;
    ctx.font = FONTS.sans(9.5, 800);
    ctx.fillText(tool.name, x + 19, y + 13);
    ctx.font = FONTS.mono(10, 700);
    ctx.fillText(`x${count}`, x + slotW - 26, y + 13);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = FONTS.sans(7.5, 600);
    ctx.fillText(tool.cost, x + 7, y + 26);
  });
  ctx.restore();
}

function drawFooter(ctx, run) {
  const y = STAGE.height - LAYOUT.footerHeight;
  ctx.save();
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, y, STAGE.width, LAYOUT.footerHeight);
  ctx.fillStyle = PALETTE.parchmentLight;
  ctx.font = FONTS.sans(11.5, 700);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(specLine(run.spec), 12, y + 16);
  ctx.fillStyle = 'rgba(241, 228, 195, 0.62)';
  ctx.font = FONTS.mono(9, 700);
  ctx.fillText(`VAULT SEED ${run.seed} · WASD OR ARROWS · CLICK A CORRIDOR · 1-5 TOOLS`, 12, y + 33);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.goldGlow;
  ctx.font = FONTS.mono(10, 700);
  ctx.fillText(`WING ${run.floor} · ${run.wing.cols}×${run.wing.rows} CELLS`, STAGE.width - 12, y + 16);
  ctx.fillStyle = 'rgba(241, 228, 195, 0.62)';
  ctx.font = FONTS.mono(9, 700);
  ctx.fillText(`PAR ${formatClock(run.spec.parSeconds)}`, STAGE.width - 12, y + 33);
  ctx.restore();
}

/** The notice ribbon: the last thing a tool or a key said. */
export function drawNotice(ctx, run) {
  if (!run.notice || run.noticeUntil < run.now) return;
  ctx.save();
  ctx.font = FONTS.sans(11, 800);
  const width = ctx.measureText(run.notice).width + 20;
  const x = MAZE_FRAME.x + (MAZE_FRAME.width - width) / 2;
  const y = MAZE_FRAME.y + MAZE_FRAME.height - 26;
  ctx.fillStyle = 'rgba(29, 40, 64, 0.9)';
  ctx.fillRect(x, y, width, 18);
  ctx.fillStyle = PALETTE.parchmentLight;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(run.notice, x + width / 2, y + 10);
  ctx.restore();
}

export function drawHud(ctx, run) {
  drawTopBar(ctx, run);
  drawDecision(ctx, run);
  drawRules(ctx, run);
  drawRankSeal(ctx, run);
  drawRightRail(ctx, run);
  drawHotbar(ctx, run);
  drawFooter(ctx, run);
}
