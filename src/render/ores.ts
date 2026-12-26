import { hash } from '../core/hash';
import { ORES, oreMap, type Ore } from '../society/ores';
import type { World } from '../world/world';
import type { Camera } from './camera';
import type { Project } from './politics';

/**
 * Les gisements sur la carte « Ressources » : une forme et une couleur par minerai, pour les reconnaître
 * même sans bien distinguer les couleurs.
 */
export const ORE_COLOR: Record<Ore, [number, number, number]> = { copper: [232, 132, 66], tin: [112, 204, 222], iron: [186, 96, 116], salt: [248, 243, 230] };

/** Le tracé d'un minerai autour de (0, 0) : losange, triangle, carré ou rond. */
const SHAPE: Record<Ore, (r: number) => [number, number][]> = {
  copper: (r) => [[0, -1.25 * r], [1.05 * r, 0], [0, 1.25 * r], [-1.05 * r, 0]],
  tin: (r) => [[0, -1.2 * r], [1.15 * r, 0.9 * r], [-1.15 * r, 0.9 * r]],
  iron: (r) => [[-0.85 * r, -0.85 * r], [0.85 * r, -0.85 * r], [0.85 * r, 0.85 * r], [-0.85 * r, 0.85 * r]],
  salt: (r) => Array.from({ length: 10 }, (_, k) => [Math.cos((k * Math.PI) / 5) * r, Math.sin((k * Math.PI) / 5) * r]),
};

/** Le même signe, pour la légende. */
export const oreSign = (ore: Ore): string =>
  `<svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true"><polygon points="${SHAPE[ore](5.4).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="rgb(${ORE_COLOR[ore].join(',')})" stroke="rgba(20,17,13,.8)"/></svg>`;

/** Le fer est partout : on ne le montre que d'assez près, sinon on ne verrait plus que lui. */
const IRON_ZOOM = 9;

export function drawOres(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, world: World): void {
  const { width: W, height: H } = world, map = oreMap(world), z = cam.zoom;
  const r = Math.max(2, Math.min(7, 0.8 + z * 0.24));
  // En relief, on voit plus loin que ce que le zoom laisse croire : un peu de marge.
  const rx = Math.min(W / 2, cam.viewW / z), ry = cam.viewH / z;
  const x0 = Math.floor(cam.cx - rx), x1 = Math.ceil(cam.cx + rx), y0 = Math.max(0, Math.floor(cam.cy - ry)), y1 = Math.min(H - 1, Math.ceil(cam.cy + ry));
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = r > 3 ? 1.5 : 0.8;
  ctx.strokeStyle = 'rgba(20,17,13,0.75)';
  for (const [k, ore] of ORES.entries()) {
    if (ore === 'iron' && z < IRON_ZOOM) continue;
    const shape = SHAPE[ore](ore === 'iron' ? r * 0.75 : r);
    ctx.beginPath();
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = y * W + (((x % W) + W) % W);
        if (map[i] !== k + 1) continue;
        // Un filon n'affleure pas au milieu de sa case.
        const at = project(x + 0.2 + 0.6 * hash(i, 71), y + 0.2 + 0.6 * hash(i, 72));
        if (!at || at[0] < -10 || at[1] < -10 || at[0] > cam.viewW + 10 || at[1] > cam.viewH + 10) continue;
        shape.forEach(([sx, sy], n) => (n ? ctx.lineTo(at[0] + sx, at[1] + sy) : ctx.moveTo(at[0] + sx, at[1] + sy)));
        ctx.closePath();
      }
    ctx.fillStyle = `rgb(${ORE_COLOR[ore].join(',')})`;
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}
