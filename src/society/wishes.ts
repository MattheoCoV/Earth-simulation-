import type { People, Tribe } from '../agents/people';
import type { Aimed, AmbitionId } from './ambitions';

/** Ce que l'on garde du peuple choisi (les règles sont dans chosen.ts), et ce qu'une idée suivie change ailleurs. */
export const ADVICE_IDS = ['grandir', 'commercer', 'armer', 'apprendre', 'apaiser'] as const;
export type AdviceId = (typeof ADVICE_IDS)[number];

/** Ce qu'elle veut, et jusqu'à quand. */
export interface Goal extends Aimed {
  id: AmbitionId;
  since: number;
  until: number;
}
export interface Attempt {
  id: AmbitionId;
  title: string;
  tick: number;
  won: boolean;
}
export const freshChosen = () => ({
  tribe: -1,
  since: 0,
  goal: null as Goal | null,
  /** Trois idées, parmi lesquelles choisir, et depuis quand elles sont là. */
  offers: [] as Goal[],
  offered: 0,
  done: [] as Attempt[],
  /** L'idée soufflée qu'il suit en ce moment, jusqu'à quand, et quand on pourra lui parler de nouveau. */
  advice: '' as AdviceId | '',
  until: 0,
  next: 0,
  /** Ce qu'il en a dit la dernière fois. */
  said: '',
});
export type Chosen = ReturnType<typeof freshChosen>;

/** Son peuple suit-il cette idée en ce moment ? */
export const heeds = (p: People, t: Tribe, id: AdviceId): boolean => p.chosen.advice === id && p.chosen.tribe === t.id;
/** Ce qu'une idée suivie change : `k` en plus pour qui la suit (ou en moins), rien pour les autres. */
export const heeded = (p: People, t: Tribe, id: AdviceId, k: number): number => (heeds(p, t, id) ? 1 + k : 1);
