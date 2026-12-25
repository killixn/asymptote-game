// Daily challenge: a level generated from the date, the same for everyone on a
// given day. A hidden function is drawn first, targets are placed on its curve
// and obstacles away from it, so the level always has a one-shot solution.

import { BULLET_RADIUS, TARGET_RADIUS, WORLD } from '../config';
import { mustCompile } from '../math/formula';
import { simulateShot } from './simulate';
import { blockShortcuts, type FamilyId } from './shortcuts';
import type { Fn } from '../math/compile';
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
    simpler: ['constant', 'originLine'],
    make: (r) => `${r2(range(r, -0.35, 0.35))}x ${r() < 0.5 ? '-' : '+'} ${r1(range(r, 0.5, 3))}`,
    xs: (r) => spread(r, 3),
  },
  {
    name: 'hill',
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

/** Time left before the next challenge, at local midnight. */
export function msToNextDaily(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** "5 h 12 min", "12 min", or "less than a minute". */
export function formatWait(ms: number): string {
  const min = Math.floor(ms / 60000);
  if (min < 1) return t('less than a minute');
  const hh = Math.floor(min / 60);
  const mm = min % 60;
  return hh ? t('{h} h {m} min', { h: hh, m: mm }) : t('{m} min', { m: mm });
}

/** Bump when the generator or what is cached changes, so that a cached day is rebuilt. */
const DAILY_VERSION = 4;
const CACHE_KEY = 'asymptote-daily';
const built = new Map<string, Level>();
/** The hidden function of each day built here, kept out of the level and of the cache. */
const answers = new Map<string, string>();

/**
 * The challenge of the day. Building one takes up to a second or two (simpler
 * shapes are searched for and blocked), so it is kept for the day. The level
 * comes without its solution: the game never shows it, and it should not be
 * one look at the saved data away.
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
  const { solution, ...level } = buildDaily(date);
  answers.set(dailyId(date), solution![0]);
  built.set(key, level);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CACHE_KEY, JSON.stringify({ key, level }));
  } catch {
    // storage full or disabled: the level is rebuilt next time
  }
  return structuredClone(level);
}

/** The hidden function of a day's challenge (for the tests): one shot of it clears the level. */
export function dailyAnswer(date: Date): string {
  const id = dailyId(date);
  if (!answers.has(id)) answers.set(id, buildDaily(date).solution![0]);
  return answers.get(id)!;
}

/** Builds the challenge of the day. Deterministic for a given date. */
function buildDaily(date: Date): Level {
  const id = dailyId(date);
  const label = date.toLocaleDateString(getLang() === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' });
  const rand = rng(hash(id));
  const difficulty = dailyDifficulty(date);
  if (difficulty) return buildWeekly(rand, id, label, difficulty);
  for (let attempt = 0; attempt < 50; attempt++) {
    const lv = tryBuild(rand, id, label);
    if (lv) return lv;
  }
  // never expected: fall back to a simple line
  return {
    id,
    name: `${t('Daily')} - ${label}`,
    par: 1,
    intro: t('A new challenge every day. One curve hits every target.'),
    hints: [],
    noHelp: true,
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
    // a daily challenge, not a lesson: no hints, and the solution is never shown
    hints: [],
    noHelp: true,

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

// ───────── The week ─────────
//
// From Monday 28 December 2026, the challenge follows the week: Monday is a
// warm-up with the shapes of the first worlds, and each day after it draws from
// harder ones (growth, decay, cubics, tents, bells, then waves that grow, fade,
// bounce or ride on other curves), with more targets, smaller ones, narrow
// gates and rocks close to the curve. The days before keep the level they had.

const WEEKLY_FROM = '2026-12-28';

/** Difficulty of each day of the week, from Sunday (getDay() = 0). */
const WEEK = [5, 1, 2, 2, 3, 3, 4];

/** Difficulty of the challenge of a date, from 1 to 5; none for the days before the weekly challenges. */
export function dailyDifficulty(date: Date): number | undefined {
  return dailyId(date).slice('daily-'.length) < WEEKLY_FROM ? undefined : WEEK[date.getDay()];
}

/** "warm-up", "medium", "hard", "very hard" or "expert". */
export function difficultyName(d: number): string {
  return [t('warm-up'), t('medium'), t('hard'), t('very hard'), t('expert')][Math.min(5, Math.max(1, d)) - 1];
}

function weeklyIntro(d: number): string {
  return `${t('Difficulty: {d}.', { d: difficultyName(d) })} ${t('One curve hits every target. The challenge gets harder each day of the week, up to Sunday.')}`;
}

/** A shape, and the x where its features are (a peak, a corner, where it doubles): targets go there first. */
interface Shape {
  src: string;
  features: number[];
  /** The simpler families it must beat, when not all of them (Monday's shapes). */
  simpler?: FamilyId[];
  /** Walls that make its feature compulsory, as on the days before the weekly challenges. */
  walls?: Wall[];
}

type Rand = () => number;
const int = (r: Rand, a: number, b: number) => Math.floor(range(r, a, b + 1));
const half = (r: Rand, a: number, b: number) => Math.round(range(r, a, b) * 2) / 2;
const pick = <T>(r: Rand, xs: T[]): T => xs[Math.floor(r() * xs.length)];
const sign = (r: Rand) => (r() < 0.5 ? 1 : -1);
/** " + 2", " - 1.5", or nothing for 0. */
const plus = (k: number) => (k === 0 ? '' : k > 0 ? ` + ${k}` : ` - ${-k}`);
/** "3", "-3": a factor in front of a function; "3*", "0.5*" in front of a number. */
const times = (a: number) => (a === 1 ? '' : a === -1 ? '-' : `${a}`);
const timesNum = (a: number) => (a === 1 ? '' : a === -1 ? '-' : `${a}*`);
/** Where a wave of period T peaks and dips (sine) or crosses zero, on the map. */
const waveXs = (T: number, from = T / 4) => Array.from({ length: 12 }, (_, k) => from + (k * T) / 2).filter((x) => x <= 21);

/** Monday: the shapes of the first three worlds. */
const WARM_UP: ((r: Rand) => Shape)[] = [
  (r) => {
    const h = int(r, 7, 14);
    const k = half(r, 1, 4.5) * sign(r);
    const a = r2(Math.min(0.12, (5.5 - Math.abs(k)) / (h * h)) * range(r, 0.6, 1)) * -Math.sign(k);
    return { src: `${a}(x - ${h})^2${plus(k)}`, features: [h - 5, h, h + 5], simpler: ['constant', 'line'] };
  },
  (r) => {
    const h = int(r, 6, 14);
    const a = pick(r, [0.25, 0.3, 0.4, 0.5]) * sign(r);
    return { src: `${a}|x - ${h}|${plus(r1(-a * h * range(r, 0.3, 0.7)))}`, features: [h - 4, h, h + 4], simpler: ['constant', 'line', 'parabola'] };
  },
  (r) => {
    const T = int(r, 8, 18);
    const fn = pick(r, ['sin', 'cos']);
    return { src: `${half(r, 1.5, 3.5)}${fn}(2pi x/${T})`, features: waveXs(T, fn === 'sin' ? T / 4 : T / 2), simpler: ['constant', 'line', 'parabola', 'v'] };
  },
  (r) => {
    // a root is steep right at the start: a gate just after the cannon
    const a = half(r, 1, 2);
    const k = half(r, 0.5, 2.5);
    const walls = [W(0.6, WORLD.yMin, 0.75, r2(a * Math.sqrt(0.5) - k - 0.2)), W(0.6, r2(a * Math.sqrt(0.85) - k + 0.2), 0.75, WORLD.yMax)];
    return { src: `${a}sqrt(x) - ${k}`, features: [1, 6, 13, 20], simpler: ['constant', 'line', 'parabola', 'v'], walls };
  },
  (r) => {
    // a plateau stays flat: a ceiling (or a floor) over it
    const a = pick(r, [0.25, 0.4, 0.5, 0.75]);
    const c = half(r, 2, 4.5);
    const from = Math.ceil(c / a + 1);
    const features = [c / a / 2, c / a, c / a + 4, 20];
    return r() < 0.5
      ? { src: `min(${a}x, ${c})`, features, walls: [W(from, c + 0.4, WORLD.xMax, WORLD.yMax)] }
      : { src: `max(-${a}x, -${c})`, features, walls: [W(from, WORLD.yMin, WORLD.xMax, -c - 0.4)] };
  },
];

/**
 * Shapes the player meets in worlds 4 and 5: growth, decay, a cubic, a tent
 * with two slopes. A gentle curve passes for a line or a root, so each is
 * drawn with its feature well in view: a long flat stretch and a steep rise,
 * or a quick fall onto its asymptote. (A logarithm or a hyperbola looks too
 * much like a root at whole x: they are left out.)
 */
const MEDIUM: ((r: Rand) => Shape)[] = [
  (r) => {
    const a = pick(r, [0.5, 1]) * sign(r);
    const s = pick(r, [1.5, 2, 2.5]);
    // it climbs about 8 units by the right of the map
    const h = Math.round(range(r, 17, 21) - s * Math.log2(range(r, 7, 9) / Math.abs(a)));
    return { src: `${timesNum(a)}2^((x - ${h})/${s})${plus(half(r, 2.5, 4.5) * -Math.sign(a))}`, features: [1, h - 2 * s, h, h + s, h + 2 * s] };
  },
  (r) => {
    const A = half(r, 4, 6) * sign(r);
    const s = pick(r, [1, 1.5, 2, 2.5]);
    return { src: `${A}*2^(-x${s === 1 ? '' : `/${s}`})${plus(half(r, 0, 2) * -Math.sign(A))}`, features: [1, s, 2 * s, 3 * s, 21] };
  },
  (r) => {
    const h = int(r, 7, 14);
    // f(0) = -h³/d stays on the map
    const d = pick(r, [100, 125, 200, 250, 400, 500, 800].filter((v) => h ** 3 / v <= 5));
    return { src: `${sign(r) < 0 ? '-' : ''}(x - ${h})^3/${d}${plus(half(r, -2, 2))}`, features: [h - 5, h, h + 5] };
  },
  (r) => {
    // up from the cannon to a peak on the map, then down more steeply
    const b = half(r, -3, 0);
    const top = int(r, 8, 15);
    const peak = half(r, 2, 5);
    const a = r2((peak - b) / top);
    const m = pick(r, [1, 1.25, 1.5, 2]);
    const src = `min(${a}x${plus(b)}, ${times(m)}(${r1(top + peak / m)} - x))`;
    return sign(r) > 0 ? { src, features: [1, top - 4, top, top + 2] } : { src: `-${src}`, features: [1, top - 4, top, top + 2] };
  },
];

/** A bell, a wave on a slope, a clipped wave. */
const HARD: ((r: Rand) => Shape)[] = [
  (r) => {
    const A = half(r, 2.5, 5) * sign(r);
    const h = int(r, 6, 15);
    const s = pick(r, [1.5, 2, 2.5, 3]);
    return { src: `${A}exp(-((x - ${h})/${s})^2)${plus(half(r, 0, 2) * -Math.sign(A))}`, features: [h - s, h, h + s] };
  },
  (r) => {
    const m = r2(range(r, 0.1, 0.3)) * sign(r);
    const T = int(r, 5, 10);
    const fn = pick(r, ['sin', 'cos']);
    return { src: `${m}x${plus(half(r, -2, 2))} + ${times(half(r, 1, 2))}${fn}(2pi x/${T})`, features: waveXs(T, fn === 'sin' ? T / 4 : T / 2) };
  },
  (r) => {
    const A = half(r, 2.5, 4.5);
    const T = int(r, 6, 12);
    const floor = r() < 0.5;
    const k = floor ? -half(r, 0, 1.5) : half(r, 0, 1.5);
    return { src: `${floor ? 'max' : 'min'}(${k}, ${A}sin(2pi x/${T}))`, features: waveXs(T) };
  },
];

/** Waves that grow, fade or bounce, and a bell on a slope. */
const VERY_HARD: ((r: Rand) => Shape)[] = [
  (r) => {
    const T = int(r, 5, 9);
    const fn = pick(r, ['sin', 'cos']);
    return { src: `${r2(range(r, 0.15, 0.25)) * sign(r)}x ${fn}(2pi x/${T})`, features: waveXs(T, fn === 'sin' ? T / 4 : T / 2) };
  },
  (r) => {
    const T = int(r, 4, 8);
    return { src: `${half(r, 3.5, 5.5) * sign(r)}*2^(-x/${int(r, 4, 9)})cos(2pi x/${T})`, features: waveXs(T, T / 2) };
  },
  (r) => {
    const A = half(r, 2, 4);
    const T = int(r, 8, 16);
    return { src: `${A}|sin(2pi x/${T})|${plus(-half(r, 0, 3))}`, features: waveXs(T / 2, T / 4) };
  },
  (r) => {
    const h = int(r, 7, 14);
    const s = pick(r, [1.5, 2, 2.5]);
    return { src: `${r2(range(r, 0.1, 0.3)) * sign(r)}x${plus(half(r, -2, 1))} + ${half(r, 2, 4) * sign(r)}exp(-((x - ${h})/${s})^2)`, features: [h - s, h, h + s] };
  },
];

/** A wave packet, two waves, a wave that grows exponentially, a bounce that fades. */
const EXPERT: ((r: Rand) => Shape)[] = [
  (r) => {
    const h = int(r, 8, 14);
    const T = int(r, 3, 6);
    return { src: `${half(r, 3, 5)}exp(-((x - ${h})/${int(r, 3, 5)})^2)cos(2pi (x - ${h})/${T})`, features: [h - T, h - T / 2, h, h + T / 2, h + T] };
  },
  (r) => {
    const T = int(r, 14, 22);
    const t2 = int(r, 3, 5);
    return { src: `${half(r, 2, 3.5)}sin(2pi x/${T}) + ${times(half(r, 0.5, 1.5))}sin(2pi x/${t2})`, features: waveXs(t2) };
  },
  (r) => {
    const T = int(r, 4, 7);
    return { src: `${r1(range(r, 0.3, 0.8)) * sign(r)}*2^(x/${int(r, 5, 8)})sin(2pi x/${T})`, features: waveXs(T) };
  },
  (r) => {
    const T = int(r, 6, 12);
    return { src: `${half(r, 4, 6)}*2^(-x/${int(r, 5, 9)})|sin(2pi x/${T})|${plus(-half(r, 1.5, 3))}`, features: waveXs(T / 2, T / 4) };
  },
];

interface Tier {
  shapes: ((r: Rand) => Shape)[];
  targets: number;
  /** Smaller targets on the hardest days. */
  r?: number;
  gates: number;
  /** How far the bullet may stray from the curve in a gate. */
  gap: number;
  /** Rocks that pass close to the curve. */
  close: number;
}

const TIERS: Record<number, Tier> = {
  1: { shapes: WARM_UP, targets: 4, gates: 1, gap: 0.8, close: 0 },
  2: { shapes: MEDIUM, targets: 6, gates: 1, gap: 0.7, close: 0 },
  3: { shapes: HARD, targets: 5, gates: 1, gap: 0.55, close: 1 },
  4: { shapes: VERY_HARD, targets: 5, r: 0.4, gates: 2, gap: 0.45, close: 1 },
  5: { shapes: EXPERT, targets: 6, r: 0.35, gates: 2, gap: 0.4, close: 2 },
};

/** Every simpler shape the player knows; none of them may win a weekly challenge past Monday. */
const SIMPLE: FamilyId[] = ['constant', 'line', 'parabola', 'v', 'sqrt', 'wave'];

function buildWeekly(rand: Rand, id: string, label: string, difficulty: number): Level {
  // a day that cannot be built at its difficulty (never seen in the tests) gets an easier one
  for (let d = difficulty; d >= 1; d--)
    for (let attempt = 0; attempt < 40; attempt++) {
      const lv = tryWeekly(rand, id, label, d);
      if (lv) return { ...lv, difficulty: d, intro: weeklyIntro(d) };
    }
  throw new Error(`no daily challenge for ${id}`);
}

/**
 * Targets on the curve: first on its features, then as far as possible from
 * each other, at whole x and away from the edges of the map.
 */
function placeTargets(f: Fn, rand: Rand, n: number, features: number[]): number[] {
  const ok = (x: number) => x >= 1 && x <= 21 && Number.isFinite(f(x)) && Math.abs(f(x)) <= 5.4;
  const xs: number[] = [];
  const add = (x: number) => ok(x) && xs.every((o) => Math.abs(o - x) >= 2) && xs.push(x);
  for (const x of features) if (xs.length < n - 1) add(Math.round(x));
  const free = Array.from({ length: 21 }, (_, i) => i + 1);
  while (xs.length < n) {
    const room = free.filter((x) => ok(x) && xs.every((o) => Math.abs(o - x) >= 2));
    if (room.length === 0) break;
    const gap = (x: number) => Math.min(...xs.map((o) => Math.abs(o - x)), 30) + rand() * 1.5;
    xs.push(room.reduce((a, b) => (gap(b) > gap(a) ? b : a)));
  }
  return xs.sort((a, b) => a - b);
}

function tryWeekly(rand: Rand, id: string, label: string, difficulty: number): Level | null {
  const tier = TIERS[difficulty];
  const { src, features, simpler, walls: fixed = [] } = pick(rand, tier.shapes)(rand);
  const f = mustCompile(src);
  const f0 = f(0);
  if (!Number.isFinite(f0) || Math.abs(f0) > 5.5) return null;
  const xs = placeTargets(f, rand, tier.targets, features);
  if (xs.length < tier.targets) return null;
  const tr = tier.r ?? TARGET_RADIUS;
  const targets: Target[] = xs.map((x) => ({ x, y: r2(f(x)), ...(tier.r ? { r: tier.r } : {}) }));
  const last = xs[xs.length - 1];

  const pts: [number, number][] = [];
  for (let x = 0; x <= WORLD.xMax; x += 0.05) pts.push([x, f(x)]);
  const distToCurve = (x: number, y: number) => Math.min(...pts.map(([px, py]) => (Number.isFinite(py) ? Math.hypot(px - x, py - y) : Infinity)));
  const clearOfTargets = (x: number, y: number, r: number) => targets.every((tg) => Math.hypot(tg.x - x, tg.y - y) >= r + tr + 0.4);

  // gates: a thin wall across the map with a narrow opening on the curve
  const walls: Wall[] = [...fixed];
  const openings: Target[] = [];
  for (let tries = 0; tries < 60 && walls.length < fixed.length + 2 * tier.gates; tries++) {
    const gx = r1(range(rand, 2, last - 0.5));
    if (xs.some((x) => Math.abs(x - gx) < 1.2) || walls.some((w) => Math.abs(w.x - gx) < 3)) continue;
    let lo = Infinity;
    let hi = -Infinity;
    for (let x = gx - 0.15; x <= gx + 0.15; x += 0.01) {
      lo = Math.min(lo, f(x));
      hi = Math.max(hi, f(x));
    }
    // where the curve is steep the opening would be wide: no gate there
    if (!Number.isFinite(lo + hi) || hi - lo > 0.5) continue;
    const mid = (lo + hi) / 2;
    const open = tier.gap + (hi - lo) / 2;
    if (mid - open < WORLD.yMin + 0.5 || mid + open > WORLD.yMax - 0.5) continue;
    walls.push(W(gx - 0.1, WORLD.yMin, gx + 0.1, r2(mid - open)), W(gx - 0.1, r2(mid + open), gx + 0.1, WORLD.yMax));
    // a curve through the gate passes within this circle (a little wider, for the thickness of the wall)
    openings.push({ x: gx, y: mid, r: open + 0.1 - BULLET_RADIUS });
  }
  if (walls.length < fixed.length + 2 * tier.gates) return null;
  const clearOfWalls = (x: number, r: number) => walls.every((w) => Math.abs(w.x - x) >= r + 0.6);

  const asteroids: Asteroid[] = [];
  // rocks close to the curve, on one side or the other: a curve that is only nearly right hits them
  for (let tries = 0; tries < 80 && asteroids.length < tier.close; tries++) {
    const x0 = range(rand, 2, last);
    const y0 = f(x0);
    const slope = (f(x0 + 0.01) - f(x0 - 0.01)) / 0.02;
    if (!Number.isFinite(y0) || !Number.isFinite(slope)) continue;
    const r = r1(range(rand, 0.5, 0.9));
    const d = (r + 0.35) * sign(rand);
    const n = Math.hypot(1, slope);
    const x = r1(x0 - (d * slope) / n);
    const y = r1(y0 + d / n);
    if (Math.abs(y) > 6 || distToCurve(x, y) < r + 0.3 || !clearOfTargets(x, y, r) || !clearOfWalls(x, r)) continue;
    if (asteroids.some((a) => Math.hypot(a.x - x, a.y - y) < a.r + r + 0.5)) continue;
    asteroids.push({ x, y, r });
  }
  // and one on the straight line from the cannon to a target, as on Mondays
  for (let tries = 0; tries < 60; tries++) {
    const tg = pick(rand, targets);
    const k = range(rand, 0.3, 0.7);
    const x = r1(tg.x * k + range(rand, -1, 1));
    const y = r1(tg.y * k + range(rand, -1, 1));
    const r = r1(range(rand, 0.6, 1.2));
    if (x < 2 || distToCurve(x, y) < r + 0.5 || !clearOfTargets(x, y, r) || !clearOfWalls(x, r)) continue;
    if (asteroids.some((a) => Math.hypot(a.x - x, a.y - y) < a.r + r + 0.3)) continue;
    asteroids.push({ x, y, r });
    break;
  }

  const lv: Level = {
    id,
    name: `${t('Daily')} - ${label}`,
    par: 1,
    intro: '',
    hints: [],
    noHelp: true,
    solution: [src],
    targets,
    asteroids,
    walls,
  };
  const res = simulateShot(f, lv);
  if (!res.ok || res.destroyed.length !== targets.length) return null;
  return blockShortcuts(lv, simpler ?? SIMPLE, 3, openings) ? lv : null;
}
