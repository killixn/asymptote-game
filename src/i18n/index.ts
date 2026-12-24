// Langue de l'interface. Le texte anglais sert de clé : t('Settings') rend
// « Paramètres » en français, et le texte anglais tel quel s'il manque.
// {nom} dans une clé est remplacé par vars.nom.

import type { Lesson } from '../game/lessons';
import type { WorldInfo } from '../game/levels';
import type { Level } from '../game/types';
import { LESSONS_FR, LEVELS_FR, WORLDS_FR } from './fr-content';
import { FR } from './fr-ui';

export type Lang = 'en' | 'fr';

let lang: Lang = 'en';

export function getLang(): Lang {
  return lang;
}

export function setLang(l: Lang): void {
  lang = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

/** The browser's language, for the first launch. */
export function defaultLang(): Lang {
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

export function t(en: string, vars?: Record<string, string | number>): string {
  const s = lang === 'fr' ? (FR[en] ?? en) : en;
  return vars ? s.replace(/\{(\w+)\}/g, (m: string, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

/** A number for prose and labels: French writes 2,5. Formulas keep the dot, as on a calculator. */
export function num(v: number): string {
  const s = String(Math.round(v * 100) / 100);
  return lang === 'fr' ? s.replace('.', ',') : s;
}

/** A point: (8, 2.5) in English, (8 ; 2,5) in French. */
export function point(x: number, y: number): string {
  return lang === 'fr' ? `(${num(x)} ; ${num(y)})` : `(${num(x)}, ${num(y)})`;
}

/** A copy of the level with its texts in the current language (custom levels stay as written). */
export function localizeLevel(lv: Level): Level {
  const fr = lang === 'fr' ? LEVELS_FR[lv.id] : undefined;
  if (!fr) return lv;
  return {
    ...lv,
    name: fr.name,
    intro: fr.intro,
    hints: fr.hints,
    boss: lv.boss && fr.boss && { ...lv.boss, name: fr.boss.name, phases: lv.boss.phases.map((p, i) => ({ ...p, text: fr.boss!.phases[i] ?? p.text })) },
  };
}

export function localizeLesson(l: Lesson): Lesson {
  const fr = lang === 'fr' ? LESSONS_FR[l.id] : undefined;
  if (!fr) return l;
  return {
    ...l,
    title: fr.title,
    steps: l.steps.map((st, i) => ({
      ...st,
      text: fr.steps[i]?.text ?? st.text,
      method: fr.steps[i]?.method ?? st.method,
      params: st.params.map((p) => ({ ...p, label: t(p.label) })),
    })),
  };
}

export function worldText(w: WorldInfo): { name: string; subtitle: string; recap: { tex: string; text: string }[] } {
  const fr = lang === 'fr' ? WORLDS_FR[w.id] : undefined;
  if (!fr) return w;
  return { name: fr.name, subtitle: fr.subtitle, recap: w.recap.map((r, i) => ({ tex: r.tex, text: fr.recap[i] ?? r.text })) };
}
