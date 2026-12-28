import { Climate, packClimate, type ClimateView } from '../climate/climate';
import { hash } from '../core/hash';
import { DAYS_PER_YEAR, HOURS_PER_DAY } from '../core/time';
import { Biome } from '../world/biomes';
import { generateWorld } from '../world/generate';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';

/** Côté du champ de bataille, en cases, et finesse de la grille où l'on cherche son chemin. */
export const FIELD = 4.6;
export const CELL = 0.05;
const N = Math.round(FIELD / CELL);
/** On passe à cette distance d'une rive ou d'un bois, jamais plus près. */
const SHORE = 0.022;
/** Distance entre le milieu du champ et chaque armée au départ. */
const APART = 1.15;

export interface Wood {
  x: number;
  y: number;
  r: number;
}

const OPEN: Partial<Record<Biome, number>> = { [Biome.Grassland]: 1, [Biome.Savanna]: 0.8, [Biome.TemperateForest]: 0.75, [Biome.Shrubland]: 0.6 };

/** Où l'on ne passe pas, et le chemin pour contourner. */
export class Ground {
  readonly n = N;
  /** 0 : on passe ; 1 : eau, bois ou bord du champ. */
  readonly shut = new Uint8Array(N * N);
  /** Les cases que l'on peut joindre depuis le milieu du champ. */
  private readonly main = new Uint8Array(N * N);
  private readonly paths = new Map<number, Uint16Array>();
  private readonly heap = new Heap(N * N);

  constructor(readonly x0: number, readonly y0: number, shut: (x: number, y: number) => boolean) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (i === 0 || j === 0 || i === N - 1 || j === N - 1 || shut(x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL)) this.shut[j * N + i] = 1;
    this.spread();
  }

  private spread(): void {
    // La plus grande étendue d'un seul tenant.
    const seen = new Uint8Array(N * N);
    let best: number[] = [];
    for (let s = 0; s < N * N; s++) {
      if (seen[s] || this.shut[s]) continue;
      const list = [s];
      seen[s] = 1;
      for (let k = 0; k < list.length; k++) for (const d of [1, -1, N, -N]) if (!seen[list[k] + d] && !this.shut[list[k] + d]) (seen[list[k] + d] = 1), list.push(list[k] + d);
      if (list.length > best.length) best = list;
    }
    for (const c of best) this.main[c] = 1;
  }

  /** La part du champ où l'on peut aller. */
  get open(): number {
    return this.main.reduce((s, v) => s + v, 0) / (N * N);
  }

  cell(x: number, y: number): number {
    const i = Math.max(0, Math.min(N - 1, Math.floor((x - this.x0) / CELL))), j = Math.max(0, Math.min(N - 1, Math.floor((y - this.y0) / CELL)));
    return j * N + i;
  }

  free(x: number, y: number): boolean {
    return this.shut[this.cell(x, y)] === 0 && x > this.x0 && y > this.y0 && x < this.x0 + FIELD && y < this.y0 + FIELD;
  }

  /** Le point où l'on peut se tenir le plus proche de celui-là, dans la partie du champ où l'on peut se rendre. */
  near(x: number, y: number): [number, number] {
    const c = this.cell(x, y);
    if (this.main[c] && this.free(x, y)) return [x, y];
    const ci = c % N, cj = Math.floor(c / N);
    let best = -1, bestD = Infinity;
    for (let r = 1; r < N && best < 0; r++)
      for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++)
        for (let i = Math.max(0, ci - r); i <= Math.min(N - 1, ci + r); i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || !this.main[j * N + i]) continue;
          const d = Math.hypot(this.x0 + (i + 0.5) * CELL - x, this.y0 + (j + 0.5) * CELL - y);
          if (d < bestD) (bestD = d), (best = j * N + i);
        }
    return best < 0 ? [x, y] : [this.x0 + ((best % N) + 0.5) * CELL, this.y0 + (Math.floor(best / N) + 0.5) * CELL];
  }

  /** Peut-on y aller tout droit ? */
  clear(ax: number, ay: number, bx: number, by: number): boolean {
    const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / (CELL * 0.45));
    for (let k = 1; k < n; k++) if (this.shut[this.cell(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n)]) return false;
    return true;
  }

  /** Combien de nouveaux chemins on accepte encore de tracer à ce pas : chacun demande une milliseconde. */
  budget = 4;

  /** Le pas suivant vers le but, de case en case : null si l'on y est ou si rien n'y mène, undefined s'il faut redemander plus tard. */
  toward(x: number, y: number, gx: number, gy: number): [number, number] | null | undefined {
    const goal = this.cell(gx, gy);
    if (!this.paths.has(goal) && this.budget-- <= 0) return undefined;
    const dist = this.path(goal);
    let at = this.cell(x, y);
    if (at === goal || dist[at] === 0xffff) return null;
    // Trois cases plus loin : on coupe les virages au lieu de suivre la grille.
    let aim = at;
    for (let k = 0; k < 6; k++) {
      let best = at;
      for (const d of [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) if (dist[at + d] < dist[best]) best = at + d;
      if (best === at) break;
      at = best;
      const px = this.x0 + ((at % N) + 0.5) * CELL, py = this.y0 + (Math.floor(at / N) + 0.5) * CELL;
      if (k > 0 && !this.clear(x, y, px, py)) break;
      aim = at;
      if (at === goal) break;
    }
    return [this.x0 + ((aim % N) + 0.5) * CELL, this.y0 + (Math.floor(aim / N) + 0.5) * CELL];
  }

  /** Distance de chaque case au but (en dixièmes de case), gardée pour les prochains qui vont au même endroit. */
  private path(goal: number): Uint16Array {
    const known = this.paths.get(goal);
    if (known) return known;
    const dist = new Uint16Array(N * N).fill(0xffff), { heap, shut } = this;
    heap.clear();
    dist[goal] = 0;
    heap.push(goal, 0);
    while (heap.size) {
      const at = heap.pop(), d = dist[at];
      for (const [step, cost] of STEPS) {
        const to = at + step;
        if (to < 0 || to >= N * N || shut[to]) continue;
        // On ne se faufile pas entre deux coins.
        if (cost === 14 && (shut[at + (step > 0 ? N : -N)] || shut[at + (step === N + 1 || step === -N + 1 ? 1 : -1)])) continue;
        const nd = d + cost;
        if (nd < dist[to]) (dist[to] = nd), heap.push(to, nd);
      }
    }
    if (this.paths.size > 40) this.paths.delete(this.paths.keys().next().value!);
    this.paths.set(goal, dist);
    return dist;
  }
}

const STEPS: [number, number][] = [[1, 10], [-1, 10], [N, 10], [-N, 10], [N + 1, 14], [N - 1, 14], [-N + 1, 14], [-N - 1, 14]];

/** Une file où l'on prend toujours le plus proche. */
class Heap {
  private readonly at: Int32Array;
  private readonly key: Float64Array;
  size = 0;
  constructor(n: number) {
    this.at = new Int32Array(n * 8);
    this.key = new Float64Array(n * 8);
  }
  clear(): void {
    this.size = 0;
  }
  push(v: number, k: number): void {
    let i = this.size++;
    for (; i > 0; ) {
      const up = (i - 1) >> 1;
      if (this.key[up] <= k) break;
      this.key[i] = this.key[up];
      this.at[i] = this.at[up];
      i = up;
    }
    this.key[i] = k;
    this.at[i] = v;
  }
  pop(): number {
    const top = this.at[0], k = this.key[--this.size], v = this.at[this.size];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= this.size) break;
      if (c + 1 < this.size && this.key[c + 1] < this.key[c]) c++;
      if (this.key[c] >= k) break;
      this.key[i] = this.key[c];
      this.at[i] = this.at[c];
      i = c;
    }
    this.key[i] = k;
    this.at[i] = v;
    return top;
  }
}

/** Un champ de bataille : un vrai endroit d'une vraie planète, avec ses rivières, et quelques bosquets. */
export interface Field {
  seed: number;
  world: World;
  climate: ClimateView;
  /** Heure de jeu : dix heures du matin, en été, à cet endroit. */
  tick: number;
  /** Milieu du champ. */
  cx: number;
  cy: number;
  ground: Ground;
  woods: Wood[];
  /** D'où part chaque armée. */
  start: [[number, number], [number, number]];
}

/**
 * Le même endroit, en plus plat : le relief de la planète est exagéré pour se lire de loin, et une armée disparaîtrait derrière
 * la première bosse. Les pentes gardent leur sens, donc les rivières aussi ; plus loin, le paysage reste comme il est.
 */
function smoothed(world: World, cx: number, cy: number): World {
  const W = world.width, elevation = Float32Array.from(world.elevation), reach = Math.ceil(FIELD / 2) + 5, tile = (x: number, y: number) => y * W + (((x % W) + W) % W);
  const mid = world.elevation[tile(Math.floor(cx), Math.floor(cy))];
  for (let y = Math.max(0, Math.floor(cy) - reach); y <= Math.min(world.height - 1, Math.floor(cy) + reach); y++)
    for (let x = Math.floor(cx) - reach; x <= Math.floor(cx) + reach; x++) {
      const i = tile(x, y), e = world.elevation[i], d = Math.max(0, Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - FIELD * 0.6) / 4;
      if (e >= 0) elevation[i] = Math.max(1, mid + (e - mid) * Math.min(1, FLATTEN + (1 - FLATTEN) * d));
    }
  return { ...world, elevation };
}
const FLATTEN = 0.16;

export function battlefield(seed: number): Field {
  const planet = generateWorld(seed, 128, 64), W = planet.width, H = planet.height;
  const half = FIELD / 2, reach = Math.ceil(half) + 1;
  const spots: { x: number; y: number; score: number }[] = [];
  for (let ty = Math.round(H * 0.18); ty < H * 0.82; ty++)
    for (let tx = 8; tx < W - 8; tx++) {
      let score = OPEN[planet.biome[ty * W + tx] as Biome] ?? 0, low = Infinity, high = -Infinity;
      if (!score) continue;
      for (let y = ty - reach; y <= ty + reach; y++)
        for (let x = tx - reach; x <= tx + reach; x++) {
          const i = y * W + x, e = planet.elevation[i];
          low = Math.min(low, e);
          high = Math.max(high, e);
          score += 0.02 * (OPEN[planet.biome[i] as Biome] ?? -2);
        }
      if (low < 5) continue;
      score -= (high - low) / 400;
      spots.push({ x: tx + 0.5, y: ty + 0.5, score: score + 0.25 * hash(seed ^ tx, ty) });
    }
  spots.sort((a, b) => b.score - a.score);
  let kept: Field | null = null, keptScore = -Infinity;
  for (const s of spots.slice(0, 14)) {
    const x0 = s.x - half, y0 = s.y - half, start: Field['start'] = [[s.x, s.y + APART], [s.x, s.y - APART]], world = smoothed(planet, s.x, s.y), water = waterways(world);
    const woods = plant(seed, s.x, s.y, start, (x, y, r) => water.afloat(x, y, r));
    let wet = 0;
    const ground = new Ground(x0, y0, (x, y) => {
      if (water.isWet(x, y, SHORE) || water.inSea(x, y)) return wet++, true;
      return woods.some((w) => Math.hypot(w.x - x, w.y - y) < w.r + SHORE);
    });
    const reached = start.every(([x, y]) => ground.free(x, y) && ground.near(x, y)[0] === x);
    // Les deux armées doivent pouvoir se rejoindre ; un ruisseau donne du sel au combat, un lac (que l'on vient d'aplatir) le gâche.
    const part = wet / (N * N), score = s.score + (reached ? 0 : -5) - 2.5 * Math.max(0, 0.86 - ground.open) + (part > 0.004 && part < 0.08 ? 0.5 : 0) - (water.lakeDistance(s.x, s.y) < half + 0.6 ? 1.5 : 0);
    if (score > keptScore) (keptScore = score), (kept = { seed, world, climate: null as unknown as ClimateView, tick: 0, cx: s.x, cy: s.y, ground, woods, start });
  }
  if (!kept) return battlefield((seed + 1) >>> 0);
  // Le cœur de l'été, du bon côté de la planète, pas une averse, et le gibier a fui.
  const day = Math.round(kept.cy < H / 2 ? 0.36 * DAYS_PER_YEAR : 0.86 * DAYS_PER_YEAR), climate = new Climate(kept.world, seed);
  climate.update(day);
  kept.climate = packClimate(climate);
  kept.climate.rain.fill(0);
  kept.climate.game.fill(0);
  kept.tick = day * HOURS_PER_DAY + 10 - (kept.cx / W) * HOURS_PER_DAY;
  for (const s of [0, 1] as const) kept.start[s] = kept.ground.near(...kept.start[s]);
  return kept;
}

/** Quelques bosquets sur les côtés, jamais là où les armées se rangent. */
function plant(seed: number, cx: number, cy: number, start: Field['start'], wet: (x: number, y: number, r: number) => boolean): Wood[] {
  const out: Wood[] = [];
  for (let k = 0; k < 40 && out.length < 6; k++) {
    const x = cx + (hash(seed + k, 71) - 0.5) * (FIELD - 0.7), y = cy + (hash(seed + k, 72) - 0.5) * (FIELD - 0.7), r = 0.13 + 0.15 * hash(seed + k, 73);
    if (wet(x, y, r) || start.some(([sx, sy]) => Math.abs(x - sx) < 0.95 + r && Math.abs(y - sy) < 0.5 + r)) continue;
    // Le milieu reste ouvert, et l'on passe entre deux bosquets.
    if (Math.hypot(x - cx, y - cy) < r + 0.32 || out.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r + 0.3)) continue;
    out.push({ x, y, r });
  }
  return out;
}
