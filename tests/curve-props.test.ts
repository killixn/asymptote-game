import { describe, expect, it } from 'vitest';
import { curveProps } from '../src/game/curve-props';

describe('properties of the curve being typed', () => {
  it('reads the period and amplitude of a wave', () => {
    const p = curveProps((x) => 2 * Math.sin(x) + 1);
    expect(p?.kind).toBe('wave');
    if (p?.kind !== 'wave') return;
    expect(p.period).toBeCloseTo(2 * Math.PI, 1);
    expect(p.amplitude).toBeCloseTo(2, 2);
  });

  it('gives no amplitude when the wave fades', () => {
    const p = curveProps((x) => 4 * Math.exp(-0.15 * x) * Math.sin(2 * x));
    expect(p?.kind).toBe('wave');
    if (p?.kind === 'wave') expect(p.amplitude).toBeNull();
  });

  it('finds the peak of a parabola and the low point of a V', () => {
    const p = curveProps((x) => -((x - 3) ** 2) + 4);
    expect(p).toEqual({ kind: 'extrema', points: [expect.objectContaining({ max: true })] });
    if (p?.kind === 'extrema') {
      expect(p.points[0].x).toBeCloseTo(3, 4);
      expect(p.points[0].y).toBeCloseTo(4, 4);
    }
    const v = curveProps((x) => Math.abs(x - 6) - 2);
    if (v?.kind !== 'extrema') throw new Error('no low point');
    expect(v.points[0].max).toBe(false);
    expect(v.points[0].x).toBeCloseTo(6, 3);
  });

  it('lists where a curve crosses the axis, not through an asymptote', () => {
    const p = curveProps((x) => 0.5 * x - 3);
    expect(p?.kind).toBe('zeros');
    if (p?.kind === 'zeros') expect(p.xs[0]).toBeCloseTo(6, 6);
    expect(curveProps((x) => 1 / (x - 3))).toBeNull();
  });

  it('says nothing about a plain line through the cannon or a constant', () => {
    expect(curveProps((x) => 0.4 * x)).toBeNull();
    expect(curveProps(() => 2)).toBeNull();
    // the steps of floor are neither peaks nor a run of zeros
    const steps = curveProps((x) => Math.floor(x / 4) - 2);
    expect(steps?.kind).toBe('zeros');
    if (steps?.kind === 'zeros') expect(steps.xs).toHaveLength(1);
  });
});
