// Achievements: goals for every kind of player, from the first clear to 100 %
// of the golf mode, plus a few hidden ones. Most are read from the save (stars,
// medals, golf scores...); the others are earned by something done in a shot,
// and are unlocked on the spot.
//
// A level cleared after showing its solution still opens the next one, but it
// does not count here: replay it without the solution to earn the achievements.

import { LEVELS, WORLDS } from './levels';
import { FAMILIES } from './notebook';
import { golfPar, type SaveStore } from './progress';
import { localizeLevel, t, worldText } from '../i18n';

export type Category = 'arcade' | 'precision' | 'golf' | 'daily' | 'collection' | 'creation' | 'hidden';

export const CATEGORIES: { id: Category; name: string }[] = [
  { id: 'arcade', name: 'Arcade' },
  { id: 'precision', name: 'Precision' },
  { id: 'golf', name: 'Golf' },
  { id: 'daily', name: 'Daily challenge' },
  { id: 'collection', name: 'Function collection' },
  { id: 'creation', name: 'Editor' },
  { id: 'hidden', name: 'Hidden' },
];

export interface Achievement {
  id: string;
  category: Category;
  name: string;
  /** How to earn it (shown once a hidden achievement is unlocked). */
  text: string;
  /** Hidden achievements show "???" until they are unlocked. */
  hidden?: boolean;
  /** Values for the {placeholders} of name and text, read in the current language. */
  vars?: () => Record<string, string | number>;
  /** For a goal with steps: the target count and the player's count. */
  goal?: number;
  count?: (s: SaveStore) => number;
}

const arcade = LEVELS.filter((l) => !l.id.startsWith('custom-'));
const solvedIn = (s: SaveStore, ids: string[]) => ids.filter((id) => s.solved(id)).length;
const underPar = (s: SaveStore) =>
  arcade.filter((l) => {
    const best = s.golfBest(l.id);
    return best !== undefined && best <= golfPar(l.solution);
  }).length;

/** Longest run of consecutive days won, among the dates "2026-12-25"... */
export function longestStreak(dates: string[]): number {
  const days = [...new Set(dates)].map((d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i > 0 && d - days[i - 1] === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

const worldAchievement = (w: (typeof WORLDS)[number]): Achievement => {
  const ids = arcade.filter((l) => l.world === w.id).map((l) => l.id);
  return {
    id: `world-${w.id}`,
    category: 'arcade',
    name: '{world}',
    text: 'Clear every level of world {n}, boss included.',
    vars: () => ({ world: worldText(w).name, n: w.id }),
    goal: ids.length,
    count: (s) => solvedIn(s, ids),
  };
};

export const ACHIEVEMENTS: Achievement[] = [
  // ── Arcade
  { id: 'first-clear', category: 'arcade', name: 'First Steps', text: 'Clear your first level.', goal: 1, count: (s) => Math.min(1, solvedIn(s, arcade.map((l) => l.id))) },
  ...WORLDS.map(worldAchievement),
  { id: 'no-net', category: 'arcade', name: 'No Safety Net', text: 'Clear 10 levels without showing a single hint.', goal: 10, count: (s) => arcade.filter((l) => s.clean(l.id)).length },
  { id: 'solo', category: 'arcade', name: 'Solo', text: 'Clear every level without showing a single hint.', goal: arcade.length, count: (s) => arcade.filter((l) => s.clean(l.id)).length },
  { id: 'perfectionist', category: 'arcade', name: 'Perfectionist', text: 'Earn 3 stars on every level.', goal: arcade.length, count: (s) => arcade.filter((l) => s.solved(l.id) && s.stars(l.id) === 3).length },

  // ── Precision
  { id: 'bull-1', category: 'precision', name: 'Bullseye', text: 'Win a Bullseye medal: every target of a level hit dead centre.', goal: 1, count: (s) => Math.min(1, s.totalBulls(arcade.map((l) => l.id))) },
  { id: 'bull-10', category: 'precision', name: 'Sharpshooter', text: 'Win 10 Bullseye medals.', goal: 10, count: (s) => s.totalBulls(arcade.map((l) => l.id)) },
  {
    id: 'bull-world',
    category: 'precision',
    name: 'Dead Centre',
    text: 'Win every Bullseye medal of one world.',
    goal: 1,
    count: (s) => (WORLDS.some((w) => arcade.filter((l) => l.world === w.id).every((l) => s.hasBullseye(l.id))) ? 1 : 0),
  },
  { id: 'multi-5', category: 'precision', name: 'Five in One', text: 'Destroy 5 targets with a single shot.' },
  { id: 'flawless', category: 'precision', name: 'Flawless', text: 'Beat a boss without a single shot that misses.' },

  // ── Golf
  { id: 'golf-1', category: 'golf', name: 'Tee Off', text: 'Clear a level in Golf mode.' },
  { id: 'golf-under', category: 'golf', name: 'Under Par', text: 'Clear a level with fewer characters than its par.' },
  { id: 'golf-20', category: 'golf', name: 'Golf Pro', text: 'Be at or under par on 20 levels.', goal: 20, count: underPar },
  { id: 'golf-all', category: 'golf', name: 'Grand Slam', text: 'Be at or under par on every level.', goal: arcade.length, count: underPar },

  // ── Daily challenge
  { id: 'daily-1', category: 'daily', name: 'Daily Habit', text: 'Win a daily challenge.', goal: 1, count: (s) => Math.min(1, s.dailyWins().length) },
  { id: 'daily-one', category: 'daily', name: 'First Try', text: 'Win a daily challenge in a single shot.' },
  { id: 'daily-7', category: 'daily', name: 'Week Streak', text: 'Win the daily challenge 7 days in a row.', goal: 7, count: (s) => Math.min(7, longestStreak(s.dailyWins())) },
  { id: 'daily-30', category: 'daily', name: 'Regular', text: 'Win 30 daily challenges.', goal: 30, count: (s) => s.dailyWins().length },

  // ── Function collection
  { id: 'notes-half', category: 'collection', name: 'Curious', text: 'Hit a target with 7 different kinds of functions.', goal: 7, count: (s) => FAMILIES.filter((f) => s.notebookEntry(f.id)).length },
  { id: 'notes-all', category: 'collection', name: 'Collector', text: 'Hit a target with every kind of function.', goal: FAMILIES.length, count: (s) => FAMILIES.filter((f) => s.notebookEntry(f.id)).length },

  // ── Editor
  { id: 'editor-save', category: 'creation', name: 'Architect', text: 'Save a level in the editor.' },
  { id: 'editor-test', category: 'creation', name: 'Test Pilot', text: 'Clear your own level in test mode.' },
  { id: 'shared-play', category: 'creation', name: 'Guest Star', text: 'Open a level that someone shared with a link.' },

  // ── Hidden
  { id: 'h-tanh', category: 'hidden', hidden: true, name: 'Not So Exponential', text: 'Clear "{level}" with tanh, without exp.', vars: () => ({ level: localizeLevel(LEVELS.find((l) => l.id === 'w4-1')!).name }) },
  { id: 'h-night', category: 'hidden', hidden: true, name: 'Night Owl', text: 'Clear a level between midnight and 5 in the morning.' },
  { id: 'h-undefined', category: 'hidden', hidden: true, name: 'Division by Zero', text: 'Make the bullet explode where the function is not defined.' },
  { id: 'h-stubborn', category: 'hidden', hidden: true, name: 'Stubborn', text: 'Clear a level after more than 20 shots.' },
  { id: 'h-overkill', category: 'hidden', hidden: true, name: 'Overkill', text: 'Clear a level with a formula of 60 characters or more.' },
];

export const achievementById = (id: string) => ACHIEVEMENTS.find((a) => a.id === id);

/** Name and text in the current language. */
export const achName = (a: Achievement) => t(a.name, a.vars?.());
export const achText = (a: Achievement) => t(a.text, a.vars?.());

/** Progress of an achievement, between 0 and its goal (1 for a one-off). */
export function progressOf(a: Achievement, s: SaveStore): { n: number; goal: number; done: boolean } {
  const goal = a.goal ?? 1;
  if (s.hasAchievement(a.id)) return { n: goal, goal, done: true };
  const n = a.count ? Math.min(goal, a.count(s)) : 0;
  return { n, goal, done: n >= goal };
}

/** What happened in a won level, for the achievements earned by a run. */
export interface RunReport {
  levelId: string;
  golf: boolean;
  test: boolean;
  custom: boolean;
  boss: boolean;
  /** The formulas fired, in order, since the level was opened. */
  formulas: string[];
  /** Every shot of the run, also those fired before leaving a daily challenge and coming back. */
  shots: number;
  /** Function families used by each formula. */
  families: string[][];
  /** Targets destroyed by each shot. */
  destroyed: number[];
  /** Golf score of the run and par of the level. */
  chars: number;
  par: number;
  /** Local hour of the win, 0 to 23. */
  hour: number;
}

/** The one-off achievements a won run earns. */
export function runAchievements(r: RunReport): string[] {
  const out: string[] = [];
  if (r.test) return r.formulas.length ? ['editor-test'] : [];
  if (Math.max(0, ...r.destroyed) >= 5) out.push('multi-5');
  if (r.boss && r.destroyed.every((n) => n > 0)) out.push('flawless');
  if (r.golf) {
    out.push('golf-1');
    if (r.chars < r.par) out.push('golf-under');
  }
  if (r.levelId.startsWith('daily-') && r.shots === 1) out.push('daily-one');
  if (r.levelId === 'w4-1' && r.families.every((f) => f.includes('hyper') && !f.includes('exp')) && r.formulas.some((f) => f.includes('tanh'))) out.push('h-tanh');
  if (r.hour < 5) out.push('h-night');
  if (r.shots > 20) out.push('h-stubborn');
  if (r.formulas.some((f) => f.replace(/\s+/g, '').length >= 60)) out.push('h-overkill');
  return out;
}

type Listener = (fresh: Achievement[]) => void;
const listeners: Listener[] = [];

/** Called with the achievements just unlocked, wherever it happens (the popup). */
export function onUnlock(fn: Listener): void {
  listeners.push(fn);
}

/**
 * Unlocks every achievement that is now earned, including the given one-offs,
 * and returns the new ones in list order.
 */
export function unlockEarned(s: SaveStore, oneOffs: string[] = []): Achievement[] {
  const fresh: Achievement[] = [];
  for (const a of ACHIEVEMENTS) {
    if (s.hasAchievement(a.id)) continue;
    if (oneOffs.includes(a.id) || (a.count && progressOf(a, s).done)) {
      s.unlockAchievement(a.id);
      fresh.push(a);
    }
  }
  if (fresh.length) for (const fn of listeners) fn(fresh);
  return fresh;
}
