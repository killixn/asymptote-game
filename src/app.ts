// Boucle principale, gestion des écrans, du canvas et des services partagés.

import { AudioEngine } from './audio/engine';
import { SaveStore } from './game/progress';
import { defaultLang, setLang } from './i18n';
import { closeShortcuts, shortcutsOpen, toggleShortcuts, type ShortcutGroup } from './ui/shortcuts';

export interface Screen {
  enter(): void;
  exit(): void;
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  resize?(): void;
  /** The keyboard shortcuts of the screen, listed by the "?" key. */
  shortcuts?(): ShortcutGroup[];
}

export class App {
  readonly ctx: CanvasRenderingContext2D;
  readonly audio = new AudioEngine();
  readonly save = new SaveStore();
  w = 0;
  h = 0;
  dpr = 1;
  /** Temps réel écoulé depuis le lancement (secondes). */
  time = 0;
  private screen: Screen | null = null;
  private last = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly ui: HTMLElement,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.audio.setVolumes(this.save.settings);
    setLang(this.save.settings.lang ?? defaultLang());
    window.addEventListener('resize', () => this.resize());
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    // "?" lists the shortcuts of the screen; Esc closes the list before anything else
    window.addEventListener(
      'keydown',
      (e) => {
        const el = e.target;
        const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
        if (e.key === 'Escape' && shortcutsOpen()) {
          e.stopImmediatePropagation();
          e.preventDefault();
          closeShortcuts();
        } else if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey) {
          const groups = this.screen?.shortcuts?.() ?? [];
          if (!groups.length && !shortcutsOpen()) return;
          e.stopImmediatePropagation();
          e.preventDefault();
          toggleShortcuts(groups);
        }
      },
      { capture: true },
    );
    this.resize();
    requestAnimationFrame((t) => this.loop(t));
  }

  go(screen: Screen): void {
    closeShortcuts();
    this.screen?.exit();
    this.ui.replaceChildren();
    this.screen = screen;
    screen.enter();
    screen.resize?.();
  }

  private resize(): void {
    // phones are at 3 pixels per point: anything less is upscaled, and blurry
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.screen?.resize?.();
  }

  private loop(t: number): void {
    const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 0;
    this.last = t;
    this.time += dt;
    if (this.screen) {
      this.screen.update(dt);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.screen.render(this.ctx);
    }
    requestAnimationFrame((tt) => this.loop(tt));
  }
}
