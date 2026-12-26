import type { BridgeView } from '../society/bridges';
import type { Camera } from './camera';

/** Un pont dépasse un peu sur chaque rive. Longueur et largeur en cases, les mêmes en 2D et en relief. */
export const bridgeLength = (b: BridgeView) => b.span * 1.25 + 0.05;
export const BRIDGE_WIDTH = 0.046;
const BRIDGE_ZOOM = 26;
/** Là où il est coupé : la partie qui manque, au milieu. */
export const GAP = 0.34;

/** Les ponts vus d'en haut, posés sur les rivières. */
export function drawBridges(ctx: CanvasRenderingContext2D, cam: Camera, bridges: BridgeView[], W: number): void {
  const z = cam.zoom;
  if (z < BRIDGE_ZOOM || !bridges.length) return;
  ctx.save();
  for (const b of bridges) {
    const x = cam.viewW / 2 + (b.x - cam.cx - Math.round((b.x - cam.cx) / W) * W) * z, y = cam.viewH / 2 + (b.y - cam.cy) * z;
    const L = bridgeLength(b) * z, w = Math.max(3, BRIDGE_WIDTH * z * (b.stone ? 1.15 : 1));
    if (x < -L || y < -L || x > cam.viewW + L || y > cam.viewH + L) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(b.dy, b.dx));
    // Ce qui est posé : tout, les deux bouts s'il est coupé, ou ce que le chantier a avancé depuis chaque rive.
    const done = b.cut ? 1 - GAP : b.built;
    const spans: [number, number][] = done >= 1 ? [[-L / 2, L]] : [[-L / 2, (L / 2) * done], [L / 2 - (L / 2) * done, (L / 2) * done]];
    if (!b.stone || done < 1) {
      // Les piles dans l'eau.
      ctx.fillStyle = b.cut && !b.stone ? 'rgb(44,34,28)' : 'rgb(84,62,40)';
      for (const k of [-0.24, 0, 0.24]) for (const s of [-1, 1]) ctx.fillRect(k * L - w * 0.09, s * w * 0.52 - w * 0.09, w * 0.18, w * 0.18);
    }
    for (const [from, len] of spans) {
      ctx.fillStyle = 'rgba(10,18,26,0.3)';
      ctx.fillRect(from, -w / 2 + w * 0.22, len, w);
      ctx.fillStyle = b.stone ? 'rgb(172,163,146)' : 'rgb(150,116,74)';
      ctx.fillRect(from, -w / 2, len, w);
      ctx.strokeStyle = b.stone ? 'rgba(104,96,82,0.75)' : 'rgba(78,54,32,0.8)';
      ctx.lineWidth = Math.max(0.5, w * 0.06);
      ctx.beginPath();
      const gap = w * (b.stone ? 0.55 : 0.24);
      for (let p = from + gap; p < from + len; p += gap) ctx.moveTo(p, -w / 2), ctx.lineTo(p, w / 2);
      ctx.stroke();
      // Le parapet, ou la rambarde.
      ctx.fillStyle = b.stone ? 'rgb(200,192,174)' : 'rgb(104,76,46)';
      const rail = w * (b.stone ? 0.17 : 0.09);
      ctx.fillRect(from, -w / 2 - rail / 2, len, rail);
      ctx.fillRect(from, w / 2 - rail / 2, len, rail);
    }
    if (b.cut && !b.stone) {
      ctx.fillStyle = 'rgba(28,22,18,0.75)';
      for (const s of [-1, 1]) ctx.fillRect(s > 0 ? (GAP * L) / 2 : (-GAP * L) / 2 - w * 0.5, -w / 2, w * 0.5, w);
    }
    ctx.restore();
  }
  ctx.restore();
}
