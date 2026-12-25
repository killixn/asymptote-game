// Formulas drawn with KaTeX, which is a third of the code of the game: it is
// loaded apart, once the first screen is up. Until it is there, a formula is
// shown as plain text and redrawn as soon as KaTeX arrives.

type Katex = typeof import('katex').default;

let katex: Katex | null = null;
let loading: Promise<Katex> | null = null;

/** Starts loading KaTeX (and its style sheet); safe to call any number of times. */
export function loadTex(): Promise<Katex> {
  loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => {
    katex = m.default;
    // redraw what was written while it was loading
    for (const el of document.querySelectorAll<HTMLElement>('.tex-pending')) el.outerHTML = draw(katex, el.dataset.tex ?? '');
    return katex;
  });
  return loading;
}

const draw = (k: Katex, latex: string) => k.renderToString(latex, { throwOnError: false, displayMode: false, strict: false });

/** HTML for a formula: KaTeX once loaded, plain text until then. */
export function renderLatex(latex: string): string {
  if (katex) return draw(katex, latex);
  void loadTex();
  return `<span class="tex-pending" data-tex="${escape(latex)}">${escape(texToText(latex))}</span>`;
}

function escape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** What is inside the braces that open at `i`, and where they close. */
function group(s: string, i: number): [string, number] {
  if (s[i] !== '{') return [s[i] ?? '', i + 1];
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return [s.slice(i + 1), s.length];
}

/** "(x - 1)" is already in one pair of parentheses; "(x - 1)(x + 1)" is not. */
function enclosed(t: string): boolean {
  if (t[0] !== '(') return false;
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '(') depth++;
    else if (t[i] === ')' && --depth === 0) return i === t.length - 1;
  }
  return false;
}

const SYMBOLS: Record<string, string> = { cdot: '·', pi: 'π', tau: 'τ', le: '≤', ge: '≥', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', left: '', right: '' };

/** A readable plain-text version of a formula, such as "y = 0.5x² + 1" for the LaTeX of it. */
export function texToText(s: string): string {
  let out = '';
  let i = 0;
  const wrap = (t: string) => (/^[\w.π]+$/.test(t) || enclosed(t) ? t : `(${t})`);
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      const name = /^[a-zA-Z]+/.exec(s.slice(i + 1))?.[0];
      if (!name) {
        // \, \; \! and the like are spacing; \| \{ keep their character
        const next = s[i + 1] ?? '';
        out += next === '\\' ? '; ' : /[,;:! ]/.test(next) ? ' ' : next;
        i += 2;
        continue;
      }
      i += name.length + 1;
      if (name === 'frac') {
        const [a, j] = group(s, i);
        const [b, k] = group(s, j);
        out += `${wrap(texToText(a))}/${wrap(texToText(b))}`;
        i = k;
      } else if (name === 'sqrt') {
        const [a, j] = group(s, i);
        out += `√${wrap(texToText(a))}`;
        i = j;
      } else if (name === 'text' || name === 'operatorname' || name === 'mathrm') {
        const [a, j] = group(s, i);
        out += a;
        i = j;
      } else if (name === 'begin' || name === 'end') {
        i = group(s, i)[1];
      } else out += SYMBOLS[name] ?? name;
    } else if (c === '^' || c === '_') {
      const [a, j] = group(s, i + 1);
      const t = texToText(a);
      out += c === '^' && t === '2' ? '²' : c === '^' && t === '3' ? '³' : `${c}${wrap(t)}`;
      i = j;
    } else if (c === '{') {
      // a group raised to a power keeps its parentheses: {(x - 1)/4}^{2}
      const [a, j] = group(s, i);
      const t = texToText(a);
      out += s[j] === '^' || s[j] === '_' ? wrap(t) : t;
      i = j;
    } else if (c === '}') {
      i++;
    } else {
      out += c === '&' ? ' ' : c;
      i++;
    }
  }
  return out.replace(/\s+/g, ' ');
}
