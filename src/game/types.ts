// Description des niveaux : tout est en unités du repère, joueur en (0, 0).

/** Cible à détruire. */
export interface Target {
  x: number;
  y: number;
  r?: number;
}

/** Obstacle circulaire. */
export interface Asteroid {
  x: number;
  y: number;
  r: number;
}

/** Mur rectangulaire (x, y = centre). */
export interface Wall {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LevelGeometry {
  targets: Target[];
  asteroids: Asteroid[];
  walls: Wall[];
}

export interface Level extends LevelGeometry {
  id: string;
  name: string;
  /** Monde (1, 2…) pour les niveaux officiels. */
  world?: number;
  /** The idea the level teaches, in two or three words (shown on its tile). */
  concept?: string;
  /** Nombre de tirs pour 3 étoiles. */
  par: number;
  /** Message affiché au début du niveau. */
  intro?: string;
  /** Indices progressifs. */
  hints: string[];
  /** Tutoriels liés (ids de lessons.ts) ; montrés automatiquement la première fois. */
  lessons?: string[];
  /** A challenge, not a lesson: no hints, and the solution is never shown. */
  noHelp?: boolean;
  /** Daily challenge: from 1 (Monday, a warm-up) to 5 (Sunday, expert). */
  difficulty?: number;
  /** Solution de référence (un tir par ligne), vérifiée par les tests. */
  solution?: string[];
  /** Niveau de boss : corps dessiné autour des points faibles, musique dédiée. */
  boss?: Boss;
}

/**
 * A boss fights in phases and in turns: it never moves while a bullet flies.
 * After each shot it takes its next position (shown in advance), and clearing
 * all the weak points of a phase changes the arena for the next one.
 */
export interface Boss {
  name: string;
  /** Radius of the body outline. */
  r: number;
  phases: BossPhase[];
}

export interface BossPhase {
  /** Centre of the boss at the start of the phase. */
  x: number;
  y: number;
  /** Radius of the solid core (stops bullets); none = the core is open. */
  core?: number;
  /** Weak points, at their position before any move. */
  targets: Target[];
  /** Offset of the boss after 0, 1, 2... shots of this phase (repeats). Weak points and core move with it. */
  moves?: [number, number][];
  /** Weak points grow back after a shot unless they are all destroyed by that shot. */
  regen?: boolean;
  /** Arena of this phase, added to the level's own obstacles; it does not move. */
  asteroids?: Asteroid[];
  walls?: Wall[];
  /** Shown when the phase starts. */
  text: string;
}

export const emptyGeometry = (): LevelGeometry => ({
  targets: [],
  asteroids: [],
  walls: [],
});
