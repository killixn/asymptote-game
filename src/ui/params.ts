// Parameters: single letters such as a, h, k in a formula become sliders, like
// in Desmos. "-a(x - h)^2 + k" shows three sliders; moving one changes the
// formula's value live (the dial and f(0) update, the curve in Training moves).

import { parseFormula, type Fn, type FormulaResult, type Node } from '../math/formula';
import { h } from './dom';
import { t } from '../i18n';

/** Letters usable as parameters (not e, x, y, which already mean something). */
export const PARAM_LETTERS = ['a', 'b', 'c', 'd', 'h', 'k', 'm', 'n', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w'];

const DEFAULTS: Record<string, number> = { h: 0, k: 0, c: 0, d: 0 };
const MIN = -10;
const MAX = 10;
const STEP = 0.05;

function collectRefs(node: Node, out: Set<string>): void {
  switch (node.t) {
    case 'ref':
      out.add(node.name);
      break;
    case 'neg':
      collectRefs(node.a, out);
      break;
    case 'bin':
    case 'cmp':
      collectRefs(node.a, out);
      collectRefs(node.b, out);
      break;
    case 'call':
      node.args.forEach((a) => collectRefs(a, out));
      break;
    default:
  }
}

const round = (v: number) => Math.round(v * 1000) / 1000;

export class Params {
  readonly values: Record<string, number> = {};
  private refs: Record<string, Fn> = {};
  /** Letters used by each formula source, so several inputs can share the box. */
  private usedBy = new Map<string, string[]>();
  private box: HTMLElement | null = null;
  private list: HTMLDivElement | null = null;
  private shown: string | null = null;

  /** `onSlide` gets the new value, for a small sound that follows it. */
  constructor(
    private onChange: () => void,
    private onSlide?: (value: number) => void,
  ) {
    for (const l of PARAM_LETTERS) this.refs[l] = () => this.value(l);
  }

  /** The "Parameters" box (built on first use, so the logic runs without a DOM). */
  get el(): HTMLElement {
    if (!this.box) {
      this.list = h('div', { class: 'param-list' });
      this.box = h('section', { class: 'params-box hidden' }, h('div', { class: 'briefing-title' }, t('Parameters')), this.list);
      this.shown = null;
      this.render();
    }
    return this.box;
  }

  value(l: string): number {
    return this.values[l] ?? DEFAULTS[l] ?? 1;
  }

  /** Parses a formula where free letters are parameters; `key` identifies the input. */
  parse(src: string, key = 'main'): FormulaResult {
    const hasLetter = PARAM_LETTERS.some((l) => src.includes(l));
    const r = hasLetter ? parseFormula(src, this.refs) : parseFormula(src);
    const used = new Set<string>();
    if (r.ok) collectRefs(r.formula.node, used);
    this.usedBy.set(key, [...used].sort());
    this.render();
    return r;
  }

  forget(key: string): void {
    this.usedBy.delete(key);
    this.render();
  }

  get used(): string[] {
    const all = new Set<string>();
    for (const u of this.usedBy.values()) u.forEach((l) => all.add(l));
    return [...all].sort();
  }

  /** "a = 0.1, h = 8" for the letters used by a formula source. */
  describe(key = 'main'): string {
    return (this.usedBy.get(key) ?? []).map((l) => `${l} = ${round(this.value(l))}`).join(', ');
  }

  private render(): void {
    if (!this.box || !this.list) return;
    const used = this.used;
    const sig = used.join(',');
    if (sig === this.shown) return;
    this.shown = sig;
    this.box.classList.toggle('hidden', used.length === 0);
    this.list.replaceChildren(...used.map((l) => this.row(l)));
  }

  private row(l: string): HTMLElement {
    const v = this.value(l);
    const slider = h('input', { type: 'range', min: MIN, max: MAX, step: STEP, value: v });
    const num = h('input', { type: 'number', class: 'param-num', step: 0.1, value: round(v) });
    const set = (val: number, from: 'slider' | 'num') => {
      if (!Number.isFinite(val)) return;
      this.values[l] = val;
      if (from === 'slider') {
        num.value = String(round(val));
        this.onSlide?.(val);
      }
      else slider.value = String(Math.max(MIN, Math.min(MAX, val)));
      this.onChange();
    };
    slider.addEventListener('input', () => set(Number(slider.value), 'slider'));
    num.addEventListener('input', () => set(Number(num.value), 'num'));
    // keep Enter in the number box from firing a shot by accident
    num.addEventListener('keydown', (e) => e.stopPropagation());
    return h('label', { class: 'param-row' }, h('span', { class: 'param-name' }, l), slider, num);
  }
}
