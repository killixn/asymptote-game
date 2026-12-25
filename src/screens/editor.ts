// Level editor, laid out like a level: the map in the middle, the tools on the
// left, and on the right the selected object, the level's texts, its solution
// (drawn on the map and checked as you type) and the saved levels.

import { unlockEarned } from '../game/achievements';
import type { App, Screen } from '../app';
import { MENU_TRACK } from '../audio/music';
import { TARGET_RADIUS, WORLD } from '../config';
import { LEVELS } from '../game/levels';
import { levelLink, sanitizeLevel, solutionClears } from '../game/levelcode';
import { levelShortcuts, simplerThanSolution } from '../game/shortcuts';
import { endMessage, simulateShot } from '../game/simulate';
import type { Level } from '../game/types';
import { parseFormula, type Fn } from '../math/formula';
import { formatNumber } from '../math/latex';
import { Camera } from '../render/camera';
import { drawBackground, drawFunction, drawGrid, drawLevel, drawShip, MONO } from '../render/draw';
import { h } from '../ui/dom';
import { TOOL_ICONS } from '../ui/tool-icons';
import { shortcutsButton, type Shortcut, type ShortcutGroup } from '../ui/shortcuts';
import { MenuScreen } from './menu';
import { PlayScreen, sideWidth, TOP_H } from './play';
import { layoutMode, panelChevron } from '../ui/layout';
import { localizeLevel, t } from '../i18n';

type Kind = 'target' | 'asteroid' | 'wall';
type Tool = 'select' | Kind | 'erase';
interface Sel {
  kind: Kind;
  i: number;
}
type Drag =
  | { mode: 'move'; sel: Sel; sx: number; sy: number; orig: Record<string, number>; saved: boolean }
  | { mode: 'handle'; sel: Sel; handle: string; saved: boolean }
  | { mode: 'wall'; x0: number; y0: number; x1: number; y1: number };

const TOOLBAR_W = 76;
const STATUS_H = 34;
/** Colours of the solution's shots on the map, in order. */
const SHOT_COLORS = ['#2563d9', '#1f9d55', '#c2410c', '#7c3aed'];

/** `short` is written under the icon, `label` is the tooltip. */
const TOOLS: { id: Tool; label: string; short: string; key: string }[] = [
  { id: 'select', label: 'Select / move', short: 'Select', key: '1' },
  { id: 'target', label: 'Target', short: 'Target', key: '2' },
  { id: 'asteroid', label: 'Obstacle', short: 'Obstacle', key: '3' },
  { id: 'wall', label: 'Wall (drag)', short: 'Wall', key: '4' },
  { id: 'erase', label: 'Eraser', short: 'Eraser', key: '5' },
];

const KIND_LABEL: Record<Kind, string> = {
  target: 'Target',
  asteroid: 'Obstacle',
  wall: 'Wall',
};

const LIST = { target: 'targets', asteroid: 'asteroids', wall: 'walls' } as const;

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

const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

export class EditorScreen implements Screen {
  private cam = new Camera();
  private draft: Level;
  private tool: Tool = 'select';
  private sel: Sel | null = null;
  private drag: Drag | null = null;
  private mouse: { sx: number; sy: number; alt: boolean } | null = null;
  private dirty = false;
  private time = 0;
  /** Undo and redo: the level as it was, as JSON. */
  private past: string[] = [];
  private future: string[] = [];
  /** The text field being typed in: one undo step per field, not per key. */
  private editing: EventTarget | null = null;
  private lastNudge = 0;
  /** The solution's shots, compiled, for the map and the check. */
  private shots: (Fn | null)[] = [];
  private showSolution = true;

  private root!: HTMLElement;
  private toolbar!: HTMLDivElement;
  private side!: HTMLElement;
  private selCard!: HTMLElement;
  private levelCard!: HTMLElement;
  private solutionCard!: HTMLElement;
  private filesCard!: HTMLElement;
  private report!: HTMLElement;
  private shortcutReport!: HTMLElement;
  private status!: HTMLElement;
  private nameEl!: HTMLElement;
  private countEl!: HTMLElement;
  private savedEl!: HTMLElement;
  private undoBtn!: HTMLButtonElement;
  private redoBtn!: HTMLButtonElement;
  private reportQueued = false;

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

  // ───────────── Life cycle ─────────────

  enter(): void {
    this.app.audio.playTrack(MENU_TRACK);
    this.toolbar = h('div', { class: 'editor-toolbar' });
    this.selCard = h('section', { class: 'briefing ed-card ed-sel' });
    this.levelCard = h('section', { class: 'briefing ed-card' });
    this.solutionCard = h('section', { class: 'briefing ed-card' });
    this.filesCard = h('section', { class: 'briefing ed-card' });
    this.report = h('div', { class: 'verify-report' });
    this.shortcutReport = h('div', { class: 'verify-report' });
    // on a phone held upright the panel folds into this bar, under the map
    const bar = h(
      'button',
      { class: 'ed-side-bar', onclick: () => this.side.classList.toggle('open') },
      h('span', { class: 'briefing-title' }, t('Level, solution and files')),
      h('span', { class: 'panel-spot' }),
      panelChevron(),
    );
    this.side = h('aside', { class: 'side-col ed-side' }, bar, this.selCard, this.levelCard, this.solutionCard, this.filesCard);
    this.status = h('div', { class: 'editor-status' });
    this.nameEl = h('div', { class: 'lvl-name' });
    this.countEl = h('div', { class: 'chip' });
    this.savedEl = h('div', { class: 'chip ed-saved' });
    this.undoBtn = h('button', { class: 'icon-btn', title: t('Undo (Ctrl+Z)'), onclick: () => this.undo() }, '↶');
    this.redoBtn = h('button', { class: 'icon-btn', title: t('Redo (Ctrl+Y)'), onclick: () => this.redo() }, '↷');
    this.root = h(
      'div',
      { class: 'screen play editor' },
      h(
        'header',
        { class: 'hud-top' },
        h('button', { class: 'icon-btn', title: t('Menu'), onclick: () => this.leave() }, '←'),
        h('div', { class: 'lvl' }, h('div', { class: 'lvl-label' }, t('Level editor')), this.nameEl),
        h('div', { class: 'spacer' }),
        shortcutsButton(() => this.shortcuts()),
        this.countEl,
        this.savedEl,
        this.undoBtn,
        this.redoBtn,
        this.linkButton(),
        h('button', { class: 'btn small', title: t('Save (Ctrl+S)'), onclick: () => this.saveDraft() }, t('Save')),
        h('button', { class: 'btn small primary', onclick: () => this.test() }, t('Test ▶')),
      ),
      this.toolbar,
      this.side,
      this.status,
    );
    this.app.ui.append(this.root);
    this.compileSolution();
    this.renderAll();
    this.layout();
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
    this.layout();
  }

  private layout(): void {
    const mode = layoutMode(this.app.w, this.app.h);
    const root = this.root;
    if (root) {
      root.classList.toggle('compact', mode !== 'wide');
      root.classList.toggle('portrait', mode === 'portrait');
      root.classList.toggle('landscape', mode === 'landscape');
    }
    if (root && mode !== 'wide') {
      // phones: the CSS places the pieces, the map takes the space left
      for (const el of [this.side, this.toolbar, this.status]) el.removeAttribute('style');
      const top = (mode === 'portrait' ? this.toolbar : root.querySelector('.hud-top'))!.getBoundingClientRect().bottom;
      if (mode === 'portrait') {
        const bar = this.side.querySelector('.ed-side-bar')!.getBoundingClientRect().height + 8;
        this.cam.fit({ x: 0, y: top, w: this.app.w, h: Math.max(80, this.app.h - top - bar) }, 8);
      } else {
        const x = this.toolbar.getBoundingClientRect().right;
        const right = this.side.getBoundingClientRect().left;
        this.cam.fit({ x, y: top, w: Math.max(80, right - x), h: this.app.h - top }, 8);
      }
      return;
    }
    const side = sideWidth(this.app.w);
    if (this.side) {
      Object.assign(this.side.style, { top: `${TOP_H}px`, bottom: `${STATUS_H}px`, width: `${side}px` });
      Object.assign(this.toolbar.style, { top: `${TOP_H}px`, width: `${TOOLBAR_W}px` });
      Object.assign(this.status.style, { left: `${TOOLBAR_W}px`, right: `${side + 16}px`, height: `${STATUS_H}px` });
    }
    this.cam.fit({ x: TOOLBAR_W, y: TOP_H, w: this.app.w - TOOLBAR_W - side - 16, h: this.app.h - TOP_H - STATUS_H }, 16);
  }

  update(dt: number): void {
    this.time += dt;
  }

  // ───────────── Undo ─────────────

  /** Remembers the level as it is, before a change. */
  private checkpoint(): void {
    this.past.push(JSON.stringify(this.draft));
    if (this.past.length > 100) this.past.shift();
    this.future = [];
    this.editing = null;
    this.renderHistory();
  }

  /** Before typing in a field: one undo step for the whole edit. */
  private fieldEdit(e: Event): void {
    if (this.editing === e.target) return;
    this.checkpoint();
    this.editing = e.target;
  }

  private undo(): void {
    const prev = this.past.pop();
    if (prev === undefined) return;
    this.future.push(JSON.stringify(this.draft));
    this.restore(prev);
  }

  private redo(): void {
    const next = this.future.pop();
    if (next === undefined) return;
    this.past.push(JSON.stringify(this.draft));
    this.restore(next);
  }

  private restore(json: string): void {
    this.draft = JSON.parse(json) as Level;
    if (this.sel && !this.draft[LIST[this.sel.kind]][this.sel.i]) this.sel = null;
    this.editing = null;
    this.dirty = true;
    this.compileSolution();
    this.renderAll();
    this.app.audio.sfx('click');
  }

  // ───────────── Tools and selection ─────────────

  private setTool(tool: Tool): void {
    this.tool = tool;
    if (tool !== 'select') this.select(null);
    this.renderToolbar();
    this.updateStatus();
  }

  private select(s: Sel | null): void {
    this.sel = s;
    this.renderSelection();
  }

  /** After a change to the level: status, chips, check. */
  private touch(): void {
    this.dirty = true;
    this.updateStatus();
    this.queueReport();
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
      const tg = d.targets[i];
      if (Math.hypot(x - tg.x, y - tg.y) < (tg.r ?? TARGET_RADIUS) + 0.15) return { kind: 'target', i };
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
        const tg = d.targets[s.i];
        return [['r', tg.x + (tg.r ?? TARGET_RADIUS), tg.y]];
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
    this.checkpoint();
    (this.draft[LIST[s.kind]] as unknown[]).splice(s.i, 1);
    if (this.sel && this.sel.kind === s.kind) this.select(null);
    this.touch();
  }

  /** Copies the selected object a little to the right, and selects the copy. */
  private duplicate(): void {
    if (!this.sel) return;
    this.checkpoint();
    const list = this.draft[LIST[this.sel.kind]] as unknown as Record<string, number>[];
    const copy = { ...list[this.sel.i] };
    copy.x = Math.min(WORLD.xMax, copy.x + 1);
    list.push(copy);
    this.select({ kind: this.sel.kind, i: list.length - 1 });
    this.touch();
    this.app.audio.sfx('click');
  }

  /** Moves the selection with the arrow keys; a run of presses is one undo step. */
  private nudge(dx: number, dy: number): void {
    if (!this.sel) return;
    const now = performance.now();
    if (now - this.lastNudge > 800) this.checkpoint();
    this.lastNudge = now;
    const o = this.objectOf(this.sel);
    o.x = Math.round((o.x + dx) * 100) / 100;
    o.y = Math.round((o.y + dy) * 100) / 100;
    this.renderSelection();
    this.touch();
  }

  private objectOf(s: Sel): Record<string, number> {
    return (this.draft[LIST[s.kind]] as unknown as Record<string, number>[])[s.i];
  }

  // ───────────── Mouse and keyboard ─────────────

  private pointerDown(e: PointerEvent): void {
    const v = this.cam.view;
    if (e.clientX < v.x || e.clientX > v.x + v.w || e.clientY < v.y || e.clientY > v.y + v.h) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const [x, y] = this.worldAt(e);
    const rawX = this.cam.wx(e.clientX);
    const rawY = this.cam.wy(e.clientY);
    const d = this.draft;
    switch (this.tool) {
      case 'select': {
        if (this.sel) {
          for (const [name, hx, hy] of this.handles(this.sel)) {
            if (Math.hypot(this.cam.sx(hx) - e.clientX, this.cam.sy(hy) - e.clientY) < 10) {
              this.drag = { mode: 'handle', sel: this.sel, handle: name, saved: false };
              return;
            }
          }
        }
        const hit = this.hitTest(rawX, rawY);
        this.select(hit);
        if (hit) this.drag = { mode: 'move', sel: hit, sx: x, sy: y, orig: { ...this.objectOf(hit) }, saved: false };
        break;
      }
      case 'target':
        this.checkpoint();
        d.targets.push({ x, y });
        this.touch();
        this.app.audio.sfx('click');
        break;
      case 'asteroid':
        this.checkpoint();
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
    // the undo step is taken on the first real move, not on a plain click
    if (!drag.saved) {
      this.checkpoint();
      drag.saved = true;
    }
    const o = this.objectOf(drag.sel);
    if (drag.mode === 'move') {
      o.x = drag.orig.x + (x - drag.sx);
      o.y = drag.orig.y + (y - drag.sy);
      this.touch();
      return;
    }
    // handles
    const raw = (v: number) => this.snap(v, e.altKey);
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
      this.checkpoint();
      this.draft.walls.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(0.2, Math.abs(x1 - x0)), h: Math.max(0.2, Math.abs(y1 - y0)) });
      this.touch();
      this.app.audio.sfx('click');
    } else if (drag.saved) {
      this.renderSelection();
    }
  }

  private keyDown(e: KeyboardEvent): void {
    const el = document.activeElement;
    const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === 's') {
      e.preventDefault();
      this.saveDraft();
      return;
    }
    if (typing) return;
    if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
      e.preventDefault();
      this.redo();
    } else if (mod && key === 'z') {
      e.preventDefault();
      this.undo();
    } else if (mod && key === 'd') {
      e.preventDefault();
      this.duplicate();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel) {
      e.preventDefault();
      this.remove(this.sel);
    } else if (e.key.startsWith('Arrow') && this.sel) {
      e.preventDefault();
      const step = e.shiftKey ? 1 : e.altKey ? 0.05 : 0.25;
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      const [dx, dy] = moves[e.key] ?? [0, 0];
      this.nudge(dx, dy);
    } else if (e.key === 'Escape') {
      if (this.sel) this.select(null);
      else this.setTool('select');
    } else if (!mod) {
      const tool = TOOLS.find((tt) => tt.key === e.key);
      if (tool) this.setTool(tool.id);
    }
  }

  shortcuts(): ShortcutGroup[] {
    return [
      { title: t('Tools'), keys: TOOLS.map((tool): Shortcut => [tool.key, t(tool.label)]) },
      {
        title: t('Selected object'),
        keys: [
          [t('Arrows'), t('move it by 0.25')],
          [`${t('Shift')}+${t('Arrows')}`, t('move it by 1')],
          [`Alt+${t('Arrows')}`, t('move it by 0.05')],
          ['Ctrl+D', t('duplicate it')],
          [`${t('Delete')} / ${t('Backspace')}`, t('delete it')],
          ['Esc', t('deselect it')],
        ],
      },
      {
        title: t('Level'),
        keys: [
          ['Ctrl+Z', t('undo')],
          ['Ctrl+Y / Ctrl+Shift+Z', t('redo')],
          ['Ctrl+S', t('save')],
          [t('Alt while placing'), t('free placement, off the grid')],
        ],
      },
    ];
  }

  // ───────────── Panels ─────────────

  private renderAll(): void {
    this.renderToolbar();
    this.renderSelection();
    this.renderLevel();
    this.renderSolution();
    this.renderFiles();
    this.updateStatus();
    this.renderHistory();
  }

  private renderHistory(): void {
    if (!this.undoBtn) return;
    this.undoBtn.disabled = this.past.length === 0;
    this.redoBtn.disabled = this.future.length === 0;
  }

  private renderToolbar(): void {
    this.toolbar.replaceChildren(
      ...TOOLS.map((tool) =>
        h(
          'button',
          {
            class: `tool-btn ${this.tool === tool.id ? 'active' : ''}`,
            title: `${t(tool.label)} (${tool.key})`,
            onclick: () => this.setTool(tool.id),
          },
          h('span', { class: 'tool-icon', html: TOOL_ICONS[tool.id] }),
          h('span', { class: 'tool-name' }, t(tool.short)),
          h('span', { class: 'tool-key' }, tool.key),
        ),
      ),
    );
  }

  private updateStatus(): void {
    const hints: Record<Tool, string> = {
      select: t('Click an object to select it, drag to move it.'),
      target: t('Click to place a target.'),
      asteroid: t('Click to place an obstacle, then resize it with the handle.'),
      wall: t('Drag to draw a wall.'),
      erase: t('Click an object to erase it.'),
    };
    this.status.textContent = hints[this.tool];
    const d = this.draft;
    this.nameEl.textContent = d.name || t('My level');
    this.countEl.textContent = t('{n} target(s)', { n: d.targets.length });
    this.savedEl.textContent = this.dirty ? t('unsaved changes') : t('saved');
    this.savedEl.classList.toggle('unsaved', this.dirty);
  }

  private card(el: HTMLElement, title: string, ...body: (HTMLElement | null)[]): void {
    el.replaceChildren(h('div', { class: 'briefing-head' }, h('span', { class: 'briefing-title' }, title)), ...body.filter((b): b is HTMLElement => b !== null));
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
          if (!Number.isFinite(v)) return;
          this.fieldEdit(e);
          onChange(v);
          this.touch();
        },
      }),
    );
  }

  private text(label: string, value: string, onChange: (v: string) => void, opts: { placeholder?: string; rows?: number; mono?: boolean } = {}): HTMLElement {
    const input = opts.rows
      ? h('textarea', { rows: String(opts.rows), placeholder: opts.placeholder ?? '', value, class: opts.mono ? 'mono' : '' })
      : h('input', { type: 'text', placeholder: opts.placeholder ?? '', value });
    input.addEventListener('input', (e) => {
      this.fieldEdit(e);
      onChange((e.target as HTMLInputElement | HTMLTextAreaElement).value);
      this.touch();
    });
    return h('label', { class: 'field wide' }, h('span', null, label), input);
  }

  private renderSelection(): void {
    const s = this.sel;
    this.selCard.hidden = !s;
    if (!s) return;
    const o = this.objectOf(s);
    const f = (label: string, key: string, step = 0.25) => this.field(label, o[key], (v) => (o[key] = v), step);
    const rows: HTMLElement[] = [];
    switch (s.kind) {
      case 'target':
        rows.push(f('x', 'x'), f('y', 'y'), this.field(t('Radius'), o.r ?? TARGET_RADIUS, (v) => (o.r = Math.max(0.2, v)), 0.05));
        break;
      case 'asteroid':
        rows.push(f('x', 'x'), f('y', 'y'), f(t('Radius'), 'r', 0.1));
        break;
      case 'wall':
        rows.push(f(t('Center x'), 'x'), f(t('Center y'), 'y'), f(t('Width'), 'w'), f(t('Height'), 'h'));
        break;
    }
    this.card(
      this.selCard,
      t(KIND_LABEL[s.kind]),
      h('div', { class: 'field-grid' }, ...rows),
      h(
        'div',
        { class: 'row wrap' },
        h('button', { class: 'btn small', title: 'Ctrl+D', onclick: () => this.duplicate() }, t('Duplicate')),
        h('button', { class: 'btn small danger', onclick: () => this.remove(s) }, t('Delete')),
        h('button', { class: 'btn small', title: 'Esc', onclick: () => this.select(null) }, t('Done')),
      ),
      h('p', { class: 'muted ed-tip' }, t('Arrow keys move it (Shift: by 1).')),
    );
  }

  private renderLevel(): void {
    const d = this.draft;
    this.card(
      this.levelCard,
      t('Level'),
      this.text(t('Name'), d.name, (v) => {
        d.name = v;
        this.renderFiles();
      }),
      h('div', { class: 'field-grid' }, this.field(t('Shots for 3 stars'), d.par, (v) => (d.par = Math.max(1, Math.round(v))), 1)),
      this.text(t('Intro message'), d.intro ?? '', (v) => (d.intro = v), { placeholder: t('Shown when the level starts'), rows: 2 }),
      this.text(t('Hints (one per line)'), d.hints.join('\n'), (v) => (d.hints = lines(v)), { placeholder: t('Three hints, vaguest first. The solution is shown after them.'), rows: 3 }),
    );
  }

  private renderSolution(): void {
    const d = this.draft;
    const toggle = h('input', { type: 'checkbox', checked: this.showSolution });
    toggle.addEventListener('change', () => (this.showSolution = toggle.checked));
    this.card(
      this.solutionCard,
      t('Solution'),
      this.text(
        t('One shot per line'),
        (d.solution ?? []).join('\n'),
        (v) => {
          d.solution = lines(v);
          this.compileSolution();
          this.shortcutReport.replaceChildren();
        },
        { placeholder: t('e.g. {f}', { f: '-0.1x(x - 10)' }), rows: 2, mono: true },
      ),
      h('label', { class: 'ed-check' }, toggle, t('Draw it on the map')),
      this.report,
      h('button', { class: 'btn small', onclick: () => this.findShortcuts() }, t('Look for a simpler answer')),
      this.shortcutReport,
    );
    this.updateReport();
  }

  private renderFiles(): void {
    const d = this.draft;
    const fileInput = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
    fileInput.addEventListener('change', () => this.importFile(fileInput));
    const saved = this.app.save.custom;
    const officialSelect = h(
      'select',
      {
        class: 'ed-select',
        onchange: (e: Event) => {
          const sel = e.target as HTMLSelectElement;
          const src = LEVELS.find((l) => l.id === sel.value);
          if (src && this.confirmDiscard()) this.load({ ...structuredClone(src), id: `custom-${Date.now().toString(36)}`, name: `${localizeLevel(src).name} (${t('copy')})`, world: undefined });
          else sel.value = '';
        },
      },
      h('option', { value: '' }, t('Start from an official level...')),
      ...LEVELS.map((l) => h('option', { value: l.id }, `${l.world}-${LEVELS.filter((x) => x.world === l.world).indexOf(l) + 1}  ${localizeLevel(l).name}`)),
    );
    this.card(
      this.filesCard,
      t('My levels'),
      // three equal buttons on one line; sharing the level is in the top bar
      h(
        'div',
        { class: 'ed-file-btns' },
        h('button', { class: 'btn small', title: t('Start an empty level'), onclick: () => this.confirmDiscard() && this.load(newLevel()) }, t('New')),
        h('button', { class: 'btn small', title: t('Open a level file (.json)'), onclick: () => fileInput.click() }, t('Import')),
        h('button', { class: 'btn small', title: t('Download this level as a file'), onclick: () => this.exportFile() }, t('Export')),
        fileInput,
      ),
      officialSelect,
      saved.length
        ? h(
            'div',
            { class: 'saved-list' },
            ...saved.map((lv) =>
              h(
                'div',
                { class: `saved-item ${lv.id === d.id ? 'current' : ''}` },
                h('button', { class: 'link', onclick: () => lv.id !== d.id && this.confirmDiscard() && this.load(lv) }, lv.id === d.id ? d.name || lv.name : lv.name),
                h(
                  'button',
                  {
                    class: 'icon-btn small',
                    title: t('Delete'),
                    onclick: () => {
                      if (confirm(t('Delete "{name}"?', { name: lv.name }))) {
                        this.app.save.deleteCustom(lv.id);
                        this.renderFiles();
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

  // ───────────── Solution ─────────────

  private compileSolution(): void {
    this.shots = (this.draft.solution ?? []).map((s) => {
      const r = parseFormula(s);
      return r.ok ? r.formula.fn : null;
    });
    this.queueReport();
  }

  /** The check runs at most once a frame, however fast things move. */
  private queueReport(): void {
    if (this.reportQueued || !this.report) return;
    this.reportQueued = true;
    requestAnimationFrame(() => {
      this.reportQueued = false;
      this.updateReport();
    });
  }

  /** Plays the solution on the level as it is now. */
  private updateReport(): void {
    const d = this.draft;
    const sol = d.solution ?? [];
    const out = (cls: string, text: string, list: string[] = []) =>
      this.report.replaceChildren(h('p', { class: cls }, text), ...(list.length ? [h('ul', null, ...list.map((l) => h('li', null, l)))] : []));
    if (d.targets.length === 0) return out('bad', t('Add at least one target.'));
    if (sol.length === 0) return out('muted', t('Write the shots that clear your level: they are checked as you type, shown to stuck players, and needed to share it.'));
    const destroyed = new Set<number>();
    const log: string[] = [];
    for (const [i, src] of sol.entries()) {
      const r = parseFormula(src);
      if (!r.ok) return out('bad', `${t('Shot {n}', { n: i + 1 })}: ${r.error.message}`);
      const res = simulateShot(r.formula.fn, d, { destroyed });
      if (!res.ok) {
        log.push(`${t('Shot {n}', { n: i + 1 })}: ${res.error}`);
        continue;
      }
      res.destroyed.forEach((k) => destroyed.add(k));
      log.push(`${t('Shot {n}', { n: i + 1 })}: ${t('{n} target(s)', { n: res.destroyed.length })} - ${endMessage(res.end)}`);
    }
    const ok = destroyed.size === d.targets.length;
    const head = `${ok ? t('OK:') : t('Fail:')} ${t('{hit} / {total} target(s) hit in {n} shot(s).', { hit: destroyed.size, total: d.targets.length, n: sol.length })}`;
    if (ok && sol.length > d.par) log.push(t('Warning: {n} shots, more than the 3-star goal ({par}).', { n: sol.length, par: d.par }));
    out(ok ? 'good' : 'bad', head, log);
  }

  /** Searches simpler shapes (lines, parabolas...) that would clear the level too. */
  private findShortcuts(): void {
    const d = this.draft;
    const sol = d.solution ?? [];
    const say = (cls: string, text: string, list: string[] = []) =>
      this.shortcutReport.replaceChildren(h('p', { class: cls }, text), ...(list.length ? [h('ul', null, ...list.map((l) => h('li', { class: 'mono' }, l)))] : []));
    this.updateReport();
    if (!this.report.querySelector('.good')) return say('bad', t('First write a solution that clears the level.'));
    const only = simplerThanSolution(sol);
    say('muted', t('Searching...'));
    // let the message show before the search, which takes a moment
    window.setTimeout(() => {
      // one example per shape is enough; "shot 2, line: 0.5x" reads "Shot 2: y = 0.5x"
      const found = levelShortcuts({ ...d, world: undefined, boss: undefined }, 2, 1, only).map((f) => {
        const m = /^(?:shot (\d+), )?\w+: (.*)$/.exec(f);
        return m ? `${m[1] ? `${t('Shot {n}', { n: m[1] })}: ` : ''}y = ${m[2]}` : f;
      });
      if (found.length === 0) say('good', t('No simpler shape clears it: players will need your idea.'));
      else say('bad', t('A simpler shape also clears it. Add an obstacle or move a target:'), found);
    }, 30);
  }

  // ───────────── Actions ─────────────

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
    unlockEarned(this.app.save, ['editor-save']);
    this.dirty = false;
    this.updateStatus();
    this.renderFiles();
    this.app.audio.sfx('hint');
  }

  private confirmDiscard(): boolean {
    return !this.dirty || confirm(t('Discard unsaved changes?'));
  }

  private load(lv: Level): void {
    this.draft = structuredClone(lv);
    this.sel = null;
    this.dirty = false;
    this.past = [];
    this.future = [];
    this.editing = null;
    this.compileSolution();
    this.shortcutReport.replaceChildren();
    this.renderAll();
  }

  private leave(): void {
    if (this.confirmDiscard()) this.app.go(new MenuScreen(this.app));
  }

  /** Copies a link that opens the level in the game, for anyone. */
  private linkButton(): HTMLButtonElement {
    const btn = h('button', { class: 'btn small', title: t('Copy a link that opens this level in the game') }, t('Copy link'));
    let timer = 0;
    btn.onclick = () => {
      if (!this.canShare()) return;
      const done = (label: string) => {
        btn.textContent = label;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => (btn.textContent = t('Copy link')), 2000);
      };
      void navigator.clipboard?.writeText(levelLink(this.draft)).then(
        () => done(t('Link copied!')),
        () => done(t('Copy failed')),
      );
    };
    return btn;
  }

  /** Sharing (link or file) needs a solution that clears the level. */
  private canShare(): boolean {
    if (this.draft.targets.length === 0) {
      alert(t('Add at least one target before sharing.'));
      return false;
    }
    if (!solutionClears(this.draft)) {
      alert(t('Clear your level before sharing it: write a solution that hits every target in the Solution box. It proves the level can be done, and helps stuck players.'));
      return false;
    }
    return true;
  }

  private exportFile(): void {
    if (!this.canShare()) return;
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

  // ───────────── Drawing ─────────────

  render(ctx: CanvasRenderingContext2D): void {
    const { w, h: hh, dpr } = this.app;
    drawBackground(ctx, w, hh, dpr, this.app.time);
    drawGrid(ctx, this.cam, w, hh, dpr);
    const cam = this.cam;
    const v = cam.view;
    // the solution under the objects, faint, one colour per shot
    if (this.showSolution) this.shots.forEach((fn, i) => fn && drawFunction(ctx, cam, fn, SHOT_COLORS[i % SHOT_COLORS.length], 2, 0.45));
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    drawLevel(ctx, cam, this.draft, this.time, new Set());
    ctx.restore();
    drawShip(ctx, cam, 0, 0, this.app.time);

    // selection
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

    // wall being drawn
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
    // cursor and coordinates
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
