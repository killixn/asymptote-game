// Shortcut hunting: a well-made level must need the idea it teaches. These are
// the families a player already knows at each point of the game; if one of
// them solves a level, the level is badly designed. Used by the design tool
// (scripts/analyze-levels.ts, with full shots) and by the daily challenge
// generator (targets only, which is fast and stricter).

import { BULLET_RADIUS, TARGET_RADIUS } from '../config';
import type { Fn } from '../math/compile';
import { mustCompile, parseFormula } from '../math/formula';
import { familiesOf } from './notebook';
import { afterShot, bossStart, stageGeometry } from './boss';
import { simulateShot } from './simulate';
import type { Level, LevelGeometry, Target } from './types';

export type FamilyId = 'constant' | 'originLine' | 'line' | 'parabola' | 'v' | 'sqrt' | 'wave';

/** Every function of a family, on a grid. `coarse` divides the number of samples (for quick checks). */
export function* familyGrid(id: FamilyId, coarse = 1): Generator<[string, Fn]> {
  const c = coarse;
  switch (id) {
    case 'constant':
      for (let b = -6.5; b <= 6.5; b += 0.1 * c) yield [`${b.toFixed(1)}`, () => b];
      break;
    case 'originLine':
      for (let m = -2; m <= 2; m += 0.005 * c) yield [`${m.toFixed(3)}x`, (x) => m * x];
      break;
    case 'line':
      for (let m = -1.5; m <= 1.5; m += 0.01 * c)
        for (let b = -6; b <= 6; b += 0.1 * c) yield [`${m.toFixed(2)}x + ${b.toFixed(1)}`, (x) => m * x + b];
      break;
    case 'parabola':
      for (let a = -0.3; a <= 0.3; a += 0.005 * c)
        for (let h = 0; h <= 20; h += 1)
          for (let k = -6; k <= 6; k += 0.5) yield [`${a.toFixed(3)}(x - ${h})^2 + ${k}`, (x) => a * (x - h) ** 2 + k];
      break;
    case 'v':
      for (let a = -1.5; a <= 1.5; a += 0.05 * c)
        for (let h = 0; h <= 20; h += 0.5 * c)
          for (let k = -6; k <= 6; k += 0.5) yield [`${a.toFixed(2)}|x - ${h}| + ${k}`, (x) => a * Math.abs(x - h) + k];
      break;
    case 'sqrt':
      for (let a = -3; a <= 3; a += 0.025 * c)
        for (let k = -6; k <= 6; k += 0.25) yield [`${a.toFixed(3)}sqrt(x) + ${k}`, (x) => a * Math.sqrt(x) + k];
      break;
    case 'wave':
      for (let A = 0.5; A <= 5; A += 0.25 * c)
        for (let T = 4; T <= 20; T += 1)
          for (let h = 0; h < T; h += 0.5 * c)
            for (let k = -3; k <= 3; k += 0.5) yield [`${A}sin(2pi (x - ${h})/${T}) + ${k}`, (x) => A * Math.sin((2 * Math.PI * (x - h)) / T) + k];
      break;
  }
}

/** Every family the player has met by the end of this world. */
export function knownFamilies(world: number): FamilyId[] {
  if (world <= 1) return ['constant', 'line'];
  if (world === 2) return ['constant', 'line', 'parabola', 'v', 'sqrt'];
  return ['constant', 'line', 'parabola', 'v', 'sqrt', 'wave'];
}

/**
 * The families a level must not be solvable with, from its world and the ideas it teaches.
 * A boss reviews its world, so it is checked shot by shot instead (see levelShortcuts).
 */
export function forbiddenFamilies(lv: Pick<Level, 'world' | 'lessons'>): FamilyId[] {
  const has = (id: string) => !!lv.lessons?.includes(id);
  switch (lv.world) {
    case 1:
      return has('start') ? ['constant', 'originLine'] : ['constant'];
    case 2:
      return ['constant', 'line', ...(has('abs') || has('sqrt') ? (['parabola'] as const) : []), ...(has('sqrt') ? (['v'] as const) : [])];
    case 3:
      return ['line', 'parabola', 'v'];
    case 4:
    case 5:
      return ['line', 'parabola', 'v', 'sqrt', 'wave'];
    case 6:
      return ['line', 'parabola', 'v', 'sqrt', 'wave'];
    default:
      return [];
  }
}

/** Does this function pass through every target (ignoring obstacles)? */
export function fitsTargets(fn: Fn, targets: Target[], slack = 0): boolean {
  for (const t of targets) {
    const y = fn(t.x);
    if (!Number.isFinite(y)) return false;
    // distance to the curve, measured across it rather than straight up
    const slope = (fn(t.x + 0.01) - fn(t.x - 0.01)) / 0.02;
    const d = Math.abs(y - t.y) / Math.sqrt(1 + (Number.isFinite(slope) ? slope * slope : 0));
    if (d >= (t.r ?? TARGET_RADIUS) + BULLET_RADIUS + slack) return false;
  }
  return true;
}

/** First function of these families that goes through all the targets, if any. */
export function targetShortcut(targets: Target[], families: FamilyId[], coarse = 3): string | null {
  for (const id of families) for (const [label, fn] of familyGrid(id, coarse)) if (fitsTargets(fn, targets)) return `${id}: ${label}`;
  return null;
}

export interface Turn {
  geo: LevelGeometry;
  /** Indices (in `geo.targets`) the intended shot destroys at this turn. */
  needed: number[];
}

/** Plays the reference solution and returns every turn: what stands, and what the shot must do. */
export function solutionTurns(lv: Level): { ok: boolean; turns: Turn[]; detail: string } {
  const fns = (lv.solution ?? []).map((s) => mustCompile(s));
  let st = bossStart();
  const turns: Turn[] = [];
  const details: string[] = [];
  let won = false;
  for (const fn of fns) {
    const geo = stageGeometry(lv, st);
    const r = simulateShot(fn, geo, { destroyed: st.destroyed });
    if (!r.ok) return { ok: false, turns, detail: r.error ?? '' };
    details.push(`${r.end.reason}@(${r.end.x.toFixed(1)},${r.end.y.toFixed(1)}) [${r.destroyed}]`);
    turns.push({ geo: { ...geo, targets: geo.targets.filter((_, i) => !st.destroyed.includes(i)) }, needed: [] });
    // indices are renumbered once the targets already destroyed are left out
    const keep = geo.targets.map((_, i) => i).filter((i) => !st.destroyed.includes(i));
    turns[turns.length - 1].needed = r.destroyed.map((i) => keep.indexOf(i));
    const step = afterShot(lv, st, r.destroyed);
    st = step.state;
    won = step.won;
  }
  return { ok: won, turns, detail: details.join(' | ') };
}

/**
 * Shots of a forbidden family that do the job of one of the reference shots
 * (they destroy at least the same targets). Empty for a well-made level.
 */
export function levelShortcuts(lv: Level, coarse = 1, max = 3, only?: FamilyId[]): string[] {
  const { turns } = solutionTurns(lv);
  const found: string[] = [];
  turns.forEach((turn, k) => {
    if (turn.needed.length === 0) return;
    // a boss shot may use any family of the world except the simpler ones
    const fams = only ?? (lv.boss ? knownFamilies(lv.world ?? 1).filter((id) => !containsShot(id, lv.solution![k])) : forbiddenFamilies(lv));
    const need = turn.needed.map((i) => turn.geo.targets[i]);
    for (const id of fams) {
      let n = 0;
      for (const [label, fn] of familyGrid(id, coarse)) {
        // cheap test first: the curve must pass through the targets
        if (!fitsTargets(fn, need, 0.05)) continue;
        const r = simulateShot(fn, turn.geo);
        if (!r.ok || !turn.needed.every((i) => r.destroyed.includes(i))) continue;
        found.push(`${turns.length > 1 ? `shot ${k + 1}, ` : ''}${id}: ${label}`);
        if (++n >= max) break;
      }
    }
  });
  return found;
}

/** Is this shot (nearly) a member of the family? Then that family is the idea of the shot. */
function containsShot(id: FamilyId, shot: string): boolean {
  const f = mustCompile(shot);
  const xs = Array.from({ length: 45 }, (_, i) => i * 0.5);
  const ys = xs.map((x) => f(x));
  // only where the curve is on the map: elsewhere the bullet never flies
  const on = xs.map((_, i) => Number.isFinite(ys[i]) && Math.abs(ys[i]) < 7);
  for (const [, g] of familyGrid(id)) {
    let ok = true;
    for (let i = 0; i < xs.length && ok; i++) if (on[i] && !(Math.abs(g(xs[i]) - ys[i]) < 0.6)) ok = false;
    if (ok) return true;
  }
  return false;
}

/**
 * For a one-shot level (the daily challenge): adds up to `maxRocks` rocks that
 * stop every shot of these families from winning, without touching the path
 * of the solution. Returns false if some shortcut is left. `through` are
 * openings every winning curve must pass (gates), as circles, to sort out the
 * candidates quickly.
 */
export function blockShortcuts(lv: Level, fams: FamilyId[], maxRocks = 3, through: Target[] = []): boolean {
  const sol = simulateShot(mustCompile(lv.solution![0]), lv);
  const all = lv.targets.map((_, i) => i);
  const until = (r: ReturnType<typeof simulateShot>): [number, number][] => {
    const sEnd = Math.max(...r.events.map((e) => e.s));
    const pts: [number, number][] = [];
    for (let i = 0; i < r.xs.length; i += 3) if (r.ss[i] <= sEnd + 0.5) pts.push([r.xs[i], r.ys[i]]);
    return pts;
  };
  const near = (pts: [number, number][], x: number, y: number, d: number) => pts.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 < d * d);
  const mine = until(sol);
  for (let round = 0; round <= maxRocks; round++) {
    const paths: [number, number][][] = [];
    let fits = 0;
    search: for (const id of fams)
      for (const [, fn] of familyGrid(id)) {
        if (!fitsTargets(fn, lv.targets, 0.05) || !fitsTargets(fn, through)) continue;
        // so many curves fit the targets alone that a few rocks will not do
        if (++fits > 4000) return false;
        const r = simulateShot(fn, lv);
        if (r.ok && all.every((i) => r.destroyed.includes(i))) paths.push(until(r));
        if (paths.length >= 120) break search;
      }
    if (paths.length === 0) return true;
    if (round === maxRocks) return false;
    let best: { x: number; y: number; r: number; kill: number } | null = null;
    for (const r of [0.5, 0.8])
      for (let x = 2; x <= 20; x += 1)
        for (let y = -5.5; y <= 5.5; y += 0.5) {
          // a fair margin around the solution, and never on top of a target
          if (near(mine, x, y, r + 0.75)) continue;
          if (lv.targets.some((t) => Math.hypot(t.x - x, t.y - y) < r + 1)) continue;
          if (lv.asteroids.some((a) => Math.hypot(a.x - x, a.y - y) < a.r + r)) continue;
          if (lv.walls.some((w) => Math.abs(w.x - x) < w.w / 2 + r && Math.abs(w.y - y) < w.h / 2 + r)) continue;
          const kill = paths.filter((p) => near(p, x, y, r + BULLET_RADIUS)).length;
          if (!best || kill > best.kill) best = { x, y, r, kill };
        }
    if (!best || best.kill === 0) return false;
    lv.asteroids.push({ x: best.x, y: best.y, r: best.r });
  }
  return false;
}

/** Notebook families, ranked from the simplest; past the wave, anything goes. */
const RANK: Record<string, number> = { line: 1, power: 2, abs: 3, sqrt: 4, sin: 5, cos: 5 };
const LADDER: FamilyId[][] = [['constant'], ['originLine', 'line'], ['parabola'], ['v'], ['sqrt'], ['wave']];

/**
 * For a player-made level: the families simpler than its solution. A line
 * solution must not be beaten by a constant, a parabola by a line, and so on.
 */
export function simplerThanSolution(solution: string[]): FamilyId[] {
  let rank = 0;
  for (const src of solution) {
    const r = parseFormula(src);
    if (!r.ok) continue;
    const fams = familiesOf(r.formula.node);
    rank = Math.max(rank, fams.length ? Math.max(...fams.map((f) => RANK[f] ?? 6)) : 1);
  }
  return LADDER.slice(0, rank).flat();
}
