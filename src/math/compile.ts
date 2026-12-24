// Transforme l'arbre syntaxique en fonction JavaScript (fermetures imbriquées).
// Aucune évaluation de code : rapide et sûr. Les valeurs non définies donnent NaN.

import { CONSTANTS, type Node } from './parser';

export type Fn = (x: number) => number;

const mod = (a: number, b: number) => a - b * Math.floor(a / b);
const truthy = (c: number) => c !== 0 && !Number.isNaN(c);

const UNARY: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  cot: (v) => 1 / Math.tan(v),
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  ln: Math.log,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  frac: (v) => v - Math.floor(v),
};

export function compile(node: Node, refs: Record<string, Fn> = {}): Fn {
  switch (node.t) {
    case 'num': {
      const v = node.v;
      return () => v;
    }
    case 'var':
      return (x) => x;
    case 'const': {
      const v = CONSTANTS[node.name];
      return () => v;
    }
    case 'ref': {
      const f = refs[node.name];
      if (!f) throw new Error(`Unknown reference: ${node.name}`);
      return f;
    }
    case 'neg': {
      const a = compile(node.a, refs);
      return (x) => -a(x);
    }
    case 'bin': {
      const a = compile(node.a, refs);
      const b = compile(node.b, refs);
      switch (node.op) {
        case '+':
          return (x) => a(x) + b(x);
        case '-':
          return (x) => a(x) - b(x);
        case '*':
          return (x) => a(x) * b(x);
        case '/':
          return (x) => a(x) / b(x);
        case '^':
          return (x) => Math.pow(a(x), b(x));
      }
      break;
    }
    case 'cmp': {
      const a = compile(node.a, refs);
      const b = compile(node.b, refs);
      const test: (p: number, q: number) => boolean =
        node.op === '<'
          ? (p, q) => p < q
          : node.op === '>'
            ? (p, q) => p > q
            : node.op === '<='
              ? (p, q) => p <= q
              : (p, q) => p >= q;
      return (x) => {
        const p = a(x);
        const q = b(x);
        if (Number.isNaN(p) || Number.isNaN(q)) return NaN;
        return test(p, q) ? 1 : 0;
      };
    }
    case 'call': {
      const args = node.args.map((n) => compile(n, refs));
      const name = node.fn;
      const u = UNARY[name];
      if (u) {
        const a = args[0];
        return (x) => u(a(x));
      }
      switch (name) {
        case 'log':
          if (args.length === 2) {
            const [a, base] = args;
            return (x) => Math.log(a(x)) / Math.log(base(x));
          }
          return ((a) => (x: number) => Math.log10(a(x)))(args[0]);
        case 'min':
          return (x) => Math.min(...args.map((f) => f(x)));
        case 'max':
          return (x) => Math.max(...args.map((f) => f(x)));
        case 'mod': {
          const [a, b] = args;
          return (x) => mod(a(x), b(x));
        }
        case 'si': {
          const pairs = Math.floor(args.length / 2);
          const fallback = args.length % 2 === 1 ? args[args.length - 1] : null;
          return (x) => {
            for (let i = 0; i < pairs; i++) {
              if (truthy(args[2 * i](x))) return args[2 * i + 1](x);
            }
            return fallback ? fallback(x) : NaN;
          };
        }
      }
      throw new Error(`Unknown function: ${name}`);
    }
  }
  throw new Error('Unknown node');
}

/** Mémorise la dernière valeur : une définition utilisée plusieurs fois n'est calculée qu'une fois par x. */
export function memo(f: Fn): Fn {
  let lastX = NaN;
  let lastV = NaN;
  return (x) => {
    if (x === lastX) return lastV;
    lastX = x;
    lastV = f(x);
    return lastV;
  };
}
