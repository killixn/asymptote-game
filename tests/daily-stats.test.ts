import { describe, expect, it } from 'vitest';
import { currentStreak, dailyStats, longestStreak } from '../src/game/daily-stats';

describe('daily statistics', () => {
  it('finds the longest run of days in a row', () => {
    expect(longestStreak([])).toBe(0);
    expect(longestStreak(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-03'])).toBe(3);
    expect(longestStreak(['2027-03-27', '2027-03-28', '2027-03-29'])).toBe(3); // daylight saving
  });

  it('keeps the current run alive until today is over', () => {
    const won = ['2026-12-27', '2026-12-28', '2026-12-29'];
    expect(currentStreak(won, '2026-12-29')).toBe(3);
    expect(currentStreak(won, '2026-12-30')).toBe(3); // today not played yet
    expect(currentStreak(won, '2026-12-31')).toBe(0); // a day missed
    expect(currentStreak([], '2026-12-31')).toBe(0);
  });

  it('counts the challenges by the shots they took, 6 and more together', () => {
    const s = dailyStats({ '2026-12-25': 1, '2026-12-26': 3, '2026-12-27': 3, '2026-12-29': 9, '2026-12-30': 6 }, '2026-12-30');
    expect(s).toEqual({ won: 5, streak: 2, best: 3, shots: [1, 0, 2, 0, 0, 2] });
  });
});
