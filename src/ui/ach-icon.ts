// Achievement badge in the look of the game: a square of graph paper with a
// target. Once unlocked, a curve (its shape depends on the category) runs from
// the cannon to the target and hits it; a hidden one shows a question mark.

import type { Category } from '../game/achievements';

/** The curve of each category, from the cannon (bottom left) to the target at (31, 13). */
const CURVES: Record<Category, string> = {
  arcade: 'M5 35 L31 13',
  precision: 'M5 35 Q13 5 31 13',
  golf: 'M5 35 C17 35 19 13 31 13',
  daily: 'M5 27 Q9 17 13 27 T21 27 T31 13',
  collection: 'M5 29 Q18 45 31 13',
  creation: 'M5 35 Q24 37 31 13',
  hidden: 'M5 33 C19 33 17 13 31 13',
};

export type BadgeState = 'done' | 'locked' | 'secret';

export function achIcon(category: Category, state: BadgeState): string {
  const grid = [10, 20, 30].map((v) => `<path d="M${v} 0V40M0 ${v}H40"/>`).join('');
  const axes = '<path d="M5 0V40M0 35H40" class="ach-axes"/>';
  let body: string;
  if (state === 'secret') {
    body = '<text x="22" y="27" class="ach-q">?</text>';
  } else if (state === 'locked') {
    body = '<circle cx="31" cy="13" r="6" class="ach-target-off"/><circle cx="31" cy="13" r="1.6" class="ach-dot-off"/>';
  } else {
    body =
      `<path d="${CURVES[category]}" class="ach-curve"/>` +
      '<circle cx="31" cy="13" r="6" class="ach-target"/>' +
      '<path d="M31 4.5v3.5M31 18v3.5M22.5 13h3.5M36 13h3.5" class="ach-notch"/>' +
      '<circle cx="31" cy="13" r="1.8" class="ach-dot"/>' +
      '<circle cx="5" cy="35" r="2.4" class="ach-cannon"/>';
  }
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><g class="ach-grid">${grid}</g>${axes}${body}</svg>`;
}
