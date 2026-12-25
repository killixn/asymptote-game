// Dessin du terrain, volontairement sobre : papier quadrillé, axes noirs,
// obstacles noirs, cibles en couleur, trajectoires en traits simples.

import { TARGET_RADIUS, WORLD } from '../config';
import type { Boss } from '../game/types';
import type { ShotResult } from '../game/simulate';
import type { Asteroid, LevelGeometry, Target, Wall } from '../game/types';
import type { Fn } from '../math/compile';
import type { Camera } from './camera';
import { point, t } from '../i18n';

export const COLORS = {
  ink: '#1d1d1f',
  paper: '#f4f3ef',
  trail: '#2563d9',
  trailRgb: '37,99,217',
  grid: '0,0,0',
  axis: '29,29,31',
  target: '#d23c3c',
  targetRgb: '210,60,60',
  wallRgb: '29,29,31',
  danger: '210,60,60',
  ghostRgb: '120,118,112',
  curves: ['#2563d9', '#d23c3c', '#16965a', '#e08a00', '#7c3aed', '#0e8a9a'],
};

export const MONO = '"JetBrains Mono", ui-monospace, monospace';
export const SANS = '"Inter", system-ui, sans-serif';

// ───────────────────────── Fond ─────────────────────────

export function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, _dpr = 1, _time = 0): void {
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, w, h);
}

// ───────────────────────── Repère ─────────────────────────

let gridCache: HTMLCanvasElement | null = null;
let gridKey = '';

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  w: number,
  h: number,
  dpr: number,
  labels = true,
): void {
  const key = `${cam.key()}:${w}x${h}@${dpr}:${labels}`;
  if (!gridCache || key !== gridKey) {
    const cw = Math.ceil(w * dpr);
    const ch = Math.ceil(h * dpr);
    if (!gridCache || gridCache.width !== cw || gridCache.height !== ch) {
      gridCache = document.createElement('canvas');
      gridCache.width = cw;
      gridCache.height = ch;
    }
    const g = gridCache.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cw, ch);
    g.scale(dpr, dpr);
    paintGrid(g, cam, labels);
    gridKey = key;
  }
  ctx.drawImage(gridCache, 0, 0, w, h);
}

function paintGrid(g: CanvasRenderingContext2D, cam: Camera, labels: boolean): void {
  const v = cam.view;
  g.save();
  g.fillStyle = '#ffffff';
  g.fillRect(v.x, v.y, v.w, v.h);
  g.beginPath();
  g.rect(v.x, v.y, v.w, v.h);
  g.clip();

  const line = (x1: number, y1: number, x2: number, y2: number) => {
    g.beginPath();
    g.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
    g.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5);
    g.stroke();
  };
  g.lineWidth = 1;
  if (cam.scale > 70) {
    // zoomed in: half-unit lines
    g.strokeStyle = '#f5f4f0';
    for (let x = Math.ceil(WORLD.xMin) + 0.5; x <= WORLD.xMax; x++) line(cam.sx(x), v.y, cam.sx(x), v.y + v.h);
    for (let y = Math.ceil(WORLD.yMin) + 0.5; y <= WORLD.yMax; y++) line(v.x, cam.sy(y), v.x + v.w, cam.sy(y));
  }
  for (let x = Math.ceil(WORLD.xMin); x <= WORLD.xMax; x++) {
    if (x === 0) continue;
    g.strokeStyle = x % 5 === 0 ? '#dcdad3' : '#efeee9';
    line(cam.sx(x), v.y, cam.sx(x), v.y + v.h);
  }
  for (let y = Math.ceil(WORLD.yMin); y <= WORLD.yMax; y++) {
    if (y === 0) continue;
    g.strokeStyle = y % 5 === 0 ? '#dcdad3' : '#efeee9';
    line(v.x, cam.sy(y), v.x + v.w, cam.sy(y));
  }
  g.strokeStyle = COLORS.ink;
  g.lineWidth = 1;
  line(v.x, cam.sy(0), v.x + v.w, cam.sy(0));
  line(cam.sx(0), v.y, cam.sx(0), v.y + v.h);

  if (labels) {
    // never under 10.5px: on a phone the map is small, and the numbers must stay readable
    const fs = Math.max(10.5, Math.min(11.5, cam.scale * 0.2));
    g.font = `${fs}px ${MONO}`;
    g.fillStyle = '#8a877f';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    // when zoomed in, the axes may be off screen: labels stick to the edge
    const every = cam.scale > 60 ? 1 : 2;
    const ax = Math.max(cam.sx(0), v.x + 26);
    const ay = Math.min(Math.max(cam.sy(0), v.y), v.y + v.h - 16);
    for (let x = Math.ceil(WORLD.xMin); x <= WORLD.xMax; x++) {
      if (x === 0 || x % every !== 0) continue;
      line(cam.sx(x), ay - 3, cam.sx(x), ay + 3);
      g.fillText(String(x), cam.sx(x), ay + 5);
    }
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (let y = Math.ceil(WORLD.yMin); y <= WORLD.yMax; y++) {
      if (y === 0 || y % every !== 0) continue;
      line(ax - 3, cam.sy(y), ax + 3, cam.sy(y));
      g.fillText(String(y), ax - 6, cam.sy(y));
    }
    g.fillStyle = COLORS.ink;
    g.font = `italic ${fs + 4}px "KaTeX_Main", serif`;
    g.textAlign = 'right';
    g.textBaseline = 'bottom';
    g.fillText('x', v.x + v.w - 8, cam.sy(0) - 4);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText('y', cam.sx(0) + 8, v.y + 6);
  }
  g.restore();
  g.strokeStyle = '#b8b5ac';
  g.lineWidth = 1;
  g.strokeRect(v.x + 0.5, v.y + 0.5, v.w - 1, v.h - 1);
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

// ───────────────────────── Objets ─────────────────────────

/** Obstacle rond : un simple disque noir. */
export function drawAsteroid(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  a: Asteroid,
  _idx: number,
  _time: number,
  pos?: [number, number],
): void {
  const [x, y] = pos ?? [a.x, a.y];
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  ctx.arc(cam.sx(x), cam.sy(y), a.r * cam.scale, 0, Math.PI * 2);
  ctx.fill();
}

/** Radius of the bullseye zone, as a fraction of the target radius. */
export const BULLSEYE = 0.35;

export type TargetState = 'active' | 'hit';

/**
 * Target: a plotted-point marker, like a point placed on a worksheet: a red ring
 * crossed by four notches, with a dot (or its number) in the middle.
 * A target that cannot be hit yet is drawn grey and dashed.
 */
export function drawTarget(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  t: Target,
  _time: number,
  state: TargetState,
  _lookAt: [number, number] = [0, 0],
  label = true,
): void {
  const r = (t.r ?? TARGET_RADIUS) * cam.scale;
  const cx = cam.sx(t.x);
  const cy = cam.sy(t.y);
  if (state === 'hit') {
    // a hit target stays as a crossed-out point, so you can see what is done
    ctx.save();
    ctx.strokeStyle = 'rgba(138,135,127,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
    ctx.moveTo(cx - r * 0.55, cy - r * 0.55);
    ctx.lineTo(cx + r * 0.55, cy + r * 0.55);
    ctx.moveTo(cx + r * 0.55, cy - r * 0.55);
    ctx.lineTo(cx - r * 0.55, cy + r * 0.55);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const color = COLORS.target;
  ctx.save();
  ctx.fillStyle = `rgba(${COLORS.targetRgb},0.12)`;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // four notches across the ring
  ctx.lineWidth = 2;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    ctx.moveTo(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62);
    ctx.lineTo(cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35);
  }
  ctx.stroke();
  // bullseye zone (purely visual: hitting it shows "Bullseye!")
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(${COLORS.targetRgb},0.55)`;
  ctx.beginPath();
  ctx.arc(cx, cy, r * BULLSEYE, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2.5, r * 0.16), 0, Math.PI * 2);
  ctx.fill();
  // coordinates, as on a worksheet
  if (label) {
    ctx.fillStyle = '#8a877f';
    ctx.font = `${Math.max(10.5, Math.min(11.5, r * 0.5))}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(point(t.x, t.y), cx, cy + r * 1.45);
  }
  ctx.restore();
}

/** Mur : rectangle noir. */
export function drawWall(ctx: CanvasRenderingContext2D, cam: Camera, w: Wall, _time: number, pos?: [number, number]): void {
  const [x, y] = pos ?? [w.x, w.y];
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(cam.sx(x - w.w / 2), cam.sy(y + w.h / 2), w.w * cam.scale, w.h * cam.scale);
}

export function drawLevel(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  lv: LevelGeometry,
  time: number,
  destroyed: ReadonlySet<number>,
  lookAt: [number, number] = [0, 0],
  labels = true,
): void {
  lv.walls.forEach((w) => drawWall(ctx, cam, w, time));
  lv.asteroids.forEach((a, i) => drawAsteroid(ctx, cam, a, i, time));
  lv.targets.forEach((t, i) => {
    if (destroyed.has(i)) return drawTarget(ctx, cam, t, time, 'hit', lookAt, false);
    drawTarget(ctx, cam, t, time, 'active', lookAt, labels);
  });
}

// ───────────────────────── Boss ─────────────────────────

/**
 * Body of a boss: two nested hexagons that turn slowly and swell on each beat.
 * `beat` is the musical time in beats, `hp` the share of weak points left.
 */
export function drawBoss(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Boss,
  at: [number, number],
  _time: number,
  beat: number,
  hp: number,
): void {
  const cx = cam.sx(at[0]);
  const cy = cam.sy(at[1]);
  // a small swell on each beat, nothing that turns: the weak points must stay easy to read
  const frac = beat - Math.floor(beat);
  const pulse = 1 + 0.025 * Math.exp(-frac * 7) * (0.4 + 0.6 * hp);
  const r = b.r * cam.scale * pulse;
  ctx.save();
  ctx.beginPath();
  for (let k = 0; k <= 6; k++) {
    const a = Math.PI / 6 + (k * Math.PI) / 3;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.fillStyle = 'rgba(29,29,31,0.03)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(29,29,31,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

/**
 * Turn-based motion: where each moving object will be after the next shot,
 * dashed, with an arrow from where it stands now.
 */
export function drawNextPositions(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  now: LevelGeometry,
  next: LevelGeometry,
  destroyed: Set<number>,
  label = 'after your shot',
): void {
  const arrow = (x0: number, y0: number, x1: number, y1: number) => {
    const fx = cam.sx(x0);
    const fy = cam.sy(y0);
    const tx = cam.sx(x1);
    const ty = cam.sy(y1);
    const len = Math.hypot(tx - fx, ty - fy);
    if (len < 14) return;
    const ux = (tx - fx) / len;
    const uy = (ty - fy) / len;
    const sx = fx + ux * 8;
    const sy = fy + uy * 8;
    const ex = tx - ux * 8;
    const ey = ty - uy * 8;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * 6 - uy * 3.5, ey - uy * 6 + ux * 3.5);
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * 6 + uy * 3.5, ey - uy * 6 - ux * 3.5);
    ctx.stroke();
  };
  const moved = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) > 1e-6 || Math.abs(a.y - b.y) > 1e-6;
  ctx.save();
  ctx.lineWidth = 1.3;
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = 'rgba(29,29,31,0.45)';
  now.asteroids.forEach((a, i) => {
    const b = next.asteroids[i];
    if (!b || !moved(a, b)) return;
    ctx.beginPath();
    ctx.arc(cam.sx(b.x), cam.sy(b.y), b.r * cam.scale, 0, Math.PI * 2);
    ctx.stroke();
  });
  now.walls.forEach((w, i) => {
    const b = next.walls[i];
    if (!b || !moved(w, b)) return;
    ctx.strokeRect(cam.sx(b.x - b.w / 2), cam.sy(b.y + b.h / 2), b.w * cam.scale, b.h * cam.scale);
  });
  ctx.strokeStyle = 'rgba(210,60,60,0.65)';
  now.targets.forEach((t, i) => {
    const b = next.targets[i];
    if (!b || destroyed.has(i) || !moved(t, b)) return;
    ctx.beginPath();
    ctx.arc(cam.sx(b.x), cam.sy(b.y), (b.r ?? 0.45) * cam.scale, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(29,29,31,0.35)';
  now.asteroids.forEach((a, i) => next.asteroids[i] && moved(a, next.asteroids[i]) && arrow(a.x, a.y, next.asteroids[i].x, next.asteroids[i].y));
  now.walls.forEach((w, i) => next.walls[i] && moved(w, next.walls[i]) && arrow(w.x, w.y, next.walls[i].x, next.walls[i].y));
  ctx.strokeStyle = 'rgba(210,60,60,0.5)';
  now.targets.forEach((t, i) => !destroyed.has(i) && next.targets[i] && moved(t, next.targets[i]) && arrow(t.x, t.y, next.targets[i].x, next.targets[i].y));
  // one label, under the lowest dashed shape
  const shapes = [
    ...now.asteroids.map((a, i) => [a, next.asteroids[i], next.asteroids[i]?.r ?? 0] as const),
    ...now.targets.map((t, i) => [t, next.targets[i], destroyed.has(i) ? -1 : (next.targets[i]?.r ?? 0.45)] as const),
  ].filter(([a, b, r]) => b && r >= 0 && moved(a, b));
  if (label && shapes.length) {
    let low = shapes[0];
    for (const sh of shapes) if (sh[1].y - sh[2] < low[1].y - low[2]) low = sh;
    ctx.fillStyle = 'rgba(29,29,31,0.6)';
    ctx.font = `600 10px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(label, cam.sx(low[1].x), cam.sy(low[1].y - low[2]) + 5);
  }
  ctx.restore();
}

/** Boss name, phase and health bar (one segment per weak point), at the top of the plot. */
export function drawBossBar(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  name: string,
  left: number,
  total: number,
  phase = '',
): void {
  const v = cam.view;
  const w = Math.min(320, v.w * 0.4);
  const x = v.x + (v.w - w) / 2;
  const y = v.y + 12;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(x - 10, y - 6, w + 20, 40);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 9.5, y - 5.5, w + 19, 39);
  ctx.fillStyle = COLORS.ink;
  ctx.font = `600 10px ${MONO}`;
  ctx.textBaseline = 'top';
  ctx.fillText(t('BOSS'), x, y);
  ctx.font = `700 13px ${SANS}`;
  ctx.fillText(name, x + 40, y - 1);
  if (phase) {
    ctx.font = `600 10px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(phase, x + w, y);
    ctx.textAlign = 'left';
  }
  const gap = 4;
  const seg = (w - gap * (total - 1)) / total;
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < left ? COLORS.target : '#e4e2db';
    ctx.fillRect(x + i * (seg + gap), y + 18, seg, 8);
  }
  ctx.restore();
}

// ───────────────────────── Tireur & trajectoires ─────────────────────────

/**
 * The cannon: a blue disc clamped on the vertical axis, with a barrel along the
 * starting slope. A thin arc marks the firing angle, as in a geometry figure.
 */
export interface ShipStyle {
  /** Horizontal position (the arcade cannon is always at x = 0). */
  x?: number;
  /** Body colour. */
  color?: string;
  /** Size factor. */
  size?: number;
  /** Hide the angle arc (for units that are not aiming). */
  noArc?: boolean;
}

export function drawShip(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  y: number,
  angle: number,
  _time: number,
  recoil = 0,
  invalid = false,
  style: ShipStyle = {},
): void {
  const cx = cam.sx(style.x ?? 0);
  const cy = cam.sy(y);
  const s = Math.max(12, cam.scale * 0.48) * (style.size ?? 1);
  ctx.save();
  ctx.translate(cx, cy);
  // angle marker: horizontal reference and arc up to the barrel
  if (!style.noArc && Math.abs(angle) > 0.03 && Math.abs(angle) < Math.PI / 2) {
    ctx.strokeStyle = 'rgba(37,99,217,0.55)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(s * 2.6, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, s * 2.1, 0, -angle, angle > 0);
    ctx.stroke();
  }
  // carriage: a sleeve that slides along the vertical axis
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-s * 0.42, -s * 1.3, s * 0.84, s * 2.6, s * 0.2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(0, k * s * 1.05, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  // barrel
  ctx.save();
  ctx.rotate(-angle);
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  ctx.roundRect(-recoil * s * 0.45, -s * 0.2, s * 1.7, s * 0.4, s * 0.08);
  ctx.fill();
  ctx.fillRect(s * (1.45 - recoil * 0.45), -s * 0.27, s * 0.25, s * 0.54);
  ctx.restore();
  // body (red while the formula cannot be fired)
  ctx.fillStyle = invalid ? COLORS.target : (style.color ?? COLORS.trail);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface PathStyle {
  rgb: string;
  width: number;
  alpha: number;
  glow?: boolean;
}

/** Trace la trajectoire jusqu'à l'abscisse curviligne `upto`. */
export function drawPath(ctx: CanvasRenderingContext2D, cam: Camera, r: ShotResult, upto: number, st: PathStyle): void {
  const n = r.xs.length;
  if (n < 2) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cam.sx(r.xs[0]), cam.sy(r.ys[0]));
  for (let i = 1; i < n; i++) {
    if (r.ss[i] > upto) {
      const s0 = r.ss[i - 1];
      const k = r.ss[i] > s0 ? (upto - s0) / (r.ss[i] - s0) : 1;
      ctx.lineTo(cam.sx(r.xs[i - 1] + k * (r.xs[i] - r.xs[i - 1])), cam.sy(r.ys[i - 1] + k * (r.ys[i] - r.ys[i - 1])));
      break;
    }
    ctx.lineTo(cam.sx(r.xs[i]), cam.sy(r.ys[i]));
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(${st.rgb},${st.alpha})`;
  ctx.lineWidth = st.width;
  ctx.stroke();
  ctx.restore();
}

/** Le projectile : un petit point noir. */
export function drawBullet(ctx: CanvasRenderingContext2D, cam: Camera, x: number, y: number, _time: number): void {
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  ctx.arc(cam.sx(x), cam.sy(y), Math.max(3.5, cam.scale * 0.1), 0, Math.PI * 2);
  ctx.fill();
}

/** Courbe y = f(x) sur toute la largeur (mode entraînement). */
export function drawFunction(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  fn: Fn,
  color: string,
  width = 2.5,
  alpha = 1,
): void {
  const v = cam.view;
  ctx.save();
  ctx.beginPath();
  ctx.rect(v.x, v.y, v.w, v.h);
  ctx.clip();
  ctx.beginPath();
  let pen = false;
  let lastSy = 0;
  const limit = v.h * 1.5;
  for (let sx = v.x; sx <= v.x + v.w + 1; sx += 1.5) {
    const y = fn(cam.wx(sx));
    if (!Number.isFinite(y)) {
      pen = false;
      continue;
    }
    const sy = cam.sy(y);
    const clamped = Math.max(v.y - limit, Math.min(v.y + v.h + limit, sy));
    if (pen && Math.abs(clamped - lastSy) > v.h) pen = false;
    if (pen) ctx.lineTo(sx, clamped);
    else ctx.moveTo(sx, clamped);
    pen = true;
    lastSy = clamped;
  }
  ctx.lineJoin = 'round';
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

export function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
