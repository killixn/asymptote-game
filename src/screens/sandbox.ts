// Mode entraînement : pas de cible ni d'obstacle. Les courbes se tracent
// pendant la frappe, on peut tirer pour voir et entendre la fonction.
// Même disposition qu'un niveau : barre en haut, colonne à droite, console en bas.

import { shortcutsButton, type ShortcutGroup } from '../ui/shortcuts';
import type { App, Screen } from '../app';
import { CALM_TRACK } from '../audio/music';
import { BULLET_SPEED, WORLD } from '../config';
import { pointAt, simulateShot, type ShotResult } from '../game/simulate';
import { emptyGeometry } from '../game/types';
import type { FormulaResult } from '../math/formula';
import { formatNumber } from '../math/latex';
import { Camera } from '../render/camera';
import { COLORS, drawBackground, drawBullet, drawFunction, drawGrid, drawPath, drawShip, hexToRgb, MONO } from '../render/draw';
import { Particles } from '../render/particles';
import { h } from '../ui/dom';
import { aimInfo, AimDial } from '../ui/dial';
import { FormulaInput } from '../ui/formula-input';
import { Keypad } from '../ui/keypad';
import { isCompact, layoutPlay, panelChevron, setPanelOpen } from '../ui/layout';
import { Params } from '../ui/params';
import { ViewControl } from '../render/viewport';
import { LESSONS, type Lesson } from '../game/lessons';
import { LessonView } from '../ui/lesson-view';
import { MenuScreen } from './menu';
import { localizeLesson, t } from '../i18n';

interface Curve {
  key: string;
  src: string;
  result: FormulaResult | null;
  color: string;
  visible: boolean;
  el: HTMLElement;
  textEl: HTMLElement;
  eye: HTMLButtonElement;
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

const MAX_CURVES = 6;
const FIRST_CURVE = '0.5x + 1';
const EXAMPLES = ['x^2/4', '3sin(x)', '|x - 5| - 2', '2sqrt(x)', 'exp(x/5) - 3', '1/(x - 6)', 'floor(x/2)', 'x sin(x)/4', 'if(x < 6, x/2, 3)'];

export class SandboxScreen implements Screen {
  private cam = new Camera();
  private particles = new Particles();
  private curves: Curve[] = [];
  private current: Curve | null = null;
  private listEl!: HTMLDivElement;
  private countEl!: HTMLDivElement;
  private addBtn!: HTMLButtonElement;
  private input!: FormulaInput;
  private dial = new AimDial();
  private shot: Shot | null = null;
  private lastShot: Shot | null = null;
  private time = 0;
  private shipY = 0;
  private shipAngle = 0;
  private aimAngle = 0;
  private mouse: { x: number; y: number } | null = null;
  private colorIndex = 0;
  private curveId = 0;
  private root!: HTMLDivElement;
  private guideEl!: HTMLElement;
  private lesson: LessonView | null = null;
  private view: ViewControl;
  private params = new Params(
    () => this.input.refresh(),
    (v) => this.app.audio.sfx('tick', v),
  );

  private onMove = (e: PointerEvent) => {
    const v = this.cam.view;
    this.mouse = e.clientX >= v.x && e.clientX <= v.x + v.w && e.clientY >= v.y && e.clientY <= v.y + v.h ? { x: e.clientX, y: e.clientY } : null;
  };
  private onLeave = () => (this.mouse = null);
  /** On phones, touching the map folds the panel away. */
  private onMapDown = () => {
    if (isCompact(this.root)) setPanelOpen(this.root, false);
  };
  private keypad!: Keypad;
  private onKey = (e: KeyboardEvent) => {
    if (this.lesson) return;
    if (e.key === 'Escape') this.leave();
  };

  constructor(private app: App) {
    this.view = new ViewControl(this.cam, app.canvas);
  }

  enter(): void {
    this.app.audio.playTrack(CALM_TRACK);
    this.input = new FormulaInput({
      placeholder: t('type a function, then Enter to fire'),
      parse: (s) => this.params.parse(s, this.current?.key ?? 'none'),
      onChange: (r) => this.onInput(r),
      onSubmit: () => this.fire(),
    });
    this.listEl = h('div', { class: 'curve-list' });
    this.countEl = h('div', { class: 'chip', title: t('Curves on the graph') });
    this.addBtn = h('button', { class: 'btn small', onclick: () => this.addCurve('') }, t('+ Add a curve'));
    this.guideEl = h('section', { class: 'guide-box' });

    this.root = h(
      'div',
      { class: 'screen play sandbox' },
      h(
        'header',
        { class: 'hud-top' },
        h('button', { class: 'icon-btn', title: t('Menu (Esc)'), onclick: () => this.leave() }, '←'),
        h('div', { class: 'lvl' }, h('div', { class: 'lvl-label' }, t('Free practice')), h('div', { class: 'lvl-name' }, t('Training'))),
        h('div', { class: 'spacer' }),
        this.countEl,
        shortcutsButton(() => this.shortcuts()),
        h('button', { class: 'icon-btn', title: t('Clear the graph'), onclick: () => this.clear() }, '↺'),
      ),
      h(
        'aside',
        // on phones the list starts folded: the graph is what matters here
        { class: 'side-col' },
        this.params.el,
        h(
          'section',
          { class: 'briefing' },
          h(
            'div',
            { class: 'briefing-head', onclick: () => isCompact(this.root) && this.root.querySelector('.side-col')?.classList.toggle('open') },
            h('span', { class: 'briefing-title' }, t('Curves')),
            h('span', { class: 'panel-spot' }),
            panelChevron(),
          ),
          h(
            'div',
            { class: 'briefing-body' },
            h('p', { class: 'intro' }, t('Each curve is drawn as you type. Fire to watch the bullet follow it and hear it.')),
            this.listEl,
            this.addBtn,
            h('div', { class: 'briefing-title ideas-title' }, t('Ideas to try')),
            h('div', { class: 'examples' }, ...EXAMPLES.map((ex) => h('button', { class: 'chip-btn', onclick: () => this.useIdea(ex) }, ex))),
          ),
        ),
        this.guideEl,
      ),
      h(
        'footer',
        { class: 'console' },
        this.dial.el,
        this.dial.lineEl,
        h('div', { class: 'aim' }, this.input.el, h('button', { class: 'btn primary fire', onclick: () => this.fire() }, t('Fire'), h('kbd', null, t('Enter')))),
        (this.keypad = new Keypad(
          () => this.input,
          () => this.app.audio.sfx('key'),
        )).el,
      ),
    );
    this.app.ui.append(this.root);
    this.buildGuides();
    if (this.curves.length === 0) this.addCurve(FIRST_CURVE);
    else {
      this.curves.forEach((c) => this.listEl.append(c.el));
      this.select(this.current ?? this.curves[0]);
    }
    window.addEventListener('keydown', this.onKey);
    this.app.canvas.addEventListener('pointermove', this.onMove);
    this.app.canvas.addEventListener('pointerleave', this.onLeave);
    this.app.canvas.addEventListener('pointerdown', this.onMapDown);
    this.view.attach();
  }

  exit(): void {
    this.lesson?.close();
    this.view.detach();
    window.removeEventListener('keydown', this.onKey);
    this.app.canvas.removeEventListener('pointermove', this.onMove);
    this.app.canvas.removeEventListener('pointerleave', this.onLeave);
    this.app.canvas.removeEventListener('pointerdown', this.onMapDown);
    this.app.audio.toneStop();
    this.app.audio.duck(false);
  }

  resize(): void {
    const { mode, map } = layoutPlay(this.root, this.app.w, this.app.h, this.keypad, [this.input]);
    this.cam.fit(map, mode === 'wide' ? 14 : 8);
    this.view.fitted();
  }

  private leave(): void {
    this.app.go(new MenuScreen(this.app));
  }

  // ───────────── Courbes ─────────────

  private addCurve(src: string): void {
    if (this.curves.length >= MAX_CURVES) {
      // the list is full: reuse an empty curve, or the selected one
      const target = this.curves.find((c) => c.src.trim() === '') ?? this.current ?? this.curves[this.curves.length - 1];
      this.select(target);
      this.input.value = src;
      this.input.focus();
      return;
    }
    const color = COLORS.curves[this.colorIndex++ % COLORS.curves.length];
    const textEl = h('span', { class: 'curve-src' });
    const eye = h('button', { class: 'icon-btn small', title: t('Show / hide') }, '◉');
    const el = h('div', { class: 'curve-item' }, h('span', { class: 'curve-dot', style: { background: color } }), textEl);
    const c: Curve = { key: `curve${this.curveId++}`, src: '', result: null, color, visible: true, el, textEl, eye };
    eye.addEventListener('click', (e) => {
      e.stopPropagation();
      c.visible = !c.visible;
      eye.textContent = c.visible ? '◉' : '○';
      el.classList.toggle('hidden-curve', !c.visible);
    });
    const del = h('button', { class: 'icon-btn small', title: t('Delete') }, '✕');
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      this.removeCurve(c);
    });
    el.append(h('div', { class: 'curve-actions' }, eye, del));
    el.addEventListener('click', () => {
      this.select(c);
      this.input.focus();
    });
    this.curves.push(c);
    this.listEl.append(el);
    this.select(c);
    this.input.value = src;
    this.input.focus();
  }

  private removeCurve(c: Curve): void {
    this.curves = this.curves.filter((x) => x !== c);
    c.el.remove();
    this.params.forget(c.key);
    if (this.curves.length === 0) return this.addCurve('');
    if (this.current === c) this.select(this.curves[this.curves.length - 1]);
    this.refreshList();
  }

  /** The selected curve is the one the console edits and fires. */
  private select(c: Curve): void {
    this.current = c;
    this.input.value = c.src;
    this.refreshList();
  }

  private onInput(r: FormulaResult | null): void {
    const c = this.current;
    if (!c) return;
    c.src = this.input.value;
    c.result = r;
    const fn = r && r.ok ? r.formula.fn : null;
    const info = aimInfo(fn);
    this.dial.set(info, fn);
    this.aimAngle = Number.isFinite(info.angle) ? info.angle : 0;
    this.refreshList();
  }

  private useIdea(src: string): void {
    const c = this.current;
    if (c && c.src.trim() === '') {
      this.input.value = src;
      this.input.focus();
    } else this.addCurve(src);
  }

  private clear(): void {
    [...this.curves].forEach((c) => {
      c.el.remove();
      this.params.forget(c.key);
    });
    this.curves = [];
    this.lastShot = null;
    this.addCurve(FIRST_CURVE);
  }

  private refreshList(): void {
    for (const c of this.curves) {
      c.el.classList.toggle('current', c === this.current);
      c.el.classList.toggle('invalid', !!c.result && !c.result.ok);
      c.textEl.textContent = c.src.trim() ? `y = ${c.src.trim()}` : t('empty curve');
      c.textEl.classList.toggle('muted', !c.src.trim());
    }
    this.countEl.textContent = t('{n} / {max} curves', { n: this.curves.length, max: MAX_CURVES });
    this.addBtn.disabled = this.curves.length >= MAX_CURVES;
  }

  // ───────────── Guides ─────────────

  private buildGuides(): void {
    const link = (l: Lesson) =>
      h(
        'button',
        { class: 'guide-link', onclick: () => this.openLesson(l) },
        h('span', null, localizeLesson(l).title),
        this.app.save.lessonSeen(l.id) ? null : h('span', { class: 'new' }, t('NEW')),
      );
    this.guideEl.replaceChildren(
      h('div', { class: 'briefing-title' }, t('Guides')),
      ...LESSONS.map(link),
    );
  }

  shortcuts(): ShortcutGroup[] {
    return [
      { title: t('Curves'), keys: [[t('Enter'), t('fire the selected curve')]] },
      {
        title: t('Map'),
        keys: [
          [t('Wheel'), t('zoom, then drag to move')],
          ['Alt+0', t('or double-click: whole map')],
          ['Esc', t('back to the menu')],
        ],
      },
    ];
  }

  private openLesson(l: Lesson): void {
    if (this.lesson) return;
    this.app.save.markLessonSeen(l.id);
    this.lesson = new LessonView(l, {
      onClose: () => {
        this.lesson = null;
        this.buildGuides();
        this.input.focus();
      },
      onUse: (f) => this.addCurve(f),
    });
    this.root.append(this.lesson.el);
  }

  // ───────────── Tir ─────────────

  private fire(): void {
    if (isCompact(this.root)) setPanelOpen(this.root, false);
    this.app.audio.unlock();
    const c = this.current;
    const res = c?.result;
    if (!c || !res || !res.ok) {
      this.input.flashError();
      this.app.audio.sfx('error');
      return;
    }
    const r = simulateShot(res.formula.fn, emptyGeometry());
    if (!r.ok) {
      this.input.flashError();
      this.app.audio.sfx('error');
      return;
    }
    if (!c.visible) c.eye.click();
    this.app.audio.toneStop();
    this.shot = { r, rgb: hexToRgb(c.color), start: this.time, s: 0, flying: false, done: false, doneReal: 0 };
    if (Math.abs(r.startY) > 0.05) this.app.audio.sfx('rail');
    this.input.input.select();
  }

  update(dt: number): void {
    // the bullet speed setting applies here too
    this.time += dt * (this.shot ? this.app.save.settings.speed : 1);
    this.particles.update(dt);
    this.dial.draw(dt);
    const shot = this.shot;
    if (!shot) {
      this.shipY += (0 - this.shipY) * Math.min(1, dt * 6);
      this.shipAngle += (this.aimAngle - this.shipAngle) * Math.min(1, dt * 10);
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
      const a = pointAt(r, Math.max(0, shot.s - 0.04));
      const b = pointAt(r, Math.min(r.end.s, shot.s + 0.04));
      const dx = b.x - a.x;
      this.dial.read({ kind: 'flight', x: p.x, y: p.y, slope: Math.abs(dx) > 1e-9 ? (b.y - a.y) / dx : Math.sign(b.y - a.y) * Infinity });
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
        // back to the curve being edited
        const res = this.current?.result;
        this.dial.set(aimInfo(res && res.ok ? res.formula.fn : null), res && res.ok ? res.formula.fn : null);
      }
    }
  }

  // ───────────── Rendu ─────────────

  render(ctx: CanvasRenderingContext2D): void {
    const { w, h: hh, dpr } = this.app;
    drawBackground(ctx, w, hh, dpr, this.app.time);
    drawGrid(ctx, this.cam, w, hh, dpr);
    const v = this.cam.view;
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    const valid = this.curves.filter((c) => c.visible && c.result?.ok);
    for (const c of valid) {
      if (!c.result?.ok) continue;
      const fn = c.result.formula.fn;
      const sel = c === this.current;
      drawFunction(ctx, this.cam, fn, c.color, sel ? 2.6 : 2, sel ? 0.95 : 0.6);
      const f0 = fn(0);
      if (Number.isFinite(f0) && f0 >= WORLD.yMin && f0 <= WORLD.yMax) {
        ctx.fillStyle = c.color;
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
    drawShip(ctx, this.cam, this.shipY, this.shipAngle, this.app.time);
  }

  private drawCursor(ctx: CanvasRenderingContext2D, curves: Curve[]): void {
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
    for (const c of curves) {
      if (!c.result?.ok) continue;
      const fy = c.result.formula.fn(x);
      const txt = Number.isFinite(fy) ? formatNumber(Math.round(fy * 1000) / 1000) : t('undefined');
      lines.push([c.color, `f(${formatNumber(Math.round(x * 100) / 100)}) = ${txt}`]);
      if (Number.isFinite(fy)) {
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.arc(m.x, this.cam.sy(fy), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const bw = Math.max(...lines.map(([, s]) => ctx.measureText(s).width)) + 20;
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
    lines.forEach(([col, s], i) => {
      ctx.fillStyle = col;
      ctx.fillText(s, bx + 10, by + 7 + i * 18);
    });
    ctx.restore();
  }
}
