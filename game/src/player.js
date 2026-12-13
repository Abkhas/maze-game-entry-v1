// The cartographer's move: one cell per step, wall bumps that refuse the step, a facing that
// turns at once, and a queued turn so a quick tap is never eaten.

import { REVEAL_RADIUS, LANTERN_RADIUS } from './config.js';
import { cellAt, cellIndex, openNeighbors, shortestPath } from './vaultGen.js';
import { revealAround } from './fogMap.js';
import { pushTrail } from './inkTrail.js';
import { inspectAhead, noteEntry, noteExit, markDeadEndPaid } from './wrongTurn.js';
import { updateKeeper } from './keeper.js';
import { sluiceGate } from './sluiceway.js';
import { collectCharmAt } from './charms.js';

const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' };

export function createPlayer(wing) {
  return {
    index: wing.start,
    facing: 'e',
    bump: 0,
    bumpDir: null,
    queued: null,
    moveFrom: null,
    moveProgress: 1,
    lastJunction: wing.start,
  };
}

function isJunction(wing, index) {
  return openNeighbors(wing, index).length >= 3;
}

/**
 * Try one step in `dir`. Returns true when the cartographer moved. Everything that follows
 * a step happens here: the clock, the counter, the fog, the trail, the keeper, the cost of
 * a wrong turn and the wing's exit.
 */
export function stepPlayer(run, dir) {
  const { player, wing } = run;
  player.facing = dir;
  const { x, y } = cellAt(wing, player.index);
  const step = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[dir];
  const next = cellIndex(wing, x + step[0], y + step[1]);
  const blocked = wing.cells[player.index][dir] || x + step[0] < 0 || y + step[1] < 0 || x + step[0] >= wing.cols || y + step[1] >= wing.rows;
  if (blocked) {
    // A locked door is a wall with a reason: say so instead of bumping silently.
    const door = wing.doors.find((entry) => entry.locked
      && ((entry.a === player.index && entry.dir === dir) || (entry.b === player.index && OPPOSITE[entry.dir] === dir)));
    player.bump = 1;
    player.bumpDir = dir;
    if (door) run.notice = run.keysHeld > 0 ? 'PRESS 1 TO TURN THE KEY' : 'LOCKED · FIND A BRASS KEY';
    run.sound?.('bump');
    return false;
  }

  // The Sluiceway stands before the gold door: the gate is tried before the step is taken,
  // and a sealed gate turns the step back with the exact shortfall said.
  if (run.sluiceway && next === wing.exit) {
    const answer = sluiceGate(run.sluiceway, run);
    run.notice = answer.message;
    run.noticeUntil = run.now + 4;
    if (answer.kind !== 'open') {
      player.bump = 1;
      player.bumpDir = dir;
      run.sound?.('bump');
      return false;
    }
    run.sound?.('door');
  }

  const previous = player.index;
  inspectAhead(run.wrong, wing, next, run.now);
  const penaltiesBefore = run.penalties;
  noteExit(run.wrong, run, wing, previous, next, run.now);
  // The clock charges a wrong turn at once, the same in a live run and a staged one.
  if (run.penalties > penaltiesBefore) {
    run.elapsed += run.penalties - penaltiesBefore;
  }
  player.index = next;
  player.moveFrom = previous;
  player.moveProgress = 0;
  run.moves += 1;
  // The exact seconds the steps have cost this run, at each wing's own footing.
  run.stepSeconds += run.secondsPerStep;
  if (run.clockMode === 'scripted') run.elapsed += run.secondsPerStep;
  pushTrail(run.trail, next, dir, run.moves);
  revealAround(run.fog, wing, next, run.fog.lanternRadius > 0 ? LANTERN_RADIUS : REVEAL_RADIUS);
  noteEntry(run.wrong, run, wing, next, previous, run.now);
  if (isJunction(wing, next)) player.lastJunction = next;

  const key = wing.keys.find((entry) => entry.index === next && !entry.taken);
  if (key) {
    key.taken = true;
    key.takenAt = run.now;
    run.keysFound += 1;
    run.keysHeld += 1;
    markDeadEndPaid(run.wrong);
    run.notice = 'BRASS KEY FOUND';
    run.sound?.('key');
  }

  // A charm is a real extra charge in the rack: the tool it feeds goes up by one, for good.
  const charm = collectCharmAt(run.charmPickup, next);
  if (charm) {
    run.charms.push(charm);
    run.tools.counts[charm.tool] = (run.tools.counts[charm.tool] ?? 0) + 1;
    run.notice = `${charm.name} · ${charm.effect}`;
    run.sound?.('key');
  }

  updateKeeper(run.keeper, wing, next, run.moves);
  run.sound?.('step');
  if (next === wing.exit) run.reachedExit = true;
  return true;
}

/** The nearest locked door from here, with the steps and the seconds it would save. */
export function nearestDoor(run) {
  const { wing, player } = run;
  let best = null;
  for (const door of wing.doors) {
    if (!door.locked) continue;
    const fromA = shortestPath(wing, player.index, door.a);
    const fromB = shortestPath(wing, player.index, door.b);
    const path = fromA.length && (!fromB.length || fromA.length <= fromB.length) ? fromA : fromB;
    if (path.length === 0) continue;
    const steps = path.length - 1;
    if (!best || steps < best.steps) {
      best = { door, steps, from: path[path.length - 1], savingSteps: door.savingSteps };
    }
  }
  return best;
}

/** The nearest key still on the floor. */
export function nearestKey(run) {
  const { wing, player } = run;
  let best = null;
  for (const key of wing.keys) {
    if (key.taken) continue;
    const path = shortestPath(wing, player.index, key.index);
    if (path.length === 0) continue;
    const steps = path.length - 1;
    if (!best || steps < best.steps) best = { key, steps };
  }
  return best;
}

/** Steps from the player to the gold door. */
export function stepsToExit(run) {
  const path = shortestPath(run.wing, run.player.index, run.wing.exit);
  return Math.max(0, path.length - 1);
}

/** A mouse click on a cell: walk one step along the short path to it. */
export function stepToward(run, target) {
  const path = shortestPath(run.wing, run.player.index, target);
  if (path.length < 2) return false;
  const next = path[1];
  const { x, y } = cellAt(run.wing, run.player.index);
  const { x: nx, y: ny } = cellAt(run.wing, next);
  const dir = nx > x ? 'e' : nx < x ? 'w' : ny > y ? 's' : 'n';
  return stepPlayer(run, dir);
}

export function updatePlayer(player, dt) {
  player.bump = Math.max(0, player.bump - dt * 6);
  player.moveProgress = Math.min(1, player.moveProgress + dt * 9);
}

export { OPPOSITE };
