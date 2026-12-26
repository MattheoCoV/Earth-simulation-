import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Waterways } from '../world/waterways';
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

/** Cour d'une ferme lointaine : ses champs commencent juste après. */
export const FARM_YARD = 0.15;

/** Trois à cinq maisons posées sans ordre : les plus hautes à ceux qui chassent, les autres à ceux qui vivent de la terre. */
export function hamletHomes(t: Pick<TribeView, 'id'>, h: TribeView['hamlets'][number], waters?: Waterways): HamletHome[] {
  const seed = seedOf(t, h), kind: Kind = h.need === 'nourriture' || h.need === 'vêtements' ? 'chasse' : 'ferme';
  return scatter(seed, 3 + Math.floor(hash(seed, 1) * 3), 0.13, 0.062, dryFrom(h, waters)).map((o, n) => ({ ...o, kind: n % 3 === 2 ? 'ferme' : kind }));
}

/** Les maisons d'une ferme lointaine : la première est là depuis le début, les autres s'ajoutent sans que rien ne bouge. */
export const farmHouses = (t: Pick<TribeView, 'id'>, f: TribeView['farms'][number], waters?: Waterways): HamletHome[] => scatter(seedOf(t, f), f.homes, 0.09, 0.076, dryFrom(f, waters));

const seedOf = (t: Pick<TribeView, 'id'>, h: { x: number; y: number }) => Math.floor(h.x) * 31 + Math.floor(h.y) * 977 + t.id;

/** Personne ne bâtit dans l'eau, ni à la ferme ni à la mine. */
const dryFrom = (at: { x: number; y: number }, waters?: Waterways) => (x: number, y: number) => !waters?.afloat(at.x + x, at.y + y, 0.035);

function scatter(seed: number, wanted: number, spread: number, size: number, dry: (x: number, y: number) => boolean): HamletHome[] {
  const out: HamletHome[] = [];
  for (let k = 0; k < 40 && out.length < wanted; k++) {
    const a = hash(seed, 10 + k) * Math.PI * 2, r = 0.05 + hash(seed, 60 + k) * spread;
    const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.85;
    if (!dry(x, y) || out.some((o) => Math.hypot(o.x - x, o.y - y) < 0.1)) continue;
    out.push({ kind: 'ferme', x, y, size: size + 0.018 * hash(seed, 110 + k), rot: hash(seed, 160 + k) * Math.PI * 2 });
  }
  return out;
}
