import { describe, expect, it } from 'vitest';
import { SaveStore } from '../src/game/progress';

const played = () => {
  const s = new SaveStore();
  s.recordStars('w1-1', 3);
  s.recordGolf('w1-1', 4);
  s.recordBullseye('w1-1');
  s.noteFamily('line', '0.5x', 'First Shot');
  s.markLessonSeen('slope');
  s.recordClear('w1-1', 'none');
  s.recordDaily('2026-12-25', 2);
  s.unlockAchievement('golf-1');
  s.updateSettings({ speed: 1.6, autoGuides: false, music: 0.3 });
  s.saveCustom({ id: 'custom-abc', name: 'Mine', par: 1, intro: '', hints: [], solution: [], targets: [{ x: 5, y: 1 }], asteroids: [], walls: [] });
  return s;
};

describe('save data', () => {
  it('has the new settings by default', () => {
    const s = new SaveStore().settings;
    expect(s.speed).toBe(1);
    expect(s.autoGuides).toBe(true);
  });

  it('comes back whole from an exported file', () => {
    const a = played();
    const b = new SaveStore();
    b.importData(a.exportData());
    expect(b.data).toEqual(a.data);
  });

  it('refuses files that are not a save, and keeps the current one', () => {
    const s = played();
    const before = structuredClone(s.data);
    expect(() => s.importData('{"version":1}')).toThrow();
    expect(() => s.importData('not json')).toThrow();
    expect(s.data).toEqual(before);
  });

  it('cleans what an edited file could hold', () => {
    const s = new SaveStore();
    s.importData(
      JSON.stringify({
        game: 'asymptote',
        version: 1,
        stars: { a: 3, b: 9, c: 'x' },
        golf: { a: 5, b: -1 },
        bulls: ['a', 4],
        settings: { music: 7, speed: 99, traces: 'many', lang: 'de' },
        custom: [{ id: 'custom-ok', targets: [{ x: 1, y: 1 }] }, 'broken'],
      }),
    );
    expect(s.data.stars).toEqual({ a: 3 });
    expect(s.data.golf).toEqual({ a: 5 });
    expect(s.data.bulls).toEqual(['a']);
    expect(s.settings).toMatchObject({ music: 1, speed: 1, traces: 'last3' });
    expect(s.custom.map((l) => l.id)).toEqual(['custom-ok']);
  });

  it('resets the progress but keeps settings and custom levels', () => {
    const s = played();
    s.resetProgress();
    expect(s.totalStars()).toBe(0);
    expect(s.golfBest('w1-1')).toBeUndefined();
    expect(s.hasBullseye('w1-1')).toBe(false);
    expect(s.notebookEntry('line')).toBeUndefined();
    expect(s.hasAchievement('golf-1')).toBe(false);
    expect(s.solved('w1-1')).toBe(false);
    expect(s.dailyWins()).toEqual([]);
    expect(s.settings.speed).toBe(1.6);
    expect(s.custom).toHaveLength(1);
    expect(s.lessonSeen('slope')).toBe(true);
    s.resetGuides();
    expect(s.lessonSeen('slope')).toBe(false);
  });
});

describe('official daily run', () => {
  const shot = (hits: number[]) => ({ formula: 'x', hits: hits.map((index) => ({ index, bull: false })) });

  it('keeps every shot until it is won, then nothing more', () => {
    const s = new SaveStore();
    s.addDailyShot('2026-12-25', shot([]));
    s.addDailyShot('2026-12-25', shot([0, 1]));
    expect(s.dailyRun('2026-12-25')?.shots.length).toBe(2);
    s.finishDaily('2026-12-25');
    s.addDailyShot('2026-12-25', shot([0]));
    expect(s.dailyRun('2026-12-25')).toMatchObject({ won: true, shots: [shot([]), shot([0, 1])] });
    expect(s.dailyWins()).toEqual(['2026-12-25']);
  });

  it('starts again on a new day', () => {
    const s = new SaveStore();
    s.addDailyShot('2026-12-25', shot([0]));
    expect(s.dailyRun('2026-12-26')).toBeUndefined();
    s.addDailyShot('2026-12-26', shot([]));
    expect(s.dailyRun('2026-12-26')?.shots.length).toBe(1);
    expect(s.dailyRun('2026-12-25')).toBeUndefined();
  });

  it('survives a backup, and a broken one is dropped', () => {
    const s = new SaveStore();
    s.addDailyShot('2026-12-25', shot([1]));
    const t = new SaveStore();
    t.importData(s.exportData());
    expect(t.dailyRun('2026-12-25')?.shots).toEqual([shot([1])]);
    const bad = JSON.parse(s.exportData());
    bad.dailyRun = { date: 'tomorrow', shots: 3 };
    t.importData(JSON.stringify(bad));
    expect(t.data.dailyRun).toBeUndefined();
  });
});
