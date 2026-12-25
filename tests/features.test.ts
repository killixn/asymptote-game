import { describe, expect, it } from 'vitest';
import { dailyAnswer, dailyDifficulty, dailyLevel } from '../src/game/daily';
import { familiesOf } from '../src/game/notebook';
import { golfChars, SaveStore } from '../src/game/progress';
import { LEVELS } from '../src/game/levels';
import { levelShortcuts, simplerThanSolution, type FamilyId } from '../src/game/shortcuts';
import { simulateShot } from '../src/game/simulate';
import { emptyGeometry } from '../src/game/types';
import { mustCompile, parseFormula } from '../src/math/formula';

describe('daily challenge', () => {
  it('is the same all day, solvable in one shot, and only with its own shape', () => {
    // building a day takes a while (simpler shapes are searched for): one day in nine over a year
    const start = new Date(2027, 0, 1);
    const shapes = new Set<string>();
    for (let d = 0; d < 365; d += 9) {
      const day = new Date(start.getTime() + d * 86400000);
      const shown = dailyLevel(day);
      expect(dailyLevel(day)).toEqual(shown);
      // the game never shows the answer: the level does not carry it
      expect(shown.solution).toBeUndefined();
      const lv = { ...shown, solution: [dailyAnswer(day)] };
      const r = simulateShot(mustCompile(lv.solution[0]), lv);
      expect(r.destroyed.length, `${lv.id}: y = ${lv.solution[0]}`).toBe(lv.targets.length);
      expect(lv.targets.length).toBeGreaterThanOrEqual(3);
      expect(lv.targets.every((t) => Number.isInteger(t.x)), lv.id).toBe(true);
      expect(lv.difficulty, lv.id).toBe(dailyDifficulty(day));
      const simpler = lv.difficulty! > 1 ? SIMPLE : simplerThan(lv.solution[0]);
      expect(levelShortcuts(lv, 1, 1, simpler), `${lv.id}: y = ${lv.solution[0]}`).toEqual([]);
      // a challenge, not a lesson: nothing to read but the briefing
      expect(lv.hints).toEqual([]);
      expect(lv.noHelp).toBe(true);
      shapes.add(lv.solution[0].match(/\|sin|exp.*cos|\^\(x.*sin|sin.*sin|x sin|x cos|2\^.*cos|exp|2\^|\^3|min|max|sin|cos|sqrt|\||\^2/)?.[0] ?? 'line');
    }
    expect(shapes.size).toBeGreaterThanOrEqual(12);
  }, 180_000);

  it('gets harder through the week, from a warm-up on Monday to Sunday', () => {
    const week = Array.from({ length: 7 }, (_, i) => dailyLevel(new Date(2027, 1, 1 + i)));
    expect(week.map((lv) => lv.difficulty)).toEqual([1, 2, 2, 3, 3, 4, 5]);
    // more targets, smaller ones, and gates
    expect(week[0].targets.length).toBe(4);
    expect(week[6].targets.length).toBe(6);
    expect(week[6].targets.every((t) => t.r! < 0.45)).toBe(true);
    expect(week[6].walls.length).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it('keeps the levels of the days before the weekly challenges', () => {
    expect(dailyDifficulty(new Date(2026, 11, 27))).toBeUndefined();
    expect(dailyAnswer(new Date(2026, 11, 25))).toBe('3.1sin(2pi x/8)');
    expect(dailyAnswer(new Date(2026, 11, 26))).toBe('-0.34x + 2.4');
    expect(dailyAnswer(new Date(2026, 11, 27))).toBe('0.2x - 1.8');
  });
});

const SIMPLE: FamilyId[] = ['constant', 'line', 'parabola', 'v', 'sqrt', 'wave'];

/** The shapes a Monday answer must not be replaceable with. */
function simplerThan(src: string): FamilyId[] {
  if (src.includes('min') || src.includes('max')) return SIMPLE;
  if (src.includes('sin') || src.includes('cos') || src.includes('sqrt')) return ['constant', 'line', 'parabola', 'v'];
  if (src.includes('|')) return ['constant', 'line', 'parabola'];
  if (src.includes('^2')) return ['constant', 'line'];
  return ['constant', 'originLine'];
}

describe('precision', () => {
  it('measures how close the bullet passes to the centre', () => {
    const g = emptyGeometry();
    g.targets.push({ x: 10, y: 0 }, { x: 15, y: 0.3 });
    const r = simulateShot(mustCompile('0'), g);
    const p = r.events.filter((e) => e.kind === 'target').map((e) => e.precision!);
    expect(p[0]).toBeLessThan(0.05);
    expect(p[1]).toBeCloseTo(0.3 / 0.45, 1);
  });
});

describe('notebook', () => {
  const fam = (s: string) => {
    const r = parseFormula(s);
    if (!r.ok) throw new Error(s);
    return familiesOf(r.formula.node).sort();
  };
  it('recognises families', () => {
    expect(fam('0.5x + 1')).toEqual(['line']);
    expect(fam('-0.1(x-8)^2 + 4')).toEqual(['power']);
    expect(fam('|x - 6|')).toEqual(['abs']);
    expect(fam('2sin(x/2)')).toEqual(['sin']);
    expect(fam('min(0.5x, 3)')).toEqual(['minmax']);
    expect(fam('if(x < 6, 0, x - 6)')).toEqual(['if']);
    expect(fam('0.3x*sin(x)')).toEqual(['power', 'sin']);
    expect(fam('3')).toEqual([]);
  });
});

describe('golf', () => {
  it('counts characters without spaces', () => {
    expect(golfChars('-0.1x(x - 16)')).toBe(11);
    expect(golfChars('y = 0.5x')).toBe(4);
  });
});

describe('turn-based bosses', async () => {
  const { LEVELS } = await import('../src/game/levels');
  const { afterShot, bossCentre, bossStart, stageGeometry, totalTargets } = await import('../src/game/boss');
  const sentinel = LEVELS.find((l) => l.id === 'w1-boss')!;

  it('moves only between shots, to the announced spot', () => {
    let st = bossStart();
    expect(bossCentre(sentinel, st)).toEqual([16, 0.5]);
    const next = stageGeometry(sentinel, st, 1);
    st = afterShot(sentinel, st, [0]).state;
    expect(bossCentre(sentinel, st)).toEqual([14, 0.5]);
    expect(stageGeometry(sentinel, st).targets).toEqual(next.targets);
    expect(st.destroyed).toEqual([0]);
  });

  it('regrows weak points unless one shot gets them all, then wins', () => {
    let st = { phase: 1, turn: 0, destroyed: [] as number[] };
    const partial = afterShot(sentinel, st, [0]);
    expect(partial.regrew).toBe(true);
    expect(partial.state.destroyed).toEqual([]);
    st = partial.state;
    expect(afterShot(sentinel, st, [0, 1]).won).toBe(true);
  });

  it('clearing a phase changes the arena', () => {
    const warden = LEVELS.find((l) => l.id === 'w2-boss')!;
    const a = stageGeometry(warden, bossStart());
    const step = afterShot(warden, bossStart(), [0]);
    expect(step.cleared).toBe(true);
    const b = stageGeometry(warden, step.state);
    expect(b.walls).not.toEqual(a.walls);
    expect(totalTargets(warden)).toBe(3);
  });
});

describe('unlocking', () => {
  it('opens the first level of every world, the rest one at a time', () => {
    const save = new SaveStore();
    for (const [i, lv] of LEVELS.entries()) {
      const first = i === 0 || LEVELS[i - 1].world !== lv.world;
      expect(save.isUnlocked(lv.id), lv.id).toBe(first);
    }
  });
});

describe('editor shortcut search', () => {
  it('looks for the shapes simpler than the solution', () => {
    expect(simplerThanSolution(['0.5x + 1'])).toEqual(['constant']);
    expect(simplerThanSolution(['-0.1(x - 8)^2 + 4'])).toEqual(['constant', 'originLine', 'line']);
    expect(simplerThanSolution(['2sin(x/2)'])).toEqual(['constant', 'originLine', 'line', 'parabola', 'v', 'sqrt']);
    expect(simplerThanSolution(['3tanh(x - 8)'])).toContain('wave');
    // the hardest shot of the solution counts
    expect(simplerThanSolution(['x', '|x - 6|'])).toEqual(['constant', 'originLine', 'line', 'parabola']);
  });

  it('finds a constant that clears a one-target level', () => {
    const lv = { id: 'custom-t', name: 't', par: 1, hints: [], solution: ['0.2x'], targets: [{ x: 10, y: 2 }], asteroids: [], walls: [] };
    expect(levelShortcuts(lv, 2, 1, simplerThanSolution(lv.solution)).length).toBe(1);
  });
});
