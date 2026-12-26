import { hash } from '../core/hash';
import { Biome } from './biomes';
import { LAKE_MIN, RIVER_MIN, computeRivers } from './rivers';
import type { World } from './world';

/**
 * Le tracé exact des rivières et des lacs, le même pour la carte 2D, la vue 3D et la simulation
 * (qui s'en sert pour ne pas installer un camp dans l'eau).
 */
export interface River {
  /** RIVER_STEPS + 1 points (x, y) d'une courbe douce, de la case jusqu'à la suivante en aval. */
  points: Float32Array;
  /** Direction de la courbe au départ (x, y) et à l'arrivée (x, y). */
  dir: [number, number, number, number];
  /** Largeur au départ et à l'arrivée, en cases. */
  w0: number;
  w1: number;
  /** La rivière se jette dans la mer. */
  toSea: boolean;
  /** Elle naît ici : aucune autre ne s'y jette. */
  source: boolean;
}

export interface Lake {
  tile: number;
  x: number;
  y: number;
  /** Rayon moyen, en cases (le contour ondule, voir lakeRadius). */
  r: number;
}

export const RIVER_STEPS = 8;
/** Nombre de points du contour d'un lac. */
export const LAKE_POINTS = 24;

/** Distance du centre d'un lac à sa rive dans la direction `a`. */
export function lakeRadius(lake: Lake, a: number): number {
  return lake.r * (1 + 0.18 * Math.sin(a * 2 + hash(lake.tile, 80) * 6) + 0.1 * Math.sin(a * 3 + hash(lake.tile, 81) * 6));
}

/** Distance souhaitée entre le centre d'un camp et l'eau (le rayon d'un grand village), et le minimum accepté. */
const CAMP_CLEAR = 0.4;
const LAKE_CLEAR = 0.22;
const RIVER_CLEAR = 0.1;
/** Milieu du champ, par rapport au centre du camp (à l'est). */
const FIELD_X = 0.6;

const cache = new WeakMap<World, Waterways>();

/** Les eaux d'une planète, calculées une seule fois. */
export function waterways(world: World): Waterways {
  let w = cache.get(world);
  if (!w) cache.set(world, (w = new Waterways(world)));
  return w;
}

export class Waterways {
  readonly rivers: River[] = [];
  readonly lakes: Lake[] = [];
  /** Par case : les rivières et les lacs qui passent dedans ou tout près. */
  private readonly riversNear = new Map<number, River[]>();
  private readonly lakesNear = new Map<number, Lake[]>();
  private readonly spots = new Map<number, [number, number] | null>();

  constructor(readonly world: World) {
    const { width: W, height: H, elevation, biome } = world;
    const { down, flow } = computeRivers(world);
    const n = W * H;
    // Pour chaque case, l'affluent principal (celui qui apporte le plus d'eau) : la rivière en vient sans faire d'angle.
    const up = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      const d = down[i];
      if (d >= 0 && flow[i] >= RIVER_MIN && (up[d] < 0 || flow[i] > flow[up[d]])) up[d] = i;
    }
    // La rivière passe un peu à côté du centre de la case ; un lac, lui, est au fond de sa cuvette.
    const wobble = (i: number, k: number) => (down[i] < 0 && elevation[i] >= 0 ? 0 : (hash(i, k) - 0.5) * 0.55);
    const px = (i: number) => (i % W) + 0.5 + wobble(i, 7001);
    const py = (i: number) => ((i / W) | 0) + 0.5 + wobble(i, 7002);
    const width = (i: number) => Math.min(0.14, 0.012 + 0.008 * Math.sqrt(flow[i]));
    for (let i = 0; i < n; i++) {
      // Pas d'eau libre sur la banquise ni sur les neiges éternelles.
      if (elevation[i] < 0 || biome[i] === Biome.Ice || biome[i] === Biome.Snow) continue;
      const d = down[i];
      if (d < 0) {
        // Cuvette sans issue : un lac, si assez d'eau y arrive.
        if (flow[i] < LAKE_MIN) continue;
        const lake = { tile: i, x: px(i), y: py(i), r: Math.min(0.8, 0.25 + 0.05 * Math.sqrt(flow[i])) };
        this.lakes.push(lake);
        const m = lake.r * 1.3 + CAMP_CLEAR;
        this.mark(this.lakesNear, lake, lake.x - m, lake.y - m, lake.x + m, lake.y + m);
        continue;
      }
      if (flow[i] < RIVER_MIN) continue;
      const toSea = elevation[d] < 0;
      // Courbe de Catmull-Rom : de l'affluent principal (avant) à la case suivante (après).
      const x0 = px(i), y0 = py(i);
      const near = (j: number) => x0 + this.wrap(px(j) - x0);
      const x1 = near(d), y1 = py(d);
      const u = up[i], dd = toSea ? -1 : down[d];
      const xa = u >= 0 ? near(u) : x0 - (x1 - x0), ya = u >= 0 ? py(u) : y0 - (y1 - y0);
      const xb = dd >= 0 ? near(dd) : x1 + (x1 - x0), yb = dd >= 0 ? py(dd) : y1 + (y1 - y0);
      const curve = (a: number, b: number, c: number, e: number, t: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t * t * t);
      const points = new Float32Array((RIVER_STEPS + 1) * 2);
      let lx = Infinity, ly = Infinity, hx = -Infinity, hy = -Infinity;
      for (let s = 0; s <= RIVER_STEPS; s++) {
        const x = curve(xa, x0, x1, xb, s / RIVER_STEPS), y = curve(ya, y0, y1, yb, s / RIVER_STEPS);
        points[s * 2] = x;
        points[s * 2 + 1] = y;
        lx = Math.min(lx, x);
        hx = Math.max(hx, x);
        ly = Math.min(ly, y);
        hy = Math.max(hy, y);
      }
      const w0 = width(i), w1 = toSea ? w0 * 1.6 : Math.max(w0, flow[d] >= RIVER_MIN ? width(d) : w0);
      const river: River = { points, dir: [x1 - xa, y1 - ya, xb - x0, yb - y0], w0, w1, toSea, source: u < 0 };
      this.rivers.push(river);
      const m = w1 + CAMP_CLEAR;
      this.mark(this.riversNear, river, lx - m, ly - m, hx + m, hy + m);
    }
  }

  /** Écart est-ouest le plus court (la planète fait le tour). */
  private wrap(dx: number): number {
    const W = this.world.width;
    return dx > W / 2 ? dx - W : dx < -W / 2 ? dx + W : dx;
  }

  private tile(x: number, y: number): number {
    const { width: W, height: H } = this.world;
    return Math.max(0, Math.min(H - 1, Math.floor(y))) * W + (((Math.floor(x) % W) + W) % W);
  }

  private mark<T>(map: Map<number, T[]>, item: T, x0: number, y0: number, x1: number, y1: number): void {
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.world.height - 1, Math.floor(y1)); y++)
      for (let x = Math.floor(x0); x <= Math.floor(x1); x++) {
        const key = this.tile(x, y);
        const list = map.get(key);
        if (list) list.push(item);
        else map.set(key, [item]);
      }
  }

  /** Distance à la rive du lac le plus proche (négative dans l'eau) ; exacte jusqu'à CAMP_CLEAR, Infinity au-delà. */
  lakeDistance(x: number, y: number): number {
    let best = Infinity;
    for (const l of this.lakesNear.get(this.tile(x, y)) ?? []) {
      const dx = this.wrap(x - l.x), dy = y - l.y;
      best = Math.min(best, Math.hypot(dx, dy) - lakeRadius(l, Math.atan2(dy, dx)));
    }
    return best;
  }

  /** Distance à la berge de la rivière la plus proche (négative dans l'eau), avec les mêmes limites. */
  riverDistance(x: number, y: number): number {
    let best = Infinity;
    for (const r of this.riversNear.get(this.tile(x, y)) ?? []) {
      const P = r.points;
      for (let s = 0; s < RIVER_STEPS; s++) {
        const k = s * 2;
        const dx = this.wrap(x - P[k]), dy = y - P[k + 1];
        const sx = P[k + 2] - P[k], sy = P[k + 3] - P[k + 1];
        const t = Math.max(0, Math.min(1, (dx * sx + dy * sy) / (sx * sx + sy * sy || 1)));
        const w = r.w0 + ((r.w1 - r.w0) * (s + t)) / RIVER_STEPS;
        const ox = dx - sx * t, oy = dy - sy * t;
        best = Math.min(best, Math.sqrt(ox * ox + oy * oy) - w / 2);
      }
    }
    return best;
  }

  /** Le point (x, y) est-il dans une rivière ou un lac (à `margin` près) ? */
  isWet(x: number, y: number, margin = 0): boolean {
    return this.lakeDistance(x, y) < margin || this.riverDistance(x, y) < margin;
  }

  /** Altitude lissée entre les cases (mètres), celle qui dessine la côte. */
  elevationAt(x: number, y: number): number {
    const { elevation } = this.world;
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5);
    const tx = x - 0.5 - x0, ty = y - 0.5 - y0;
    const e = (i: number, j: number) => elevation[this.tile(x0 + i, y0 + j)];
    return (e(0, 0) * (1 - tx) + e(1, 0) * tx) * (1 - ty) + (e(0, 1) * (1 - tx) + e(1, 1) * tx) * ty;
  }

  /** Le point est-il dans la mer, là où la côte est dessinée ? */
  inSea(x: number, y: number): boolean {
    return this.elevationAt(x, y) < 0;
  }

  /** Un bâtiment de rayon `r` posé là aurait-il les pieds dans l'eau, douce ou salée ? */
  afloat(x: number, y: number, r = 0): boolean {
    if (this.isWet(x, y, r) || this.inSea(x, y)) return true;
    if (r > 0) for (let k = 0; k < 8; k++) if (this.inSea(x + r * Math.cos((k * Math.PI) / 4), y + r * Math.sin((k * Math.PI) / 4))) return true;
    return false;
  }

  /** Ce que la terre peut porter ici, 0..1. */
  fertility(x: number, y: number): number {
    return this.world.plants[this.tile(x, y)] / 255;
  }

  /**
   * Où poser un camp dans une case : au sec, assez loin des rives pour les huttes, sinon au plus près du centre.
   * null si l'eau prend toute la place.
   */
  campSpot(tile: number): [number, number] | null {
    const known = this.spots.get(tile);
    if (known !== undefined) return known;
    const { width: W, elevation } = this.world;
    let best: [number, number] | null = null, bestScore = -Infinity;
    if (elevation[tile] >= 0)
      for (let j = -3; j <= 3; j++)
        for (let i = -3; i <= 3; i++) {
          const x = (tile % W) + 0.5 + i * 0.12, y = Math.floor(tile / W) + 0.5 + j * 0.12;
          const lake = this.lakeDistance(x, y), river = this.riverDistance(x, y);
          if (lake < LAKE_CLEAR || river < RIVER_CLEAR || this.inSea(x, y)) continue;
          let score = Math.min(CAMP_CLEAR, lake, river) - 0.1 * Math.hypot(i, j) * 0.12;
          // Des huttes dans la mer, un champ dans l'eau : à éviter si l'on peut.
          for (let k = 0; k < 8; k++) if (this.inSea(x + 0.25 * Math.cos((k * Math.PI) / 4), y + 0.25 * Math.sin((k * Math.PI) / 4))) score -= 0.05;
          for (const fy of [-0.12, 0, 0.12]) if (this.isWet(x + FIELD_X, y + fy, 0.05) || this.inSea(x + FIELD_X, y + fy)) score -= 0.02;
          if (score > bestScore) (bestScore = score), (best = [x, y]);
        }
    this.spots.set(tile, best);
    return best;
  }

  /** Ramène sur la rive la plus proche les points qui sont dans un lac (pour l'affichage des habitants). */
  ashore(ids: Int32Array, x: Float32Array, y: Float32Array): void {
    for (let k = 0; k < x.length; k++) {
      const list = this.lakesNear.get(this.tile(x[k], y[k]));
      if (!list) continue;
      for (const l of list) {
        const dx = this.wrap(x[k] - l.x), dy = y[k] - l.y;
        const d = Math.hypot(dx, dy);
        if (d > l.r * 1.3) continue;
        const a = d > 1e-3 ? Math.atan2(dy, dx) : hash(ids[k], 82) * Math.PI * 2;
        const r = lakeRadius(l, a) + 0.03;
        if (d >= r) continue;
        x[k] = l.x + Math.cos(a) * r;
        y[k] = l.y + Math.sin(a) * r;
      }
    }
  }
}
