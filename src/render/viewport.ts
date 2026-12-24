// Zoom (mouse wheel, around the cursor) and pan (drag) of the graph. The view
// never leaves the map: you can zoom in up to x4 and move around, not zoom out.

import { WORLD } from '../config';
import type { Camera } from './camera';

const MAX_ZOOM = 4;

export class ViewControl {
  /** Current zoom (1 = whole map). */
  zoom = 1;
  private base = { scale: 1, ox: 0, oy: 0 };
  private drag: { x: number; y: number; moved: boolean } | null = null;

  private onWheel = (e: WheelEvent) => {
    const v = this.cam.view;
    if (e.clientX < v.x || e.clientX > v.x + v.w || e.clientY < v.y || e.clientY > v.y + v.h) return;
    e.preventDefault();
    this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
  };
  private onDown = (e: PointerEvent) => {
    const v = this.cam.view;
    if (e.button !== 0 || this.zoom <= 1.001) return;
    if (e.clientX < v.x || e.clientX > v.x + v.w || e.clientY < v.y || e.clientY > v.y + v.h) return;
    this.drag = { x: e.clientX, y: e.clientY, moved: false };
    this.canvas.setPointerCapture(e.pointerId);
    this.canvas.style.cursor = 'grabbing';
  };
  private onMove = (e: PointerEvent) => {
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
    if (!this.drag) return;
    this.drag = null;
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    this.canvas.style.cursor = '';
  };
  private onDbl = (e: MouseEvent) => {
    const v = this.cam.view;
    if (e.clientX < v.x || e.clientX > v.x + v.w || e.clientY < v.y || e.clientY > v.y + v.h) return;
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
    this.canvas.addEventListener('dblclick', this.onDbl);
  }

  detach(): void {
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('dblclick', this.onDbl);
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
