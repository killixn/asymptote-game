import { describe, expect, it } from 'vitest';
import { fillTemplate, LESSONS, lessonById, stepFormula } from '../src/game/lessons';
import { LEVELS } from '../src/game/levels';
import { parseFormula } from '../src/math/formula';

describe('lessons', () => {
  it('every step parses at its default, min and max values', () => {
    for (const l of LESSONS)
      for (const st of l.steps)
        for (const pick of ['value', 'min', 'max'] as const) {
          const vals = Object.fromEntries(st.params.map((p) => [p.name, p[pick]]));
          const srcs = [stepFormula(st, vals), ...(st.base ? [fillTemplate(st.base, vals)] : [])];
          for (const src of srcs) expect(parseFormula(src).ok, `${l.id}: ${src}`).toBe(true);
        }
  });

  it('marked points lie on the curve, method steps measure something', () => {
    for (const l of LESSONS)
      for (const st of l.steps) {
        if (st.method) expect(st.marks, `${l.id}: ${st.method}`).toBeTruthy();
        for (const pick of ['value', 'min', 'max'] as const) {
          const vals = Object.fromEntries(st.params.map((p) => [p.name, p[pick]]));
          const r = parseFormula(stepFormula(st, vals));
          if (!r.ok) throw new Error(stepFormula(st, vals));
          for (const [x, y, label] of st.points?.(vals) ?? [])
            expect(Math.abs(r.formula.fn(x) - y), `${l.id} ${label}: ${stepFormula(st, vals)} at x = ${x}`).toBeLessThan(0.08);
        }
      }
  });

  it('levels only reference existing lessons', () => {
    for (const lv of LEVELS) for (const id of lv.lessons ?? []) expect(lessonById(id), `${lv.id} -> ${id}`).toBeDefined();
  });

  it('tidies negative values', () => {
    expect(fillTemplate('|x - {h}| + {k}', { h: -2, k: -1 })).toBe('|x + 2| - 1');
    expect(fillTemplate('{a}x', { a: -0.5 })).toBe('(-0.5)x');
  });
});
