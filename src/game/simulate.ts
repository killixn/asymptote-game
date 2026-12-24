// Calcul complet d'un tir avant l'animation : la balle suit y = f(x) à partir
// de (0, f(0)). Pas adaptatif le long de la courbe, détection des points non
// définis et des discontinuités (la balle explose), collisions.

import {
  BULLET_RADIUS,
  KILL_MARGIN,
  MAX_PATH_LENGTH,
  RAIL_SPEED,
  TARGET_RADIUS,
  WORLD,
} from "../config";
import { formatNumber } from "../math/latex";
import type { Fn } from "../math/compile";
import { distPointSeg, segCircle, segRect } from "./geometry";
import type { LevelGeometry } from "./types";
import { t } from "../i18n";

export type EndReason =
  "asteroid" | "wall" | "undefined" | "jump" | "out" | "too-long";

export interface ShotEvent {
  kind: "target";
  s: number;
  index: number;
  x: number;
  y: number;
  /** For a target: closest distance between the bullet and its centre, divided by its radius. */
  precision?: number;
}

export interface ShotEnd {
  reason: EndReason;
  s: number;
  x: number;
  y: number;
  /** Valeur de x (paramètre de la fonction) au moment de la fin. */
  u: number;
  index?: number;
}

export interface ShotResult {
  ok: boolean;
  error?: string;
  startY: number;
  railTime: number;
  xs: number[];
  ys: number[];
  ss: number[];
  events: ShotEvent[];
  end: ShotEnd;
  /** Cibles détruites par ce tir, dans l'ordre. */
  destroyed: number[];
}

export interface SimulateOptions {
  /** Cibles déjà détruites par les tirs précédents. */
  destroyed?: Iterable<number>;
}

const DS_MAX = 0.04;
const DU_MAX = 0.05;
const DU_MIN = 1e-9;

const fmt = (v: number) => formatNumber(Math.round(v * 100) / 100);

function failed(error: string): ShotResult {
  return {
    ok: false,
    error,
    startY: 0,
    railTime: 0,
    xs: [],
    ys: [],
    ss: [],
    events: [],
    end: { reason: "out", s: 0, x: 0, y: 0, u: 0 },
    destroyed: [],
  };
}

export function simulateShot(
  fn: Fn,
  lv: LevelGeometry,
  opts: SimulateOptions = {},
): ShotResult {
  const destroyed = new Set(opts.destroyed ?? []);

  const f0 = fn(0);
  if (!Number.isFinite(f0)) {
    return failed(
      t('f(0) is undefined: cannot fire, the curve does not cross the vertical axis.'),
    );
  }
  if (f0 > WORLD.yMax || f0 < WORLD.yMin) {
    return failed(t('f(0) = {v}: the starting point is off the map.', { v: fmt(f0) }));
  }

  const railTime = Math.abs(f0) / RAIL_SPEED;
  const kx0 = WORLD.xMin - KILL_MARGIN;
  const kx1 = WORLD.xMax + KILL_MARGIN;
  const ky0 = WORLD.yMin - KILL_MARGIN;
  const ky1 = WORLD.yMax + KILL_MARGIN;

  const xs: number[] = [0];
  const ys: number[] = [f0];
  const ss: number[] = [0];
  const events: ShotEvent[] = [];
  const hitNow: number[] = [];

  let u = 0;
  let px = 0;
  let py = f0;
  let s = 0;
  let du = 0.01;

  const finish = (
    reason: EndReason,
    x: number,
    y: number,
    index?: number,
  ): ShotResult => {
    measurePrecision(lv, events, xs, ys, ss);
    return {
      ok: true,
      startY: f0,
      railTime,
      xs,
      ys,
      ss,
      events,
      end: { reason, s, x, y, u, index },
      destroyed: hitNow,
    };
  };

  while (s < MAX_PATH_LENGTH) {
    // 1. Prochain point de la courbe, avec un pas assez petit pour rester continu.
    let step = Math.min(du * 1.6, DU_MAX);
    let qx = 0;
    let qy = 0;
    let d = 0;
    for (;;) {
      const y2 = fn(u + step);
      if (!Number.isFinite(y2)) {
        if (step > DU_MIN) {
          step /= 2;
          continue;
        }
        return finish("undefined", px, py);
      }
      [qx, qy] = [u + step, y2];
      d = Math.hypot(qx - px, qy - py);
      if (d > DS_MAX) {
        if (step > DU_MIN) {
          step /= 2;
          continue;
        }
        return finish("jump", px, py);
      }
      break;
    }
    du = step;

    // 2. Événement le plus proche sur le segment p → q.
    let bestL = Infinity;
    let bestKind: "asteroid" | "wall" | null = null;
    let bestIdx = -1;

    lv.asteroids.forEach((a, i) => {
      const l = segCircle(px, py, qx, qy, a.x, a.y, a.r + BULLET_RADIUS);
      if (l >= 0 && l < bestL) [bestL, bestKind, bestIdx] = [l, "asteroid", i];
    });
    lv.walls.forEach((w, i) => {
      const cx = w.x;
      const cy = w.y;
      const r = BULLET_RADIUS;
      const l = segRect(
        px,
        py,
        qx,
        qy,
        cx - w.w / 2 - r,
        cy - w.h / 2 - r,
        cx + w.w / 2 + r,
        cy + w.h / 2 + r,
      );
      if (l >= 0 && l < bestL) [bestL, bestKind, bestIdx] = [l, "wall", i];
    });

    // 3. Cibles traversées avant cet événement (elles ne stoppent pas la balle).
    const limit = Math.min(bestL, 1);
    const crossed: [number, number][] = [];
    lv.targets.forEach((tg, i) => {
      if (destroyed.has(i)) return;
      const l = segCircle(px, py, qx, qy, tg.x, tg.y, (tg.r ?? TARGET_RADIUS) + BULLET_RADIUS);
      if (l >= 0 && l <= limit) crossed.push([l, i]);
    });
    crossed.sort((a, b) => a[0] - b[0]);
    for (const [l, i] of crossed) {
      const ex = px + l * (qx - px);
      const ey = py + l * (qy - py);
      destroyed.add(i);
      hitNow.push(i);
      events.push({ kind: "target", s: s + l * d, index: i, x: ex, y: ey });
    }

    // 4. Collision, ou avancée normale.
    if (bestKind !== null && bestL <= 1) {
      const mx = px + bestL * (qx - px);
      const my = py + bestL * (qy - py);
      s += bestL * d;
      u += bestL * step;
      xs.push(mx);
      ys.push(my);
      ss.push(s);
      return finish(bestKind, mx, my, bestIdx);
    }

    px = qx;
    py = qy;
    u += step;
    s += d;
    xs.push(px);
    ys.push(py);
    ss.push(s);

    if (px < kx0 || px > kx1 || py < ky0 || py > ky1)
      return finish("out", px, py);
  }
  return finish("too-long", px, py);
}

/** Fills `precision` on target events: how close the bullet came to the centre. */
function measurePrecision(
  lv: LevelGeometry,
  events: ShotEvent[],
  xs: number[],
  ys: number[],
  ss: number[],
): void {
  for (const ev of events) {
    if (ev.kind !== "target") continue;
    const tg = lv.targets[ev.index];
    const r = tg.r ?? TARGET_RADIUS;
    const cx = tg.x;
    const cy = tg.y;
    let best = Infinity;
    for (let i = 1; i < ss.length; i++) {
      if (ss[i] < ev.s - 0.05) continue;
      if (ss[i - 1] > ev.s + 2 * (r + BULLET_RADIUS) + 0.05) break;
      best = Math.min(
        best,
        distPointSeg(cx, cy, xs[i - 1], ys[i - 1], xs[i], ys[i]),
      );
    }
    ev.precision = Number.isFinite(best) ? best / r : 1;
  }
}

/** Position (interpolée) de la balle à l'abscisse curviligne s. */
export function pointAt(
  r: ShotResult,
  s: number,
): { x: number; y: number; i: number } {
  const { ss, xs, ys } = r;
  if (ss.length === 0) return { x: 0, y: 0, i: 0 };
  if (s <= 0) return { x: xs[0], y: ys[0], i: 0 };
  let lo = 0;
  let hi = ss.length - 1;
  if (s >= ss[hi]) return { x: xs[hi], y: ys[hi], i: hi };
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ss[mid] <= s) lo = mid;
    else hi = mid;
  }
  const span = ss[hi] - ss[lo];
  if (span <= 0) return { x: xs[hi], y: ys[hi], i: hi };
  const k = (s - ss[lo]) / span;
  return {
    x: xs[lo] + k * (xs[hi] - xs[lo]),
    y: ys[lo] + k * (ys[hi] - ys[lo]),
    i: lo,
  };
}

export function endMessage(end: ShotEnd): string {
  switch (end.reason) {
    case "asteroid":
      return t('Boom! The bullet hit an obstacle.');
    case "wall":
      return t('The wall stopped the bullet.');
    case "undefined":
      return t('The function is undefined after x = {x}: the bullet explodes.', { x: fmt(end.u) });
    case "jump":
      return t('Discontinuity at x = {x}: the curve jumps, the bullet explodes.', { x: fmt(end.u) });
    case "out":
      return t('The bullet left the map.');
    case "too-long":
      return t('The bullet flew too long and fizzled out.');
  }
}
