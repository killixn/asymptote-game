// Petits éclats et cercles qui s'agrandissent (impacts), en coordonnées du repère.

import type { Camera } from './camera';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rgb: string;
  drag: number;
}

interface Ring {
  x: number;
  y: number;
  life: number;
  max: number;
  radius: number;
  rgb: string;
}

export interface BurstOptions {
  count?: number;
  speed?: number;
  life?: number;
  size?: number;
  rgb?: string;
  drag?: number;
}

export class Particles {
  private list: Particle[] = [];
  private rings: Ring[] = [];

  burst(x: number, y: number, o: BurstOptions = {}): void {
    const count = o.count ?? 30;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (o.speed ?? 4) * (0.3 + Math.random() * 0.9);
      const life = (o.life ?? 0.9) * (0.5 + Math.random() * 0.7);
      this.list.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        max: life,
        size: (o.size ?? 0.08) * (0.5 + Math.random()),
        rgb: o.rgb ?? '255,180,90',
        drag: o.drag ?? 2.2,
      });
    }
  }

  spark(x: number, y: number, rgb: string): void {
    this.list.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 0.8,
      vy: (Math.random() - 0.5) * 0.8,
      life: 0.45,
      max: 0.45,
      size: 0.035 + Math.random() * 0.03,
      rgb,
      drag: 1,
    });
  }

  ring(x: number, y: number, radius: number, rgb: string, life = 0.6): void {
    this.rings.push({ x, y, radius, rgb, life, max: life });
  }

  update(dt: number): void {
    for (const p of this.list) {
      p.life -= dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera): void {
    ctx.save();
    for (const p of this.list) {
      const a = p.life / p.max;
      ctx.fillStyle = `rgba(${p.rgb},${a})`;
      ctx.beginPath();
      ctx.arc(cam.sx(p.x), cam.sy(p.y), Math.max(0.8, p.size * cam.scale * (0.4 + a)), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      ctx.strokeStyle = `rgba(${r.rgb},${(1 - k) * 0.8})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cam.sx(r.x), cam.sy(r.y), r.radius * cam.scale * (0.3 + k), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  clear(): void {
    this.list = [];
    this.rings = [];
  }
}
