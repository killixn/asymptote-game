// Function notebook: each family of functions (line, parabola, sine...) is
// added the first time a shot using it destroys a target, with that formula.

import type { Node } from '../math/formula';

export interface Family {
  id: string;
  name: string;
  /** What it does, in one sentence. */
  text: string;
  /** Example formula, shown before the family is found. */
  example: string;
}

export const FAMILIES: Family[] = [
  { id: 'line', name: 'Straight line', text: 'y = a*x + b: a is the slope, b where it starts.', example: '0.5x + 1' },
  { id: 'power', name: 'Parabola and powers', text: 'x^2 makes a U; with a minus sign, a hill.', example: '-0.1(x - 8)^2 + 4' },
  { id: 'abs', name: 'Absolute value', text: '|x| makes a V with its tip at 0.', example: '|x - 6| - 2' },
  { id: 'sqrt', name: 'Square root', text: 'Rises fast, then slower and slower. Undefined below 0.', example: '1.5sqrt(x)' },
  { id: 'sin', name: 'Sine', text: 'A wave between -1 and 1, one full wave every 2pi.', example: '2sin(x/2)' },
  { id: 'cos', name: 'Cosine', text: 'The same wave as sine, but starting at its top.', example: '3cos(x/2)' },
  { id: 'tan', name: 'Tangent', text: 'Shoots off to infinity every pi: a bullet will explode there.', example: '0.5tan(x/8)' },
  { id: 'exp', name: 'Exponential', text: 'Almost flat, then takes off all at once.', example: 'exp(x - 15)' },
  { id: 'log', name: 'Logarithm', text: 'The opposite of exp: fast at first, then very slow.', example: 'ln(x + 1)' },
  { id: 'minmax', name: 'min and max', text: 'Keeps the lower or higher of two curves: bends without a jump.', example: 'min(0.5x, 3)' },
  { id: 'if', name: 'Pieces with if', text: 'if(condition, A, B): one curve before, another after.', example: 'if(x < 6, 0, x - 6)' },
  { id: 'steps', name: 'Steps and rounding', text: 'floor, round, mod: stairs and saw teeth (careful, they jump).', example: 'mod(x, 4)' },
  { id: 'hyper', name: 'Hyperbolic', text: 'sinh, cosh, tanh: tanh is a smooth S that levels off.', example: '3tanh(x - 8)' },
];

const BY_FN: Record<string, string> = {
  sin: 'sin',
  asin: 'sin',
  cos: 'cos',
  acos: 'cos',
  tan: 'tan',
  cot: 'tan',
  atan: 'tan',
  exp: 'exp',
  ln: 'log',
  log: 'log',
  sqrt: 'sqrt',
  cbrt: 'sqrt',
  abs: 'abs',
  min: 'minmax',
  max: 'minmax',
  si: 'if',
  sign: 'if',
  floor: 'steps',
  ceil: 'steps',
  round: 'steps',
  frac: 'steps',
  mod: 'steps',
  sinh: 'hyper',
  cosh: 'hyper',
  tanh: 'hyper',
};

/** The families a formula uses. A formula with none of them is a straight line. */
export function familiesOf(node: Node): string[] {
  const out = new Set<string>();
  let hasX = false;
  const walk = (n: Node): void => {
    switch (n.t) {
      case 'var':
        hasX = true;
        break;
      case 'neg':
        walk(n.a);
        break;
      case 'cmp':
        out.add('if');
        walk(n.a);
        walk(n.b);
        break;
      case 'bin':
        // a variable exponent (2^x) is an exponential, a variable base (x^2) a power
        if (n.op === '^') out.add(hasVar(n.b) ? 'exp' : 'power');
        // x * x, or x in a denominator, is not a line either
        if ((n.op === '*' || n.op === '/') && hasVar(n.a) && hasVar(n.b)) out.add('power');
        if (n.op === '/' && hasVar(n.b)) out.add('power');
        walk(n.a);
        walk(n.b);
        break;
      case 'call': {
        const fam = BY_FN[n.fn];
        if (fam) out.add(fam);
        if (n.bars) out.add('abs');
        n.args.forEach(walk);
        break;
      }
      default:
    }
  };
  walk(node);
  if (out.size === 0 && hasX) out.add('line');
  return [...out];
}

function hasVar(n: Node): boolean {
  switch (n.t) {
    case 'var':
      return true;
    case 'neg':
      return hasVar(n.a);
    case 'bin':
    case 'cmp':
      return hasVar(n.a) || hasVar(n.b);
    case 'call':
      return n.args.some(hasVar);
    default:
      return false;
  }
}
