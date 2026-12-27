import type { People, Tribe } from '../agents/people';

/**
 * Ce qui mérite une ligne.
 * Quand le monde compte six tribus, un premier troc entre deux camps est un événement. Quand il en compte cinquante, c'est du bruit : la chronique
 * ne garde alors que ce qui touche un vrai village ou une ville. (Rien ne change dans le monde : seulement ce que l'on en raconte.)
 */
const CROWDED = 12, NOTABLE = 60;
export const worthTelling = (p: People, ...who: Tribe[]): boolean => who.some((t) => t.population >= NOTABLE || !!t.city) || p.tribes.filter((t) => t.population > 0).length <= CROWDED;

/** Une ville que d'autres viennent de fonder : elle refait ce que sa mère savait déjà faire. Ses « premières fois » n'en sont pas. */
export const reborn = (p: People, t: Tribe, tick: number): boolean => t.cradle > tick && t.metropolis >= 0 && !!p.tribes[t.metropolis];

/** « polir la pierre, faire des roues ni chasser à l’arc » ou « polir la pierre, à faire des roues et à chasser à l’arc ». */
export const chain = (items: string[], last: string, each = ''): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(`, ${each}`)} ${last} ${each}${items[items.length - 1]}`;

/** Ceux qui se battent : des guerriers tant qu'ils ont des lances, des soldats dès qu'ils ont de la poudre. */
export const troops = (t: Pick<Tribe, 'age'>): string => (t.age >= 9 ? 'soldats' : 'guerriers');

/** Une façon de le dire que l'on n'a pas encore entendue : on les prend l'une après l'autre. */
export function anew(p: People, key: string, ways: string[]): string {
  const k = p.concert.told[key] ?? 0;
  p.concert.told[key] = k + 1;
  return ways[k % ways.length];
}
