import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Tradition } from '../society/culture';
import type { Waterways } from '../world/waterways';
import { roadPath } from './politics';
import { FLAT, type Lane } from './village';

/**
 * Les champs d'un village, en cases par rapport au centre du camp. Partagé par la carte 2D et la vue en relief.
 *
 * Le pays autour du camp est découpé une fois pour toutes en parcelles irrégulières, qui suivent le terrain :
 * allongées en travers des pentes, en bandes perpendiculaires aux rivières, arrondies ailleurs. On les défriche
 * dans l'ordre où elles sont commodes (près du village, sur la bonne terre, au bord de l'eau, à plat), et l'on
 * s'arrête quand il y en a assez : quand la tribu grandit, ses champs s'étendent sans que les autres bougent.
 */

/** Côté d'une petite case du découpage. */
const G = 0.05;
/** Demi-largeur du pays découpé, en petites cases. */
const N = 44;
const S = 2 * N + 1;
/** Terre défrichée pour une unité semée (voir fieldMax : 0,6 à 1,5 unité par habitant), en cases carrées. */
const LAND_PER_UNIT = 0.004;

export interface Plot {
  /** Angle des sillons. */
  angle: number;
  /** Contours adoucis, fermés (x, y, x, y…). */
  loops: Float32Array[];
  /** Le même terrain en petits carrés, pour l'habiller en relief : sommets (x, y) et 4 indices par carré. */
  verts: Float32Array;
  quads: number[];
  /** Les pieds des plantes (x, y, x, y…), rang par rang, et les sillons (x0, y0, x1, y1…). */
  plants: Float32Array;
  furrows: Float32Array;
  /** Part des terres défrichées avant celle-ci, 0..1 : elle est semée si le champ va au moins jusque-là. */
  from: number;
  /** Nuance propre à la parcelle, 0..1. */
  tone: number;
}
export interface FieldPlan {
  key: string;
  plots: Plot[];
  /** Les sentiers qui mènent de la porte à chaque parcelle, plus larges là où ils en desservent plusieurs. */
  lanes: Lane[];
}

/** Le découpage du pays autour d'un camp : ne dépend que du lieu et du peuple, pas de la population. */
interface Country {
  /** Parcelle de chaque petite case (-1 : lisière, eau, rocher). */
  plot: Int16Array;
  /** Petites cases cultivables, dans l'ordre où on les défriche. */
  order: Int32Array;
  /** Peine à traverser (Infinity : mer ou lac). */
  effort: Float32Array;
  angle: number[];
}

/** Longueur des parcelles (par rapport à leur largeur) et distance moyenne entre elles, selon la manière du peuple. */
const HABIT: Record<Tradition, [number, number]> = {
  ronde: [1.05, 0.3],
  longue: [1.8, 0.34],
  terrasse: [1.3, 0.26],
  pilotis: [1.6, 0.28],
  feutre: [1.1, 0.38],
  tertre: [1.35, 0.33],
};

const at = (k: number) => (k - N) * G;
const cellX = (c: number) => at(c % S), cellY = (c: number) => at((c / S) | 0);
const cellOf = (x: number, y: number) => {
  const i = Math.round(x / G) + N, j = Math.round(y / G) + N;
  return i < 0 || j < 0 || i >= S || j >= S ? -1 : j * S + i;
};
const STEPS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Plus courts chemins depuis quelques petites cases (file à seaux : les coûts sont petits et variés). */
function spread(starts: number[], effort: (c: number) => number): { cost: Float32Array; from: Int32Array } {
  const cost = new Float32Array(S * S).fill(Infinity), from = new Int32Array(S * S).fill(-1);
  const buckets: number[][] = [starts];
  for (const s of starts) cost[s] = 0;
  const fine = 4;
  for (let b = 0; b < buckets.length; b++) {
    const list = buckets[b];
    if (!list) continue;
    for (let q = 0; q < list.length; q++) {
      const c = list[q];
      if (Math.floor(cost[c] * fine) !== b) continue;
      const i = c % S, j = (c / S) | 0;
      for (const [dx, dy] of STEPS) {
        const x = i + dx, y = j + dy;
        if (x < 0 || y < 0 || x >= S || y >= S) continue;
        const n = y * S + x, e = effort(n);
        if (e === Infinity) continue;
        const next = cost[c] + e * (dx && dy ? Math.SQRT2 : 1);
        if (next >= cost[n]) continue;
        cost[n] = next;
        from[n] = c;
        (buckets[Math.floor(next * fine)] ??= []).push(n);
      }
    }
  }
  return { cost, from };
}

function survey(campX: number, campY: number, tradition: Tradition, waters: Waterways): Country {
  const effort = new Float32Array(S * S), arable = new Uint8Array(S * S);
  const slope = (x: number, y: number): [number, number] => {
    const e = 0.15;
    return [(waters.elevationAt(x + e, y) - waters.elevationAt(x - e, y)) / (2 * e), (waters.elevationAt(x, y + e) - waters.elevationAt(x, y - e)) / (2 * e)];
  };
  const river = new Float32Array(S * S);
  for (let c = 0; c < S * S; c++) {
    const x = campX + cellX(c), y = campY + cellY(c);
    const r = (river[c] = waters.riverDistance(x, y)), lake = waters.lakeDistance(x, y);
    const steep = Math.hypot(...slope(x, y));
    // Une rivière se passe à gué, avec peine ; ni la mer ni un lac.
    if (waters.elevationAt(x, y) < 12 || lake < 0.02) effort[c] = Infinity;
    else effort[c] = (r < 0.01 ? 7 : r < 0.3 ? 0.65 : 1) + steep / 500 + 0.8 * (1 - waters.fertility(x, y));
    arable[c] = effort[c] < Infinity && r > 0.03 && lake > 0.04 && steep < 1600 ? 1 : 0;
  }
  const { cost } = spread([cellOf(0, 0)], (c) => effort[c]);

  // Les parcelles : chacune autour d'un point semé au hasard, étirée selon le terrain.
  const [long, gap] = HABIT[tradition], seed = Math.round(campX * 91) * 1009 + Math.round(campY * 91);
  const rnd = (k: number, n: number) => hash(seed + k * 17, n);
  const M = Math.ceil((N * G) / gap) + 1, side = 2 * M + 1;
  const px: number[] = [], py: number[] = [], angle: number[] = [], stretch: number[] = [];
  for (let k = 0; k < side * side; k++) {
    const x = ((k % side) - M + (rnd(k, 1) - 0.5) * 0.85) * gap, y = (((k / side) | 0) - M + (rnd(k, 2) - 0.5) * 0.85) * gap;
    const [gx, gy] = slope(campX + x, campY + y), steep = Math.hypot(gx, gy);
    const d = (u: number, v: number) => waters.riverDistance(campX + x + u, campY + y + v), here = d(0, 0);
    let a = rnd(k, 3) * Math.PI, l = long * (0.85 + 0.4 * rnd(k, 4));
    if (here < 0.3) {
      // Au bord de l'eau, des bandes étroites : chacun veut son accès à la rivière.
      const u = d(0.02, 0) - here, v = d(0, 0.02) - here;
      if (Number.isFinite(u) && Number.isFinite(v)) (a = Math.atan2(v, u)), (l = long + 0.7);
    } else if (steep > 120) (a = Math.atan2(gx, -gy)), (l = long + 0.5); // En pente, on suit les courbes de niveau.
    px.push(x), py.push(y), angle.push(a), stretch.push(Math.sqrt(l));
  }
  const plot = new Int16Array(S * S).fill(-1);
  for (let c = 0; c < S * S; c++) {
    if (!arable[c] || cost[c] === Infinity) continue;
    // Les bords ondulent un peu.
    const x = cellX(c) + 0.05 * Math.sin(cellY(c) * 11 + seed), y = cellY(c) + 0.05 * Math.sin(cellX(c) * 13 + seed * 2);
    const mi = Math.round(x / gap) + M, mj = Math.round(y / gap) + M;
    let best = -1, d1 = Infinity, d2 = Infinity;
    for (let j = Math.max(0, mj - 2); j <= Math.min(side - 1, mj + 2); j++)
      for (let i = Math.max(0, mi - 2); i <= Math.min(side - 1, mi + 2); i++) {
        const k = j * side + i, dx = x - px[k], dy = y - py[k];
        const u = dx * Math.cos(angle[k]) + dy * Math.sin(angle[k]), v = -dx * Math.sin(angle[k]) + dy * Math.cos(angle[k]);
        const d = Math.hypot(u / stretch[k], v * stretch[k]);
        if (d < d1) (d2 = d1), (d1 = d), (best = k);
        else if (d < d2) d2 = d;
      }
    // Une lisière sépare les voisines ; quelques parcelles restent en bosquet.
    if (d2 - d1 > G * 0.8 && rnd(best, 5) > 0.1) plot[c] = best;
  }
  const start = new Map<number, number>(), size = new Map<number, number>();
  for (let c = 0; c < S * S; c++)
    if (plot[c] >= 0) {
      start.set(plot[c], Math.min(start.get(plot[c]) ?? Infinity, cost[c]));
      size.set(plot[c], (size.get(plot[c]) ?? 0) + 1);
    }
  const rank = new Float32Array(S * S), order: number[] = [];
  for (let c = 0; c < S * S; c++) {
    const k = plot[c];
    if (k < 0) continue;
    if (size.get(k)! < 10) plot[c] = -1;
    // On commence une parcelle par son bord le plus proche, et l'on en ouvre une autre avant de l'avoir finie.
    else (rank[c] = start.get(k)! + 0.45 * (cost[c] - start.get(k)!) + 3 * rnd(k, 6)), order.push(c);
  }
  return { plot, order: Int32Array.from(order.sort((a, b) => rank[a] - rank[b])), effort, angle };
}

type Farmer = Pick<TribeView, 'id' | 'population' | 'village' | 'culture' | 'campX' | 'campY' | 'tilled' | 'reach' | 'realm'>;

const countries = new WeakMap<Waterways, Map<string, Country>>();
const plans = new WeakMap<Waterways, Map<string, FieldPlan>>();
const EMPTY: FieldPlan = { key: '', plots: [], lanes: [] };

/** Mémoire bornée : on oublie le plus ancien. */
function remember<T>(of: WeakMap<Waterways, Map<string, T>>, waters: Waterways, key: string, max: number, make: () => T): T {
  let m = of.get(waters);
  if (!m) of.set(waters, (m = new Map()));
  let v = m.get(key);
  if (v === undefined) {
    v = make();
    if (m.size >= max) m.delete(m.keys().next().value!);
  } else m.delete(key);
  m.set(key, v);
  return v;
}

/** Les champs d'une tribu tels qu'ils sont défrichés aujourd'hui. */
export function fieldPlan(t: Farmer, tribes: TribeView[], waters: Waterways): FieldPlan {
  const cells = (t.tilled * LAND_PER_UNIT) / (G * G);
  if (cells < 1) return EMPTY;
  // La surface avance par paliers de 5 %, pour ne pas tout retracer sans cesse.
  const step = Math.max(0, Math.round(Math.log(cells / 8) / Math.log(1.05)));
  const W = waters.world.width;
  const near: TribeView[] = [], linked: TribeView[] = [];
  for (const o of tribes) {
    if (o.id === t.id || o.population <= 0) continue;
    let dx = Math.abs(o.campX - t.campX);
    dx = Math.min(dx, W - dx);
    if (dx < 2 * N * G && Math.abs(o.campY - t.campY) < 2 * N * G) near.push(o);
    if (o.realm.roads.some(([id]) => id === t.id) || t.realm.roads.some(([id]) => id === o.id)) linked.push(o);
  }
  const place = (o: Farmer) => `${o.campX},${o.campY}`;
  const land = `${place(t)}/${t.culture.tradition}`;
  const key = `${land}/${t.village}/${t.reach.toFixed(2)}/${step}/${near.map(place).join()}/${linked.map((o) => place(o) + o.reach.toFixed(1)).join()}`;
  return remember(plans, waters, key, 120, () => {
    const country = remember(countries, waters, land, 40, () => survey(t.campX, t.campY, t.culture.tradition, waters));
    return layOut(t, tribes, near, linked, country, Math.round(8 * 1.05 ** step), key, W);
  });
}

function layOut(t: Farmer, tribes: TribeView[], near: TribeView[], linked: TribeView[], country: Country, cells: number, key: string, W: number): FieldPlan {
  const { plot, order, effort, angle } = country;
  const wrap = (x: number) => x - Math.round(x / W) * W;
  // Ce que le village, les routes et les voisins gardent pour eux.
  const taken = new Uint8Array(S * S);
  const homeR = t.reach + 0.05;
  const me = tribes[t.id];
  for (const o of linked) {
    const path = roadPath(...((t.id < o.id ? [me, o] : [o, me]) as [TribeView, TribeView]), W);
    for (const [x, y] of path) {
      const c = cellOf(wrap(x - t.campX), y - t.campY);
      if (c < 0) continue;
      taken[c] = 1;
      for (const [dx, dy] of STEPS) {
        const n = cellOf(cellX(c) + dx * G, cellY(c) + dy * G);
        if (n >= 0) taken[n] = 1;
      }
    }
  }
  const free = (c: number) => {
    const x = cellX(c), y = cellY(c);
    if (taken[c] || Math.hypot(x, y / FLAT) < homeR) return false;
    // La place devant la porte.
    if (Math.abs(x) < 0.17 && y > 0 && y < t.reach * FLAT + 0.28) return false;
    return near.every((o) => Math.hypot(x, y) + 0.03 < Math.hypot(x - wrap(o.campX - t.campX), y - (o.campY - t.campY)));
  };
  const chosen = new Map<number, number[]>();
  let n = 0;
  for (const c of order) {
    if (n >= cells) break;
    if (!free(c)) continue;
    const k = plot[c], list = chosen.get(k);
    if (list) list.push(c);
    else chosen.set(k, [c]);
    n++;
  }
  const plots: Plot[] = [], used = new Uint8Array(S * S), targets: [number, number][] = [];
  let before = 0;
  for (const [k, list] of chosen) {
    const from = before / Math.max(1, n);
    before += list.length;
    // Un coin de terre trop petit ne se voit pas encore.
    if (list.length < 6 && chosen.size > 1) continue;
    for (const c of list) used[c] = 1;
    plots.push(shape(list, angle[k], from, hash(k, 9)));
    targets.push([k, list.length]);
  }
  return { key, plots, lanes: tracks(t, targets, chosen, used, effort) };
}

/** Une parcelle, de ses petites cases à ses bords adoucis, ses sillons et ses plantes. */
function shape(cells: number[], angle: number, from: number, tone: number): Plot {
  const inside = new Set(cells), V = S + 1;
  const index = new Map<number, number>(), pos: number[] = [], quads: number[] = [];
  const vert = (i: number, j: number) => {
    const key = j * V + i;
    let v = index.get(key);
    if (v === undefined) {
      index.set(key, (v = pos.length / 2));
      pos.push((i - N - 0.5) * G, (j - N - 0.5) * G);
    }
    return v;
  };
  // Bord : les arêtes qui n'ont la parcelle que d'un côté, toujours parcourues dans le même sens.
  const next = new Map<number, number[]>();
  const edge = (a: number, b: number) => void (next.get(a)?.push(b) ?? next.set(a, [b]));
  for (const c of cells) {
    const i = c % S, j = (c / S) | 0;
    const a = vert(i, j), b = vert(i + 1, j), d = vert(i + 1, j + 1), e = vert(i, j + 1);
    quads.push(a, b, d, e);
    if (!inside.has(c - S)) edge(a, b);
    if (i === S - 1 || !inside.has(c + 1)) edge(b, d);
    if (!inside.has(c + S)) edge(d, e);
    if (i === 0 || !inside.has(c - 1)) edge(e, a);
  }
  const rings: number[][] = [];
  for (const start of next.keys())
    while (next.get(start)?.length) {
      const ring: number[] = [];
      for (let v = start; ; ) {
        ring.push(v);
        const w = next.get(v)?.pop();
        if (w === undefined || w === start) break;
        v = w;
      }
      if (ring.length > 3) rings.push(ring);
    }
  // Chaque point du bord glisse vers le milieu de ses voisins : plus d'escaliers.
  for (let round = 0; round < 5; round++)
    for (const ring of rings) {
      const old = ring.map((v) => [pos[v * 2], pos[v * 2 + 1]]);
      ring.forEach((v, k) => {
        const p = old[(k + ring.length - 1) % ring.length], q = old[(k + 1) % ring.length];
        pos[v * 2] = (old[k][0] * 2 + p[0] + q[0]) / 4;
        pos[v * 2 + 1] = (old[k][1] * 2 + p[1] + q[1]) / 4;
      });
    }
  const loops = rings.map((ring) => Float32Array.from(ring.flatMap((v) => [pos[v * 2], pos[v * 2 + 1]])));
  // Les rangs, dans la longueur de la parcelle.
  const ca = Math.cos(angle), sa = Math.sin(angle), ROW = 0.036, GAP = 0.03;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const c of cells) {
    const u = cellX(c) * ca + cellY(c) * sa, v = -cellX(c) * sa + cellY(c) * ca;
    (u0 = Math.min(u0, u)), (u1 = Math.max(u1, u)), (v0 = Math.min(v0, v)), (v1 = Math.max(v1, v));
  }
  const plants: number[] = [], furrows: number[] = [];
  for (let r = Math.floor((v0 - G) / ROW); r * ROW <= v1 + G; r++) {
    let run: [number, number] | null = null, last: [number, number] = [0, 0];
    for (let k = Math.floor((u0 - G) / GAP); k * GAP <= u1 + 2 * G; k++) {
      const u = (k + (hash(r, k) - 0.5) * 0.4) * GAP, v = r * ROW + 0.006 * Math.sin(k * 0.5 + tone * 9);
      const x = u * ca - v * sa, y = u * sa + v * ca;
      const c = cellOf(x, y);
      // Les bords adoucis rentrent un peu : on ne plante pas dans les coins.
      const ok = c >= 0 && inside.has(c) && within(loops, x, y);
      if (ok) {
        plants.push(x, y);
        run ??= [x, y];
        last = [x, y];
      } else if (run) {
        furrows.push(...run, ...last);
        run = null;
      }
    }
  }
  return { angle, loops, verts: Float32Array.from(pos), quads, plants: Float32Array.from(plants), furrows: Float32Array.from(furrows), from, tone };
}

function within(loops: Float32Array[], x: number, y: number): boolean {
  let odd = false;
  for (const p of loops)
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) odd = !odd;
  return odd;
}

/** Les sentiers des champs : au plus court depuis la porte, par les lisières, sans traverser le village. */
function tracks(t: Farmer, targets: [number, number][], chosen: Map<number, number[]>, used: Uint8Array, effort: Float32Array): Lane[] {
  const gateY = t.village ? t.reach * FLAT + 0.05 : 0.1;
  const gate = cellOf(0, gateY);
  if (gate < 0) return [];
  const { cost, from } = spread([gate], (c) => {
    if (t.village && Math.hypot(cellX(c), cellY(c) / FLAT) < t.reach + 0.03) return Infinity;
    return effort[c] + (used[c] ? 2.5 : 0);
  });
  const flow = new Map<number, number>(), ends: number[] = [];
  for (const [k, size] of targets) {
    let end = -1;
    for (const c of chosen.get(k)!) if (cost[c] < Infinity && (end < 0 || cost[c] < cost[end])) end = c;
    if (end < 0) continue;
    ends.push(end);
    for (let c = end; c >= 0; c = from[c]) flow.set(c, (flow.get(c) ?? 0) + size);
  }
  // On adoucit tout l'arbre d'un coup, pour que les sentiers se rejoignent bien.
  const pos = new Map<number, [number, number]>([...flow.keys()].map((c) => [c, [cellX(c), cellY(c)]]));
  const child = new Map<number, number>();
  for (const [c, f] of flow) if (from[c] >= 0 && f > (flow.get(child.get(from[c]) ?? -1) ?? 0)) child.set(from[c], c);
  for (let round = 0; round < 3; round++)
    for (const [c, p] of pos) {
      const a = pos.get(from[c]), b = pos.get(child.get(c) ?? -1);
      if (a && b) (p[0] = (p[0] * 2 + a[0] + b[0]) / 4), (p[1] = (p[1] * 2 + a[1] + b[1]) / 4);
    }
  const lanes: Lane[] = [], done = new Set<number>();
  ends.sort((a, b) => cost[b] - cost[a]);
  for (const end of ends) {
    if (done.has(end)) continue;
    const pts: [number, number][] = [], w: number[] = [];
    for (let c = end; c >= 0; c = from[c]) {
      pts.push(pos.get(c)!);
      w.push(Math.min(0.05, 0.009 + 0.0016 * Math.sqrt(flow.get(c)!)));
      if (done.has(c)) break;
      done.add(c);
    }
    if (pts.length > 1) lanes.push({ pts, w });
  }
  return lanes;
}

/** Une parcelle est-elle semée en ce moment ? (Les premières défrichées le sont d'abord.) */
export const isSown = (t: Pick<TribeView, 'field' | 'tilled'>, plot: Plot) => t.field > 0.01 && plot.from < t.field / Math.max(0.01, t.tilled);

/** Couleur d'une parcelle vue de loin : terre nue, puis verte, puis dorée ; en chaume quand elle attend. */
export function plotColor(plot: Plot, sown: boolean, crop: number): [number, number, number] {
  const d = (plot.tone - 0.5) * 22;
  if (!sown) return [140 + d, 122 + d, 78 + d * 0.6];
  const g = Math.min(1, crop * 1.6), ripe = Math.max(0, Math.min(1, (crop - 0.55) / 0.4));
  const mix = (a: number, b: number, c: number) => a + (b - a) * g + (c - b) * ripe * g;
  return [mix(112, 104, 208) + d, mix(82, 138, 174) + d, mix(52, 62, 76) + d * 0.5];
}

