import { describe, expect, it } from 'vitest';
import { decodeLevel, encodeLevel, LEVEL_HASH, levelLink, sanitizeLevel, solutionClears } from '../src/game/levelcode';
import { LEVELS } from '../src/game/levels';
import type { Level } from '../src/game/types';

const custom: Level = {
  id: 'custom-mjx4k2',
  name: 'Défi de Noël : la vallée',
  par: 2,
  intro: 'Passe sous le mur, puis remonte.',
  hints: ['Une bosse suffit.', 'Le sommet est en x = 8.'],
  solution: ['-0.1(x - 8)^2 + 3'],
  targets: [{ x: 4, y: 1.4 }, { x: 12, y: 1.4, r: 0.6 }],
  asteroids: [{ x: 8, y: -2, r: 1.25 }],
  walls: [{ x: 15.5, y: 3, w: 1, h: 4.333 }],
};

describe('level links', () => {
  it('give back the same level', () => {
    expect(decodeLevel(encodeLevel(custom))).toEqual(custom);
  });

  it('keep every official level intact, once copied in the editor', () => {
    for (const src of LEVELS.filter((l) => !l.boss)) {
      const lv: Level = { ...structuredClone(src), id: 'custom-copy', world: undefined, concept: undefined, lessons: undefined };
      const back = decodeLevel(encodeLevel(lv));
      // numbers are kept to the thousandth: 0.5999999999999996 comes back as 0.6
      const r3 = (o: object) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
      expect(back.targets).toEqual(lv.targets.map(r3));
      expect(back.asteroids).toEqual(lv.asteroids.map(r3));
      expect(back.walls).toEqual(lv.walls.map(r3));
      expect(back.solution).toEqual(lv.solution);
    }
  });

  it('are short enough to paste anywhere', () => {
    const link = levelLink(custom);
    expect(link.startsWith(`https://asymptote-game.pages.dev/#${LEVEL_HASH}1.`)).toBe(true);
    expect(link).toMatch(/^[\w:/.#=-]+$/);
    expect(link.length).toBeLessThan(600);
  });

  it('refuse broken codes', () => {
    const code = encodeLevel(custom);
    expect(() => decodeLevel(code.slice(0, 30))).toThrow();
    expect(() => decodeLevel(`9.${code.slice(2)}`)).toThrow();
    expect(() => decodeLevel('1.')).toThrow();
    expect(() => decodeLevel(encodeLevel({ ...custom, targets: [] }))).toThrow();
  });

  it('clean what a hand-made link could hold', () => {
    const lv = sanitizeLevel({
      id: 'daily-2026-12-25',
      name: 'x'.repeat(500),
      par: 999,
      targets: Array.from({ length: 500 }, () => ({ x: 1e9, y: -1e9, r: 1e9 })),
      asteroids: [null, 'rock', { x: 'a', y: 2, r: -4 }],
      walls: [{ x: 3, y: 0, w: 1e9, h: 0 }],
    });
    expect(lv.id.startsWith('custom-')).toBe(true);
    expect(lv.name.length).toBe(60);
    expect(lv.par).toBe(20);
    expect(lv.targets.length).toBe(40);
    expect(lv.targets[0]).toEqual({ x: 100, y: -100, r: 5 });
    expect(lv.asteroids).toEqual([{ x: 5, y: 2, r: 0.2 }]);
    expect(lv.walls).toEqual([{ x: 3, y: 0, w: 200, h: 0.1 }]);
  });
});

describe('sharing a level', () => {
  it('needs a solution that clears it', () => {
    const one: Level = { id: 'custom-a', name: 'a', par: 1, hints: [], solution: ['0.2x'], targets: [{ x: 10, y: 2 }], asteroids: [], walls: [] };
    expect(solutionClears(one)).toBe(true);
    expect(solutionClears({ ...one, solution: [] })).toBe(false);
    expect(solutionClears({ ...one, solution: ['0.5x'] })).toBe(false);
    expect(solutionClears({ ...one, solution: ['sin('] })).toBe(false);
    // a rock in the way: the same shot no longer clears it
    expect(solutionClears({ ...one, asteroids: [{ x: 5, y: 1, r: 0.8 }] })).toBe(false);
    for (const lv of LEVELS.filter((l) => !l.boss)) expect(solutionClears(lv), lv.id).toBe(true);
  });
});
