import { afterEach, describe, expect, it } from 'vitest';
import { dailyNumber, dailyShareText } from '../src/game/share';
import { setLang } from '../src/i18n';

afterEach(() => setLang('en'));

const all = (bull: boolean) => ({ hits: [0, 1, 2].map((index) => ({ index, bull })) });

describe('daily share text', () => {
  const base = { date: '2026-12-27', par: 1, targetXs: [12, 4, 8] };

  it('numbers the days from the first shared one', () => {
    expect(dailyNumber('2026-12-25')).toBe(1);
    expect(dailyNumber('2027-01-01')).toBe(8);
    expect(dailyNumber('2027-03-29')).toBe(95); // across a daylight saving change
  });

  it('is short: the score, one line per shot, one sentence and the link', () => {
    const text = dailyShareText({
      ...base,
      shots: [{ hits: [{ index: 1, bull: true }] }, { hits: [] }, { hits: [{ index: 0, bull: false }, { index: 2, bull: true }] }],
    });
    expect(text.split('\n')).toEqual([
      'Asymptote daily #3: 3 shots',
      '',
      '\u{1F3AF}\u26AA\u26AA',
      '\u26AA\u26AA\u26AA',
      '\u26AA\u{1F3AF}\u{1F534}',
      '',
      'Type a function, the bullet follows its curve. Can you do it in one shot?',
      'https://asymptote-game.pages.dev/#daily',
    ]);
  });

  it('dares the reader after a perfect run', () => {
    const text = dailyShareText({ ...base, shots: [all(false)] });
    expect(text.startsWith('Asymptote daily #3: 1 shot\n')).toBe(true);
    expect(text).toContain('Can you match it?');
  });

  it('uses no rare symbol and never a formula', () => {
    const text = dailyShareText({ ...base, shots: [{ hits: [] }, all(true)] });
    expect(text).not.toMatch(/[★☆]/);
    expect(text).not.toMatch(/y =|\^|sin|exp/);
  });

  it('shows a run of days from the second one', () => {
    expect(dailyShareText({ ...base, shots: [all(false)], streak: 1 }).split('\n')[0]).toBe('Asymptote daily #3: 1 shot');
    expect(dailyShareText({ ...base, shots: [all(false)], streak: 5 }).split('\n')[0]).toBe('Asymptote daily #3: 1 shot · streak 5');
    expect(dailyShareText({ ...base, shots: [all(false)], streak: 5, difficulty: 'expert' }).split('\n')[0]).toBe('Asymptote daily #3: 1 shot · expert · streak 5');
    setLang('fr');
    expect(dailyShareText({ ...base, shots: [all(false)], streak: 5 }).split('\n')[0]).toBe('Asymptote, défi #3 : 1 tir · série 5');
  });

  it('keeps long runs short', () => {
    const shots = Array.from({ length: 14 }, (_, i) => (i === 13 ? all(false) : { hits: [] }));
    const lines = dailyShareText({ ...base, shots }).split('\n');
    expect(lines).toContain('(+13 shots without a hit)');
    expect(lines.filter((l) => /^[⚪\u{1F534}\u{1F3AF}]+$/u.test(l))).toHaveLength(1);
  });

  it('is written in French', () => {
    setLang('fr');
    const lines = dailyShareText({ ...base, shots: [{ hits: [] }, all(true)] }).split('\n');
    expect(lines[0]).toBe('Asymptote, défi #3 : 2 tirs');
    expect(lines.at(-2)).toBe('Tape une fonction, la balle suit sa courbe. Sauras-tu le faire en un seul tir ?');
  });
});
