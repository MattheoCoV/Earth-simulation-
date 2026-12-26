import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { seamMap } from '../modern/seams';
import { SEAMS, type Seam } from '../modern/stuff';
import { ORES, oreMap, type Ore } from '../society/ores';
import type { World } from '../world/world';
import type { Camera } from './camera';
import type { Project } from './politics';

/**
 * Les gisements sur la carte « Ressources » : une forme et une couleur par minerai, pour les reconnaître
 * même sans bien distinguer les couleurs.
 */
type Lode = Ore | Seam;
export const ORE_COLOR: Record<Lode, [number, number, number]> = { charbon: [52, 50, 54], petrole: [122, 74, 138], uranium: [172, 214, 74], copper: [232, 132, 66], tin: [112, 204, 222], iron: [186, 96, 116], salt: [248, 243, 230] };

const ring = (n: number, r: (a: number, k: number) => number, from = 0) => Array.from({ length: n }, (_, k): [number, number] => { const a = from + (k / n) * Math.PI * 2; return [Math.cos(a) * r(a, k), Math.sin(a) * r(a, k)]; });
/** Le tracé d'un minerai autour de (0, 0) : losange, triangle, carré ou rond ; hexagone pour le charbon, goutte pour le pétrole, étoile pour l'uranium. */
const SHAPE: Record<Lode, (r: number) => [number, number][]> = {
  copper: (r) => [[0, -1.25 * r], [1.05 * r, 0], [0, 1.25 * r], [-1.05 * r, 0]],
  tin: (r) => [[0, -1.2 * r], [1.15 * r, 0.9 * r], [-1.15 * r, 0.9 * r]],
  iron: (r) => [[-0.85 * r, -0.85 * r], [0.85 * r, -0.85 * r], [0.85 * r, 0.85 * r], [-0.85 * r, 0.85 * r]],
  charbon: (r) => ring(6, () => 1.1 * r),
  petrole: (r) => [[0, -1.45 * r], ...ring(9, () => 0.95 * r, -0.35).slice(0, 8).map(([x, y]): [number, number] => [x, y + 0.2 * r])],
  uranium: (r) => ring(8, (_, k) => (k % 2 ? 0.55 : 1.35) * r, -Math.PI / 2),
  salt: (r) => Array.from({ length: 10 }, (_, k) => [Math.cos((k * Math.PI) / 5) * r, Math.sin((k * Math.PI) / 5) * r]),
};

/** Le même signe, pour la légende. */
export const oreSign = (ore: Lode): string =>
  `<svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true"><polygon points="${SHAPE[ore](5.4).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="rgb(${ORE_COLOR[ore].join(',')})" stroke="rgba(20,17,13,.8)"/></svg>`;

/** Le fer est partout : on ne le montre que d'assez près, sinon on ne verrait plus que lui. */
const IRON_ZOOM = 9;

/** Un gisement n'existe sur la carte que du jour où quelqu'un, quelque part, sait à quoi il sert. */
const ASKED: Record<Seam, (t: TribeView) => boolean> = {
  charbon: (t) => (t.modern.known.manufacture ?? t.modern.known.coke) !== undefined,
  petrole: (t) => (t.modern.known.petrole ?? t.modern.known.moteur) !== undefined,
  uranium: (t) => t.modern.known.atome !== undefined,
};
export const seamsAsked = (tribes: TribeView[]): Seam[] => SEAMS.filter((s) => tribes.some((t) => t.population > 0 && ASKED[s](t)));

export function drawOres(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, world: World, asked: Seam[] = [], faint = false): void {
  const { width: W, height: H } = world, z = cam.zoom;
  // Les petites mines s'effacent devant les grands gisements (voir veins.ts).
  const r = Math.max(2, Math.min(7, 0.8 + z * 0.24)) * (faint ? 0.62 : 1);
  // En relief, on voit plus loin que ce que le zoom laisse croire : un peu de marge.
  const rx = Math.min(W / 2, cam.viewW / z), ry = cam.viewH / z;
  const x0 = Math.floor(cam.cx - rx), x1 = Math.ceil(cam.cx + rx), y0 = Math.max(0, Math.floor(cam.cy - ry)), y1 = Math.min(H - 1, Math.ceil(cam.cy + ry));
  ctx.save();
  if (faint) ctx.globalAlpha = 0.55;
  ctx.lineJoin = 'round';
  ctx.lineWidth = r > 3 ? 1.5 : 0.8;
  ctx.strokeStyle = 'rgba(20,17,13,0.75)';
  const layers: [Lode, Uint8Array, number][] = [...ORES.map((o, k): [Lode, Uint8Array, number] => [o, oreMap(world), k + 1]), ...asked.map((s): [Lode, Uint8Array, number] => [s, seamMap(world), SEAMS.indexOf(s) + 1])];
  for (const [ore, map, code] of layers) {
    if (ore === 'iron' && z < IRON_ZOOM) continue;
    const old = (ORES as string[]).includes(ore), shape = SHAPE[ore](ore === 'iron' ? r * 0.75 : r);
    ctx.beginPath();
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = y * W + (((x % W) + W) % W);
        if (map[i] !== code) continue;
        // Un filon n'affleure pas au milieu de sa case.
        const at = project(x + 0.2 + 0.6 * hash(i, old ? 71 : 74), y + 0.2 + 0.6 * hash(i, old ? 72 : 75));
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
