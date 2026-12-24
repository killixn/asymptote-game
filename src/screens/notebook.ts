// Notebook screen: one card per family of functions. A found family shows the
// formula that first hit a target with it, drawn on a small graph.

import type { App, Screen } from '../app';
import { CALM_TRACK } from '../audio/music';
import { FAMILIES } from '../game/notebook';
import { parseFormula } from '../math/formula';
import { drawBackground } from '../render/draw';
import { h } from '../ui/dom';
import { MenuScreen } from './menu';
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

export class NotebookScreen implements Screen {
  constructor(private app: App) {}

  enter(): void {
    this.app.audio.playTrack(CALM_TRACK);
    const save = this.app.save;
    const found = FAMILIES.filter((f) => save.notebookEntry(f.id)).length;
    const cards = FAMILIES.map((f) => {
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
    this.app.ui.append(
      h(
        'div',
        { class: 'screen levels notebook' },
        h(
          'header',
          { class: 'page-head' },
          h('button', { class: 'icon-btn', onclick: () => this.app.go(new MenuScreen(this.app)) }, '←'),
          h('h1', null, t('Notebook')),
          h('div', { class: 'spacer' }),
          h('div', { class: 'chip' }, t('{n} / {total} families', { n: found, total: FAMILIES.length })),
        ),
        h(
          'div',
          { class: 'levels-scroll' },
          h('p', { class: 'muted note-intro' }, t('Every kind of function you use to hit a target is written down here, with your formula.')),
          h('div', { class: 'note-grid' }, ...cards),
        ),
      ),
    );
  }

  exit(): void {}

  update(): void {}

  render(ctx: CanvasRenderingContext2D): void {
    drawBackground(ctx, this.app.w, this.app.h, this.app.dpr, this.app.time);
  }
}
