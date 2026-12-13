// One run of the vault: five wings, one clock, one count of moves and keys, and the record
// each wing leaves behind. Nothing here draws; it holds the state the screens read.

import { SECONDS_PER_STEP, WRONG_TURN_PENALTY, WING_NAMES, WING_FEEL } from './config.js';
import { generateWing } from './vaultGen.js';
import { createFog, revealAround } from './fogMap.js';
import { createTrail } from './inkTrail.js';
import { createKeeper } from './keeper.js';
import { createWrongTurn } from './wrongTurn.js';
import { createPlayer } from './player.js';
import { createTools } from './tools.js';
import { createSluiceway } from './sluiceway.js';
import { createRouteFork } from './routeFork.js';
import { placeCharm, charmBonus } from './charms.js';
import { vaultSpec } from './spec.js';

export function createRun(seed, options = {}) {
  const wings = [];
  for (let floor = 1; floor <= 5; floor += 1) wings.push(generateWing(floor, seed));
  const run = {
    seed,
    wings,
    floor: 1,
    wing: wings[0],
    status: 'play',
    clockMode: options.clockMode ?? 'live',
    now: 0,
    elapsed: 0,
    stepSeconds: 0,
    penalties: 0,
    moves: 0,
    keysFound: 0,
    keysHeld: 0,
    keysUsed: 0,
    charms: [],
    sluiceway: null,
    fork: null,
    forkRecord: null,
    wrongTurns: 0,
    shortcutSaving: 0,
    secondsPerStep: SECONDS_PER_STEP,
    wrongTurnPenalty: WRONG_TURN_PENALTY,
    recap: [],
    wingStart: { elapsed: 0, moves: 0, keysFound: 0, shortcutSaving: 0 },
    reachedExit: false,
    notice: '',
    noticeUntil: 0,
    sound: null,
    paused: false,
    spec: null,
  };
  run.spec = vaultSpec(wings);
  enterWing(run, 1);
  return run;
}

/** Set up the live systems for a floor, carrying only the run-wide tallies. */
export function enterWing(run, floor) {
  run.floor = floor;
  run.wing = run.wings[floor - 1];
  // Each floor's footing: step cost, Vess's stride and the price of a wrong turn, read from
  // one table so the clock, the keeper and the penalty never disagree.
  const feel = WING_FEEL[floor] ?? {};
  run.secondsPerStep = feel.secondsPerStep ?? SECONDS_PER_STEP;
  run.wrongTurnPenalty = feel.wrongTurnPenalty ?? WRONG_TURN_PENALTY;
  run.feel = feel;
  run.fog = createFog(run.wing);
  run.trail = createTrail();
  run.keeper = createKeeper(run.wing, feel.keeperStride ?? 2);
  run.wrong = createWrongTurn();
  run.player = createPlayer(run.wing);
  // The charms already won feed this wing's rack; the one hidden here is a physical pickup.
  run.tools = createTools(run.wing, charmBonus(run.charms));
  run.charmPickup = placeCharm(run.wing, floor);
  // The Deep Vault's gold door sits behind the Sluiceway; the other wings have no gate.
  run.sluiceway = floor === 5 ? createSluiceway() : null;
  // The Fork belongs to SANDKEEP: the heavy wing where a shortcut is worth the most.
  run.fork = floor === 3 ? createRouteFork(run.wing, floor) : null;
  run.keysHeld = 0;
  run.reachedExit = false;
  run.wingStart = {
    elapsed: run.elapsed,
    moves: run.moves,
    keysFound: run.keysFound,
    shortcutSaving: run.shortcutSaving,
  };
  revealAround(run.fog, run.wing, run.wing.start, 1);
  run.notice = `WING ${floor} · ${WING_NAMES[floor - 1]}`;
  run.noticeUntil = run.now + 3;
}

/** Close the wing: record its stats and move to the next, or finish the vault. */
export function clearWing(run) {
  const seconds = run.elapsed - run.wingStart.elapsed;
  const moves = run.moves - run.wingStart.moves;
  run.recap.push({
    floor: run.floor,
    seconds,
    moves,
    keys: run.keysFound - run.wingStart.keysFound,
    saved: run.shortcutSaving - run.wingStart.shortcutSaving,
    mapped: Math.round((run.fog.explored.reduce((sum, v) => sum + v, 0) / run.fog.total) * 100),
  });
  if (run.floor >= 5) {
    run.status = 'finish';
    return;
  }
  run.status = 'wingClear';
}

export function nextWing(run) {
  enterWing(run, run.floor + 1);
  run.status = 'play';
}

export function totalSeconds(run) {
  return Math.round(run.elapsed);
}
