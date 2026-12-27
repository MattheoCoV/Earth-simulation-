import type { TribeView } from '../agents/people';
import { roadThrough, type Network } from '../world/network';
import { roadPath, type RoadEnd } from '../world/roads';
import type { Waterways } from '../world/waterways';
import { villagePlan, type Lane } from './village';

type Path = [number, number][];
const known = new WeakMap<Path, { key: string; path: Path }>();

/**
 * Le chemin entre deux villages, tel qu'on le dessine : il entre dans une ville renouvelée par une vraie porte, ou par le port en suivant le rivage,
 * au lieu de finir au sud de la palissade, parfois dans la mer. La simulation garde son tracé (world/roads.ts) : ses ponts et ses durées ne changent pas.
 */
export function shownRoad(A: TribeView, B: TribeView, W: number, water: Waterways): Path {
  const path = roadPath(A, B, W, water), a = villagePlan(A, water).town, b = villagePlan(B, water).town;
  if (!a && !b) return path;
  const key = [A, B].map((t) => `${t.reach.toFixed(3)}/${t.sea.port >= 0.1}`).join(), old = known.get(path);
  if (old?.key === key) return old.path;
  let out: Path = path;
  if (b) out = arrive(out, B, W, water);
  if (a) out = arrive([...out].reverse(), A, W, water).reverse();
  known.set(path, { key, path: out });
  return out;
}

/** Le voyage de A à B d'étape en étape, par les mêmes chemins. */
export const shownJourney = (net: Network, tribes: TribeView[], a: number, b: number, W: number, water: Waterways): Path =>
  roadThrough(net, tribes, a, b, W, water, (p: RoadEnd, q: RoadEnd) => shownRoad(p as TribeView, q as TribeView, W, water));

/** La fin d'un chemin qui arrive à `t` : jusqu'à la première porte devant laquelle il passe, sinon jusqu'au port ou à la porte la plus proche. */
function arrive(path: Path, t: TribeView, W: number, water: Waterways): Path {
  const plan = villagePlan(t, water), town = plan.town!, last = path[path.length - 1];
  // Le chemin peut passer par-dessus le bord de la carte.
  const ox = t.campX + Math.round((last[0] - t.campX) / W) * W, oy = t.campY;
  const dry = (x: number, y: number) => !water.inSea(x, y) && water.lakeDistance(x, y) > 0.02;
  // Les rues dépassent un peu la porte : c'est leur bout que l'on vise, et dans leur sens que l'on entre.
  const outward = new Map<[number, number], [number, number]>(), doors: Path = town.gates.map((g) => {
    const end = (l: Lane) => l.pts[l.pts.length - 1], far = (l: Lane) => Math.hypot(end(l)[0] - g.x, end(l)[1] - g.y);
    const street = town.streets.reduce((m, l) => (far(l) < far(m) ? l : m)), l = Math.hypot(g.x, g.y) || 1, met = far(street) < 0.16;
    const [x, y] = met ? end(street) : [g.x + (g.x / l) * 0.07, g.y + (g.y / l) * 0.07], n = Math.hypot(x - g.x, y - g.y) || 1, door: [number, number] = [ox + x, oy + y];
    outward.set(door, [(x - g.x) / n, (y - g.y) / n]);
    return door;
  });
  const from = path.findIndex(([x, y]) => Math.hypot(x - ox, (y - oy) / 0.9) < plan.radius + 0.25);
  if (from < 0) return path;
  let cut = -1, goal: [number, number] | null = null;
  for (let k = from; k < path.length && !goal; k++) {
    if (!dry(...path[k])) break;
    cut = k;
    for (const d of doors) if (Math.hypot(d[0] - path[k][0], d[1] - path[k][1]) < 0.2) goal = d;
  }
  if (cut < 0) return path;
  if (!goal) {
    // La mer devant soi : on suit la plage jusqu'au bout du quai. Sinon, la porte la plus proche.
    const [px, py] = path[cut], port = cut + 1 < path.length ? town.port : null, along = port ? [Math.cos(port.rot) * 0.17, -Math.sin(port.rot) * 0.17] : [0, 0];
    const ends: Path = port ? [1, -1].map((s) => [ox + port.shore[0] + along[0] * s, oy + port.shore[1] + along[1] * s]) : doors;
    if (!ends.length) return path;
    goal = ends.reduce((m, d) => (Math.hypot(d[0] - px, d[1] - py) < Math.hypot(m[0] - px, m[1] - py) ? d : m));
  }
  const [px, py] = path[cut], [bx, by] = path[Math.max(0, cut - 2)], l = Math.hypot(px - bx, py - by) || 1, d = Math.hypot(goal[0] - px, goal[1] - py), n = Math.max(3, Math.ceil(d / 0.03));
  // On garde l'élan du chemin, puis on tourne pour entrer de face ; là où le virage tombe dans l'eau, on remonte sur la berge.
  const [ux, uy] = outward.get(goal) ?? [(px - goal[0]) / (d || 1), (py - goal[1]) / (d || 1)], out = path.slice(0, cut + 1);
  const ax = px + ((px - bx) / l) * d * 0.35, ay = py + ((py - by) / l) * d * 0.35, cx = goal[0] + ux * d * 0.45, cy = goal[1] + uy * d * 0.45;
  for (let k = 1; k <= n; k++) {
    const f = k / n, e = 1 - f;
    let x = e ** 3 * px + 3 * e * e * f * ax + 3 * e * f * f * cx + f ** 3 * goal[0], y = e ** 3 * py + 3 * e * e * f * ay + 3 * e * f * f * cy + f ** 3 * goal[1];
    for (let j = 0; j < 30 && !(dry(x, y) && dry(x + (x - ox) * 0.06, y + (y - oy) * 0.06)); j++) (x -= (x - ox) * 0.03), (y -= (y - oy) * 0.03);
    out.push([x, y]);
  }
  return out;
}
