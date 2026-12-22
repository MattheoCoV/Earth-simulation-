import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Tradition } from '../society/culture';
import type { Waterways } from '../world/waterways';

/**
 * Le plan d'un camp ou d'un village, en cases par rapport à son centre. Partagé par la carte 2D et la vue en relief.
 *
 * Un camp dispose ses huttes autour du feu. Un village suit la manière de son peuple : en cercles, en rues,
 * en blocs serrés… Chaque nouvelle maison prend la place suivante du plan : les autres ne bougent pas.
 */

/** Le grenier, le puits, et le temple ou la maison du chef : une cour à l'est du feu. */
export const GRANARY: [number, number] = [0.19, 0.11];
export const WELL: [number, number] = [0.105, -0.035];
export const HALL: [number, number] = [0.24, -0.07];

export interface Home {
  x: number;
  y: number;
  /** Côté de la porte, en radians (0 : vers le sud, π/2 : vers l'est). */
  rot: number;
}
export interface VillagePlan {
  homes: Home[];
  /** Rayon du village (d'est en ouest) : le rempart passe là, le champ commence juste après. */
  radius: number;
  /** Le rempart entier (voir wallSpots) : il s'interrompt là où passe une rivière. */
  wall: [number, number, number][];
  /** Rues et ruelles, de chez chacun jusqu'au feu et à la porte. */
  lanes: Lane[];
}

/** Un chemin : ses points (en cases, par rapport au centre du camp) et sa largeur en chacun d'eux. */
export interface Lane {
  pts: [number, number][];
  w: number[];
}

/** Les villages sont un peu aplatis du nord au sud, comme leur rempart. */
export const FLAT = 0.86;
/** Une maison pour cinq personnes, et de la place pour en loger un millier. */
const PER_HOME = 5;
const MAX_HOMES = 200;
/** Rayon d'un village ordinaire. */
const RADIUS = 0.4;

/** Vers le centre du village. */
const inward = (x: number, y: number) => Math.atan2(-x, -y);

/** Places du plan, de la plus proche du centre à la plus lointaine. */
function seats(tradition: Tradition): Home[] {
  const out: (Home & { d: number })[] = [];
  const put = (x: number, y: number, rot: number, d = Math.hypot(x, y / FLAT)) => {
    // Le feu, la cour du grenier et du temple, l'enclos des bêtes restent libres.
    if (Math.hypot(x, y) < 0.13) return;
    if (x > 0.06 && x < 0.4 && y > -0.21 && y < 0.18) return;
    if (x > -0.27 && x < 0.03 && y > 0.15 && y < 0.35) return;
    // La grande rue, du feu à la porte du sud.
    if (Math.abs(x) < 0.07 && y > 0) return;
    out.push({ x, y, rot, d });
  };
  if (tradition === 'pilotis' || tradition === 'longue') {
    // Des rues d'est en ouest ; les longues maisons les bordent de leur grand côté, celles sur pilotis de leur façade.
    const side = tradition === 'longue', step = side ? 0.142 : 0.108;
    const rows = side ? [0.145, 0.25, 0.4, 0.505, 0.655, 0.76, 0.91, 1.015] : [0.165, 0.31, 0.44, 0.585, 0.715, 0.86, 0.99];
    for (let r = 0; r < rows.length; r++)
      for (const s of [-1, 1])
        for (let k = -10; k <= 10; k++) {
          const x = (k + (r % 2) * 0.5) * step, y = s * rows[r];
          // Chacun ouvre sur la rue qui passe devant chez lui.
          const front = (r % 2 ? 1 : -1) * s > 0 ? 0 : Math.PI;
          put(x, y, front);
        }
  } else if (tradition === 'terrasse') {
    // Des maisons mitoyennes, par blocs séparés de ruelles.
    for (let j = -12; j <= 12; j++)
      for (let k = -12; k <= 12; k++) {
        const x = k * 0.092 + Math.floor((k + 6) / 3) * 0.022 - 0.044, y = j * 0.092 + Math.floor((j + 6) / 2) * 0.026 - 0.078;
        put(x, y, (j + 12) % 2 ? 0 : Math.PI);
      }
  } else {
    // Des cercles autour du feu, plus ou moins serrés, toutes les portes vers le centre.
    const gap = tradition === 'feutre' ? 0.122 : tradition === 'tertre' ? 0.13 : 0.112;
    const loose = tradition === 'tertre' ? 0.03 : 0.008;
    for (let ring = 0; ring < 9; ring++) {
      const r = 0.185 + ring * (gap + 0.002), n = Math.floor((Math.PI * 2 * r * 0.93) / gap);
      for (let k = 0; k < n; k++) {
        // En partant du nord, une fois à gauche, une fois à droite : le village grandit des deux côtés.
        const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * ((Math.PI * 2) / n) + (ring % 2) * (Math.PI / n);
        const x = Math.cos(a) * r + (hash(ring * 50 + k, 11) - 0.5) * loose, y = (Math.sin(a) * r + (hash(ring * 50 + k, 12) - 0.5) * loose) * 0.92;
        put(x, y, inward(x, y), ring + k * 0.001);
      }
    }
  }
  return out.sort((a, b) => a.d - b.d).map(({ x, y, rot }) => ({ x, y, rot }));
}
const places = new Map<Tradition, Home[]>();

type Plannable = Pick<TribeView, 'id' | 'population' | 'shelter' | 'village' | 'culture' | 'campX' | 'campY'>;
/** Vrai si un point, donné par rapport au centre du camp, est au sec. */
type Dry = (x: number, y: number, margin: number) => boolean;

const plans = new WeakMap<Waterways, Map<string, VillagePlan>>();
export function villagePlan(t: Plannable, waters: Waterways): VillagePlan {
  const n = t.shelter < 0.12 ? 0 : Math.max(1, Math.ceil(t.population / PER_HOME));
  const key = `${t.village ? t.culture.tradition : t.id}/${n}/${t.campX},${t.campY}`;
  let known = plans.get(waters);
  if (!known || known.size > 400) plans.set(waters, (known = new Map()));
  let plan = known.get(key);
  if (!plan) {
    const dry: Dry = (x, y, margin) => !waters.isWet(t.campX + x, t.campY + y, margin);
    const homes = !n ? [] : t.village ? village(t.culture.tradition, n, dry) : camp(t.id, n, dry);
    const reach = t.village ? homes.reduce((m, h) => Math.max(m, Math.hypot(h.x, h.y / FLAT)), 0) : 0;
    const radius = Math.max(RADIUS, reach + 0.075);
    known.set(key, (plan = { homes, radius, wall: wallSpots(1, radius).filter(([x, y]) => dry(x, y, 0.015)), lanes: t.village ? streets(homes, radius) : [] }));
  }
  return plan;
}

function village(tradition: Tradition, n: number, dry: Dry): Home[] {
  let all = places.get(tradition);
  if (!all) places.set(tradition, (all = seats(tradition)));
  // Personne ne bâtit dans la rivière : la maison prend la place suivante.
  return all.filter((h) => dry(h.x, h.y, 0.045)).slice(0, Math.min(n, MAX_HOMES));
}

/** Un camp de passage : les huttes en arc autour du feu, pas du côté du champ (à l'est). */
function camp(id: number, n: number, dry: Dry): Home[] {
  const homes: Home[] = [];
  const add = (x: number, y: number) => homes.push({ x, y, rot: inward(x, y) });
  const first = Math.min(8, n);
  for (let k = 0; k < first; k++) {
    const a = 0.9 + ((k + 0.5) / first) * (Math.PI * 2 - 1.8) + (hash(id * 31 + k, 3) - 0.5) * 0.3;
    const r = 0.17 + hash(id * 31 + k, 4) * 0.04;
    add(Math.cos(a) * r, Math.sin(a) * r * 0.85);
  }
  // Un camp bondé déborde en un second arc, au nord.
  for (let k = 0; k < Math.min(10, n - 8); k++) {
    const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.36;
    add(Math.cos(a) * 0.3, Math.sin(a) * 0.3 * 0.85);
  }
  return homes.filter((h) => dry(h.x, h.y, 0.03));
}

/**
 * Les rues : une grande rue va du feu à la porte, et chacun rejoint, depuis son seuil, le chemin le plus commode
 * parmi ceux que les autres ont déjà tracés. Plus il passe de monde quelque part, plus le chemin y est large.
 */
function streets(homes: Home[], radius: number): Lane[] {
  interface Node { x: number; y: number; up: number; far: number; use: number }
  const nodes: Node[] = [{ x: 0, y: 0.05, up: -1, far: 0, use: 0 }];
  const gate = radius * FLAT + 0.03, steps = Math.ceil((gate - 0.05) / 0.08);
  for (let k = 1; k <= steps; k++) nodes.push({ x: 0.012 * Math.sin(k * 1.3) * (k < steps ? 1 : 0), y: 0.05 + ((gate - 0.05) * k) / steps, up: k - 1, far: (k * 0.08) / 2, use: 0 });
  const main = nodes.length;
  for (const h of [...homes].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))) {
    const x = h.x + Math.sin(h.rot) * 0.062, y = h.y + Math.cos(h.rot) * 0.062;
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
    out.push({ pts: [[a.x, a.y], [b.x, b.y]], w: [width(a.use), width(Math.min(b.use, a.use * 1.5))] });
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
 */
export function wallSpots(built: number, radius = RADIUS): [number, number, number][] {
  const N = 2 * Math.round((24 * radius) / RADIUS);
  const out: [number, number, number][] = [];
  for (let k = 1; k <= N / 2 - 1; k++)
    for (const side of [1, -1]) {
      if (out.length >= Math.round(built * (N - 2))) return out;
      const a = Math.PI / 2 + side * (k + 0.5) * ((Math.PI * 2) / N);
      out.push([Math.cos(a) * radius, Math.sin(a) * radius * FLAT, Math.atan2(Math.cos(a) * FLAT, -Math.sin(a))]);
    }
  return out;
}

/** Vers où regarde un pan de rempart (même convention que les portes) : sa face extérieure est tournée vers le dehors. */
export const wallFacing = ([x, y, along]: [number, number, number]) => (Math.sin(-along) * x + Math.cos(-along) * y < 0 ? Math.PI - along : -along);
