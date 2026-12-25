// Texts to share outside the game: the result of the daily challenge, in the
// spirit of the daily word games, without giving away a single formula.

import { SITE_URL } from '../config';
import { t } from '../i18n';

/** What one shot did: the targets it destroyed, hit dead centre or not. */
export interface SharedShot {
  hits: { index: number; bull: boolean }[];
}

/** Past this, only the shots that hit something are drawn. */
const MAX_ROWS = 10;

const BULL = '\u{1F3AF}';
const HIT = '\u{1F534}';
const NONE = '\u26AA';

/** The daily challenges are numbered from the first one that could be shared. */
const FIRST_DAY = Date.UTC(2026, 11, 25);

/** Number of the daily challenge of a date ("2026-12-25" is #1). */
export function dailyNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - FIRST_DAY) / 86400000) + 1;
}

/**
 * The result of a daily challenge, made to be pasted in a chat and read at a
 * glance: the score, one line per shot with a mark per target from left to
 * right, then one sentence that says what the game is and dares the reader.
 * No formula is given away.
 */
export function dailyShareText(o: { date: string; par: number; shots: SharedShot[]; targetXs: number[]; streak?: number; difficulty?: string }): string {
  const order = o.targetXs.map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x).map((e) => e.i);
  const row = (s: SharedShot) =>
    order
      .map((i) => {
        const hit = s.hits.find((e) => e.index === i);
        return hit ? (hit.bull ? BULL : HIT) : NONE;
      })
      .join('');
  const n = o.shots.length;
  const rows = n <= MAX_ROWS ? o.shots : o.shots.filter((s) => s.hits.length > 0);
  let head = t(n > 1 ? 'Asymptote daily #{num}: {n} shots' : 'Asymptote daily #{num}: {n} shot', { num: dailyNumber(o.date), n });
  if (o.difficulty) head += ` · ${o.difficulty}`;
  // a run of days is worth showing from the second one
  if ((o.streak ?? 0) >= 2) head += ` · ${t('streak {n}', { n: o.streak! })}`;
  const lines = [head, '', ...rows.map(row)];
  if (rows.length < n) lines.push(t('(+{n} shots without a hit)', { n: n - rows.length }));
  const dare = n > o.par ? t(o.par > 1 ? 'Can you do it in {n} shots?' : 'Can you do it in one shot?', { n: o.par }) : t('Can you match it?');
  lines.push('', `${t('Type a function, the bullet follows its curve.')} ${dare}`, `${SITE_URL}#daily`);
  return lines.join('\n');
}
