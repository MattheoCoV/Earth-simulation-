import type { People, Tribe } from '../agents/people';
import { cure } from './scholars';
import { infantToll } from './water';

/**
 * Combien de temps on vit. La moyenne à la naissance est d'environ trente-cinq ans, mais presque personne ne meurt
 * à trente-cinq ans : beaucoup de petits meurent tôt, et qui atteint l'âge adulte a de bonnes chances de vieillir.
 * Chez les chasseurs-cueilleurs étudiés, l'âge le plus courant de la mort d'un adulte est autour de soixante-dix ans
 * (Gurven et Kaplan 2007, Longevity Among Hunter-Gatherers).
 *
 * La forme de la courbe vient de là : un risque qui tombe vite après la naissance, un fond constant,
 * et un risque qui double tous les huit ans environ. La faim, le froid, la fièvre et la guerre viennent en plus.
 */
const NEWBORN = 0.28;
const NEWBORN_FADES = 1.13;
const ANY_AGE = 0.004;
const OLD = 0.000147;
const OLD_GROWS = 0.086;

/** À partir de cet âge on meurt « de vieillesse », et l'on compte parmi les anciens. */
export const ELDER = 60;
/** Une naissance sur cent coûte la vie à la mère, moins là où l'on sait soigner. */
const CHILDBED = 0.01;

const near = (p: People, who: number, i: number) => who >= 0 && p.alive[who] === 1 && p.tribe[who] === p.tribe[i];

/** Sa grand-mère maternelle, si elle vit avec lui ; sinon l'autre ; -1 si aucune. */
export function grandmother(p: People, i: number): number {
  const m = p.mother[i], f = p.father[i];
  const maternal = m >= 0 ? p.mother[m] : -1, paternal = f >= 0 ? p.mother[f] : -1;
  return near(p, maternal, i) ? maternal : near(p, paternal, i) ? paternal : -1;
}

/**
 * Qui veille sur un petit change ses chances. Sans mère, il en a bien moins ; une grand-mère au camp le nourrit
 * et le garde (Sear et Mace 2008, Who keeps children alive?).
 */
export function childcare(p: People, i: number): number {
  const mother = p.mother[i];
  const orphan = mother >= 0 && !p.alive[mother] ? 2 : 1;
  return orphan * (grandmother(p, i) >= 0 ? 0.7 : 1);
}

/** Risque de mourir dans l'année, sans compter la faim, le froid, la fièvre et les coups. */
export function yearlyRisk(p: People, i: number, t: Tribe): number {
  const age = p.age[i];
  const young = age < 6 ? NEWBORN * Math.exp(-NEWBORN_FADES * age) * infantToll(t) * childcare(p, i) : 0;
  // La médecine des temps modernes : on meurt bien moins au milieu de sa vie, et un peu plus tard à la fin.
  const care = Math.min(1, t.modern.fx.sante);
  return ANY_AGE * (1 - 0.7 * care) + young * cure(t) + OLD * (1 - 0.5 * care) * Math.exp(OLD_GROWS * age);
}

/** Le risque de l'accouchement, pour la mère. */
export const childbedRisk = (t: Tribe) => CHILDBED * cure(t);
