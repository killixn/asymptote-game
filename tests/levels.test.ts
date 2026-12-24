import { levelShortcuts } from '../src/game/shortcuts';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/game/levels';
import { simulateShot } from '../src/game/simulate';
import { afterShot, bossStart, stageGeometry, totalTargets } from '../src/game/boss';
import type { Level } from '../src/game/types';
import { mustCompile } from '../src/math/formula';

/** Plays a level turn by turn (moving objects and boss phases); returns the shots that did not move the fight forward. */
function runBoss(lv: Level): { won: boolean; log: string[] } {
  let st = bossStart();
  const log: string[] = [];
  for (const src of lv.solution ?? []) {
    const r = simulateShot(mustCompile(src), stageGeometry(lv, st), { destroyed: st.destroyed });
    const step = afterShot(lv, st, r.destroyed);
    log.push(`phase ${st.phase + 1} turn ${st.turn}: ${src} -> hit [${r.destroyed}] end ${r.end.reason} (${r.end.x.toFixed(2)}, ${r.end.y.toFixed(2)})`);
    if (step.won) return { won: true, log };
    st = step.state;
  }
  return { won: false, log };
}

describe('niveaux officiels', () => {
  it('ont des identifiants uniques', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
  });

  for (const lv of LEVELS) {
    it(`${lv.id} « ${lv.name} » est résolu par sa solution en ${lv.par} tir(s)`, () => {
      expect(lv.solution?.length ?? 0).toBeLessThanOrEqual(lv.par);
      // everything is turn-based: boss phases and moving objects step between shots
      const { won, log } = runBoss(lv);
      expect(won, log.join('\n')).toBe(true);
      if (lv.boss) expect(totalTargets(lv)).toBeGreaterThan(1);
    });
  }
});

describe('moteur de tir', () => {
  const empty: Level = {
    id: 't',
    name: 't',
    par: 1,
    hints: [],
    targets: [],
    asteroids: [],
    walls: [],
  };

  it('refuse de tirer si f(0) est indéfini', () => {
    expect(simulateShot(mustCompile('1/x'), empty).ok).toBe(false);
    expect(simulateShot(mustCompile('ln(x)'), empty).ok).toBe(false);
  });

  it('explose sur un point non défini', () => {
    const r = simulateShot(mustCompile('sqrt(4 - x)'), empty);
    expect(r.end.reason).toBe('undefined');
    expect(r.end.u).toBeCloseTo(4, 2);
  });

  it('explose sur une discontinuité', () => {
    const r = simulateShot(mustCompile('floor(x)'), empty);
    expect(r.end.reason).toBe('jump');
    expect(r.end.u).toBeCloseTo(1, 3);
  });

  it('sort de la carte sur une asymptote', () => {
    const r = simulateShot(mustCompile('1/(x - 4)'), empty);
    expect(r.end.reason).toBe('out');
  });

  it('suit la courbe au bon endroit', () => {
    const r = simulateShot(mustCompile('0.5x'), empty);
    const i = r.xs.findIndex((x) => x > 10);
    expect(r.ys[i]).toBeCloseTo(r.xs[i] * 0.5, 5);
  });

});

describe('hints', () => {
  it('every campaign level has three real hints, never the solution', () => {
    for (const lv of LEVELS) {
      expect(lv.hints.length, lv.id).toBe(3);
      for (const hint of lv.hints) {
        for (const sol of lv.solution ?? []) {
          expect(hint.includes(`y = ${sol}`), `${lv.id} gives away ${sol}`).toBe(false);
          if (sol.length > 4) expect(hint.includes(sol), `${lv.id} gives away ${sol}`).toBe(false);
        }
      }
    }
  });
});

describe('level design', () => {
  it('no level can be won with a simpler family than the one it teaches', () => {
    for (const lv of LEVELS) expect(levelShortcuts(lv, 1, 1), lv.id).toEqual([]);
  }, 60_000);
});
