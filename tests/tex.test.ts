import { describe, expect, it } from 'vitest';
import { parseFormula } from '../src/math/formula';
import { texToText } from '../src/ui/tex';

describe('formulas before KaTeX has loaded', () => {
  const text = (src: string) => {
    const r = parseFormula(src);
    if (!r.ok) throw new Error(src);
    return texToText(`y = ${r.formula.latex}`);
  };
  it('reads as plain text', () => {
    expect(text('0.5x + 1')).toBe('y = 0.5x + 1');
    expect(text('1.5|x - 8| - 6')).toBe('y = 1.5|x - 8| - 6');
    expect(text('1.2sqrt(x)')).toBe('y = 1.2√x');
    expect(text('3 - 6/(x + 1)')).toBe('y = 3 - 6/(x + 1)');
    expect(text('min(0.5x, 3)')).toBe('y = min(0.5x, 3)');
    expect(text('-(x - 6)^2/8 + 4')).toBe('y = (-(x - 6)²)/8 + 4');
    expect(text('4exp(-((x - 12)/4)^2)')).toBe('y = 4e^(-((x - 12)/4)²)');
  });
});
