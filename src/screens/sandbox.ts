// Mode entraînement : pas de cible ni d'obstacle. Les courbes se tracent
// pendant la frappe, on peut tirer pour voir et entendre la fonction.

import type { App, Screen } from '../app';
import { CALM_TRACK } from '../audio/music';
import { BULLET_SPEED, WORLD } from '../config';
import { pointAt, simulateShot, type ShotResult } from '../game/simulate';
import { emptyGeometry } from '../game/types';
import { formatNumber } from '../math/latex';
import { Camera } from '../render/camera';
import {
  COLORS,
  drawBackground,
  drawBullet,
  drawFunction,
  drawGrid,
  drawPath,
  drawShip,
  hexToRgb,
  MONO,
} from '../render/draw';
import { Particles } from '../render/particles';
import { h } from '../ui/dom';
import { FormulaInput } from '../ui/formula-input';
import { Keypad } from '../ui/keypad';
import { Params } from '../ui/params';
import { ViewControl } from '../render/viewport';
import { LESSONS, type Lesson } from '../game/lessons';
import { LessonView } from '../ui/lesson-view';
import { MenuScreen } from './menu';
import { localizeLesson, t } from '../i18n';

interface Row {
  input: FormulaInput;
  color: string;
  visible: boolean;
  el: HTMLElement;
}

interface Shot {
  r: ShotResult;
  rgb: string;
  start: number;
  s: number;
  flying: boolean;
  done: boolean;
  doneReal: number;
}

const PANEL_W = 380;
const EXAMPLES = [
  'x^2/4',
  '3sin(x)',
  '|x - 5| - 2',
  '2sqrt(x)',
  'exp(x/5) - 3',
  '1/(x - 6)',
  'floor(x/2)',
  'x sin(x)/4',
  'if(x < 6, x/2, 3)',
];

export class SandboxScreen implements Screen {
  private cam = new Camera();
  private particles = new Particles();
  private rows: Row[] = [];
  private rowsEl!: HTMLDivElement;
  private shot: Shot | null = null;
  private lastShot: Shot | null = null;
  private time = 0;
  private shipY = 0;
  private mouse: { x: number; y: number } | null = null;
  private colorIndex = 0;
  private onMove = (e: PointerEvent) => {
    const v = this.cam.view;
    this.mouse =
      e.clientX >= v.x && e.clientX <= v.x + v.w && e.clientY >= v.y && e.clientY <= v.y + v.h
        ? { x: e.clientX, y: e.clientY }
        : null;
  };
  private onLeave = () => (this.mouse = null);
  private focused: FormulaInput | null = null;
  private params = new Params(
    () => this.rows.forEach((r) => r.input.refresh()),
    (v) => this.app.audio.sfx('tick', v),
  );
  private rowId = 0;
  private _view: ViewControl | null = null;
  private get view(): ViewControl {
    return (this._view ??= new ViewControl(this.cam, this.app.canvas));
  }
  private screenEl!: HTMLDivElement;
  private lesson: LessonView | null = null;

  private openLesson(l: Lesson): void {
    if (this.lesson) return;
    this.app.save.markLessonSeen(l.id);
    this.lesson = new LessonView(l, {
      onClose: () => (this.lesson = null),
      onUse: (f) => this.addRow(f),
    });
    this.screenEl.append(this.lesson.el);
  }

  constructor(private app: App) {}

  enter(): void {
    this.app.audio.playTrack(CALM_TRACK);
    this.rowsEl = h('div', { class: 'curve-rows' });
    const panel = h(
      'aside',
      { class: 'side-panel sandbox-panel', style: { width: `${PANEL_W}px` } },
      h(
        'header',
        { class: 'page-head' },
        h('button', { class: 'icon-btn', onclick: () => this.app.go(new MenuScreen(this.app)) }, '←'),
        h('h1', null, t('Training')),
      ),
      h(
        'p',
        { class: 'muted' },
        t('Curves are drawn as you type. Press Enter (or the play button) to fire a bullet from the vertical axis: you hear the function, the pitch follows y.'),
      ),
      this.rowsEl,
      h('button', { class: 'btn small', onclick: () => this.addRow('') }, t('+ Add a curve')),
      h('div', { class: 'examples-title' }, t('Ideas to try')),
      h(
        'div',
        { class: 'examples' },
        ...EXAMPLES.map((ex) => h('button', { class: 'chip-btn', onclick: () => this.addRow(ex) }, ex)),
      ),
      this.params.el,
      h('div', { class: 'examples-title' }, t('Quick insert')),
      new Keypad(
        () => this.focused,
        () => this.app.audio.sfx('key'),
      ).el,
      h('div', { class: 'examples-title' }, t('Guides')),
      h(
        'div',
        { class: 'guide-list' },
        ...LESSONS.map((l) => h('button', { class: 'guide-link', onclick: () => this.openLesson(l) }, h('span', null, localizeLesson(l).title))),
      ),
    );
    this.screenEl = h('div', { class: 'screen sandbox' }, panel);
    this.app.ui.append(this.screenEl);
    if (this.rows.length === 0) this.addRow('0.5x + 1');
    else this.rows.forEach((r) => this.rowsEl.append(r.el));
    this.app.canvas.addEventListener('pointermove', this.onMove);
    this.app.canvas.addEventListener('pointerleave', this.onLeave);
    this.view.attach();
  }

  exit(): void {
    this.lesson?.close();
    this.view.detach();
    this.app.canvas.removeEventListener('pointermove', this.onMove);
    this.app.canvas.removeEventListener('pointerleave', this.onLeave);
    this.app.audio.toneStop();
    this.app.audio.duck(false);
  }

  resize(): void {
    this.cam.fit({ x: 0, y: 0, w: this.app.w - PANEL_W, h: this.app.h }, 18);
    this.view.fitted();
  }

  private addRow(value: string): void {
    if (this.rows.length >= 6) {
      const free = this.rows.find((r) => r.input.value.trim() === '');
      if (free) free.input.value = value;
      else this.rows[this.rows.length - 1].input.value = value;
      return;
    }
    const color = COLORS.curves[this.colorIndex++ % COLORS.curves.length];
    const row: Row = { input: null as unknown as FormulaInput, color, visible: true, el: null as unknown as HTMLElement };
    const key = `row${this.rowId++}`;
    row.input = new FormulaInput({ compact: true, value, parse: (s) => this.params.parse(s, key), onSubmit: () => this.fire(row) });
    row.input.input.addEventListener('focus', () => (this.focused = row.input));
    this.focused = row.input;
    const eye = h('button', { class: 'icon-btn small', title: t('Show / hide') }, '◉');
    eye.addEventListener('click', () => {
      row.visible = !row.visible;
      eye.textContent = row.visible ? '◉' : '○';
    });
    row.el = h(
      'div',
      { class: 'curve-row' },
      h('span', { class: 'curve-dot', style: { background: color, boxShadow: `0 0 10px ${color}` } }),
      row.input.el,
      h(
        'div',
        { class: 'row-actions' },
        h('button', { class: 'icon-btn small', title: t('Fire (Enter)'), onclick: () => this.fire(row) }, '▶'),
        eye,
        h(
          'button',
          {
            class: 'icon-btn small',
            title: t('Delete'),
            onclick: () => {
              this.rows = this.rows.filter((r) => r !== row);
              row.el.remove();
              this.params.forget(key);
            },
          },
          '✕',
        ),
      ),
    );
    this.rows.push(row);
    this.rowsEl.append(row.el);
    row.input.focus();
  }

  private fire(row: Row): void {
    this.app.audio.unlock();
    const res = row.input.result;
    if (!res || !res.ok) {
      row.input.flashError();
      this.app.audio.sfx('error');
      return;
    }
    const r = simulateShot(res.formula.fn, emptyGeometry());
    if (!r.ok) {
      row.input.flashError();
      this.app.audio.sfx('error');
      return;
    }
    this.app.audio.toneStop();
    this.shot = { r, rgb: hexToRgb(row.color), start: this.time, s: 0, flying: false, done: false, doneReal: 0 };
    if (Math.abs(r.startY) > 0.05) this.app.audio.sfx('rail');
  }

  update(dt: number): void {
    this.time += dt;
    this.particles.update(dt);
    const shot = this.shot;
    if (!shot) {
      this.shipY += (0 - this.shipY) * Math.min(1, dt * 6);
      return;
    }
    const el = this.time - shot.start;
    const r = shot.r;
    if (el < r.railTime) {
      this.shipY = r.startY * (1 - Math.pow(1 - el / r.railTime, 3));
      return;
    }
    this.shipY = r.startY;
    if (!shot.flying) {
      shot.flying = true;
      this.app.audio.sfx('fire');
      this.app.audio.toneStart(r.startY, 0);
      this.app.audio.duck(true);
    }
    if (!shot.done) {
      shot.s = Math.min((el - r.railTime) * BULLET_SPEED, r.end.s);
      const p = pointAt(r, shot.s);
      this.app.audio.toneSet(p.y, p.x);
      if (Math.random() < 0.6) this.particles.spark(p.x, p.y, shot.rgb);
      if (shot.s >= r.end.s) {
        shot.done = true;
        this.app.audio.toneStop();
        this.app.audio.duck(false);
        if (r.end.reason === 'undefined' || r.end.reason === 'jump') {
          this.particles.burst(r.end.x, r.end.y, { count: 50, speed: 5, rgb: '255,140,70' });
          this.app.audio.sfx('explode', 0, r.end.x);
        }
      }
    } else {
      shot.doneReal += dt;
      if (shot.doneReal > 0.6) {
        this.lastShot = shot;
        this.shot = null;
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { w, h: hh, dpr } = this.app;
    drawBackground(ctx, w, hh, dpr, this.app.time);
    drawGrid(ctx, this.cam, w, hh, dpr);
    const v = this.cam.view;
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    const valid = this.rows.filter((r) => r.visible && r.input.result?.ok);
    for (const row of valid) {
      if (!row.input.result?.ok) continue;
      const fn = row.input.result.formula.fn;
      drawFunction(ctx, this.cam, fn, row.color, 2.2, 0.85);
      const f0 = fn(0);
      if (Number.isFinite(f0) && f0 >= WORLD.yMin && f0 <= WORLD.yMax) {
        ctx.fillStyle = row.color;
        ctx.beginPath();
        ctx.arc(this.cam.sx(0), this.cam.sy(f0), 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const last = this.shot ?? this.lastShot;
    if (last && last.flying) {
      drawPath(ctx, this.cam, last.r, last.s, { rgb: last.rgb, width: 3, alpha: this.shot ? 1 : 0.5, glow: true });
      if (this.shot && !this.shot.done) {
        const p = pointAt(last.r, last.s);
        drawBullet(ctx, this.cam, p.x, p.y, this.app.time);
      }
    }
    this.particles.draw(ctx, this.cam);
    if (this.mouse) this.drawCursor(ctx, valid);
    ctx.restore();
    drawShip(ctx, this.cam, this.shipY, 0, this.app.time);
  }

  private drawCursor(ctx: CanvasRenderingContext2D, rows: Row[]): void {
    const m = this.mouse!;
    const v = this.cam.view;
    const x = this.cam.wx(m.x);
    const y = this.cam.wy(m.y);
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(m.x, v.y);
    ctx.lineTo(m.x, v.y + v.h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `12px ${MONO}`;
    const lines: [string, string][] = [['#1d1d1f', `x = ${formatNumber(Math.round(x * 100) / 100)}   y = ${formatNumber(Math.round(y * 100) / 100)}`]];
    for (const row of rows) {
      if (!row.input.result?.ok) continue;
      const fy = row.input.result.formula.fn(x);
      const txt = Number.isFinite(fy) ? formatNumber(Math.round(fy * 1000) / 1000) : 'undefined';
      lines.push([row.color, `f(${formatNumber(Math.round(x * 100) / 100)}) = ${txt}`]);
      if (Number.isFinite(fy)) {
        ctx.fillStyle = row.color;
        ctx.beginPath();
        ctx.arc(m.x, this.cam.sy(fy), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const bw = Math.max(...lines.map(([, t]) => ctx.measureText(t).width)) + 20;
    const bh = lines.length * 18 + 10;
    const bx = Math.min(m.x + 14, v.x + v.w - bw - 6);
    const by = Math.max(v.y + 6, Math.min(m.y + 14, v.y + v.h - bh - 6));
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#b8b5ac';
    ctx.beginPath();
    ctx.rect(bx + 0.5, by + 0.5, bw, bh);
    ctx.fill();
    ctx.stroke();
    ctx.textBaseline = 'top';
    lines.forEach(([c, t], i) => {
      ctx.fillStyle = c;
      ctx.fillText(t, bx + 10, by + 7 + i * 18);
    });
    ctx.restore();
  }
}
