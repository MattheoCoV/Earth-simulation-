import type { People, Tribe } from '../agents/people';
import { MODULES, type ModuleId, type RoleId } from './modules';
import { sitesOf, YIELD, type Site } from './ground';

export type NoteKind = 'pose' | 'bati' | 'scene' | 'ne' | 'mort' | 'secours' | 'ferme' | 'rouvre' | 'traite' | 'mairie';
export interface MoonNote {
  what: NoteKind;
  tick: number;
  /** Une phrase courte, déjà écrite, pour l'histoire de la base. */
  text: string;
}
export interface Part {
  id: ModuleId;
  /** Le chantier (0..1). */
  built: number;
  at: number;
}
export interface Hand {
  who: number;
  role: RoleId;
  since: number;
  /** Ne redescendra pas. */
  stay: boolean;
}
/** Une maison sur la Lune, et ceux qui y vivent : de vrais habitants de leur ville. */
export interface Base {
  id: number;
  tribe: number;
  site: number;
  name: string;
  since: number;
  parts: Part[];
  crew: Hand[];
  /** Ce qu'il reste à boire et à manger, en mois d'une personne ; le courant fait et demandé. */
  water: number;
  food: number;
  power: number;
  load: number;
  /** Ce qui attend une fusée pour descendre, et ce qui est arrivé en bas ces derniers mois (moyenne). */
  metal: number;
  gas: number;
  sent: { metal: number; gas: number };
  /** Une panne : tout est éteint jusque-là. */
  dark: number;
  told: number;
  past: MoonNote[];
  born: number;
  lost: number;
  /** Depuis quand elle est vide (-1 : quelqu'un y vit). */
  closed: number;
}
/** Une fusée : trois jours pour monter, trois jours en haut, trois jours pour redescendre. */
export interface Rocket {
  id: number;
  tribe: number;
  /** Où elle va, et si c'est pour y fonder une maison. */
  base: number;
  site: number;
  leg: 'monte' | 'pose' | 'rentre';
  who: number[];
  cargo: ModuleId | '';
  crates: number;
  left: number;
  lands: number;
}
export interface MoonTown {
  name: string;
  since: number;
  mayor: number;
}
export const freshMoon = () => ({
  seed: 0,
  next: 1,
  bases: [] as Base[],
  rockets: [] as Rocket[],
  /** Les noms donnés par les premiers arrivés, endroit par endroit. */
  names: {} as Record<number, string>,
  told: {} as Record<string, number>,
  /** Depuis quand ils sont redescendus : on laisse la place aux autres, et l'on réapprend à monter un escalier. */
  back: {} as Record<number, number>,
  /** Depuis quand la Lune n'est à personne, d'après un traité (-1 : on n'a rien signé). */
  pact: -1,
  town: null as MoonTown | null,
  last: -1e9,
});
export type Moon = ReturnType<typeof freshMoon>;

const NUMBERS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf', 'vingt'];
/** Un petit nombre, en toutes lettres. */
export const spell = (n: number) => NUMBERS[n] ?? String(n);

/** Les fusées mettent trois jours. */
export const TRIP = 3 * 24;

export const siteOf = (p: People, b: { site: number }): Site => sitesOf(p.moon.seed)[b.site];
export const basesOf = (p: People, t: Tribe): Base[] => p.moon.bases.filter((b) => b.tribe === t.id && b.closed < 0);
export const openBases = (p: People): Base[] => p.moon.bases.filter((b) => b.closed < 0);
export const baseOf = (p: People, i: number): Base | undefined => p.moon.bases.find((b) => b.closed < 0 && b.crew.some((h) => h.who === i));
export const handOf = (b: Base, i: number): Hand | undefined => b.crew.find((h) => h.who === i);
/** Est-il sur la Lune, ou en route ? */
export const isAloft = (t: Tribe, i: number): boolean => t.modern.aloft.length > 0 && t.modern.aloft.includes(i);
/** Combien il y en a, finis. */
export const count = (b: Base, id: ModuleId): number => b.parts.reduce((n, x) => n + (x.id === id && x.built >= 1 ? 1 : 0), 0);
export const owns = (b: Base, id: ModuleId): number => b.parts.reduce((n, x) => n + (x.id === id ? 1 : 0), 0);
export const yieldOf = (p: People, b: Base, k: 'eau' | 'gaz' | 'metal' | 'soleil' | 'abri'): number => YIELD[siteOf(p, b).ground][k] ?? 1;
export const beds = (b: Base): number => 4 * count(b, 'sas') + 8 * count(b, 'chambres') + 12 * count(b, 'coupole');
/** Ce que ses modules demandent de monde, rôle par rôle. */
export function posts(b: Base): RoleId[] {
  const out: RoleId[] = ['chef', 'ingenieur', 'pilote'];
  for (const x of b.parts) if (x.id !== 'sas') out.push(...MODULES[x.id].staff);
  return out;
}

export function note(b: Base, what: NoteKind, tick: number, text: string): void {
  b.past.push({ what, tick, text });
  if (b.past.length > 14) b.past.splice(1, 1);
}
/** Quelqu'un est maintenant là-haut (ou en route), ou il est rentré. */
export function lift(p: People, t: Tribe, i: number): void {
  if (!t.modern.aloft.includes(i)) t.modern.aloft.push(i);
  p.post[i] = -1;
}
export function land(p: People, t: Tribe, i: number): void {
  t.modern.aloft = t.modern.aloft.filter((k) => k !== i);
  if (!p.alive[i]) return;
  p.x[i] = p.targetX[i] = t.campX;
  p.y[i] = p.targetY[i] = t.campY;
  p.hunger[i] = Math.min(p.hunger[i], 0.3);
  p.thirst[i] = Math.min(p.thirst[i], 0.3);
}
/** Où l'on range, sur la carte de la planète, quelqu'un qui n'y est pas : tout en haut du monde, une place par base. */
export const nowhere = (W: number, base: number): [number, number] => [(1.5 + base * 3) % W, 0.5];
export const sitesNamed = (p: People, site: number): string => p.moon.names[site] ?? '';
