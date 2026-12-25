// Custom levels outside the save: checked when imported from a file, and
// packed into a link that opens the level directly. The level travels in the
// part of the address after "#", which the browser never sends to the server.

import { SITE_URL } from '../config';
import { t } from '../i18n';
import { parseFormula } from '../math/formula';
import { simulateShot } from './simulate';
import type { Level } from './types';

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Coordinates far outside the map serve no purpose. */
const coord = (v: unknown, d: number) => clamp(num(v, d), -100, 100);

/** Checks and cleans a level that comes from outside (file or link). */
export function sanitizeLevel(raw: unknown): Level {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid file.');
  const o = raw as Record<string, unknown>;
  const arr = (k: string, max: number) => (Array.isArray(o[k]) ? (o[k] as unknown[]).filter((e): e is Record<string, unknown> => !!e && typeof e === 'object').slice(0, max) : []);
  const strs = (k: string, len: number) => (Array.isArray(o[k]) ? (o[k] as unknown[]).map((s) => String(s).slice(0, len)).slice(0, 20) : []);
  const lv: Level = {
    id: typeof o.id === 'string' && /^custom-[\w-]{1,40}$/.test(o.id) ? o.id : `custom-${Date.now().toString(36)}`,
    name: typeof o.name === 'string' ? o.name.slice(0, 60) : t('Imported level'),
    par: clamp(Math.round(num(o.par, 1)), 1, 20),
    intro: typeof o.intro === 'string' ? o.intro.slice(0, 400) : '',
    hints: strs('hints', 400),
    solution: strs('solution', 200),
    targets: arr('targets', 40).map((tg) => {
      const r: Level['targets'][number] = { x: coord(tg.x, 5), y: coord(tg.y, 0) };
      if (typeof tg.r === 'number') r.r = clamp(num(tg.r, 0.45), 0.2, 5);
      return r;
    }),
    asteroids: arr('asteroids', 80).map((a) => ({ x: coord(a.x, 5), y: coord(a.y, 0), r: clamp(num(a.r, 1), 0.2, 20) })),
    walls: arr('walls', 80).map((w) => ({ x: coord(w.x, 5), y: coord(w.y, 0), w: clamp(num(w.w, 1), 0.1, 200), h: clamp(num(w.h, 1), 0.1, 200) })),
    // older files may hold mirrors, portals, target order or motion: they are dropped
  };
  return lv;
}

/** Version of the link format, first in the code. */
const LINK_VERSION = '1';
const r3 = (v: number) => Math.round(v * 1000) / 1000;

function toBase64Url(text: string): string {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** A level as a short code: arrays of numbers instead of named fields. */
export function encodeLevel(lv: Level): string {
  const packed = {
    id: lv.id,
    n: lv.name,
    p: lv.par,
    i: lv.intro || undefined,
    h: lv.hints.length ? lv.hints : undefined,
    s: lv.solution?.length ? lv.solution : undefined,
    t: lv.targets.map((tg) => (tg.r === undefined ? [r3(tg.x), r3(tg.y)] : [r3(tg.x), r3(tg.y), r3(tg.r)])),
    a: lv.asteroids.map((a) => [r3(a.x), r3(a.y), r3(a.r)]),
    w: lv.walls.map((w) => [r3(w.x), r3(w.y), r3(w.w), r3(w.h)]),
  };
  return `${LINK_VERSION}.${toBase64Url(JSON.stringify(packed))}`;
}

/** The level of a code made by encodeLevel; throws if the code is broken. */
export function decodeLevel(code: string): Level {
  const [version, data] = code.split('.');
  if (version !== LINK_VERSION || !data) throw new Error('Unknown link format.');
  const p = JSON.parse(fromBase64Url(data)) as Record<string, unknown>;
  const rows = (k: string) => (Array.isArray(p[k]) ? (p[k] as unknown[]).filter(Array.isArray) as unknown[][] : []);
  const lv = sanitizeLevel({
    id: p.id,
    name: p.n,
    par: p.p,
    intro: p.i,
    hints: p.h,
    solution: p.s,
    targets: rows('t').map(([x, y, r]) => (r === undefined ? { x, y } : { x, y, r })),
    asteroids: rows('a').map(([x, y, r]) => ({ x, y, r })),
    walls: rows('w').map(([x, y, w, h]) => ({ x, y, w, h })),
  });
  if (lv.targets.length === 0) throw new Error('No target.');
  return lv;
}

export const LEVEL_HASH = 'level=';

/** Address that opens the level in the game. */
export function levelLink(lv: Level): string {
  return `${SITE_URL}#${LEVEL_HASH}${encodeLevel(lv)}`;
}

/**
 * Does the level's own solution clear it? A level is shared only if so: it
 * proves the level can be done, and stuck players get an answer that works.
 */
export function solutionClears(lv: Level): boolean {
  const sol = lv.solution ?? [];
  if (lv.targets.length === 0 || sol.length === 0) return false;
  const destroyed = new Set<number>();
  for (const src of sol) {
    const r = parseFormula(src);
    if (!r.ok) return false;
    const res = simulateShot(r.formula.fn, lv, { destroyed });
    if (res.ok) res.destroyed.forEach((k) => destroyed.add(k));
  }
  return destroyed.size === lv.targets.length;
}
