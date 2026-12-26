import type { Tribe } from '../agents/people';
import type { Simulation } from '../core/simulation';
import { TICKS_PER_YEAR } from '../core/time';
import { isVillage } from './cohesion';

/**
 * La pellicule : une image de la planète par an, pour en revoir toute l'histoire en une minute (voir ui/film.ts).
 * Qui tient quelles terres, où sont les villages, combien ils sont : cela tient en deux ou trois mille octets.
 */
export interface Frame {
  tick: number;
  /** Les terres, case après case : tribu + 1 (0 : personne), puis combien de cases de suite. */
  land: Uint16Array;
  /** Six nombres par peuple vivant (voir FOLK). */
  folk: Float32Array;
  /** Les degrés perdus pendant un âge de glace (absent sur les vieilles images). */
  chill?: number;
}
/** Tribu, village (est, sud), habitants, sorte de lieu (0 camp, 1 village, 2 cité), âge (rang dans AGES, mind/inventions.ts). */
export const FOLK = 6;

/** Au-delà, on n'en garde qu'une sur deux dans la première moitié : une très longue partie ne doit pas peser. */
export const FRAMES = 240;

export function packRuns(owner: (tile: number) => number, n: number): Uint16Array {
  const out: number[] = [];
  for (let k = 0, from = 0; k <= n; k++) {
    if (k < n && k - from < 65535 && owner(k) === owner(from)) continue;
    out.push(owner(from) + 1, k - from);
    from = k;
  }
  return Uint16Array.from(out);
}

export function unpackRuns(runs: Uint16Array, out: Int16Array): Int16Array {
  let at = 0;
  for (let k = 0; k < runs.length; k += 2) {
    out.fill(runs[k] - 1, at, at + runs[k + 1]);
    at += runs[k + 1];
  }
  return out;
}

const placeOf = (t: Tribe) => (t.city ? 2 : isVillage(t) ? 1 : 0);

/** La planète, telle qu'elle est maintenant. */
export function frameOf(s: Simulation): Frame {
  const land = s.people.land, W = s.world.width, H = s.world.height;
  const alive = s.people.tribes.filter((t) => t.population > 0);
  const folk = new Float32Array(alive.length * FOLK);
  alive.forEach((t, k) => folk.set([t.id, t.campX, t.campY, t.population, placeOf(t), t.age], k * FOLK));
  return { tick: s.tick, land: packRuns((k) => (land ? land.holder(k) : -1), W * H), folk, chill: s.climate.chill };
}

/** Une fois par an. */
export function shoot(s: Simulation): void {
  if (s.tick % TICKS_PER_YEAR !== 0 && s.reel.length) return;
  s.reel.push(frameOf(s));
  if (s.reel.length > FRAMES) s.reel = s.reel.filter((_, k) => k % 2 === 0 || k > FRAMES / 2);
}
