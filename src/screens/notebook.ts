// Function collection, shown in the achievements screen: one card per family of
// functions. A found family shows the formula that first hit a target with it,
// drawn on a small graph.

import { FAMILIES } from '../game/notebook';
import type { SaveStore } from '../game/progress';
import { parseFormula } from '../math/formula';
import { h } from '../ui/dom';
import { t } from '../i18n';

function miniGraph(formula: string, found: boolean): HTMLCanvasElement {
  const W = 240;
  const H = 120;
  const dpr = window.devicePixelRatio || 1;
  const c = h('canvas', { class: 'note-graph' });
  c.width = W * dpr;
  c.height = H * dpr;
  c.style.width = `${W}px`;
  c.style.height = `${H}px`;
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  const x0 = -1.5;
  const x1 = 22.5;
  const y0 = -6.75;
  const y1 = 6.75;
  const sx = (x: number) => ((x - x0) / (x1 - x0)) * W;
  const sy = (y: number) => H - ((y - y0) / (y1 - y0)) * H;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#efeee9';
  g.beginPath();
  for (let x = -1; x <= 22; x++) {
    g.moveTo(Math.round(sx(x)) + 0.5, 0);
    g.lineTo(Math.round(sx(x)) + 0.5, H);
  }
  for (let y = -6; y <= 6; y++) {
    g.moveTo(0, Math.round(sy(y)) + 0.5);
    g.lineTo(W, Math.round(sy(y)) + 0.5);
  }
  g.stroke();
  g.strokeStyle = '#1d1d1f';
  g.beginPath();
  g.moveTo(0, Math.round(sy(0)) + 0.5);
  g.lineTo(W, Math.round(sy(0)) + 0.5);
  g.moveTo(Math.round(sx(0)) + 0.5, 0);
  g.lineTo(Math.round(sx(0)) + 0.5, H);
  g.stroke();
  // formulas with parameters are stored as "src  (a = 1, h = 2)": substitute them
  const m = /^(.*?)\s+\((.*)\)$/.exec(formula);
  let src = formula;
  const refs: Record<string, () => number> = {};
  if (m && /=/.test(m[2])) {
    src = m[1];
    for (const part of m[2].split(',')) {
      const [k, v] = part.split('=').map((t) => t.trim());
      refs[k] = () => Number(v);
    }
  }
  const r = parseFormula(src, refs);
  if (r.ok) {
    g.strokeStyle = found ? '#2563d9' : '#c9c6bd';
    g.lineWidth = 2;
    if (!found) g.setLineDash([4, 4]);
    g.beginPath();
    let pen = false;
    for (let px = 0; px <= W; px++) {
      const y = r.formula.fn(x0 + (px / W) * (x1 - x0));
      if (!Number.isFinite(y) || Math.abs(y) > 40) {
        pen = false;
        continue;
      }
      const py = sy(y);
      if (pen) g.lineTo(px, py);
      else g.moveTo(px, py);
      pen = true;
    }
    g.stroke();
  }
  return c;
}

/** One card per family of functions: the formula that first hit a target with it, or an example. */
export function notebookCards(save: SaveStore): HTMLElement[] {
  return FAMILIES.map((f) => {
    const e = save.notebookEntry(f.id);
    return h(
      'article',
      { class: `note-card ${e ? 'found' : 'missing'}` },
      miniGraph(e?.formula ?? f.example, !!e),
      h('h3', null, e ? t(f.name) : '???'),
      h('p', { class: 'note-text' }, e ? t(f.text) : t('Hit a target with a new kind of function to fill this page.')),
      e
        ? h('p', { class: 'note-formula' }, `y = ${e.formula}`, h('span', { class: 'note-where' }, t('first used in {level}', { level: e.level })))
        : h('p', { class: 'note-formula muted' }, t('try: {f}', { f: `y = ${f.example}` })),
    );
  });
}
