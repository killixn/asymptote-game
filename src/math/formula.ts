// Point d'entrée : texte → fonction + LaTeX, et définitions nommées (u = mod(4x, 1)…).

import { compile, memo, type Fn } from './compile';
import { toLatex } from './latex';
import { parse, ParseError, type Node } from './parser';

export type { Fn } from './compile';
export { ParseError } from './parser';
export type { Node } from './parser';

export interface Formula {
  source: string;
  node: Node;
  fn: Fn;
  latex: string;
}

export type FormulaResult =
  | { ok: true; formula: Formula }
  | { ok: false; source: string; error: ParseError };

export function parseFormula(source: string, refs: Record<string, Fn> = {}): FormulaResult {
  try {
    const node = parse(source, Object.keys(refs));
    return { ok: true, formula: { source, node, fn: compile(node, refs), latex: toLatex(node) } };
  } catch (e) {
    if (e instanceof ParseError) return { ok: false, source, error: e };
    return { ok: false, source, error: new ParseError(String((e as Error).message ?? e), 0) };
  }
}

/** Compile des définitions dans l'ordre ; chacune peut utiliser les précédentes. */
export function compileDefinitions(defs: [string, string][]): Record<string, Fn> {
  const refs: Record<string, Fn> = {};
  for (const [name, src] of defs) {
    const node = parse(src, Object.keys(refs));
    refs[name] = memo(compile(node, refs));
  }
  return refs;
}

/** Compile une formule sûre (écrite par nous) et lève une erreur sinon. */
export function mustCompile(source: string, refs: Record<string, Fn> = {}): Fn {
  return compile(parse(source, Object.keys(refs)), refs);
}
