// The shots chart of the daily challenge, drawn like the map of the game: a
// sheet of graph paper with its axes, the counts joined by a curve, and today's
// result marked by a target.

import { SHOT_COLUMNS } from '../game/daily-stats';

const W = 352;
const H = 132;
const X0 = 30; // the origin, where the cannon stands
const Y0 = 108;
const COL = 46; // one column per number of shots
const CELL = COL / 4; // small squares of the graph paper
const TOP = 22; // height of the highest count

/**
 * The chart: x is the number of shots (1 to 5, then 6 or more), y how many
 * challenges took it; `today` is the column of today's result (0 for none).
 */
export function dailyChart(shots: number[], today: number, xLabel: string): string {
  const max = Math.max(1, ...shots);
  // y ticks on whole numbers, 4 at most
  const step = Math.max(1, Math.ceil(max / 4));
  const top = Math.ceil(max / step) * step;
  const px = (k: number) => X0 + k * COL;
  const py = (n: number) => Y0 - (n / top) * (Y0 - TOP);
  // room past the last column for the name of the axis
  const right = W - 8;

  const grid: string[] = [];
  for (let x = X0 - 2 * CELL, i = -2; x <= right; x += CELL, i++) grid.push(`<path d="M${x} 6V${H - 6}" class="${i % 4 === 0 ? 'dc-major' : 'dc-minor'}"/>`);
  for (let y = Y0 + CELL, i = 1; y >= 6; y -= CELL, i--) grid.push(`<path d="M${X0 - 2 * CELL} ${y}H${right}" class="${i % 4 === 0 ? 'dc-major' : 'dc-minor'}"/>`);

  const ticks: string[] = [];
  shots.forEach((_, i) => {
    const x = px(i + 1);
    ticks.push(`<path d="M${x} ${Y0 - 3}V${Y0 + 3}" class="dc-axis"/>`);
    ticks.push(`<text x="${x}" y="${Y0 + 14}" class="dc-tick${i + 1 === today ? ' dc-today' : ''}" text-anchor="middle">${i === SHOT_COLUMNS - 1 ? `${SHOT_COLUMNS}+` : i + 1}</text>`);
  });
  for (let n = step; n <= top; n += step) {
    ticks.push(`<path d="M${X0 - 3} ${py(n)}H${X0 + 3}" class="dc-axis"/>`);
    ticks.push(`<text x="${X0 - 7}" y="${py(n) + 3}" class="dc-tick" text-anchor="end">${n}</text>`);
  }

  // the curve from the cannon through every count, then the points
  const pts = shots.map((n, i) => [px(i + 1), py(n)] as const);
  const curve = `<path d="M${X0} ${Y0}${pts.map(([x, y]) => `L${x} ${y}`).join('')}" class="dc-curve"/>`;
  const marks = pts
    .map(([x, y], i) => {
      const n = shots[i];
      const label = n ? `<text x="${x}" y="${y - 10}" class="dc-n" text-anchor="middle">${n}</text>` : '';
      if (i + 1 !== today) return `<circle cx="${x}" cy="${y}" r="2.6" class="dc-pt"/>${label}`;
      return (
        `<circle cx="${x}" cy="${y}" r="7" class="dc-target"/>` +
        `<path d="M${x} ${y - 10}v4M${x} ${y + 6}v4M${x - 10} ${y}h4M${x + 6} ${y}h4" class="dc-notch"/>` +
        `<circle cx="${x}" cy="${y}" r="2" class="dc-dot"/>` +
        (n ? `<text x="${x + 12}" y="${y - 7}" class="dc-n dc-today">${n}</text>` : '')
      );
    })
    .join('');

  return (
    `<svg viewBox="0 0 ${W} ${H}" class="daily-chart" role="img">` +
    `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" class="dc-sheet"/>` +
    grid.join('') +
    `<path d="M${X0 - 2 * CELL} ${Y0}H${right}M${X0} 6V${H - 6}" class="dc-ink"/>` +
    ticks.join('') +
    `<text x="${right - 2}" y="${Y0 - 6}" class="dc-x" text-anchor="end">${xLabel}</text>` +
    curve +
    `<circle cx="${X0}" cy="${Y0}" r="3" class="dc-cannon"/>` +
    marks +
    '</svg>'
  );
}
