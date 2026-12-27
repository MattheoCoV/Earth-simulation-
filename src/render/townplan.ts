import { hash } from '../core/hash';
import type { TribeView } from '../agents/people';
import type { Tradition } from '../society/culture';
import { SHOPS, type Shop } from '../society/workshops';
import { seaOf } from '../world/sea';
import { RIVER_STEPS, type Waterways } from '../world/waterways';
import { FLAT, clash, wallSpots, type Home, type Lane, type VillagePlan } from './village';

/**
 * Le plan d'une vraie ville, en cases par rapport à son centre : une place, des rues qui en partent vers les portes et le port, des ruelles
 * qui les relient, et un quartier pour chaque chose. Les maisons bordent les rues, porte sur la rue.
 *
 * Affichage seulement : la simulation ne connaît que le rayon de la ville, et ce rayon reste celui de l'ancien plan (voir farm.ts).
 * Tout est tiré du numéro de la tribu et du terrain, jamais du hasard de la partie. Une maison de plus prend la place suivante :
 * les autres ne bougent pas.
 */
export interface Spot {
  x: number;
  y: number;
  /** Côté de la porte (0 : le sud, π/2 : l'est). */
  rot: number;
}
export interface Zone {
  x: number;
  y: number;
  r: number;
}
export interface TownPlan {
  /** Taille du centre : 1 en ville, plus petit au village. */
  scale: number;
  /** La place, et la cour des réserves (le grenier, l'entrepôt et ses tas). */
  square: Zone;
  yard: Zone;
  /** L'enclos des bêtes, contre le rempart. */
  pen: Zone | null;
  /** Les rues, de la plus passante à la ruelle. */
  streets: Lane[];
  /** Les portes du rempart, là où une rue le traverse. */
  gates: Spot[];
  /** Les ruisseaux qui passent en ville : le sol peint les laisse voir. */
  stream: Lane[];
  /** Où une rue passe un ruisseau. */
  bridges: (Spot & { long: number })[];
  /** Le quartier des artisans : la place de chaque atelier, et son milieu. */
  shops: Record<Shop, Spot | null>;
  trades: Zone | null;
  /** Le port : là où la terre finit, le bout du ponton, et vers où regarde le large. */
  port: { shore: [number, number]; berth: [number, number]; rot: number } | null;
  /** Les coins où personne n'a bâti, du plus grand au plus petit : jardins, arbres, linge. */
  corners: Zone[];
}

/** Rayon de la place, taille au sol du temple et de la cour des réserves, en ville. */
const CITY_PLAZA = 0.15, TEMPLE = 0.125, YARD = 0.128, PEN = 0.062;
/** Au village, tout le centre tient dans un mouchoir de poche. */
const HAMLET = 0.62;
/** Place d'un atelier, avec sa cour, en largeurs de maison ordinaire. */
const SHOP_SIZE = 1.2;
/** Les ateliers d'un village, du plus utile au moins utile, quand la place manque ; ceux qui restent sont dehors (voir fields.ts). */
const FIRST: Shop[] = ['forge', 'potier', 'tannerie', 'armurerie', 'fonderie', 'tissage', 'brasserie'];
/**
 * Comment chacun se serre contre son voisin : l'espace entre deux maisons, le recul derrière la rue, et de combien on se tourne de travers.
 * Les maisons à terrasse se touchent, les cases rondes et les tentes gardent leurs distances.
 */
const MANNER: Record<Tradition, { gap: number; back: number; skew: number }> = {
  pilotis: { gap: 0.004, back: 0.007, skew: 0.2 }, terrasse: { gap: -0.003, back: 0.003, skew: 0.09 }, longue: { gap: 0.006, back: 0.006, skew: 0.16 },
  tertre: { gap: 0.004, back: 0.008, skew: 0.26 }, ronde: { gap: 0.011, back: 0.01, skew: 0.5 }, feutre: { gap: 0.015, back: 0.013, skew: 0.62 },
};
/** Demi-longueur d'une maison ordinaire, porte comprise. */
const DEEP = 0.052, WIDE = 0.047;
const STEP = 0.03;
/** On ne trace pas de rue plus loin : la plus grande ville tient dedans. */
const FAR = 1.9;

type Pt = [number, number];
interface Street { pts: Pt[]; half: number; main: boolean }

const tau = Math.PI * 2;
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Le terrain, une fois pour toutes : les rues, les quartiers et toutes les places de maisons, sans savoir combien il y en a de prises. */
interface Site {
  streets: Street[];
  temple: Zone;
  yard: Zone;
  port: TownPlan['port'];
}
type Town = Pick<TribeView, 'id' | 'campX' | 'campY' | 'reach' | 'culture'> & { city?: string; sea?: { port: number; harbour: number }; open?: boolean };

/** Le port, là où la rue qui descend de la place rencontre la mer. */
function portOf(t: Town, waters: Waterways): TownPlan['port'] {
  if (!t.sea || t.sea.port < 0.1 || t.sea.harbour < 0) return null;
  const q = seaOf(waters.world).quay(t.campX, t.campY, t.sea.harbour, t.reach);
  const W = waters.world.width;
  let bx = q.x - t.campX;
  bx -= Math.round(bx / W) * W;
  const by = q.y - t.campY, far = Math.hypot(bx, by) || 1;
  let d = 0.1;
  while (d < far && !waters.inSea(t.campX + (bx / far) * d, t.campY + (by / far) * d)) d += 0.01;
  return { shore: [(bx / far) * d, (by / far) * d], berth: [bx, by], rot: Math.atan2(q.dx, q.dy) };
}

function siteOf(t: Town, waters: Waterways, k: number): Site {
  const seed = t.id + 1, port = portOf(t, waters), PLAZA = CITY_PLAZA * k;
  const sea = (x: number, y: number, m = 0.03) => waters.inSea(t.campX + x, t.campY + y) || waters.lakeDistance(t.campX + x, t.campY + y) < m;
  const dry = (x: number, y: number, m: number) => !waters.afloat(t.campX + x, t.campY + y, m);
  /** Un disque à peu près sec. */
  const firm = (x: number, y: number, r: number) => [0, 1, 2, 3, 4, 5, 6, 7].every((k) => dry(x + Math.cos((k * tau) / 8) * r, y + Math.sin((k * tau) / 8) * r * 0.9, 0.012)) && dry(x, y, 0.02);
  const find = (wish: Pt[], r: number, away: Zone[]): Zone => {
    for (const [x, y] of wish) if (firm(x, y, r) && away.every((z) => Math.hypot(z.x - x, z.y - y) > z.r + r)) return { x, y, r };
    for (let d = PLAZA + r + 0.02; d < 1.4; d += 0.05)
      for (let k = 0; k < 24; k++) {
        const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (tau / 24), x = Math.cos(a) * d, y = Math.sin(a) * d * 0.95;
        if (firm(x, y, r) && away.every((z) => Math.hypot(z.x - x, z.y - y) > z.r + r)) return { x, y, r };
      }
    return { x: wish[0][0], y: wish[0][1], r };
  };
  const square = { x: 0, y: 0, r: PLAZA }, near = ([x, y]: Pt): Pt => [x * k, y * k];
  // Le temple domine la place, au nord : c'est sa façade que l'on voit.
  const temple = find(([[0.015, -0.29], [-0.06, -0.3], [0.1, -0.29]] as Pt[]).map(near), TEMPLE * k, [square]);
  // Les réserves entre la place et le port, ou au sud-est.
  const side = port && port.shore[0] > 0.02 ? 1 : hash(seed, 41) < 0.5 ? 1 : -1;
  const yard = find(([[side * 0.27, 0.17], [-side * 0.27, 0.17], [side * 0.29, 0.06], [-side * 0.29, 0.06], [0.02, 0.3]] as Pt[]).map(near), YARD * k, [square, temple]);

  // --- Les rues qui partent de la place ---
  const ray = (a0: number, k: number, strict = true): Pt[] => {
    const bend = (hash(seed * 31 + k, 42) - 0.5) * 0.7, phase = hash(seed * 31 + k, 43) * tau, pts: Pt[] = [];
    for (let r = PLAZA - 0.02; r < FAR; r += STEP) {
      const a = a0 + bend * (r - PLAZA) + 0.06 * Math.sin(r * 8 + phase) * Math.min(1, (r - PLAZA) * 6), x = Math.cos(a) * r, y = Math.sin(a) * r * (0.9 + 0.1 * Math.min(1, r));
      if (sea(x, y) || (strict && [temple, yard].some((z) => Math.hypot(z.x - x, z.y - y) < z.r + 0.012))) break;
      pts.push([x, y]);
    }
    return pts;
  };
  const rays: { a: number; pts: Pt[] }[] = [];
  if (port) {
    // La rue du port va droit à la mer.
    const [sx, sy] = port.shore, l = Math.hypot(sx, sy), pts: Pt[] = [];
    for (let r = PLAZA - 0.02; r < l + 0.005; r += STEP) {
      const f = r / l, w = 0.02 * Math.sin(f * Math.PI) * (hash(seed, 44) < 0.5 ? 1 : -1);
      pts.push([sx * f - (sy / l) * w, sy * f + (sx / l) * w]);
    }
    rays.push({ a: Math.atan2(sy, sx), pts });
  }
  const spin = hash(seed, 45) * tau;
  for (let more = 0; more < (k < 1 ? 3 : 6); more++) {
    let best: { a: number; pts: Pt[]; s: number } | null = null;
    for (let k = 0; k < 40; k++) {
      const a = spin + (k * tau) / 40, gap = rays.reduce((m, o) => Math.min(m, Math.abs(turn(o.a - a))), Math.PI);
      if (gap < 0.72) continue;
      const pts = ray(a, k), s = Math.min(0.9, pts.length * STEP) + 0.35 * Math.min(1.6, gap) + 0.05 * hash(seed * 7 + k, 46);
      if (pts.length * STEP > 0.24 && (!best || s > best.s)) best = { a, pts, s };
    }
    if (!best) break;
    rays.push(best);
  }
  const streets: Street[] = rays.map((o, k) => ({ pts: o.pts, half: k < 3 ? 0.017 : 0.013, main: k < (port ? 4 : 3) }));

  // --- Les ruelles qui font le tour, d'une rue à la suivante ---
  const around = [...rays].sort((p, q) => turn(p.a) - turn(q.a));
  for (const [n, ring] of (k < 1 ? [0.3, 0.52, 0.74] : [0.375, 0.615, 0.86, 1.1, 1.35, 1.6]).entries())
    around.forEach((p, k) => {
      const q = around[(k + 1) % around.length], end = (o: { pts: Pt[] }, salt: number): Pt | null => {
        const d = ring + (hash(seed * 53 + n * 11 + k, salt) - 0.5) * 0.075;
        return o.pts.find(([x, y]) => Math.hypot(x, y / FLAT) >= d) ?? null;
      };
      let gap = turn(q.a - p.a);
      if (gap <= 0) gap += tau;
      if (around.length < 2) return;
      const from = end(p, 47), to = end(q, 48);
      if (!from && !to) return;
      const at = (a: number): Pt => [Math.cos(a) * ring, Math.sin(a) * ring * FLAT];
      const u = from ?? at(p.a), v = to ?? at(p.a + gap), au = Math.atan2(u[1] / FLAT, u[0]), av = Math.atan2(v[1] / FLAT, v[0]);
      let sweep = turn(av - au);
      if (sweep < 0 && gap > 0.3) sweep += tau;
      const ru = Math.hypot(u[0], u[1] / FLAT), rv = Math.hypot(v[0], v[1] / FLAT), steps = Math.max(2, Math.round((sweep * ring) / STEP)), phase = hash(seed * 59 + n * 13 + k, 49) * tau;
      let run: Pt[] = [];
      const done = () => {
        if (run.length > 4) streets.push({ pts: run, half: 0.0095, main: false });
        run = [];
      };
      for (let i = 0; i <= steps; i++) {
        const f = i / steps, a = au + sweep * f, r = ru + (rv - ru) * f + 0.022 * Math.sin(f * 7 + phase) * Math.sin(f * Math.PI), x = Math.cos(a) * r, y = Math.sin(a) * r * FLAT;
        if (sea(x, y, 0.05) || [temple, yard].some((z) => Math.hypot(z.x - x, z.y - y) < z.r + 0.015)) done();
        else run.push([x, y]);
      }
      done();
    });
  return { streets, temple, yard, port };
}

/** Distance d'un point à un segment. */
function toSegment(px: number, py: number, [ax, ay]: Pt, [bx, by]: Pt): number {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
/** Vrai si une maison empiète sur une rue. */
function onStreet(h: Home, streets: Street[], own: Street | null): boolean {
  const reach = Math.hypot(DEEP, WIDE) * h.size, sx = Math.sin(h.rot), cy = Math.cos(h.rot);
  for (const s of streets)
    for (let k = 1; k < s.pts.length; k++) {
      const a = s.pts[k - 1], b = s.pts[k];
      if (Math.abs(a[0] - h.x) > reach + 0.06 || Math.abs(a[1] - h.y) > reach + 0.06 || toSegment(h.x, h.y, a, b) > reach + s.half) continue;
      // Dans le repère de la maison : la porte est du côté positif de v.
      for (const f of [0, 0.5, 1]) {
        const x = a[0] + (b[0] - a[0]) * f - h.x, y = a[1] + (b[1] - a[1]) * f - h.y, v = x * sx + y * cy, u = x * cy - y * sx;
        const du = Math.max(0, Math.abs(u) - WIDE * h.size), dv = Math.max(0, Math.abs(v) - DEEP * h.size);
        if (Math.hypot(du, dv) < s.half - (s === own ? 0.003 : 0.001)) return true;
      }
    }
  return false;
}

const sites = new WeakMap<Waterways, Map<string, Site>>();
/** Le plan d'une ville renouvelée, à partir de l'ancien (dont on garde le rayon). `outer` : tout ce que la ville compte de maisons au bourg. */
export function townPlan(t: Town, old: VillagePlan, waters: Waterways): VillagePlan {
  // (Un gros bourg qui n'a pas encore de nom est déjà une ville.)
  const k = t.city || old.homes.length > 70 ? 1 : HAMLET, { tradition } = t.culture, manner = MANNER[tradition], PLAZA = CITY_PLAZA * k;
  const at = `${t.id}/${t.campX},${t.campY}/${t.sea && t.sea.port >= 0.1 ? t.sea.harbour : ''}/${t.reach.toFixed(2)}/${k}`;
  let known = sites.get(waters);
  if (!known || known.size > 120) sites.set(waters, (known = new Map()));
  let site = known.get(at);
  if (!site) known.set(at, (site = siteOf(t, waters, k)));
  // (Une grande rue continue un peu après la porte : c'est là que commencent les chemins.)
  const { streets: all, temple, yard, port } = site, R = old.radius, seed = t.id + 1, dry = old.dry;
  const inside = (x: number, y: number) => Math.hypot(x, y / FLAT);
  const square: Zone = { x: 0, y: 0, r: PLAZA };

  // --- Les portes : là où les grandes rues atteignent le rempart ---
  const gates: Spot[] = [], ring = wallSpots(1, R, t.id + 1), streets: Street[] = [];
  for (const s of all) {
    const cut = s.pts.findIndex(([x, y]) => inside(x, y) > R - (s.main ? 0 : 0.075)), pts = cut < 0 ? s.pts : s.pts.slice(0, cut + (s.main ? 4 : 0));
    if (pts.length < 3) continue;
    if (t.open && cut >= 0 && s.main) {
      // Plus de rempart : la rue rejoint le boulevard qui en a pris la place (voir avenues.ts).
      const [ex, ey] = pts[pts.length - 1], f = (R + 0.055) / inside(ex, ey);
      if (f > 1 && dry(ex * f, ey * f, 0.01)) pts.push([ex * ((1 + f) / 2), ey * ((1 + f) / 2)], [ex * f, ey * f]);
    }
    streets.push({ ...s, pts });
    if (cut < 0 || !s.main) continue;
    const [x, y] = s.pts[cut], near = ring.reduce((m, w) => (Math.hypot(w[0] - x, w[1] - y) < Math.hypot(m[0] - x, m[1] - y) ? w : m));
    if (dry(near[0], near[1], 0.02) && gates.every((g) => Math.hypot(g.x - near[0], g.y - near[1]) > 0.3)) gates.push({ x: near[0], y: near[1], rot: Math.atan2(near[0], near[1] / FLAT / FLAT) });
  }

  // --- Les ateliers, puis les maisons, le long des rues ---
  const solid: Home[] = [], zones: Zone[] = [square, temple, yard];
  const GRID = 0.2, plots = new Map<number, Home[]>(), plot = (x: number, y: number) => Math.floor(x / GRID + 512) * 1024 + Math.floor(y / GRID + 512);
  const free = (h: Home, own: Street | null, gap: number): boolean => {
    const r = 0.05 * h.size;
    if (inside(h.x, h.y) > R - 0.022 - r || !dry(h.x, h.y, 0.045 * h.size)) return false;
    if (zones.some((z) => Math.hypot(z.x - h.x, z.y - h.y) < z.r + r * 0.95)) return false;
    if (gates.some((g) => Math.hypot(g.x - h.x, g.y - h.y) < 0.055 + r)) return false;
    const c = plot(h.x, h.y);
    for (let dx = -1024; dx <= 1024; dx += 1024) for (let dy = -1; dy <= 1; dy++) if (plots.get(c + dx + dy)?.some((o) => clash(o, h, tradition, gap))) return false;
    return !onStreet(h, streets, own);
  };
  const take = (h: Home) => {
    const c = plot(h.x, h.y), mine = plots.get(c);
    if (mine) mine.push(h);
    else plots.set(c, [h]);
    solid.push(h);
  };
  /** Les places au bord des rues, des deux côtés, l'une contre l'autre. */
  const row = (s: Street, n: number, width: () => number, gap: number, back: number, skew: number, put: (h: Home, s: Street) => boolean) => {
    for (const side of [1, -1]) {
      let next = 0.01 + 0.03 * hash(seed * 17 + n, 50 + side), size = width(), gone = 0;
      for (let k = 1; k < s.pts.length; k++) {
        const [ax, ay] = s.pts[k - 1], [bx, by] = s.pts[k], l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l;
        // Par petits pas : une place prise décale à peine la suivante.
        while (gone + l > next) {
          const f = next - gone, nx = -uy * side, ny = ux * side, off = s.half + DEEP * size + back * (0.4 + 1.2 * hash(seed * 19 + n, Math.round(next * 100) + side));
          const x = ax + ux * f + nx * off, y = ay + uy * f + ny * off;
          const h: Home = { x, y, rot: Math.atan2(-nx, -ny) + (hash(seed * 23 + n, Math.round(next * 100) + 7 * side) - 0.5) * skew, size };
          if (put(h, s)) {
            const was = size;
            size = width();
            next += WIDE * (was + size) + gap;
          } else next += 0.012;
        }
        gone += l;
      }
    }
  };
  // Les ateliers veulent de la place, de l'eau pour les uns, et le vent dans le dos : on les groupe à l'est, au bord du ruisseau s'il y en a un.
  const shops = Object.fromEntries(SHOPS.map((s) => [s, null])) as TownPlan['shops'];
  const bench = k < 1 ? 1.06 : SHOP_SIZE;
  let trades: Zone | null = null;
  {
    const seats: Home[] = [], many = k < 1 ? Math.min(5, 1 + Math.round(old.homes.length / 2.5)) : SHOPS.length;
    streets.forEach((s, n) => row(s, n + 40, () => bench, 0.012, 0.006, 0.12, (h, own) => inside(h.x, h.y) > 0.36 * k && free(h, own, 0.004) && seats.every((o) => !clash(o, h, 'pilotis', 0.004)) && !!seats.push(h)));
    const river = (x: number, y: number) => Math.min(0.5, waters.riverDistance(t.campX + x, t.campY + y));
    let best: Home[] = [], most = -Infinity;
    for (const c of seats) {
      const near = [...seats].sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y)).slice(0, many);
      const spread = Math.max(...near.map((h) => Math.hypot(h.x - c.x, h.y - c.y))), score = near.length * 0.4 - 2.2 * spread + 0.5 * c.x - 0.6 * river(c.x, c.y);
      if (score > most) (most = score), (best = near);
    }
    const byWater = [...best].sort((p, q) => river(p.x, p.y) - river(q.x, q.y));
    // Au plus près de l'eau, ceux qui lavent et qui trempent.
    const kept = FIRST.slice(0, best.length);
    (['tannerie', 'tissage', 'brasserie', 'potier', 'armurerie', 'forge', 'fonderie'] as Shop[]).filter((s) => kept.includes(s)).forEach((s, n) => (shops[s] = byWater[n]));
    for (const h of best) take(h);
    if (best.length) {
      const x = best.reduce((m, h) => m + h.x, 0) / best.length, y = best.reduce((m, h) => m + h.y, 0) / best.length;
      trades = { x, y, r: Math.max(...best.map((h) => Math.hypot(h.x - x, h.y - y))) + 0.06 };
    }
  }
  // L'enclos, contre le rempart, loin des ateliers.
  let pen: Zone | null = null;
  for (let k = 0; k < 32 && !pen; k++) {
    const a = Math.PI * 0.9 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.19, r = R - PEN - 0.03, x = Math.cos(a) * r, y = Math.sin(a) * r * FLAT;
    const pt = { x, y, rot: 0, size: 1 };
    if (dry(x, y, PEN) && !onStreet(pt, streets, null) && zones.every((z) => Math.hypot(z.x - x, z.y - y) > z.r + PEN) && solid.every((o) => !clash(o, pt, tradition, 0.01)) && gates.every((g) => Math.hypot(g.x - x, g.y - y) > PEN + 0.07)) pen = { x, y, r: PEN };
  }
  if (pen) zones.push(pen);

  const homes: Home[] = [];
  let calls = 0;
  const size = () => 0.86 + 0.3 * hash(seed * 29 + ++calls, 51) ** 1.4;
  const put = (gap: number) => (h: Home, own: Street | null) => free(h, own, gap) && (take(h), homes.push(h), true);
  streets.forEach((s, n) => row(s, n, size, manner.gap + 0.012 * hash(seed + n, 52), manner.back, manner.skew, put(Math.min(0.002, manner.gap))));
  // Derrière les façades, dans les cours : on se glisse où il reste de la place, la porte vers la rue la plus proche.
  const behind = (tight: number, gap: number) => {
    for (let k = 0; k < 3400; k++) {
      const r = PLAZA + 0.02 + 0.0125 * Math.sqrt(k), a = k * 2.39996 + seed, x = Math.cos(a) * r, y = Math.sin(a) * r * FLAT;
      if (r > R) break;
      if (!dry(x, y, 0.04) || zones.some((z) => Math.hypot(z.x - x, z.y - y) < z.r + 0.03)) continue;
      let to: Pt = [0, 0], near = Infinity;
      for (const s of streets) for (const p of s.pts) if (Math.hypot(p[0] - x, p[1] - y) < near) (near = Math.hypot(p[0] - x, p[1] - y)), (to = p);
      put(gap)({ x, y, rot: Math.atan2(to[0] - x, to[1] - y) + (hash(seed * 37 + k, 53) - 0.5) * 0.3, size: tight * (0.92 + 0.12 * hash(seed + k, 54)) }, null);
    }
  };
  const want = old.homes.length + (old.next ? 1 : 0);
  // (Une ville à l'étroit entre deux eaux bâtit plus petit, jusque dans les cours.)
  for (const [tight, gap] of [[0.9, 0.006], [0.8, 0.002], [0.7, 0]]) if (tight > 0.85 || homes.length < want) behind(tight, gap);
  homes.sort((p, q) => inside(p.x, p.y) - inside(q.x, q.y));
  // En dernier recours (une ville serrée entre deux eaux), les places de l'ancien plan.
  for (const size of [0.8, 0.68, 0.56]) for (const h of old.homes) if (homes.length < want && zones.every((z) => Math.hypot(z.x - h.x, z.y - h.y) > z.r) && homes.every((o) => !clash(o, { ...h, size }, tradition))) homes.push({ ...h, size });
  for (const h of old.homes) if (homes.length < want) homes.push({ ...h, size: 0.7 });
  const mine = homes.slice(0, old.homes.length), next = old.next ? (homes[old.homes.length] ?? old.next) : null;

  // --- Ce qui reste vide ---
  const corners: Zone[] = [], built = [...mine, ...(next ? [next] : []), ...(Object.values(shops).filter(Boolean) as Spot[]).map((s) => ({ ...s, size: bench }))];
  for (let k = 0; k < 900; k++) {
    const r = R * 0.95 * Math.sqrt((k + 0.5) / 900), a = k * 2.39996 + seed * 2, x = Math.cos(a) * r, y = Math.sin(a) * r * FLAT;
    let room = Math.min(0.11, (R - 0.03 - inside(x, y)) * 0.9);
    for (const z of zones) room = Math.min(room, Math.hypot(z.x - x, z.y - y) - z.r - 0.004);
    for (const g of gates) room = Math.min(room, Math.hypot(g.x - x, g.y - y) - 0.06);
    for (const h of built) if (room > 0.02) room = Math.min(room, Math.hypot(h.x - x, h.y - y) - 0.056 * h.size);
    for (const c of corners) room = Math.min(room, Math.hypot(c.x - x, c.y - y) - c.r);
    for (const s of streets) for (let j = 1; j < s.pts.length && room > 0.02; j++) room = Math.min(room, toSegment(x, y, s.pts[j - 1], s.pts[j]) - s.half - 0.004);
    if (room > 0.02 && dry(x, y, room)) corners.push({ x, y, r: room });
  }
  corners.sort((p, q) => q.r - p.r);

  // --- Les ruisseaux, et les ponts là où une rue les passe ---
  const stream: Lane[] = [], W = waters.world.width, far = (x: number) => ((((x - t.campX) % W) + 1.5 * W) % W) - W / 2;
  for (const r of waters.rivers) {
    if (Math.abs(far(r.points[0])) > R + 1.5 || Math.abs(r.points[1] - t.campY) > R + 1.5) continue;
    const pts: Pt[] = [], w: number[] = [];
    for (let j = 0; 2 * j + 1 < r.points.length; j++) {
      const x = far(r.points[2 * j]), y = r.points[2 * j + 1] - t.campY;
      if (Math.hypot(x, y) < R + 0.6) pts.push([x, y]), w.push(r.w0 + ((r.w1 - r.w0) * j) / RIVER_STEPS);
    }
    if (pts.length > 1) stream.push({ pts, w });
  }
  const bridges: TownPlan['bridges'] = [];
  for (const s of streets)
    for (let k = 1; k + 1 < s.pts.length; k++) {
      const [x, y] = s.pts[k], d = waters.riverDistance(t.campX + x, t.campY + y);
      if (d > 0.012 || bridges.some((b) => Math.hypot(b.x - x, b.y - y) < 0.09)) continue;
      const [ax, ay] = s.pts[k - 1], [bx, by] = s.pts[k + 1];
      bridges.push({ x, y, rot: Math.atan2(bx - ax, by - ay), long: 0.075 + s.half });
    }

  // Au village, les rues ne sont que des chemins ; elles s'élargissent par paliers avec la ville.
  const trodden = mine.length < 12 ? 0.63 : mine.length < 30 ? 0.75 : mine.length < 60 ? 0.87 : 1;
  const lanes: Lane[] = streets.map((s) => ({ pts: s.pts, w: s.pts.map(() => s.half * 2 * trodden) }));
  // De chaque porte à la rue : quelques pas de terre battue.
  for (const h of mine) {
    const d = DEEP * h.size, x = h.x + Math.sin(h.rot) * d, y = h.y + Math.cos(h.rot) * d;
    let to: Pt = [x, y], best = 0.12;
    for (const s of streets) for (const p of s.pts) if (Math.hypot(p[0] - x, p[1] - y) < best) (best = Math.hypot(p[0] - x, p[1] - y)), (to = p);
    if (best < 0.12) lanes.push({ pts: [[x, y], to], w: [0.012, 0.016] });
  }
  return {
    ...old, homes: mine, next, lanes, hall: [temple.x, temple.y], granary: [yard.x, yard.y], well: [0.085 * k, -0.055 * k],
    wall: old.wall.filter(([x, y]) => gates.every((g) => Math.hypot(g.x - x, g.y - y) > 0.058)),
    town: { scale: k, square, yard, pen, streets: streets.map((s) => ({ pts: s.pts, w: s.pts.map(() => s.half * 2 * trodden) })), gates, stream, bridges, shops, trades, port, corners },
  };
}
