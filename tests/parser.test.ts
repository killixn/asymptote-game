import { describe, expect, it } from 'vitest';
import { compileDefinitions, parseFormula } from '../src/math/formula';

function ev(src: string, x: number): number {
  const r = parseFormula(src);
  if (!r.ok) throw r.error;
  return r.formula.fn(x);
}

function err(src: string): string {
  const r = parseFormula(src);
  if (r.ok) throw new Error(`attendu une erreur pour ${src}`);
  return r.error.message;
}

describe('parseur', () => {
  it('évalue les bases', () => {
    expect(ev('0', 3)).toBe(0);
    expect(ev('0.5x + 1', 4)).toBe(3);
    expect(ev('y = 2x', 3)).toBe(6);
    expect(ev('f(x) = x^2', 3)).toBe(9);
    expect(ev('-x^2', 3)).toBe(-9);
    expect(ev('2^-x', 1)).toBe(0.5);
    expect(ev('x^2^3', 2)).toBe(256);
    expect(ev('x²', 3)).toBe(9);
    expect(ev('.5x', 2)).toBe(1);
  });

  it('gère la multiplication implicite', () => {
    expect(ev('2x', 3)).toBe(6);
    expect(ev('3sin(x)', Math.PI / 2)).toBeCloseTo(3);
    expect(ev('(x+1)(x-1)', 3)).toBe(8);
    expect(ev('x(x+1)', 2)).toBe(6);
    expect(ev('2pi', 0)).toBeCloseTo(2 * Math.PI);
    expect(ev('xsinx', Math.PI / 2)).toBeCloseTo(Math.PI / 2);
    expect(ev('sin 2x', Math.PI / 4)).toBeCloseTo(1);
    expect(ev('2|x-5|', 3)).toBe(4);
    expect(ev('|x| - |x-1|', 3)).toBe(1);
  });

  it('connaît les fonctions', () => {
    expect(ev('sqrt(x)', 9)).toBe(3);
    expect(ev('√x', 16)).toBe(4);
    expect(ev('racine(x)', 4)).toBe(2);
    expect(ev('exp(x)', 0)).toBe(1);
    expect(ev('ln(e)', 0)).toBe(1);
    expect(ev('log(100)', 0)).toBe(2);
    expect(ev('log(8, 2)', 0)).toBeCloseTo(3);
    expect(ev('mod(7, 3)', 0)).toBe(1);
    expect(ev('mod(-1, 3)', 0)).toBe(2);
    expect(ev('max(1, x, 3)', 5)).toBe(5);
    expect(ev('if(x < 1, 10, x < 2, 20, 30)', 1.5)).toBe(20);
    expect(ev('piecewise(x < 1, 10, 30)', 1.5)).toBe(30);
    expect(ev('si(x > 0, 1, -1)', -2)).toBe(-1);
    expect(ev('arctan(1)', 0)).toBeCloseTo(Math.PI / 4);
  });

  it('renvoie NaN hors du domaine', () => {
    expect(ev('sqrt(x)', -1)).toBeNaN();
    expect(ev('ln(x)', -1)).toBeNaN();
    expect(ev('0/0', 1)).toBeNaN();
    expect(ev('1/x', 0)).toBe(Infinity);
  });

  it('explains errors in plain English', () => {
    expect(err('')).toMatch(/Type a function/);
    expect(err('0,5x')).toMatch(/dot for decimals/);
    expect(err('2x +')).toMatch(/incomplete/);
    expect(err('sin(x')).toMatch(/Missing "\)"/);
    expect(err('truc(x)')).toMatch(/Unknown name/);
    expect(err('|x')).toMatch(/bar/);
    expect(err('x)')).toMatch(/Extra/);
    expect(err('mod(x)')).toMatch(/expects 2 arguments/);
  });

  it('accepts if(cond, a, b) as well as si(…)', () => {
    const r = parseFormula('if(x < 2, 1, 3)');
    expect(r.ok && r.formula.fn(1)).toBe(1);
    expect(r.ok && r.formula.fn(5)).toBe(3);
  });

  it('produit du LaTeX', () => {
    const r = parseFormula('2x^2 + sqrt(x)/3 - |x|');
    expect(r.ok && r.formula.latex).toBe('2{x}^{2} + \\frac{\\sqrt{x}}{3} - \\left|x\\right|');
    // a number times a power of a number keeps its dot, or 4 2^x would read 42^x
    const p = parseFormula('4*2^(-x/4)');
    expect(p.ok && p.formula.latex).toBe('4 \\cdot {2}^{\\frac{-x}{4}}');
  });

  it('accepte des définitions nommées (musique)', () => {
    const refs = compileDefinitions([
      ['u', 'mod(4x, 1)'],
      ['d', 'floor(4u)'],
    ]);
    expect(refs.u(1.125)).toBeCloseTo(0.5);
    expect(refs.d(1.125)).toBe(2);
    const r = parseFormula('d + u', refs);
    expect(r.ok && r.formula.fn(1.125)).toBeCloseTo(2.5);
  });
});
