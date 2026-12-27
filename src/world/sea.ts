import { waterways } from './waterways';
import type { World } from './world';

/**
 * La mer vue depuis un bateau : où sont les rivages, et par où l'on passe d'un port à un autre.
 * La même géographie sert à la simulation (qui peut atteindre qui, et en combien de temps) et à l'affichage (le tracé des routes).
 *
 * Loi du monde : une pirogue longe la côte, car au large la moindre vague la remplit ; une voile peut traverser.
 * Une caravelle, elle, ne revient pas parce qu'elle voit encore la terre, mais parce qu'elle remonte au vent : l'océan entier lui est ouvert.
 */

/** Une mer trop petite n'est qu'un lac salé : on n'y fait pas de port. */
const MIN_SEA = 40;
/** Ce qu'un équipage peut parcourir avant de manquer d'eau et de vivres (en cases de mer calme près des côtes). */
export const PADDLE_RANGE = 14;
export const SAIL_RANGE = 48;
/** Au-delà, même une caravelle ne fait plus de commerce régulier : on y va en expédition (voir voyages.ts). */
export const OCEAN_RANGE = 170;
/** De quoi un équipage est-il capable : la pagaie, la voile, ou la haute mer. */
export type Rig = boolean | 'haute';
/** Un camp est « au bord de la mer » jusqu'à cette distance, en cases. */
const SHORE = 1.8;

interface Reach {
  cost: Map<number, number>;
  from: Map<number, number>;
  shore?: number[];
}

/** Tout l'océan vu d'un port : ce que coûte chaque case, et par où l'on y vient. Trop gros pour être sauvé, et vite refait. */
export interface Ocean {
  cost: Float32Array;
  /** De quel côté est la case d'avant : 0 à 8, de haut en bas et de gauche à droite ; -1 si l'on n'y vient pas. */
  back: Int8Array;
}
const oceans = new WeakMap<World, Map<number, Ocean>>();
/** Un par port d'où l'on part au large, 650 Ko chacun. Avec dix, un monde plein de voiliers refaisait le même océan cinquante fois par mois. */
const OCEANS = 40;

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

  /** L'océan entier depuis cette case. Au large, le vent est régulier : on y va plus vite que le long des côtes. */
  ocean(start: number): Ocean {
    let known = oceans.get(this.world);
    if (!known) oceans.set(this.world, (known = new Map()));
    const had = known.get(start);
    if (had) {
      // Le dernier servi repasse en tête : on n'oublie que ce qui ne sert plus.
      known.delete(start);
      known.set(start, had);
      return had;
    }
    const { width: W, height: H, elevation } = this.world, n = W * H;
    const cost = new Float32Array(n).fill(Infinity), back = new Int8Array(n).fill(-1);
    cost[start] = 0;
    const buckets: number[][] = [[start]];
    for (let b = 0; b < buckets.length; b++)
      for (const i of buckets[b] ?? []) {
        const c = cost[i];
        if (Math.floor(c * 2) < b) continue;
        const x = i % W, y = (i / W) | 0;
        for (let dy = -1; dy <= 1; dy++) {
          if (y + dy < 0 || y + dy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = (x + dx + W) % W, j = (y + dy) * W + nx;
            if (!this.basin[j] || (dx && dy && (elevation[y * W + nx] >= 0 || elevation[(y + dy) * W + x] >= 0))) continue;
            // (Arrondi comme dans le tableau : sinon une case se croirait sans fin plus proche qu'elle-même.)
            const next = Math.fround(c + (dx && dy ? Math.SQRT2 : 1) * (this.offshore[j] > 3 ? 0.9 : 1));
            if (next >= cost[j]) continue;
            cost[j] = next;
            back[j] = 4 - dx - 3 * dy;
            (buckets[Math.floor(next * 2)] ??= []).push(j);
          }
        }
      }
    const o = { cost, back };
    known.set(start, o);
    if (known.size > OCEANS) known.delete(known.keys().next().value!);
    return o;
  }

  get width(): number {
    return this.world.width;
  }

  /** À quelle distance de la terre est cette case de mer (0 : c'est de la terre) ? */
  offing(i: number): number {
    return this.offshore[i];
  }
  /** Est-ce une mer où l'on navigue ? */
  isSea(i: number): boolean {
    return this.basin[i] > 0;
  }

  /** Ces deux cases sont-elles dans la même mer ? */
  sameSea(a: number, b: number): boolean {
    return a >= 0 && b >= 0 && this.basin[a] > 0 && this.basin[a] === this.basin[b];
  }

  /** Longueur du voyage entre deux ports, ou Infinity si ces bateaux n'y vont pas. */
  distance(a: number, b: number, sail: Rig): number {
    if (a < 0 || b < 0 || this.basin[a] !== this.basin[b]) return Infinity;
    if (sail === 'haute') {
      const near = this.reach(a, true).cost.get(b);
      if (near !== undefined) return near;
      const d = this.ocean(a).cost[b];
      return d <= OCEAN_RANGE ? d : Infinity;
    }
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
  path(a: number, b: number, sail: Rig): [number, number][] {
    const far = sail === 'haute' && !this.reach(a, true).cost.has(b), near = far ? null : this.reach(a, !!sail).from, wide = far ? this.ocean(a).back : null;
    return this.trace(a, b, (i) => (near ? near.get(i) ?? -1 : this.before(wide!, i)));
  }
  /** Le chemin d'une expédition : tout l'océan, sans limite. */
  voyage(a: number, b: number): [number, number][] {
    const { back } = this.ocean(a);
    return this.trace(a, b, (i) => this.before(back, i));
  }
  private before(back: Int8Array, i: number): number {
    const W = this.world.width, k = back[i], x = i % W;
    return k < 0 ? -1 : i - x + (Math.floor(k / 3) - 1) * W + ((x + (k % 3) - 1 + W) % W);
  }
  private trace(a: number, b: number, before: (i: number) => number): [number, number][] {
    const W = this.world.width;
    const tiles = [b];
    for (let i = b; i !== a; ) {
      const f = before(i);
      if (f < 0) return [];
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
  quay(campX: number, campY: number, harbour: number, reach = 0): { x: number; y: number; dx: number; dy: number } {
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
    // Une ville qui a gagné sur la mer (`reach`) : le ponton part de ses remparts, pas de ses rues.
    while (Math.hypot(dx * t, (dy * t) / 0.86) < reach + 0.14 && water.inSea(campX + dx * (t + 0.02), campY + dy * (t + 0.02))) t += 0.02;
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
