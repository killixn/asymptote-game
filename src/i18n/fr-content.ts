// Version française des niveaux et des guides. Les clés sont les id ; un test
// vérifie que chaque niveau et chaque guide a sa traduction, avec le même nombre
// d'indices, de phases et d'étapes.

export interface LevelFr {
  name: string;
  intro: string;
  hints: string[];
  boss?: { name: string; phases: string[] };
}

export interface LessonFr {
  title: string;
  steps: { text: string; method?: string }[];
}

export const WORLDS_FR: Record<number, { name: string; subtitle: string; recap: string[] }> = {
  1: { name: 'Droites', subtitle: 'y = ax + b', recap: ["a est le coefficient directeur : Δy / Δx, lu sur la grille.", "b est l'ordonnée à l'origine f(0) : le canon y glisse avant de tirer.", "Deux points donnent la droite : le coefficient entre eux, puis on remonte jusqu'à x = 0."] },
  2: { name: 'Courbes', subtitle: 'x^2, |x|, sqrt(x)', recap: ["Un U ou une colline de sommet (h ; k) : a = Δy / Δx².", "Un V de pointe (h ; k) : il tourne d'un coup.", "Raide au départ, puis de plus en plus lent."] },
  3: { name: 'Sinusoïdes', subtitle: 'sin, cos', recap: ["A est la hauteur des sommets, T la distance d'un sommet au suivant.", "Le cosinus part d'un sommet, le sinus de l'axe médian.", "h décale l'onde vers la droite, k remonte son axe médian."] },
  4: { name: 'Croissance', subtitle: '2^x, ln, décroissance, cloche', recap: ["Double tous les d : plate longtemps, puis elle décolle.", "Divisée par 2 tous les d : elle tend vers 0 sans jamais l'atteindre.", "L'inverse de l'exponentielle : elle monte vite, puis s'aplatit.", "Une cloche : une bosse aux bords plats, de sommet (h ; A)."] },
  5: { name: 'Puissances et morceaux', subtitle: 'x^3, 1/x, min, max', recap: ["Un S qui s'aplatit un instant en (h ; k), son point d'inflexion.", "S'approche de l'asymptote y = d sans jamais l'atteindre.", "Garder la plus basse ou la plus haute de deux courbes : toits, plateaux, planchers."] },
  6: { name: 'Combinaisons', subtitle: 'f + g, f × g', recap: ["Une onde portée par une autre courbe : trouve d'abord la courbe du milieu.", "L'enveloppe fixe la hauteur de chaque sommet : échos, crescendos, paquets.", "Coupe tout ce qui passe sous 0."] },
};

export const LEVELS_FR: Record<string, LevelFr> = {
  // ───── Monde 1 : droites ─────
  'w1-1': {
    name: 'Premier tir',
    intro: "Ton canon est en (0 ; 0) et la balle suit la courbe de la fonction que tu tapes. Tape x puis Entrée : sur la droite y = x, l'ordonnée est toujours égale à l'abscisse.",
    hints: [
      'La balle suit exactement ta courbe : celle-ci doit passer par les deux cibles.',
      'Lis les coordonnées des deux cibles : pour chacune, y est égal à x.',
      "Par le canon et les deux cibles, l'ordonnée est partout égale à l'abscisse : un carreau vers le haut pour chaque carreau vers la droite.",
    ],
  },
  'w1-2': {
    name: 'La pente',
    intro: "Le nombre devant x est le coefficient directeur : 2x monte de 2 à chaque pas vers la droite, 0.25x seulement de 0,25. Trouve celui qui monte jusqu'à la cible. Dans les formules, la virgule s'écrit avec un point.",
    hints: [
      'Une droite qui part du canon : seul le nombre devant x change.',
      "Pour chaque pas de 1 vers la droite, la droite doit monter d'autant, jusqu'à la cible.",
      'Du canon à la cible : Δx = 8 et Δy = 4. Combien monte-t-on pour un pas de 1 ?',
    ],
  },
  'w1-3': {
    name: 'Descente',
    intro: "Un coefficient négatif fait descendre la droite. Les astéroïdes ne laissent qu'un couloir : ni trop plat, ni trop raide.",
    hints: [
      'La cible est plus bas que le canon : la droite descend, son coefficient est négatif.',
      "Trop douce, tu touches l'astéroïde du haut ; trop raide, celui du bas.",
      'Du canon à la cible : Δx = 12 et Δy = -4.',
    ],
  },
  'w1-4': {
    name: 'Dans la fente',
    intro: "Ici, le coefficient n'est pas un nombre rond. Lis la cible sur la grille : a = Δy / Δx.",
    hints: [
      'Vise droit sur la cible : la fente est exactement sur le chemin.',
      'a = Δy / Δx, mesurés du canon à la cible. Tu peux taper une fraction.',
      'Du canon à la cible : Δx = 14 et Δy = 3,5.',
    ],
  },
  'w1-5': {
    name: 'Hauteur de départ',
    intro: "Dans y = ax + b, le nombre b vaut f(0) : avant de tirer, le canon glisse le long de l'axe des ordonnées jusqu'à cette hauteur. Ici, tout tir partant de (0 ; 0) touche un astéroïde.",
    hints: [
      "Une droite de (0 ; 0) à la cible touche l'astéroïde du bas, et une droite horizontale touche l'autre.",
      "Pars d'ailleurs : + b déplace le départ en (0 ; b). Plus bas marche aussi bien que plus haut.",
      'Pars de (0 ; -4) : de là à la cible, Δx = 12 et Δy = 6.',
    ],
  },
  'w1-6': {
    name: 'Départ et pente',
    intro: "y = ax + b : b est l'ordonnée à l'origine f(0), a le coefficient directeur à partir de là. Les deux astéroïdes bloquent un départ en 0 : pars plus haut et descends.",
    hints: [
      "Depuis (0 ; 0), tu touches l'astéroïde du bas, et une droite horizontale rate la cible. Il te faut un départ et une pente.",
      'Choisis d\'abord le départ b, puis mesure Δy / Δx de (0 ; b) à la cible, et non depuis (0 ; 0).',
      'Pars de 2 : de (0 ; 2) à (12 ; -1), Δx = 12 et Δy = -3.',
    ],
  },
  'w1-7': {
    name: 'Alignement',
    intro: "Deux cibles, un seul tir. Une seule droite passe par les deux : trouve d'abord son coefficient directeur, puis son ordonnée à l'origine.",
    hints: [
      'Aucune droite partant de (0 ; 0) ne passe par les deux cibles : il faut une hauteur de départ.',
      "Calcule le coefficient d'une cible à l'autre, pas depuis le canon.",
      "De (6 ; 1) à (14 ; 5) : Δx = 8 et Δy = 4. Puis recule de 6 depuis la première cible jusqu'à x = 0 pour trouver b.",
    ],
  },
  'w1-boss': {
    name: 'BOSS : la Sentinelle',
    intro: 'Les boss se jouent au tour par tour : ils ne bougent jamais pendant que ta balle vole. Après chaque tir, la Sentinelle va à la place en pointillés. Son noyau arrête les balles.',
    hints: [
      "Phase 1 : un point par tir. La Sentinelle glisse de 2 vers la gauche après ton premier tir, puis revient : vise l'endroit où se trouve l'autre point maintenant.",
      'Les astéroïdes bloquent les tirs horizontaux : chaque tir est une droite avec une pente, a = Δy / Δx depuis le canon.',
      "Phase 2 : une seule droite pour les deux points. Calcule le coefficient entre eux, puis remonte jusqu'à x = 0 pour trouver b.",
    ],
    boss: {
      name: 'la Sentinelle',
      phases: ['Phase 1 : la Sentinelle glisse après chaque tir.', "Phase 2 : le noyau s'ouvre. Les deux points se régénèrent : touche-les d'un seul tir."],
    },
  },

  // ───── Monde 2 : courbes ─────
  'w2-1': {
    name: 'La cuvette',
    intro: "x^2 dessine une parabole en U, plate au départ puis de plus en plus raide. 0.1x^2 donne un U plus ouvert. Une droite touche l'astéroïde : il faut courber.",
    hints: [
      "La droite qui mène à la cible traverse l'astéroïde. Un U part à plat et se glisse dessous.",
      'a*x^2 est un U qui part du canon. À la cible, il vaut a*x*x : choisis a en conséquence.',
      'La cible est en (10 ; 5) : il faut a*10*10 = 5.',
    ],
  },
  'w2-2': {
    name: 'Par-dessus le mur',
    intro: "Avec un signe moins, le U se retourne. x(x - 10) s'annule en x = 0 et en x = 10 : ce sont ses racines, la parabole retombe là.",
    hints: [
      'Une droite touche le mur ou rate la cible : il faut monter, puis redescendre.',
      'Une parabole qui part de 0 et retombe en w : y = -a*x(x - w). Où doit-elle retomber ?',
      "Elle retombe sur la cible en x = 10, donc son sommet est en x = 5 : au-dessus du mur (1,8), sous l'astéroïde.",
    ],
  },
  'w2-3': {
    name: 'Arc-en-ciel',
    intro: 'Deux cibles à la même hauteur et un astéroïde juste entre elles. Une parabole est symétrique : son sommet est au milieu.',
    hints: [
      "Passe en arc au-dessus de l'astéroïde : une parabole qui passe par les deux cibles.",
      'Même hauteur des deux côtés : le sommet est au milieu, en x = 6. Une parabole qui part du canon avec son sommet en 6 retombe en 12.',
      'y = -a*x(x - 12). En x = 2, elle vaut a*2*10 : il faut que ce soit 3.',
    ],
  },
  'w2-4': {
    name: 'Le sommet',
    intro: "Une des cibles est le sommet de la parabole. La forme canonique -a(x - h)^2 + k place le sommet en (h ; k).",
    hints: [
      'La cible du milieu est le sommet. Les deux autres sont sur ses flancs, à la même hauteur.',
      'Sommet en (6 ; 4) : y = -a(x - 6)^2 + 4. Ensuite a = Δy / Δx², mesurés depuis le sommet.',
      "Du sommet à une cible du côté : Δx = 4 et Δy = -2.",
    ],
  },
  'w2-5': {
    name: 'La vallée',
    intro: 'La valeur absolue |x| dessine un V. Tape abs(x) ou |x|. |x - h| + k place sa pointe en (h ; k).',
    hints: [
      'On descend, puis on remonte : un V, dont la pointe est sur la cible du milieu.',
      '|x - h| + k place la pointe en (h ; k). Depuis la pointe, chaque branche monte de 1 pour chaque pas de 1 sur le côté.',
      'La pointe est la cible (7 ; -1). De là à (14 ; 6) : Δx = 7 et Δy = 7. Pas besoin de nombre devant.',
    ],
  },
  'w2-6': {
    name: 'Sous le surplomb',
    intro: "Chaque branche d'un V est une droite. Dans a|x - h| + k, a est le coefficient directeur des branches, comme au Monde 1.",
    hints: [
      'Plonge sous le surplomb, puis remonte : un V, plus raide que |x|.',
      'La cible la plus basse est la pointe. Chaque branche est une droite : a = Δy / Δx, mesurés depuis la pointe.',
      'De la pointe (8 ; -6) à la cible (14 ; 3) : Δx = 6 et Δy = 9.',
    ],
  },
  'w2-7': {
    name: 'Racine carrée',
    intro: 'sqrt(x) monte en flèche dès le canon, puis de moins en moins vite. Passe par la porte étroite juste devant le canon.',
    hints: [
      "Passe la porte, grimpe en flèche au-dessus de l'astéroïde, puis continue à monter de plus en plus lentement : une racine carrée.",
      'a*sqrt(x) multiplie la hauteur : choisis a pour que la courbe atteigne les cibles.',
      'sqrt(4) = 2 et la cible est à 2,4. Vérifie avec sqrt(9) = 3 : la cible est à 3,6.',
    ],
  },
  'w2-boss': {
    name: 'BOSS : le Gardien',
    intro: "Le Gardien se cache derrière un couloir et un bouclier, puis montre deux points faibles qu'aucune courbe arrondie ne peut relier depuis le canon. Une courbe de ce monde par phase.",
    hints: [
      'Phase 1 : une droite touche le couloir ou le bouclier. Un U y = a*x^2 reste bas dans le couloir, puis passe au-dessus du bouclier.',
      'Pour le U : au point (15 ; 4,5), a*15*15 doit valoir 4,5.',
      "Phase 2 : un U est trop arrondi pour tourner au point bas tout en partant de la carte, un V tourne d'un coup. Pointe en (12 ; -3), puis de là jusqu'à (18 ; 1,5) : Δx = 6 et Δy = 4,5.",
    ],
    boss: {
      name: 'le Gardien',
      phases: ['Phase 1 : traverse le couloir, puis passe au-dessus du bouclier.', 'Phase 2 : les murs tombent. Les deux points se régénèrent : un seul virage serré pour les deux.'],
    },
  },

  // ───── Monde 3 : sinusoïdes ─────
  'w3-1': {
    name: 'Première vague',
    intro: 'sin oscille entre -1 et 1. sin(2pi x/8) fait une oscillation complète tous les 8 : tape-la et regarde.',
    hints: [
      'Les cibles montent, descendent, montent, descendent : une sinusoïde, pas une droite.',
      "sin(2pi x/T) se répète tous les T. Ici, un maximum, un minimum et un maximum sont espacés de 4.",
      "D'un maximum au suivant, il y a 8 : c'est la période T.",
    ],
  },
  'w3-2': {
    name: 'Amplitude',
    intro: "Le nombre devant sin règle la hauteur des oscillations : c'est l'amplitude. 3sin(...) va de -3 à 3.",
    hints: [
      'Même rythme que le niveau précédent, mais des vagues plus hautes.',
      "A*sin(2pi x/T) : A est la hauteur d'un maximum, T l'écart entre deux maximums.",
      'Les maximums sont à la hauteur 3, espacés de 8.',
    ],
  },
  'w3-3': {
    name: 'Houle',
    intro: "À toi de lire la période : l'écart entre deux maximums.",
    hints: [
      "Maximum, minimum, maximum : la même sinusoïde, mais plus lente qu'avant.",
      "D'un maximum au minimum suivant, il y a une demi-période.",
      'Maximum en x = 3, minimum en x = 9 : la demi-période vaut 6. L\'amplitude vaut 2.',
    ],
  },
  'w3-4': {
    name: 'Marée',
    intro: 'cos est la même courbe que sin, mais elle démarre à son maximum : cos(0) = 1. Le canon glisse d\'abord en haut.',
    hints: [
      'Pars haut, plonge vers la première cible, remonte : le cosinus démarre à son maximum.',
      "A*cos(2pi x/T) : A est l'amplitude, T la période, comme avec sin.",
      "Du départ (un maximum) au minimum en x = 5, il y a une demi-période.",
    ],
  },
  'w3-5': {
    name: 'Déphasage',
    intro: "Les vagues ont la bonne taille, mais pas au bon endroit. (x - h) décale une courbe de h vers la droite.",
    hints: [
      'La période et l\'amplitude se lisent facilement. Seule la position est fausse.',
      'sin(2pi x/8) a son premier maximum en x = 2. Écris (x - h) au lieu de x pour la décaler de h vers la droite.',
      'Ici, le premier maximum est en x = 4 : 2 plus loin que d\'habitude.',
    ],
  },
  'w3-6': {
    name: 'Au-dessus du sol',
    intro: "Une sinusoïde peut flotter plus haut : + k remonte toute la courbe. Ne touche pas le sol.",
    hints: [
      "Les maximums et les minimums ne sont pas symétriques autour de 0 : le milieu de la courbe est plus haut.",
      "La ligne médiane est à mi-chemin entre un maximum et un minimum. Ajoute-la à la fin : A*sin(2pi x/T) + k.",
      "Maximums à 4, minimums à 0 : le milieu est à 2 et l'amplitude vaut 2. La période vaut 8.",
    ],
  },
  'w3-7': {
    name: 'Crescendo',
    intro: "Chaque vague est plus grande que la précédente. Multiplie la sinusoïde par quelque chose qui grandit avec x.",
    hints: [
      "La période ne change pas, seule l'amplitude grandit : elle dépend de x.",
      "c*x*sin(2pi x/8) : en x, l'amplitude vaut c*x.",
      'En x = 10, le maximum est à 2,5. Combien vaut 2,5 / 10 ?',
    ],
  },
  'w3-boss': {
    name: "BOSS : l'Oscillateur",
    intro: "Faufile-toi entre les murs. Entre les phases, l'Oscillateur les inverse et ferme son noyau.",
    hints: [
      "Phase 1 : les murs t'obligent à descendre d'abord, puis à monter : une sinusoïde qui démarre vers le bas, avec un signe moins.",
      'Lis la période sur les murs et les points : maximums et minimums sont espacés de 5.',
      "Phase 2 : les murs s'inversent et le noyau est sur l'axe. La même sinusoïde, retournée et remontée de 2, passe au-dessus.",
    ],
    boss: {
      name: "l'Oscillateur",
      phases: ["Phase 1 : d'abord vers le bas, puis vers le haut.", "Phase 2 : les murs s'inversent et le noyau se ferme. Les deux points se régénèrent : une seule sinusoïde pour les deux."],
    },
  },

  // ───── Monde 4 : croissance ─────
  'w4-1': {
    name: 'Doublement',
    intro: "2^(x/2) double tous les 2 : 1, 2, 4, 8... Plate pendant longtemps, puis de plus en plus rapide. C'est une croissance exponentielle.",
    hints: [
      "Longe le couloir presque à plat, puis monte de plus en plus vite : les écarts entre les cibles doublent.",
      "Mesure les cibles depuis la droite y = -3 : 1, 2, 4, 8, une tous les 2. 2^((x - h)/2) vaut 1 en x = h et double tous les 2.",
      "La première cible est 1 au-dessus de -3, en x = 14 : fais démarrer le doublement là, puis descends toute la courbe de 3.",
    ],
  },
  'w4-3': {
    name: 'Croissance lente',
    intro: "Le logarithme fait l'inverse de l'exponentielle : il monte vite, puis s'aplatit. ln(x) n'existe pas en 0 : décale-le, ln(x + 1).",
    hints: [
      "Passe la porte, grimpe vite au-dessus de l'astéroïde, puis continue à monter de plus en plus lentement.",
      'Décalé de 1, le logarithme part de 0 comme ton canon. Multiplie-le pour changer sa hauteur.',
      'En x = 19, le logarithme décalé vaut ln(20), environ 3. La cible y est à 6.',
    ],
  },
  'w4-4': {
    name: 'Demi-vie',
    intro: "Un exposant négatif transforme la croissance en décroissance : 2^(-x/2) est divisé par 2 tous les 2 et n'atteint jamais 0. La porte t'oblige à partir haut.",
    hints: [
      'Pars haut et décrois vers 0 : régulièrement, la hauteur est divisée par deux.',
      "A*2^(-x/d) : A est la valeur de départ, d la demi-vie, la distance pour perdre la moitié.",
      "En x = 2 la cible est à 3, en x = 4 à 1,5 : la moitié tous les 2. Quelle est alors la hauteur en x = 0 ?",
    ],
  },
  'w4-5': {
    name: 'Courbe en cloche',
    intro: "Une parabole redescend sans fin. La courbe en cloche exp(-x^2) fait une bosse aux bords plats : plat, montée, descente, plat.",
    hints: [
      "Plat, une bosse, puis plat à nouveau : une parabole ne redevient jamais plate.",
      "A*exp(-((x - h)/w)^2) : le sommet est en (h ; A), et la bosse s'étend sur environ 2w de chaque côté.",
      'Sommet en (10 ; 4). Elle doit encore être basse en x = 7 et x = 13 pour passer sous les murs : la bosse est étroite, w est petit.',
    ],
  },
  'w4-boss': {
    name: "BOSS : l'Exposant",
    intro: "L'Exposant se cache au bout d'un long couloir, puis montre trois points que seule une cloche peut relier. D'abord l'exponentielle, ensuite la cloche.",
    hints: [
      'Phase 1 : à plat dans le couloir, puis tout droit vers le haut : une exponentielle qui décolle tard.',
      "2^(x - h) vaut 1 en x = h et double à chaque pas de 1. Le point est en (18 ; 4) : 4, c'est deux doublements après 1.",
      "Phase 2 : les astéroïdes bloquent toute courbe à mi-hauteur entre les points. Une cloche reste plate, monte vite jusqu'à son sommet en x = 12 et redescend : 4exp(-((x - 12)/w)^2).",
    ],
    boss: {
      name: "l'Exposant",
      phases: ['Phase 1 : traverse le couloir, puis tout droit vers le haut.', 'Phase 2 : les murs tombent, deux colonnes d\'astéroïdes restent. Les trois points se régénèrent : une seule courbe pour les trois.'],
    },
  },

  // ───── Monde 5 : puissances et morceaux ─────
  'w5-1': {
    name: 'Le S',
    intro: "x^3 monte, s'aplatit un instant, puis remonte : un S. a(x - h)^3 + k place ce point d'inflexion en (h ; k).",
    hints: [
      "Monte, passe à plat dans la fente étroite, puis remonte : un S, avec x^3.",
      "Le point d'inflexion est au milieu de la fente. Ensuite a = Δy / Δx³, mesurés depuis ce point.",
      "Point d'inflexion (8 ; 1). De là à la cible (16 ; 5) : Δx = 8 et Δy = 4.",
    ],
  },
  'w5-2': {
    name: 'Jamais tout à fait',
    intro: "d - k/(x + c) monte vers d sans jamais l'atteindre : la droite y = d est une asymptote. Pars bas par la porte, grimpe vite, puis glisse sous le plafond.",
    hints: [
      "Grimpe vite, puis approche-toi du plafond sans le toucher : une courbe avec une asymptote.",
      'd - k/(x + c) n\'atteint jamais d : prends d juste sous le plafond. En x = 0, la courbe vaut d - k/c.',
      'La courbe se stabilise sous 3. Essaie c = 1 : en x = 1 elle doit valoir 0, donc 3 - k/2 = 0.',
    ],
  },
  'w5-3': {
    name: 'La marche',
    intro: "max garde la plus haute de deux courbes. max(0, droite) reste à 0 tant que la droite est négative, puis la suit.",
    hints: [
      "Longe le couloir à 0, puis monte en ligne droite : deux morceaux.",
      'max(0, a(x - c)) vaut 0 avant x = c, puis monte avec un coefficient a.',
      "La rampe commence au bout du couloir, en x = 12. De (12 ; 0) à (14 ; 2) : Δy / Δx.",
    ],
  },
  'w5-4': {
    name: 'Plateau',
    intro: 'min garde la plus basse de deux courbes. min(droite, c) suit la droite, puis reste à plat à la hauteur c.',
    hints: [
      'Monte en ligne droite, puis reste à plat sous le plafond : deux morceaux.',
      "min(a*x, c) monte avec un coefficient a jusqu'à atteindre c, puis reste à c.",
      'Les deux premières cibles donnent la pente : Δx = 2 et Δy = 1. Les deux dernières donnent la hauteur du plateau.',
    ],
  },
  'w5-5': {
    name: 'Le toit',
    intro: "Deux droites assemblées avec min font un toit : on monte avec l'une, on descend avec l'autre. Le sommet est leur point d'intersection.",
    hints: [
      "On monte jusqu'à un sommet, puis on redescend plus raide : deux droites différentes. Un V ou une parabole serait symétrique.",
      "Construis chaque côté avec Δy / Δx : une droite depuis le canon, une autre par le sommet et la dernière cible. min garde la plus basse.",
      'Côté gauche : de (0 ; 0) au sommet (9 ; 4,5). Côté droit : du sommet à (11 ; 1,5), Δx = 2 et Δy = -3.',
    ],
  },
  'w5-boss': {
    name: "BOSS : le Chef d'orchestre",
    intro: "Le boss final, en trois phases : une rampe, un toit, puis un toit avec un plancher. Chaque phase se construit avec min et max, et chaque phase se régénère : un seul tir par phase.",
    hints: [
      'Phase 1 : le couloir impose un départ à plat, les trois points une pente de 0,5 ensuite. max(0, ...) garde une droite à plat tant qu\'elle est négative.',
      'Phase 2 : une pente douce depuis le canon, puis une chute brutale. Le min de deux droites fait un toit dont les deux pans peuvent être différents.',
      'Phase finale : un plancher à -2 sous la dalle pour les deux points de gauche, puis un toit dont le sommet est en (16 ; 2). max(-2, ...) garde le plancher, min(...) construit le toit.',
    ],
    boss: {
      name: "le Chef d'orchestre",
      phases: [
        'Phase 1 : trois points faibles qui se régénèrent : un seul tir pour les trois.',
        'Phase 2 : trois points se régénèrent encore : un seul toit pour les trois.',
        "Phase finale : le noyau s'ouvre et une dalle descend. Les quatre points se régénèrent : un seul tir pour les quatre.",
      ],
    },
  },

  // ───── Monde 6 : combinaisons ─────
  'w6-1': {
    name: 'Sur la pente',
    intro: "Les cibles montent et descendent, mais elles grimpent aussi : une sinusoïde seule reste à niveau, une droite seule n'ondule pas. Additionne-les.",
    hints: [
      "Cherche la droite du milieu : à mi-hauteur entre chaque sommet et le creux suivant. Ajoute ensuite une onde autour d'elle.",
      'La droite du milieu va de (2 ; 2) à (18 ; 6) : elle passe par le canon avec un coefficient directeur de 0,25. Mesure ensuite l\'onde autour.',
      'Autour du milieu, les sommets sont 1,5 au-dessus et les creux 1,5 en dessous, et un sommet revient tous les 8.',
    ],
  },
  'w6-2': {
    name: 'Écho qui s\'éteint',
    intro: "L'onde part fort puis s'éteint : chaque sommet vaut la moitié du précédent. Multiplie une sinusoïde par une décroissance.",
    hints: [
      "Les sommets et les creux gardent le même rythme mais rapetissent : une sinusoïde multipliée par quelque chose qui diminue.",
      "Les hauteurs font 4, 2, 1, 0,5... : divisées par 2 tous les 4. C'est l'enveloppe A*2^(-x/d).",
      'Enveloppe 4*2^(-x/4). Un sommet tous les 8, avec un sommet en x = 0 : un cosinus.',
    ],
  },
  'w6-3': {
    name: 'Redresseur',
    intro: "Des bosses avec du plat entre elles : l'onde est coupée partout où elle passe sous 0. max(0, ...) ne garde que les moitiés du haut.",
    hints: [
      "Une sinusoïde simple passe aussi par les sommets et par les cibles du plat, mais elle se bombe entre elles : c'est là que sont les murs.",
      "max(0, f) vaut f là où f est positive, et 0 ailleurs : l'onde, avec ses creux aplatis.",
      'Les sommets sont à la hauteur 3 et reviennent tous les 8, à partir de x = 2.',
    ],
  },
  'w6-4': {
    name: "Paquet d'ondes",
    intro: "Du silence, puis une salve d'ondes, puis le silence à nouveau. L'onde n'est forte qu'au milieu : multiplie-la par une cloche.",
    hints: [
      'Plat des deux côtés, des oscillations rapides au milieu : une enveloppe en cloche multipliée par une sinusoïde.',
      "L'enveloppe est une cloche 4exp(-((x - h)/w)^2), avec son sommet au point le plus haut, (12 ; 4).",
      'Un sommet tous les 4, dont un en x = 12 : cos(2pi (x - 12)/4). Largeur de la cloche : w = 4.',
    ],
  },
  'w6-boss': {
    name: 'BOSS : le Compositeur',
    intro: 'Le Compositeur écrit à deux voix. La phase 1 les additionne, la phase 2 les multiplie. Les deux phases se régénèrent : un seul tir par phase.',
    hints: [
      "Phase 1 : trouve la droite du milieu, puis l'onde autour : sommets 2 au-dessus, creux 2 en dessous, un sommet tous les 6.",
      'Phase 1, droite du milieu : de (6 ; -2) à (18 ; 4), coefficient directeur 0,5. Un sommet en x = 6 : un cosinus.',
      "Phase 2 : les sommets grandissent et doublent tous les 5 : une enveloppe 0.5*2^(x/5) multipliée par une onde avec un sommet tous les 4, le premier en x = 1.",
    ],
    boss: {
      name: 'le Compositeur',
      phases: ['Phase 1 : cinq points qui se régénèrent. Deux voix additionnées.', 'Phase finale : les voix se multiplient. Quatre points se régénèrent : un seul tir pour les quatre.'],
    },
  },
};

export const LESSONS_FR: Record<string, LessonFr> = {
  slope: {
    title: 'Droites et coefficient directeur',
    steps: [
      { text: 'Le nombre devant `x` est le coefficient directeur (la pente) : quand on avance de 1 vers la droite, la droite monte de `a`.' },
      { text: 'Un coefficient négatif fait descendre la droite. Plus il est proche de 0, plus la pente est douce : `x/3` revient au même que `0.333x`.' },
      {
        method: 'a = Δy / Δx',
        text: "Pour viser un point depuis le canon, lis sur la grille l'écart horizontal Δx et l'écart vertical Δy. Le coefficient directeur vaut Δy / Δx. Tape-le sous forme de fraction : le jeu fait la division.",
      },
    ],
  },
  start: {
    title: "Ordonnée à l'origine f(0)",
    steps: [
      {
        text: "`f(0)` est le point où la courbe coupe l'axe des ordonnées. S'il n'est pas nul, le canon glisse d'abord jusqu'à lui, puis tire. Un nombre seul donne une droite horizontale.",
      },
      { text: "Les deux ensemble : dans `y = a*x + b`, `b` est l'ordonnée à l'origine `f(0)` et `a` le coefficient directeur." },
      {
        method: 'y = (Δy / Δx) x + b',
        text: "Tu ne pars pas de 0 ? Mesure Δx et Δy depuis le point de DÉPART (0 ; b). Avec deux cibles, calcule Δy / Δx entre elles, puis remonte jusqu'à x = 0 pour trouver b.",
      },
    ],
  },
  bump: {
    title: 'Paraboles',
    steps: [
      { text: "`x^2` dessine une parabole tournée vers le haut : plate en bas, de plus en plus raide. Un petit coefficient l'élargit, un signe moins la retourne." },
      {
        text: "Une parabole qui part de 0 et retombe en `w` : `y = -a*x(x - w)`. Elle s'annule en 0 et en `w` (ses racines) et son sommet est au milieu, en `x = w/2`.",
      },
      { text: 'Pour placer le sommet exactement en (h ; k), utilise la forme canonique : `y = -a(x - h)^2 + k`.' },
      {
        method: 'a = Δy / Δx² depuis le sommet',
        text: "Pour régler l'ouverture : depuis le sommet, décale-toi de Δx sur le côté ; la courbe a bougé de `a*Δx*Δx`. Lis donc Δx et Δy sur la grille : a = Δy / Δx².",
      },
    ],
  },
  abs: {
    title: 'Valeur absolue : le V',
    steps: [
      { text: '`|x|` (ou `abs(x)`) dessine un V de pointe 0 : il vaut x à droite et -x à gauche.' },
      {
        method: 'chaque branche est une droite : a = Δy / Δx depuis la pointe',
        text: 'Dans `a|x - h| + k`, la pointe est en (h ; k) et les deux branches sont des droites de coefficient `a`. Mesure Δy / Δx entre la pointe et une cible, comme au Monde 1.',
      },
    ],
  },
  shift: {
    title: 'Translater une courbe',
    steps: [
      { text: "Écris `(x - h)` à la place de `x` pour décaler n'importe quelle courbe de `h` vers la DROITE. `(x + h)` la décale vers la gauche." },
      { text: 'Ajoute un nombre à la fin pour monter la courbe, soustrais-le pour la descendre.' },
      { text: 'Ça marche avec toutes les fonctions. Une sinusoïde décalée vers la droite : `sin(2pi (x - h)/8)`.' },
    ],
  },
  sqrt: {
    title: 'Racine carrée',
    steps: [
      {
        text: '`sqrt(x)` part de 0, monte vite, puis de moins en moins. Multiplie-la pour monter plus haut. Repères : sqrt(4) = 2, sqrt(9) = 3, sqrt(16) = 4.',
      },
      { text: "`sqrt(x - h)` ne commence qu'en `x = h`. Avant, elle n'existe pas : une balle y exploserait." },
    ],
  },
  waves: {
    title: 'Sinusoïdes : sin et cos',
    steps: [
      { text: '`sin(2pi x/T)` fait une oscillation complète tous les `T` : monte à 1, descend à -1, revient à 0. `T` est la période.' },
      { text: "`A*sin(2pi x/T)` oscille entre `-A` et `A`. `A` est l'amplitude : la hauteur d'un maximum." },
      { text: 'Le cosinus est la même courbe, décalée : il démarre à son maximum, `cos(0) = 1`. Avec `-cos`, il démarre au minimum.' },
      {
        method: 'y = A sin(2pi x / T)',
        text: "Lis deux choses sur la grille : la hauteur d'un maximum (`A`) et l'écart entre deux maximums (`T`). D'un maximum au minimum suivant, il y a une demi-période.",
      },
    ],
  },
  pieces: {
    title: 'Morceaux : min, max, if',
    steps: [
      { text: '`max(0, a(x - c))` reste à 0 tant que la droite est négative, puis la suit : plat, puis une montée à partir de `x = c`.' },
      {
        text: "`min(a*x, c)` monte, puis reste à `c` : `min` garde la plus basse des deux, `max` la plus haute. `if(x < c, A, B)` change aussi de courbe, mais si A et B ne se rejoignent pas en c, la courbe fait un saut et la balle explose.",
      },
      {
        method: "min de deux droites = un toit, dont le sommet est leur point d'intersection",
        text: "Construis chaque côté comme une droite avec Δy / Δx, puis assemble-les : `min` garde la plus basse (un toit), `max` la plus haute (une vallée).",
      },
    ],
  },
  exp: {
    title: 'Croissance exponentielle',
    steps: [
      {
        method: '2^(x/d) double tous les d',
        text: "`2^(x/d)` part de 1 et double tous les `d` : 1, 2, 4, 8... Lente au début, puis de plus en plus rapide. Soustrais un nombre pour la descendre.",
      },
      { text: "`exp(x)` suit la même idée avec le nombre e = 2,72 au lieu de 2 : elle est multipliée par e à chaque pas de 1. C'est LA fonction exponentielle des maths." },
      {
        method: 'exp(x - h) vaut 1 en x = h, puis e = 2,72 un pas plus loin',
        text: "Sers-toi d'un repère : `exp(x - h)` est minuscule avant h, vaut exactement 1 en `x = h` et 2,72 en `h + 1`. Place h là où la montée doit commencer.",
      },
    ],
  },
  log: {
    title: 'Logarithme népérien',
    steps: [
      {
        text: "Le logarithme `ln` est la réciproque de l'exponentielle : il monte vite au début, puis s'aplatit. `ln(x + 1)` part de 0. Repères : ln(10) ≈ 2,3 et ln(20) ≈ 3.",
      },
      { text: "`ln(x)` n'existe pas en 0 ni en dessous : décale-le avec `ln(x + c)`. Un petit `c` donne un départ plus raide." },
    ],
  },
  decay: {
    title: 'Décroissance et demi-vie',
    steps: [
      {
        method: 'A*2^(-x/d) perd la moitié tous les d',
        text: "Un exposant négatif transforme la croissance en décroissance : `A*2^(-x/d)` part de A et est divisée par 2 tous les `d`. Elle n'atteint jamais 0. Ce `d` s'appelle la demi-vie.",
      },
      { text: "Avec e : `A*exp(-x/s)` décroît de la même façon. Ajoute un nombre pour tendre vers une autre valeur : avec `+ c`, la courbe tend vers `y = c` au lieu de 0." },
    ],
  },
  bell: {
    title: 'Courbe en cloche',
    steps: [
      { text: "`exp(-x^2)` est une bosse de hauteur 1 en x = 0, aux bords plats : contrairement à une parabole, elle redescend vers 0 et y reste." },
      { text: "Place le sommet en x = h avec `(x - h)`, et élargis en divisant : `A*exp(-((x - h)/w)^2)`. La courbe est presque plate au-delà de 2w de chaque côté." },
    ],
  },
  cubic: {
    title: 'Fonction cube',
    steps: [
      {
        text: "`x^3` garde le signe de x : négatif à gauche, positif à droite. La courbe monte, s'aplatit un instant en 0, puis remonte : un S. Ce point plat est un point d'inflexion.",
      },
      {
        method: "a = Δy / Δx³ depuis le point d'inflexion",
        text: "Comme le sommet d'une parabole, `a(x - h)^3 + k` place le point d'inflexion en (h ; k). Décale-toi de Δx sur le côté : la courbe a bougé de `a*Δx*Δx*Δx`.",
      },
    ],
  },
  hyper: {
    title: 'Fonction inverse et asymptote',
    steps: [
      {
        text: "`1/x` est énorme près de 0 et tend vers 0 au loin, sans jamais l'atteindre. Ne laisse jamais la balle passer là où on divise par 0 : décale avec `1/(x + c)`.",
      },
      {
        text: "Retourne-la et remonte-la : `d - k/(x + c)` monte vers `y = d` sans jamais la toucher. Cette droite est une asymptote horizontale. En x = 0, la courbe part de `d - k/c`.",
      },
    ],
  },
  sum: {
    title: 'Additionner deux fonctions',
    steps: [
      {
        text: "Additionner deux fonctions additionne leurs hauteurs en chaque x. `ax + A*sin(2pi x/8)` est une onde qui suit la droite `ax` : cette droite, en pointillés, est son milieu.",
      },
      {
        method: "Trouve d'abord la courbe du milieu, à mi-hauteur entre les sommets et les creux, puis ajoute l'onde autour",
        text: "N'importe quelle courbe peut servir de milieu : ici, une onde ondule autour d'une parabole. Ses sommets sont A au-dessus de la courbe du milieu, ses creux A en dessous.",
      },
    ],
  },
  product: {
    title: 'Multiplier deux fonctions',
    steps: [
      {
        text: "Multiplier une sinusoïde par une fonction positive fixe sa hauteur : à chaque sommet, l'onde atteint cette fonction, l'enveloppe (en pointillés). `A*2^(-x/d)*cos(2pi x/8)` est une onde qui s'éteint.",
      },
      {
        method: "Trace d'abord l'enveloppe par les sommets, puis lis la période T d'un sommet au suivant",
        text: "N'importe quelle bosse peut servir d'enveloppe : une cloche multipliée par une sinusoïde donne un paquet d'ondes, fort au milieu et silencieux des deux côtés.",
      },
    ],
  },
};
