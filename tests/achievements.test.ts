import { afterEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, achName, achText, CATEGORIES, longestStreak, onUnlock, progressOf, runAchievements, unlockEarned, type RunReport } from '../src/game/achievements';
import { LEVELS } from '../src/game/levels';
import { SaveStore } from '../src/game/progress';
import { simulateShot } from '../src/game/simulate';
import { setLang } from '../src/i18n';
import { mustCompile } from '../src/math/formula';

const run = (r: Partial<RunReport>): RunReport => ({
  levelId: 'w1-1',
  golf: false,
  test: false,
  custom: false,
  boss: false,
  formulas: ['0.5x + 1'],
  shots: 1,
  families: [[]],
  destroyed: [2],
  chars: 6,
  par: 6,
  hour: 15,
  ...r,
});

describe('achievements', () => {
  afterEach(() => {
    setLang('en');
  });

  it('have unique ids, a category, and a French name and text', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) expect(CATEGORIES.some((c) => c.id === a.category), a.id).toBe(true);
    // something for everyone: easy one-step goals and long ones, and a few secrets
    expect(ACHIEVEMENTS.filter((a) => a.hidden).length).toBeGreaterThanOrEqual(4);
    expect(ACHIEVEMENTS.filter((a) => (a.goal ?? 1) >= 20).length).toBeGreaterThanOrEqual(3);
    const en = ACHIEVEMENTS.map((a) => [achName(a), achText(a)]);
    setLang('fr');
    ACHIEVEMENTS.forEach((a, i) => {
      expect(achName(a), a.id).not.toMatch(/[{}]/);
      expect(achText(a), a.id).not.toBe(en[i][1]);
    });
    expect(achText(ACHIEVEMENTS.find((a) => a.id === 'h-tanh')!)).toContain('Doublement');
  });

  it('count only levels cleared without the solution', () => {
    const s = new SaveStore();
    s.recordStars('w1-1', 3);
    s.recordClear('w1-1', 'solution');
    const first = ACHIEVEMENTS.find((a) => a.id === 'first-clear')!;
    expect(progressOf(first, s).done).toBe(false);
    s.recordClear('w1-1', 'hints');
    expect(progressOf(first, s).done).toBe(true);
    expect(s.clean('w1-1')).toBe(false);
    s.recordClear('w1-1', 'none');
    expect(s.clean('w1-1')).toBe(true);
  });

  it('unlock once, and tell the popup', () => {
    const s = new SaveStore();
    s.recordClear('w1-1', 'none');
    const seen: string[] = [];
    onUnlock((list) => seen.push(...list.map((a) => a.id)));
    const fresh = unlockEarned(s, ['golf-1']).map((a) => a.id);
    expect(seen).toEqual(fresh);
    expect(fresh).toContain('first-clear');
    expect(fresh).toContain('golf-1');
    expect(unlockEarned(s, ['golf-1'])).toEqual([]);
    expect(s.hasAchievement('golf-1')).toBe(true);
  });

  it('are earned by what happens in a run', () => {
    expect(runAchievements(run({}))).toEqual([]);
    expect(runAchievements(run({ golf: true, chars: 5 }))).toEqual(['golf-1', 'golf-under']);
    expect(runAchievements(run({ golf: true, chars: 6 }))).toEqual(['golf-1']);
    expect(runAchievements(run({ destroyed: [1, 5] }))).toContain('multi-5');
    expect(runAchievements(run({ boss: true, destroyed: [1, 2] }))).toContain('flawless');
    expect(runAchievements(run({ boss: true, destroyed: [0, 3] }))).not.toContain('flawless');
    expect(runAchievements(run({ levelId: 'daily-2026-12-25' }))).toContain('daily-one');
    // a shot fired before leaving and coming back counts
    expect(runAchievements(run({ levelId: 'daily-2026-12-25', shots: 2 }))).not.toContain('daily-one');
    expect(runAchievements(run({ hour: 2 }))).toContain('h-night');
    expect(runAchievements(run({ shots: 21 }))).toContain('h-stubborn');
    expect(runAchievements(run({ test: true }))).toEqual(['editor-test']);
    const tanh = run({ levelId: 'w4-1', formulas: ['5.5tanh(0.35(x - 19)) + 3'], families: [['hyper']] });
    expect(runAchievements(tanh)).toContain('h-tanh');
    expect(runAchievements({ ...tanh, formulas: ['tanh(x) + exp(x)'], families: [['hyper', 'exp']] })).not.toContain('h-tanh');
  });

  it('the hidden tanh one can really be done', () => {
    const lv = LEVELS.find((l) => l.id === 'w4-1')!;
    const r = simulateShot(mustCompile('5.5tanh(0.35(x - 19)) + 3'), lv);
    expect(r.destroyed.length).toBe(lv.targets.length);
  });

  it('measure daily streaks across months', () => {
    expect(longestStreak([])).toBe(0);
    expect(longestStreak(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-03'])).toBe(3);
    expect(longestStreak(['2027-03-27', '2027-03-28', '2027-03-29'])).toBe(3);
  });
});
