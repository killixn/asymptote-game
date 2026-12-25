// Écran de jeu : saisie de la fonction, tir animé et sonifié, cibles,
// tracés fantômes, indices, étoiles.

import type { App, Screen } from '../app';
import { BASE_BPM, BOSS_FINAL_TRACK, BOSS_TRACK, trackForWorld } from '../audio/music';
import { BULLET_SPEED, MAX_GHOSTS, TARGET_RADIUS, WORLD } from '../config';
import { levelLabel, WORLDS } from '../game/levels';
import { golfChars, golfPar, starsFor, type TraceMode } from '../game/progress';
import { FAMILIES, familiesOf } from '../game/notebook';
import { endMessage, pointAt, simulateShot, type ShotEvent, type ShotResult } from '../game/simulate';
import type { Level, LevelGeometry } from '../game/types';
import { dailyShareText } from '../game/share';
import { dailyStats } from '../game/daily-stats';
import { shortcutsButton, type Shortcut, type ShortcutGroup } from '../ui/shortcuts';
import { difficultyName, formatWait, msToNextDaily } from '../game/daily';
import { achName, runAchievements, unlockEarned, type Achievement } from '../game/achievements';
import { afterShot, bossCentre, bossStart, bossWillMove, stageGeometry, totalTargets, type BossState, type BossStep } from '../game/boss';
import { Camera, type Bounds } from '../render/camera';
import {
  BULLSEYE,
  COLORS,
  drawBackground,
  drawBoss,
  drawBossBar,
  drawNextPositions,
  drawBullet,
  drawGrid,
  drawLevel,
  drawPath,
  drawShip,
  MONO,
  SANS,
} from '../render/draw';
import { Particles } from '../render/particles';
import { h, starsHtml } from '../ui/dom';
import { aimInfo, AimDial, type DialReading } from '../ui/dial';
import { FormulaInput } from '../ui/formula-input';
import { renderLatex } from '../ui/tex';
import { Keypad } from '../ui/keypad';
import { isCompact, layoutMode, layoutPlay, panelChevron, setPanelOpen } from '../ui/layout';
import { parseFormula } from '../math/formula';
import { Params } from '../ui/params';
import { ViewControl } from '../render/viewport';
import { lessonById, LESSONS } from '../game/lessons';
import { LessonView } from '../ui/lesson-view';
import { localizeLesson, localizeLevel, num, point, t as tr, worldText } from '../i18n';

export interface Ghost {
  result: ShotResult;
  formula: string;
}

/** A formula with its parameter values, as one line. */
const desc0 = (desc: string, src: string) => (desc ? `${src}   (${desc})` : src);

export interface PlayOptions {
  onExit: () => void;
  onNext?: () => void;
  ghosts?: Ghost[];
  history?: string[];
  /** Test depuis l'éditeur : pas d'enregistrement des étoiles. */
  isTest?: boolean;
  /** Golf: the score is the number of characters typed; no parameters. */
  golf?: boolean;
  /** Help shown so far on this level, kept when it restarts. */
  help?: Help;
  /**
   * Daily challenge: the one official run of the day (every shot is saved and
   * counts, no restart), or practice once it is won (nothing is saved or shared).
   */
  daily?: 'official' | 'practice';
  /** Name of the button that leaves the level from its end card (Levels by default). */
  exitLabel?: string;
}

/** What the player saw before clearing a level: nothing, hints, or the solution. */
type Help = 'none' | 'hints' | 'solution';

interface ActiveShot {
  r: ShotResult;
  miss: Miss | null;
  formula: string;
  start: number;
  ev: number;
  s: number;
  flying: boolean;
  done: boolean;
  doneReal: number;
}

export { BOTTOM_H, sideWidth, TOP_H } from '../ui/layout';

/** Closest point of a shot's path to (x, y). */
function closestOnPath(r: ShotResult, x: number, y: number): { d: number; px: number; py: number } {
  let best = { d: Infinity, px: r.xs[0] ?? 0, py: r.ys[0] ?? 0 };
  for (let i = 1; i < r.xs.length; i++) {
    const ax = r.xs[i - 1], ay = r.ys[i - 1], bx = r.xs[i], by = r.ys[i];
    const dx = bx - ax, dy = by - ay;
    const L = dx * dx + dy * dy;
    const t = L > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
    const px = ax + t * dx, py = ay + t * dy;
    const d = Math.hypot(px - x, py - y);
    if (d < best.d) best = { d, px, py };
  }
  return best;
}

interface Miss {
  tx: number;
  ty: number;
  px: number;
  py: number;
  /** Distance between the bullet and the target's edge. */
  gap: number;
  text: string;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  t0: number;
}
const TRACE_LABEL: Record<TraceMode, string> = { last3: 'last 3', last1: 'last 1', all: 'all', none: 'hidden' };
const traceLabel = (m: TraceMode) => tr(TRACE_LABEL[m]);

export class PlayScreen implements Screen {
  private cam = new Camera();
  private particles = new Particles();
  private time = 0;
  private timeScale = 1;
  private destroyed = new Set<number>();
  private visDestroyed = new Set<number>();
  /** Boss fights: where the fight stands, and the arena it gives. */
  private bossSt: BossState = bossStart();
  private geo: LevelGeometry;
  /** Weak points destroyed in the phases already cleared. */
  private killedBefore = 0;
  /** Message of the boss step just applied (kept when the notebook speaks too). */
  private bossNews = '';
  private shotsUsed = 0;
  private ghosts: Ghost[];
  private history: string[];
  private shot: ActiveShot | null = null;
  private state: 'aim' | 'firing' | 'over' = 'aim';
  private shipY = 0;
  private shipAngle = 0;
  private shake = 0;
  private hintsShown = 0;
  private help: Help = 'none';
  private aimAngle = 0;
  private aimStart = NaN;
  private mouse: { x: number; y: number } | null = null;
  private dial = new AimDial();

  private input!: FormulaInput;
  private root!: HTMLDivElement;
  private shotsEl!: HTMLDivElement;
  private tracesBtn!: HTMLButtonElement;
  private params!: Params;
  private miss: Miss | null = null;
  /** Shots of this run, for the replay on the win screen. */
  private run: { r: ShotResult; start: number; formula: string; geo: LevelGeometry; st: BossState; killed: number }[] = [];
  private finalBoss: { st: BossState; geo: LevelGeometry; killed: number } | null = null;
  /** Index of the shot being replayed, or -1. */
  private replaying = -1;
  private winCard: HTMLElement | null = null;
  /** Golf strokes: characters typed in this run. */
  private strokes = 0;
  /** False once an Arcade shot used slider parameters: its characters would not be a fair golf score. */
  private golfFair = true;
  /** Families added to the notebook during this run. */
  private newFamilies: string[] = [];
  private announced = new Set<string>();
  private view!: ViewControl;
  private floaters: Floater[] = [];
  /** Targets hit dead centre during this run (for the bullseye medal). */
  private bulls = new Set<number>();
  private targetsEl!: HTMLDivElement;
  /** "After your shot..." line in the briefing. */
  private nextEl!: HTMLElement;
  private briefBody!: HTMLDivElement;
  private guideEl!: HTMLElement;
  private hintBtn!: HTMLButtonElement;
  private toastEl!: HTMLDivElement;
  private overlay!: HTMLDivElement;
  private toastTimer = 0;
  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return this.opts.onExit();
    if (this.lesson) return;
    // shortcuts: Alt + key anywhere, or the bare key when no text field has focus
    const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if (e.ctrlKey || e.metaKey || (inField && !e.altKey)) return;
    const k = e.code;
    const act: Record<string, () => void> = {
      KeyR: () => this.restart(),
      KeyT: () => this.cycleTraces(),
      KeyH: () => this.showHint(),
      KeyG: () => {
        const id = this.level.lessons?.[0];
        if (id) this.openLesson(id);
      },
      Digit0: () => this.view.reset(),
      Equal: () => this.view.zoomCentre(1.4),
      Minus: () => this.view.zoomCentre(1 / 1.4),
    };
    if (act[k] && (this.state !== 'over' || k === 'KeyR')) {
      e.preventDefault();
      act[k]();
    }
  };
  private onMove = (e: PointerEvent) => {
    const v = this.cam.view;
    this.mouse =
      e.clientX >= v.x && e.clientX <= v.x + v.w && e.clientY >= v.y && e.clientY <= v.y + v.h
        ? { x: e.clientX, y: e.clientY }
        : null;
  };
  private onLeave = () => (this.mouse = null);
  /** On phones, touching the map folds the panel away. */
  private onMapDown = () => {
    if (isCompact(this.root)) setPanelOpen(this.root, false);
  };
  private keypad!: Keypad;
  /** The last shot's curve and formula, for the dial's reading after a miss. */
  private lastFn: ((x: number) => number) | null = null;
  private lastKey = '';
  private missReading: DialReading | null = null;
  private aimFn: ((x: number) => number) | null = null;

  constructor(
    private app: App,
    private level: Level,
    private opts: PlayOptions,
  ) {
    this.level = localizeLevel(level);
    this.help = opts.help ?? 'none';
    this.ghosts = opts.ghosts ?? [];
    if (this.help === 'solution') this.golfFair = false;
    this.history = opts.history ?? [];
    this.geo = stageGeometry(level, this.bossSt);
    this.view = new ViewControl(this.cam, app.canvas);
    if (opts.daily === 'official') this.resumeDaily();
  }

  private get dailyDate(): string {
    return this.level.id.slice('daily-'.length);
  }

  /** Coming back to today's official run: the shots already fired still count. */
  private resumeDaily(): void {
    const run = this.app.save.dailyRun(this.dailyDate);
    if (!run) return;
    for (const s of run.shots) {
      const r = parseFormula(s.formula);
      const res = r.ok ? simulateShot(r.formula.fn, this.geo, { destroyed: this.destroyed }) : null;
      if (res?.ok) this.ghosts.push({ result: res, formula: s.formula });
      for (const e of s.hits) {
        this.destroyed.add(e.index);
        this.visDestroyed.add(e.index);
      }
      this.shotsUsed++;
      if (this.history[this.history.length - 1] !== s.formula) this.history.push(s.formula);
    }
    while (this.ghosts.length > MAX_GHOSTS) this.ghosts.shift();
  }

  // ───────────── Interface ─────────────

  enter(): void {
    this.app.audio.setMood('aim');
    this.musicDrive();
    this.params = new Params(
      () => this.input.refresh(),
      (v) => this.app.audio.sfx('tick', v),
    );
    this.input = new FormulaInput({
      parse: (s) => (this.opts.golf ? parseFormula(s) : this.params.parse(s)),
      placeholder: tr('type your function, then Enter'),
      history: this.history,
      onSubmit: () => this.fire(),
      onChange: (r) => this.onAimChange(r && r.ok ? r.formula.fn : null),
    });
    this.shotsEl = h('div', { class: 'chip shots', title: tr('Stars you get if this shot clears the level') });
    this.tracesBtn = h('button', { class: 'chip chip-btn-traces', title: tr('Which ghost traces to show (Alt+T)'), onclick: () => this.cycleTraces() });
    this.targetsEl = h('div', { class: 'chip', title: tr('Targets destroyed') });
    this.hintBtn = h('button', { class: 'btn small hint-btn', title: 'Alt+H', onclick: () => this.showHint() }, tr('Hint'));
    this.briefBody = h('div', { class: 'briefing-body' });
    this.guideEl = h('section', { class: 'guide-box hidden' });
    this.toastEl = h('div', { class: 'toast' });
    this.overlay = h('div', { class: 'overlay hidden' });

    this.root = h(
      'div',
      { class: 'screen play play-level' },
      h(
        'header',
        { class: 'hud-top' },
        h('button', { class: 'icon-btn', title: tr('Quit (Esc)'), onclick: () => this.opts.onExit() }, '←'),
        h(
          'div',
          { class: 'lvl' },
          h(
            'div',
            { class: 'lvl-label' },
            this.opts.isTest ? tr('Level test') : `${this.opts.golf ? `${tr('Golf')} - ` : ''}${levelLabel(this.level)}${this.opts.daily === 'practice' ? ` - ${tr('Practice')}` : ''}`,
          ),
          h('div', { class: 'lvl-name' }, this.level.name),
        ),
        h('div', { class: 'spacer' }),
        this.targetsEl,
        this.tracesBtn,
        this.shotsEl,
        shortcutsButton(() => this.shortcuts()),
        // phones: the briefing is a card over the map, opened here
        h('button', { class: 'icon-btn brief-btn', title: tr('Briefing'), onclick: () => this.root.querySelector('.side-col')?.classList.toggle('open') }, 'i'),
        this.opts.daily === 'official' ? null : h('button', { class: 'icon-btn', title: tr('Restart (Alt+R)'), onclick: () => this.restart() }, '↺'),
      ),
      this.toastEl,
      h(
        'aside',
        // open at first: on phones it folds once the player fires or touches the map
        { class: 'side-col open' },
        this.params.el,
        h(
          'section',
          { class: 'briefing' },
          h(
            'div',
            { class: 'briefing-head', onclick: (e: Event) => this.togglePanel(e) },
            h('span', { class: 'briefing-title' }, tr('Briefing')),
            h('span', { class: 'panel-spot' }),
            panelChevron(),
          ),
          this.briefBody,
          this.hintTotal() ? this.hintBtn : null,
        ),
        this.guideEl,
      ),
      h(
        'footer',
        { class: 'console' },
        this.dial.el,
        this.dial.lineEl,
        h(
          'div',
          { class: 'aim' },
          this.input.el,
          h('button', { class: 'btn primary fire', onclick: () => this.fire() }, tr('Fire'), h('kbd', null, tr('Enter'))),
        ),
        (this.keypad = new Keypad(
          () => (this.state === 'aim' ? this.input : null),
          () => {
            this.app.audio.sfx('key');
            this.foldBrief();
          },
        )).el,
      ),
      this.overlay,
    );
    this.app.ui.append(this.root);
    // the briefing card leaves as soon as the player starts typing
    this.input.input.addEventListener('input', () => this.foldBrief());
    // the parameters, under the map on phones, change the room left for it
    this.consoleWatch = new ResizeObserver(() => this.resize());
    this.consoleWatch.observe(this.root.querySelector('.console')!);
    this.briefBody.append(h('p', { class: 'intro' }, this.level.intro || tr('Hit every target.')));
    if (this.level.noHelp) this.briefBody.append(h('p', { class: 'muted no-help' }, tr('No hints and no solution: every day, it is up to you.')));
    if (this.opts.daily === 'official') this.briefBody.append(h('p', { class: 'muted no-help' }, tr('One try a day: every shot counts, even if you leave and come back.')));
    if (this.opts.daily === 'practice') this.briefBody.append(h('p', { class: 'muted no-help' }, tr('Practice: this run is not counted, and cannot be shared.')));
    this.nextEl = h('p', { class: 'next-move hidden' });
    this.briefBody.append(this.nextEl);
    this.refreshHud();
    this.dial.set(aimInfo(null));
    this.buildGuides();
    if (!this.opts.isTest && this.app.save.settings.autoGuides) setTimeout(() => this.openUnseen(), 250);
    window.addEventListener('keydown', this.onKey);
    this.app.canvas.addEventListener('pointermove', this.onMove);
    this.app.canvas.addEventListener('pointerleave', this.onLeave);
    this.app.canvas.addEventListener('pointerdown', this.onMapDown);
    this.view.attach();
    setTimeout(() => this.input.focus(), 50);
  }

  exit(): void {
    this.consoleWatch?.disconnect();
    window.removeEventListener('keydown', this.onKey);
    this.lesson?.close();
    this.app.canvas.removeEventListener('pointermove', this.onMove);
    this.app.canvas.removeEventListener('pointerleave', this.onLeave);
    this.app.canvas.removeEventListener('pointerdown', this.onMapDown);
    this.view.detach();
    this.app.audio.toneStop();
    this.app.audio.duck(false);
    this.app.audio.setMood('menu');
    this.app.audio.setTempo(BASE_BPM);
    window.clearTimeout(this.toastTimer);
  }

  resize(): void {
    if (!this.root) return;
    const compact = layoutMode(this.app.w, this.app.h) !== 'wide';
    // on phones the parameters sit just above the formula (the panel is a card
    // that comes and goes), and the traces button in the card's title bar
    const params = this.params.el;
    const aim = this.root.querySelector('.console .aim');
    const side = this.root.querySelector('.side-col');
    if (compact && aim && params.nextSibling !== aim) aim.before(params);
    else if (!compact && side && side.firstChild !== params) side.prepend(params);
    const { mode, map } = layoutPlay(this.root, this.app.w, this.app.h, this.keypad, [this.input]);
    const spot = mode === 'wide' ? this.shotsEl : this.root.querySelector('.briefing .panel-chevron');
    if (spot && this.tracesBtn.nextSibling !== spot) spot.parentElement?.insertBefore(this.tracesBtn, spot);
    const key = `${map.x},${map.y},${map.w},${map.h}`;
    if (key === this.mapKey) return;
    this.mapKey = key;
    this.cam.fit(map, mode === 'wide' ? 14 : 8, mode === 'wide' ? WORLD : this.levelBounds());
    this.view.fitted();
  }

  private mapKey = '';
  private consoleWatch: ResizeObserver | null = null;

  /**
   * Phones: a narrow map shows the level from the cannon to its last object
   * rather than the whole world, which makes everything larger. A boss moves
   * around: it keeps the whole world.
   */
  private levelBounds(): Bounds {
    if (this.level.boss) return WORLD;
    let right = 0;
    for (const t of this.geo.targets) right = Math.max(right, t.x + (t.r ?? TARGET_RADIUS));
    for (const a of this.geo.asteroids) right = Math.max(right, a.x + a.r);
    for (const w of this.geo.walls) right = Math.max(right, w.x + w.w / 2);
    return { ...WORLD, xMax: Math.min(WORLD.xMax, Math.max(12, right + 1.5)) };
  }

  /** Phones: the briefing card goes away once the player is busy. */
  private foldBrief(): void {
    if (isCompact(this.root)) setPanelOpen(this.root, false);
  }

  /** Phones: the panel's title bar opens or folds it (not when its traces button is used). */
  private togglePanel(e: Event): void {
    if (!isCompact(this.root) || (e.target as HTMLElement).closest('.chip-btn-traces')) return;
    this.root.querySelector('.side-col')?.classList.toggle('open');
  }

  /** What will move after the next shot, in words (the graph shows it dashed). */
  private nextMoveText(): string {
    const b = this.level.boss;
    if (b) {
      const st = this.bossSt;
      const ph = b.phases[st.phase];
      const parts: string[] = [];
      if (bossWillMove(this.level, st)) {
        const [x0, y0] = bossCentre(this.level, st);
        const [x1, y1] = bossCentre(this.level, { ...st, turn: st.turn + 1 });
        const n = (v: number) => String(Math.round(Math.abs(v) * 100) / 100);
        const dir = [
          y1 > y0 ? tr('up {n}', { n: n(y1 - y0) }) : y1 < y0 ? tr('down {n}', { n: n(y1 - y0) }) : '',
          x1 > x0 ? tr('right {n}', { n: n(x1 - x0) }) : x1 < x0 ? tr('left {n}', { n: n(x1 - x0) }) : '',
        ]
          .filter(Boolean)
          .join(tr(' and '));
        parts.push(tr('After your shot, {name} moves {dir} (dashed).', { name: b.name, dir }));
      }
      if (ph.regen) parts.push(tr('Its weak points regrow unless one shot hits them all.'));
      return parts.join(' ');
    }
    return '';
  }

  private refreshHud(): void {
    const next = this.shotsUsed + 1;
    if (this.nextEl) {
      const txt = this.nextMoveText();
      this.nextEl.textContent = txt;
      this.nextEl.classList.toggle('hidden', !txt);
    }
    if (this.opts.golf) {
      this.shotsEl.innerHTML = `<span class="shot-num">${tr('Golf')}</span> <b>${this.strokes}</b> ${tr('chars')} <span class="shot-num">par ${golfPar(this.level.solution)}</span>`;
      this.shotsEl.title = tr('Golf: every character you fire counts. Fewer is better.');
    } else this.shotsEl.innerHTML = `<span class="shot-num">${tr('Shot {n}', { n: next })}</span>${starsHtml(starsFor(next, this.level.par))}`;
    this.tracesBtn.textContent = tr('Traces: {mode}', { mode: traceLabel(this.app.save.settings.traces) });
    this.targetsEl.innerHTML = `<span class="diamond">◉</span> ${this.killedBefore + this.visDestroyed.size} / ${totalTargets(this.level)}`;
    const n = this.level.hints.length;
    const total = this.hintTotal();
    this.hintBtn.textContent =
      this.hintsShown < n ? tr('Hint {i}/{n}', { i: this.hintsShown + 1, n }) : this.hintsShown < total ? tr('Show the solution') : tr('Solution shown');
    this.hintBtn.classList.toggle('solution', this.hintsShown >= n && this.hintsShown < total);
    this.hintBtn.disabled = this.hintsShown >= total;
  }

  private lesson: LessonView | null = null;

  /** Side box: the guides for this level, plus all the others folded away. */
  private buildGuides(): void {
    const own = (this.level.lessons ?? []).map(lessonById).filter((l) => l !== undefined);
    const others = LESSONS.filter((l) => !own.includes(l));
    const link = (l: (typeof LESSONS)[number]) =>
      h(
        'button',
        { class: 'guide-link', onclick: () => this.openLesson(l.id) },
        h('span', null, localizeLesson(l).title),
        this.app.save.lessonSeen(l.id) ? null : h('span', { class: 'new' }, tr('NEW')),
      );
    this.guideEl.replaceChildren(
      h('div', { class: 'briefing-title' }, tr('Guides')),
      ...own.map(link),
      h('details', { class: 'more-guides' }, h('summary', null, own.length ? tr('More guides') : tr('All guides')), ...others.map(link)),
    );
    // no lesson in a challenge: the box is not shown at all
    this.guideEl.classList.toggle('hidden', !!this.level.noHelp);
  }

  shortcuts(): ShortcutGroup[] {
    const help = !this.level.noHelp;
    return [
      {
        title: tr('Shooting'),
        keys: [
          [tr('Enter'), tr('fire; during a shot, speed it up')],
          [tr('Up / Down'), tr('previous formulas')],
          ...(this.opts.daily === 'official' ? [] : ([['Alt+R', tr('restart (keeps your formulas)')]] as Shortcut[])),
          ['Alt+T', tr('which traces to show')],
          ...(help
            ? ([
                ['Alt+H', tr('next hint')],
                ['Alt+G', tr('open the guide')],
              ] as Shortcut[])
            : []),
        ],
      },
      {
        title: tr('Map'),
        keys: [
          [tr('Wheel'), tr('zoom, then drag to move')],
          ['Alt+= / Alt+-', tr('zoom in / out')],
          ['Alt+0', tr('or double-click: whole map')],
          ['Esc', this.opts.isTest ? tr('back to the editor') : tr('leave the level')],
        ],
      },
    ];
  }

  /** Opens the level's guides the player has not seen yet, one after the other. */
  private openUnseen(): void {
    const unseen = (this.level.lessons ?? []).find((id) => !this.app.save.lessonSeen(id));
    if (unseen) this.openLesson(unseen, 0, true);
  }

  private openLesson(id: string, start = 0, chain = false): void {
    const l = lessonById(id);
    if (!l || this.lesson) return;
    this.app.save.markLessonSeen(id);
    this.lesson = new LessonView(l, {
      start,
      onClose: () => {
        this.lesson = null;
        this.buildGuides();
        if (chain && this.state === 'aim') setTimeout(() => this.openUnseen(), 150);
        if (this.state === 'aim') this.input.focus();
      },
      onUse: this.state === 'aim' ? (f) => (this.input.value = f) : undefined,
    });
    this.root.append(this.lesson.el);
  }

  private onAimChange(fn: ((x: number) => number) | null): void {
    const info = aimInfo(fn);
    this.aimFn = fn;
    this.refreshDial();
    this.aimAngle = Number.isFinite(info.angle) ? info.angle : 0;
    this.aimStart = info.start;
  }

  /** The formula of the field with its parameters: tells whether it is still the last shot. */
  private aimKey(): string {
    return `${this.input.value.trim()}|${this.params.describe()}`;
  }

  /** After a miss, the dial reads the last curve until the formula is changed. */
  private refreshDial(): void {
    // in flight the dial follows the bullet
    if (this.state === 'firing') return;
    if (this.missReading && this.aimKey() === this.lastKey) this.dial.read(this.missReading);
    else this.dial.set(aimInfo(this.aimFn), this.aimFn);
  }

  /** The dial's reading for a missed shot: the curve at the x of the nearest target. */
  private readMiss(): DialReading | null {
    const m = this.miss;
    const fn = this.lastFn;
    if (!m || !fn) return null;
    const fx = fn(m.tx);
    const e = 1e-4;
    return { kind: 'miss', x: m.tx, fx, target: m.ty, slope: (fn(m.tx + e) - fn(m.tx - e)) / (2 * e), hit: false };
  }

  /** Three hints that guide the reasoning, then the solution. */
  private hintTotal(): number {
    if (this.level.noHelp) return 0;
    return this.level.hints.length + (this.level.solution?.length ? 1 : 0);
  }

  private showHint(): void {
    if (this.hintsShown >= this.hintTotal()) return;
    const isSolution = this.hintsShown >= this.level.hints.length;
    const text = isSolution ? (this.level.solution ?? []).map((f) => `y = ${f}`).join(tr(', then ')) : this.level.hints[this.hintsShown];
    this.hintsShown++;
    this.help = isSolution ? 'solution' : this.help === 'none' ? 'hints' : this.help;
    // a copied solution is no golf score either
    if (isSolution) this.golfFair = false;
    this.briefBody.querySelectorAll('.hint-item.latest').forEach((e) => e.classList.remove('latest'));
    this.briefBody.append(
      h(
        'div',
        { class: 'hint-item latest' },
        h('span', { class: 'hint-num' }, isSolution ? '=' : String(this.hintsShown)),
        h('p', { class: isSolution ? 'hint-formula' : '' }, text),
      ),
    );
    this.briefBody.scrollTop = this.briefBody.scrollHeight;
    this.refreshHud();
    this.app.audio.sfx('hint');
    this.input.focus();
  }

  private toast(msg: string, kind: 'error' | 'info' = 'info'): void {
    this.toastEl.textContent = msg;
    this.toastEl.className = `toast show ${kind}`;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toastEl.className = 'toast'), 3800);
  }

  // ───────────── Tir ─────────────

  private fire(): void {
    this.app.audio.unlock();
    if (this.state === 'firing') {
      this.timeScale = 4; // Entrée pendant le vol : accélère
      return;
    }
    if (this.state !== 'aim') return;
    if (isCompact(this.root)) setPanelOpen(this.root, false);
    const res = this.input.result ?? this.params.parse(this.input.value);
    if (!res.ok) {
      this.input.flashError();
      this.toast(res.error.message, 'error');
      this.app.audio.sfx('error');
      return;
    }
    const r = simulateShot(res.formula.fn, this.geo, { destroyed: this.destroyed });
    if (!r.ok) {
      this.input.flashError();
      this.toast(r.error ?? tr('Cannot fire.'), 'error');
      this.app.audio.sfx('error');
      return;
    }
    this.shotsUsed++;
    this.strokes += golfChars(this.input.value);
    if (this.params.describe()) this.golfFair = false;
    if (r.destroyed.length > 0 && !this.opts.isTest) {
      for (const fam of familiesOf(res.formula.node)) {
        if (this.app.save.noteFamily(fam, this.params.describe() && !this.opts.golf ? `${this.input.value.trim()}  (${this.params.describe()})` : this.input.value.trim(), this.level.name)) this.newFamilies.push(fam);
      }
    }
    const src = this.input.value.trim();
    if (this.history[this.history.length - 1] !== src) this.history.push(src);
    // saved before it lands: leaving during the flight does not cancel a shot
    if (this.opts.daily === 'official') {
      const hits = r.events.filter((ev) => ev.kind === 'target').map((ev) => ({ index: ev.index, bull: (ev.precision ?? 1) < BULLSEYE }));
      this.app.save.addDailyShot(this.dailyDate, { formula: desc0(this.params.describe(), src), hits });
    }
    r.destroyed.forEach((i) => this.destroyed.add(i));
    this.miss = null;
    this.lastFn = res.formula.fn;
    this.lastKey = this.aimKey();
    this.missReading = null;
    const pendingMiss = this.computeMiss(r);
    const desc = this.params.describe();
    this.run.push({
      r,
      start: this.time,
      formula: desc ? `${src}   (${desc})` : src,
      geo: this.geo,
      st: this.bossSt,
      killed: this.killedBefore,
    });
    this.shot = { r, miss: pendingMiss, formula: desc ? `${src}   (${desc})` : src, start: this.time, ev: 0, s: 0, flying: false, done: false, doneReal: 0 };
    this.state = 'firing';
    this.input.setDisabled(true);
    this.refreshHud();
    if (Math.abs(r.startY) > 0.05) this.app.audio.sfx('rail');
  }

  private handleEvent(ev: ShotEvent): void {
    const a = this.app.audio;
    switch (ev.kind) {
      case 'target': {
        const t = this.geo.targets[ev.index];
        this.visDestroyed.add(ev.index);
        this.particles.burst(t.x, t.y, { count: 10, speed: 3, rgb: COLORS.targetRgb, size: 0.07, life: 0.5 });
        this.particles.ring(t.x, t.y, (t.r ?? TARGET_RADIUS) * 2.5, COLORS.targetRgb, 0.4);
        const p = ev.precision ?? 1;
        const bull = p < BULLSEYE;
        a.hitNote(ev.x, bull);
        if (bull) {
          this.bulls.add(this.bossSt.phase * 100 + ev.index);
          this.particles.ring(ev.x, ev.y, (t.r ?? TARGET_RADIUS) * 4, COLORS.targetRgb, 0.6);
        }
        this.musicDrive();
        this.floaters.push({ x: ev.x, y: ev.y + (t.r ?? TARGET_RADIUS) * 1.6, t0: this.app.time, text: bull ? tr('Bullseye!') : p < 0.75 ? tr('Hit') : tr('Close one!') });
        this.refreshHud();
        if (this.visDestroyed.size === this.geo.targets.length) {
          this.timeScale = Math.max(this.timeScale, 2.5);
          const b = this.level.boss;
          if (b) {
            const last = this.bossSt.phase === b.phases.length - 1;
            const [bx, by] = bossCentre(this.level, this.bossSt);
            this.particles.burst(bx, by, { count: last ? 40 : 22, speed: last ? 6 : 4, rgb: '29,29,31', size: 0.09, life: 0.9 });
            this.particles.ring(bx, by, b.r * (last ? 1.6 : 1.2), '29,29,31', 0.7);
            if (this.app.save.settings.shake) this.shake = last ? 0.35 : 0.2;
          }
        }
        break;
      }
    }
  }

  private endShot(r: ShotResult): void {
    const a = this.app.audio;
    a.toneStop();
    a.duck(false);
    const allDone = this.destroyed.size === this.geo.targets.length;
    if (r.end.reason === 'out' || r.end.reason === 'too-long') {
      a.sfx('out', 0, r.end.x);
    } else {
      this.particles.burst(r.end.x, r.end.y, { count: 12, speed: 3, rgb: COLORS.axis, size: 0.06, life: 0.5 });
      this.particles.ring(r.end.x, r.end.y, 0.9, COLORS.axis, 0.35);
      a.sfx('explode', 0, r.end.x);
      if (this.app.save.settings.shake) this.shake = 0.2;
    }
    const miss = this.shot?.miss ?? null;
    if (r.end.reason === 'undefined' && this.replaying < 0 && !this.opts.isTest) unlockEarned(this.app.save, ['h-undefined']);
    if (!allDone && this.replaying < 0) this.toast(miss ? `${miss.text}. ${endMessage(r.end)}` : endMessage(r.end), r.end.reason === 'out' ? 'info' : 'error');
    this.miss = miss;
  }

  /** For a shot that leaves targets standing: how far it passed from the one to aim at. */
  private computeMiss(r: ShotResult): Miss | null {
    const left = this.geo.targets.map((t, i) => ({ t, i })).filter(({ i }) => !this.destroyed.has(i));
    if (left.length === 0) return null;
    const pool = left;
    let best: Miss | null = null;
    let bestD = Infinity;
    for (const { t } of pool) {
      const c = closestOnPath(r, t.x, t.y);
      if (c.d >= bestD) continue;
      bestD = c.d;
      const gap = Math.max(0.1, Math.round((c.d - (t.r ?? TARGET_RADIUS)) * 10) / 10);
      const dx = c.px - t.x;
      const dy = c.py - t.y;
      const where = Math.abs(dy) >= Math.abs(dx) ? (dy > 0 ? 'above' : 'below') : dx > 0 ? 'to the right of' : 'to the left of';
      best = { tx: t.x, ty: t.y, px: c.px, py: c.py, gap, text: tr(`Missed by {gap}: passed ${where} the target {p}`, { gap: num(gap), p: point(t.x, t.y) }) };
    }
    return best;
  }

  /** Dashed red segment between the missed target and the closest point of the last shot. */
  private drawMiss(ctx: CanvasRenderingContext2D): void {
    const m = this.miss;
    if (!m || this.state !== 'aim') return;
    const cam = this.cam;
    const ax = cam.sx(m.tx), ay = cam.sy(m.ty), bx = cam.sx(m.px), by = cam.sy(m.py);
    ctx.save();
    ctx.strokeStyle = COLORS.target;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.target;
    ctx.beginPath();
    ctx.arc(bx, by, 3, 0, Math.PI * 2);
    ctx.fill();
    const gap = m.gap;
    ctx.font = `600 12px ${MONO}`;
    ctx.textBaseline = 'middle';
    const label = `${gap}`;
    const tw = ctx.measureText(label).width;
    const mx = (ax + bx) / 2 + 8, my = (ay + by) / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(mx - 3, my - 9, tw + 6, 18);
    ctx.fillStyle = COLORS.target;
    ctx.fillText(label, mx, my);
    ctx.restore();
  }

  private drawFloaters(ctx: CanvasRenderingContext2D): void {
    const now = this.app.time;
    this.floaters = this.floaters.filter((f) => now - f.t0 < 1.4);
    ctx.save();
    ctx.font = `700 15px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.floaters) {
      const k = (now - f.t0) / 1.4;
      ctx.globalAlpha = Math.min(1, (1 - k) * 2);
      const x = this.cam.sx(f.x);
      const y = this.cam.sy(f.y) - k * 24;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.text === tr('Bullseye!') ? COLORS.target : COLORS.ink;
      ctx.fillText(f.text, x, y);
    }
    ctx.restore();
  }

  private startReplay(): void {
    if (this.run.length === 0) return;
    this.overlay.classList.add('hidden');
    this.finalBoss = { st: this.bossSt, geo: this.geo, killed: this.killedBefore };
    this.destroyed.clear();
    this.visDestroyed.clear();
    this.miss = null;
    this.state = 'firing';
    this.replaying = 0;
    this.replayNext();
  }

  private replayNext(): void {
    const n = this.run.length;
    if (this.replaying >= n) {
      this.replaying = -1;
      this.timeScale = 1;
      this.state = 'over';
      if (this.finalBoss) {
        this.bossSt = this.finalBoss.st;
        this.geo = this.finalBoss.geo;
        this.killedBefore = this.finalBoss.killed;
      }
      if (this.winCard) this.showOverlay(this.winCard);
      return;
    }
    const e = this.run[this.replaying];
    this.time = e.start;
    this.geo = e.geo;
    this.bossSt = e.st;
    this.killedBefore = e.killed;
    this.destroyed = new Set([...e.st.destroyed, ...e.r.destroyed]);
    this.visDestroyed = new Set(e.st.destroyed);
    this.shot = { r: e.r, miss: null, formula: e.formula, start: this.time, ev: 0, s: 0, flying: false, done: false, doneReal: 0 };
    this.timeScale = 0.5;
    this.toast(`${tr('Replay {i}/{n}', { i: this.replaying + 1, n })}:  y = ${e.formula}`);
  }

  private settle(): void {
    if (this.replaying >= 0) {
      this.shot = null;
      this.replaying++;
      return this.replayNext();
    }
    const shot = this.shot!;
    this.ghosts.push({ result: shot.r, formula: shot.formula });
    while (this.ghosts.length > MAX_GHOSTS) this.ghosts.shift();
    this.shot = null;
    this.timeScale = 1;
    const step = afterShot(this.level, this.bossSt, shot.r.destroyed);
    if (step.won) return this.win();
    this.applyBossStep(step);
    this.musicDrive();
    this.app.audio.setMood('aim');
    const fresh = this.newFamilies.filter((f) => !this.announced.has(f));
    if (fresh.length) {
      fresh.forEach((f) => this.announced.add(f));
      const note = tr('New in your notebook: {list}', { list: fresh.map((f) => tr(FAMILIES.find((x) => x.id === f)?.name ?? f)).join(', ') });
      // a boss phase message stays first
      this.toast(this.bossNews ? `${this.bossNews}  ${note}.` : note);
    }
    this.bossNews = '';
    this.state = 'aim';
    this.missReading = this.readMiss();
    this.refreshDial();
    this.input.setDisabled(false);
    this.input.focus();
    // on a computer the last formula is selected, to be replaced or edited; on a
    // phone a selection brings up handles over the field: the caret goes to the end
    const field = this.input.input;
    if (isCompact(this.root)) field.setSelectionRange(field.value.length, field.value.length);
    else field.select();
  }

  update(dt: number): void {
    // the bullet speed setting applies to the shots, not to the replay
    const fast = this.shot && this.replaying < 0 ? this.app.save.settings.speed : 1;
    this.time += dt * this.timeScale * fast;
    this.particles.update(dt * Math.min(this.timeScale, 2));
    this.shake = Math.max(0, this.shake - dt);
    const shot = this.shot;
    if (!shot) {
      this.shipY += (0 - this.shipY) * Math.min(1, dt * 6);
      this.shipAngle += (this.aimAngle - this.shipAngle) * Math.min(1, dt * 10);
      this.dial.draw(dt);
      return;
    }
    this.dial.draw(dt);
    const r = shot.r;
    const el = this.time - shot.start;
    if (el < r.railTime) {
      const k = el / r.railTime;
      this.shipY = r.startY * (1 - Math.pow(1 - k, 3));
      return;
    }
    this.shipY = r.startY;
    if (!shot.flying) {
      shot.flying = true;
      this.app.audio.sfx('fire', 0, 0);
      this.app.audio.toneStart(r.startY, 0);
      this.app.audio.duck(true);
      this.app.audio.setMood('action');
      if (r.xs.length > 3) this.shipAngle = Math.atan2(r.ys[3] - r.ys[0], r.xs[3] - r.xs[0]);
      // muzzle flash: a small ring at the end of the barrel
      const tip = (Math.max(12, this.cam.scale * 0.48) * 1.7) / this.cam.scale;
      this.particles.ring(Math.cos(this.shipAngle) * tip, r.startY + Math.sin(this.shipAngle) * tip, 0.35, COLORS.axis, 0.25);
    }
    if (!shot.done) {
      shot.s = Math.min((el - r.railTime) * BULLET_SPEED, r.end.s);
      while (shot.ev < r.events.length && r.events[shot.ev].s <= shot.s) this.handleEvent(r.events[shot.ev++]);
      const p = pointAt(r, shot.s);
      // the dial follows the bullet: its x, its height and the slope under it
      const a = pointAt(r, Math.max(0, shot.s - 0.04));
      const b = pointAt(r, Math.min(r.end.s, shot.s + 0.04));
      const dx = b.x - a.x;
      this.dial.read({ kind: 'flight', x: p.x, y: p.y, slope: Math.abs(dx) > 1e-9 ? (b.y - a.y) / dx : Math.sign(b.y - a.y) * Infinity });
      this.app.audio.toneSet(p.y, p.x);
      if (shot.s >= r.end.s) {
        shot.done = true;
        this.endShot(r);
      }
    } else {
      shot.doneReal += dt;
      if (shot.doneReal > 0.9) this.settle();
    }
  }

  // ───────────── Fin de niveau ─────────────

  private win(): void {
    this.state = 'over';
    const golf = !!this.opts.golf;
    const stars = golf ? 0 : starsFor(this.shotsUsed, this.level.par);
    const practice = this.opts.daily === 'practice';
    if (this.opts.daily === 'official') this.app.save.finishDaily(this.dailyDate);
    const record = this.opts.isTest || golf || practice ? false : this.app.save.recordStars(this.level.id, stars);
    const gpar = golfPar(this.level.solution);
    // an Arcade win also counts in Golf, so a short run need not be replayed there
    // with the solution shown, the level opens the next one but earns no medal or golf score
    const copied = this.help === 'solution';
    const golfRecord = !this.opts.isTest && !copied && (golf || this.golfFair) && this.app.save.recordGolf(this.level.id, this.strokes) && golf;
    const golfBest = this.app.save.golfBest(this.level.id);
    const notes = this.newFamilies.map((f) => tr(FAMILIES.find((x) => x.id === f)?.name ?? f));
    this.app.audio.setMood('menu');
    this.app.audio.sfx('win');
    for (let i = 0; i < (golf ? 3 : stars); i++) window.setTimeout(() => this.app.audio.sfx('star', i), 1100 + i * 260);
    const allBulls = this.bulls.size === totalTargets(this.level);
    const newBull = allBulls && !this.opts.isTest && !copied && this.app.save.recordBullseye(this.level.id);
    const recap = golf || this.opts.isTest ? null : this.worldRecap();
    const fresh = this.recordAchievements(stars);
    const parTxt = tr(this.shotsUsed > 1 ? '{n} shots - goal for 3 stars: {par}' : '{n} shot - goal for 3 stars: {par}', { n: this.shotsUsed, par: this.level.par });
    const buttons: HTMLElement[] = [];
    if (this.opts.onNext) {
      buttons.push(h('button', { class: 'btn primary', onclick: () => this.opts.onNext!() }, tr('Next level')));
    }
    if (this.opts.daily !== 'official') buttons.push(h('button', { class: 'btn', onclick: () => this.restart() }, tr('Play again')));
    const copyBtn = h(
      'button',
      {
        class: 'btn small',
        title: tr('Copy the formulas of this run'),
        onclick: () => {
          const text = this.run.map((e) => `y = ${e.formula}`).join('\n');
          void navigator.clipboard?.writeText(text).then(
            () => (copyBtn.textContent = tr('Copied!')),
            () => (copyBtn.textContent = tr('Copy failed')),
          );
        },
      },
      tr('Copy formulas'),
    );
    // only the official run is shared, as it was played
    const official = this.app.save.dailyRun(this.dailyDate);
    const shareBtn = this.opts.daily === 'official' && official
      ? h(
          'button',
          {
            class: 'btn small primary',
            title: tr('Copy a summary of your run, without the formulas'),
            onclick: () => {
              const date = this.level.id.slice('daily-'.length);
              const text = dailyShareText({
                date,
                par: this.level.par,
                targetXs: this.level.targets.map((tg) => tg.x),
                shots: official.shots,
                streak: dailyStats(this.app.save.dailyRecord(), date).streak,
                difficulty: this.level.difficulty ? difficultyName(this.level.difficulty) : undefined,
              });
              void navigator.clipboard?.writeText(text).then(
                () => (shareBtn!.textContent = tr('Copied!')),
                () => (shareBtn!.textContent = tr('Copy failed')),
              );
            },
          },
          tr('Share result'),
        )
      : null;
    const extras = h(
      'div',
      { class: 'row small-row' },
      shareBtn,
      h('button', { class: 'btn small', onclick: () => this.startReplay() }, tr('Watch replay')),
      copyBtn,
    );
    buttons.push(
      h(
        'button',
        { class: 'btn ghost', onclick: () => this.opts.onExit() },
        this.opts.exitLabel ?? (this.opts.isTest ? tr('Back to editor') : this.opts.daily === 'practice' ? tr('Daily challenge') : this.level.id.startsWith('daily-') ? tr('Menu') : tr('Levels')),
      ),
    );
    this.showOverlay(
      h(
        'div',
        { class: 'card result win' },
        h('div', { class: 'result-kicker' }, tr('Targets destroyed')),
        h('h2', null, tr('Level cleared!')),
        golf
          ? h('div', { class: 'golf-score' }, h('b', null, String(this.strokes)), ` ${tr('characters')}  (par ${gpar}${golfBest !== undefined ? `, ${tr('best')} ${golfBest}` : ''})`)
          : h('div', { class: 'big-stars', html: starsHtml(stars) }),
        golf ? null : h('p', { class: 'muted' }, parTxt),
        record || golfRecord ? h('p', { class: 'record' }, tr('New best!')) : null,
        recap,
        notes.length ? h('p', { class: 'note-new' }, tr('New in your notebook: {list}', { list: notes.join(', ') })) : null,
        fresh.length ? h('p', { class: 'ach-new' }, tr('Achievement unlocked: {list}', { list: fresh.map(achName).join(', ') })) : null,
        this.opts.daily === 'official' ? h('p', { class: 'muted' }, tr('Next challenge in {time}', { time: formatWait(msToNextDaily(new Date())) })) : null,
        this.help === 'solution' && !this.opts.isTest
          ? h('p', { class: 'muted help-note' }, tr('Solution shown: the next level is open, but this clear earns no medal, golf score or achievement. Replay it on your own to earn them.'))
          : null,
        h(
          'div',
          { class: `bull-medal ${allBulls ? 'on' : ''}` },
          h('span', { class: 'bull-icon' }),
          allBulls
            ? tr(newBull ? 'Bullseye medal unlocked: every target hit dead centre' : 'Bullseye medal: every target hit dead centre')
            : tr('Bullseye medal: hit every target dead centre ({n}/{total} this time)', { n: this.bulls.size, total: totalTargets(this.level) }),
        ),
        h('ul', { class: 'run-formulas' }, ...this.run.map((e) => h('li', null, `y = ${e.formula}`))),
        extras,
        h('div', { class: 'row' }, ...buttons),
      ),
    );
    this.winCard = this.overlay.firstElementChild as HTMLElement;
    window.setTimeout(() => (buttons[0] as HTMLButtonElement).focus(), 100);
  }

  /** Saves how the level was cleared and unlocks the achievements it earns. */
  private recordAchievements(_stars: number): Achievement[] {
    const save = this.app.save;
    const id = this.level.id;
    const golf = !!this.opts.golf;
    if (!this.opts.isTest && !golf) save.recordClear(id, this.help);
    // practice runs of the daily earn nothing
    if (this.opts.daily === 'practice') return [];
    const formulas = this.run.map((e) => e.formula);
    if (this.help === 'solution' && !this.opts.isTest) return unlockEarned(save);
    return unlockEarned(
      save,
      runAchievements({
        levelId: id,
        golf,
        test: !!this.opts.isTest,
        custom: id.startsWith('custom-'),
        boss: !!this.level.boss,
        formulas,
        shots: this.shotsUsed,
        families: formulas.map((f) => {
          const r = parseFormula(f);
          return r.ok ? familiesOf(r.formula.node) : [];
        }),
        destroyed: this.run.map((e) => e.r.destroyed.length),
        chars: this.strokes,
        par: golfPar(this.level.solution),
        hour: new Date().getHours(),
      }),
    );
  }

  /** After a boss: what its world taught, formula by formula, and what comes next. */
  private worldRecap(): HTMLElement | null {
    const wd = this.level.boss ? WORLDS.find((w) => w.id === this.level.world) : undefined;
    if (!wd) return null;
    const next = WORLDS.find((w) => w.id === wd.id + 1);
    return h(
      'div',
      { class: 'world-recap' },
      h('div', { class: 'result-kicker' }, tr('World {n} complete', { n: wd.id })),
      h('h3', null, tr('What you learned')),
      h(
        'ul',
        null,
        ...worldText(wd).recap.map((r) => h('li', null, h('span', { class: 'recap-tex', html: renderLatex(r.tex) }), h('span', { class: 'recap-text' }, r.text))),
      ),
      h(
        'p',
        { class: 'muted recap-next' },
        next
          ? tr('Next: World {n}, {name}', { n: next.id, name: worldText(next).name })
          : tr('You have cleared every world. The daily challenge and the editor are waiting for you.'),
      ),
    );
  }

  private showOverlay(card: HTMLElement): void {
    this.overlay.replaceChildren(card);
    this.overlay.classList.remove('hidden');
  }

  private cycleTraces(): void {
    const order: TraceMode[] = ['last3', 'last1', 'all', 'none'];
    const s = this.app.save.settings;
    this.app.save.updateSettings({ traces: order[(order.indexOf(s.traces) + 1) % order.length] });
    this.refreshHud();
    if (this.state === 'aim') this.input.focus();
  }

  /** The ghost traces to draw, oldest first, each with its opacity. */
  private visibleGhosts(): { g: Ghost; alpha: number; fresh: boolean }[] {
    const mode = this.app.save.settings.traces;
    const n = this.ghosts.length;
    const keep = mode === 'none' ? 0 : mode === 'last1' ? 1 : mode === 'last3' ? 3 : n;
    const out: { g: Ghost; alpha: number; fresh: boolean }[] = [];
    for (let i = Math.max(0, n - keep); i < n; i++) {
      const age = n - 1 - i; // 0 = most recent
      const fresh = age === 0 && !this.shot;
      out.push({ g: this.ghosts[i], fresh, alpha: fresh ? 0.7 : mode === 'all' ? 0.25 : [0.45, 0.32, 0.2][age] ?? 0.2 });
    }
    return out;
  }

  /**
   * The music follows the fight, like a falling-blocks game speeding up: a boss
   * plays a harder arrangement, faster at each phase, and its last phase the
   * fiercest one; in any level, the tempo rises when only one target is left.
   * The tune never stops: changes land on the next bar, the tempo glides.
   */
  private musicDrive(): void {
    const b = this.level.boss;
    const gone = this.state === 'firing' ? this.visDestroyed : this.destroyed;
    const lastOne = totalTargets(this.level) > 1 && this.geo.targets.length - gone.size === 1;
    let track = trackForWorld(this.level.world);
    let bpm = BASE_BPM + (lastOne ? 10 : 0);
    if (b) {
      const n = b.phases.length;
      const p = this.bossSt.phase;
      const final = n > 1 && p === n - 1;
      track = final ? BOSS_FINAL_TRACK : BOSS_TRACK;
      bpm = (final ? BOSS_FINAL_TRACK.bpm : BOSS_TRACK.bpm + 8 * p) + (lastOne ? 8 : 0);
    }
    this.app.audio.playTrack(track, this.level.world);
    this.app.audio.setTempo(bpm);
  }

  /** Between two shots: moving objects take their next step; a boss also regrows or enters its next phase. */
  private applyBossStep(step: BossStep): void {
    const b = this.level.boss;
    if (!b) {
      const old = this.geo;
      this.bossSt = step.state;
      this.geo = stageGeometry(this.level, this.bossSt);
      const moved = [...this.geo.targets, ...this.geo.asteroids, ...this.geo.walls].filter((o, i) => {
        const p = [...old.targets, ...old.asteroids, ...old.walls][i];
        return Math.abs(p.x - o.x) > 1e-6 || Math.abs(p.y - o.y) > 1e-6;
      });
      if (moved.length) {
        this.miss = null; // the miss line pointed at the old spot
        for (const o of moved) this.particles.ring(o.x, o.y, 0.8, COLORS.ghostRgb, 0.3);
        this.app.audio.sfx('rail', 0, moved[0].x);
      }
      this.refreshHud();
      return;
    }
    const before = bossCentre(this.level, this.bossSt);
    if (step.cleared) this.killedBefore += b.phases[this.bossSt.phase].targets.length;
    this.bossSt = step.state;
    this.geo = stageGeometry(this.level, this.bossSt);
    this.destroyed = new Set(step.state.destroyed);
    this.visDestroyed = new Set(step.state.destroyed);
    this.miss = step.cleared ? null : this.miss;
    const after = bossCentre(this.level, this.bossSt);
    if (step.cleared) {
      const ph = b.phases[this.bossSt.phase];
      this.toast(ph.text);
      this.bossNews = ph.text;
      this.app.audio.sfx('phase', 0, after[0]);
      this.particles.ring(after[0], after[1], b.r * 1.3, '29,29,31', 0.6);
      this.musicDrive();
    } else {
      if (step.regrew) {
        this.bossNews = tr('The weak points grew back: hit them all with a single shot.');
        this.toast(this.bossNews);
        for (const t of this.geo.targets) this.particles.ring(t.x, t.y, 0.9, COLORS.targetRgb, 0.4);
        this.app.audio.sfx('regrow', 0, after[0]);
      }
      if (before[0] !== after[0] || before[1] !== after[1]) {
        this.miss = null; // the miss line pointed at the old spot
        this.particles.burst(after[0], after[1], { count: 10, speed: 2, rgb: '29,29,31', size: 0.05, life: 0.4 });
        this.app.audio.sfx('rail', 0, after[0]);
      }
    }
    this.refreshHud();
  }

  private restart(): void {
    // the official daily run has no second try
    if (this.opts.daily === 'official') return;
    this.app.go(new PlayScreen(this.app, this.level, { ...this.opts, ghosts: this.ghosts, history: this.history, help: this.help }));
  }

  // ───────────── Rendu ─────────────

  render(ctx: CanvasRenderingContext2D): void {
    const { w, h: hh, dpr } = this.app;
    drawBackground(ctx, w, hh, dpr, this.app.time);
    ctx.save();
    if (this.shake > 0) {
      const k = this.shake * 12;
      ctx.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k);
    }
    drawGrid(ctx, this.cam, w, hh, dpr);

    const v = this.cam.view;
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    for (const { g, alpha } of this.visibleGhosts()) {
      drawPath(ctx, this.cam, g.result, Infinity, { rgb: COLORS.ghostRgb, width: 1.5, alpha });
    }
    const boss = this.level.boss;
    const total = totalTargets(this.level);
    const left = total - this.killedBefore - this.visDestroyed.size;
    if (boss) {
      const beat = this.app.audio.musicBeat() ?? this.time / 0.375;
      const centre = bossCentre(this.level, this.bossSt);
      if (left > 0 || this.replaying >= 0) drawBoss(ctx, this.cam, boss, centre, this.time, beat, left / total);
    }
    const willMove = !!boss && bossWillMove(this.level, this.bossSt);
    if (this.state === 'aim' && this.replaying < 0 && willMove) {
      drawNextPositions(ctx, this.cam, this.geo, stageGeometry(this.level, this.bossSt, 1), this.visDestroyed, '');
    }
    drawLevel(ctx, this.cam, this.geo, this.time, this.visDestroyed, [0, this.shipY]);
    this.drawGhostLabels(ctx);
    const shot = this.shot;
    this.drawMiss(ctx);
    if (!shot) this.drawStartMarker(ctx);
    if (shot && shot.flying) {
      drawPath(ctx, this.cam, shot.r, shot.s, { rgb: COLORS.trailRgb, width: 2, alpha: 1 });
      if (!shot.done) {
        const p = pointAt(shot.r, shot.s);
        drawBullet(ctx, this.cam, p.x, p.y, this.app.time);
      }
    }
    this.particles.draw(ctx, this.cam);
    this.drawFloaters(ctx);
    ctx.restore();
    if (boss) drawBossBar(ctx, this.cam, boss.name.charAt(0).toUpperCase() + boss.name.slice(1), left, total, tr('phase {i}/{n}', { i: this.bossSt.phase + 1, n: boss.phases.length }));
    const recoil = shot && shot.flying ? Math.max(0, 1 - (this.time - shot.start - shot.r.railTime) * 5) : 0;
    const invalid = this.state === 'aim' && !!this.input.result && !this.input.result.ok;
    drawShip(ctx, this.cam, this.shipY, this.shipAngle, this.app.time, recoil, invalid);
    ctx.restore();
    if (this.mouse && this.state !== 'over') this.drawCrosshair(ctx);
  }

  /** Where the cannon will slide to before firing, when f(0) ≠ 0. */
  /** Short dashed line showing the firing direction (not the trajectory). */
  private drawAimLine(ctx: CanvasRenderingContext2D): void {
    const y0 = this.aimStart;
    const a = this.aimAngle;
    if (!Number.isFinite(y0) || !Number.isFinite(a) || this.state !== 'aim') return;
    const cam = this.cam;
    const len = 2.2;
    ctx.save();
    ctx.strokeStyle = 'rgba(37,99,217,0.75)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(cam.sx(0), cam.sy(y0));
    ctx.lineTo(cam.sx(Math.cos(a) * len), cam.sy(y0 + Math.sin(a) * len));
    ctx.stroke();
    ctx.restore();
  }

  private drawStartMarker(ctx: CanvasRenderingContext2D): void {
    this.drawAimLine(ctx);
    const y0 = this.aimStart;
    if (!Number.isFinite(y0) || Math.abs(y0) < 0.05) return;
    const cam = this.cam;
    const x = cam.sx(0);
    const y = cam.sy(y0);
    ctx.save();
    ctx.strokeStyle = COLORS.trail;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, cam.sy(0));
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x - 9, y);
    ctx.lineTo(x + 9, y);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLORS.trail;
    ctx.font = `11px ${MONO}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`f(0) = ${Math.round(y0 * 100) / 100}`, x + 14, y);
    ctx.restore();
  }

  /** Coordinates under the mouse, with guide lines to both axes. */
  private drawCrosshair(ctx: CanvasRenderingContext2D): void {
    const cam = this.cam;
    const m = this.mouse!;
    const x = Math.round(cam.wx(m.x) * 10) / 10;
    const y = Math.round(cam.wy(m.y) * 10) / 10;
    const px = cam.sx(x);
    const py = cam.sy(y);
    ctx.save();
    ctx.strokeStyle = 'rgba(29,29,31,0.35)';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, cam.sy(0));
    ctx.moveTo(px, py);
    ctx.lineTo(cam.sx(0), py);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.ink;
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
    const label = `(${x}, ${y})`;
    ctx.font = `12px ${MONO}`;
    const tw = ctx.measureText(label).width + 12;
    const v = cam.view;
    const bx = Math.min(px + 10, v.x + v.w - tw - 4);
    const by = Math.max(v.y + 4, py - 28);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#b8b5ac';
    ctx.fillRect(bx, by, tw, 20);
    ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 19);
    ctx.fillStyle = COLORS.ink;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + 6, by + 10.5);
    ctx.restore();
  }

  private drawGhostLabels(ctx: CanvasRenderingContext2D): void {
    const v = this.cam.view;
    ctx.save();
    ctx.font = `11px ${MONO}`;
    ctx.textBaseline = 'middle';
    const vis = this.visibleGhosts();
    // with every trace shown, only the latest few keep a label
    vis.forEach(({ g, fresh }, i) => {
      if (vis.length - i > 3) return;
      const r = g.result;
      // étiquette au dernier point visible de la trajectoire
      let k = r.xs.length - 1;
      while (k > 0 && (this.cam.sx(r.xs[k]) > v.x + v.w - 10 || this.cam.sy(r.ys[k]) < v.y + 10 || this.cam.sy(r.ys[k]) > v.y + v.h - 10)) k--;
      const x = this.cam.sx(r.xs[k]);
      const y = this.cam.sy(r.ys[k]);
      const label = g.formula.length > 52 ? g.formula.slice(0, 49) + '...' : g.formula;
      const tw = ctx.measureText(label).width;
      const lx = Math.min(x + 8, v.x + v.w - tw - 8);
      ctx.fillStyle = fresh ? 'rgba(90,88,82,0.9)' : 'rgba(120,118,112,0.45)';
      ctx.fillText(label, lx, y - 10);
    });
    ctx.restore();
  }
}
