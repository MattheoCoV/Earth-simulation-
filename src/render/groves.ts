import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Camera } from './camera';

/** Un jeune arbre d'une plantation : où il est, sa taille (0..1), et sa graine. */
export interface Sapling {
  x: number;
  y: number;
  size: number;
  seed: number;
}

const ZOOM = 48;

/** Les jeunes arbres que les villages ont plantés, à la main et sans cordeau. */
export function saplings(tribes: TribeView[]): Sapling[] {
  const out: Sapling[] = [];
  for (const t of tribes) {
    if (!t.population || !t.grove) continue;
    const { x, y, n } = t.grove, key = Math.round(x * 50) * 131 + Math.round(y * 50);
    for (let k = 0; k < n; k++) {
      // Ils s'écartent peu à peu du premier que l'on a planté.
      const r = 0.03 + 0.04 * Math.sqrt(k) * (0.6 + 0.8 * hash(key, k)), a = hash(key, 500 + k) * Math.PI * 2;
      out.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.8, size: 0.35 + 0.65 * (1 - k / n) * (0.6 + 0.4 * hash(key, 900 + k)), seed: key + k });
    }
  }
  return out;
}

export function drawGroves(ctx: CanvasRenderingContext2D, cam: Camera, tribes: TribeView[], W: number): void {
  const z = cam.zoom;
  if (z < ZOOM || !tribes.some((t) => t.grove)) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of saplings(tribes).sort((a, b) => a.y - b.y)) {
    const x = cam.viewW / 2 + (s.x - cam.cx - Math.round((s.x - cam.cx) / W) * W) * z, y = cam.viewH / 2 + (s.y - cam.cy) * z, h = 0.06 * z * s.size;
    if (x < -20 || y < -20 || x > cam.viewW + 20 || y > cam.viewH + 20) continue;
    ctx.fillStyle = 'rgba(20,24,12,0.25)';
    ctx.beginPath();
    ctx.ellipse(x + h * 0.2, y + h * 0.04, h * 0.4, h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    // Un tuteur, une tige, un bouquet de feuilles claires.
    ctx.strokeStyle = 'rgb(122,92,58)';
    ctx.lineWidth = Math.max(0.6, h * 0.07);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - h * 0.6);
    ctx.stroke();
    const g = 128 + 40 * hash(s.seed, 3);
    ctx.fillStyle = `rgb(${84 + 30 * hash(s.seed, 4)},${g},${58})`;
    ctx.beginPath();
    ctx.ellipse(x, y - h * 0.72, h * 0.26, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
