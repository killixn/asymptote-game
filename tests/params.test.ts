import { describe, expect, it } from 'vitest';
import { Params } from '../src/ui/params';

describe('parameters', () => {
  it('turns free letters into sliders and uses their values', () => {
    const p = new Params(() => {});
    const r = p.parse('-a(x - h)^2 + k');
    expect(r.ok).toBe(true);
    expect(p.used).toEqual(['a', 'h', 'k']);
    p.values.a = 0.1;
    p.values.h = 8;
    p.values.k = 6;
    if (r.ok) expect(r.formula.fn(8)).toBeCloseTo(6);
    expect(p.describe()).toBe('a = 0.1, h = 8, k = 6');
  });

  it('splits "ax" and keeps known names', () => {
    const p = new Params(() => {});
    const r = p.parse('ax + sin(bx)');
    expect(r.ok).toBe(true);
    expect(p.used).toEqual(['a', 'b']);
    expect(p.parse('sqrt(x) + abs(x) + pi').ok).toBe(true);
    expect(p.used).toEqual([]);
  });

  it('still rejects unknown letters', () => {
    const p = new Params(() => {});
    expect(p.parse('z + 1').ok).toBe(false);
  });
});
