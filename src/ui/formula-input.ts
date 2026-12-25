// Champ de saisie d'une fonction : aperçu KaTeX en direct, erreurs en
// français, historique avec ↑ / ↓.

import katex from 'katex';
import { parseFormula, type FormulaResult } from '../math/formula';
import { h } from './dom';

export interface FormulaInputOptions {
  placeholder?: string;
  value?: string;
  compact?: boolean;
  history?: string[];
  onChange?: (r: FormulaResult | null) => void;
  onSubmit?: (r: FormulaResult | null) => void;
  /** Custom parser (used for parameters such as a, h, k). */
  parse?: (src: string) => FormulaResult;
}

export function renderLatex(latex: string): string {
  return katex.renderToString(latex, { throwOnError: false, displayMode: false, strict: false });
}

export class FormulaInput {
  readonly el: HTMLDivElement;
  readonly input: HTMLInputElement;
  private preview: HTMLDivElement;
  private error: HTMLDivElement;
  result: FormulaResult | null = null;
  private histPos = -1;

  constructor(private opts: FormulaInputOptions = {}) {
    this.input = h('input', {
      class: 'formula-field',
      type: 'text',
      spellcheck: false,
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      enterkeyhint: 'go',
      placeholder: opts.placeholder ?? 'e.g. 0.5x + 1',
    });
    this.preview = h('div', { class: 'formula-preview' });
    this.error = h('div', { class: 'formula-error' });
    this.el = h(
      'div',
      { class: `formula-input ${opts.compact ? 'compact' : ''}` },
      h('div', { class: 'formula-row' }, h('span', { class: 'formula-prefix' }, 'y ='), this.input),
      h('div', { class: 'formula-under' }, this.preview, this.error),
    );
    this.input.addEventListener('input', () => {
      this.histPos = -1;
      this.update();
    });
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    if (opts.value) this.value = opts.value;
  }

  get value(): string {
    return this.input.value;
  }

  set value(v: string) {
    this.input.value = v;
    this.update();
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      this.opts.onSubmit?.(this.result);
      return;
    }
    const hist = this.opts.history;
    if (!hist || hist.length === 0) return;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.histPos = Math.min(hist.length - 1, this.histPos + 1);
      this.input.value = hist[hist.length - 1 - this.histPos];
      this.update();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.histPos = Math.max(-1, this.histPos - 1);
      this.input.value = this.histPos < 0 ? '' : hist[hist.length - 1 - this.histPos];
      this.update();
    }
  }

  private update(): void {
    const src = this.input.value;
    this.el.classList.remove('flash');
    if (src.trim() === '') {
      this.opts.parse?.('');
      this.result = null;
      this.preview.innerHTML = '';
      this.error.textContent = '';
      this.el.classList.remove('invalid');
      this.opts.onChange?.(null);
      return;
    }
    this.result = this.opts.parse ? this.opts.parse(src) : parseFormula(src);
    if (this.result.ok) {
      this.preview.innerHTML = renderLatex(`y = ${this.result.formula.latex}`);
      this.error.textContent = '';
      this.el.classList.remove('invalid');
    } else {
      this.preview.innerHTML = '';
      this.error.textContent = this.result.error.message;
      this.el.classList.add('invalid');
    }
    this.opts.onChange?.(this.result);
  }

  /**
   * Inserts text at the cursor (replacing the selection). With a "()" pair, the
   * selection is wrapped and the cursor lands inside the parentheses.
   */
  insert(text: string): void {
    const el = this.input;
    const [a, b] = this.caret();
    const sel = el.value.slice(a, b);
    let ins = text;
    let caret = a + text.length;
    if (text.endsWith('()')) {
      ins = text.slice(0, -1) + sel + ')';
      caret = a + text.length - 1 + sel.length + (sel ? 1 : 0);
    }
    el.value = el.value.slice(0, a) + ins + el.value.slice(b);
    el.focus();
    el.setSelectionRange(caret, caret);
    this.histPos = -1;
    this.update();
  }

  /** Where the text goes when the field has not been focused yet: at the end. */
  private caret(): [number, number] {
    const el = this.input;
    if (document.activeElement !== el) return [el.value.length, el.value.length];
    const a = el.selectionStart ?? el.value.length;
    return [a, el.selectionEnd ?? a];
  }

  /** Deletes the selection, or the character before the cursor (on-screen keypad). */
  backspace(): void {
    const el = this.input;
    const [a, b] = this.caret();
    const from = a === b ? Math.max(0, a - 1) : a;
    el.value = el.value.slice(0, from) + el.value.slice(b);
    el.focus();
    el.setSelectionRange(from, from);
    this.histPos = -1;
    this.update();
  }

  moveCaret(d: number): void {
    const el = this.input;
    const [a, b] = this.caret();
    const p = Math.max(0, Math.min(el.value.length, (d < 0 ? Math.min(a, b) : Math.max(a, b)) + (a === b ? d : 0)));
    el.focus();
    el.setSelectionRange(p, p);
  }

  /**
   * True while the on-screen keypad replaces the phone's keyboard (which then
   * stays hidden); false brings the phone's keyboard back, for letters.
   */
  ownKeyboard = false;

  useOwnKeyboard(own: boolean): void {
    this.ownKeyboard = own;
    const el = this.input;
    const focused = document.activeElement === el;
    el.inputMode = own ? 'none' : 'text';
    // the phone only shows or hides its keyboard when the field gets the focus again
    if (focused) {
      el.blur();
      el.focus();
    } else if (!own) el.focus();
  }

  /** Re-reads the formula (after a parameter changed). */
  refresh(): void {
    this.update();
  }

  flashError(): void {
    this.el.classList.remove('flash');
    void this.el.offsetWidth;
    this.el.classList.add('flash');
  }

  focus(): void {
    this.input.focus();
  }

  setDisabled(d: boolean): void {
    this.el.classList.toggle('busy', d);
  }
}
