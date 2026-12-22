import type { World } from './world';

/** Au-delà, on renonce : ce n'est plus un chemin, c'est un tour du monde. */
const MAX_TILES = 6000;

/** Ce que coûte une case à une colonne de marcheurs : la montagne et la forêt épaisse la ralentissent. */
function toll(world: World, i: number): number {
  const e = world.elevation[i];
  return 1 + (e > 2500 ? 3 : e > 1500 ? 1.2 : 0) + (world.wood[i] > 180 ? 0.3 : 0);
}

/**
 * Un chemin par la terre d'un point à un autre, en contournant la mer et les hautes montagnes.
 * Les abscisses se suivent même par-dessus le bord de la carte. Renvoie [] si l'on n'y va pas à pied.
 */
export function landPath(world: World, ax: number, ay: number, bx: number, by: number): [number, number][] {
  const { width: W, height: H, elevation } = world;
  const tile = (x: number, y: number) => Math.max(0, Math.min(H - 1, Math.floor(y))) * W + (((Math.floor(x) % W) + W) % W);
  const start = tile(ax, ay), goal = tile(bx, by);
  const gx = goal % W, gy = (goal / W) | 0;
  const ahead = (i: number) => {
    let dx = Math.abs((i % W) - gx);
    dx = Math.min(dx, W - dx);
    const dy = Math.abs(((i / W) | 0) - gy);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };
  const cost = new Map<number, number>([[start, 0]]), from = new Map<number, number>();
  // Des paquets par demi-case de longueur estimée : assez précis, et plus simple qu'un tas.
  const buckets: number[][] = [];
  const base = Math.floor(ahead(start) * 2);
  buckets[0] = [start];
  const done = new Set<number>();
  search: for (let b = 0; b < buckets.length; b++)
    for (const i of buckets[b] ?? []) {
      if (done.has(i)) continue;
      done.add(i);
      if (i === goal) break search;
      if (done.size > MAX_TILES) return [];
      const x = i % W, y = (i / W) | 0, c = cost.get(i)!;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || y + dy < 0 || y + dy >= H) continue;
          const j = (y + dy) * W + ((x + dx + W) % W);
          if (elevation[j] < 0 || done.has(j)) continue;
          // On ne passe pas entre deux bras de mer qui se touchent.
          if (dx && dy && elevation[y * W + ((x + dx + W) % W)] < 0 && elevation[(y + dy) * W + x] < 0) continue;
          const next = c + (dx && dy ? Math.SQRT2 : 1) * toll(world, j);
          if (next >= (cost.get(j) ?? Infinity)) continue;
          cost.set(j, next);
          from.set(j, i);
          (buckets[Math.max(b, Math.floor((next + ahead(j)) * 2) - base)] ??= []).push(j);
        }
    }
  if (!from.has(goal) && start !== goal) return [];
  const tiles = [goal];
  for (let i = goal; i !== start; ) tiles.push((i = from.get(i)!));
  tiles.reverse();
  // Du camp au camp, en passant par le milieu des cases traversées.
  const out: [number, number][] = [[ax, ay]];
  let x = ax;
  const follow = (nx: number) => (x += nx - x - Math.round((nx - x) / W) * W);
  for (const t of tiles.slice(1, -1)) out.push([follow((t % W) + 0.5), ((t / W) | 0) + 0.5]);
  out.push([follow(bx), by]);
  return round(out);
}

/** Coupe les angles : une colonne ne tourne pas à angle droit. */
function round(p: [number, number][]): [number, number][] {
  if (p.length < 3) return p;
  const out: [number, number][] = [p[0]];
  for (let k = 0; k + 1 < p.length; k++) {
    const [ax, ay] = p[k], [bx, by] = p[k + 1];
    if (k) out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
    if (k + 2 < p.length) out.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
  }
  out.push(p[p.length - 1]);
  return out;
}
