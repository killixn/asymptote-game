// Sauvegarde locale : étoiles, réglages, niveaux créés dans l'éditeur.

import type { Volumes } from '../audio/engine';
import { LEVELS } from './levels';
import type { Level } from './types';
import type { Lang } from '../i18n';

export type TraceMode = 'last3' | 'last1' | 'all' | 'none';

export interface Settings extends Volumes {
  shake: boolean;
  /** Traces fantômes affichées en partie. */
  traces: TraceMode;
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
  settings: { music: 0.6, sfx: 0.8, tone: 0.7, shake: true, traces: 'last3' },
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

  resetProgress(): void {
    this.data.stars = {};
    this.persist();
  }
}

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
