import type { PeopleView } from '../../agents/people';
import type { ChronicleEvent } from '../../events/chronicle';
import { shortName } from '../../events/nations';
import type { MomentKind } from '../moments';
import type { StyleId } from './styles';

/**
 * Ce qui mérite une image, ce que l'on y voit, et celles que l'on garde quand le livre est plein.
 */

/** Ce qu'il faut montrer : un endroit, et ce qui vient de s'y passer. */
export interface Shot {
  tick: number;
  tribe: number;
  /** Où, et sur quelle largeur (en cases). */
  x: number;
  y: number;
  span: number;
  /** La ville ou la tribu, et la phrase de la chronique. */
  place: string;
  text: string;
  icon: string;
  weight: number;
  age: number;
  /** Prise par celui qui joue : on ne la retire jamais pour faire de la place. */
  mine?: boolean;
}
/** Une image du livre (le dessin lui-même est rangé à côté, voir store.ts). */
export interface Leaf extends Shot {
  id: number;
  style: StyleId;
}

/** Ce qui se voit bien : une bataille ou un départ, plus qu'une idée. */
const SEEN: Record<string, number> = { swords: 1.5, flag: 1.5, footprints: 1.5, sailboat: 1, flame: 1, rocket: 1.5, plane: 1, train: 1, crown: 0.5, landmark: 1, milestone: 1.5, 'mountain-snow': 1, factory: 0.5, 'book-open': -1, lightbulb: -0.5, scale: -0.5 };
/** À partir de là, on sort les pinceaux (aux premiers âges, où il se passe peu de choses, un feu gardé ou un chant suffit). */
const worth = (age: number) => (age <= 3 ? 6.5 : 9);
const YEAR = 8640;
/** Combien le livre garde d'images prises tout seul, et entre deux de la même ville. */
export const LEAVES = 60;
const APART = 1.5 * YEAR;

/** En dessous, on ne peint pas un lieu mais des gens : quelques silhouettes, de tout près. */
const FEW = 70;
export const CLOSE = 0.8;
/** Une ville, vue d'un peu plus haut. */
const spanOf = (t: { reach: number }) => Math.max(1.4, Math.min(3.4, 1.9 * t.reach + 0.6));

/** Là où ceux d'une petite tribu se serrent le plus (elle marche souvent loin de son camp). */
export function huddle(v: PeopleView, tribe: number): { x: number; y: number } | null {
  const own: number[] = [];
  for (let k = 0; k < v.tribe.length && own.length < FEW; k++) if (v.tribe[k] === tribe) own.push(k);
  let best: number[] = [];
  for (const k of own) {
    const by = own.filter((o) => Math.hypot(v.x[o] - v.x[k], 1.5 * (v.y[o] - v.y[k])) < 0.3 * CLOSE);
    if (by.length > best.length) best = by;
  }
  if (!best.length) return null;
  const mean = (a: ArrayLike<number>) => best.reduce((n, k) => n + a[k], 0) / best.length;
  return { x: mean(v.x), y: mean(v.y) };
}

/** Faut-il garder une image de cette nouvelle ? Et où se mettre ? */
export function shotOf(e: ChronicleEvent, kind: MomentKind, v: PeopleView, own = -1): Shot | null {
  const t = v.tribes[e.tribe];
  if (!t || t.population <= 0) return null;
  const fight = v.battles.find((b) => b.end < 0 && (b.a === t.id || b.b === t.id));
  const weight = kind.weight + (SEEN[kind.icon] ?? 0) + (fight && kind.tone === 'rude' ? 2 : 0) + (t.id === own ? 1.5 : 0);
  if (weight < worth(t.ageRank)) return null;
  const base = { tick: e.tick, tribe: t.id, place: shortName(t), text: e.text, icon: kind.icon, weight, age: t.ageRank };
  if (fight && kind.tone === 'rude') return { ...base, x: fight.x, y: fight.y, span: 1.5 };
  const convoy = kind.icon === 'footprints' ? v.convoys.find((c) => c.tribe === t.id && c.goal === 'fonder') : undefined;
  // (Le jour du départ, la file sort à peine des portes : on prend un peu de la ville avec elle.)
  if (convoy) return { ...base, x: convoy.x, y: convoy.y, span: 2 };
  const folk = t.population < FEW ? huddle(v, t.id) : null;
  if (folk) return { ...base, ...folk, span: CLOSE };
  return { ...base, x: t.campX, y: t.campY, span: spanOf(t) };
}

/** Une ville n'a pas deux images la même année, sauf si la seconde compte bien plus. */
export function wanted(leaves: readonly Leaf[], s: Shot): boolean {
  return s.mine === true || !leaves.some((l) => !l.mine && l.tribe === s.tribe && Math.abs(s.tick - l.tick) < APART && s.weight < l.weight + 2);
}

/** Celle que l'on retire quand il y en a trop : la moins forte, là où elles se serrent dans le temps (-1 : il reste de la place). */
export function spare(leaves: readonly Leaf[], most = LEAVES): number {
  const own = leaves.filter((l) => !l.mine).sort((a, b) => a.tick - b.tick);
  if (own.length <= most) return -1;
  const whole = Math.max(1, own[own.length - 1].tick - own[0].tick) / own.length;
  let least = Infinity, out = -1;
  own.forEach((l, k) => {
    // La toute première et la toute dernière restent.
    if (!k || k === own.length - 1) return;
    const room = Math.min(3, (own[k + 1].tick - own[k - 1].tick) / 2 / whole);
    if (l.weight + 2 * room < least) (least = l.weight + 2 * room), (out = l.id);
  });
  return out;
}
