// Daily challenge: a level generated from the date, the same for everyone on a
// given day. A hidden function is drawn first, targets are placed on its curve
// and obstacles away from it, so the level always has a one-shot solution.

import { TARGET_RADIUS, WORLD } from '../config';
import { mustCompile } from '../math/formula';
import { simulateShot } from './simulate';
import { blockShortcuts, type FamilyId } from './shortcuts';
import type { Asteroid, Level, Target, Wall } from './types';
import { getLang, t } from '../i18n';

/** Small seeded random generator (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
/** Wall from two opposite corners. */
const W = (x1: number, y1: number, x2: number, y2: number): Wall => ({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) });
const r2 = (v: number) => Math.round(v * 100) / 100;

interface Family {
  name: string;
  hint: string;
  /** Third hint: what to read on the grid. */
  method: string;
  /** Simpler shapes that must not be able to win the day. */
  simpler: FamilyId[];
  make: (rand: () => number) => string;
  /** Where to put the targets: on the features that tell this shape apart. */
  xs: (rand: () => number, src: string) => number[];
}

/** The numbers of a formula, in order. */
const nums = (src: string) => (src.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
const spread = (rand: () => number, n: number) =>
  Array.from({ length: n }, (_, i) => Math.round(range(rand, 3 + (i * 17) / n, 3 + ((i + 1) * 17) / n - 1)));

const range = (rand: () => number, a: number, b: number) => a + (b - a) * rand();

const FAMILIES: Family[] = [
  {
    name: 'line',
    hint: 'A straight line is enough: y = a*x + b.',
    method: 'Measure rise / run between two targets, then walk back to x = 0 for the start.',
    simpler: ['constant', 'originLine'],
    make: (r) => `${r2(range(r, -0.35, 0.35))}x ${r() < 0.5 ? '-' : '+'} ${r1(range(r, 0.5, 3))}`,
    xs: (r) => spread(r, 3),
  },
  {
    name: 'hill',
    hint: 'A hill or a bowl: y = a(x - h)^2 + k.',
    method: 'Find the top or the bottom (h, k), then a = drop / distance^2 to another target.',
    simpler: ['constant', 'line'],
    make: (r) => {
      const h = r1(range(r, 7, 14));
      const k = r1(range(r, 1, 4.5)) * (r() < 0.5 ? 1 : -1);
      const a = r2(Math.min(0.12, (5.5 - Math.abs(k)) / (h * h)) * range(r, 0.6, 1));
      return k > 0 ? `-${a}(x - ${h})^2 + ${k}` : `${a}(x - ${h})^2 - ${-k}`;
    },
    xs: (_r, src) => {
      const h = Math.round(nums(src)[1]);
      return [h - 5, h - 1, h + 2, h + 6];
    },
  },
  {
    name: 'v',
    hint: 'A V shape: y = a|x - h| + k.',
    method: 'Find the tip (h, k), then a = rise / distance from the tip to another target.',
    simpler: ['constant', 'line', 'parabola'],
    make: (r) => {
      const h = r1(range(r, 6, 14));
      const a = r2(range(r, 0.3, 0.5)) * (r() < 0.5 ? 1 : -1);
      const k = r1(-a * h * range(r, 0.3, 0.7));
      return `${a}|x - ${h}| ${k < 0 ? '-' : '+'} ${Math.abs(k)}`;
    },
    xs: (r, src) => {
      const h = Math.round(nums(src)[1]);
      return r() < 0.5 ? [h - 5, h - 2, h, h + 5] : [h - 5, h, h + 2, h + 5];
    },
  },
  {
    name: 'wave',
    hint: 'A wave: y = A*sin(2pi x/T) or A*cos(2pi x/T).',
    method: 'Read the height of a top (A) and the distance from a top to the next one (the period T).',
    simpler: ['constant', 'line', 'parabola', 'v'],
    make: (r) => {
      const a = r1(range(r, 1.5, 3.5));
      const T = Math.round(range(r, 8, 18));
      return r() < 0.5 ? `${a}sin(2pi x/${T})` : `${a}cos(2pi x/${T})`;
    },
    xs: (_r, src) => {
      const T = nums(src).at(-1)!;
      const first = src.includes('cos') ? T / 2 : T / 4;
      return [0, 1, 2, 3].map((k) => Math.round(first + (k * T) / 2)).filter((x) => x <= 21);
    },
  },
  {
    name: 'plateau',
    hint: 'Two pieces: min(a*x, c) or max(..., ...).',
    method: 'Find where the curve stops rising and its flat height: that is c. The ramp is rise / run.',
    simpler: ['constant', 'line', 'parabola', 'v', 'sqrt', 'wave'],
    make: (r) => {
      const a = r2(range(r, 0.3, 0.8));
      const c = r1(range(r, 2, 4.5));
      return r() < 0.5 ? `min(${a}x, ${c})` : `max(-${a}x, -${c})`;
    },
    xs: (_r, src) => {
      const [a, c] = nums(src).map(Math.abs);
      const corner = c / a;
      return [Math.round(corner * 0.35), Math.round(corner * 0.8), Math.round(corner + 3), 21];
    },
  },
  {
    name: 'root',
    hint: 'A square root: y = a*sqrt(x) + k.',
    method: 'f(0) gives k. Then a*sqrt(x) must add the rest: divide by the square root of x at a target.',
    simpler: ['constant', 'line', 'parabola', 'v'],
    make: (r) => `${r2(range(r, 0.8, 1.8))}sqrt(x) - ${r1(range(r, 0.5, 2.5))}`,
    xs: (r) => [1, Math.round(range(r, 5, 8)), Math.round(range(r, 12, 14)), 20],
  },
];

export function dailyId(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `daily-${y}-${m}-${d}`;
}

/** Bump when the generator changes, so that a cached day is rebuilt. */
const DAILY_VERSION = 2;
const CACHE_KEY = 'asymptote-daily';
const built = new Map<string, Level>();

/**
 * The challenge of the day. Building one takes up to a second or two (simpler
 * shapes are searched for and blocked), so it is kept for the day.
 */
export function dailyLevel(date: Date): Level {
  // texts are written in the current language when the level is built
  const key = `${dailyId(date)}:${getLang()}:${DAILY_VERSION}`;
  const known = built.get(key);
  if (known) return structuredClone(known);
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CACHE_KEY) : null;
    const saved = raw ? (JSON.parse(raw) as { key: string; level: Level }) : null;
    if (saved && saved.key === key) {
      built.set(key, saved.level);
      return structuredClone(saved.level);
    }
  } catch {
    // a broken cache is rebuilt
  }
  const level = buildDaily(date);
  built.set(key, level);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CACHE_KEY, JSON.stringify({ key, level }));
  } catch {
    // storage full or disabled: the level is rebuilt next time
  }
  return structuredClone(level);
}

/** Builds the challenge of the day. Deterministic for a given date. */
function buildDaily(date: Date): Level {
  const id = dailyId(date);
  const label = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const rand = rng(hash(id));
  for (let attempt = 0; attempt < 50; attempt++) {
    const lv = tryBuild(rand, id, label);
    if (lv) return lv;
  }
  // never expected: fall back to a simple line
  return {
    id,
    name: `${t('Daily')} - ${label}`,
    par: 1,
    hints: [t('A straight line from the cannon.'), t('slope = rise / run.'), t('The target is 15 to the right and 3 up.')],
    solution: ['0.2x'],
    targets: [{ x: 15, y: 3 }],
    asteroids: [],
    walls: [],
  };
}

function tryBuild(rand: () => number, id: string, label: string): Level | null {
  const fam = FAMILIES[Math.floor(rand() * FAMILIES.length)];
  const src = fam.make(rand);
  const f = mustCompile(src);
  const f0 = f(0);
  if (!Number.isFinite(f0) || Math.abs(f0) > 5.5) return null;

  // targets on the curve, at whole x so they are easy to read
  const xs = [...new Set(fam.xs(rand, src))].filter((x) => x >= 1 && x <= 21);
  if (xs.length < 3) return null;
  const targets: Target[] = [];
  for (const x of xs) {
    const y = r2(f(x));
    if (!Number.isFinite(y) || Math.abs(y) > 5.6) return null;
    targets.push({ x, y });
  }

  // the curve, sampled, to keep obstacles away from it
  const pts: [number, number][] = [];
  for (let x = 0; x <= WORLD.xMax; x += 0.1) pts.push([x, f(x)]);
  const distToCurve = (x: number, y: number) => Math.min(...pts.map(([px, py]) => Math.hypot(px - x, py - y)));

  // one obstacle on the straight line from the cannon to a target; the others
  // are placed later, only where they stop a simpler shape
  const asteroids: Asteroid[] = [];
  for (let tries = 0; tries < 60 && asteroids.length < 1; tries++) {
    const t = targets[Math.floor(rand() * targets.length)];
    const k = range(rand, 0.3, 0.7);
    const x = r1(t.x * k + range(rand, -1, 1));
    const y = r1(t.y * k + range(rand, -1, 1));
    const r = r1(range(rand, 0.6, 1.3));
    if (x < 2 || distToCurve(x, y) < r + 0.5) continue;
    if (targets.some((tg) => Math.hypot(tg.x - x, tg.y - y) < r + TARGET_RADIUS + 0.4)) continue;
    if (asteroids.some((a) => Math.hypot(a.x - x, a.y - y) < a.r + r + 0.3)) continue;
    asteroids.push({ x, y, r });
  }

  // the feature of the shape, made compulsory: a root is steep right at the
  // start (a gate just after the cannon), a plateau stays flat (a ceiling or a floor)
  const walls: Wall[] = [];
  if (fam.name === 'root') {
    walls.push(W(0.6, WORLD.yMin, 0.75, r2(f(0.5) - 0.2)), W(0.6, r2(f(0.85) + 0.2), 0.75, WORLD.yMax));
  } else if (fam.name === 'plateau') {
    const [a, c] = nums(src).map(Math.abs);
    const from = Math.ceil(c / a + 1);
    if (src.startsWith('min')) walls.push(W(from, c + 0.4, WORLD.xMax, WORLD.yMax));
    else walls.push(W(from, WORLD.yMin, WORLD.xMax, -c - 0.4));
  }

  const lv: Level = {
    id,
    name: `${t('Daily')} - ${label}`,
    par: 1,
    intro: t('A new challenge every day. One curve hits every target.'),
    hints: [t(`The answer has the shape of ${fam.name === 'v' ? 'a V' : `a ${fam.name}`}.`), t(fam.hint), t(fam.method)],

    solution: [src],
    targets,
    asteroids,
    walls,
  };
  const res = simulateShot(f, lv);
  if (!res.ok || res.destroyed.length !== targets.length) return null;
  // a well-made puzzle needs its own shape: block the simpler ones, or try another day
  return blockShortcuts(lv, fam.simpler) ? lv : null;
}
