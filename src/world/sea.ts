import { waterways } from './waterways';
import type { World } from './world';

/**
 * La mer vue depuis un bateau : où sont les rivages, et par où l'on passe d'un port à un autre.
 * La même géographie sert à la simulation (qui peut atteindre qui, et en combien de temps) et à l'affichage (le tracé des routes).
 *
 * Loi du monde : une pirogue longe la côte, car au large la moindre vague la remplit ; une voile peut traverser.
 */

/** Une mer trop petite n'est qu'un lac salé : on n'y fait pas de port. */
const MIN_SEA = 40;
/** Ce qu'un équipage peut parcourir avant de manquer d'eau et de vivres (en cases de mer calme près des côtes). */
export const PADDLE_RANGE = 14;
export const SAIL_RANGE = 48;
/** Un camp est « au bord de la mer » jusqu'à cette distance, en cases. */
const SHORE = 1.8;

interface Reach {
  cost: Map<number, number>;
  from: Map<number, number>;
  shore?: number[];
}

const cache = new WeakMap<World, Sea>();

export function seaOf(world: World): Sea {
  let s = cache.get(world);
  if (!s) cache.set(world, (s = new Sea(world)));
  return s;
}

export class Sea {
  /** Numéro de la mer de chaque case (0 : terre, ou étendue trop petite). */
  private readonly basin: Int32Array;
  /** Distance à la terre la plus proche, en cases (plafonnée). */
  private readonly offshore: Uint8Array;
  private readonly reaches = new Map<string, Reach>();
  private readonly harbours = new Map<number, number>();

  constructor(private readonly world: World) {
    const { width: W, height: H, elevation } = world;
    const n = W * H;
    this.basin = new Int32Array(n);
    this.offshore = new Uint8Array(n).fill(255);
    let id = 0;
    const seen = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (seen[i] || elevation[i] >= 0) continue;
      const list = [i];
      seen[i] = 1;
      for (let k = 0; k < list.length; k++)
        for (const j of this.around(list[k])) if (!seen[j] && elevation[j] < 0) (seen[j] = 1), list.push(j);
      if (list.length < MIN_SEA) continue;
      id++;
      for (const j of list) this.basin[j] = id;
    }
    let front: number[] = [];
    for (let i = 0; i < n; i++) if (elevation[i] >= 0) (this.offshore[i] = 0), front.push(i);
    for (let d = 1; d <= 12 && front.length; d++) {
      const next: number[] = [];
      for (const i of front) for (const j of this.around(i)) if (this.offshore[j] === 255) (this.offshore[j] = d), next.push(j);
      front = next;
    }
  }

  private around(i: number): number[] {
    const { width: W, height: H } = this.world;
    const x = i % W, y = (i / W) | 0;
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      if (y + dy < 0 || y + dy >= H) continue;
      for (let dx = -1; dx <= 1; dx++) if (dx || dy) out.push((y + dy) * W + ((x + dx + W) % W));
    }
    return out;
  }

  /** La case de mer où ce camp mettrait ses bateaux à l'eau, ou -1 s'il est trop loin du rivage. */
  harbour(x: number, y: number): number {
    const { width: W, height: H } = this.world;
    const cx = ((Math.floor(x) % W) + W) % W, cy = Math.max(0, Math.min(H - 1, Math.floor(y)));
    const key = cy * W + cx;
    const known = this.harbours.get(key);
    if (known !== undefined) return known;
    let best = -1, bestD = SHORE;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        if (cy + dy < 0 || cy + dy >= H) continue;
        const j = (cy + dy) * W + ((cx + dx + W) % W);
        if (!this.basin[j]) continue;
        const d = Math.hypot(dx, dy);
        if (d < bestD) (bestD = d), (best = j);
      }
    this.harbours.set(key, best);
    return best;
  }

  /** Tout ce qu'on atteint depuis cette case de mer, et ce que coûte le voyage (le plus court d'abord). */
  private reach(start: number, sail: boolean): Reach {
    const key = `${start}${sail ? 'v' : ''}`;
    const known = this.reaches.get(key);
    if (known) return known;
    const { width: W, elevation } = this.world;
    const max = sail ? SAIL_RANGE : PADDLE_RANGE;
    const cost = new Map<number, number>([[start, 0]]), from = new Map<number, number>();
    // Des paquets par demi-case de distance : assez précis, et bien plus simple qu'un tas.
    const buckets: number[][] = [[start]];
    for (let b = 0; b < buckets.length; b++) {
      for (const i of buckets[b] ?? []) {
        const c = cost.get(i)!;
        if (Math.floor(c * 2) < b) continue;
        for (const j of this.around(i)) {
          if (!this.basin[j]) continue;
          const off = this.offshore[j];
          if (!sail && off > 2) continue;
          const dx = Math.abs((j % W) - (i % W)), straight = dx === 0 || ((j / W) | 0) === ((i / W) | 0);
          // On ne coupe pas à travers un cap.
          if (!straight) {
            const a = ((i / W) | 0) * W + (j % W), d = ((j / W) | 0) * W + (i % W);
            if (elevation[a] >= 0 || elevation[d] >= 0) continue;
          }
          const next = c + (straight ? 1 : Math.SQRT2) * (sail ? (off > 6 ? 1.3 : 1) : off > 1 ? 1.4 : 1);
          if (next > max || next >= (cost.get(j) ?? Infinity)) continue;
          cost.set(j, next);
          from.set(j, i);
          (buckets[Math.floor(next * 2)] ??= []).push(j);
        }
      }
    }
    const r = { cost, from };
    this.reaches.set(key, r);
    return r;
  }

  /** Longueur du voyage entre deux ports, ou Infinity si ces bateaux n'y vont pas. */
  distance(a: number, b: number, sail: boolean): number {
    if (a < 0 || b < 0 || this.basin[a] !== this.basin[b]) return Infinity;
    return this.reach(a, sail).cost.get(b) ?? Infinity;
  }

  /** Les eaux qui touchent la terre, parmi celles qu'on atteint depuis ce port : là où l'on peut débarquer. */
  landings(a: number, sail: boolean): number[] {
    const r = this.reach(a, sail);
    return (r.shore ??= [...r.cost.keys()].filter((i) => this.offshore[i] === 1));
  }

  /** La terre qui touche cette case de mer. */
  landBeside(i: number): number[] {
    return this.around(i).filter((j) => this.world.elevation[j] >= 0);
  }

  /** Le chemin d'un port à l'autre, en cases (les abscisses se suivent même par-dessus le bord de la carte). */
  path(a: number, b: number, sail: boolean): [number, number][] {
    const { from } = this.reach(a, sail);
    const W = this.world.width;
    const tiles = [b];
    for (let i = b; i !== a; ) {
      const f = from.get(i);
      if (f === undefined) return [];
      tiles.push((i = f));
    }
    tiles.reverse();
    let x = (a % W) + 0.5;
    const raw = tiles.map((t, k): [number, number] => {
      if (k) {
        const step = (t % W) - (tiles[k - 1] % W);
        x += step - Math.round(step / W) * W;
      }
      return [x, ((t / W) | 0) + 0.5];
    });
    return smooth(raw);
  }

  /** Le bout du quai : là où la côte passe entre le camp et sa case de mer, et la direction du large. */
  quay(campX: number, campY: number, harbour: number): { x: number; y: number; dx: number; dy: number } {
    const W = this.world.width;
    let dx = (harbour % W) + 0.5 - campX;
    dx -= Math.round(dx / W) * W;
    const dy = ((harbour / W) | 0) + 0.5 - campY;
    const len = Math.hypot(dx, dy) || 1;
    const water = waterways(this.world);
    let t = 0;
    while (t < 1 && !water.inSea(campX + dx * t, campY + dy * t)) t += 0.02;
    // Un peu plus loin que la première vague : là où un navire flotte.
    t = Math.min(1, t + 0.13 / len);
    return { x: campX + dx * t, y: campY + dy * t, dx: dx / len, dy: dy / len };
  }
}

/** Arrondit les angles (on coupe chaque coin deux fois) sans bouger les extrémités. */
function smooth(p: [number, number][]): [number, number][] {
  let out = p;
  for (let r = 0; r < 2 && out.length > 2; r++) {
    const next: [number, number][] = [out[0]];
    for (let k = 0; k + 1 < out.length; k++) {
      const [ax, ay] = out[k], [bx, by] = out[k + 1];
      if (k) next.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
      if (k + 2 < out.length) next.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    next.push(out[out.length - 1]);
    out = next;
  }
  return out;
}
