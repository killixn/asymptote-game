// Aiming dial: a small round gauge that shows the starting angle of the curve,
// with readouts for f(0) and the slope f'(0). Updated live while typing.

import type { Fn } from '../math/compile';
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

export class AimDial {
  readonly el: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private angleEl: HTMLSpanElement;
  private startEl: HTMLSpanElement;
  private slopeEl: HTMLSpanElement;
  private size = 92;
  /** Displayed angle, eased towards the target for a smooth needle. */
  private shown = 0;
  private target: number = NaN;

  constructor() {
    this.canvas = h('canvas', { class: 'dial-canvas' });
    this.angleEl = h('span', { class: 'readout-val' }, '-');
    this.startEl = h('span', { class: 'readout-val' }, '-');
    this.slopeEl = h('span', { class: 'readout-val' }, '-');
    const row = (label: string, val: HTMLElement, title: string) =>
      h('div', { class: 'readout', title }, h('span', { class: 'readout-label' }, label), val);
    this.el = h(
      'div',
      { class: 'dial-box' },
      this.canvas,
      h(
        'div',
        { class: 'readouts' },
        row(t('angle'), this.angleEl, t('Starting angle of the shot')),
        row('f(0)', this.startEl, t('Height the cannon fires from')),
        row("f'(0)", this.slopeEl, t('Slope at the start')),
      ),
    );
  }

  set(info: AimInfo): void {
    this.target = info.angle;
    this.angleEl.textContent = Number.isFinite(info.angle) ? `${fmt((info.angle * 180) / Math.PI, 1)} deg` : '-';
    this.startEl.textContent = fmt(info.start);
    this.slopeEl.textContent = fmt(info.slope);
    this.el.classList.toggle('invalid', !Number.isFinite(info.start));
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
