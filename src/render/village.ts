import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Tradition } from '../society/culture';
import { farmHomes } from '../society/homes';
import { NO_BLOCKS, type Block } from '../modern/blocks';
import type { Kind } from './buildings';
import { isTower } from './town-shapes';
import { townPlan, type TownPlan } from './townplan';
import type { Waterways } from '../world/waterways';

/**
 * Le plan d'un camp ou d'un village, en cases par rapport à son centre. Partagé par la carte 2D et la vue en relief.
 *
 * Un camp dispose ses huttes autour du feu. Un village suit la manière de son peuple : cours de famille, ruelles
 * courbes, blocs mitoyens… mais personne ne l'a dessiné d'avance : chacun bâtit où il peut, à sa taille, tourné
 * à peu près comme ses voisins. Chaque nouvelle maison prend la place suivante : les autres ne bougent pas.
 * Une partie des gens vit hors les murs, près de son travail : voir outskirts dans fields.ts.
 */

/** Le grenier, le puits, et le temple ou la maison du chef : une cour à l'est du feu. */
export const GRANARY: [number, number] = [0.19, 0.11];
export const WELL: [number, number] = [0.105, -0.035];
/** Les statues signées, autour de la place (voir society/patrons.ts). */
export const STATUES: [number, number][] = [[-0.11, 0.05], [0.1, 0.09], [0.04, -0.13]];
export const HALL: [number, number] = [0.24, -0.07];
/** Une ville moderne n'a plus de feu au milieu : une place pavée, et l'eau courante qu'on laisse couler pour le plaisir. */
export const hasSquare = (t: TribeView) => t.modern.era >= 11 && t.village;
export const SQUARE = 0.062;
/** Où l'on commande, et sa taille à plat puis en relief. Un temple reste un temple ; un palais devient un hôtel de ville. */
export const hallLook = (t: TribeView): [Kind, number, number] =>
  t.modern.era >= 12 ? ['mairie', 0.125, 0.135] : t.hallKind === 'temple' ? ['temple', 0.15, 0.16] : [t.better.manor ? 'logis' : 'palais', 0.15, 0.17];
/** Où l'on garde le grain. Depuis les tracteurs et les camions, des silos. */
export const granaryLook = (t: TribeView): [Kind, number, number] =>
  t.modern.era >= 13 ? ['cooperative', 0.105, 0.112] : t.better.barn ? ['grange', 0.12, 0.125] : ['grenier', 0.092, 0.1];

export interface Home {
  x: number;
  y: number;
  /** Côté de la porte, en radians (0 : vers le sud, π/2 : vers l'est). */
  rot: number;
  /** Une famille nombreuse ou aisée bâtit plus grand (1 : maison ordinaire). */
  size: number;
}
export interface VillagePlan {
  /** Les maisons du bourg lui-même, à l'intérieur du rempart. */
  homes: Home[];
  /** Où l'on bâtira la prochaine maison (null dans un camp). */
  next: Home | null;
  /** Rayon du village (d'est en ouest) : le rempart passe là, le champ commence juste après. */
  radius: number;
  /** Le rempart entier (voir wallSpots) : il s'interrompt là où passe une rivière. */
  wall: [number, number, number][];
  /** Rues et ruelles, de chez chacun jusqu'au feu et à la porte. */
  lanes: Lane[];
  /** La cour : le grenier, le puits et le temple (ou le palais), déplacés si la mer ou une rivière prend leur place. */
  granary: [number, number];
  well: [number, number];
  hall: [number, number];
  /** Vrai si l'on peut bâtir là (par rapport au centre, à `margin` près). */
  dry: Dry;
  /** Une ville renouvelée : sa place, ses rues et ses quartiers (voir townplan.ts). */
  town?: TownPlan;
}

/**
 * Une ville ou un village dessiné selon un vrai plan : une place, des rues, des quartiers. Un camp de passage garde ses huttes autour du feu.
 * Ne regarde que l'affichage : pour la simulation, qui passe la tribu elle-même (sans `ageRank`), rien ne change.
 */
export const renewed = (t: { village: boolean; ageRank?: number }): boolean => t.village && t.ageRank !== undefined;

/** Un chemin : ses points (en cases, par rapport au centre du camp) et sa largeur en chacun d'eux. */
export interface Lane {
  pts: [number, number][];
  w: number[];
}

/** Les villages sont un peu aplatis du nord au sud, comme leur rempart. */
export const FLAT = 0.86;
/** De la place, dans les murs, pour les maisons d'une cité de 2 000 habitants (il y en a d'autres dehors). */
const MAX_HOMES = 340;
/** Rayon d'un village ordinaire. */
const RADIUS = 0.4;

/** Vers le centre du village. */
const inward = (x: number, y: number) => Math.atan2(-x, -y);

/** Demi-largeur et demi-longueur au sol d'une maison de taille 1, toit compris, en cases. */
const FOOTPRINT: Record<Tradition, [number, number]> = {
  ronde: [0.049, 0.049],
  longue: [0.047, 0.062],
  terrasse: [0.046, 0.043],
  pilotis: [0.047, 0.052],
  feutre: [0.046, 0.046],
  tertre: [0.051, 0.055],
};

/** Vrai si deux maisons, chacune tournée à sa façon, se touchent ou laissent moins de `gap` entre elles. */
export function clash(a: Home, b: Home, tradition: Tradition, gap = 0): boolean {
  const [hw, hd] = FOOTPRINT[tradition], dx = b.x - a.x, dy = b.y - a.y;
  if (Math.hypot(dx, dy) > Math.hypot(hw, hd) * (a.size + b.size) + gap) return false;
  // Deux rectangles sont séparés s'ils le sont le long d'un de leurs côtés.
  for (const rot of [a.rot, a.rot + Math.PI / 2, b.rot, b.rot + Math.PI / 2]) {
    const ux = Math.sin(rot), uy = Math.cos(rot);
    const half = (h: Home) => h.size * (hd * Math.abs(Math.cos(h.rot - rot)) + hw * Math.abs(Math.sin(h.rot - rot)));
    if (Math.abs(dx * ux + dy * uy) >= half(a) + half(b) + gap) return false;
  }
  return true;
}

/** Places tenues prêtes : de quoi loger le plus grand village, même si une rivière en prend une partie. */
const SEATS = MAX_HOMES + 60;
/** L'angle d'or : des points qui s'écartent du centre en remplissant l'espace sans jamais s'aligner. */
const GOLDEN = 2.39996;

/**
 * Places d'un village, dans l'ordre où l'on y bâtit, du centre vers le dehors. `seed` est propre à chaque tribu :
 * deux villages du même peuple se ressemblent sans être pareils.
 */
function seats(tradition: Tradition, seed: number): Home[] {
  const out: Home[] = [], [hw, hd] = FOOTPRINT[tradition];
  let calls = 0;
  const rnd = () => hash(seed * 7919 + ++calls, 17);
  /** Entre -a et a. */
  const give = (a: number) => (rnd() * 2 - 1) * a;
  const free = (x: number, y: number) => {
    // Le feu, la cour du grenier et du temple, l'enclos des bêtes restent libres.
    if (Math.hypot(x, y) < 0.14) return false;
    if (x > 0.06 && x < 0.4 && y > -0.21 && y < 0.18) return false;
    if (x > -0.27 && x < 0.03 && y > 0.15 && y < 0.35) return false;
    // La grande rue, du feu à la porte du sud.
    return !(Math.abs(x) < 0.085 && y > 0);
  };
  // Les maisons déjà posées, rangées par carreaux plus larges que deux maisons : on ne regarde que les voisines.
  const GRID = 0.2, plots = new Map<number, Home[]>(), plot = (x: number, y: number) => Math.floor(x / GRID + 512) * 1024 + Math.floor(y / GRID + 512);
  const put = (x: number, y: number, rot: number, gap: number, size = 0.84 + 0.3 * rnd() ** 1.5) => {
    const h = { x, y, rot, size };
    if (!free(x, y)) return;
    const c = plot(x, y);
    for (let dx = -1024; dx <= 1024; dx += 1024) for (let dy = -1; dy <= 1; dy++) if (plots.get(c + dx + dy)?.some((o) => clash(o, h, tradition, gap))) return;
    out.push(h);
    const mine = plots.get(c);
    if (mine) mine.push(h);
    else plots.set(c, [h]);
  };
  /** Le k-ième endroit en s'éloignant du feu, un peu au hasard. */
  const spin = rnd() * 6.28;
  const spot = (k: number, apart: number): [number, number] => {
    const r = 0.15 + apart * 0.36 * (Math.sqrt(k + 1) - 1), a = spin + k * GOLDEN;
    return [Math.cos(a) * r + give(apart * 0.3), (Math.sin(a) * r + give(apart * 0.3)) * 0.92];
  };

  if (tradition === 'pilotis') {
    // Des ruelles qui serpentent, bordées de façades ; par endroits, un jardin au lieu d'une maison.
    const lean = give(0.6), bend = give(0.35), wave = 0.03 + 0.03 * rnd(), phase = rnd() * 6.28;
    const rows = [-1.27, -1.13, -0.99, -0.86, -0.715, -0.585, -0.44, -0.31, -0.165, 0, 0.15, 0.31, 0.44, 0.585, 0.715, 0.86, 0.99, 1.13, 1.27];
    const all: Home[] = [];
    rows.forEach((row, r) => {
      for (let u = -1.4 + rnd() * 0.1; u < 1.4; u += 0.112 + 0.03 * rnd()) {
        if (rnd() < 0.1) continue;
        const v = row + bend * u * u * 0.5 + wave * Math.sin(u * 5 + phase + row * 2) + give(0.012), slope = bend * u + wave * 5 * Math.cos(u * 5 + phase + row * 2);
        const x = u * Math.cos(lean) - v * Math.sin(lean), y = u * Math.sin(lean) + v * Math.cos(lean);
        all.push({ x, y, rot: (r % 2 ? 0 : Math.PI) - lean - Math.atan(slope) + give(0.14), size: 0.84 + 0.28 * rnd() ** 1.5 });
      }
    });
    all.sort((a, b) => Math.hypot(a.x, a.y / FLAT) - Math.hypot(b.x, b.y / FLAT));
    for (const h of all) put(h.x, h.y, h.rot, 0.006, h.size);
  } else if (tradition === 'longue') {
    // Chaque longue maison a sa cour. Elles ont presque la même orientation, mais chaque génération la reproduit à l'œil
    // et dévie un peu vers la gauche, comme on l'a mesuré dans les villages néolithiques d'Europe centrale.
    const lean = rnd() * Math.PI;
    for (let k = 0; k < 4200 && out.length < SEATS; k++) put(...spot(k, 0.135), lean + Math.min(0.5, out.length * 0.005) + give(0.13) + (rnd() < 0.5 ? Math.PI : 0), 0.018);
  } else if (tradition === 'feutre') {
    // Les tentes s'éparpillent ; toutes tournent le dos au vent du nord, chacune à peu près.
    for (let k = 0; k < 4200 && out.length < SEATS; k++) put(...spot(k, 0.12), 0.35 + give(0.45), 0.014);
  } else if (tradition === 'terrasse') {
    // Des pâtés de maisons mitoyennes, chacun posé de travers par rapport au suivant, avec des ruelles tordues.
    const lean = give(0.5);
    for (let k = 0; k < 500 && out.length < SEATS; k++) {
      const [cx, cy] = spot(k, 0.235), a = lean + give(0.38), wide = rnd() < 0.55 ? 3 : 2;
      for (let j = 0; j < 2; j++) {
        let u = -wide * 0.046 + give(0.03);
        for (let i = 0; i < wide; i++) {
          const size = 0.82 + 0.28 * rnd(), v = (j ? 1 : -1) * (hd * size + 0.001);
          u += hw * size;
          if (rnd() > 0.08) put(cx + u * Math.cos(a) + v * Math.sin(a), cy - u * Math.sin(a) + v * Math.cos(a), a + (j ? 0 : Math.PI), 0, size);
          u += hw * size + 0.001;
        }
      }
    }
  } else if (tradition === 'ronde') {
    // Des enclos de famille : quelques cases rondes autour d'une cour, les portes vers la cour.
    for (let k = 0; k < 900 && out.length < SEATS; k++) {
      const [cx, cy] = spot(k, 0.23), n = 3 + Math.floor(rnd() * 3.5), r = 0.07 + n * 0.009, start = rnd() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = start + (i / n) * 6.28 + give(0.2), d = r + give(0.012);
        put(cx + Math.cos(a) * d, cy + Math.sin(a) * d, Math.atan2(-Math.cos(a), -Math.sin(a)) + give(0.35), 0.006);
      }
    }
  } else {
    // Des hameaux serrés : on se colle au voisin pour avoir chaud, la porte à l'abri du vent.
    const lee = rnd() * 6.28;
    for (let k = 0; k < 900 && out.length < SEATS; k++) {
      const [cx, cy] = spot(k, 0.21), n = 2 + Math.floor(rnd() * 3), a = lee + give(0.6), turn = rnd() * 6.28;
      for (let i = 0; i < n; i++) put(cx + Math.cos(turn + i * 2.2) * 0.07 * Math.min(1, i + 0.4), cy + Math.sin(turn + i * 2.2) * 0.07 * Math.min(1, i + 0.4), a + give(0.3) + (rnd() < 0.25 ? Math.PI / 2 : 0), 0.008);
    }
  }
  // Les derniers venus se glissent où il reste de la place entre les cours.
  if (tradition === 'ronde' || tradition === 'tertre') {
    const edge = out.reduce((m, h) => Math.max(m, Math.hypot(h.x, h.y)), 0);
    for (let k = 0; k < 1500; k++) {
      const [x, y] = spot(k, 0.11);
      if (Math.hypot(x, y) < edge) put(x, y, inward(x, y) + give(0.9), 0.012, 0.8 + 0.15 * rnd());
    }
  }
  const far = (h: Home) => Math.hypot(h.x, h.y / FLAT);
  return out.sort((a, b) => far(a) - far(b));
}
const places = new Map<string, Home[]>();

/** Combien de maisons la tribu a au village et tout près ; les autres sont dans ses fermes (voir society/homes.ts et farms.ts). */
const homesOf = (t: Pick<Plannable, 'homes' | 'farms'>) => Math.max(0, Math.floor(t.homes + 1e-6) - farmHomes(t));
/** Celles qui sont hors les murs, près des champs et des bois : personne dans un hameau, plus d'une sur quatre dans un bourg. */
export const outerHomes = (t: Plannable) => (t.village ? Math.min(60, Math.max(0, Math.floor((homesOf(t) - 8) * 0.3))) : 0);

type Plannable = Pick<TribeView, 'id' | 'homes' | 'farms' | 'village' | 'culture' | 'campX' | 'campY'> & { blocks?: Block[] };
/** Vrai si un point, donné par rapport au centre du camp, est au sec. */
export type Dry = (x: number, y: number, margin: number) => boolean;

const plans = new WeakMap<Waterways, Map<string, VillagePlan>>();
/** Les plans des villes renouvelées, gardés tant que l'ancien plan, le port et le terrain n'ont pas changé. */
const renewals = new WeakMap<VillagePlan, { port: boolean; city: boolean; open: boolean; plan: VillagePlan }>();
export function villagePlan(t: Plannable & { ageRank?: number; city?: string; reach?: number; sea?: { port: number; harbour: number }; modern?: { era?: number; stock?: unknown }; wall?: number }, waters: Waterways): VillagePlan {
  const old = seatPlan(t, waters);
  if (!renewed(t) || t.reach === undefined) return old;
  // `open` : plus de rempart, les rues vont jusqu'au boulevard.
  const port = (t.sea?.port ?? 0) >= 0.1, city = !!t.city, open = (t.modern?.era ?? 0) >= 11 && (t.wall ?? 0) < 0.1, known = renewals.get(old);
  if (known && known.port === port && known.city === city && known.open === open) return known.plan;
  const plan = townPlan({ ...t, reach: t.reach, open }, old, waters);
  renewals.set(old, { port, city, open, plan });
  return plan;
}

/** Le rayon des villages déjà mesurés (voir villageRadius). */
const rings = new WeakMap<Waterways, Map<string, number>>();
const planKey = (t: Plannable) => `${t.village ? t.culture.tradition : ''}/${t.id}/${homesOf(t) - outerHomes(t)}/${t.campX},${t.campY}${t.blocks?.length ? `/${t.blocks.map((b) => `${b[0]},${b[1]}`).join()}` : ''}`;
function memo<T>(cache: WeakMap<Waterways, Map<string, T>>, waters: Waterways, t: Plannable, make: () => T): T {
  const key = planKey(t);
  let known = cache.get(waters);
  if (!known || known.size > 400) cache.set(waters, (known = new Map()));
  let found = known.get(key);
  if (found === undefined) known.set(key, (found = make()));
  return found;
}

/** Les maisons du village, sa prochaine place à bâtir, et le rayon qu'il occupe. */
function seated(t: Plannable, waters: Waterways) {
  const n = homesOf(t) - outerHomes(t), blocks = t.blocks ?? NO_BLOCKS;
  // Ni dans la mer, ni dans la rivière, ni dans la cour d'une usine.
  const dry: Dry = (x, y, margin) => !waters.afloat(t.campX + x, t.campY + y, margin) && !blocks.some(([bx, by, r]) => Math.hypot(x - bx, y - by) < r + margin * 0.8);
  const all = t.village ? village(t.culture.tradition, t.id, n + 1, dry) : camp(t.id, n, dry);
  const homes = all.slice(0, n), next = (t.village && all[n]) || null;
  const reach = t.village ? homes.reduce((m, h) => Math.max(m, Math.hypot(h.x, h.y / FLAT)), 0) : 0;
  return { homes, next, radius: Math.max(RADIUS, reach + 0.075), dry };
}

/** Le plan de base : celui que la simulation connaît, et d'où part celui des villes renouvelées. */
function seatPlan(t: Plannable, waters: Waterways): VillagePlan {
  return memo(plans, waters, t, () => {
    const { homes, next, radius, dry } = seated(t, waters);
    return { homes, next, radius, wall: wallSpots(1, radius, t.id + 1).filter(([x, y]) => dry(x, y, 0.015)), lanes: t.village ? streets(homes, radius, FOOTPRINT[t.culture.tradition][1]) : [], ...court(homes, dry), dry };
  });
}
/** Seulement le rayon : la simulation n'a besoin que de lui, et tracer les rues d'une ville prend cent fois plus de temps. */
export const villageRadius = (t: Plannable, waters: Waterways): number => memo(rings, waters, t, () => seated(t, waters).radius);

/** Chaque bâtiment de la cour à sa place, ou à la plus proche qui soit au sec et libre. */
function court(homes: Home[], dry: Dry): Pick<VillagePlan, 'granary' | 'well' | 'hall'> {
  const put: [number, number, number][] = [];
  const place = ([x, y]: [number, number], r: number): [number, number] => {
    const free = (u: number, v: number) => dry(u, v, r) && Math.hypot(u, v) > r + 0.05 && put.every(([a, b, q]) => Math.hypot(a - u, b - v) > q + r) && homes.every((h) => Math.hypot(h.x - u, h.y - v) > r + 0.05 * h.size);
    let at: [number, number] = [x, y];
    if (!dry(x, y, r))
      search: for (let d = 0.04; d < 1.2; d += 0.04)
        for (let k = 0, n = Math.ceil(d * 60); k < n; k++) {
          const u = x + d * Math.cos((k / n) * 6.283), v = y + d * Math.sin((k / n) * 6.283);
          if (free(u, v)) {
            at = [u, v];
            break search;
          }
        }
    put.push([...at, r]);
    return at;
  };
  return { hall: place(HALL, 0.07), granary: place(GRANARY, 0.05), well: place(WELL, 0.02) };
}

export function village(tradition: Tradition, id: number, n: number, dry: Dry): Home[] {
  const key = `${tradition}/${id}`;
  let all = places.get(key);
  if (!all) {
    if (places.size > 300) places.clear();
    places.set(key, (all = seats(tradition, id + 1)));
  }
  // Personne ne bâtit dans l'eau : la maison prend la place suivante.
  const out: Home[] = [];
  for (const h of all) {
    if (out.length >= Math.min(n, MAX_HOMES)) break;
    if (dry(h.x, h.y, 0.045)) out.push(h);
  }
  return out;
}

/** Un camp de passage : les huttes en arc autour du feu, pas du côté du champ (à l'est). */
function camp(id: number, n: number, dry: Dry): Home[] {
  const homes: Home[] = [];
  const add = (x: number, y: number) => homes.push({ x, y, rot: inward(x, y) + (hash(id * 31 + homes.length, 5) - 0.5) * 0.7, size: 0.88 + 0.22 * hash(id * 31 + homes.length, 6) });
  const first = Math.min(8, n);
  for (let k = 0; k < first; k++) {
    const a = 0.9 + ((k + 0.5) / first) * (Math.PI * 2 - 1.8) + (hash(id * 31 + k, 3) - 0.5) * 0.3;
    const r = 0.17 + hash(id * 31 + k, 4) * 0.04;
    add(Math.cos(a) * r, Math.sin(a) * r * 0.85);
  }
  // Un camp bondé déborde en d'autres arcs, au nord.
  for (let k = 0; k < Math.min(40, n - 8); k++) {
    const arc = Math.floor(k / 10), j = k % 10, r = 0.3 + arc * 0.11;
    const a = -Math.PI / 2 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.36 + arc * 0.12;
    add(Math.cos(a) * r, Math.sin(a) * r * 0.85);
  }
  return homes.filter((h) => dry(h.x, h.y, 0.03));
}

/**
 * Les rues : une grande rue va du feu à la porte, et chacun rejoint, depuis son seuil, le chemin le plus commode
 * parmi ceux que les autres ont déjà tracés. Plus il passe de monde quelque part, plus le chemin y est large.
 */
export function streets(homes: Home[], radius: number, deep: number): Lane[] {
  interface Node { x: number; y: number; up: number; far: number; use: number }
  const nodes: Node[] = [{ x: 0, y: 0.05, up: -1, far: 0, use: 0 }];
  const gate = radius * FLAT + 0.03, steps = Math.ceil((gate - 0.05) / 0.08);
  for (let k = 1; k <= steps; k++) nodes.push({ x: 0.02 * Math.sin(k * 1.3) * (k < steps ? 1 : 0), y: 0.05 + ((gate - 0.05) * k) / steps, up: k - 1, far: (k * 0.08) / 2, use: 0 });
  const main = nodes.length;
  for (const h of [...homes].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))) {
    const door = deep * h.size + 0.008, x = h.x + Math.sin(h.rot) * door, y = h.y + Math.cos(h.rot) * door;
    let up = 0, best = Infinity;
    nodes.forEach((n, k) => {
      let c = Math.hypot(n.x - x, n.y - y) + 0.5 * n.far;
      // On ne passe pas à travers la maison du voisin.
      if (c < best) for (const o of homes) if (toSegment(o.x, o.y, x, y, n.x, n.y) < 0.042) c += 0.12;
      if (c < best) (best = c), (up = k);
    });
    nodes.push({ x, y, up, far: nodes[up].far + Math.hypot(nodes[up].x - x, nodes[up].y - y), use: 0 });
  }
  for (let k = main; k < nodes.length; k++) for (let n = k; n >= 0; n = nodes[n].up) nodes[n].use++;
  const width = (use: number) => Math.min(0.045, 0.008 + 0.0065 * Math.sqrt(use));
  const out: Lane[] = [];
  for (let k = main; k < nodes.length; k++) {
    const a = nodes[k], b = nodes[a.up];
    // Un sentier usé par les pas n'est jamais tout à fait droit.
    const bow = (hash(k, 23) - 0.5) * 0.24, wa = width(a.use), wb = width(Math.min(b.use, a.use * 1.5));
    out.push({ pts: [[a.x, a.y], [(a.x + b.x) / 2 - (b.y - a.y) * bow, (a.y + b.y) / 2 + (b.x - a.x) * bow], [b.x, b.y]], w: [wa, (wa + wb) / 2, wb] });
  }
  // Tout le village emprunte la grande rue pour sortir : elle s'élargit vers la porte.
  const street = nodes.slice(0, main), wide = Math.min(0.075, 0.018 + 0.0065 * Math.sqrt(homes.length));
  out.push({ pts: street.map((n) => [n.x, n.y]), w: street.map((n, k) => Math.max(width(n.use), wide * (0.7 + (0.3 * k) / main))) });
  return out;
}

/** Distance d'un point à un segment. */
function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

/**
 * Le rempart, en segments autour du village (position, angle le long du mur), avec une porte au sud.
 * On n'en renvoie que ce qui est déjà élevé : il se ferme peu à peu, en partant de la porte.
 * Avec un `seed`, il suit les maisons et le terrain : son tracé se gonfle par endroits, vers le dehors.
 */
export function wallSpots(built: number, radius = RADIUS, seed = 0): [number, number, number][] {
  const N = 2 * Math.round((24 * radius) / RADIUS);
  const out: [number, number, number][] = [];
  const p1 = hash(seed, 31) * 6.28, p2 = hash(seed, 32) * 6.28;
  const at = (a: number): [number, number] => {
    // Rien ne bouge près de la porte.
    const r = radius + (seed ? 0.011 * (1 - Math.sin(a)) * (1 + 0.6 * Math.sin(2 * a + p1) + 0.4 * Math.sin(3 * a + p2)) : 0);
    return [Math.cos(a) * r, Math.sin(a) * r * FLAT];
  };
  for (let k = 1; k <= N / 2 - 1; k++)
    for (const side of [1, -1]) {
      if (out.length >= Math.round(built * (N - 2))) return out;
      const a = Math.PI / 2 + side * (k + 0.5) * ((Math.PI * 2) / N);
      const [x, y] = at(a), [x0, y0] = at(a - 0.02), [x1, y1] = at(a + 0.02);
      out.push([x, y, Math.atan2(y1 - y0, x1 - x0)]);
    }
  return out;
}

/** Vers où regarde un pan de rempart (même convention que les portes) : sa face extérieure est tournée vers le dehors. */
export const wallFacing = ([x, y, along]: [number, number, number]) => (Math.sin(-along) * x + Math.cos(-along) * y < 0 ? Math.PI - along : -along);

/** Tout ce qui se dresse sur le tour du village : pieux et terre, puis pierre, tours et porte (voir society/upgrades.ts). */
export function wallParts(t: Pick<TribeView, 'wall' | 'better'>, plan: VillagePlan): { kind: Kind; x: number; y: number; size: number; rot: number }[] {
  if (t.wall <= 0.02) return [];
  const up = plan.wall.slice(0, Math.round(t.wall * plan.wall.length)), wooden = plan.town && t.better.masonry < 0.02 && !t.better.bastions;
  if (plan.town && wooden) {
    // Une vraie palissade : des guettes de loin en loin, et une porte de bois là où passe chaque grande rue.
    const out: ReturnType<typeof wallParts> = up.map((w, k) => ({ kind: (k % 12 === 7 ? 'vigie' : 'palissade') as Kind, x: w[0], y: w[1], size: k % 12 === 7 ? 0.078 : 0.054, rot: wallFacing(w) }));
    for (const g of plan.town.gates) if (up.some(([x, y]) => Math.hypot(x - g.x, y - g.y) < 0.13)) out.push({ kind: 'portail', x: g.x, y: g.y, size: 0.098, rot: g.rot });
    return out;
  }
  const stone = Math.round(Math.min(1, t.better.masonry / 0.85) * up.length), star = t.better.bastions;
  if (star) return starParts(up, plan);
  const out = up.map((w, k) => {
    const solid = k < stone, high = solid && isTower(k);
    return { kind: (high ? 'tour' : solid ? 'muraille' : plan.town ? 'palissade' : 'rempart') as Kind, x: w[0], y: w[1], size: high ? 0.07 : 0.056, rot: wallFacing(w) };
  });
  // La porte, dès que ses deux premiers pans sont en pierre.
  if (plan.town) {
    // Une porte là où passe chaque grande rue : de bois, puis de pierre.
    for (const g of plan.town.gates) {
      const n = up.findIndex(([x, y]) => Math.hypot(x - g.x, y - g.y) < 0.13);
      if (n >= 0) out.push({ kind: n < stone ? 'porte' : 'portail', x: g.x, y: g.y, size: 0.098, rot: g.rot });
    }
  } else if (stone >= 4 && up.length >= 4 && plan.dry(0, plan.radius * FLAT, 0.03)) out.push({ kind: 'porte', x: 0, y: plan.radius * FLAT, size: 0.09, rot: 0 });
  return out;
}

/** Taille d'un bastion, et jusqu'où va le fossé devant le mur, en cases. */
const BASTION = 0.12;
export const MOAT = 0.3;
/**
 * Le tracé en étoile : des bastions en pointe tous les demi-quartiers, des murs bas entre eux, une demi-lune devant chaque mur,
 * et un fossé qui suit le tout. D'une pointe à l'autre, chacun couvre son voisin : aucun recoin n'est à l'abri des tirs.
 */
function starOf(up: [number, number, number][], plan: VillagePlan) {
  const R = plan.radius, tau = Math.PI * 2, turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const at = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r * FLAT];
  // Là où le rempart n'est pas levé, ou s'interrompt pour une rivière, il n'y a ni bastion ni fossé.
  const stands = (a: number) => up.some(([x, y]) => Math.hypot(x - Math.cos(a) * R, y - Math.sin(a) * R * FLAT) < 0.09);
  const face = (a: number) => Math.atan2(Math.cos(a) * FLAT, Math.sin(a));
  // Chaque porte est au milieu d'un mur, entre deux pointes : on partage le tour d'une porte à la suivante.
  const doors = (plan.town ? plan.town.gates.map((g) => Math.atan2(g.y / FLAT, g.x)) : [Math.PI / 2]).sort((a, b) => a - b), N = Math.max(5, Math.min(11, Math.round((R * tau) / 0.6)));
  if (!doors.length) doors.push(Math.PI / 2);
  const tips: { a: number; half: number }[] = [], mids: number[] = [];
  doors.forEach((from, k) => {
    const to = k + 1 < doors.length ? doors[k + 1] : doors[0] + tau, wide = to - from, n = Math.max(wide * R > 0.34 ? 1 : 0, Math.round((wide * N) / tau));
    for (let j = 0; j < n; j++) {
      tips.push({ a: from + ((j + 0.5) * wide) / n, half: wide / n / 2 });
      if (j) mids.push(from + (j * wide) / n);
    }
  });
  const points = tips.filter((p) => stands(p.a)), byDoor = (b: number, room: number) => doors.some((d) => Math.abs(turn(b - d)) * R < room);
  return { R, at, stands, face, tips, mids, points, byDoor, turn };
}
const moats = new WeakMap<VillagePlan, { up: number; runs: [number, number][][] }>();
/**
 * Le fossé d'une ville renouvelée, peint avec le sol (voir townground.ts) : une étoile d'eau, coupée devant chaque porte et là où le mur manque.
 * Une pointe devant chaque bastion, une autre devant chaque demi-lune.
 */
export function moat(t: Pick<TribeView, 'wall' | 'better'>, plan: VillagePlan): [number, number][][] {
  if (!plan.town || !t.better.bastions || t.wall <= 0.02) return [];
  // (Demandé à chaque image : on ne le retrace que si le mur a avancé.)
  const up = Math.round(t.wall * plan.wall.length), had = moats.get(plan);
  if (had?.up === up) return had.runs;
  const { R, at, stands, tips, byDoor, turn } = starOf(plan.wall.slice(0, up), plan), runs: [number, number][][] = [], N = Math.ceil(R * 150);
  let run: [number, number][] = [];
  for (let k = 0; k <= 2 * N; k++) {
    const b = Math.PI / 2 + (k * Math.PI) / N, tip = tips.reduce((m, p) => Math.min(m, Math.abs(turn(b - p.a)) / p.half), 1), [x, y] = at(b, R + 0.185 + 0.085 * Math.abs(1 - 2 * Math.min(1, tip)));
    if (k < 2 * N && !byDoor(b, 0.07) && stands(b) && plan.dry(x, y, 0.045)) run.push([x, y]);
    else run.length > 5 && runs.push(run), (run = []);
  }
  moats.set(plan, { up, runs });
  return runs;
}
function starParts(up: [number, number, number][], plan: VillagePlan): ReturnType<typeof wallParts> {
  const out: ReturnType<typeof wallParts> = [], { R, at, stands, face, tips, mids, points, byDoor, turn } = starOf(up, plan), tau = Math.PI * 2;
  for (const w of up) {
    const a = Math.atan2(w[1] / FLAT, w[0]);
    if (points.some((p) => Math.abs(turn(a - p.a)) * R < BASTION * 0.62) || (plan.town && byDoor(a, 0.055))) continue;
    out.push({ kind: 'glacis', x: w[0], y: w[1], size: 0.056, rot: wallFacing(w) });
  }
  for (const { a } of points) {
    const [x, y] = at(a, R + 0.012);
    out.push({ kind: 'bastion', x, y, size: BASTION, rot: face(a) });
  }
  for (const b of mids) {
    const [x, y] = at(b, R + 0.135);
    if (stands(b)) out.push({ kind: 'ravelin', x, y, size: 0.085, rot: face(b) });
  }
  const steps = Math.round((R + MOAT) * 6.28 / 0.1);
  for (let k = 0; k < (plan.town ? 0 : steps); k++) {
    // On laisse le passage des portes. Le fossé s'écarte devant chaque pointe.
    const b = Math.PI / 2 + ((k + 0.5) * tau) / steps, tip = tips.reduce((m, p) => Math.min(m, Math.abs(turn(b - p.a)) / p.half), 1);
    if (byDoor(b, 0.07) || !stands(b)) continue;
    const [x, y] = at(b, R + 0.235 + 0.02 * Math.cos(tip * Math.PI));
    out.push({ kind: 'douve', x, y, size: 0.088, rot: face(b) });
  }
  if (plan.town) {
    for (const g of plan.town.gates) if (up.some(([x, y]) => Math.hypot(x - g.x, y - g.y) < 0.13)) out.push({ kind: 'porte', x: g.x, y: g.y, size: 0.098, rot: g.rot });
  } else if (up.length >= 4) out.push({ kind: 'porte', x: 0, y: R * FLAT, size: 0.09, rot: 0 });
  // Ce qui dépasse du mur s'arrête aussi au bord de l'eau.
  return out.filter((o) => plan.dry(o.x, o.y, o.size * 0.35));
}

/** De la terre battue aux pavés, puis à l'asphalte (au-delà de 1). */
export const streetColor = (dirt: [number, number, number], paved: number): [number, number, number] =>
  dirt.map((c, k) => (paved > 1 ? [92, 92, 96][k] + (dirt[0] < 150 ? 40 : 0) : Math.round(c + ([150, 146, 140][k] - c) * paved))) as [number, number, number];
