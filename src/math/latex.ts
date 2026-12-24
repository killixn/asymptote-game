// Conversion de l'arbre en LaTeX pour l'aperçu KaTeX.

import type { Node } from './parser';

const PREC = { cmp: 0, add: 1, mul: 2, neg: 3, pow: 4, atom: 5 };

function prec(n: Node): number {
  switch (n.t) {
    case 'cmp':
      return PREC.cmp;
    case 'bin':
      if (n.op === '+' || n.op === '-') return PREC.add;
      if (n.op === '*') return PREC.mul;
      if (n.op === '/') return PREC.atom; // \frac se suffit à lui-même
      return PREC.pow;
    case 'neg':
      return PREC.neg;
    case 'num':
      return n.v < 0 ? PREC.neg : PREC.atom;
    default:
      return PREC.atom;
  }
}

export function formatNumber(v: number): string {
  if (Number.isInteger(v)) return String(v);
  const s = Number(v.toPrecision(8)).toString();
  return s;
}

const paren = (s: string) => `\\left(${s}\\right)`;
const wrap = (n: Node, min: number) => (prec(n) < min ? paren(toLatex(n)) : toLatex(n));

const NAMED: Record<string, string> = {
  sin: '\\sin',
  cos: '\\cos',
  tan: '\\tan',
  cot: '\\cot',
  asin: '\\arcsin',
  acos: '\\arccos',
  atan: '\\arctan',
  sinh: '\\sinh',
  cosh: '\\cosh',
  tanh: '\\tanh',
  ln: '\\ln',
  log: '\\log',
  min: '\\min',
  max: '\\max',
};

/** True if the rendered factor starts with a digit, braces aside: "4" next to "{2}^{x}" would read 42^x. */
function startsWithDigit(s: string): boolean {
  return /^[{]*[0-9.]/.test(s);
}

export function toLatex(n: Node): string {
  switch (n.t) {
    case 'num':
      return formatNumber(n.v);
    case 'var':
      return 'x';
    case 'ref':
      return n.name;
    case 'const':
      return n.name === 'pi' ? '\\pi' : n.name === 'tau' ? '\\tau' : 'e';
    case 'neg':
      return '-' + wrap(n.a, PREC.neg);
    case 'cmp': {
      const op = { '<': '<', '>': '>', '<=': '\\le', '>=': '\\ge' }[n.op];
      return `${toLatex(n.a)} ${op} ${toLatex(n.b)}`;
    }
    case 'bin': {
      switch (n.op) {
        case '+':
          return `${toLatex(n.a)} + ${wrap(n.b, PREC.add)}`;
        case '-':
          return `${toLatex(n.a)} - ${wrap(n.b, PREC.add + 1)}`;
        case '/':
          return `\\frac{${toLatex(n.a)}}{${toLatex(n.b)}}`;
        case '^':
          return `{${wrap(n.a, PREC.atom)}}^{${toLatex(n.b)}}`;
        case '*': {
          const a = wrap(n.a, PREC.mul);
          const b = wrap(n.b, PREC.mul + 1);
          const coef = n.a.t === 'neg' ? n.a.a : n.a;
          const implicitOk =
            (coef.t === 'num' || coef.t === 'const') &&
            n.b.t !== 'num' &&
            n.b.t !== 'neg' &&
            !startsWithDigit(b);
          return implicitOk ? `${a}${b}` : `${a} \\cdot ${b}`;
        }
      }
      break;
    }
    case 'call': {
      const args = n.args.map(toLatex);
      switch (n.fn) {
        case 'abs':
          return `\\left|${args[0]}\\right|`;
        case 'sqrt':
          return `\\sqrt{${args[0]}}`;
        case 'cbrt':
          return `\\sqrt[3]{${args[0]}}`;
        case 'exp':
          return `e^{${args[0]}}`;
        case 'floor':
          return `\\left\\lfloor ${args[0]} \\right\\rfloor`;
        case 'ceil':
          return `\\left\\lceil ${args[0]} \\right\\rceil`;
        case 'log':
          return args.length === 2 ? `\\log_{${args[1]}}${paren(args[0])}` : `\\log${paren(args[0])}`;
        case 'mod':
          return `\\operatorname{mod}${paren(args.join(',\\,'))}`;
        case 'si': {
          const rows: string[] = [];
          const pairs = Math.floor(args.length / 2);
          for (let i = 0; i < pairs; i++) rows.push(`${args[2 * i + 1]} & \\text{si } ${args[2 * i]}`);
          if (args.length % 2 === 1) rows.push(`${args[args.length - 1]} & \\text{sinon}`);
          return `\\begin{cases} ${rows.join(' \\\\ ')} \\end{cases}`;
        }
      }
      const name = NAMED[n.fn] ?? `\\operatorname{${n.fn}}`;
      return `${name}${paren(args.join(',\\,'))}`;
    }
  }
  return '';
}
