import type { PeopleView, TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Flight } from './tracks';
import { AIR_PACE } from '../society/war';
import { RAID_HOURS } from './warfare';

/**
 * Ce qui vole et ce qui éclate au-dessus d'une guerre moderne. Partagé par la carte et la vue en relief :
 * les avions qui tournent au-dessus d'un siège, une attaque venue de loin, les obus qui tombent sur une ville.
 */
type RGB = [number, number, number];
export type Craft = 'avion' | 'jet' | 'drone' | 'fusée';
export interface Flyer extends Flight {
  sort: Craft;
  paint: RGB;
}
/** Un obus qui éclate : où, à quel moment de son éclat (0..1), et sa taille en cases. */
export interface Burst {
  x: number;
  y: number;
  k: number;
  size: number;
}
/** D'où l'on voit arriver un raid, en cases. */
const APPROACH = 6;

const drab = (c: RGB): RGB => [0.35 * c[0] + 58, 0.35 * c[1] + 62, 0.35 * c[2] + 46];
/** Le ventre clair d'un transport : on doit le voir passer au-dessus d'une forêt. */
const light = (c: RGB): RGB => [0.4 * c[0] + 118, 0.4 * c[1] + 116, 0.4 * c[2] + 100];
const planeOf = (t: TribeView): Craft => (t.modern.planes > 1 ? 'jet' : 'avion');

export function warFlights(v: Pick<PeopleView, 'tribes' | 'armies' | 'raids'>, W: number, time: number, tick: number): Flyer[] {
  const out: Flyer[] = [];
  for (const a of v.armies) {
    // Une armée que l'on emporte : l'un derrière l'autre, un peu de côté, comme des oies.
    if (a.air) {
      const { x, y, dx, dy, left, planes } = a.air, gone = Math.max(0, Math.min(left, (tick - a.air.tick) * AIR_PACE)), len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      for (let k = 0; k < planes; k++) {
        const side = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.36, back = Math.ceil(k / 2) * 0.32;
        out.push({ x: x + ux * (gone - back) - uy * side, y: y + uy * (gone - back) + ux * side, dx: ux, dy: uy, alt: 0.75, big: 1.7, jet: planeOf(v.tribes[a.tribe]) === 'jet', tone: 0, sort: planeOf(v.tribes[a.tribe]), paint: light(v.tribes[a.tribe].color) });
      }
      continue;
    }
    const n = a.park.planes + a.park.drones;
    if (!n || (a.state !== 'siège' && a.state !== 'bataille') || a.fleet.length) continue;
    const T = v.tribes[a.target], A = v.tribes[a.tribe], own = a.target === a.tribe;
    for (let k = 0; k < Math.min(5, n); k++) {
      const plane = k < a.park.planes, sort: Craft = plane ? planeOf(A) : 'drone', speed = sort === 'jet' ? 1 : plane ? 0.6 : 0.35, r = (own ? 0.7 : 1.15) + 0.28 * k, turn = (time / 1000) * (speed / r) * (own ? -1 : 1) + hash(a.id, k + 3) * 6.3;
      const s = own ? -1 : 1;
      out.push({ x: T.campX + Math.cos(turn) * r, y: T.campY + Math.sin(turn) * r * 0.86, dx: -Math.sin(turn) * s, dy: Math.cos(turn) * 0.86 * s, alt: plane ? 0.42 + 0.1 * k : 0.24 + 0.05 * k, jet: sort === 'jet', tone: 0, sort, paint: drab(A.color) });
    }
  }
  for (const r of v.raids) {
    const f = (tick - r.tick) / RAID_HOURS, A = v.tribes[r.from], B = v.tribes[r.to];
    if (f < 0 || f > 1 || !A || !B) continue;
    let dx = B.campX - A.campX;
    dx -= Math.round(dx / W) * W;
    const dy = B.campY - A.campY, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, far = Math.min(APPROACH, len), n = Math.min(6, r.planes);
    for (let k = 0; k < n; k++) {
      const late = 0.03 * Math.ceil(k / 2), side = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.24;
      // On arrive, on passe au-dessus de la ville, et l'on continue tout droit ; une fusée, elle, tombe.
      const rocket = r.kind === 'fusées', at = rocket ? (f - late - 0.45) / 0.45 : (f - late - 0.5) / 0.5;
      if (rocket ? at > 0 || at < -1 : Math.abs(at) > 1) continue;
      const d = at * far, alt = rocket ? 2.2 * -at * (1 + 0.6 * (1 + at)) : r.kind === 'drones' ? 0.32 : 0.7;
      out.push({ x: B.campX + ux * d - uy * side, y: B.campY + uy * d + ux * side, dx: ux, dy: uy, alt, jet: r.kind === 'bombes' && planeOf(A) === 'jet', tone: 0, sort: rocket ? 'fusée' : r.kind === 'drones' ? 'drone' : planeOf(A), paint: drab(A.color) });
    }
  }
  return out;
}

export function bursts(v: Pick<PeopleView, 'tribes' | 'armies' | 'raids' | 'battles'>, time: number, tick: number): Burst[] {
  const out: Burst[] = [];
  /** Un coup toutes les onze secondes par canon, comme dans render/armies.ts, jamais deux fois au même endroit. */
  const shells = (seed: number, guns: number, x: number, y: number, r: number) => {
    for (let g = 0; g < Math.min(5, guns); g++) {
      const turn = time / 11000 + hash(seed + g, 9), u = (turn % 1) * 11 - 0.55, k = u / 2.6, shot = Math.floor(turn) * 7 + g + seed;
      if (k < 0 || k > 1) continue;
      const a = hash(shot, 61) * 6.283, d = Math.sqrt(hash(shot, 62)) * r;
      out.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.86, k, size: 0.12 });
    }
  };
  for (const a of v.armies) if (a.park.guns && a.state === 'siège') shells(a.id * 7, a.park.guns, v.tribes[a.target].campX, v.tribes[a.target].campY, 0.95 * v.tribes[a.target].reach + 0.12);
  for (const b of v.battles) {
    if (b.end >= 0 || b.kind === 'mer') continue;
    let guns = 0;
    for (const a of v.armies) if (a.state === 'bataille' && (a.tribe === b.a || a.tribe === b.b)) guns += a.park.guns;
    if (guns) shells(b.id * 7, guns, b.x, b.y, 0.36);
  }
  for (const r of v.raids) {
    const f = (tick - r.tick) / RAID_HOURS, B = v.tribes[r.to], n = Math.min(14, 2 + 2 * r.planes);
    if (!B) continue;
    for (let i = 0; i < n; i++) {
      const seed = r.tick * 3 + r.from * 11 + i, k = (f - 0.42 - 0.2 * hash(seed, 63)) / 0.3;
      if (k < 0 || k > 1) continue;
      const a = hash(seed, 61) * 6.283, d = Math.sqrt(hash(seed, 62)) * (B.reach + 0.25);
      out.push({ x: B.campX + Math.cos(a) * d, y: B.campY + Math.sin(a) * d * 0.86, k, size: 0.15 });
    }
  }
  return out;
}

/** Le nuage d'une bombe, heure par heure : le jour qui se lève (0..1), la hauteur de la colonne et la largeur du chapeau (en cases), et ce qu'il en reste dans le ciel. */
export const CLOUD_HOURS = 40;
export function mushroom(hours: number): { flash: number; height: number; wide: number; thick: number } | null {
  if (hours < 0 || hours > CLOUD_HOURS) return null;
  const grow = 1 - Math.exp(-hours / 5);
  return { flash: Math.max(0, 1 - hours / 1.6), height: 2.1 * grow, wide: 0.35 + 1.05 * grow, thick: Math.min(1, hours / 0.6) * (1 - (hours / CLOUD_HOURS) ** 2) };
}
