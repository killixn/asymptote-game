// Outil de conception : vérifie la solution de chaque niveau (boss compris) et
// cherche si une famille déjà connue à ce stade (constantes, droites,
// paraboles, V, racines, sinusoïdes) fait le travail d'un des tirs prévus :
// chaque niveau doit obliger à utiliser l'idée qu'il enseigne.
// Usage : npm run analyze [-- w2-1 w3-boss]

import { LEVELS } from '../src/game/levels';
import { forbiddenFamilies, levelShortcuts, solutionTurns } from '../src/game/shortcuts';

const only = process.argv.slice(2);
let bad = 0;
for (const lv of LEVELS) {
  if (only.length && !only.includes(lv.id)) continue;
  const r = solutionTurns(lv);
  const cuts = levelShortcuts(lv);
  if (!r.ok || cuts.length) bad++;
  console.log(`${r.ok ? '✔' : '✘'} ${lv.id} ${lv.name} — ${r.detail}  {${forbiddenFamilies(lv).join(', ')}}`);
  cuts.forEach((c) => console.log(`  ⚠ ${c}`));
}
console.log(bad ? `\n${bad} niveau(x) à revoir.` : '\nTout est bon.');
