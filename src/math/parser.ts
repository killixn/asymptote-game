// Parseur de formules mathématiques écrit à la main : pas d'eval, messages
// d'erreur en français, multiplication implicite (2x, 3sin(x), (x+1)(x-1)),
// barres de valeur absolue |x|, et noms collés (xsinx → x·sin(x)).

import { t, t as tr } from '../i18n';

/** Name shown in messages: the chained if is stored as 'si'. */
const shownName = (f: string) => (f === 'si' ? 'if' : f);

export type Node =
  | { t: 'num'; v: number }
  | { t: 'var' }
  | { t: 'const'; name: string }
  | { t: 'ref'; name: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node; implicit?: boolean }
  | { t: 'cmp'; op: '<' | '>' | '<=' | '>='; a: Node; b: Node }
  | { t: 'call'; fn: string; args: Node[]; bars?: boolean };

export class ParseError extends Error {
  constructor(
    message: string,
    public pos: number,
    public len = 1,
  ) {
    super(message);
    this.name = 'ParseError';
  }
}

interface FnSpec {
  min: number;
  max: number;
}

export const FUNCTIONS: Record<string, FnSpec> = {
  sin: { min: 1, max: 1 },
  cos: { min: 1, max: 1 },
  tan: { min: 1, max: 1 },
  cot: { min: 1, max: 1 },
  asin: { min: 1, max: 1 },
  acos: { min: 1, max: 1 },
  atan: { min: 1, max: 1 },
  sinh: { min: 1, max: 1 },
  cosh: { min: 1, max: 1 },
  tanh: { min: 1, max: 1 },
  exp: { min: 1, max: 1 },
  ln: { min: 1, max: 1 },
  log: { min: 1, max: 2 },
  sqrt: { min: 1, max: 1 },
  cbrt: { min: 1, max: 1 },
  abs: { min: 1, max: 1 },
  floor: { min: 1, max: 1 },
  ceil: { min: 1, max: 1 },
  round: { min: 1, max: 1 },
  sign: { min: 1, max: 1 },
  frac: { min: 1, max: 1 },
  min: { min: 1, max: 32 },
  max: { min: 1, max: 32 },
  mod: { min: 2, max: 2 },
  si: { min: 3, max: 63 },
};

const ALIASES: Record<string, string> = {
  arcsin: 'asin',
  arccos: 'acos',
  arctan: 'atan',
  racine: 'sqrt',
  if: 'si',
  // older name of the chained if, still read from saved notebooks and custom levels
  piecewise: 'si',
  sgn: 'sign',
};

export const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };

type TokKind = 'num' | 'id' | 'op' | 'eof';
interface Tok {
  k: TokKind;
  v: string;
  n?: number;
  pos: number;
  len: number;
}

const namesCache = new Map<string, string[]>();
function knownNames(extra: string[]): string[] {
  const key = extra.join(',');
  let names = namesCache.get(key);
  if (!names) {
    names = [
      ...Object.keys(FUNCTIONS),
      ...Object.keys(ALIASES),
      ...Object.keys(CONSTANTS),
      'x',
      ...extra,
    ].sort((a, b) => b.length - a.length);
    namesCache.set(key, names);
  }
  return names;
}

function decompose(word: string, pos: number, extra: string[]): Tok[] {
  const names = knownNames(extra);
  const out: Tok[] = [];
  let i = 0;
  while (i < word.length) {
    const found = names.find((n) => word.startsWith(n, i));
    if (!found) {
      throw new ParseError(
        t('Unknown name "{word}". The variable is x; functions: sin, cos, sqrt, abs, exp, ln...; letters such as a, h, k become sliders.', { word }),
        pos,
        word.length,
      );
    }
    out.push({ k: 'id', v: ALIASES[found] ?? found, pos: pos + i, len: found.length });
    i += found.length;
  }
  return out;
}

function tokenize(src: string, start: number, extra: string[]): Tok[] {
  const out: Tok[] = [];
  let i = start;
  let depth = 0;
  const op = (v: string, pos: number, len = 1) => out.push({ k: 'op', v, pos, len });

  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      let j = i;
      let dots = 0;
      while (j < src.length && /[0-9.]/.test(src[j])) {
        if (src[j] === '.') dots++;
        j++;
      }
      const s = src.slice(i, j);
      if (dots > 1) throw new ParseError(t('Malformed number: "{s}".', { s }), i, j - i);
      if (s === '.') throw new ParseError(t('Lone dot: a digit is missing.'), i);
      if (depth === 0 && src[j] === ',' && /[0-9]/.test(src[j + 1] ?? '')) {
        let k = j + 1;
        while (k < src.length && /[0-9]/.test(src[k])) k++;
        throw new ParseError(
          t('Use a dot for decimals: write {good} instead of {bad}.', { good: `${s}.${src.slice(j + 1, k)}`, bad: src.slice(i, k) }),
          j,
        );
      }
      out.push({ k: 'num', v: s, n: parseFloat(s), pos: i, len: j - i });
      i = j;
      continue;
    }
    if (/[a-zA-Zπ]/.test(c)) {
      let j = i;
      while (j < src.length && /[a-zA-Zπ]/.test(src[j])) j++;
      const word = src.slice(i, j).toLowerCase().replace(/π/g, 'pi');
      // « π » fait 1 caractère mais « pi » 2 : on garde la position de début.
      out.push(...decompose(word, i, extra).map((t) => ({ ...t, pos: Math.min(t.pos, j - 1) })));
      i = j;
      continue;
    }
    switch (c) {
      case '+':
        op('+', i);
        break;
      case '-':
      case '−':
      case '–':
        op('-', i);
        break;
      case '*':
      case '×':
      case '·':
      case '∙':
      case '⋅':
        op('*', i);
        break;
      case '/':
      case '÷':
        op('/', i);
        break;
      case '^':
        op('^', i);
        break;
      case '²':
        op('^', i);
        out.push({ k: 'num', v: '2', n: 2, pos: i, len: 1 });
        break;
      case '³':
        op('^', i);
        out.push({ k: 'num', v: '3', n: 3, pos: i, len: 1 });
        break;
      case '√':
        out.push({ k: 'id', v: 'sqrt', pos: i, len: 1 });
        break;
      case '(':
      case '[':
      case '{':
        depth++;
        op('(', i);
        break;
      case ')':
      case ']':
      case '}':
        depth--;
        op(')', i);
        break;
      case ',':
      case ';':
        op(',', i);
        break;
      case '|':
        op('|', i);
        break;
      case '≤':
        op('<=', i);
        break;
      case '≥':
        op('>=', i);
        break;
      case '<':
      case '>':
        if (src[i + 1] === '=') {
          op(c + '=', i, 2);
          i++;
        } else op(c, i);
        break;
      case '=':
        throw new ParseError(t('Only one "=" is allowed, at the start: y = ...'), i);
      default:
        throw new ParseError(t('Unknown character: "{c}".', { c }), i);
    }
    i++;
  }
  out.push({ k: 'eof', v: '', pos: src.length, len: 0 });
  return out;
}

class Parser {
  private i = 0;
  private absDepth = 0;
  constructor(
    private toks: Tok[],
    private extra: Set<string>,
  ) {}

  private peek(): Tok {
    return this.toks[this.i];
  }
  private next(): Tok {
    return this.toks[this.i++];
  }
  private isOp(v: string): boolean {
    const t = this.peek();
    return t.k === 'op' && t.v === v;
  }
  private fail(msg: string, t = this.peek()): never {
    throw new ParseError(msg, t.pos, Math.max(1, t.len));
  }

  parse(): Node {
    if (this.peek().k === 'eof') this.fail(tr('Type a function, for example 0.5x + 1.'));
    const n = this.comparison();
    const t = this.peek();
    if (t.k !== 'eof') {
      if (t.v === ')') this.fail(tr('Extra closing parenthesis.'));
      if (t.v === '|') this.fail(tr('Extra | bar.'));
      this.fail(tr('Unexpected "{v}" here.', { v: t.v }));
    }
    return n;
  }

  private comparison(): Node {
    const a = this.additive();
    const t = this.peek();
    if (t.k === 'op' && (t.v === '<' || t.v === '>' || t.v === '<=' || t.v === '>=')) {
      this.next();
      const b = this.additive();
      return { t: 'cmp', op: t.v, a, b };
    }
    return a;
  }

  private additive(): Node {
    let a = this.term();
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.next().v as '+' | '-';
      a = { t: 'bin', op, a, b: this.term() };
    }
    return a;
  }

  private term(): Node {
    let a = this.unary();
    for (;;) {
      if (this.isOp('*') || this.isOp('/')) {
        const op = this.next().v as '*' | '/';
        a = { t: 'bin', op, a, b: this.unary() };
      } else if (this.startsImplicit(true)) {
        a = { t: 'bin', op: '*', a, b: this.power(), implicit: true };
      } else break;
    }
    return a;
  }

  private startsImplicit(allowFunctions: boolean): boolean {
    const t = this.peek();
    if (t.k === 'num') return true;
    if (t.k === 'id') return allowFunctions || !(t.v in FUNCTIONS);
    if (t.k === 'op') return t.v === '(' || (t.v === '|' && this.absDepth === 0);
    return false;
  }

  private unary(): Node {
    if (this.isOp('-')) {
      this.next();
      return { t: 'neg', a: this.unary() };
    }
    if (this.isOp('+')) {
      this.next();
      return this.unary();
    }
    return this.power();
  }

  private power(): Node {
    const base = this.primary();
    if (this.isOp('^')) {
      this.next();
      if (this.peek().k === 'eof') this.fail(tr('Missing exponent after "^".'));
      return { t: 'bin', op: '^', a: base, b: this.unary() };
    }
    return base;
  }

  private primary(): Node {
    const t = this.next();
    if (t.k === 'num') return { t: 'num', v: t.n! };
    if (t.k === 'id') {
      if (t.v === 'x') return { t: 'var' };
      if (this.extra.has(t.v)) return { t: 'ref', name: t.v };
      if (t.v in CONSTANTS) return { t: 'const', name: t.v };
      return this.call(t);
    }
    if (t.k === 'op') {
      if (t.v === '(') {
        if (this.isOp(')')) this.fail(tr('Empty parentheses.'));
        const e = this.comparison();
        if (!this.isOp(')')) this.fail(tr('Missing closing parenthesis ")".'));
        this.next();
        return e;
      }
      if (t.v === '|') {
        this.absDepth++;
        const e = this.comparison();
        if (!this.isOp('|')) this.fail(tr('Missing closing bar "|".'));
        this.next();
        this.absDepth--;
        return { t: 'call', fn: 'abs', args: [e], bars: true };
      }
      if (t.v === ')') this.fail(tr('Unexpected closing parenthesis.'), t);
    }
    if (t.k === 'eof') this.fail(tr('The formula is incomplete.'), t);
    this.fail(tr('Unexpected "{v}" here.', { v: t.v }), t);
  }

  private call(t: Tok): Node {
    const spec = FUNCTIONS[t.v];
    let args: Node[];
    if (this.isOp('(')) {
      this.next();
      args = [];
      if (!this.isOp(')')) {
        args.push(this.comparison());
        while (this.isOp(',')) {
          this.next();
          args.push(this.comparison());
        }
      }
      if (!this.isOp(')')) this.fail(tr('Missing ")" to close {f}(...).', { f: shownName(t.v) }));
      this.next();
    } else {
      // sin x, sin 2x, √x : l'argument s'étend sur le produit qui suit.
      if (this.peek().k === 'eof') this.fail(tr('Missing argument for {f}.', { f: shownName(t.v) }), t);
      let a: Node = this.isOp('-') ? (this.next(), { t: 'neg', a: this.power() }) : this.power();
      while (this.startsImplicit(false)) a = { t: 'bin', op: '*', a, b: this.power(), implicit: true };
      args = [a];
    }
    if (args.length < spec.min || args.length > spec.max) {
      const want =
        spec.min === spec.max
          ? tr(spec.min > 1 ? '{n} arguments' : '{n} argument', { n: spec.min })
          : tr('between {a} and {b} arguments', { a: spec.min, b: spec.max });
      throw new ParseError(tr('{f} expects {want}, not {n}.', { f: shownName(t.v), want, n: args.length }), t.pos, t.len);
    }
    return { t: 'call', fn: t.v, args };
  }
}

const PREFIX = /^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i;

/** Analyse une formule. Accepte « y = … », « f(x) = … » ou directement l'expression. */
export function parse(src: string, extra: string[] = []): Node {
  const m = PREFIX.exec(src);
  const start = m ? m[0].length : 0;
  const toks = tokenize(src, start, extra);
  return new Parser(toks, new Set(extra)).parse();
}
