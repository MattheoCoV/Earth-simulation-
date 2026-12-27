import { dist, type People, type Tribe } from '../agents/people';
import { goesBySea } from '../society/seafaring';
import { RANKS } from './ranks';

/** Ce qui est arrivé à une tour. */
export type PostDeed = 'bati' | 'mieux' | 'vu' | 'tenu' | 'tombe' | 'raid' | 'ferme' | 'repris' | 'foudre' | 'scene';
export interface PostNote {
  what: PostDeed;
  tick: number;
  /** Avec qui (-1 : personne), et de quoi dire le reste : des jours, un rang. */
  who: number;
  n: number;
}

/** Ce qui l'a fait bâtir : un voisin, une rivale (même sous la même couronne), la mer, ou les brigands de la forêt. */
export type Why = 'voisin' | 'rivale' | 'cote' | 'route';

/** Une tour au bout du pays, et ceux qui y vivent. */
export interface Post {
  id: number;
  tribe: number;
  why: Why;
  /** Le voisin qu'elle regarde (-1 : la mer, ou la forêt). */
  over: number;
  x: number;
  y: number;
  rank: number;
  /** Le lieu, dans son nom : « du Corbeau ». */
  spot: string;
  /** Le chantier du rang actuel (0..1). */
  built: number;
  began: number;
  /** De vrais habitants ; la première ou le premier commande. */
  men: number[];
  relief: number;
  /** Depuis quand il n'y a plus rien à craindre (-1 : on craint encore). */
  calm: number;
  /** Depuis quand elle est vide et tombe en ruine (-1 : elle est debout). */
  fallen: number;
  /** Le feu d'alarme brûle jusque-là. */
  lit: number;
  /** L'armée arrêtée devant elle (-1 : aucune). */
  foe: number;
  /** Ce que le péage a rapporté le mois dernier. */
  toll: number;
  last: number;
  past: PostNote[];
}

export const freshBorders = () => ({ list: [] as Post[], next: 1, open: false, told: -1e9 });
export type Borders = ReturnType<typeof freshBorders>;

export const freshPosted = () => ({
  /** Ceux de ses gens qui gardent ses frontières en ce moment (voir borders/). */
  posted: [] as number[],
});

/** Debout, finie, et avec assez de monde pour que quelqu'un soit réveillé. */
export const awake = (o: Post): boolean => o.fallen < 0 && o.built >= 1 && o.men.length >= 2;
export const postOf = (p: People, i: number): Post | undefined => p.borders.list.find((o) => o.men.includes(i));
export const postsOf = (p: People, t: Tribe): Post[] => p.borders.list.filter((o) => o.tribe === t.id && o.fallen < 0);
/** À quel point elle est au complet (0..1). */
export const crewOf = (o: Post): number => Math.min(1, o.men.length / RANKS[o.rank].men);

/** À quelle distance du chemin de A à B se trouve ce point ? */
export function asideOf(o: { x: number; y: number }, ax: number, ay: number, bx: number, by: number, W: number): number {
  const near = (x: number, to: number) => x - Math.round((x - to) / W) * W;
  const x0 = near(ax, bx), px = near(o.x, bx), dx = bx - x0, dy = by - ay, k = Math.max(0, Math.min(1, ((px - x0) * dx + (o.y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - x0 - k * dx, o.y - ay - k * dy);
}

/** Voit-on venir ceux de A, chez B ? La meilleure des tours de B qui regardent de ce côté, ou rien. */
export function lookout(p: People, B: Tribe, A: Tribe, W: number): Post | null {
  if (!B.posted.length) return null;
  let best: Post | null = null;
  for (const o of p.borders.list) {
    if (o.tribe !== B.id || !awake(o) || (best && best.rank >= o.rank)) continue;
    if (o.over === A.id || (o.why === 'cote' && goesBySea(p, A, B, W)) || asideOf(o, A.campX, A.campY, B.campX, B.campY, W) < 0.6 * RANKS[o.rank].sight) best = o;
  }
  return best;
}
/** Ce que cela change pour qui voudrait surprendre B (0 : rien, 1 : impossible sans être vu). */
export function guarded(p: People, B: Tribe, A: Tribe, W: number): number {
  const o = lookout(p, B, A, W);
  return o ? (0.35 + 0.13 * o.rank) * (0.5 + 0.5 * crewOf(o)) : 0;
}
/** Une mine que l'une de ses tours a sous les yeux. */
export const nearPost = (p: People, t: Tribe, at: { x: number; y: number }, W: number): Post | undefined =>
  t.posted.length ? p.borders.list.find((o) => o.tribe === t.id && awake(o) && dist(o.x, o.y, at.x, at.y, W) < 1.6) : undefined;

export function note(o: Post, what: PostDeed, tick: number, who = -1, n = 0): void {
  o.past.push({ what, tick, who, n });
  if (o.past.length > 8) o.past.splice(1, 1);
}

/** Chacun rentre chez soi. */
export function sendHome(p: People, o: Post, who = o.men): void {
  const t = p.tribes[o.tribe], gone = new Set(who);
  o.men = o.men.filter((i) => !gone.has(i));
  t.posted = t.posted.filter((i) => !gone.has(i));
}
/** Elle est vide : le vent s'en occupe. */
export function abandon(p: People, o: Post, tick: number): void {
  sendHome(p, o);
  o.fallen = tick;
  o.foe = -1;
  o.toll = 0;
}
