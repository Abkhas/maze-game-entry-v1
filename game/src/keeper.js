// Keeper Vess, the rival cartographer. She walks the same vault toward the same gold door,
// and the rail tells you live where she is: resting, hunting, or closing on you.

import { distanceField, shortestPath } from './vaultGen.js';
import { SECONDS_PER_STEP, WING_FEEL } from './config.js';

export function createKeeper(wing, stride = 2) {
  return {
    index: wing.start,
    state: 'RESTING',
    gap: 0,
    reach: threatReach(wing.floor),
    route: shortestPath(wing, wing.start, wing.exit),
    routeAt: 0,
    stride,
    event: '',
    eventAge: 0,
    eventAhead: false,
    // Whether the player stood inside her reach at the last sync: the board's edge reads it.
    playerIn: false,
  };
}

/** Her route to the exit is recomputed when a shortcut opens under her feet. */
export function resetKeeperRoute(keeper, wing, fromIndex = keeper.index) {
  keeper.route = shortestPath(wing, fromIndex, wing.exit);
  keeper.routeAt = 0;
}

function stepsToExit(wing, index) {
  return distanceField(wing, index)[wing.exit];
}

/** How far her threat reaches, in steps: one on the first two wings, one more every two after. */
export function threatReach(floor) {
  return 1 + Math.floor((floor - 1) / 2);
}

/** Every cell her reach covers from where she stands, her own cell aside, counted in the grid. */
export function threatCells(wing, keeper) {
  const dist = distanceField(wing, keeper.index);
  const cells = [];
  for (let index = 0; index < dist.length; index += 1) {
    if (index === keeper.index) continue;
    if (dist[index] >= 0 && dist[index] <= keeper.reach) cells.push(index);
  }
  return cells;
}

/** The rail line: the reach, the exact number of cells it covers, and whether you stand in it. */
export function threatLine(wing, keeper, playerIndex) {
  const cells = threatCells(wing, keeper);
  return `THREAT R${keeper.reach} · ${cells.length} CELLS · YOU ${cells.includes(playerIndex) ? 'INSIDE' : 'CLEAR'}`;
}

/**
 * Advance Vess one beat of the run: she takes a step toward the exit every `stride` moves.
 * The gap is her steps to the door minus the player's: positive means she is behind.
 */
export function updateKeeper(keeper, wing, playerIndex, moves) {
  if (moves % keeper.stride === 0 && keeper.route.length > 0) {
    keeper.routeAt = Math.min(keeper.route.length - 1, keeper.routeAt + 1);
    keeper.index = keeper.route[keeper.routeAt];
  }
  syncKeeper(keeper, wing, playerIndex);
}

/** Re-read her live standing without moving her (called every frame). */
export function syncKeeper(keeper, wing, playerIndex) {
  const herDist = distanceField(wing, keeper.index)[playerIndex];
  keeper.playerIn = herDist >= 0 && herDist <= keeper.reach;
  const herSteps = stepsToExit(wing, keeper.index);
  const playerSteps = stepsToExit(wing, playerIndex);
  const gap = herSteps - playerSteps;
  keeper.gap = Math.max(0, Math.abs(gap));
  const ahead = gap < 0;
  if (keeper.gap > 16) keeper.state = 'RESTING';
  else if (keeper.gap > 6) keeper.state = 'HUNTING';
  else keeper.state = ahead ? 'LEADING' : 'CLOSING';

  if (keeper.eventAge > 0) keeper.eventAge -= 1;
  // The event text is about who is ahead: when that flips, it is replaced at once.
  if (keeper.event && keeper.eventAhead !== ahead) keeper.eventAge = 0;
  if (keeper.gap > 0 && keeper.gap <= 6 && keeper.eventAge <= 0) {
    keeper.event = ahead ? 'KEEPER AHEAD · CUT HER OFF' : 'SHE IS CLOSING IN';
    keeper.eventAhead = ahead;
    keeper.eventAge = 12;
  } else if (keeper.gap > 6 && keeper.eventAge <= 0) {
    keeper.event = '';
  }
}

/** The live line: "HUNTING · 6 steps behind". */
export function keeperLine(keeper) {
  if (keeper.gap === 0) return `${keeper.state} · level with you`;
  const side = keeper.state === 'LEADING' ? 'ahead' : 'behind';
  return `${keeper.state} · ${keeper.gap} steps ${side}`;
}

/**
 * Three rows of rival times, one for each of the last wings: Vess's pace over the wing's
 * long way, and your own recorded time (or the live clock) for the same wing.
 */
export function rivalTimes(run) {
  const rows = [];
  const first = Math.max(1, run.floor - 2);
  for (let floor = first; floor <= run.floor; floor += 1) {
    const wing = run.wings[floor - 1];
    const pace = WING_FEEL[floor]?.secondsPerStep ?? SECONDS_PER_STEP;
    const vess = Math.round(wing.longWay * pace * 0.82 + 14);
    const recap = run.recap.find((entry) => entry.floor === floor);
    const you = recap
      ? Math.round(recap.seconds)
      : floor === run.floor
        ? Math.round(run.elapsed - run.wingStart.elapsed)
        : null;
    rows.push({ floor, vess, you });
  }
  return rows;
}
