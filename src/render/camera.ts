// Conversion repère mathématique ↔ pixels écran (axe y inversé).

import { WORLD } from '../config';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A part of the world, in its units. */
export interface Bounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export class Camera {
  scale = 1;
  ox = 0;
  oy = 0;
  /** Rectangle écran occupé par la zone de jeu. */
  view: Rect = { x: 0, y: 0, w: 1, h: 1 };

  /**
   * Ajuste le repère WORLD (ou la partie `part`) dans le rectangle donné, en
   * gardant les proportions.
   */
  fit(area: Rect, pad = 12, part: Bounds = WORLD): void {
    const ww = part.xMax - part.xMin;
    const wh = part.yMax - part.yMin;
    const aw = Math.max(1, area.w - 2 * pad);
    const ah = Math.max(1, area.h - 2 * pad);
    this.scale = Math.min(aw / ww, ah / wh);
    const w = ww * this.scale;
    const h = wh * this.scale;
    const x = area.x + (area.w - w) / 2;
    const y = area.y + (area.h - h) / 2;
    this.view = { x, y, w, h };
    this.ox = x - part.xMin * this.scale;
    this.oy = y + part.yMax * this.scale;
  }

  sx(x: number): number {
    return this.ox + x * this.scale;
  }
  sy(y: number): number {
    return this.oy - y * this.scale;
  }
  wx(sx: number): number {
    return (sx - this.ox) / this.scale;
  }
  wy(sy: number): number {
    return (this.oy - sy) / this.scale;
  }
  key(): string {
    return `${this.scale.toFixed(4)}:${this.ox.toFixed(1)}:${this.oy.toFixed(1)}`;
  }
}
