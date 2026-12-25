// Aiming dial: a small round gauge with three readouts. While typing it shows
// where and how steeply the shot will start; in flight the needle follows the
// slope under the bullet; after a miss it reads the last curve at the nearest
// target, against the target's height.

import type { Fn } from '../math/compile';
import { curveProps, type CurveProps } from '../game/curve-props';
import { h } from './dom';
import { t } from '../i18n';

export interface AimInfo {
  /** Height where the cannon will fire from, or NaN if f(0) is undefined. */
  start: number;
  /** Slope at the start, f'(0⁺), or NaN. */
  slope: number;
  /** Starting angle in radians, or NaN. */
  angle: number;
}

export function aimInfo(fn: Fn | null): AimInfo {
  if (!fn) return { start: NaN, slope: NaN, angle: NaN };
  const f0 = fn(0);
  const e = 1e-4;
  const f1 = fn(e);
  const slope = Number.isFinite(f0) && Number.isFinite(f1) ? (f1 - f0) / e : NaN;
  return { start: f0, slope, angle: Number.isFinite(slope) ? Math.atan(slope) : NaN };
}

const fmt = (v: number, digits = 2) => {
  if (!Number.isFinite(v)) return '-';
  const r = Math.round(v * 10 ** digits) / 10 ** digits;
  return (Object.is(r, -0) ? 0 : r).toString();
};

const deg = (a: number) => (Number.isFinite(a) ? `${fmt((a * 180) / Math.PI, 1)} deg` : '-');

/**
 * What the dial reads:
 * - aim: the formula being typed, where and how steeply the shot starts;
 * - flight: the bullet itself, its x, its height f(x) and the slope f'(x);
 * - miss: after a shot that missed, the curve at the x of the nearest target
 *   against the target's height (what to correct, not how).
 */
export type DialReading =
  | { kind: 'aim'; info: AimInfo }
  | { kind: 'flight'; x: number; y: number; slope: number }
  | { kind: 'miss'; x: number; fx: number; target: number; slope: number; hit: boolean };

/** The properties of the typed curve in words: "peak (3, 4)", "period 6.28"... */
export function describeProps(p: CurveProps | null): string {
  if (!p) return '';
  if (p.kind === 'wave')
    return p.amplitude === null
      ? t('period {p}', { p: fmt(p.period) })
      : t('amplitude {a} · period {p}', { a: fmt(p.amplitude), p: fmt(p.period) });
  if (p.kind === 'extrema')
    return p.points.map((e) => t(e.max ? 'peak ({x}, {y})' : 'low point ({x}, {y})', { x: fmt(e.x), y: fmt(e.y) })).join(' · ');
  const list = p.xs.map((x) => fmt(x)).join(', ');
  const more = p.more ? ` ${t('(+{n} more)', { n: p.more })}` : '';
  return t(p.xs.length > 1 || p.more ? 'zeros at x = {list}' : 'zero at x = {list}', { list }) + more;
}

interface Row {
  label: string;
  value: string;
  title: string;
  bad?: boolean;
}

function rows(r: DialReading): Row[] {
  switch (r.kind) {
    case 'aim':
      return [
        { label: t('angle'), value: deg(r.info.angle), title: t('Starting angle of the shot') },
        { label: 'f(0)', value: fmt(r.info.start), title: t('Height the cannon fires from') },
        { label: "f'(0)", value: fmt(r.info.slope), title: t('Slope at the start') },
      ];
    case 'flight':
      return [
        { label: 'x', value: fmt(r.x, 1), title: t('Where the bullet is') },
        { label: 'f(x)', value: fmt(r.y), title: t('Height of the bullet') },
        { label: "f'(x)", value: fmt(r.slope), title: t('Slope of the curve under the bullet: the needle') },
      ];
    case 'miss':
      return [
        { label: 'x', value: fmt(r.x), title: t('x of the nearest target') },
        { label: `f(${fmt(r.x)})`, value: fmt(r.fx), title: t('Height of your last curve at that x'), bad: !r.hit },
        { label: t('target'), value: fmt(r.target), title: t('Height of the target') },
      ];
  }
}

export class AimDial {
  readonly el: HTMLDivElement;
  /** One-line version for phones, where the round dial does not fit. */
  readonly lineEl: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private labels: HTMLSpanElement[];
  private vals: HTMLSpanElement[];
  private rowEls: HTMLDivElement[];
  private kindEl: HTMLDivElement;
  private propEl: HTMLDivElement;
  /** Properties of the typed curve, shown with the aim reading. */
  private props = '';
  private size = 92;
  /** Displayed angle, eased towards the target for a smooth needle. */
  private shown = 0;
  private target: number = NaN;
  private key = '';

  constructor() {
    this.canvas = h('canvas', { class: 'dial-canvas' });
    this.labels = [0, 1, 2].map(() => h('span', { class: 'readout-label' }));
    this.vals = [0, 1, 2].map(() => h('span', { class: 'readout-val' }, '-'));
    this.rowEls = [0, 1, 2].map((i) => h('div', { class: 'readout' }, this.labels[i], this.vals[i]));
    this.kindEl = h('div', { class: 'readout-kind' });
    this.propEl = h('div', { class: 'readout-prop', title: t('What your curve does where the bullet flies') });
    this.el = h('div', { class: 'dial-box' }, this.canvas, h('div', { class: 'readouts' }, this.kindEl, ...this.rowEls, this.propEl));
    this.lineEl = h('div', { class: 'dial-line' });
    this.set({ start: NaN, slope: NaN, angle: NaN });
  }

  /** The formula being typed (the usual reading), with the properties of its curve. */
  set(info: AimInfo, fn?: ((x: number) => number) | null): void {
    if (fn !== undefined) this.props = fn ? describeProps(curveProps(fn)) : '';
    this.read({ kind: 'aim', info });
  }

  read(r: DialReading): void {
    const list = rows(r);
    const kind = r.kind === 'aim' ? t('Aim') : r.kind === 'flight' ? t('In flight') : t('Last shot');
    // in flight this runs every frame: touch the page only when a figure changes
    const props = r.kind === 'aim' ? this.props : '';
    const key = r.kind + props + list.map((x) => x.label + x.value + (x.bad ? '!' : '')).join('|');
    this.target = r.kind === 'aim' ? r.info.angle : Math.atan(r.slope);
    if (key === this.key) return;
    this.key = key;
    this.kindEl.textContent = kind;
    list.forEach((row, i) => {
      this.labels[i].textContent = row.label;
      this.vals[i].textContent = row.value;
      this.rowEls[i].title = row.title;
      this.vals[i].classList.toggle('bad', !!row.bad);
    });
    this.el.classList.toggle('invalid', r.kind === 'aim' && !Number.isFinite(r.info.start));
    this.el.dataset.kind = r.kind;
    this.propEl.textContent = props;
    this.propEl.classList.toggle('hidden', !props);
    // the phone line is short: the angle gives way to the properties (f'(0) says the same)
    const short = r.kind === 'aim' && props ? list.slice(1) : list;
    this.lineEl.replaceChildren(
      h('span', { class: 'dial-kind' }, kind),
      ...short.flatMap((row) => [
        h('span', { class: 'dial-sep' }, ' · '),
        h('span', { class: 'dial-lbl' }, `${row.label} `),
        h('b', { class: row.bad ? 'bad' : '' }, row.value),
      ]),
      props ? h('span', { class: 'dial-sep' }, ' · ') : '',
      props ? h('span', { class: 'dial-prop' }, props) : '',
    );
    this.lineEl.dataset.kind = r.kind;
  }

  draw(dt: number): void {
    const dpr = window.devicePixelRatio || 1;
    const S = this.size;
    if (this.canvas.width !== Math.round(S * dpr)) {
      this.canvas.width = Math.round(S * dpr);
      this.canvas.height = Math.round(S * dpr);
      this.canvas.style.width = `${S}px`;
      this.canvas.style.height = `${S}px`;
    }
    const valid = Number.isFinite(this.target);
    if (valid) this.shown += (this.target - this.shown) * Math.min(1, dt * 12);
    const g = this.canvas.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, S, S);
    const c = S / 2;
    const R = S / 2 - 4;
    // face with a soft inner shade
    const face = g.createRadialGradient(c - R * 0.2, c - R * 0.25, R * 0.2, c, c, R);
    face.addColorStop(0, '#ffffff');
    face.addColorStop(0.8, '#f7f6f2');
    face.addColorStop(1, '#dedbd3');
    g.fillStyle = face;
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.fill();
    // ticks every 15°
    g.strokeStyle = '#b8b5ac';
    g.lineWidth = 1;
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12;
      const r0 = k % 6 === 0 ? 0 : R * (k % 2 === 0 ? 0.82 : 0.88);
      g.beginPath();
      g.moveTo(c + Math.cos(a) * r0, c - Math.sin(a) * r0);
      g.lineTo(c + Math.cos(a) * R, c - Math.sin(a) * R);
      g.strokeStyle = k % 6 === 0 ? '#1d1d1f' : '#b8b5ac';
      g.stroke();
    }
    if (valid) {
      const a = this.shown;
      // wedge between the horizontal and the aim
      g.fillStyle = 'rgba(37,99,217,0.22)';
      g.beginPath();
      g.moveTo(c, c);
      g.arc(c, c, R * 0.62, 0, -a, a > 0);
      g.closePath();
      g.fill();
      // needle
      g.strokeStyle = '#2563d9';
      g.lineWidth = 2.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(c, c);
      g.lineTo(c + Math.cos(a) * R * 0.92, c - Math.sin(a) * R * 0.92);
      g.stroke();
    }
    g.fillStyle = '#1d1d1f';
    g.beginPath();
    g.arc(c, c, 3, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#8a877f';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.stroke();
  }
}
