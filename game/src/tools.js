// The tool rack in the hotbar: a brass key that opens a shortcut door, a compass that marks
// one shortcut per wing, chalk for a junction, string that retraces to the last junction,
// and a lantern that widens the fog reveal. Every tool is spent, and every one changes the route.

import { LANTERN_SECONDS, LANTERN_RADIUS, TOOLS } from './config.js';
import { openDoor, shortestPath, openNeighbors } from './vaultGen.js';
import { revealAround } from './fogMap.js';
import { rewindTrail } from './inkTrail.js';
import { resetKeeperRoute } from './keeper.js';
import { showProof } from './wrongTurn.js';

export function createTools(wing, bonus = {}) {
  // The key is not racked: it is held in run.keysHeld, the one place the HUD and the door read.
  // The charms won add their charge on top of the base rack, tool by tool.
  return {
    counts: {
      compass: 1 + (bonus.compass ?? 0),
      chalk: 3 + (bonus.chalk ?? 0),
      string: 2 + (bonus.string ?? 0),
      lantern: 2 + (bonus.lantern ?? 0),
    },
    lanternUntil: 0,
    chalkMarks: new Set(),
  };
}

/** What the rack holds now: the keys in hand for the key, the run's own counts for the rest. */
export function toolLabel(run, id) {
  return id === 'key' ? run.keysHeld : run.tools.counts[id] ?? 0;
}

/** Try to spend tool `slot` (1..5). Returns a notice string when something happened. */
export function useTool(run, slot) {
  const tool = TOOLS[slot - 1];
  if (!tool) return null;
  const { tools, player, wing } = run;
  if (toolLabel(run, tool.id) <= 0) {
    run.notice = `${tool.name} SPENT`;
    run.sound?.('bump');
    return run.notice;
  }

  if (tool.id === 'key') {
    if (run.keysHeld <= 0) {
      run.notice = 'NO BRASS KEY HELD';
      return run.notice;
    }
    const door = wing.doors.find((entry) => entry.locked
      && (entry.a === player.index || entry.b === player.index
        || openNeighbors(wing, player.index).some((step) => step.index === entry.a || step.index === entry.b)));
    if (!door) {
      run.notice = 'STAND BY A LOCKED DOOR';
      return run.notice;
    }
    openDoor(wing, door);
    run.keysHeld -= 1;
    run.keysUsed += 1;
    const saved = Math.round((door.savingSteps * run.secondsPerStep) / 5) * 5;
    door.saved = saved;
    door.openedAt = run.now;
    run.shortcutSaving += saved;
    showProof(run.wrong, run.shortcutSaving, run.penalties, run.now);
    resetKeeperRoute(run.keeper, wing);
    run.notice = `SHORTCUT OPEN · ${saved}s SAVED`;
    run.sound?.('door');
    return run.notice;
  }

  if (tool.id === 'compass') {
    const door = wing.doors.find((entry) => entry.locked && !entry.revealed);
    if (!door) {
      run.notice = 'EVERY SHORTCUT INKED';
      return run.notice;
    }
    door.revealed = true;
    tools.counts.compass -= 1;
    run.notice = 'COMPASS · SHORTCUT MARKED';
    run.sound?.('compass');
    return run.notice;
  }

  if (tool.id === 'chalk') {
    // Erasing a mark is free: only a mark that is placed spends a chalk.
    if (tools.chalkMarks.has(player.index)) {
      tools.chalkMarks.delete(player.index);
      run.notice = 'CHALK MARK ERASED';
    } else {
      tools.chalkMarks.add(player.index);
      tools.counts.chalk -= 1;
      run.notice = 'JUNCTION MARKED IN CHALK';
    }
    run.sound?.('chalk');
    return run.notice;
  }

  if (tool.id === 'string') {
    if (player.lastJunction === player.index) {
      run.notice = 'ALREADY AT A JUNCTION';
      return run.notice;
    }
    const path = shortestPath(wing, player.index, player.lastJunction);
    if (path.length < 2) return null;
    const steps = path.length - 1;
    run.wrong.retracing = true;
    for (let i = 1; i < path.length; i += 1) {
      run.player.index = path[i];
      run.moves += 1;
      // A retraced step costs the same as a walked one, in the ledger and on the clock.
      run.stepSeconds += run.secondsPerStep;
      if (run.clockMode === 'scripted') run.elapsed += run.secondsPerStep;
    }
    run.wrong.retracing = false;
    rewindTrail(run.trail, steps);
    tools.counts.string -= 1;
    run.notice = `STRING RETRACED ${steps} STEPS`;
    run.sound?.('string');
    return run.notice;
  }

  if (tool.id === 'lantern') {
    tools.counts.lantern -= 1;
    tools.lanternUntil = run.now + LANTERN_SECONDS;
    run.fog.lanternRadius = 1;
    revealAround(run.fog, wing, player.index, LANTERN_RADIUS);
    run.notice = `LANTERN LIT · ${LANTERN_SECONDS}s`;
    run.sound?.('lantern');
    return run.notice;
  }
  return null;
}

export function updateTools(tools, run, now) {
  if (tools.lanternUntil > 0 && now >= tools.lanternUntil) {
    tools.lanternUntil = 0;
    run.fog.lanternRadius = 0;
  }
}
