import { hash } from '../core/hash';
import { dodge, roadPath, type RoadEnd } from '../world/roads';
import type { Waterways } from '../world/waterways';
import { farmRadius } from '../society/homes';
import type { Monument } from '../society/monuments';
import { EDIFICES, yardOf } from './edifices';
import { LINES, type Line, type LineKind } from './lines';

/**
 * Le tracé de ce qui relie les villes modernes, et ce qui y roule. Partagé par la carte, la vue en relief et les chantiers.
 * Une voie ferrée part de la gare, évite les villes, les usines et les fermes, et passe les rivières de face, là où un pont peut tenir.
 */
type Pt = [number, number];
interface Town extends RoadEnd {
  population: number;
  farms: { x: number; y: number; homes: number }[];
  hamlets: { x: number; y: number }[];
  sea?: { out?: { x: number; y: number; r: number } };
}
export interface Track {
  path: Pt[];
  /** Distance depuis le départ, en chacun de ses points. */
  at: number[];
  len: number;
}
/** De quel côté du tracé direct passe chaque sorte de ligne : le télégraphe suit les rails sans tomber dessus. */
const ASIDE: Record<LineKind, number> = { rail: 0, fil: -0.11, route: 0.2, fibre: -0.2 };
/** Tous les bâtiments hors les murs regardent un peu de côté (YARD_TURN dans render/mills.ts). */
const YARD_ANGLE = 0.35;
const known = new WeakMap<Waterways, Map<string, Track>>();

export const measure = (path: Pt[]): Track => {
  const at = [0];
  for (let k = 1; k < path.length; k++) at.push(at[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
  return { path, at, len: at[at.length - 1] };
};

/** D'où part une ligne : de sa gare, de son central, ou du bord de la ville. */
function endOf(t: Town, o: Town, kind: LineKind, monuments: Monument[], W: number): { x: number; y: number; lead: Pt[] } {
  const near = (x: number) => x - Math.round((x - t.campX) / W) * W;
  const dx = o.campX - t.campX - Math.round((o.campX - t.campX) / W) * W, dy = o.campY - t.campY, l = Math.hypot(dx, dy) || 1;
  if (kind === 'rail') {
    let best: Monument | null = null, top = -Infinity;
    for (const m of monuments) {
      if (m.tribe !== t.id || m.ruin || !m.works || !LINES.rail.from.includes(m.works.id) || m.built < 0.35) continue;
      const s = ((near(m.x) - t.campX) * dx + (m.y - t.campY) * dy) / l;
      if (s > top) (top = s), (best = m);
    }
    if (best) {
      // Les voies sortent par derrière, sous la verrière (voir render/modern-shapes.ts).
      const w = EDIFICES[best.works!.id].wide, x = near(best.x), ux = Math.sin(YARD_ANGLE), uy = Math.cos(YARD_ANGLE), at = (d: number): Pt => [x - ux * d, best!.y - uy * d];
      const [ox, oy] = at(0.9 * w + 0.2);
      return { x: ox, y: oy, lead: [at(0.1 * w), at(0.5 * w), at(0.9 * w), at(0.9 * w + 0.1)] };
    }
  }
  const r = t.reach + 0.16;
  return { x: t.campX + (dx / l) * r, y: t.campY + (dy / l) * r * 0.9, lead: [] };
}

/** Une ligne d'une ville à elle-même va jusqu'à son avant-port (voir outport.ts). */
function quaysOf(t: Town): Town {
  const o = t.sea?.out;
  return o ? { ...t, id: -1, campX: o.x, campY: o.y, reach: o.r } : t;
}

export function trackOf(l: Pick<Line, 'kind' | 'a' | 'b'>, tribes: Town[], monuments: Monument[], W: number, waters: Waterways): Track {
  const A = tribes[l.a], B = l.a === l.b ? quaysOf(A) : tribes[l.b], from = endOf(A, B, l.kind, monuments, W), to = endOf(B, A, l.kind, monuments, W);
  const turn = Math.round((to.x - from.x) / W) * W;
  to.x -= turn;
  to.lead = to.lead.map(([x, y]) => [x - turn, y]);
  const dx = to.x - from.x, dy = to.y - from.y, len = Math.max(0.05, Math.hypot(dx, dy)), ux = dx / len, uy = dy / len;
  // Tout ce qui se trouve sur son chemin : [le long du trajet, sur le côté, rayon].
  const blocks: [number, number, number][] = [];
  const add = (x: number, y: number, r: number) => {
    x -= Math.round((x - from.x) / W) * W;
    const a = (x - from.x) * ux + (y - from.y) * uy, b = (y - from.y) * ux - (x - from.x) * uy;
    if (a < -r || a > len + r || Math.abs(b) > r + 0.6) return;
    // On part parfois d'une cour serrée contre une autre.
    if (Math.hypot(a, b) < r || Math.hypot(a - len, b) < r) return;
    blocks.push([Math.round(a * 50) / 50, Math.round(b * 50) / 50, Math.round(r * 20) / 20]);
  };
  for (const t of tribes) {
    if (t.population <= 0) continue;
    add(t.campX, t.campY, t.reach + 0.12);
    for (const f of t.farms) if (f.x !== B.campX || f.y !== B.campY) add(f.x, f.y, farmRadius(f));
    for (const h of t.hamlets) add(h.x, h.y, 0.24);
  }
  for (const m of monuments) if (!(m.ruin && m.works)) add(m.x, m.y, yardOf(m) + 0.04);
  let tracks = known.get(waters);
  if (!tracks) known.set(waters, (tracks = new Map()));
  const key = `${l.kind}/${from.x.toFixed(2)},${from.y.toFixed(2)}/${to.x.toFixed(2)},${to.y.toFixed(2)}/${blocks.join(';')}`;
  const old = tracks.get(key);
  if (old) return old;
  if (tracks.size > 200) tracks.clear();

  const n = Math.max(3, Math.ceil(len * 12)), aside = ASIDE[l.kind], wave = l.kind === 'route' ? 0.05 : 0.08, side = new Map<(typeof blocks)[number], number>();
  const line: Pt[] = Array.from({ length: n + 1 }, (_, k) => {
    const f = k / n, a = f * len, ease = Math.min(1, 5 * Math.min(f, 1 - f));
    return [a, aside * ease + Math.sin(Math.PI * f) * wave * Math.sin(a * 1.3 + l.a + l.b)];
  });
  for (const b of blocks) {
    const near = line.reduce((m, p) => (Math.abs(p[0] - b[0]) < Math.abs(m[0] - b[0]) ? p : m));
    side.set(b, near[1] >= b[1] ? 1 : -1);
  }
  for (let turn = 0; turn < 7; turn++) {
    for (const b of blocks)
      for (let k = 1; k < n; k++) {
        const p = line[k], along = p[0] - b[0];
        if (Math.abs(along) >= b[2]) continue;
        const s = side.get(b)!, out = Math.sqrt(b[2] * b[2] - along * along);
        if ((p[1] - b[1]) * s < out) p[1] = b[1] + s * out;
      }
    // Un train ne tourne pas à angle droit : on arrondit, sauf au dernier passage.
    if (turn < 6) for (let pass = 0; pass < 3; pass++) for (let k = 1; k < n; k++) line[k][1] = (line[k - 1][1] + 2 * line[k][1] + line[k + 1][1]) / 4;
  }
  const path: Pt[] = [...from.lead, ...line.map(([a, b]): Pt => [from.x + ux * a - uy * b, from.y + uy * a + ux * b]), ...[...to.lead].reverse()];
  // Le virage à la sortie des quais.
  for (let pass = 0; pass < 10; pass++) for (let k = 2; k < path.length - 2; k++) if (k < 9 || k > path.length - 10) path[k] = [(path[k - 1][0] + 2 * path[k][0] + path[k + 1][0]) / 4, (path[k - 1][1] + 2 * path[k][1] + path[k + 1][1]) / 4];
  const track = measure(dodge(path, waters));
  tracks.set(key, track);
  return track;
}

const roadsKnown = new WeakMap<Pt[], Track>();
/** Une route ordinaire entre deux villes, mesurée. */
export function roadTrack(A: RoadEnd, B: RoadEnd, W: number, waters: Waterways): Track {
  const path = roadPath(...((A.id < B.id ? [A, B] : [B, A]) as [RoadEnd, RoadEnd]), W, waters);
  let t = roadsKnown.get(path);
  if (!t) roadsKnown.set(path, (t = measure(path)));
  return t;
}

/** Un point de la ligne, à cette distance du départ, et vers où elle va. */
export interface Pose {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Où il en est de la ligne, en cases depuis le départ. */
  d: number;
}
export function poseAt(t: Track, d: number, back = false, aside = 0): Pose {
  const s = Math.max(0, Math.min(t.len, d));
  let lo = 0, hi = t.at.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t.at[mid] <= s) lo = mid;
    else hi = mid;
  }
  const [ax, ay] = t.path[lo], [bx, by] = t.path[hi], span = t.at[hi] - t.at[lo] || 1, f = (s - t.at[lo]) / span, k = back ? -1 : 1;
  const ux = ((bx - ax) / span) * k, uy = ((by - ay) / span) * k;
  return { x: ax + (bx - ax) * f - uy * aside, y: ay + (by - ay) * f + ux * aside, dx: ux, dy: uy, d: s };
}

/** Un wagon, une voiture : où il est, vers où il va, ce que c'est. */
export interface Rolling extends Pose {
  kind: 'loco' | 'wagon' | 'motrice' | 'voiture' | 'auto' | 'camion';
  /** Pour la couleur et pour que deux voitures ne se ressemblent pas. */
  tone: number;
  /** Garée. */
  still?: boolean;
}
/** Écart entre deux wagons, en cases. */
export const COUPLING = 0.076;

/** Les trains d'une ligne à cet instant (`time` : temps d'animation, en millisecondes). */
export function trainsOn(t: Track, seed: number, time: number, age: 'vapeur' | 'electrique' | 'rapide'): Rolling[] {
  const out: Rolling[] = [], cars = age === 'rapide' ? 5 : 4, speed = age === 'rapide' ? 0.95 : age === 'electrique' ? 0.6 : 0.42, long = (cars + 1) * COUPLING;
  const run = Math.max(0.2, t.len - long), rest = 3, trip = run / speed + rest, many = Math.max(1, Math.min(3, Math.round(t.len / 4)));
  for (let k = 0; k < many; k++) {
    const u = (time / 1000 + hash(seed, 7) * 90 + (k * 2 * trip) / many) % (2 * trip), back = u >= trip, went = Math.min(run, Math.max(0, (u % trip) - rest / 2) * speed);
    // On démarre et l'on freine doucement.
    const f = went / run, head = long + run * (f * f * (3 - 2 * f) * 0.35 + f * 0.65);
    for (let c = 0; c <= cars; c++) {
      const d = head - (c + 0.5) * COUPLING, p = poseAt(t, back ? t.len - d : d, back);
      out.push({ ...p, kind: c === 0 ? (age === 'vapeur' ? 'loco' : 'motrice') : age === 'vapeur' ? 'wagon' : 'voiture', tone: hash(seed * 13 + k, 3) });
    }
  }
  return out;
}

/** Les voitures sur une route : chacun tient sa droite. `flow` : combien par case de longueur. */
export function carsOn(t: Track, seed: number, time: number, flow: number, lane: number, speed = 0.4): Rolling[] {
  const out: Rolling[] = [], many = Math.min(40, Math.round(t.len * flow));
  for (let k = 0; k < many; k++) {
    const back = k % 2 === 1, own = 0.85 + 0.3 * hash(seed + k, 21), d = (hash(seed + k, 22) * t.len + (time / 1000) * speed * own) % t.len;
    out.push({ ...poseAt(t, back ? t.len - d : d, back, lane), kind: hash(seed + k, 23) < 0.2 ? 'camion' : 'auto', tone: hash(seed + k, 24) });
  }
  return out;
}

/** Un avion en vol : sa place, son cap, son altitude (en cases). */
export interface Flight extends Omit<Pose, 'd'> {
  alt: number;
  jet: boolean;
  tone: number;
  /** Un gros porteur se voit de plus loin (1 : un avion ordinaire). */
  big?: number;
}
/** Les avions en l'air : d'un terrain à l'autre, ou en rond autour du sien quand il est seul au monde. */
export function flights(monuments: Monument[], W: number, time: number): Flight[] {
  const fields = monuments.filter((m) => m.works && (m.works.id === 'aeroport' || m.works.id === 'aerodrome') && m.built >= 1 && !m.ruin && m.works.run > 0.08), out: Flight[] = [];
  for (const m of fields) {
    const jet = m.works!.id === 'aeroport', speed = jet ? 1.1 : 0.55, seed = Math.round(m.x * 37 + m.y * 91);
    let to: Monument | null = null, best = Infinity;
    for (const o of fields) {
      const d = Math.hypot(o.x - m.x - Math.round((o.x - m.x) / W) * W, o.y - m.y);
      if (o !== m && d < best && d > 1) (best = d), (to = o);
    }
    if (!to) {
      const a = (time / 1000) * (speed / 1.8) + seed;
      out.push({ x: m.x + Math.cos(a) * 1.8, y: m.y + Math.sin(a) * 1.4, dx: -Math.sin(a), dy: Math.cos(a) * 0.8, alt: 0.55, jet, tone: hash(seed, 1) });
      continue;
    }
    const dx = to.x - m.x - Math.round((to.x - m.x) / W) * W, dy = to.y - m.y, len = Math.hypot(dx, dy), trip = len / speed, u = (time / 1000 + hash(seed, 2) * 50) % (2 * (trip + 4)), back = u > trip + 4, f = (u % (trip + 4)) / trip;
    if (f > 1) continue;
    const g = back ? 1 - f : f, s = back ? -1 : 1;
    out.push({ x: m.x + dx * g, y: m.y + dy * g, dx: (dx / len) * s, dy: (dy / len) * s, alt: 0.9 * Math.min(1, Math.min(f, 1 - f) * 6), jet, tone: hash(seed, 1) });
  }
  return out;
}
