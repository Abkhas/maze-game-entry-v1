// The cost of a wrong turn. A dead end ahead is called out before you commit, and walking
// into one and back out spills ink: ten seconds on the clock, a red flash and a marker.
// A dead end that pays a key is a find, not a mistake, and a string retrace never spills.

import { PALETTE, FONTS, WRONG_TURN_PENALTY, WARNING_SECONDS } from './config.js';
import { openNeighbors, cellAt } from './vaultGen.js';

export function createWrongTurn() {
  return {
    deadEnd: -1,
    deadEndPrev: -1,
    warning: null,
    warningUntil: 0,
    markers: [],
    flash: 0,
    proof: null,
    retracing: false,
  };
}

/** Is the cell one step ahead a dead end (one way in, no way on)? */
export function deadEndAhead(wing, index) {
  return openNeighbors(wing, index).length === 1;
}

/** Call before stepping: warns when the next cell is a dead end. */
export function inspectAhead(wrong, wing, nextIndex, now) {
  if (deadEndAhead(wing, nextIndex)) {
    wrong.warning = { title: 'DEAD END AHEAD', detail: 'turn back, save 10s' };
    wrong.warningUntil = now + WARNING_SECONDS;
  }
}

/** Call after stepping into `index` from `previous`. */
export function noteEntry(wrong, run, wing, index, previous, now) {
  if (wrong.warning && now < wrong.warningUntil) {
    wrong.warning = null;
  }
  if (openNeighbors(wing, index).length === 1) {
    wrong.deadEnd = index;
    wrong.deadEndPrev = previous;
    wrong.deadEndKey = false;
  }
}

/** Call after stepping from `index` to `next`: leaving a dead end the way you came costs. */
export function noteExit(wrong, run, wing, index, next, now) {
  if (wrong.deadEnd === index && wrong.deadEndPrev === next && !wrong.retracing) {
    if (wrong.deadEndKey) {
      wrong.deadEnd = -1;
      return;
    }
    // The penalty is the wing's own: wax makes a wrong turn cost more than sand does.
    const penalty = run.wrongTurnPenalty ?? WRONG_TURN_PENALTY;
    run.penalties += penalty;
    run.wrongTurns += 1;
    wrong.markers.push({ index, until: now + 2.4, text: `-${penalty}s WRONG TURN` });
    wrong.flash = 1;
    chargeProof(wrong, penalty, now);
  }
  if (wrong.deadEnd === index) wrong.deadEnd = -1;
}

/** A key found inside the dead end turns the mistake into a find. */
export function markDeadEndPaid(wrong) {
  wrong.deadEndKey = true;
}

/** Open the proof card from the run's own ledger: shortcut seconds saved against penalty seconds. */
export function showProof(wrong, savedSeconds, costSeconds, now) {
  wrong.proof = { saved: savedSeconds, cost: costSeconds, net: savedSeconds - costSeconds, until: now + 4.2 };
}

/** A wrong turn while the card is up re-writes it, so the three numbers always add up. */
export function chargeProof(wrong, costSeconds, now) {
  if (!wrong.proof) return;
  wrong.proof.cost += costSeconds;
  wrong.proof.net = wrong.proof.saved - wrong.proof.cost;
  wrong.proof.until = now + 4.2;
}

export function updateWrongTurn(wrong, dt, now) {
  wrong.flash = Math.max(0, wrong.flash - dt * 2.2);
  wrong.markers = wrong.markers.filter((marker) => marker.until > now);
  if (wrong.warning && wrong.warningUntil <= now) wrong.warning = null;
  if (wrong.proof && wrong.proof.until <= now) wrong.proof = null;
}

export function drawWarning(ctx, wrong, rect) {
  if (!wrong.warning) return;
  const { x, y, width } = rect;
  const w = Math.min(360, width - 24);
  const h = 44;
  const bx = x + (width - w) / 2;
  const by = y + 10;
  ctx.save();
  ctx.fillStyle = 'rgba(252, 246, 230, 0.96)';
  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 2;
  ctx.fillRect(bx, by, w, h);
  ctx.strokeRect(bx, by, w, h);
  ctx.fillStyle = PALETTE.red;
  ctx.font = FONTS.sans(14, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${wrong.warning.title} — ${wrong.warning.detail}`, bx + w / 2, by + h / 2 + 1);
  ctx.restore();
}

export function drawWrongTurn(ctx, wrong, cellRect, stage, now = 0) {
  ctx.save();
  for (const marker of wrong.markers) {
    if (marker.until <= now) continue;
    const at = cellRect(marker.index);
    ctx.fillStyle = 'rgba(161, 42, 29, 0.92)';
    const text = marker.text;
    ctx.font = FONTS.sans(12, 800);
    const w = ctx.measureText(text).width + 12;
    ctx.fillRect(at.x - w / 2, at.y - 26, w, 18);
    ctx.fillStyle = PALETTE.paperWhite;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, at.x, at.y - 16);
  }
  if (wrong.flash > 0) {
    const alpha = wrong.flash * 0.55;
    ctx.strokeStyle = `rgba(217, 72, 47, ${alpha})`;
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, stage.width - 16, stage.height - 16);
    ctx.fillStyle = `rgba(217, 72, 47, ${alpha * 0.12})`;
    ctx.fillRect(0, 0, stage.width, stage.height);
  }
  ctx.restore();
}

/** The three-number proof card: what the shortcut saved, what the wrong turn cost, the net. */
export function drawProof(ctx, proof, rect) {
  if (!proof) return;
  const { x, y, width, height } = rect;
  ctx.save();
  ctx.fillStyle = 'rgba(29, 40, 64, 0.94)';
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 4, y + 4, width - 8, height - 8);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Sign and word agree: a net gain reads -Ns SAVED, a net loss reads +Ns LOST.
  const net = proof.net >= 0 ? `-${proof.net}s SAVED` : `+${-proof.net}s LOST`;
  const rows = [
    { label: 'SHORTCUT SAVED', value: `-${proof.saved}s`, color: PALETTE.goldGlow },
    { label: 'WRONG TURN', value: `+${proof.cost}s`, color: PALETTE.redBright },
    { label: 'NET ON THE CLOCK', value: net, color: proof.net >= 0 ? PALETTE.paperWhite : PALETTE.redBright },
  ];
  rows.forEach((row, i) => {
    const cy = y + height * (0.18 + i * 0.3);
    ctx.fillStyle = row.color;
    ctx.font = FONTS.display(46 - i * 4);
    ctx.fillText(row.value, x + width / 2, cy);
    ctx.fillStyle = 'rgba(252, 246, 230, 0.72)';
    ctx.font = FONTS.sans(11, 700);
    ctx.fillText(row.label, x + width / 2, cy + 32);
  });
  ctx.restore();
}
