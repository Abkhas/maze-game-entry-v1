// The cost of a wrong turn. A dead end ahead is called out before you commit, and walking
// into one and back out spills ink: ten seconds on the clock, a red flash and a marker.
// A dead end that pays a key is a find, not a mistake, and a string retrace never spills.

import { PALETTE, FONTS, WRONG_TURN_PENALTY, WARNING_SECONDS } from './config.js';
import { openNeighbors, cellAt, distanceField } from './vaultGen.js';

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
  // A small ribbon on the sheet's top edge: it warns without covering the maze.
  const { x, y, width } = rect;
  const text = `${wrong.warning.title} — ${wrong.warning.detail}`;
  ctx.save();
  ctx.font = FONTS.sans(11, 800);
  const w = Math.min(width - 24, ctx.measureText(text).width + 24);
  const h = 22;
  const bx = x + (width - w) / 2;
  const by = y + 6;
  ctx.fillStyle = 'rgba(252, 246, 230, 0.96)';
  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 1.4;
  ctx.fillRect(bx, by, w, h);
  ctx.strokeRect(bx, by, w, h);
  ctx.fillStyle = PALETTE.red;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + w / 2, by + h / 2 + 1);
  ctx.restore();
}

export function drawWrongTurn(ctx, wrong, cellRect, stage, now = 0, wing = null) {
  ctx.save();
  // The surge: a red wavefront running out along the corridors from the cell that spilled
  // the seconds, growing as the flash burns down. It is the consequence moving, not a tint.
  if (wrong.flash > 0 && wing) {
    const origin = wrong.markers.length > 0 ? wrong.markers[wrong.markers.length - 1].index : -1;
    if (origin >= 0) {
      const dist = distanceField(wing, origin);
      const grow = (1 - wrong.flash) * 7;
      for (let index = 0; index < dist.length; index += 1) {
        if (dist[index] < 0) continue;
        const band = Math.abs(dist[index] - grow);
        if (band > 0.75) continue;
        const at = cellRect(index);
        ctx.fillStyle = `rgba(217, 72, 47, ${wrong.flash * 0.42 * (1 - band / 0.75)})`;
        ctx.fillRect(at.x - at.size / 2, at.y - at.size / 2, at.size, at.size);
      }
    }
  }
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
    const alpha = wrong.flash * 0.3;
    ctx.strokeStyle = `rgba(217, 72, 47, ${alpha})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(4, 4, stage.width - 8, stage.height - 8);
  }
  ctx.restore();
}

/** The three-number proof stamp: what the shortcut saved, what the wrong turn cost, the net.
 *  One line of exact seconds, signed so the words and the signs always agree. */
export function drawProof(ctx, proof, rect) {
  if (!proof) return;
  const { x, y, width, height } = rect;
  ctx.save();
  ctx.fillStyle = 'rgba(29, 40, 64, 0.94)';
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 2, y + 2, width - 4, height - 4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  // Sign and word agree: a net gain reads -Ns SAVED, a net loss reads +Ns LOST.
  const net = proof.net >= 0 ? `-${proof.net}s SAVED` : `+${-proof.net}s LOST`;
  const segments = [
    { text: `-${proof.saved}s`, color: PALETTE.goldGlow },
    { text: `+${proof.cost}s`, color: PALETTE.redBright },
    { text: net, color: proof.net >= 0 ? PALETTE.paperWhite : PALETTE.redBright },
  ];
  let cx = x + 8;
  for (const segment of segments) {
    ctx.font = FONTS.mono(11, 700);
    ctx.fillStyle = segment.color;
    ctx.fillText(segment.text, cx, y + height / 2);
    cx += ctx.measureText(segment.text).width + 7;
    if (segment !== segments[segments.length - 1]) {
      ctx.fillStyle = 'rgba(252, 246, 230, 0.4)';
      ctx.fillText('·', cx, y + height / 2);
      cx += 7;
    }
  }
  ctx.restore();
}
