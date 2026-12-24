// Outils géométriques : intersections segment/cercle/rectangle/segment et
// transformations affines (miroirs = réflexions, portails = translations).


/** Premier paramètre λ ∈ [0, 1] où le segment p→q entre dans le cercle, ou -1. */
export function segCircle(
  px: number,
  py: number,
  qx: number,
  qy: number,
  cx: number,
  cy: number,
  r: number,
): number {
  const fx = px - cx;
  const fy = py - cy;
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  const dx = qx - px;
  const dy = qy - py;
  const a = dx * dx + dy * dy;
  if (a < 1e-18) return -1;
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : -1;
}

/** Liang-Barsky : premier λ où le segment entre dans le rectangle, ou -1. */
export function segRect(
  px: number,
  py: number,
  qx: number,
  qy: number,
  minx: number,
  miny: number,
  maxx: number,
  maxy: number,
): number {
  if (px >= minx && px <= maxx && py >= miny && py <= maxy) return 0;
  let t0 = 0;
  let t1 = 1;
  const dx = qx - px;
  const dy = qy - py;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (clip(-dx, px - minx) && clip(dx, maxx - px) && clip(-dy, py - miny) && clip(dy, maxy - py)) return t0;
  return -1;
}

export function distPointSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
