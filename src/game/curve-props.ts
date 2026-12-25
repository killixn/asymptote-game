// Properties of the curve being typed, read off the graph the way the guides
// teach them: the period and amplitude of a wave, the peak or low point of a
// bump, where it crosses the axis. They describe the player's own formula,
// never the solution: a reading aid, not a hint.

import { WORLD } from '../config';

type Fn = (x: number) => number;

export interface Extremum {
  x: number;
  y: number;
  max: boolean;
}

export type CurveProps =
  | { kind: 'wave'; period: number; amplitude: number | null }
  | { kind: 'extrema'; points: Extremum[] }
  | { kind: 'zeros'; xs: number[]; more: number };

const STEP = 0.025;

/** Refines a peak (or low point) between a and b by golden-section search. */
function refine(fn: Fn, a: number, b: number, max: boolean): Extremum {
  const g = (Math.sqrt(5) - 1) / 2;
  const v = (x: number) => (max ? fn(x) : -fn(x));
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  for (let i = 0; i < 40; i++) {
    if (v(c) > v(d)) b = d;
    else a = c;
    c = b - g * (b - a);
    d = a + g * (b - a);
  }
  const x = (a + b) / 2;
  return { x, y: fn(x), max };
}

/** Where the curve crosses y = 0 between a and b (f(a) and f(b) of opposite signs). */
function bisect(fn: Fn, a: number, b: number): number {
  let fa = fn(a);
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2;
    const fm = fn(m);
    if (fm === 0) return m;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return (a + b) / 2;
}

const spread = (v: number[]) => Math.max(...v) - Math.min(...v);
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

/** Properties of y = fn(x) where the bullet flies (from x = 0 to the right edge), or null. */
export function curveProps(fn: Fn, x0 = 0, x1 = WORLD.xMax): CurveProps | null {
  const n = Math.round((x1 - x0) / STEP);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * STEP;
    xs.push(x);
    ys.push(fn(x));
  }
  if (ys.filter(Number.isFinite).length < ys.length * 0.5) return null;

  // peaks and low points (strict, so a flat line has none)
  const ext: Extremum[] = [];
  for (let i = 1; i < n; i++) {
    const [a, b, c] = [ys[i - 1], ys[i], ys[i + 1]];
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) continue;
    const eps = 1e-9 * (1 + Math.abs(b));
    // near a real peak the curve is nearly flat: a jump (floor, round) is not one
    if (Math.abs(b - a) > 0.5 || Math.abs(c - b) > 0.5) continue;
    // on a flat top only its first sample counts (the next one equals it)
    if (b > a + eps && b >= c) ext.push(refine(fn, xs[i - 1], xs[i + 1], true));
    else if (b < a - eps && b <= c) ext.push(refine(fn, xs[i - 1], xs[i + 1], false));
  }

  // a wave: peaks evenly spaced, at least two of each
  const maxes = ext.filter((e) => e.max);
  const mins = ext.filter((e) => !e.max);
  if (maxes.length >= 2 && mins.length >= 2) {
    const gaps = maxes.slice(1).map((e, i) => e.x - maxes[i].x);
    const period = mean(gaps);
    if (spread(gaps) < period * 0.08) {
      const height = mean(maxes.map((e) => e.y)) - mean(mins.map((e) => e.y));
      const steady = spread(maxes.map((e) => e.y)) < height * 0.05 && spread(mins.map((e) => e.y)) < height * 0.05;
      return { kind: 'wave', period, amplitude: steady ? height / 2 : null };
    }
  }
  if (ext.length >= 1 && ext.length <= 2) return { kind: 'extrema', points: ext };

  // where it crosses the axis (not through an asymptote), past the cannon
  const zeros: number[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [ys[i], ys[i + 1]];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (b === 0 && a !== 0 && xs[i + 1] > 0.05) zeros.push(xs[i + 1]);
    else if (a !== 0 && Math.sign(a) !== Math.sign(b) && b !== 0 && Math.abs(a) + Math.abs(b) < 2) zeros.push(bisect(fn, xs[i], xs[i + 1]));
  }
  const far = zeros.filter((z) => z > 0.05);
  if (far.length) return { kind: 'zeros', xs: far.slice(0, 3), more: Math.max(0, far.length - 3) };
  return null;
}
