// Tutorial window: a small graph, sliders for the parameters, the formula
// written with the current values, and Back / Next buttons. When a step opens,
// the first parameter sweeps once on its own to show its effect, then comes
// back to the value the text talks about.

import { fillTemplate, stepFormula, type Lesson, type LessonStep } from '../game/lessons';
import { parseFormula } from '../math/formula';
import { h } from './dom';
import { renderLatex } from './formula-input';
import { localizeLesson, t } from '../i18n';

export interface LessonViewOptions {
  onClose: () => void;
  /** If given, a button copies the formula into the game's input. */
  onUse?: (formula: string) => void;
  /** Step to open on. */
  start?: number;
}

const VIEW = { xMin: -1.5, xMax: 18, yMin: -6, yMax: 6 };

export class LessonView {
  readonly el: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private textEl: HTMLParagraphElement;
  private formulaEl: HTMLDivElement;
  private noteEl: HTMLDivElement;
  private slidersEl: HTMLDivElement;
  private stepEl: HTMLSpanElement;
  private backBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private useBtn: HTMLButtonElement | null = null;
  private index = 0;
  private values: Record<string, number> = {};
  private touched = false;
  private raf = 0;
  private t0 = performance.now();
  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      this.close();
    } else if (e.key === 'ArrowRight' && !(e.target instanceof HTMLInputElement)) this.go(1);
    else if (e.key === 'ArrowLeft' && !(e.target instanceof HTMLInputElement)) this.go(-1);
  };

  constructor(
    private lesson: Lesson,
    private opts: LessonViewOptions,
  ) {
    this.lesson = localizeLesson(lesson);
    lesson = this.lesson;
    this.canvas = h('canvas', { class: 'lesson-canvas' });
    this.textEl = h('p', { class: 'lesson-text' });
    this.formulaEl = h('div', { class: 'lesson-formula' });
    this.noteEl = h('div', { class: 'lesson-note' });
    this.slidersEl = h('div', { class: 'lesson-sliders' });
    this.stepEl = h('span', { class: 'lesson-step' });
    this.backBtn = h('button', { class: 'btn', onclick: () => this.go(-1) }, t('Back'));
    this.nextBtn = h('button', { class: 'btn primary', onclick: () => this.go(1) }, t('Next'));
    if (opts.onUse) {
      this.useBtn = h(
        'button',
        {
          class: 'btn small',
          title: t('Put this formula in the input'),
          onclick: () => {
            opts.onUse!(stepFormula(this.step, this.values));
            this.close();
          },
        },
        t('Use this formula'),
      );
    }
    this.el = h(
      'div',
      { class: 'overlay lesson-overlay', onclick: (e: MouseEvent) => e.target === this.el && this.close() },
      h(
        'div',
        { class: 'card lesson-card' },
        h(
          'header',
          { class: 'lesson-head' },
          h('div', null, h('div', { class: 'lesson-kicker' }, t('Guide')), h('h2', null, lesson.title)),
          this.stepEl,
          h('button', { class: 'icon-btn', title: t('Close (Esc)'), onclick: () => this.close() }, 'x'),
        ),
        this.noteEl,
        this.canvas,
        h('div', { class: 'lesson-formula-row' }, this.formulaEl, this.useBtn),
        this.slidersEl,
        this.textEl,
        h('footer', { class: 'lesson-foot' }, this.backBtn, h('div', { class: 'spacer' }), this.nextBtn),
      ),
    );
    window.addEventListener('keydown', this.onKey, true);
    this.show(Math.max(0, Math.min(lesson.steps.length - 1, opts.start ?? 0)));
    const loop = () => {
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private get step(): LessonStep {
    return this.lesson.steps[this.index];
  }

  private go(d: number): void {
    const n = this.index + d;
    if (n >= this.lesson.steps.length) return this.close();
    if (n < 0) return;
    this.show(n);
  }

  private show(i: number): void {
    this.index = i;
    this.touched = false;
    this.t0 = performance.now();
    const st = this.step;
    const n = this.lesson.steps.length;
    this.values = Object.fromEntries(st.params.map((p) => [p.name, p.value]));
    this.stepEl.textContent = `${i + 1} / ${n}`;
    this.backBtn.disabled = i === 0;
    this.nextBtn.textContent = i === n - 1 ? t('Got it') : t('Next');
    this.textEl.innerHTML = escapeHtml(st.text).replace(/`([^`]+)`/g, '<code>$1</code>');
    this.noteEl.textContent = st.method ? t('Method: {m}', { m: st.method }) : '';
    this.noteEl.classList.toggle('hidden', !st.method);
    this.slidersEl.replaceChildren(
      ...st.params.map((p) => {
        const val = h('span', { class: 'lesson-val' }, String(p.value));
        const input = h('input', { type: 'range', min: p.min, max: p.max, step: p.step, value: p.value });
        input.addEventListener('input', () => {
          this.touched = true;
          this.values[p.name] = Number(input.value);
          val.textContent = input.value;
          this.refreshFormula();
        });
        input.dataset.name = p.name;
        return h('label', { class: 'lesson-slider' }, h('span', { class: 'lesson-label' }, p.label), input, val);
      }),
    );
    this.refreshFormula();
  }

  private refreshFormula(): void {
    const src = stepFormula(this.step, this.values);
    const r = parseFormula(src);
    this.formulaEl.innerHTML = r.ok ? renderLatex(`y = ${r.formula.latex}`) : src;
  }

  /** Sweeps the first slider once, unless the player takes over first. */
  private animate(): void {
    if (this.touched) return;
    const p = this.step.params[0];
    if (!p) return;
    const t = (performance.now() - this.t0) / 1000;
    const span = (p.max - p.min) * 0.25;
    const cycle = (2 * Math.PI) / 1.1;
    let v = t >= cycle ? p.value : p.value + Math.sin(t * 1.1) * span;
    if (t >= cycle) this.touched = true;
    v = Math.max(p.min, Math.min(p.max, Math.round(v / p.step) * p.step));
    v = Math.round(v * 1000) / 1000;
    if (v === this.values[p.name]) return;
    this.values[p.name] = v;
    const input = this.slidersEl.querySelector<HTMLInputElement>(`input[data-name="${p.name}"]`);
    if (input) {
      input.value = String(v);
      (input.nextElementSibling as HTMLElement).textContent = String(v);
    }
    this.refreshFormula();
  }

  private draw(): void {
    this.animate();
    const dpr = window.devicePixelRatio || 1;
    const W = this.canvas.clientWidth || 640;
    const H = this.canvas.clientHeight || 280;
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) {
      this.canvas.width = Math.round(W * dpr);
      this.canvas.height = Math.round(H * dpr);
    }
    const g = this.canvas.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const v = this.step.view ?? VIEW;
    const scale = Math.min(W / (v.xMax - v.xMin), H / (v.yMax - v.yMin));
    const ox = (W - (v.xMax - v.xMin) * scale) / 2 - v.xMin * scale;
    const oy = (H - (v.yMax - v.yMin) * scale) / 2 + v.yMax * scale;
    const sx = (x: number) => ox + x * scale;
    const sy = (y: number) => oy - y * scale;
    const wx = (px: number) => (px - ox) / scale;

    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
    g.lineWidth = 1;
    g.beginPath();
    for (let x = Math.ceil(wx(0)); x <= wx(W); x++) {
      g.moveTo(Math.round(sx(x)) + 0.5, 0);
      g.lineTo(Math.round(sx(x)) + 0.5, H);
    }
    for (let y = Math.ceil(v.yMin - 2); y <= v.yMax + 2; y++) {
      g.moveTo(0, Math.round(sy(y)) + 0.5);
      g.lineTo(W, Math.round(sy(y)) + 0.5);
    }
    g.strokeStyle = '#efeee9';
    g.stroke();
    g.beginPath();
    g.moveTo(0, Math.round(sy(0)) + 0.5);
    g.lineTo(W, Math.round(sy(0)) + 0.5);
    g.moveTo(Math.round(sx(0)) + 0.5, 0);
    g.lineTo(Math.round(sx(0)) + 0.5, H);
    g.strokeStyle = '#1d1d1f';
    g.stroke();
    g.fillStyle = '#8a877f';
    g.font = '10px "JetBrains Mono", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    for (let x = 2; x <= wx(W); x += 2) g.fillText(String(x), sx(x), sy(0) + 4);
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (let y = -6; y <= 6; y += 2) if (y) g.fillText(String(y), sx(0) - 5, sy(y));

    const plot = (src: string, color: string, width: number, dash: number[]) => {
      const r = parseFormula(src);
      if (!r.ok) return;
      const f = r.formula.fn;
      g.beginPath();
      let pen = false;
      let last = 0;
      for (let px = 0; px <= W; px += 1) {
        const y = f(wx(px));
        if (!Number.isFinite(y)) {
          pen = false;
          continue;
        }
        const py = Math.max(-H, Math.min(2 * H, sy(y)));
        if (pen && Math.abs(py - last) > H) pen = false;
        if (pen) g.lineTo(px, py);
        else g.moveTo(px, py);
        pen = true;
        last = py;
      }
      g.setLineDash(dash);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
      g.setLineDash([]);
    };
    const st = this.step;
    if (st.base) plot(fillTemplate(st.base, this.values), '#a8a59c', 1.5, [5, 4]);
    plot(stepFormula(st, this.values), '#2563d9', 2.5, []);
    g.font = '12px "JetBrains Mono", monospace';
    for (const [x1, y1, x2, y2, label] of st.marks?.(this.values) ?? []) {
      g.strokeStyle = '#1d1d1f';
      g.lineWidth = 1.5;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(sx(x1), sy(y1));
      g.lineTo(sx(x2), sy(y2));
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = '#1d1d1f';
      const vertical = Math.abs(x2 - x1) < 1e-9;
      g.textAlign = vertical ? 'left' : 'center';
      g.textBaseline = vertical ? 'middle' : y1 >= 0 ? 'bottom' : 'top';
      g.fillText(t(label), (sx(x1) + sx(x2)) / 2 + (vertical ? 6 : 0), (sy(y1) + sy(y2)) / 2 + (vertical ? 0 : y1 >= 0 ? -4 : 4));
    }
    for (const [x, y, label] of st.points?.(this.values) ?? []) {
      g.fillStyle = '#d23c3c';
      g.beginPath();
      g.arc(sx(x), sy(y), 4, 0, Math.PI * 2);
      g.fill();
      g.font = '12px "JetBrains Mono", monospace';
      g.textAlign = 'left';
      g.textBaseline = 'bottom';
      g.fillText(t(label), sx(x) + 6, sy(y) - 4);
    }
    g.strokeStyle = '#b8b5ac';
    g.strokeRect(0.5, 0.5, W - 1, H - 1);
  }

  close(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKey, true);
    this.el.remove();
    this.opts.onClose();
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

