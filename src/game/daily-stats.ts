// Statistics of the daily challenges won, as the daily word games show them:
// how many, the current and best runs of days in a row, and how many shots
// each one took. Everything comes from the save: there is no server.

/** Day number of a date "2026-12-25", to count days in a row (UTC: no daylight saving step). */
const dayOf = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;

/** Longest run of consecutive days won, among the dates "2026-12-25"... */
export function longestStreak(dates: string[]): number {
  const days = [...new Set(dates)].map(dayOf).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i > 0 && d - days[i - 1] === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

/**
 * Days in a row won up to today. Today not yet played does not break it: the
 * run still counts from yesterday until the day is over.
 */
export function currentStreak(dates: string[], today: string): number {
  const won = new Set(dates.map(dayOf));
  let d = dayOf(today);
  if (!won.has(d)) d--;
  let n = 0;
  while (won.has(d)) {
    n++;
    d--;
  }
  return n;
}

/** Columns of the shot chart: 1 to 5 shots, then 6 or more. */
export const SHOT_COLUMNS = 6;

export interface DailyStats {
  won: number;
  streak: number;
  best: number;
  /** How many challenges were won in 1, 2... 5 shots, then 6 or more. */
  shots: number[];
}

/** The statistics of the challenges won (date -> shots of the official run). */
export function dailyStats(record: Record<string, number>, today: string): DailyStats {
  const dates = Object.keys(record);
  const shots = Array<number>(SHOT_COLUMNS).fill(0);
  for (const n of Object.values(record)) shots[Math.min(n, SHOT_COLUMNS) - 1]++;
  return { won: dates.length, streak: currentStreak(dates, today), best: longestStreak(dates), shots };
}
