import { SHOPS, type Shop } from '../society/workshops';
import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Tradition } from '../society/culture';
import { PER_HOME, farmHomes, farmRadius } from '../society/homes';
import { Biome } from '../world/biomes';
import type { Waterways } from '../world/waterways';
import { tileIndex } from '../world/world';
import { roadPath } from '../world/roads';
import { yardOf } from '../modern/edifices';
import { NO_MILL } from '../society/mills';
import type { Monument } from '../society/monuments';
import { NO_WATER } from '../society/water';
import { direct } from '../world/network';
import { netView, quarterOf } from './ages';
import { avenues, type Avenues } from './avenues';
import { HAMLET_RADIUS, farmPlan } from './hamlets';
import { FLAT, outerHomes, villagePlan, type Lane } from './village';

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
export const LAND_PER_UNIT = 0.007;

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
/**
 * Ce qu'on bâtit hors les murs, d'après ce que l'on sait des villages anciens :
 * - les paysans vivent près de leurs champs (Thucydide, II, 14 et 16 : la plupart des Athéniens habitaient la campagne) ;
 * - la forge, à cause du feu et de la fumée, est à la lisière, au bord du chemin où passent les clients ;
 * - la tannerie, qui sent mauvais et demande beaucoup d'eau, est loin des maisons et au bord de la rivière :
 *   c'est là que l'on travaille le cuir des vêtements et des chaussures ;
 * - le four du potier est lui aussi à l'écart, près de l'eau et de l'argile (le Céramique d'Athènes) ;
 * - le moulin à eau est là où la rivière le veut (sa place vient de society/mills.ts) ;
 * - la fonderie, qui peut tout brûler, est à l'opposé de la porte ; l'armurier et le tisserand sont près de leurs clients, le brasseur près de l'eau.
 *   Aucun atelier n'est là tant qu'on ne l'a pas bâti : voir society/workshops.ts ;
 * - les chasseurs s'installent plus loin, vers le gibier (choix du jeu).
 */
/** Au bord des rues d'une ville moderne, de simples maisons : 'etage' près du bourg, 'village' plus loin (voir lookNow dans ages.ts). */
export type OuterKind = 'etage' | 'village' | 'ferme' | 'chasse' | 'forge' | 'potier' | 'tannerie' | 'tissage' | 'brasserie' | 'armurerie' | 'fonderie' | 'moulin' | 'vigne';
export interface Outlying {
  kind: OuterKind;
  x: number;
  y: number;
  rot: number;
  size: number;
  /** Le chantier d'un moulin ou d'un atelier, 0..1 (absent : c'est fini). */
  built?: number;
}

export interface FieldPlan {
  key: string;
  plots: Plot[];
  /** Fermes, maisons de chasseurs et ateliers hors les murs. */
  outskirts: Outlying[];
  /** Les sentiers qui mènent de la porte à chaque parcelle, plus larges là où ils en desservent plusieurs. */
  lanes: Lane[];
  /** Terre cultivée qui n'a pas trouvé place ici, dans la même unité que Tribe.tilled. */
  short: number;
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
  /** Où l'on peut bâtir hors du village, dans l'ordre où l'on s'y installe. */
  sites: (Outlying & { river: number })[];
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

function survey(campX: number, campY: number, tradition: Tradition, waters: Waterways, broad: number): Country {
  const effort = new Float32Array(S * S), arable = new Uint8Array(S * S), sand = new Uint8Array(S * S);
  const slope = (x: number, y: number): [number, number] => {
    const e = 0.15;
    return [(waters.elevationAt(x + e, y) - waters.elevationAt(x - e, y)) / (2 * e), (waters.elevationAt(x, y + e) - waters.elevationAt(x, y - e)) / (2 * e)];
  };
  const river = new Float32Array(S * S);
  for (let c = 0; c < S * S; c++) {
    const x = campX + cellX(c), y = campY + cellY(c);
    const r = (river[c] = waters.riverDistance(x, y)), lake = waters.lakeDistance(x, y);
    const steep = Math.hypot(...slope(x, y));
    // Une rivière se passe à gué, avec peine ; ni la mer ni un lac. Une plaine basse se cultive, mais pas le bord de la grève.
    const up = waters.elevationAt(x, y);
    if (up < 1 || (up < 12 && up < 0.3 * steep) || lake < 0.02) effort[c] = Infinity;
    else effort[c] = (r < 0.01 ? 7 : r < 0.3 ? 0.65 : 1) + steep / 500 + 0.8 * (1 - waters.fertility(x, y));
    // Le sable de la côte ne se laboure qu'en dernier, faute de mieux.
    sand[c] = waters.world.biome[tileIndex(waters.world, x, y)] === Biome.Beach ? 1 : 0;
    arable[c] = effort[c] < Infinity && r > 0.03 && lake > 0.04 && steep < 1600 ? 1 : 0;
  }
  const { cost } = spread([cellOf(0, 0)], (c) => effort[c]);

  // Les parcelles : chacune autour d'un point semé au hasard, étirée selon le terrain.
  const long = HABIT[tradition][0], gap = HABIT[tradition][1] * broad, seed = Math.round(campX * 91) * 1009 + Math.round(campY * 91);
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
  // Au loin, les champs s'arrêtent où ils peuvent, pas au bord d'un carré : ni coins, ni parcelles coupées net.
  const far = new Set<number>(), R = N * G;
  for (let k = 0; k < px.length; k++) if (Math.abs(px[k] / R) ** 3 + Math.abs(py[k] / R) ** 3 > 0.55 + 0.35 * rnd(k, 7)) far.add(k);
  for (let k = 0; k < S; k++) for (const c of [k, S * (S - 1) + k, S * k, S * k + S - 1]) far.add(plot[c]);
  const start = new Map<number, number>(), size = new Map<number, number>();
  for (let c = 0; c < S * S; c++)
    if (far.has(plot[c])) plot[c] = -1;
    else if (plot[c] >= 0) {
      start.set(plot[c], Math.min(start.get(plot[c]) ?? Infinity, cost[c]));
      size.set(plot[c], (size.get(plot[c]) ?? 0) + 1);
    }
  const rank = new Float32Array(S * S), order: number[] = [];
  for (let c = 0; c < S * S; c++) {
    const k = plot[c];
    if (k < 0) continue;
    if (size.get(k)! < 10) plot[c] = -1;
    // On commence une parcelle par son bord le plus proche, et l'on en ouvre une autre avant de l'avoir finie.
    else (rank[c] = start.get(k)! + 0.45 * (cost[c] - start.get(k)!) + 3 * rnd(k, 6) + 60 * sand[c]), order.push(c);
  }
  return { plot, order: Int32Array.from(order.sort((a, b) => rank[a] - rank[b])), effort, angle, sites: sites(seed, cost, river, arable) };
}

/** Des endroits plats et au sec, éparpillés sans ordre dans la campagne. */
function sites(seed: number, cost: Float32Array, river: Float32Array, arable: Uint8Array): Country['sites'] {
  const out: (Country['sites'][number] & { rank: number })[] = [];
  for (let k = 0; k < 420; k++) {
    const rnd = (n: number) => hash(seed + k * 29, n);
    const r = 0.1 * Math.sqrt(k + 12) + (rnd(11) - 0.5) * 0.1, a = seed + k * 2.39996 + (rnd(12) - 0.5) * 0.4;
    const x = Math.cos(a) * r, y = Math.sin(a) * r, c = cellOf(x, y);
    // Toute la maison doit tenir sur un sol sec et peu pentu.
    if (c < 0 || river[c] < 0.08 || cost[c] === Infinity || [[0, 0], ...STEPS].some(([dx, dy]) => !arable[cellOf(x + dx * G, y + dy * G)])) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 0.17)) continue;
    // Un peu plus d'une sur quatre est à un chasseur, plus loin que les fermes. On se tourne vers le village, plus ou moins.
    const kind = rnd(13) < 0.28 ? 'chasse' : 'ferme';
    out.push({ kind, x, y, rot: Math.atan2(-x, -y) + (rnd(14) - 0.5) * 2, size: 0.88 + 0.24 * rnd(15), river: river[c], rank: cost[c] + 9 * rnd(16) + (kind === 'chasse' ? 6 : 0) });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

type Place = { x: number; y: number };
/** Un monument ou un bâtiment, et la place qu'il prend. */
type Kept = Place & { r: number };
type Standing = Pick<Monument, 'x' | 'y' | 'kind' | 'works'>;
/** Les ateliers que l'on voit, et où en est leur chantier. */
type Crafts = Map<Shop, number>;
type Farmer = Pick<TribeView, 'id' | 'modern' | 'population' | 'village' | 'culture' | 'campX' | 'campY' | 'tilled' | 'reach' | 'realm' | 'homes' | 'farms' | 'hamlets' | 'shops' | 'mill' | 'table' | 'ageRank'> & { sea?: TribeView['sea'] };
/** Un voisin qui cultive aussi : sa place depuis ici, et jusqu'où va notre part du chemin qui nous sépare (1 : la moitié). */
type Neighbour = Place & { k: number; r: number };

const countries = new WeakMap<Waterways, Map<string, Country>>();
const plans = new WeakMap<Waterways, Map<string, FieldPlan>>();
const EMPTY: FieldPlan = { key: '', plots: [], outskirts: [], lanes: [], short: 0 };
/** Le dernier plan montré de chaque ferme, en attendant le suivant. */
const shown = new WeakMap<Waterways, Map<string, FieldPlan>>();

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

/** Ce qu'on voit du chantier d'un moulin, par paliers : couvert dès 0,7, le reste est du travail à l'intérieur. */
const millStage = (built: number) => (built >= 0.7 ? 1 : Math.ceil(built * 10) / 7);

/** Un atelier n'a son toit et son feu que le jour où il sert. */
const shopStage = (built: number) => (built >= 1 ? 1 : Math.ceil(built * 6) / 7);

/** Part des champs de la tribu qui entoure ses fermes lointaines. */
const rural = (t: Farmer) => Math.min(0.7, (farmHomes(t) * PER_HOME) / Math.max(1, t.population));

/** Au milieu de terres neuves, une famille cultive bien plus que pour elle : le reste part au village (voir farmMouths). */
const SPARE = 2;

/** Quand des machines retournent la terre, on arrache les haies et l'on réunit les parcelles. */
const MACHINES = 13, BROAD = 1.6;

/**
 * Une ferme lointaine (ou un petit village) vue comme un tout petit camp de la même tribu : ses champs suivent alors le terrain, comme ceux du bourg.
 * Ce que le bourg n'a pas la place de cultiver autour de lui, entre la mer, les usines et les voisins, l'est ici.
 */
export function farmstead(t: TribeView, k: number, tribes: TribeView[], waters: Waterways, monuments: Standing[] = []): TribeView {
  const f = t.farms[k], share = (rural(t) * f.homes) / farmHomes(t), weight = (o: { homes: number }) => Math.sqrt(o.homes);
  const more = (fieldPlan(t, tribes, waters, monuments).short * weight(f)) / t.farms.reduce((s, o) => s + weight(o), 0);
  const tilled = t.tilled * share * SPARE + more;
  return { ...t, id: -1 - t.id * 1000 - k, campX: f.x, campY: f.y, village: false, population: Math.max(1, f.homes * PER_HOME), homes: 0, farms: [], hamlets: [], mill: NO_MILL, water: NO_WATER, reach: farmPlan(t, f, waters).yard, tilled, field: (t.field * tilled) / Math.max(0.01, t.tilled), realm: { ...t.realm, roads: [] } };
}

/** Une ville laboure plus loin qu'un hameau : la frontière entre leurs champs penche d'autant, par paliers. */
const lean = (mine: number, theirs: number) => {
  const l = 0.8 * Math.log2(Math.max(1, mine) / Math.max(1, theirs));
  return 2 ** (Math.sign(l) * Math.min(5, Math.round(Math.abs(l))) * 0.25);
};

/** Les tours et les mines, où l'on ne laboure pas non plus. Ceux qui dessinent les posent ici, une fois par image. */
let bare: readonly { x: number; y: number; r: number }[] = [];
export const keepBare = (list: typeof bare): void => void (bare = list);

/** Pas de nouveau plan de champs avant cette heure ; `patience.late` : des champs attendent encore leur tour. */
let rest = 0;
export const patience = { late: false };

const asked = new WeakMap<TribeView[], Map<number, FieldPlan>>(), farmsites = new WeakMap<TribeView[], Map<number, TribeView>>();
/**
 * Les champs à montrer, pour ce qui dessine : cherchés une seule fois par état du monde, et sans jamais figer l'image.
 * (La simulation, elle, appelle fieldPlan : ses tribus changent sans changer de tableau.)
 */
export function fieldsNow(t: Farmer, tribes: TribeView[], waters: Waterways, monuments: Standing[] = []): FieldPlan {
  let now = asked.get(tribes);
  if (!now) asked.set(tribes, (now = new Map()));
  const old = now.get(t.id);
  if (old) return old;
  const { late } = patience;
  patience.late = false;
  const plan = fieldPlan(t, tribes, waters, monuments, true);
  // (Un plan d'hier, montré en attendant : on redemandera à l'image suivante.)
  if (!patience.late) now.set(t.id, plan);
  patience.late ||= late;
  return plan;
}
/** Une ferme à montrer, cherchée elle aussi une seule fois par état du monde. */
export function farmsteadNow(t: TribeView, k: number, tribes: TribeView[], waters: Waterways, monuments: Standing[] = []): TribeView {
  let now = farmsites.get(tribes);
  if (!now) farmsites.set(tribes, (now = new Map()));
  const id = t.id * 1000 + k;
  let site = now.get(id);
  if (!site) now.set(id, (site = farmstead(t, k, tribes, waters, monuments)));
  return site;
}

/**
 * Les champs d'une tribu tels qu'ils sont défrichés aujourd'hui.
 * `patient` : on trace les champs un plan après l'autre, sans figer l'image (des dizaines de fermes à l'écran, une ville qui grandit en accéléré).
 */
export function fieldPlan(t: Farmer, tribes: TribeView[], waters: Waterways, monuments: Standing[] = [], patient = false): FieldPlan {
  // Les paysans qui vivent au loin ont leurs propres champs, là-bas.
  const cells = (t.tilled * (1 - rural(t)) * LAND_PER_UNIT) / (G * G);
  const outer = outerHomes(t);
  const mill = t.mill.built > 0.02 ? t.mill : null;
  if (cells < 1 && !outer && !mill) return EMPTY;
  // Ce qui est bâti, et ce qui est en chantier ; un atelier qui a sa place dans la ville n'a ni cour ni sentier dehors.
  const inTown = outer ? villagePlan(t, waters).town?.shops : undefined;
  const crafts: Crafts = outer ? new Map(SHOPS.filter((k) => t.shops.built[k] > 0.02 && !inTown?.[k]).map((k) => [k, shopStage(t.shops.built[k])])) : new Map();
  // La surface avance par paliers de 5 %, pour ne pas tout retracer sans cesse.
  const step = cells < 1 ? -1 : Math.max(0, Math.round(Math.log(cells / 8) / Math.log(1.05)));
  const W = waters.world.width;
  const near: Neighbour[] = [], linked: TribeView[] = [];
  const wrap = (x: number) => x - Math.round(x / W) * W;
  const beside = (x: number, y: number, people: number, r: number) => {
    const dx = wrap(x - t.campX), dy = y - t.campY;
    if (Math.abs(dx) < 2 * N * G && Math.abs(dy) < 2 * N * G && Math.hypot(dx, dy) > 0.01) near.push({ x: dx, y: dy, k: lean(t.population, people), r });
  };
  for (const o of tribes) {
    if (o.population <= 0) continue;
    beside(o.campX, o.campY, o.population, o.reach + 0.08);
    for (const f of o.farms) beside(f.x, f.y, f.homes * PER_HOME, farmRadius(f));
    for (const h of o.hamlets) beside(h.x, h.y, 9, HAMLET_RADIUS + 0.03);
    if (o.id === t.id) continue;
    if ((o.realm.roads.some(([id]) => id === t.id) || t.realm.roads.some(([id]) => id === o.id)) && (t.id < 0 || direct(netView(tribes, W), t.id, o.id))) linked.push(o);
  }
  // La route de l'avant-port traverse aussi les champs.
  if (t.id >= 0 && t.sea?.out && t.sea.out.built > 0.2 && tribes[t.id]) linked.push(quarterOf(tribes[t.id]));
  // On ne laboure pas au pied d'un monument, même en ruine.
  const kept: Kept[] = monuments.map((m) => ({ x: m.x - t.campX - Math.round((m.x - t.campX) / W) * W, y: m.y - t.campY, r: m.works ? yardOf(m) + 0.04 : Math.max(0.27, yardOf(m) + 0.05) })).filter((m) => Math.hypot(m.x, m.y) < 2 * N * G);
  for (const o of bare) if (Math.abs(wrap(o.x - t.campX)) < 2 * N * G && Math.abs(o.y - t.campY) < 2 * N * G) kept.push({ x: wrap(o.x - t.campX), y: o.y - t.campY, r: o.r });
  if (mill) kept.push({ x: mill.x, y: mill.y, r: 0.27 });
  // Ni au milieu d'une rue.
  const towns: [number, number, Avenues, boolean][] = [];
  for (const o of tribes) {
    if (o.population <= 0 || (o.id !== t.id && o.modern.era < 11)) continue;
    const dx = wrap(o.campX - t.campX), dy = o.campY - t.campY;
    if (Math.abs(dx) > 3 * N * G || Math.abs(dy) > 3 * N * G) continue;
    const plan = avenues(o, tribes, monuments as Monument[], waters);
    if (plan.lanes.length) towns.push([dx, dy, plan, o.id === t.id]);
  }
  const place = (o: { campX: number; campY: number }) => `${o.campX},${o.campY}`;
  const broad = t.ageRank >= MACHINES ? BROAD : 1, land = `${place(t)}/${t.culture.tradition}/${broad}`;
  const key = `${land}/${t.village}/${t.reach.toFixed(2)}/${step}/${outer}/${t.table.vines}/${[...crafts].join()}/${near.map((o) => `${o.x.toFixed(2)},${o.y.toFixed(2)},${o.k.toFixed(2)},${o.r.toFixed(1)}`).join()}/${linked.map((o) => place(o) + o.reach.toFixed(1)).join()}/${kept.map((m) => `${m.x.toFixed(2)},${m.y.toFixed(2)}`).join()}/${mill ? millStage(mill.built) : ''}/${towns.map((o) => o[2].serial).join()}`;
  if (patient && !plans.get(waters)?.has(key)) {
    const from = performance.now();
    // En attendant son tour, on garde les champs d'hier plutôt qu'une terre nue.
    let old = shown.get(waters);
    if (!old) shown.set(waters, (old = new Map()));
    if (from < rest && (t.id < 0 || old.has(land))) return (patience.late = true), old.get(land) ?? EMPTY;
    const plan = fieldPlan(t, tribes, waters, monuments), now = performance.now();
    rest = now + Math.max(60, 2 * (now - from));
    if (old.size > 300) old.clear();
    old.set(land, plan);
    return plan;
  }
  return remember(plans, waters, key, 260, () => {
    const country = remember(countries, waters, land, 90, () => survey(t.campX, t.campY, t.culture.tradition, waters, broad));
    return layOut(t, tribes, near, linked, country, step < 0 ? 0 : Math.round(8 * 1.05 ** step), outer, crafts, key, W, kept, towns, waters);
  });
}

function layOut(t: Farmer, tribes: TribeView[], near: Neighbour[], linked: TribeView[], country: Country, cells: number, outer: number, crafts: Crafts, key: string, W: number, kept: Kept[], towns: [number, number, Avenues, boolean][], waters: Waterways): FieldPlan {
  const { plot, order, effort, angle } = country;
  const wrap = (x: number) => x - Math.round(x / W) * W;
  // Ce que le village, les routes et les voisins gardent pour eux.
  const taken = new Uint8Array(S * S);
  const homeR = t.reach + 0.05;
  const me = tribes[t.id];
  for (const o of linked) {
    const path = roadPath(...((t.id < o.id ? [me, o] : [o, me]) as [TribeView, TribeView]), W, waters);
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
  const pave = (x: number, y: number, r: number) => {
    for (let i = -r; i <= r; i += G) for (let j = -r; j <= r; j += G) {
      const c = cellOf(x + i, y + j);
      if (c >= 0) taken[c] = 1;
    }
  };
  const streets: number[] = [];
  for (const [dx, dy, plan, mine] of towns)
    for (const { pts } of plan.lanes)
      for (const [x, y] of pts) {
        pave(x + dx, y + dy, G);
        if (mine && t.modern.era >= 11 && cellOf(x, y) >= 0) streets.push(cellOf(x, y));
      }
  // Dans une ville moderne, presque tout le monde habite au bord d'une rue : les faubourgs.
  const own = towns.find((o) => o[3])?.[2], along = own && t.modern.era >= 11 ? Math.min(outer - 3, own.sites.length) : 0, suburb: Outlying[] = [];
  if (own && along > 0) {
    // Là où un toit compte pour trois familles, on voit une rangée de trois maisons.
    const row = Math.max(1, Math.min(3, Math.round(t.population / Math.max(1, t.homes) / 5)));
    for (const s of own.sites.slice(0, along * row)) {
      const [spin, big] = [hash(Math.round(s.x * 50), Math.round(s.y * 50)), hash(Math.round(s.y * 50), Math.round(s.x * 50) + 9)];
      suburb.push({ kind: Math.hypot(s.x, s.y / FLAT) < t.reach + 0.5 + 0.8 * spin ? 'etage' : 'village', ...s, size: 0.8 + 0.18 * big });
      pave(s.x, s.y, G);
    }
    outer -= along;
  }
  const free = (c: number) => {
    const x = cellX(c), y = cellY(c);
    if (taken[c] || Math.hypot(x, y / FLAT) < homeR) return false;
    // La place devant la porte.
    if (Math.abs(x) < 0.17 && y > 0 && y < t.reach * FLAT + 0.28) return false;
    if (kept.some((m) => Math.hypot(x - m.x, y - m.y) < m.r)) return false;
    const d = Math.hypot(x, y) + 0.03;
    return near.every((o) => {
      const theirs = Math.hypot(x - o.x, y - o.y);
      return theirs > o.r && d < o.k * theirs;
    });
  };
  // On bâtit d'abord : les champs entourent les fermes.
  const outskirts = settle(t, country, outer, crafts, free);
  if (t.mill.built > 0.02) outskirts.push({ kind: 'moulin', x: t.mill.x, y: t.mill.y, rot: t.mill.rot, size: 1, built: millStage(t.mill.built) });
  const used = new Uint8Array(S * S);
  for (const o of outskirts)
    for (const [dx, dy] of [[0, 0], ...STEPS]) {
      const c = cellOf(o.x + dx * G, o.y + dy * G);
      if (c >= 0) (taken[c] = 1), (used[c] = 2);
    }
  const farmsteads = outskirts.length;
  outskirts.push(...suburb);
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
  const plots: Plot[] = [], targets: [number[], number][] = [];
  let before = 0;
  for (const [k, list] of chosen) {
    const from = before / Math.max(1, n);
    before += list.length;
    // Un coin de terre trop petit ne se voit pas encore.
    if (list.length < 6 && chosen.size > 1) continue;
    for (const c of list) used[c] = 1;
    plots.push(shape(list, angle[k], from, hash(k, 9)));
    targets.push([list, list.length]);
  }
  // Chaque maison isolée a son sentier, et une cour de terre battue.
  const yards: Lane[] = [];
  for (const o of outskirts.slice(0, farmsteads)) {
    const ux = Math.sin(o.rot), uy = Math.cos(o.rot), at = (d: number): [number, number] => [o.x + ux * d, o.y + uy * d];
    const door = cellOf(...at(0.09));
    if (door >= 0) targets.push([[door], 14]);
    yards.push({ pts: [at(-0.05), at(-0.01), at(0.05), at(0.09)], w: [0.05, 0.12, 0.1, 0.02] });
  }
  return { key, plots, outskirts, short: (Math.max(0, cells - n) * G * G) / LAND_PER_UNIT, lanes: [...tracks(t, targets, used, effort, streets), ...yards] };
}

/** Qui s'installe où, hors les murs. Les places des ateliers sont gardées d'avance : personne n'aura à déménager. */
function settle(t: Farmer, { sites }: Country, outer: number, crafts: Crafts, free: (c: number) => boolean): Outlying[] {
  if (!outer) return [];
  const edge = (x: number, y: number) => Math.hypot(x, y / FLAT) - t.reach;
  const room = (from: number, to: number) => sites.filter((s) => edge(s.x, s.y) > from && edge(s.x, s.y) < to && [[0, 0], ...STEPS].every(([dx, dy]) => free(cellOf(s.x + dx * G, s.y + dy * G))));
  const open = room(0.12, 1.1);
  // Une ville serrée entre la mer et ses monuments met ses ateliers un peu plus loin.
  if (open.length < 7 + t.table.vines) open.push(...room(1.1, 1.8));
  const take = (kind: Shop, score: (s: (typeof open)[number]) => number): Outlying[] => {
    let best = -1;
    open.forEach((s, k) => (best < 0 || score(s) < score(open[best])) && (best = k));
    if (best < 0) return [];
    const [{ x, y, rot }] = open.splice(best, 1);
    const built = crafts.get(kind);
    return built ? [{ kind, x, y, rot, size: 1, built }] : [];
  };
  const gate = t.reach * FLAT, water = (s: { river: number }) => Math.min(1.5, s.river);
  // La forge, au bord du chemin qui sort de la porte ; sa façade ouverte le regarde.
  const forge = take('forge', (s) => Math.hypot(Math.abs(s.x) - 0.27, s.y - gate - 0.12)).map((o) => ({ ...o, rot: Math.atan2(-o.x, 0.12) }));
  // La tannerie et le four, près de l'eau et de préférence loin de la porte.
  const wet = (s: (typeof open)[number]) => 2 * water(s) + 0.4 * edge(s.x, s.y) + 0.25 * (s.y / gate);
  const near = (s: (typeof open)[number]) => Math.hypot(s.x, s.y - gate), far = (s: (typeof open)[number]) => s.y / gate + 0.5 * Math.abs(edge(s.x, s.y) - 0.35);
  const out = [...forge, ...take('tannerie', wet), ...take('potier', wet), ...take('armurerie', near), ...take('tissage', near), ...take('brasserie', wet), ...take('fonderie', far)];
  // La vigne veut la pente et le sec, pas trop loin de la porte.
  const apart = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y) > 0.27;
  for (let n = 0; n < t.table.vines; n++) {
    const fit = open.filter((s) => out.every((o) => apart(o, s)));
    if (!fit.length) break;
    const s = fit.reduce((a, b) => (edge(b.x, b.y) - 0.5 * water(b) < edge(a.x, a.y) - 0.5 * water(a) ? b : a));
    open.splice(0, open.length, ...open.filter((o) => apart(o, s)));
    out.push({ kind: 'vigne', x: s.x, y: s.y, rot: s.rot, size: 1.5 });
  }
  // Trois fermes pour un chasseur.
  const farms = open.filter((s) => s.kind === 'ferme'), hunters = open.filter((s) => s.kind === 'chasse');
  for (let n = 0; n < outer; n++) {
    const next = n % 4 === 2 ? hunters.shift() ?? farms.shift() : farms.shift();
    if (next) out.push({ kind: next.kind, x: next.x, y: next.y, rot: next.rot, size: next.size });
  }
  return out;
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
function tracks(t: Farmer, targets: [number[], number][], used: Uint8Array, effort: Float32Array, streets: number[]): Lane[] {
  const gateY = t.village ? t.reach * FLAT + 0.05 : 0.1;
  const gate = cellOf(0, gateY);
  if (gate < 0) return [];
  // Dans une ville moderne, on part de la rue la plus proche.
  const { cost, from } = spread(streets.length ? streets : [gate], (c) => {
    if (t.village && Math.hypot(cellX(c), cellY(c) / FLAT) < t.reach + 0.03) return Infinity;
    return effort[c] + 2.5 * used[c];
  });
  const flow = new Map<number, number>(), ends: number[] = [];
  for (const [cells, size] of targets) {
    let end = -1;
    for (const c of cells) if (cost[c] < Infinity && (end < 0 || cost[c] < cost[end])) end = c;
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

