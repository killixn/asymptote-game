// Sauvegarde locale : étoiles, réglages, niveaux créés dans l'éditeur.

import type { Volumes } from '../audio/engine';
import { sanitizeLevel } from './levelcode';
import { LEVELS } from './levels';
import type { Level } from './types';
import type { Lang } from '../i18n';

export type TraceMode = 'last3' | 'last1' | 'all' | 'none';

/** How fast the bullet flies, compared to the normal speed. */
export const SPEEDS = [1, 1.6, 2.5] as const;

export interface Settings extends Volumes {
  shake: boolean;
  /** Traces fantômes affichées en partie. */
  traces: TraceMode;
  /** Bullet speed, one of SPEEDS. */
  speed: number;
  /** Open the guides of a level the first time it is played. */
  autoGuides: boolean;
  /** Langue de l'interface ; absente avant le premier choix. */
  lang?: Lang;
}

interface SaveData {
  version: 1;
  stars: Record<string, number>;
  settings: Settings;
  custom: Level[];
  /** Tutoriels déjà vus. */
  lessonsSeen?: string[];
  /** Niveaux gagnés avec toutes les cibles touchées en plein centre. */
  bulls?: string[];
  /** Carnet : famille de fonctions -> première formule qui a touché une cible. */
  notebook?: Record<string, { formula: string; level: string }>;
  /** Mode golf : meilleur nombre de caractères par niveau. */
  golf?: Record<string, number>;
}

const KEY = 'asymptote.save.v1';

const DEFAULTS: SaveData = {
  version: 1,
  stars: {},
  settings: { music: 0.6, sfx: 0.8, tone: 0.7, shake: true, traces: 'last3', speed: 1, autoGuides: true },
  custom: [],
};

export class SaveStore {
  data: SaveData;

  constructor() {
    this.data = structuredClone(DEFAULTS);
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaveData>;
        this.data = {
          ...this.data,
          ...parsed,
          settings: { ...DEFAULTS.settings, ...(parsed.settings ?? {}) },
        };
      }
    } catch {
      /* sauvegarde illisible : on repart de zéro */
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* stockage plein ou désactivé */
    }
  }

  stars(id: string): number {
    return this.data.stars[id] ?? 0;
  }

  /** Enregistre un résultat ; renvoie true si c'est un nouveau record. */
  recordStars(id: string, stars: number): boolean {
    if (stars <= this.stars(id)) return false;
    this.data.stars[id] = stars;
    this.persist();
    return true;
  }

  isUnlocked(id: string): boolean {
    const i = LEVELS.findIndex((l) => l.id === id);
    // the first level of each world is always open
    if (i <= 0 || LEVELS[i - 1].world !== LEVELS[i].world) return true;
    return this.stars(LEVELS[i - 1].id) > 0;
  }

  notebookEntry(family: string): { formula: string; level: string } | undefined {
    return this.data.notebook?.[family];
  }

  /** Adds a family to the notebook; returns true if it is new. */
  noteFamily(family: string, formula: string, level: string): boolean {
    if (this.notebookEntry(family)) return false;
    this.data.notebook = { ...(this.data.notebook ?? {}), [family]: { formula, level } };
    this.persist();
    return true;
  }

  golfBest(id: string): number | undefined {
    return this.data.golf?.[id];
  }

  /** Records a golf score (characters, lower is better); returns true if it is a new best. */
  recordGolf(id: string, chars: number): boolean {
    const best = this.golfBest(id);
    if (best !== undefined && best <= chars) return false;
    this.data.golf = { ...(this.data.golf ?? {}), [id]: chars };
    this.persist();
    return true;
  }

  hasBullseye(id: string): boolean {
    return (this.data.bulls ?? []).includes(id);
  }

  /** Records a bullseye medal; returns true if it is new. */
  recordBullseye(id: string): boolean {
    if (this.hasBullseye(id)) return false;
    this.data.bulls = [...(this.data.bulls ?? []), id];
    this.persist();
    return true;
  }

  totalBulls(ids: string[]): number {
    return ids.filter((id) => this.hasBullseye(id)).length;
  }

  lessonSeen(id: string): boolean {
    return (this.data.lessonsSeen ?? []).includes(id);
  }

  markLessonSeen(id: string): void {
    if (this.lessonSeen(id)) return;
    this.data.lessonsSeen = [...(this.data.lessonsSeen ?? []), id];
    this.persist();
  }

  totalStars(): number {
    return LEVELS.reduce((n, l) => n + this.stars(l.id), 0);
  }

  get settings(): Settings {
    return this.data.settings;
  }

  updateSettings(s: Partial<Settings>): void {
    this.data.settings = { ...this.data.settings, ...s };
    this.persist();
  }

  get custom(): Level[] {
    return this.data.custom;
  }

  saveCustom(level: Level): void {
    const i = this.data.custom.findIndex((l) => l.id === level.id);
    const copy = structuredClone(level);
    if (i >= 0) this.data.custom[i] = copy;
    else this.data.custom.push(copy);
    this.persist();
  }

  deleteCustom(id: string): void {
    this.data.custom = this.data.custom.filter((l) => l.id !== id);
    delete this.data.stars[id];
    this.persist();
  }

  /** Erases stars, golf scores, medals and the notebook; settings and custom levels stay. */
  resetProgress(): void {
    this.data.stars = {};
    this.data.golf = {};
    this.data.bulls = [];
    this.data.notebook = {};
    this.persist();
  }

  /** The guides will show as new again, and open by themselves if that is on. */
  resetGuides(): void {
    this.data.lessonsSeen = [];
    this.persist();
  }

  /** The whole save, as a file to keep or to move to another browser. */
  exportData(): string {
    return JSON.stringify({ game: 'asymptote', ...this.data }, null, 2);
  }

  /** Replaces the save with an exported one; throws if the file is not a save. */
  importData(json: string): void {
    const o = JSON.parse(json) as Record<string, unknown>;
    if (!o || o.game !== 'asymptote' || o.version !== 1) throw new Error('Not an Asymptote save.');
    const rec = <T>(v: unknown, ok: (n: unknown) => boolean): Record<string, T> =>
      v && typeof v === 'object' && !Array.isArray(v) ? (Object.fromEntries(Object.entries(v).filter(([, n]) => ok(n))) as Record<string, T>) : {};
    const isNum = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
    const strs = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
    const s = rec<unknown>(o.settings, () => true) as Partial<Settings>;
    const d = DEFAULTS.settings;
    const settings: Settings = {
      music: isNum(s.music) ? clamp01(s.music!) : d.music,
      sfx: isNum(s.sfx) ? clamp01(s.sfx!) : d.sfx,
      tone: isNum(s.tone) ? clamp01(s.tone!) : d.tone,
      shake: typeof s.shake === 'boolean' ? s.shake : d.shake,
      traces: (['last3', 'last1', 'all', 'none'] as TraceMode[]).includes(s.traces!) ? s.traces! : d.traces,
      speed: (SPEEDS as readonly number[]).includes(s.speed!) ? s.speed! : d.speed,
      autoGuides: typeof s.autoGuides === 'boolean' ? s.autoGuides : d.autoGuides,
    };
    const lang = s.lang === 'en' || s.lang === 'fr' ? s.lang : this.data.settings.lang;
    if (lang) settings.lang = lang;
    const custom: Level[] = [];
    for (const lv of Array.isArray(o.custom) ? o.custom : []) {
      try {
        custom.push(sanitizeLevel(lv));
      } catch {
        // a broken level is left out
      }
    }
    this.data = {
      version: 1,
      stars: rec(o.stars, (n) => isNum(n) && (n as number) >= 0 && (n as number) <= 3),
      golf: rec(o.golf, (n) => isNum(n) && (n as number) > 0),
      bulls: strs(o.bulls),
      lessonsSeen: strs(o.lessonsSeen),
      notebook: rec(o.notebook, (e) => !!e && typeof e === 'object' && typeof (e as { formula?: unknown }).formula === 'string'),
      settings,
      custom,
    };
    this.persist();
  }
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Golf score of a formula: its characters, spaces not counted. */
export function golfChars(src: string): number {
  return src.replace(/\s+/g, '').replace(/^(y|f\(x\))=/, '').length;
}

/** Golf par of a level: the length of its reference solution. */
export function golfPar(solution: string[] | undefined): number {
  return (solution ?? []).reduce((n, s) => n + golfChars(s), 0);
}

export function starsFor(shotsUsed: number, par: number): number {
  if (shotsUsed <= par) return 3;
  if (shotsUsed <= par + 1) return 2;
  return 1;
}
