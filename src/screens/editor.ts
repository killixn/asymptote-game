// Éditeur de niveaux : placer cibles, obstacles, murs, miroirs, portails,
// régler le mouvement, vérifier la solution, tester, enregistrer, exporter.

import type { App, Screen } from '../app';
import { MENU_TRACK } from '../audio/music';
import { TARGET_RADIUS, WORLD } from '../config';
import { LEVELS } from '../game/levels';
import { endMessage, simulateShot } from '../game/simulate';
import type { Level } from '../game/types';
import { parseFormula, type Fn } from '../math/formula';
import { formatNumber } from '../math/latex';
import { Camera } from '../render/camera';
import { drawBackground, drawGrid, drawLevel, drawShip, MONO } from '../render/draw';
import { h } from '../ui/dom';
import { MenuScreen } from './menu';
import { PlayScreen } from './play';
import { localizeLevel, t, t as tr } from '../i18n';

type Kind = 'target' | 'asteroid' | 'wall';
type Tool = 'select' | Kind | 'erase';
interface Sel {
  kind: Kind;
  i: number;
}
type Drag =
  | { mode: 'move'; sel: Sel; sx: number; sy: number; orig: Record<string, number> }
  | { mode: 'handle'; sel: Sel; handle: string }
  | { mode: 'wall'; x0: number; y0: number; x1: number; y1: number };

const TOOLBAR_W = 76;
const PANEL_W = 340;

const TOOLS: { id: Tool; label: string; icon: string; key: string }[] = [
  { id: 'select', label: 'Select / move', icon: '⬚', key: '1' },
  { id: 'target', label: 'Target', icon: '◉', key: '2' },
  { id: 'asteroid', label: 'Obstacle', icon: '●', key: '3' },
  { id: 'wall', label: 'Wall (drag)', icon: '▮', key: '4' },
  { id: 'erase', label: 'Eraser', icon: '✕', key: '5' },
];

const KIND_LABEL: Record<Kind, string> = {
  target: 'Target',
  asteroid: 'Obstacle',
  wall: 'Wall',
};

function newLevel(): Level {
  return {
    id: `custom-${Date.now().toString(36)}`,
    name: t('My level'),
    par: 1,
    intro: '',
    hints: [],
    solution: [],
    targets: [{ x: 10, y: 2 }],
    asteroids: [],
    walls: [],
  };
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Vérifie et nettoie un niveau importé (fichier JSON). */
export function sanitizeLevel(raw: unknown): Level {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid file.');
  const o = raw as Record<string, unknown>;
  const arr = (k: string) => (Array.isArray(o[k]) ? (o[k] as Record<string, unknown>[]) : []);
  const strs = (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[]).map(String).slice(0, 20) : []);
  const lv: Level = {
    id: typeof o.id === 'string' && o.id.startsWith('custom-') ? o.id : `custom-${Date.now().toString(36)}`,
    name: typeof o.name === 'string' ? o.name.slice(0, 60) : t('Imported level'),
    par: Math.max(1, Math.min(20, Math.round(num(o.par, 1)))),
    intro: typeof o.intro === 'string' ? o.intro.slice(0, 400) : '',
    hints: strs('hints'),
    solution: strs('solution'),
    targets: arr('targets').map((t) => {
      const r: Level['targets'][number] = { x: num(t.x, 5), y: num(t.y, 0) };
      if (typeof t.r === 'number') r.r = t.r;
      return r;
    }),
    asteroids: arr('asteroids').map((a) => {
      return { x: num(a.x, 5), y: num(a.y, 0), r: Math.max(0.2, num(a.r, 1)) };
    }),
    walls: arr('walls').map((w) => {
      return { x: num(w.x, 5), y: num(w.y, 0), w: Math.max(0.1, num(w.w, 1)), h: Math.max(0.1, num(w.h, 1)) };
    }),
    // older files may hold mirrors, portals, target order or motion: they are dropped
  };
  return lv;
}

export class EditorScreen implements Screen {
  private cam = new Camera();
  private draft: Level;
  private tool: Tool = 'select';
  private sel: Sel | null = null;
  private drag: Drag | null = null;
  private mouse: { sx: number; sy: number; alt: boolean } | null = null;
  private dirty = false;
  private time = 0;
  private panel!: HTMLElement;
  private toolbar!: HTMLDivElement;
  private status!: HTMLDivElement;

  private onDown = (e: PointerEvent) => this.pointerDown(e);
  private onMove = (e: PointerEvent) => this.pointerMove(e);
  private onUp = () => this.pointerUp();
  private onKey = (e: KeyboardEvent) => this.keyDown(e);

  constructor(
    private app: App,
    draft?: Level,
  ) {
    this.draft = draft ? structuredClone(draft) : newLevel();
  }

  // ───────────── Cycle de vie ─────────────

  enter(): void {
    this.app.audio.playTrack(MENU_TRACK);
    this.toolbar = h('div', { class: 'editor-toolbar', style: { width: `${TOOLBAR_W}px` } });
    this.panel = h('aside', { class: 'side-panel editor-panel', style: { width: `${PANEL_W}px` } });
    this.status = h('div', { class: 'editor-status' });
    this.app.ui.append(h('div', { class: 'screen editor' }, this.toolbar, this.panel, this.status));
    this.renderToolbar();
    this.renderPanel();
    const c = this.app.canvas;
    c.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('keydown', this.onKey);
  }

  exit(): void {
    this.app.canvas.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('keydown', this.onKey);
  }

  resize(): void {
    this.cam.fit({ x: TOOLBAR_W, y: 0, w: this.app.w - TOOLBAR_W - PANEL_W, h: this.app.h - 30 }, 16);
  }

  update(dt: number): void {
    this.time += dt;
  }

  // ───────────── Outils & sélection ─────────────

  private setTool(t: Tool): void {
    this.tool = t;
    if (t !== 'select') this.select(null);
    this.renderToolbar();
  }

  private select(s: Sel | null): void {
    this.sel = s;
    this.renderPanel();
  }

  private touch(): void {
    this.dirty = true;
    this.updateStatus();
  }

  private snap(v: number, fine: boolean): number {
    const step = fine ? 0.05 : 0.25;
    return Math.round(v / step) * step;
  }

  private worldAt(e: { clientX: number; clientY: number; altKey: boolean }): [number, number] {
    const x = this.snap(this.cam.wx(e.clientX), e.altKey);
    const y = this.snap(this.cam.wy(e.clientY), e.altKey);
    return [Math.max(WORLD.xMin, Math.min(WORLD.xMax, x)), Math.max(WORLD.yMin, Math.min(WORLD.yMax, y))];
  }

  private hitTest(x: number, y: number): Sel | null {
    const d = this.draft;
    for (let i = d.targets.length - 1; i >= 0; i--) {
      const t = d.targets[i];
      if (Math.hypot(x - t.x, y - t.y) < (t.r ?? TARGET_RADIUS) + 0.15) return { kind: 'target', i };
    }
    for (let i = d.asteroids.length - 1; i >= 0; i--) {
      const a = d.asteroids[i];
      if (Math.hypot(x - a.x, y - a.y) < a.r) return { kind: 'asteroid', i };
    }
    for (let i = d.walls.length - 1; i >= 0; i--) {
      const w = d.walls[i];
      if (Math.abs(x - w.x) <= w.w / 2 && Math.abs(y - w.y) <= w.h / 2) return { kind: 'wall', i };
    }
    return null;
  }

  private handles(s: Sel): [string, number, number][] {
    const d = this.draft;
    switch (s.kind) {
      case 'target': {
        const t = d.targets[s.i];
        return [['r', t.x + (t.r ?? TARGET_RADIUS), t.y]];
      }
      case 'asteroid': {
        const a = d.asteroids[s.i];
        return [['r', a.x + a.r, a.y]];
      }
      case 'wall': {
        const w = d.walls[s.i];
        return [
          ['c1', w.x - w.w / 2, w.y - w.h / 2],
          ['c2', w.x + w.w / 2, w.y + w.h / 2],
        ];
      }
    }
  }

  private remove(s: Sel): void {
    const key = ({ target: 'targets', asteroid: 'asteroids', wall: 'walls' } as const)[s.kind];
    (this.draft[key] as unknown[]).splice(s.i, 1);
    if (this.sel && this.sel.kind === s.kind) this.select(null);
    this.touch();
  }

  private objectOf(s: Sel): Record<string, number> {
    const key = ({ target: 'targets', asteroid: 'asteroids', wall: 'walls' } as const)[s.kind];
    return (this.draft[key] as unknown as Record<string, number>[])[s.i];
  }

  // ───────────── Souris & clavier ─────────────

  private pointerDown(e: PointerEvent): void {
    const v = this.cam.view;
    if (e.clientX < v.x || e.clientX > v.x + v.w || e.clientY < v.y || e.clientY > v.y + v.h) return;
    const [x, y] = this.worldAt(e);
    const rawX = this.cam.wx(e.clientX);
    const rawY = this.cam.wy(e.clientY);
    const d = this.draft;
    switch (this.tool) {
      case 'select': {
        if (this.sel) {
          for (const [name, hx, hy] of this.handles(this.sel)) {
            if (Math.hypot(this.cam.sx(hx) - e.clientX, this.cam.sy(hy) - e.clientY) < 10) {
              this.drag = { mode: 'handle', sel: this.sel, handle: name };
              return;
            }
          }
        }
        const hit = this.hitTest(rawX, rawY);
        this.select(hit);
        if (hit) this.drag = { mode: 'move', sel: hit, sx: x, sy: y, orig: { ...this.objectOf(hit) } };
        break;
      }
      case 'target':
        d.targets.push({ x, y });
        this.touch();
        this.app.audio.sfx('click');
        break;
      case 'asteroid':
        d.asteroids.push({ x, y, r: 1 });
        this.touch();
        this.app.audio.sfx('click');
        break;
      case 'wall':
        this.drag = { mode: 'wall', x0: x, y0: y, x1: x, y1: y };
        break;
      case 'erase': {
        const hit = this.hitTest(rawX, rawY);
        if (hit) {
          this.remove(hit);
          this.app.audio.sfx('click');
        }
        break;
      }
    }
  }

  private pointerMove(e: PointerEvent): void {
    this.mouse = { sx: e.clientX, sy: e.clientY, alt: e.altKey };
    const drag = this.drag;
    if (!drag) return;
    const [x, y] = this.worldAt(e);
    if (drag.mode === 'wall') {
      drag.x1 = x;
      drag.y1 = y;
      return;
    }
    const o = this.objectOf(drag.sel);
    if (drag.mode === 'move') {
      const dx = x - drag.sx;
      const dy = y - drag.sy;
      for (const k of ['x', 'y', 'ax', 'ay', 'bx', 'by', 'x1', 'y1', 'x2', 'y2']) {
        if (!(k in drag.orig)) continue;
        o[k] = drag.orig[k] + (k.includes('x') ? dx : dy);
      }
      this.touch();
      return;
    }
    // poignées
    const fine = e.altKey;
    const raw = (v: number) => this.snap(v, fine);
    switch (drag.sel.kind) {
      case 'target':
        o.r = Math.max(0.25, Math.min(1.5, raw(Math.hypot(this.cam.wx(e.clientX) - o.x, this.cam.wy(e.clientY) - o.y))));
        break;
      case 'asteroid':
        o.r = Math.max(0.25, raw(Math.hypot(this.cam.wx(e.clientX) - o.x, this.cam.wy(e.clientY) - o.y)));
        break;
      case 'wall': {
        const x1 = o.x - o.w / 2;
        const y1 = o.y - o.h / 2;
        const x2 = o.x + o.w / 2;
        const y2 = o.y + o.h / 2;
        const [nx1, ny1, nx2, ny2] = drag.handle === 'c1' ? [x, y, x2, y2] : [x1, y1, x, y];
        o.x = (nx1 + nx2) / 2;
        o.y = (ny1 + ny2) / 2;
        o.w = Math.max(0.1, Math.abs(nx2 - nx1));
        o.h = Math.max(0.1, Math.abs(ny2 - ny1));
        break;
      }
    }
    this.touch();
  }

  private pointerUp(): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    if (drag.mode === 'wall') {
      let { x0, y0, x1, y1 } = drag;
      if (Math.abs(x1 - x0) < 0.2 && Math.abs(y1 - y0) < 0.2) [x1, y1] = [x0 + 1, y0 + 3];
      this.draft.walls.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(0.2, Math.abs(x1 - x0)), h: Math.max(0.2, Math.abs(y1 - y0)) });
      this.touch();
      this.app.audio.sfx('click');
    } else {
      this.renderPanel();
    }
  }

  private keyDown(e: KeyboardEvent): void {
    const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement || document.activeElement instanceof HTMLSelectElement;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      this.saveDraft();
      return;
    }
    if (typing) return;
    if ((e.key === t('Delete') || e.key === 'Backspace') && this.sel) {
      e.preventDefault();
      this.remove(this.sel);
    } else if (e.key === 'Escape') {
      this.select(null);
    } else {
      const t = TOOLS.find((tt) => tt.key === e.key);
      if (t) this.setTool(t.id);
    }
  }

  // ───────────── Panneaux ─────────────

  private renderToolbar(): void {
    this.toolbar.replaceChildren(
      h('button', { class: 'icon-btn', title: t('Menu'), onclick: () => this.leave() }, '←'),
      h('div', { class: 'toolbar-sep' }),
      ...TOOLS.map((t) =>
        h(
          'button',
          {
            class: `tool-btn ${this.tool === t.id ? 'active' : ''}`,
            title: `${tr(t.label)} (${t.key})`,
            onclick: () => this.setTool(t.id),
          },
          h('span', { class: 'tool-icon' }, t.icon),
          h('span', { class: 'tool-key' }, t.key),
        ),
      ),
    );
  }

  private updateStatus(): void {
    const hints: Record<Tool, string> = {
      select: t('Click an object to select it, drag to move it. Delete to remove it.'),
      target: t('Click to place a target.'),
      asteroid: t('Click to place an obstacle, then resize it with the handle.'),
      wall: t('Drag to draw a wall.'),
      erase: t('Click an object to erase it.'),
    };
    this.status.textContent = `${hints[this.tool]}   |   ${t('Alt: free placement')}   |   ${this.dirty ? t('unsaved changes') : t('saved')}`;
  }

  private field(label: string, value: number, onChange: (v: number) => void, step = 0.25): HTMLElement {
    return h(
      'label',
      { class: 'field' },
      h('span', null, label),
      h('input', {
        type: 'number',
        step: String(step),
        value: String(Math.round(value * 1000) / 1000),
        oninput: (e: Event) => {
          const v = parseFloat((e.target as HTMLInputElement).value);
          if (Number.isFinite(v)) {
            onChange(v);
            this.touch();
          }
        },
      }),
    );
  }

  private renderPanel(): void {
    this.updateStatus();
    if (this.sel) return this.renderSelection(this.sel);
    const d = this.draft;
    const textarea = (label: string, value: string, onChange: (v: string) => void, placeholder: string, rows = 3) =>
      h(
        'label',
        { class: 'field wide' },
        h('span', null, label),
        h('textarea', {
          rows: String(rows),
          placeholder,
          value,
          oninput: (e: Event) => {
            onChange((e.target as HTMLTextAreaElement).value);
            this.touch();
          },
        }),
      );
    const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
    const report = h('div', { class: 'verify-report' });
    const fileInput = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
    fileInput.addEventListener('change', () => this.importFile(fileInput));

    const saved = this.app.save.custom;
    const officialSelect = h(
      'select',
      {
        onchange: (e: Event) => {
          const id = (e.target as HTMLSelectElement).value;
          const src = LEVELS.find((l) => l.id === id);
          if (src && this.confirmDiscard()) this.load({ ...structuredClone(src), id: `custom-${Date.now().toString(36)}`, name: `${localizeLevel(src).name} (${t('copy')})`, world: undefined });
        },
      },
      h('option', { value: '' }, t('Start from an official level...')),
      ...LEVELS.map((l) => h('option', { value: l.id }, `${l.world}-${LEVELS.filter((x) => x.world === l.world).indexOf(l) + 1}  ${localizeLevel(l).name}`)),
    );

    this.panel.replaceChildren(
      h('h2', null, t('Level')),
      h(
        'label',
        { class: 'field wide' },
        h('span', null, t('Name')),
        h('input', {
          type: 'text',
          value: d.name,
          oninput: (e: Event) => {
            d.name = (e.target as HTMLInputElement).value;
            this.touch();
          },
        }),
      ),
      h(
        'div',
        { class: 'field-grid' },
        this.field(t('Shots for 3 stars'), d.par, (v) => (d.par = Math.max(1, Math.round(v))), 1),
      ),
      textarea(t('Intro message'), d.intro ?? '', (v) => (d.intro = v), t('Shown when the level starts'), 2),
      textarea(t('Hints (one per line)'), d.hints.join('\n'), (v) => (d.hints = lines(v)), t('Three hints, vaguest first. The solution is shown after them.')),
      textarea(t('Solution (one shot per line)'), (d.solution ?? []).join('\n'), (v) => (d.solution = lines(v)), t('e.g. {f}', { f: '-0.1x(x - 10)' }), 2),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn small', onclick: () => (report.innerHTML = this.verify()) }, t('Check solution')),
        h('button', { class: 'btn small primary', onclick: () => this.test() }, t('Test ▶')),
      ),
      report,
      h('div', { class: 'panel-sep' }),
      h(
        'div',
        { class: 'row wrap' },
        h('button', { class: 'btn small primary', onclick: () => this.saveDraft() }, t('Save')),
        h('button', { class: 'btn small', onclick: () => this.confirmDiscard() && this.load(newLevel()) }, t('New')),
        h('button', { class: 'btn small', onclick: () => this.exportFile() }, t('Export')),
        h('button', { class: 'btn small', onclick: () => fileInput.click() }, t('Import')),
        fileInput,
      ),
      officialSelect,
      h('h3', null, t('My levels')),
      saved.length
        ? h(
            'div',
            { class: 'saved-list' },
            ...saved.map((lv) =>
              h(
                'div',
                { class: `saved-item ${lv.id === d.id ? 'current' : ''}` },
                h('button', { class: 'link', onclick: () => this.confirmDiscard() && this.load(lv) }, lv.name),
                h(
                  'button',
                  {
                    class: 'icon-btn small',
                    title: t('Delete'),
                    onclick: () => {
                      if (confirm(t('Delete "{name}"?', { name: lv.name }))) {
                        this.app.save.deleteCustom(lv.id);
                        this.renderPanel();
                      }
                    },
                  },
                  '✕',
                ),
              ),
            ),
          )
        : h('p', { class: 'muted' }, t('No saved levels.')),
    );
  }

  private renderSelection(s: Sel): void {
    const o = this.objectOf(s) as Record<string, number>;
    const f = (label: string, key: string, step = 0.25) => this.field(label, o[key], (v) => (o[key] = v), step);
    const rows: HTMLElement[] = [];
    switch (s.kind) {
      case 'target':
        rows.push(
          f('x', 'x'),
          f('y', 'y'),
          this.field(t('Radius'), o.r ?? TARGET_RADIUS, (v) => (o.r = Math.max(0.2, v)), 0.05),
        );
        break;
      case 'asteroid':
        rows.push(f('x', 'x'), f('y', 'y'), f(t('Radius'), 'r', 0.1));
        break;
      case 'wall':
        rows.push(f(t('Center x'), 'x'), f(t('Center y'), 'y'), f(t('Width'), 'w'), f(t('Height'), 'h'));
        break;
    }
    this.panel.replaceChildren(
      h('h2', null, t(KIND_LABEL[s.kind])),
      h('div', { class: 'field-grid' }, ...rows),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn small', onclick: () => this.select(null) }, t('← Level settings')),
        h('button', { class: 'btn small danger', onclick: () => this.remove(s) }, t('Delete')),
      ),
    );
  }

  // ───────────── Actions ─────────────

  private verify(): string {
    const d = this.draft;
    const sol = d.solution ?? [];
    if (d.targets.length === 0) return `<p class="bad">${t('Add at least one target.')}</p>`;
    if (sol.length === 0) return '<p class="muted">Write your solution (one shot per line) to check it.</p>';
    const fns: Fn[] = [];
    for (const [i, s] of sol.entries()) {
      const r = parseFormula(s);
      if (!r.ok) return `<p class="bad">Shot ${i + 1}: ${r.error.message}</p>`;
      fns.push(r.formula.fn);
    }
    const run = (): { hit: number; log: string[] } => {
      const destroyed = new Set<number>();
      const log: string[] = [];
      fns.forEach((fn, i) => {
        const r = simulateShot(fn, d, { destroyed });
        if (!r.ok) {
          log.push(`${t('Shot {n}', { n: i + 1 })}: ${r.error}`);
          return;
        }
        r.destroyed.forEach((k) => destroyed.add(k));
        log.push(`${t('Shot {n}', { n: i + 1 })}: ${t('{n} target(s)', { n: r.destroyed.length })} - ${endMessage(r.end)}`);
      });
      return { hit: destroyed.size, log };
    };
    const { hit, log } = run();
    const ok = hit === d.targets.length;
    const parNote = ok && sol.length > d.par ? `<p class="bad">${t('Warning: {n} shots, more than the 3-star goal ({par}).', { n: sol.length, par: d.par })}</p>` : '';
    return `<p class="${ok ? 'good' : 'bad'}">${ok ? t('OK:') : t('Fail:')} ${t('{hit} / {total} target(s) hit in {n} shot(s).', { hit, total: d.targets.length, n: sol.length })}</p>${parNote}<ul>${log.map((l) => `<li>${l}</li>`).join('')}</ul>`;
  }

  private test(): void {
    if (this.draft.targets.length === 0) {
      alert(t('Add at least one target before testing.'));
      return;
    }
    const lv = structuredClone(this.draft);
    this.app.go(new PlayScreen(this.app, lv, { isTest: true, onExit: () => this.app.go(this) }));
  }

  private saveDraft(): void {
    this.app.save.saveCustom(this.draft);
    this.dirty = false;
    this.renderPanel();
    this.app.audio.sfx('hint');
  }

  private confirmDiscard(): boolean {
    return !this.dirty || confirm(t('Discard unsaved changes?'));
  }

  private load(lv: Level): void {
    this.draft = structuredClone(lv);
    this.sel = null;
    this.dirty = false;
    this.renderPanel();
  }

  private leave(): void {
    if (this.confirmDiscard()) this.app.go(new MenuScreen(this.app));
  }

  private exportFile(): void {
    const json = JSON.stringify(this.draft, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const a = h('a', {
      href: URL.createObjectURL(blob),
      download: `${this.draft.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'level'}.json`,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  private importFile(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    file.text().then(
      (txt) => {
        try {
          if (this.confirmDiscard()) {
            this.load(sanitizeLevel(JSON.parse(txt)));
            this.dirty = true;
            this.updateStatus();
          }
        } catch (err) {
          alert(t('Import failed: {msg}', { msg: (err as Error).message }));
        }
      },
      () => alert(t('Could not read the file.')),
    );
  }

  // ───────────── Rendu ─────────────

  render(ctx: CanvasRenderingContext2D): void {
    const { w, h: hh, dpr } = this.app;
    drawBackground(ctx, w, hh, dpr, this.app.time);
    drawGrid(ctx, this.cam, w, hh, dpr);
    const cam = this.cam;
    const v = cam.view;
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    drawLevel(ctx, cam, this.draft, this.time, new Set());
    ctx.restore();
    drawShip(ctx, cam, 0, 0, this.app.time);

    // sélection
    if (this.sel) {
      ctx.save();
      ctx.strokeStyle = '#2563d9';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      const o = this.objectOf(this.sel);
      switch (this.sel.kind) {
        case 'target':
        case 'asteroid': {
          const r = (o.r ?? TARGET_RADIUS) + 0.15;
          ctx.beginPath();
          ctx.arc(cam.sx(o.x), cam.sy(o.y), r * cam.scale, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'wall':
          ctx.strokeRect(cam.sx(o.x - o.w / 2) - 4, cam.sy(o.y + o.h / 2) - 4, o.w * cam.scale + 8, o.h * cam.scale + 8);
          break;
      }
      ctx.setLineDash([]);
      for (const [, hx, hy] of this.handles(this.sel)) {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#1d1d1f';
        ctx.beginPath();
        ctx.rect(cam.sx(hx) - 5, cam.sy(hy) - 5, 10, 10);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // aperçus de création
    const drag = this.drag;
    ctx.save();
    if (drag && drag.mode === 'wall') {
      ctx.fillStyle = 'rgba(29,29,31,0.25)';
      ctx.strokeStyle = '#1d1d1f';
      const x = cam.sx(Math.min(drag.x0, drag.x1));
      const y = cam.sy(Math.max(drag.y0, drag.y1));
      ctx.fillRect(x, y, Math.abs(drag.x1 - drag.x0) * cam.scale, Math.abs(drag.y1 - drag.y0) * cam.scale);
      ctx.strokeRect(x, y, Math.abs(drag.x1 - drag.x0) * cam.scale, Math.abs(drag.y1 - drag.y0) * cam.scale);
    }
    // curseur et coordonnées
    const m = this.mouse;
    if (m && m.sx >= v.x && m.sx <= v.x + v.w && m.sy >= v.y && m.sy <= v.y + v.h) {
      const [x, y] = this.worldAt({ clientX: m.sx, clientY: m.sy, altKey: m.alt });
      if (this.tool !== 'select' && this.tool !== 'erase') {
        ctx.fillStyle = '#2563d9';
        ctx.beginPath();
        ctx.arc(cam.sx(x), cam.sy(y), 3, 0, Math.PI * 2);
        ctx.fill();
        if (this.tool === 'asteroid' || this.tool === 'target') {
          ctx.strokeStyle = 'rgba(37,99,217,0.5)';
          ctx.beginPath();
          ctx.arc(cam.sx(x), cam.sy(y), (this.tool === 'asteroid' ? 1 : TARGET_RADIUS) * cam.scale, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.font = `12px ${MONO}`;
      ctx.fillStyle = '#1d1d1f';
      ctx.fillText(`(${formatNumber(x)}, ${formatNumber(y)})`, m.sx + 12, m.sy - 10);
    }
    ctx.restore();
  }

}
