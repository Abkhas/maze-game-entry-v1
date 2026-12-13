// The SLUICEWAY: the sealed gate that guards the gold door of the Deep Vault. Three seals,
// two brass keys each, and the gate opens only when the keys are all in hand: the toll is
// exact, six keys, and a step onto the gate with fewer is turned back with the shortfall said.

export const SLUICEWAY = { name: 'SLUICEWAY', seals: 3, toll: 2 };

export function createSluiceway() {
  return { seals: SLUICEWAY.seals, paid: 0 };
}

/** The gate's exact standing from the keys in hand: what it costs, what you have, what is short. */
export function gateStanding(boss, keysHeld) {
  const need = boss.seals * SLUICEWAY.toll;
  const held = keysHeld;
  const short = Math.max(0, need - held);
  return { need, held, short, open: boss.seals === 0, ready: boss.seals === 0 || short === 0 };
}

/** Try the gate: pay every seal with keys in hand, or turn back saying how many are short. */
export function sluiceGate(boss, run) {
  if (boss.seals === 0) return { kind: 'open', message: 'THE SLUICEWAY STANDS OPEN' };
  const standing = gateStanding(boss, run.keysHeld);
  if (standing.short > 0) {
    return {
      kind: 'sealed',
      message: `SLUICEWAY SEALED · ${boss.seals} SEALS x ${SLUICEWAY.toll} KEYS · YOU CARRY ${standing.held} · SHORT ${standing.short}`,
    };
  }
  run.keysHeld -= standing.need;
  run.keysUsed += standing.need;
  boss.paid += boss.seals;
  boss.seals = 0;
  return { kind: 'open', message: `SLUICEWAY PAID · ${standing.need} KEYS · THE GOLD DOOR OPENS` };
}

/** The rail lines: the seals left, the toll each, the gate total and the shortfall. */
export function sluiceLines(boss, keysHeld, exitSteps) {
  const standing = gateStanding(boss, keysHeld);
  return {
    sealLine: boss.seals === 0 ? `SEALS 0/3 · PAID ${boss.paid * SLUICEWAY.toll} KEYS` : `SEALS ${boss.seals}/3 · ${SLUICEWAY.toll} KEYS EACH`,
    gateLine: boss.seals === 0 ? 'GATE OPEN · STEP THROUGH' : `GATE ${standing.need} KEYS · YOU ${standing.held}`,
    holdLine: boss.seals === 0 ? 'THE WAY IS CLEAR' : standing.short > 0 ? `SHORT ${standing.short} KEYS` : 'THE GATE CAN BE PAID',
    stepLine: `GATE ${exitSteps} ${exitSteps === 1 ? 'STEP' : 'STEPS'}`,
    ready: standing.ready,
  };
}
