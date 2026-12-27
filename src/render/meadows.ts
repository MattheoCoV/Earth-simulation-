import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { FieldPlan, Plot } from './fields';

/**
 * Les prés des fermes : depuis que l'on nourrit les bêtes au grain (voir modern/cattle.ts), les parcelles défrichées en dernier
 * se couvrent d'herbe, et l'on y voit paître. Une seule description pour la carte à plat et la vue en relief.
 */

/** Au plus, cette part des terres est en prés. */
const MOST = 0.42;
type Farm = Pick<TribeView, 'id' | 'modern'>;
export const isMeadow = (t: Pick<Farm, 'modern'>, plot: Pick<Plot, 'from'>): boolean => t.modern.meadow > 0.04 && plot.from >= 1 - MOST * t.modern.meadow;

export const grassOf = (plot: Pick<Plot, 'tone'>): [number, number, number] => {
  const d = (plot.tone - 0.5) * 20;
  return [112 + d, 138 + d, 72 + 0.6 * d];
};

export interface Grazer {
  x: number;
  y: number;
  /** Vers où elle regarde, et la couleur de sa robe. */
  turn: number;
  coat: [number, number, number];
  seed: number;
}
/** Brunes, noires, blanches, rousses : chaque pré a surtout les siennes. */
const COATS: [number, number, number][] = [[128, 82, 54], [66, 58, 54], [232, 226, 214], [176, 112, 66], [206, 190, 164]];
/** Au plus tant de bêtes dans un pré, et tant autour d'une ferme ou d'un village : au-delà, on ne les compterait plus. */
const IN_PLOT = 6, IN_FARM = 26;

const herds = new WeakMap<FieldPlan, { meadow: number; list: Grazer[] }>();
/** Les bêtes au pré autour d'un village ou d'une ferme, par rapport à lui. */
export function grazers(t: Farm, plan: FieldPlan): Grazer[] {
  const { meadow } = t.modern;
  const old = herds.get(plan);
  if (old && old.meadow === meadow) return old.list;
  const list: Grazer[] = [];
  for (const [k, plot] of plan.plots.entries()) {
    if (!isMeadow(t, plot) || list.length >= IN_FARM) continue;
    const spots = (plot.plants.length >= 8 ? plot.plants : plot.verts) as Float32Array, many = spots.length >> 1, seed = t.id * 53 + k, taste = Math.floor(hash(seed, 80) * COATS.length);
    const n = Math.min(IN_PLOT, 1 + Math.round((0.4 + 0.6 * meadow) * many * 0.05));
    for (let b = 0; b < n && list.length < IN_FARM; b++) {
      const at = Math.floor(((b + 0.2 + 0.6 * hash(seed * 7 + b, 81)) / n) * many), coat = COATS[hash(seed * 7 + b, 82) < 0.75 ? taste : Math.floor(hash(seed * 7 + b, 83) * COATS.length)];
      list.push({ x: spots[2 * at], y: spots[2 * at + 1], turn: hash(seed * 7 + b, 84) * 6.283, coat, seed: seed * 7 + b });
    }
  }
  herds.set(plan, { meadow, list });
  return list;
}
/** Un pas de côté, puis un autre : une bête qui broute n'est jamais tout à fait immobile. */
export const amble = (g: Grazer, time: number): [number, number] => [g.x + 0.012 * Math.sin(time / 5200 + g.seed), g.y + 0.006 * Math.cos(time / 6700 + 2 * g.seed)];
export const headDown = (g: Grazer, time: number): boolean => Math.sin(time / 2600 + g.seed * 1.7) > -0.3;
