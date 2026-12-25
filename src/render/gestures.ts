import { POWER, type PowerResult } from '../society/powers';

type Project = (x: number, y: number) => [number, number] | null;

const SHOWN_MS = 2600;
const TINT: Record<string, string> = { pluie: '120,178,226', gibier: '160,196,110', guerison: '236,196,150', reve: '178,160,226', paix: '240,214,140', foudre: '255,244,200', secheresse: '226,164,74', froid: '196,224,246', glace: '214,234,250' };
const frac = (n: number) => n - Math.floor(n);
const hash = (n: number) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);

/** Ce que l'on voit quand on agit sur la nature : l'onde qui s'étend, puis la pluie, l'éclair, les flocons… */
export class Gestures {
  private list: { r: PowerResult; at: number }[] = [];

  add(r: PowerResult, now: number): void {
    if (r.ok) this.list.push({ r, at: now });
  }

  get active(): boolean {
    return this.list.length > 0;
  }

  draw(ctx: CanvasRenderingContext2D, project: Project, zoom: number, now: number): void {
    this.list = this.list.filter((g) => now - g.at < SHOWN_MS);
    for (const { r, at } of this.list) {
      const p = project(r.x, r.y);
      if (!p) continue;
      const [x, y] = p, t = (now - at) / SHOWN_MS, c = TINT[r.id];
      const size = Math.max(60, Math.min(420, (POWER.get(r.id)!.radius || 1.5) * zoom));
      const fade = Math.min(1, (1 - t) * 2);
      ctx.save();
      // L'onde.
      for (const lag of [0, 0.12]) {
        const k = Math.min(1, Math.max(0, t - lag) * 2.2);
        if (k <= 0 || k >= 1) continue;
        ctx.strokeStyle = `rgba(${c},${(1 - k) * 0.9})`;
        ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath();
        ctx.ellipse(x, y, size * (1 - (1 - k) ** 3), size * 0.62 * (1 - (1 - k) ** 3), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const glow = ctx.createRadialGradient(x, y, 0, x, y, size);
      glow.addColorStop(0, `rgba(${c},${0.35 * fade})`);
      glow.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(x - size, y - size, size * 2, size * 2);
      if (r.id === 'foudre') this.bolt(ctx, x, y, t);
      else this.motes(ctx, r.id, x, y, size, t, c, fade);
      ctx.restore();
    }
  }

  private bolt(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    if (t > 0.3) return;
    const a = t < 0.04 || (t > 0.08 && t < 0.13) ? 1 : 1 - t / 0.3;
    if (t < 0.06) {
      ctx.fillStyle = 'rgba(255,250,232,0.5)';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    ctx.lineJoin = 'round';
    for (const [w, color] of [[9, `rgba(255,232,160,${0.35 * a})`], [3, `rgba(255,252,240,${a})`]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let k = 0; k <= 12; k++) ctx.lineTo(x + (k === 12 ? 0 : (hash(k + 3) - 0.5) * 70 * (1 - k / 14)), y - 420 * (1 - k / 12));
      ctx.stroke();
    }
  }

  private motes(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, t: number, c: string, fade: number): void {
    const n = 70, falls = id === 'pluie' || id === 'froid' || id === 'glace';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let k = 0; k < n; k++) {
      const a = hash(k) * Math.PI * 2, d = Math.sqrt(hash(k + 91)) * size * 0.8;
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.62;
      const life = frac(t * (falls ? 3 : 1.4) + hash(k + 17));
      const h = (falls ? 1 - life : life) * Math.min(150, size * 0.7);
      ctx.globalAlpha = fade * Math.min(1, 4 * life * (1 - life) + 0.1);
      ctx.strokeStyle = ctx.fillStyle = `rgb(${c})`;
      ctx.beginPath();
      if (id === 'pluie') {
        ctx.moveTo(px, py - h);
        ctx.lineTo(px - 2, py - h + 11);
        ctx.stroke();
      } else {
        ctx.arc(px + Math.sin(life * 6 + k) * 6, py - h, 1.4 + 1.6 * hash(k + 5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Avant de toucher : l'endroit visé et ce que le geste couvrira. */
export function drawAim(ctx: CanvasRenderingContext2D, sx: number, sy: number, id: string, zoom: number): void {
  const r = Math.max(22, (POWER.get(id as never)?.radius || 1) * zoom), c = TINT[id];
  ctx.save();
  ctx.strokeStyle = `rgba(${c},0.95)`;
  ctx.fillStyle = `rgba(${c},0.12)`;
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.ellipse(sx, sy, r, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
