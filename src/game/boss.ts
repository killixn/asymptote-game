// Boss fights. Everything is turn-based: nothing moves while a bullet flies.
// A boss takes its next position after each shot and goes through phases.
// What the level looks like at each turn, and what happens after a shot:
// pure functions, shared by the game, the tests and the design tool.

import type { BossPhase, Level, LevelGeometry } from './types';

export interface BossState {
  /** Current phase. */
  phase: number;
  /** Shots fired during this phase (picks the position). */
  turn: number;
  /** Weak points of this phase already destroyed. */
  destroyed: number[];
}

export const bossStart = (): BossState => ({ phase: 0, turn: 0, destroyed: [] });

export function bossOffset(ph: BossPhase, turn: number): [number, number] {
  const m = ph.moves;
  if (!m || m.length === 0) return [0, 0];
  return m[turn % m.length];
}

/** Centre of the boss for this state. */
export function bossCentre(lv: Level, st: BossState): [number, number] {
  const ph = lv.boss!.phases[st.phase];
  const [dx, dy] = bossOffset(ph, st.turn);
  return [ph.x + dx, ph.y + dy];
}

/** Does the boss move after the next shot? */
export function bossWillMove(lv: Level, st: BossState): boolean {
  const ph = lv.boss?.phases[st.phase];
  if (!ph) return false;
  const [a, b] = bossOffset(ph, st.turn);
  const [c, d] = bossOffset(ph, st.turn + 1);
  return a !== c || b !== d;
}

/** The level as it stands at this turn (and phase, for a boss). */
export function stageGeometry(lv: Level, st: BossState, turnShift = 0): LevelGeometry {
  if (!lv.boss) return { targets: lv.targets, asteroids: lv.asteroids, walls: lv.walls };
  const ph = lv.boss.phases[st.phase];
  const [dx, dy] = bossOffset(ph, st.turn + turnShift);
  return {
    targets: ph.targets.map((t) => ({ ...t, x: t.x + dx, y: t.y + dy })),
    asteroids: [...lv.asteroids, ...(ph.core ? [{ x: ph.x + dx, y: ph.y + dy, r: ph.core }] : []), ...(ph.asteroids ?? [])],
    walls: [...lv.walls, ...(ph.walls ?? [])],
  };
}

export interface BossStep {
  state: BossState;
  /** The phase was cleared by this shot. */
  cleared: boolean;
  /** The whole boss is defeated. */
  won: boolean;
  /** Weak points grew back. */
  regrew: boolean;
}

/** State after a shot that destroyed the targets `hit` (indices in the current stage). */
export function afterShot(lv: Level, st: BossState, hit: Iterable<number>): BossStep {
  if (!lv.boss) {
    const done = new Set([...st.destroyed, ...hit]);
    const won = done.size >= lv.targets.length;
    return { state: { phase: 0, turn: won ? st.turn : st.turn + 1, destroyed: [...done] }, cleared: won, won, regrew: false };
  }
  const phases = lv.boss.phases;
  const ph = phases[st.phase];
  const done = new Set([...st.destroyed, ...hit]);
  if (done.size >= ph.targets.length) {
    const won = st.phase === phases.length - 1;
    return { state: won ? { ...st, destroyed: [...done] } : { phase: st.phase + 1, turn: 0, destroyed: [] }, cleared: true, won, regrew: false };
  }
  const regrew = !!ph.regen && done.size > 0;
  return { state: { phase: st.phase, turn: st.turn + 1, destroyed: ph.regen ? [] : [...done] }, cleared: false, won: false, regrew };
}

/** All the weak points of the fight (or the targets of a normal level). */
export function totalTargets(lv: Level): number {
  return lv.boss ? lv.boss.phases.reduce((n, p) => n + p.targets.length, 0) : lv.targets.length;
}
