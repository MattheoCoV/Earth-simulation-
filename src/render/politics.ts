import type { TribeView } from '../agents/people';
import type { Camera } from './camera';

/** Une catastrophe en cours, telle que l'affichage la reçoit. */
export interface AnomalyView {
  kind: 'secheresse' | 'froid';
  x: number;
  y: number;
  radius: number;
  /** Force au centre en ce moment, 0..1. */
  s: number;
}

const ALLY = '143,179,106';
const WAR = '217,105,74';

/** Abscisse à l'écran la plus proche du centre de la vue (la planète fait le tour). */
function screenX(cam: Camera, wx: number, W: number): number {
  let dx = wx - cam.cx;
  dx -= Math.round(dx / W) * W;
  return cam.viewW / 2 + dx * cam.zoom;
}

/**
 * Les liens entre tribus, de camp à camp : un trait plein vert pour une alliance,
 * des tirets rouge brique pour une guerre. Discrets de près, nets de loin.
 */
export function drawTies(ctx: CanvasRenderingContext2D, cam: Camera, tribes: TribeView[], W: number): void {
  const z = cam.zoom;
  const alpha = z > 60 ? 0.35 : 0.9;
  ctx.save();
  ctx.lineCap = 'round';
  for (const A of tribes) {
    if (!A.population) continue;
    for (const [list, color, dash] of [
      [A.allies, ALLY, []],
      [A.atWar, WAR, [7, 6]],
    ] as [number[], string, number[]][]) {
      for (const id of list) {
        if (id < A.id) continue; // une seule fois par paire
        const B = tribes[id];
        if (!B?.population) continue;
        const ax = screenX(cam, A.campX, W);
        let dx = B.campX - A.campX;
        dx -= Math.round(dx / W) * W;
        const bx = ax + dx * z;
        const ay = cam.viewH / 2 + (A.campY - cam.cy) * z;
        const by = cam.viewH / 2 + (B.campY - cam.cy) * z;
        // On s'arrête un peu avant les camps pour ne pas les cacher.
        const len = Math.hypot(bx - ax, by - ay);
        const gap = Math.min(len / 3, Math.max(10, z * 1.2));
        if (len < 2 * gap + 4) continue;
        const ux = (bx - ax) / len, uy = (by - ay) / len;
        ctx.setLineDash(dash);
        ctx.lineWidth = 4;
        ctx.strokeStyle = `rgba(20,17,13,${alpha * 0.5})`;
        ctx.beginPath();
        ctx.moveTo(ax + ux * gap, ay + uy * gap);
        ctx.lineTo(bx - ux * gap, by - uy * gap);
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = `rgba(${color},${alpha})`;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/**
 * Les régions frappées par une sécheresse (ocre) ou un grand froid (bleu pâle) : un voile doux
 * et un nom, visibles quand on regarde de loin.
 */
export function drawAnomalies(ctx: CanvasRenderingContext2D, cam: Camera, list: AnomalyView[], W: number): void {
  const z = cam.zoom;
  if (z > 40 || !list.length) return;
  const fade = z < 20 ? 1 : (40 - z) / 20;
  ctx.save();
  for (const a of list) {
    if (a.s < 0.1) continue;
    const x = screenX(cam, a.x + 0.5, W);
    const y = cam.viewH / 2 + (a.y + 0.5 - cam.cy) * z;
    const r = a.radius * z;
    if (x + r < 0 || x - r > cam.viewW || y + r < 0 || y - r > cam.viewH) continue;
    const c = a.kind === 'secheresse' ? '214,160,80' : '190,215,240';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c},${0.5 * a.s * fade})`);
    g.addColorStop(0.7, `rgba(${c},${0.3 * a.s * fade})`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (r > 50) {
      ctx.font = '600 13px "Familjen Grotesk", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = a.kind === 'secheresse' ? 'Sécheresse' : 'Grand froid';
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(20,17,13,${0.6 * fade})`;
      ctx.strokeText(label, x, y);
      ctx.fillStyle = `rgba(${c},${0.95 * fade})`;
      ctx.fillText(label, x, y);
    }
  }
  ctx.restore();
}
