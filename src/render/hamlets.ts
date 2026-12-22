import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Kind } from './buildings';

/** Une maison d'un hameau, par rapport à son centre (en cases). */
export interface HamletHome {
  kind: Kind;
  x: number;
  y: number;
  size: number;
  rot: number;
}

/** Place dégagée autour d'un hameau. */
export const HAMLET_RADIUS = 0.24;

/** Trois à cinq maisons posées sans ordre : les plus hautes à ceux qui chassent, les autres à ceux qui vivent de la terre. */
export function hamletHomes(t: Pick<TribeView, 'id'>, h: TribeView['hamlets'][number]): HamletHome[] {
  const seed = Math.floor(h.x) * 31 + Math.floor(h.y) * 977 + t.id;
  const kind: Kind = h.need === 'nourriture' || h.need === 'vêtements' ? 'chasse' : 'ferme';
  const out: HamletHome[] = [];
  const wanted = 3 + Math.floor(hash(seed, 1) * 3);
  for (let k = 0; k < 40 && out.length < wanted; k++) {
    const a = hash(seed, 10 + k) * Math.PI * 2, r = 0.05 + hash(seed, 60 + k) * 0.13;
    const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.85;
    if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 0.1)) continue;
    out.push({ kind: out.length % 3 === 2 ? 'ferme' : kind, x, y, size: 0.062 + 0.018 * hash(seed, 110 + k), rot: hash(seed, 160 + k) * Math.PI * 2 });
  }
  return out;
}
