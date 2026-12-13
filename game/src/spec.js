// The vault's own numbers, read from the wings it generated: how many chambers are named,
// how many shortcut doors there are, the par for the five wings and the rank ladder.
// Nothing here is written by hand: the footer strip and the finish screen print these.

import { SECONDS_PER_STEP, WING_FEEL, TOOLS, RANK_LADDER, formatClock } from './config.js';

export function vaultSpec(wings) {
  const namedRooms = wings.reduce((sum, wing) => sum + wing.rooms.length, 0);
  const shortcutDoors = wings.reduce((sum, wing) => sum + wing.doors.length, 0);
  const brassKeys = wings.reduce((sum, wing) => sum + wing.keys.length, 0);
  const parSeconds = wings.reduce((sum, wing) => sum + wingPar(wing), 0);
  return {
    wings: wings.length,
    namedRooms,
    shortcutDoors,
    brassKeys,
    tools: TOOLS.length,
    parSeconds,
    ranks: RANK_LADDER.length,
  };
}

/** A wing's par: the long way at that floor's footing, plus a breath for the keys. */
export function wingPar(wing) {
  const secondsPerStep = WING_FEEL[wing.floor]?.secondsPerStep ?? SECONDS_PER_STEP;
  return Math.round(wing.longWay * secondsPerStep + 18);
}

/** "5 wings · 41 named rooms · 12 shortcut doors · 5 tools · par 02:41 · 6 ranks" */
export function specLine(spec) {
  return `${spec.wings} wings · ${spec.namedRooms} named rooms · ${spec.shortcutDoors} shortcut doors · `
    + `${spec.tools} tools · par ${formatClock(spec.parSeconds)} · ${spec.ranks} ranks`;
}

/** The arithmetic the HUD shows must add up: held + used = found, and the timer is the
 *  seconds the steps cost at each wing's footing, plus the penalties. */
export function checkRunArithmetic(run) {
  const keysBalance = run.keysHeld + run.keysUsed === run.keysFound;
  const timerBalance = Math.abs(run.elapsed - (run.stepSeconds + run.penalties)) < 1.5;
  return { keysBalance, timerBalance };
}
