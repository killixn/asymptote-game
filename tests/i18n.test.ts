import { afterEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { LEVELS, WORLDS } from '../src/game/levels';
import { LESSONS } from '../src/game/lessons';
import { FAMILIES } from '../src/game/notebook';
import { dailyLevel } from '../src/game/daily';
import { LESSONS_FR, LEVELS_FR, WORLDS_FR } from '../src/i18n/fr-content';
import { FR } from '../src/i18n/fr-ui';
import { localizeLevel, setLang, t } from '../src/i18n';
import { parseFormula } from '../src/math/formula';

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });

afterEach(() => setLang('en'));

describe('french version', () => {
  it('every t() key of the code has a translation', () => {
    const missing: string[] = [];
    for (const f of files('src')) {
      if (f.includes('i18n')) continue;
      const src = readFileSync(f, 'utf8');
      // t('...'), tr('...'), and both branches of t(cond ? '...' : '...')
      for (const m of src.matchAll(/\btr?\(\s*(?:[\w.!]+\s*[<>=]*\s*[\w.]*\s*\?\s*)?(['"])((?:\\.|(?!\1).)*)\1(?:\s*:\s*(['"])((?:\\.|(?!\3).)*)\3)?/g)) {
        for (const k of [m[2], m[4]]) if (k !== undefined && !(k.replace(/\\'/g, "'") in FR)) missing.push(`${f}: ${k}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('translates the texts that come from data', () => {
    const keys = [
      ...FAMILIES.flatMap((f) => [f.name, f.text]),
      ...LESSONS.flatMap((l) =>
        l.steps.flatMap((st) => {
          const vals = Object.fromEntries(st.params.map((p) => [p.name, p.value]));
          const words = (s: string) => /[a-z]{3}/.test(s);
          return [
            ...st.params.map((p) => p.label).filter((s) => s.length > 1),
            ...(st.points?.(vals) ?? []).map((p) => p[2]).filter(words),
            ...(st.marks?.(vals) ?? []).map((m) => m[4]).filter(words),
          ];
        }),
      ),
    ];
    expect(keys.filter((k) => !(k in FR))).toEqual([]);
  });

  it('has every level, world and guide, with the same structure', () => {
    for (const w of WORLDS) {
      expect(WORLDS_FR[w.id], `world ${w.id}`).toBeDefined();
      expect(WORLDS_FR[w.id].recap.length, `world ${w.id} recap`).toBe(w.recap.length);
    }
    for (const lv of LEVELS) expect(lv.concept && lv.concept in FR, `${lv.id} concept`).toBe(true);
    for (const lv of LEVELS) {
      const fr = LEVELS_FR[lv.id];
      expect(fr, lv.id).toBeDefined();
      expect(fr.hints.length, lv.id).toBe(lv.hints.length);
      expect(fr.boss?.phases.length, lv.id).toBe(lv.boss?.phases.length);
      for (const sol of lv.solution ?? []) for (const hint of fr.hints) expect(hint.includes(`y = ${sol}`), lv.id).toBe(false);
    }
    for (const l of LESSONS) {
      const fr = LESSONS_FR[l.id];
      expect(fr, l.id).toBeDefined();
      expect(fr.steps.length, l.id).toBe(l.steps.length);
      fr.steps.forEach((st, i) => expect(!!st.method, `${l.id} ${i}`).toBe(!!l.steps[i].method));
    }
  });

  it('switches the language of levels and messages', () => {
    setLang('fr');
    expect(localizeLevel(LEVELS[0]).name).toBe('Premier tir');
    expect(t('Hint {i}/{n}', { i: 1, n: 3 })).toBe('Indice 1/3');
    const r = parseFormula('sin(');
    expect(r.ok ? '' : r.error.message).toMatch(/manque|incomplète/);
    expect(dailyLevel(new Date(2026, 11, 25)).intro).toMatch(/^Un nouveau défi/);
    for (let d = 1; d <= 6; d++) expect(dailyLevel(new Date(2027, 0, d)).intro).toMatch(/^Difficulté : [^.]+\. Une seule courbe/);
    setLang('en');
    expect(localizeLevel(LEVELS[0]).name).toBe('First Shot');
  });
});
