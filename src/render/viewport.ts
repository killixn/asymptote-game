// Zoom (mouse wheel around the cursor, or two fingers) and pan (drag) of the
// graph; a double click or a double tap shows the whole map again. The view
// never leaves the map: you can zoom in up to x4 and move around, not zoom out.

import { WORLD } from '../config';
import type { Camera } from './camera';

const MAX_ZOOM = 4;

export class ViewControl {
  /** Current zoom (1 = whole map). */
  zoom = 1;
  private base = { scale: 1, ox: 0, oy: 0 };
  private drag: { x: number; y: number; moved: boolean } | null = null;
  /** Fingers on the map, by pointer id (two of them pinch). */
  private touches = new Map<number, { x: number; y: number }>();
  private lastTap = { t: 0, x: 0, y: 0 };
  /** Where each finger touched down: a finger that moved is not a tap. */
  private starts = new Map<number, { x: number; y: number }>();
  private lastWasTouch = false;

  private inView(x: number, y: number): boolean {
    const v = this.cam.view;
    return x >= v.x && x <= v.x + v.w && y >= v.y && y <= v.y + v.h;
  }

  /** Two fingers: the zoom follows their spread, the view follows their middle. */
  private pinch(id: number, x: number, y: number): void {
    const [a, b] = [...this.touches.values()];
    const d0 = Math.hypot(a.x - b.x, a.y - b.y);
    const m0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this.touches.set(id, { x, y });
    const [c, d] = [...this.touches.values()];
    const d1 = Math.hypot(c.x - d.x, c.y - d.y);
    const m1 = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };
    this.cam.ox += m1.x - m0.x;
    this.cam.oy += m1.y - m0.y;
    this.clamp();
    if (d0 > 0) this.zoomAt(m1.x, m1.y, d1 / d0);
    this.onChange();
  }

  private onWheel = (e: WheelEvent) => {
    const v = this.cam.view;
    if (e.clientX < v.x || e.clientX > v.x + v.w || e.clientY < v.y || e.clientY > v.y + v.h) return;
    e.preventDefault();
    this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
  };
  private onDown = (e: PointerEvent) => {
    this.lastWasTouch = e.pointerType === 'touch';
    if (e.pointerType === 'touch' && this.inView(e.clientX, e.clientY)) {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.starts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // the pointer is already gone
      }
      // a second finger turns the drag into a pinch
      if (this.touches.size >= 2) this.drag = null;
    }
    if (e.button !== 0 || this.zoom <= 1.001 || this.touches.size >= 2) return;
    if (!this.inView(e.clientX, e.clientY)) return;
    this.drag = { x: e.clientX, y: e.clientY, moved: false };
    this.canvas.setPointerCapture(e.pointerId);
    this.canvas.style.cursor = 'grabbing';
  };
  private onMove = (e: PointerEvent) => {
    if (this.touches.has(e.pointerId) && this.touches.size === 2) return this.pinch(e.pointerId, e.clientX, e.clientY);
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x;
    const dy = e.clientY - this.drag.y;
    this.drag.x = e.clientX;
    this.drag.y = e.clientY;
    this.cam.ox += dx;
    this.cam.oy += dy;
    this.clamp();
  };
  private onUp = (e: PointerEvent) => {
    const start = this.starts.get(e.pointerId);
    this.starts.delete(e.pointerId);
    if (this.touches.delete(e.pointerId)) {
      if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
      // double tap: the whole map again
      const now = performance.now();
      const near = Math.hypot(e.clientX - this.lastTap.x, e.clientY - this.lastTap.y) < 40;
      const tap = !!start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 12;
      if (!tap || e.type !== 'pointerup' || this.touches.size > 0) this.lastTap.t = 0;
      else if (now - this.lastTap.t < 320 && near) {
        this.reset();
        this.lastTap.t = 0;
      } else this.lastTap = { t: now, x: e.clientX, y: e.clientY };
    }
    if (!this.drag) return;
    this.drag = null;
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    this.canvas.style.cursor = '';
  };
  private onDbl = (e: MouseEvent) => {
    // a double tap is handled on its own (see onUp)
    if (this.lastWasTouch || !this.inView(e.clientX, e.clientY)) return;
    this.reset();
  };

  constructor(
    private cam: Camera,
    private canvas: HTMLCanvasElement,
    private onChange: () => void = () => {},
  ) {}

  attach(): void {
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('pointerdown', this.onDown);
    this.canvas.addEventListener('pointermove', this.onMove);
    this.canvas.addEventListener('pointerup', this.onUp);
    this.canvas.addEventListener('pointercancel', this.onUp);
    this.canvas.addEventListener('dblclick', this.onDbl);
  }

  detach(): void {
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.canvas.removeEventListener('dblclick', this.onDbl);
    this.touches.clear();
    this.starts.clear();
    this.drag = null;
    this.canvas.style.cursor = '';
  }

  /** Call right after camera.fit(): remembers the full view and resets the zoom. */
  fitted(): void {
    this.base = { scale: this.cam.scale, ox: this.cam.ox, oy: this.cam.oy };
    this.zoom = 1;
    this.onChange();
  }

  reset(): void {
    this.cam.scale = this.base.scale;
    this.cam.ox = this.base.ox;
    this.cam.oy = this.base.oy;
    this.zoom = 1;
    this.onChange();
  }

  /** Zooms by `factor` keeping the point under (sx, sy) in place. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const z = Math.max(1, Math.min(MAX_ZOOM, this.zoom * factor));
    if (z === this.zoom) return;
    const wx = this.cam.wx(sx);
    const wy = this.cam.wy(sy);
    this.zoom = z;
    this.cam.scale = this.base.scale * z;
    this.cam.ox = sx - wx * this.cam.scale;
    this.cam.oy = sy + wy * this.cam.scale;
    this.clamp();
    this.onChange();
  }

  /** Zoom from the keyboard, around the centre of the view. */
  zoomCentre(factor: number): void {
    const v = this.cam.view;
    this.zoomAt(v.x + v.w / 2, v.y + v.h / 2, factor);
  }

  private clamp(): void {
    const c = this.cam;
    const v = c.view;
    const s = c.scale;
    c.ox = Math.min(v.x - WORLD.xMin * s, Math.max(v.x + v.w - WORLD.xMax * s, c.ox));
    c.oy = Math.min(v.y + WORLD.yMax * s, Math.max(v.y + v.h + WORLD.yMin * s, c.oy));
  }
}
