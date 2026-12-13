// THE FORK: on a wing with shortcut doors two ways to the gold door are drawn at once, each
// priced from the grid itself - the walk in steps, the clock in seconds at this wing's footing.
// Route A is the short way through a locked shortcut door, paid with one brass key; route B is
// the long way, which is the way Sable knows. Choosing one collapses the other leg and stamps
// what it bought, and the two clocks are itemised so every number on the frame adds up.

import { shortestPath, openDoor } from './vaultGen.js';
import { resetKeeperRoute } from './keeper.js';
import { SECONDS_PER_STEP, WING_FEEL } from './config.js';

export const FORK = {
  id: 'fork',
  name: 'THE FORK',
  cost: 'A: 1 BRASS KEY',
  // Sable knows the long way: on route B her ghost walks six of its steps for her.
  sableGhostSteps: 6,
};

const tenth = (value) => Math.round(value * 10) / 10;

/** Seconds for a walk of `steps` at this wing's footing, to one decimal. */
export function secondsFor(steps, floor) {
  const per = WING_FEEL[floor]?.secondsPerStep ?? SECONDS_PER_STEP;
  return tenth(steps * per);
}

/**
 * Build both routes from the live wing: the shortest walk that crosses one locked door, and the
 * shortest walk that crosses none. Both are measured with the same shortestPath the player's
 * steps use, so the step counts are the grid's, not estimates.
 */
export function createRouteFork(wing, floor = wing.floor) {
  const direct = shortestPath(wing, wing.start, wing.exit);
  const bSteps = Math.max(0, direct.length - 1);

  let best = null;
  for (const door of wing.doors) {
    if (!door.locked) continue;
    const preA = shortestPath(wing, wing.start, door.a);
    const postA = shortestPath(wing, door.b, wing.exit);
    const preB = shortestPath(wing, wing.start, door.b);
    const postB = shortestPath(wing, door.a, wing.exit);
    const options = [];
    if (preA.length && postA.length) options.push({ door, pre: preA, post: postA, steps: preA.length - 1 + 1 + postA.length - 1 });
    if (preB.length && postB.length) options.push({ door, pre: preB, post: postB, steps: preB.length - 1 + 1 + postB.length - 1 });
    for (const option of options) {
      if (!best || option.steps < best.steps) best = option;
    }
  }

  const aSteps = best ? best.steps : bSteps;
  const bSeconds = secondsFor(bSteps, floor);
  const aSeconds = secondsFor(aSteps, floor);
  const sableSteps = Math.max(0, bSteps - FORK.sableGhostSteps);
  return {
    id: FORK.id,
    name: FORK.name,
    cost: FORK.cost,
    floor,
    a: {
      label: 'ROUTE A',
      color: 'gold',
      steps: aSteps,
      seconds: aSeconds,
      cells: best ? [...best.pre, ...best.post] : direct,
      door: best ? best.door : null,
      needsKey: true,
    },
    b: {
      label: 'ROUTE B',
      color: 'teal',
      steps: bSteps,
      seconds: bSeconds,
      cells: direct,
      door: null,
      needsKey: false,
    },
    sable: {
      steps: sableSteps,
      seconds: secondsFor(sableSteps, floor),
      ghostSteps: FORK.sableGhostSteps,
      ghostSeconds: tenth(FORK.sableGhostSteps * (WING_FEEL[floor]?.secondsPerStep ?? SECONDS_PER_STEP)),
    },
    savingSteps: bSteps - aSteps,
    savingSeconds: tenth(bSeconds - aSeconds),
    chosen: null,
    stampUntil: 0,
  };
}

/** The margin against Sable for a chosen side: her ghost clock minus yours, one decimal. */
export function marginFor(fork, side) {
  const you = side === 'a' ? fork.a.seconds : fork.b.seconds;
  return tenth(fork.sable.seconds - you);
}

/**
 * Choose a leg: A spends one key and opens its shortcut door, B keeps the key. Either way the
 * other leg collapses and the margin against Sable is stamped on the board and in the notice.
 */
export function chooseRoute(run, side) {
  const fork = run.fork;
  if (!fork || fork.chosen) return false;
  if (side === 'a') {
    if (run.keysHeld <= 0) {
      run.notice = 'ROUTE A NEEDS ONE BRASS KEY';
      run.noticeUntil = run.now + 2.5;
      return false;
    }
    if (fork.a.door && fork.a.door.locked) {
      openDoor(run.wing, fork.a.door);
      fork.a.door.saved = fork.savingSeconds;
      fork.a.door.openedAt = run.now;
      resetKeeperRoute(run.keeper, run.wing);
    }
    run.keysHeld -= 1;
    run.keysUsed += 1;
    run.shortcutSaving += fork.savingSeconds;
  }
  fork.chosen = side;
  fork.margin = marginFor(fork, side);
  fork.stampUntil = run.now + 6;
  run.notice = side === 'a'
    ? `ROUTE A · -${fork.savingSeconds}s WALK · -${fork.margin}s VS SABLE · 1 KEY SPENT`
    : `ROUTE B · +${fork.savingSeconds}s WALK · ${fork.margin >= 0 ? `-${fork.margin}` : `+${-fork.margin}`}s VS SABLE · KEY KEPT`;
  run.noticeUntil = run.now + 6;
  run.forkRecord = forkRecord(fork);
  return true;
}

/** The itemised end stamp: two rows that add up, and the margin between them. */
export function forkRecord(fork) {
  const you = fork.chosen === 'a' ? fork.a.seconds : fork.b.seconds;
  const sable = fork.sable.seconds;
  return {
    chosen: fork.chosen,
    floor: fork.floor,
    you: { walk: you, pen: 0, clock: you },
    sable: { walk: fork.b.seconds, ghost: fork.sable.ghostSeconds, clock: sable },
    margin: tenth(sable - you),
  };
}
