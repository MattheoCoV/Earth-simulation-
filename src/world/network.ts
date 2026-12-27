import { roadPath, type RoadEnd } from './roads';
import type { Waterways } from './waterways';

/**
 * Le réseau des chemins.
 *
 * Loi du monde : personne n'ouvre une route neuve à côté d'une vieille. Pour aller de Tartur à Vetchat, si Ialkhail est presque sur le trajet,
 * on passe par Ialkhail. Les chemins se rejoignent, quelques-uns deviennent de grandes routes, et les villages qu'elles traversent en vivent.
 * Le même réseau sert aux marchands, aux armées, aux ponts et au dessin.
 */
export interface Node extends RoadEnd {
  population: number;
}
export interface Network {
  /** Les chemins vraiment tracés : les deux bouts (le plus petit numéro d'abord), et à quel point ils servent (0..1). */
  links: [number, number, number][];
  /** Par où passent les autres. */
  via: Map<number, number>;
}

/** On accepte ce détour pour rester sur un chemin déjà ouvert. */
const DETOUR = 1.28;
/** Un chemin à peine marqué ne détourne personne. */
const FOLLOWED = 0.15;
/** Ce que chaque voyage de passage ajoute à une route. */
const THROUGH = 0.12;

const keyOf = (a: number, b: number) => (a < b ? a * 65536 + b : b * 65536 + a);
const apart = (a: RoadEnd, b: RoadEnd, W: number) => {
  let dx = Math.abs(a.campX - b.campX);
  dx = Math.min(dx, W - dx);
  return Math.hypot(dx, a.campY - b.campY);
};

/** `roads` : les voisins de chacun et l'usage du chemin, rangés chez le plus petit numéro. */
export function network(nodes: readonly Node[], roads: (id: number) => Iterable<readonly [number, number]>, W: number): Network {
  const near = new Map<number, Map<number, number>>(), all: [number, number, number, number][] = [];
  const side = (a: number, b: number, use: number) => {
    let m = near.get(a);
    if (!m) near.set(a, (m = new Map()));
    m.set(b, use);
  };
  nodes.forEach((t, a) => {
    if (t.population <= 0) return;
    for (const [b, use] of roads(a)) {
      if (!(nodes[b]?.population > 0) || a === b) continue;
      all.push([Math.min(a, b), Math.max(a, b), use, apart(t, nodes[b], W)]);
      if (use >= FOLLOWED) side(a, b, use), side(b, a, use);
    }
  });
  const via = new Map<number, number>();
  for (const [a, b, , d] of all) {
    const mine = near.get(a), theirs = near.get(b);
    if (!mine || !theirs) continue;
    let best = -1, least = DETOUR * d;
    for (const c of mine.keys()) {
      if (c === b || !theirs.has(c)) continue;
      const one = apart(nodes[a], nodes[c], W), two = apart(nodes[c], nodes[b], W);
      // (Chaque étape est plus courte que le tout : de détour en détour, on finit toujours par arriver.)
      if (one < d && two < d && one + two < least) (least = one + two), (best = c);
    }
    if (best >= 0) via.set(keyOf(a, b), best);
  }
  const net: Network = { links: [], via }, busy = new Map<number, number>();
  for (const [a, b, use] of all) {
    const stops = stopsOf(net, a, b);
    for (let k = 1; k < stops.length; k++) {
      const key = keyOf(stops[k - 1], stops[k]);
      busy.set(key, (busy.get(key) ?? 0) + (stops.length > 2 ? THROUGH * use : use));
    }
  }
  for (const [a, b] of all) if (!via.has(keyOf(a, b))) net.links.push([a, b, Math.min(1, busy.get(keyOf(a, b)) ?? 0)]);
  return net;
}

/** Toutes les étapes d'un voyage, de A à B compris. */
export function stopsOf(net: Network, a: number, b: number): number[] {
  const c = net.via.get(keyOf(a, b));
  return c === undefined ? [a, b] : [...stopsOf(net, a, c), ...stopsOf(net, c, b).slice(1)];
}

/** Y a-t-il un chemin tracé entre ces deux-là, ou passe-t-on par quelqu'un d'autre ? */
export const direct = (net: Network, a: number, b: number) => !net.via.has(keyOf(a, b));

/** Le chemin de A à B, d'étape en étape. Les abscisses se suivent, même par-dessus le bord de la carte. */
export function roadThrough(net: Network, nodes: readonly Node[], a: number, b: number, W: number, water: Waterways, road = roadPath): [number, number][] {
  const stops = stopsOf(net, a, b), out: [number, number][] = [];
  for (let k = 1; k < stops.length; k++) {
    const [from, to] = [stops[k - 1], stops[k]], leg = road(nodes[Math.min(from, to)], nodes[Math.max(from, to)], W, water), way = from < to ? leg : [...leg].reverse();
    if (stops.length === 2) return way;
    const shift = out.length ? Math.round((out[out.length - 1][0] - way[0][0]) / W) * W : 0;
    for (const [x, y] of way) out.push([x + shift, y]);
  }
  return out;
}
