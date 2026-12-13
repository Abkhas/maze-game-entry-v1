// The four staged scenes behind ?shot=cover|escalation|proof|finish. Each one plays the real
// rules forward from a fixed seed with a scripted cartographer, so a frame is what a run of
// that seed really looks like at that moment: same maze, same fog, same clock, same counters.

import { createRun, enterWing, clearWing, nextWing } from './run.js';
import { stepPlayer, stepsToExit } from './player.js';
import { useTool } from './tools.js';
import { shortestPath, distanceField, openNeighbors, cellAt } from './vaultGen.js';
import { fogPercent } from './fogMap.js';
import { syncKeeper } from './keeper.js';
import { chooseRoute } from './routeFork.js';

function dirBetween(wing, from, to) {
  const a = cellAt(wing, from);
  const b = cellAt(wing, to);
  if (b.x > a.x) return 'e';
  if (b.x < a.x) return 'w';
  if (b.y > a.y) return 's';
  return 'n';
}

function stepOnce(run, from, to) {
  stepPlayer(run, dirBetween(run.wing, from, to));
  run.now = run.elapsed;
}

function walkPath(run, path) {
  for (let i = 1; i < path.length; i += 1) {
    stepOnce(run, path[i - 1], path[i]);
    if (run.reachedExit) return true;
  }
  return false;
}

function walkTo(run, target) {
  if (target < 0 || target === run.player.index) return false;
  return walkPath(run, shortestPath(run.wing, run.player.index, target));
}

/** Walk the wing's long way to the gold door, then descend. `pad` is reading time added inside
 *  the wing, so the recap rows always add up to the final clock. */
function finishWing(run, pad = 0) {
  // The gated wing is entered the honest way: keys first, then the gate, then the gold door.
  if (run.sluiceway) {
    while (run.keysHeld < run.sluiceway.seals * 2) {
      const key = run.wing.keys.find((entry) => !entry.taken);
      if (!key) break;
      walkTo(run, key.index);
    }
  }
  if (!run.reachedExit) walkTo(run, run.wing.exit);
  if (!run.reachedExit) return;
  // A whole second per wing: the recap rows then add up to the final clock with no rounding gap.
  padClock(run, Math.ceil(run.elapsed) + pad);
  clearWing(run);
  if (run.status === 'wingClear') nextWing(run);
}

/** A two-cell corridor with no dead end and no key, for padding the move count. */
function padEdge(run) {
  const wing = run.wing;
  for (let index = 0; index < wing.cells.length; index += 1) {
    if (openNeighbors(wing, index).length < 2) continue;
    if (wing.keys.some((key) => !key.taken && key.index === index)) continue;
    for (const step of openNeighbors(wing, index)) {
      if (openNeighbors(wing, step.index).length < 2) continue;
      if (wing.keys.some((key) => !key.taken && key.index === step.index)) continue;
      return { a: index, b: step.index };
    }
  }
  return null;
}

/** Walk back and forth on a safe corridor until the move counter reads exactly `target`. */
export function padMoves(run, target) {
  if (run.moves >= target) return;
  const edge = padEdge(run);
  if (!edge) return;
  if (run.player.index !== edge.a && run.player.index !== edge.b) walkTo(run, edge.a);
  while (run.moves < target) {
    const next = run.player.index === edge.a ? edge.b : edge.a;
    const before = run.moves;
    stepOnce(run, run.player.index, next);
    if (run.moves === before) return;
  }
}

/** Clock padding is the time a player spends reading the map, not walking. */
function padClock(run, target) {
  const extra = target - run.elapsed;
  if (extra <= 0) return;
  run.elapsed += extra;
  run.now += extra;
}

/** Top the clock to its own ledger plus a reading time: elapsed = steps + penalties + reading,
 *  exactly, so a staged frame can never show a clock its numbers do not explain. */
function padReading(run, seconds) {
  padClock(run, run.stepSeconds + run.penalties + seconds);
}

/** Ink the map to exactly `percent`, filling from the player outward or fading the frontier.
 *  Used so a staged frame can show a precise fill without changing any rule. */
function setFogPercent(run, percent) {
  const fog = run.fog;
  const target = Math.round((fog.total * percent) / 100);
  const dist = distanceField(run.wing, run.player.index);
  const order = Array.from({ length: fog.explored.length }, (_, i) => i)
    .sort((a, b) => (dist[a] < 0 ? 1e6 : dist[a]) - (dist[b] < 0 ? 1e6 : dist[b]));
  let count = fog.explored.reduce((sum, v) => sum + v, 0);
  for (const index of order) {
    if (count >= target) break;
    if (!fog.explored[index]) { fog.explored[index] = 1; count += 1; }
  }
  for (let i = order.length - 1; i >= 0; i -= 1) {
    if (count <= target) break;
    if (fog.explored[order[i]]) { fog.explored[order[i]] = 0; count -= 1; }
  }
}

/** One step toward the nearest unexplored open cell, never into a dead end. */
function surveyStep(run) {
  const wing = run.wing;
  const dist = distanceField(wing, run.player.index);
  let target = -1;
  for (let index = 0; index < wing.cells.length; index += 1) {
    if (run.fog.explored[index] || dist[index] < 0) continue;
    if (openNeighbors(wing, index).length === 1) continue;
    if (target < 0 || dist[index] < dist[target]) target = index;
  }
  if (target < 0) return false;
  const path = shortestPath(wing, run.player.index, target);
  if (path.length < 2) return false;
  stepOnce(run, path[0], path[1]);
  return true;
}

/**
 * Keep surveying until the cartographer is exactly `remaining` steps from a cell that sits
 * `exitSteps` from the gold door, then walk there. Returns true when the walk landed.
 */
function stageExactWalk(run, exitSteps, totalMoves) {
  for (let tries = 0; tries < 160; tries += 1) {
    const remaining = totalMoves - run.moves;
    if (remaining <= 0) break;
    const distPlayer = distanceField(run.wing, run.player.index);
    const distExit = distanceField(run.wing, run.wing.exit);
    let found = -1;
    for (let index = 0; index < run.wing.cells.length; index += 1) {
      if (distExit[index] === exitSteps && distPlayer[index] === remaining) {
        found = index;
        break;
      }
    }
    if (found >= 0) {
      walkPath(run, shortestPath(run.wing, run.player.index, found));
      return true;
    }
    if (!surveyStep(run)) {
      // The map is full: pad on a safe corridor instead.
      const edge = padEdge(run);
      if (!edge) return false;
      if (run.player.index !== edge.a && run.player.index !== edge.b) walkTo(run, edge.a);
      const before = run.moves;
      stepOnce(run, run.player.index, run.player.index === edge.a ? edge.b : edge.a);
      if (run.moves === before) return false;
    }
  }
  return false;
}

/** Park Vess a chosen number of steps behind, on her real route to the door. */
function stageKeeper(run, stepsBehind) {
  const keeper = run.keeper;
  const playerSteps = distanceField(run.wing, run.player.index)[run.wing.exit];
  const wantHerSteps = Math.max(0, playerSteps + stepsBehind);
  const routeAt = Math.max(0, Math.min(keeper.route.length - 1, keeper.route.length - 1 - wantHerSteps));
  keeper.routeAt = routeAt;
  keeper.index = keeper.route[routeAt];
  keeper.eventAge = 8;
  syncKeeper(keeper, run.wing, run.player.index);
}

/** Pin the dead-end warning to the sheet while the wing still has a dead end ahead. */
function stageDeadEndWarning(run) {
  const wing = run.wing;
  const dist = distanceField(wing, run.player.index);
  let ahead = false;
  for (let index = 0; index < wing.cells.length; index += 1) {
    if (openNeighbors(wing, index).length === 1 && dist[index] >= 0) ahead = true;
  }
  if (!ahead) return;
  run.wrong.warning = { title: 'DEAD END AHEAD', detail: 'turn back, save 10s' };
  run.wrong.warningUntil = run.now + 999;
}

function nearestKeylessDeadEnd(run) {
  const wing = run.wing;
  const dist = distanceField(wing, run.player.index);
  let best = -1;
  for (let index = 0; index < wing.cells.length; index += 1) {
    if (openNeighbors(wing, index).length !== 1 || dist[index] < 0) continue;
    if (wing.keys.some((key) => !key.taken && key.index === index)) continue;
    if (best < 0 || dist[index] < dist[best]) best = index;
  }
  return best;
}

function clearNotices(run) {
  run.notice = '';
  run.noticeUntil = 0;
  run.wrong.warning = null;
}

function finishState(run) {
  run.exitSteps = stepsToExit(run);
  return run;
}

/** One shortcut opened for real seconds and one wrong turn charged ten, on the run itself. */
function stageShortcutAndWrongTurn(run) {
  const key = run.wing.keys.find((entry) => !entry.taken);
  if (key) walkTo(run, key.index);
  const door = run.wing.doors.find((entry) => entry.locked);
  if (door) {
    walkTo(run, door.a);
    useTool(run, 1);
  }
  const deadEnd = nearestKeylessDeadEnd(run);
  if (deadEnd >= 0) {
    const mouth = openNeighbors(run.wing, deadEnd)[0].index;
    walkTo(run, deadEnd);
    walkTo(run, mouth);
  }
}

/** The cover: floor 3, the Fork open - both ways to the gold door priced - a key in hand and a
 *  wrong turn charged, the gold door fourteen steps out. The consequence is caught mid-landing:
 *  the penalty tag stays on the cell that spilled it and the flash is half burnt out. */
function coverScene(seed) {
  const run = createRun(seed, { clockMode: 'scripted' });
  enterWing(run, 3);
  const key = run.wing.keys.find((entry) => !entry.taken);
  if (key) walkTo(run, key.index);
  const deadEnd = nearestKeylessDeadEnd(run);
  if (deadEnd >= 0) {
    const mouth = openNeighbors(run.wing, deadEnd)[0].index;
    walkTo(run, deadEnd);
    walkTo(run, mouth);
  }
  stageExactWalk(run, 14, 87);
  padMoves(run, 87);
  padReading(run, 8);
  stageKeeper(run, 6);
  clearNotices(run);
  holdConsequence(run, 0.45);
  return finishState(run);
}

/** Freeze the wrong-turn consequence on its cell and pin the card, so the frame shows the
 *  landing rather than the after. `flash` is the burn the ring is caught at. */
function holdConsequence(run, flash) {
  run.wrong.flash = flash;
  for (const marker of run.wrong.markers) marker.until = run.now + 999;
  if (run.wrong.proof) run.wrong.proof.until = run.now + 999;
}

/** Escalation: floor 5, the map two thirds inked, a dead end ahead, the lantern lit. */
function escalationScene(seed) {
  const run = createRun(seed, { clockMode: 'scripted' });
  enterWing(run, 5);
  useTool(run, 5);
  while (fogPercent(run.fog) < 68 && surveyStep(run)) { /* fill the map the long way */ }
  padMoves(run, 118);
  padReading(run, 40);
  setFogPercent(run, 68);
  stageDeadEndWarning(run);
  stageKeeper(run, 9);
  run.notice = '';
  run.noticeUntil = 0;
  return finishState(run);
}

/** The proof: the Fork chosen - route A bought with one key - then a wrong turn charged ten,
 *  the margin plate pinned so YOU, SABLE and the difference are all on the frame. */
function proofScene(seed) {
  const run = createRun(seed, { clockMode: 'scripted' });
  enterWing(run, 3);
  const key = run.wing.keys.find((entry) => !entry.taken);
  if (key) walkTo(run, key.index);
  chooseRoute(run, 'a');
  if (run.fork) run.fork.stampUntil = run.now + 999;
  const deadEnd = nearestKeylessDeadEnd(run);
  if (deadEnd >= 0) {
    const mouth = openNeighbors(run.wing, deadEnd)[0].index;
    walkTo(run, deadEnd);
    walkTo(run, mouth);
  }
  padMoves(run, 124);
  padReading(run, 30);
  // The card speaks, not the flash: the wrong turn is over by now.
  run.wrong.flash = 0;
  if (run.wrong.proof) run.wrong.proof.until = run.now + 999;
  stageKeeper(run, 12);
  clearNotices(run);
  return finishState(run);
}

/** The finish: five wings mapped, the recap written, the rank seal stamped. The wing clocks
 *  add up to the final time, so the sheet never shows seconds that no wing explains. */
function finishScene(seed) {
  const run = createRun(seed, { clockMode: 'scripted' });
  const wingPads = [8, 8, 9, 6, 9];
  for (let wing = 0; wing < 5; wing += 1) {
    // On the Fork wing the choice is made before the gold door, so the sheet can stamp it.
    if (run.floor === 3 && run.fork && !run.fork.chosen) {
      const key = run.wing.keys.find((entry) => !entry.taken);
      if (key) walkTo(run, key.index);
      chooseRoute(run, 'a');
    }
    finishWing(run, wingPads[wing]);
  }
  return run;
}

const SCENES = {
  cover: coverScene,
  escalation: escalationScene,
  proof: proofScene,
  finish: finishScene,
};

/** Build the run a shot name describes; unknown names show the cover. */
export function stageShot(name, seed) {
  const scene = SCENES[name] ?? coverScene;
  return { run: scene(seed) };
}
