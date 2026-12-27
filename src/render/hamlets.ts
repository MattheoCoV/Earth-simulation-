import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { FARM_HOMES } from '../society/farms';
import { farmHomes } from '../society/homes';
import type { Waterways } from '../world/waterways';
import type { Kind } from './buildings';
import { type Lane, streets, village } from './village';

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

export interface FarmPlan {
  homes: HamletHome[];
  /** Les ruelles d'un petit village (vide : une simple ferme). */
  lanes: Lane[];
  /** Où s'arrêtent les maisons : les champs commencent juste après. */
  yard: number;
}
const plans = new WeakMap<Waterways, Map<string, FarmPlan>>();

/**
 * Une ferme lointaine, ou le petit village qu'elle est devenue : la première maison est là depuis le début, les autres
 * s'ajoutent sans que rien ne bouge. Un village a des ruelles et, dès qu'il a dix maisons, un lieu où l'on se réunit.
 */
export function farmPlan(t: TribeView, f: TribeView['farms'][number], waters: Waterways): FarmPlan {
  // On y bâtit comme au bourg, avec un peu de retard : la part de maisons en dur et à étage est la même, moins ce qui n'est pas encore arrivé là.
  const town = Math.max(1, Math.floor(t.homes + 1e-6) - farmHomes(t)), share = (n: number) => Math.round(Math.min(1, n / town) * 8) / 10;
  const solid = share(t.better.solid), tall = share(t.better.storeys) * 0.5, seed = seedOf(t, f), { tradition } = t.culture;
  const key = `${tradition}/${seed}/${f.x},${f.y}/${f.homes}/${solid}/${tall}/${t.hallKind}`;
  let known = plans.get(waters);
  if (!known || known.size > 600) plans.set(waters, (known = new Map()));
  let plan = known.get(key);
  if (plan) return plan;
  const homes = scatter(seed, Math.min(FARM_HOMES, f.homes), 0.09, 0.076, dryFrom(f, waters));
  let lanes: Lane[] = [], yard = FARM_YARD;
  if (f.homes > FARM_HOMES) {
    const dry = (x: number, y: number, margin: number) => !waters.afloat(f.x + x, f.y + y, margin);
    const first = homes.slice(), seats = village(tradition, seed % 997, 60, dry).filter((h) => first.every((o) => Math.hypot(o.x - h.x, o.y - h.y) > 0.105));
    for (const h of seats.slice(0, f.homes - homes.length)) {
      const luck = hash(seed + homes.length, 210);
      homes.push({ kind: luck < tall ? 'etage' : luck < solid ? 'cite' : homes.length % 3 ? 'village' : 'ferme', x: h.x, y: h.y, rot: h.rot, size: 0.084 * h.size });
    }
    yard = homes.reduce((m, h) => Math.max(m, Math.hypot(h.x, h.y / 0.86)), 0) + 0.07;
    lanes = streets(homes.map((h) => ({ ...h, size: 1 })), yard, 0.045);
    if (homes.length >= 10 && dry(0.23, -0.04, 0.05)) homes.push({ kind: t.hallKind === 'temple' ? 'temple' : 'palais', x: 0.23, y: -0.04, size: 0.105, rot: -0.7 });
  }
  known.set(key, (plan = { homes, lanes, yard }));
  return plan;
}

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
