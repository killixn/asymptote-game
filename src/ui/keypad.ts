// Quick-insert buttons: one click writes an empty function such as sin() with the
// cursor inside, or a symbol. Saves typing and shows what the game understands.
//
// On a phone the keypad grows into a full math keyboard (digits, x, operators,
// a page of functions), so the phone's own keyboard does not cover half the
// screen; its "abc" key brings the phone's keyboard back for letters.

import { h } from './dom';
import type { FormulaInput } from './formula-input';
import { t } from '../i18n';

interface Key {
  label: string;
  /** Text written at the cursor; or an action. */
  text?: string;
  act?: 'back' | 'left' | 'right' | 'page' | 'abc';
  title?: string;
  /** Columns it spans (full keypad). */
  span?: number;
  cls?: string;
}

const QUICK: Key[] = [
  { label: 'x^2', text: '^2', title: 'Square' },
  { label: '^', text: '^', title: 'Power' },
  { label: 'sqrt', text: 'sqrt()', title: 'Square root' },
  { label: '|x|', text: 'abs()', title: 'Absolute value' },
  { label: 'sin', text: 'sin()', title: 'Sine' },
  { label: 'cos', text: 'cos()', title: 'Cosine' },
  { label: 'exp', text: 'exp()', title: 'Exponential' },
  { label: 'ln', text: 'ln()', title: 'Natural logarithm' },
  { label: 'pi', text: 'pi', title: 'pi = 3.14159...' },
  { label: 'if', text: 'if(x < , , )', title: 'if(condition, value if true, value if false)' },
];

const BACK: Key = { label: '', act: 'back', title: 'Delete', cls: 'key-act' };
const LEFT: Key = { label: '←', act: 'left', title: 'Move the cursor left', cls: 'key-act' };
const RIGHT: Key = { label: '→', act: 'right', title: 'Move the cursor right', cls: 'key-act' };
const ABC: Key = { label: 'abc', act: 'abc', title: "The phone's keyboard, for letters", cls: 'key-act' };
const k = (label: string, text = label, title?: string): Key => ({ label, text, title });

/** Full keypad, 8 columns: digits and the usual shapes, then a page of functions. */
const PAGES: Key[][] = [
  [
    k('7'), k('8'), k('9'), k('÷', '/'), k('('), k(')'), k(','), BACK,
    k('4'), k('5'), k('6'), k('×', '*'), { ...k('x'), cls: 'key-x' }, k('^'), k('x²', '^2', 'Square'), k('sqrt', 'sqrt()', 'Square root'),
    k('1'), k('2'), k('3'), k('−', '-'), k('sin', 'sin()', 'Sine'), k('cos', 'cos()', 'Cosine'), k('pi'), k('|x|', 'abs()', 'Absolute value'),
    k('0'), k('.'), k('+'), LEFT, RIGHT, { label: 'f(x)', act: 'page', title: 'More functions', cls: 'key-act' }, { ...ABC, span: 2 },
  ],
  [
    k('exp', 'exp()', 'Exponential'), k('ln', 'ln()', 'Natural logarithm'), k('log', 'log()'), k('tan', 'tan()'), k('('), k(')'), k(','), BACK,
    k('if', 'if(x < , , )', 'if(condition, value if true, value if false)'), k('<'), k('>'), k('min', 'min()'), k('max', 'max()'), k('floor', 'floor()'), k('mod', 'mod()'), k('e'),
    k('a'), k('b'), k('c'), k('h'), k('k'), k('asin', 'asin()'), k('acos', 'acos()'), k('atan', 'atan()'),
    k('m'), k('n'), k('x'), LEFT, RIGHT, { label: '123', act: 'page', title: 'Digits', cls: 'key-act' }, { ...ABC, span: 2 },
  ],
];

const BACK_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5h12v14H8l-6-7z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M11 9l6 6m0-6l-6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

export class Keypad {
  readonly el: HTMLDivElement;
  private full = false;
  private page = 0;

  /** `target` returns the input that should receive the text (the last focused one). */
  /** `onPress` plays the key sound. */
  constructor(
    private target: () => FormulaInput | null,
    private onPress?: () => void,
  ) {
    this.el = h('div', { class: 'keypad' });
    this.render();
  }

  /** Full math keyboard (phones) or the row of quick functions (computers). */
  setFull(full: boolean): void {
    if (full === this.full) return;
    this.full = full;
    this.page = 0;
    this.render();
  }

  private render(): void {
    this.el.classList.toggle('full', this.full);
    const keys = this.full ? PAGES[this.page] : QUICK;
    // "abc" is lit while the phone's keyboard is in use
    const abc = !(this.target()?.ownKeyboard ?? true);
    this.el.replaceChildren(
      ...keys.map((key) => {
        const b = h(
          'button',
          {
            class: `key ${key.cls ?? ''} ${key.label.length >= 4 ? 'key-long' : ''} ${key.act === 'abc' && abc ? 'on' : ''}`,
            title: key.title ? t(key.title) : undefined,
            style: key.span ? { gridColumn: `span ${key.span}` } : undefined,
            // keep the focus (and the selection) in the formula field
            onpointerdown: (e: PointerEvent) => e.preventDefault(),
            onmousedown: (e: MouseEvent) => e.preventDefault(),
            onclick: () => this.press(key),
          },
          key.label,
        );
        if (key.act === 'back') b.innerHTML = BACK_ICON;
        return b;
      }),
    );
  }

  private press(key: Key): void {
    const input = this.target();
    if (!input) return;
    this.onPress?.();
    if (key.act === 'page') {
      this.page = 1 - this.page;
      return this.render();
    }
    if (key.act === 'abc') {
      input.useOwnKeyboard(!input.ownKeyboard);
      return this.render();
    }
    if (key.act === 'back') return input.backspace();
    if (key.act === 'left' || key.act === 'right') return input.moveCaret(key.act === 'left' ? -1 : 1);
    input.insert(key.text ?? key.label);
    if (key.text?.startsWith('if(')) {
      const el = input.input;
      const p = el.value.lastIndexOf('if(x < ') + 7;
      el.setSelectionRange(p, p);
    }
  }
}
