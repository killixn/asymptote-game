// Réglages globaux du jeu. Le joueur est toujours en (0, 0).

export const GAME_TITLE = 'Asymptote';
/** Public address of the game, for the links that players share. */
export const SITE_URL = 'https://asymptote-game.pages.dev/';
export const AUTHOR_URL = 'https://github.com/killixn';
export const REPO_URL = 'https://github.com/killixn/asymptote-game';
export const VERSION = __APP_VERSION__;

/** Zone de jeu visible, en unités du repère (ratio 16:9). */
export const WORLD = { xMin: -1.5, xMax: 22.5, yMin: -6.75, yMax: 6.75 } as const;

/** Vitesse de la balle le long de la courbe (unités par seconde). */
export const BULLET_SPEED = 7;
/** Rayon de la balle, ajouté aux rayons de collision. */
export const BULLET_RADIUS = 0.1;
/** Vitesse du canon qui glisse sur l'axe vertical jusqu'à f(0). */
export const RAIL_SPEED = 9;
/** Longueur maximale d'un tir, pour éviter les boucles infinies. */
export const MAX_PATH_LENGTH = 300;
/** Marge au-delà de la carte avant de considérer la balle perdue. */
export const KILL_MARGIN = 0.6;
/** Rayon par défaut d'une cible (cible). */
export const TARGET_RADIUS = 0.45;
/** Nombre maximal de tracés fantômes conservés. */
export const MAX_GHOSTS = 40;
