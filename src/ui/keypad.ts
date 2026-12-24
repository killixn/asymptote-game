// Quick-insert buttons: one click writes an empty function such as sin() with the
// cursor inside, or a symbol. Saves typing and shows what the game understands.

import { h } from './dom';
import type { FormulaInput } from './formula-input';
import { t } from '../i18n';

const KEYS: { label: string; text: string; title: string }[] = [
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

export class Keypad {
  readonly el: HTMLDivElement;

  /** `target` returns the input that should receive the text (the last focused one). */
  /** `onPress` plays the key sound. */
  constructor(target: () => FormulaInput | null, onPress?: () => void) {
    this.el = h(
      'div',
      { class: 'keypad' },
      ...KEYS.map((k) =>
        h(
          'button',
          {
            class: 'key',
            title: t(k.title),
            // keep the focus (and the selection) in the formula field
            onmousedown: (e: MouseEvent) => e.preventDefault(),
            onclick: () => {
              const input = target();
              if (!input) return;
              onPress?.();
              input.insert(k.text);
              if (k.label === 'if') {
                const el = input.input;
                const p = el.value.lastIndexOf('if(x < ') + 7;
                el.setSelectionRange(p, p);
              }
            },
          },
          k.label,
        ),
      ),
    );
  }
}
