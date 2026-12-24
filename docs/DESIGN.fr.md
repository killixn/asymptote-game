# Asymptote : notes de conception

Jeu de tir mathématique : on écrit une fonction `y = f(x)`, la balle suit sa courbe
depuis le canon placé en (0, 0). Le but est de détruire les cibles sans toucher les obstacles.

## Lancer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # parseur, moteur de tir, solutions des niveaux, musique
npm run build      # version statique dans dist/
npm run analyze    # outil de conception : vérifie les niveaux, cherche des raccourcis
```

## Règles

- Si `f(0) ≠ 0`, le canon glisse sur l'axe vertical jusqu'à `f(0)`, puis tire.
- La balle explose si la fonction n'est plus définie (`sqrt(4 - x)` après 4)
  ou si la courbe fait un saut (`floor(x)`). Si `f(0)` n'est pas défini (`1/x`), on ne peut pas tirer.
- Tirs illimités. ★★★ si on réussit en `par` tirs, ★★ avec un tir de plus, ★ au-delà. Le bouton « recommencer » remet le compteur à zéro en gardant l'historique des formules. Traces fantômes : 3 dernières, dernière seule, toutes ou masquées (bouton « Traces » en haut).
- Les tracés précédents restent affichés en fantôme, même après « Recommencer ».
- Entrée pendant le vol : accélère l'animation.

## Syntaxe acceptée

`2x`, `x^2` ou `x²`, `3sin(x)`, `sin 2x`, `|x - 5|`, `sqrt(x)` ou `√x`, `exp`, `ln`, `log`,
`floor`, `ceil`, `round`, `abs`, `min`, `max`, `mod(a, b)`, `if(cond, val, …, défaut)` (`piecewise` reste lu comme ancien nom),
`si(cond, a, b)`, `pi`, `e`. Préfixes `y =` et `f(x) =` acceptés.

## Musique

Style « musique en fonctions » : plusieurs courbes jouées ensemble (mélodie, arpège ou seconde voix, basse, nappe en accord de puissance, grosse caisse, bruit pour caisse claire, charleston et crash), `y` = hauteur (0 = Fa grave), x de -8 à 8 par phase. **Un seul thème pour tout le jeu**, court et facile à chanter, en ré mineur : thème (une cellule « ta-ta TAM, ta-ta TAM » reprise un ton plus bas), réponse, pont en notes longues, montée, reprise, final à l'octave avec une seconde voix qui suit toujours une note de l'accord ; 38 s avant de boucler à 152 temps/min. La basse en octaves ne s'arrête jamais et chaque phase finit par un roulement qui mène à la suivante. Tous les arrangements (menu et niveaux, boss, dernière phase de boss, entraînement) ont les mêmes phases et les mêmes accords : changer d'écran ou de phase de boss change l'arrangement à la mesure suivante, sans couper la musique ni repartir du début. Le tempo accélère en douceur dans les moments décisifs : boss (160, puis +8 par phase, 176 pour la dernière), et +8 à +10 quand il ne reste qu'une cible. Chaque monde garde ses timbres, appliqués en direct.
Pour écouter sans lancer le jeu : `npm run render-music -- main` (ou `boss`, `boss-final`, `calm`) → `audio-preview/`.

Le jeu est en anglais et en français (textes, niveaux, messages d'erreur) ; le code et ce README restent commentés en français.

Les pistes sont des fonctions écrites dans la même syntaxe (`src/audio/music.ts`) :
`x` est le temps en temps musicaux, `y` la hauteur en demi-tons. `0/0` = silence.
Pendant un tir, la balle prend la place de l'arpège : en croches, elle joue la note de l'accord en cours la plus proche de sa hauteur (sonification toujours en harmonie).

## Structure

| Dossier | Rôle |
|---|---|
| `src/math/` | parseur maison (pas d'`eval`), compilation en fonction JS, LaTeX |
| `src/game/` | moteur de tir (`simulate.ts`), niveaux, sauvegarde |
| `src/render/` | dessin Canvas 2D (fond, repère, objets, particules) |
| `src/audio/` | synthèse Web Audio : musique en fonctions, sonification, bruitages |
| `src/screens/` | menu, arcade, jeu, entraînement, éditeur, options |

Portage PC prévu via Tauri (exécutable léger Windows / Linux / macOS).

## Guides et saisie rapide

- `src/game/lessons.ts` : tutoriels interactifs (pente, f(0), bosse, valeur absolue, décalage, racine, ondes, morceaux, exponentielle). Chaque niveau liste ses guides (`lessons`) ; ils s'ouvrent automatiquement la première fois, puis restent accessibles dans la colonne de droite et dans l'entraînement.
- `src/ui/keypad.ts` : boutons qui insèrent `sin()`, `sqrt()`, `abs()`… avec le curseur entre les parenthèses (la sélection est entourée).
- `src/ui/params.ts` : une lettre libre (a, b, c, h, k, m…) dans une formule devient un curseur, comme dans Desmos. `-a(x - h)^2 + k` affiche trois curseurs ; le cadran et f(0) suivent en direct.

## Aides en partie

- Ligne de visée : un court pointillé montre la direction de départ (pas la trajectoire).
- Après un raté : un trait rouge relie la cible visée au point le plus proche de la trajectoire, avec l'écart (« Missed by 0.7: passed below the target »).
- Zone centrale des cibles : purement visuelle, un tir au centre affiche « Bullseye! » (aucune étoile en plus).
- Le canon glisse sur l'axe vertical dans son support ; il devient rouge si la formule est invalide.

## Modes et contenu

- **Arcade** : 40 niveaux (dont 6 boss) en 6 mondes. Le premier niveau de chaque monde est toujours ouvert ; les suivants se débloquent un par un. Chaque monde suit la même progression : un niveau d'introduction que la nouvelle idée résout directement, puis un paramètre à la fois (pente, départ, sommet, amplitude, période, décalage...), puis une combinaison avec les mondes précédents, et le boss comme examen. Monde 1 : droites (a = Δy / Δx, f(0), droite par deux points). Monde 2 : paraboles (racines, symétrie, sommet), V (pointe, pente des branches), racine carrée. Monde 3 : sinusoïdes (période T, amplitude, cos, déphasage, + k, amplitude croissante). Monde 4 : doublement 2^(x/d), logarithme, demi-vie, cloche. Monde 5 : cube et point d'inflexion, asymptote, max, min, toit. Monde 6 : combinaisons (onde portée par une droite, onde qui s'éteint 2^(-x/d)·cos, max(0, sin), paquet d'ondes cloche × cos). Chaque niveau affiche sous son nom l'idée qu'il enseigne (`concept`), et la victoire sur un boss affiche le bilan du monde (`recap` dans `WORLDS`). Les coordonnées des cibles sont des nombres lisibles sur la grille. `npm run analyze` (logique dans `src/game/shortcuts.ts`) vérifie que chaque niveau **oblige** l'idée qu'il enseigne : aucune famille plus simple (constante, droite, parabole, V, racine, sinusoïde, selon le monde) ne doit le résoudre, ni aucun tir d'un boss ; aucun niveau du monde 1 ne se gagne avec un simple nombre. Un test (`tests/levels.test.ts`) fait la même vérification. Le défi quotidien suit la même règle : les cibles sont placées sur les traits distinctifs de la forme, et le générateur pose des astéroïdes là où une forme plus simple passerait, ou essaie un autre tirage (le niveau du jour est mis en cache). Quand le départ f(0) serait un raccourci, une porte étroite devant le canon (deux murs en x = 0,6) impose un départ raide. Chaque niveau a **3 indices qui guident le raisonnement** (quelle forme, quelle méthode, quels nombres lire), puis la solution en 4e ; un test vérifie qu'aucun indice ne donne la réponse. Chaque monde se termine par un **boss au tour par tour** (`boss.phases` dans `levels.ts`, logique dans `src/game/boss.ts`) : il ne bouge jamais pendant un tir, prend après chaque tir la position dessinée en pointillés (`moves`), change l'arène à chaque phase (murs, plafond, cœur ouvert), et certaines phases font repousser les points faibles sauf si un seul tir les touche tous (`regen`). La musique `BOSS_TRACK` suit les phases.
- **Médaille Bullseye** : gagner un niveau en touchant chaque cible dans sa zone centrale (`BULLSEYE` = 35 % du rayon). La précision est mesurée par `simulateShot` (`precision` sur les événements de cible).
- **Défi du jour** (`src/game/daily.ts`) : niveau généré à partir de la date, une fonction cachée, des cibles sur sa courbe, des obstacles à l'écart ; le test vérifie 365 jours.
- **Golf** : même niveaux (ceux déjà réussis en arcade), score = nombre de caractères tirés, espaces gratuits, pas de paramètres. Une victoire en Arcade compte aussi en Golf (sauf si un tir utilisait des curseurs a, h, k...), pour ne pas devoir refaire un niveau déjà fait au plus court.
- **Carnet** (`src/game/notebook.ts`) : 13 familles de fonctions, remplies par la première formule qui touche une cible avec chacune.
- **Confort** : raccourcis Alt+R/T/H/G, Alt+0 ; zoom molette + glisser (`src/render/viewport.ts`) ; replay au ralenti et copie des formules sur l'écran de victoire.

## Son

- La balle joue avec la musique : à chaque croche, une note pincée de l'accord en cours, choisie selon y (plus haut = plus aigu) ; l'arpège du morceau se tait pendant le tir pour lui laisser la place. Le son suit aussi x en stéréo.
- Une cible touchée joue une note de l'accord en cours, sur le temps ; chaque cible du même tir monte d'un cran dans l'accord, un Bullseye ajoute une note aiguë.
- Musique adaptative : un peu filtrée pendant la visée (elle garde son rythme), pleine pendant le tir ; arrangement plus dur et tempo plus rapide pour les boss, à chaque phase ; accélération quand il ne reste qu'une cible ; la victoire joue une petite phrase calée sur la mesure.
- Chaque monde a son timbre (`PALETTES` dans `src/audio/engine.ts`) : scie claire, carré creux, sons ronds, sons désaccordés et légèrement abîmés, notes pincées avec plus de percussions.
- Petits sons d'interface (touches rapides, curseurs dont la hauteur suit la valeur), craquement de roche et timbre par équipe en 1 contre 1, limiteur général pour que rien ne sature.

## Méthodes et langue

Les guides finissent par une **méthode** réutilisable (a = rise / run, soit Δy / Δx en français ; a = Δy / Δx² depuis le sommet ; A sin(2pi x / T) ; 2^(x/d) double tous les d ; demi-vie ; a = Δy / Δx³ depuis le point d'inflexion ; toit en min) : un dessin en pointillés montre quoi mesurer sur la grille, et la formule garde la fraction (`(4/8)x`) au lieu de donner le résultat. Champ `method` et `marks` des étapes dans `src/game/lessons.ts`.

**Français / anglais** : bouton EN | FR sur l'accueil et dans les paramètres (`settings.lang`, langue du navigateur par défaut). `t('texte anglais')` dans `src/i18n/index.ts` ; traductions de l'interface dans `src/i18n/fr-ui.ts`, des niveaux et guides dans `src/i18n/fr-content.ts`. `tests/i18n.test.ts` échoue si un texte n'a pas sa traduction. La version française tutoie le joueur et emploie le vocabulaire du lycée (coefficient directeur, ordonnée à l'origine, forme canonique, période, amplitude, asymptote, point d'inflexion, demi-vie) ; nombres et points affichés à la française (`num()`, `point()` : 2,5 et (8 ; 2,5)), mais le point décimal reste dans les formules.
