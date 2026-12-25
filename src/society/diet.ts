import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { remember } from './diplomacy';
import { will } from './polity';
import { realmOf } from './realm';
import { Job, countJob } from './trades';

/**
 * La fin du Moyen Âge : l'assemblée du royaume, la grande charte, et les soldats que l'on paie toute l'année.
 *
 * Lois du monde :
 * - la guerre coûte plus que ce que donnent les terres du roi. Pour prendre plus, il doit demander : il réunit ceux qui prient,
 *   ceux qui se battent, et les villes, qui ont l'argent (Paris, 1302 ; Westminster, 1295) ;
 * - des seigneurs en colère viennent à l'assemblée avec leurs chevaliers, et font signer au roi ce qu'il n'a pas le droit de faire
 *   (Runnymede, 1215). Ce n'est pas la liberté pour tous, mais c'est écrit ;
 * - avec un impôt qui revient chaque année, le roi garde des soldats en temps de paix. Ils ne rentrent plus pour la moisson.
 *   Sans solde, ils ne rentrent pas non plus : ils se servent.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** On siège dix jours. */
const DAYS = 10;
/** Ce que coûte un soldat pendant un mois, en argent. */
const PAY = 1.6;

export function freshDiet() {
  return {
    /** Jours d'assemblée qui restent, la dernière, et combien il y en a eu. */
    diet: 0,
    dietAt: -1e9,
    diets: 0,
    /** Le roi a signé ce qu'il n'a plus le droit de faire. */
    pledged: false,
    /** Il garde des soldats toute l'année, payés par l'impôt du royaume. */
    standing: false,
    /** Mois de solde qui manquent. */
    arrears: 0,
  };
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;

/** Qui vient siéger : les seigneurs, ceux qui prient, ceux qui comptent. */
export const sitsInDiet = (p: People, t: Tribe, i: number, hour: number) =>
  t.diet > 0 && hour >= 8 && hour < 13 && p.age[i] >= 20 && (i === t.chief || p.job[i] === Job.Knight || p.job[i] === Job.Priest || p.job[i] === Job.Monk || p.job[i] === Job.Merchant || p.job[i] === Job.Scribe || p.job[i] === Job.Scholar || i % 9 === 0);

export function dailyDiet(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const K of p.tribes) {
    if (K.diet > 0) {
      if (K.population <= 0 || K.besieged >= 0 || K.rank !== 'royaume') K.diet = 0;
      else if (!--K.diet) close(p, K, rng, chronicle, tick);
      continue;
    }
    if (K.population <= 0 || (day + K.id * 37) % 30) continue;
    if (K.rank !== 'royaume') {
      if (K.standing) K.standing = false;
      K.pledged = K.pledged && K.rank !== '' && K.rule === 'chef';
      continue;
    }
    if (K.standing) pay(p, K, rng, chronicle, tick);
    open(p, K, rng, chronicle, tick);
  }
}

const strainOf = (them: Tribe[]) => them.reduce((s, t) => s + t.strain, 0) / Math.max(1, them.length);

function open(p: People, K: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (tick - K.dietAt < (K.pledged ? 3 : 5) * YEAR || K.besieged >= 0 || !K.found.includes('writing') || leaderOf(p, K) < 0) return;
  const them = realmOf(p, K).filter((t) => t !== K && t.population > 0), towns = [K, ...them].filter((t) => t.chartered);
  if (them.length < 3 || !towns.length) return;
  // Il manque d'argent, ou bien les seigneurs grondent.
  const poor = K.silver < (K.atWar.length || K.standing ? 2 : 0.6) * K.population, angry = strainOf(them);
  if (!poor && angry < 0.4) return;
  if (!rng.chance(0.06 + 0.1 * angry + (K.atWar.length ? 0.08 : 0))) return;
  K.diet = DAYS;
  K.dietAt = tick;
  K.diets++;
  const lord = p.names[leaderOf(p, K)], first = !p.tribes.some((t) => t !== K && t.diets) && K.diets === 1;
  chronicle.add(tick, K.diets === 1
    ? `${lord} n’a plus de quoi payer ses guerres. Les prêtres et les seigneurs sont appelés à ${K.city || K.name}, et avec eux, ce qui ne s’était jamais fait, des marchands et des artisans ${towns.length > 1 ? `de ${towns.length} villes` : `de ${nameOf(towns[0])}`}. ${first ? 'C’est la première assemblée du royaume' : 'Le royaume a son assemblée'}, et chacun reste assis avec les siens.`
    : `${lord} réunit pour la ${K.diets}e fois l’assemblée du royaume à ${K.city || K.name}.`, K.id);
}

function close(p: People, K: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const lord = leaderOf(p, K), them = realmOf(p, K).filter((t) => t !== K && t.population > 0);
  if (lord < 0 || !them.length) return;
  const m = p.sex[lord] === 1, king = m ? 'le roi' : 'la reine', angry = strainOf(them), T = will(p, K);
  // Ils ne sont pas venus les mains vides.
  if (!K.pledged && angry > 0.3 && rng.chance(0.35 + angry)) {
    K.pledged = true;
    for (const t of them) (t.strain *= 0.4), (t.tribute *= 0.7);
    K.grudge *= 0.6;
    const first = !p.tribes.some((t) => t !== K && t.pledged);
    chronicle.add(tick, `Les seigneurs sont venus à l’assemblée avec leurs chevaliers, et personne ne rentre avant que ${king} ait signé. ${p.names[lord]} signe : pas d’impôt nouveau sans l’accord du royaume, et plus personne en prison sans avoir été jugé.${first ? ' Un roi obéit à un parchemin : cela ne s’était jamais vu.' : ''}`, K.id);
    return;
  }
  // « Ce qui touche tout le monde doit être accepté par tout le monde. »
  if (rng.chance(Math.max(0.05, angry * 1.2 - 0.1 - (K.atWar.length ? 0.2 : 0)))) {
    for (const t of them) t.strain = Math.min(1, t.strain + 0.05);
    K.grudge = Math.min(1, K.grudge + 0.05);
    chronicle.add(tick, `L’assemblée écoute, compte, et dit non. ${p.names[lord]} renvoie tout le monde sans un mot, et les coffres restent vides.`, K.id);
    return;
  }
  let sum = 0;
  for (const t of them) {
    const part = 0.25 * t.silver;
    t.silver -= part;
    sum += part;
    t.strain = Math.max(0, Math.min(1, t.strain + (K.pledged ? -0.06 : 0.03)));
    if (t.chartered) remember(t, K, 'assemblée', 0.08, 'on nous a demandé notre avis', tick, 0.8);
  }
  K.silver += sum;
  // Un impôt chaque année, et des soldats toute l'année.
  if (!K.standing && K.diets >= 2 && (K.atWar.length || tick - K.attackedAt < 15 * YEAR || K.lastRaid > tick - 15 * YEAR) && 1.3 - T.generosity > rng.next()) {
    K.standing = true;
    K.arrears = 0;
    const first = !p.tribes.some((t) => t !== K && t.standing);
    chronicle.add(tick, `L’assemblée accorde un impôt qui reviendra chaque année. Avec lui, ${p.names[lord]} paie des soldats même quand il n’y a pas de guerre : ils ont une solde, une caserne et un tambour${first ? ', et les seigneurs regardent leurs quarante jours de service comme une vieille chose' : ''}.`, K.id);
  } else chronicle.add(tick, `Après dix jours de discours, l’assemblée accorde l’impôt. ${K.pledged ? 'C’est écrit : une seule fois, et pour la guerre seulement' : 'Les villes paient, les seigneurs font la grimace'}.`, K.id);
}

/** Le 1er du mois, la solde. */
function pay(p: People, K: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const them = realmOf(p, K).filter((t) => t !== K && t.population > 0);
  for (const t of them) {
    const part = Math.min(0.05 * t.population, 0.03 * t.silver);
    t.silver -= part;
    K.silver += part;
  }
  const men = countJob(p, K, Job.Soldier), due = PAY * men;
  if (K.silver >= due) return void ((K.silver -= due), (K.arrears = Math.max(0, K.arrears - 1)));
  K.silver = 0;
  if (++K.arrears < 5 || men < 3) return;
  // Sans solde, ils vivent sur le pays.
  K.standing = false;
  K.arrears = 0;
  const prey = [K, ...them][rng.int(them.length + 1)];
  prey.grain *= 0.75;
  prey.reserved = Math.min(prey.reserved, prey.grain);
  prey.strain = Math.min(1, prey.strain + 0.2);
  prey.grudge = Math.min(1, prey.grudge + 0.15);
  if (prey !== K) remember(prey, K, 'routiers', -0.25, 'ses soldats nous ont pillés', tick, 0.8);
  chronicle.add(tick, `Cinq mois sans solde. Les soldats ${K.city ? `de ${K.city}` : `de la tribu ${K.name}`} ne rentrent pas chez eux : ils vont de ferme en ferme${prey !== K ? ` chez la tribu ${prey.name}` : ''} et prennent le grain, les poules et ce qui brille.`, K.id);
}

/** Pour la fiche. */
export interface DietView {
  sitting: number;
  diets: number;
  pledged: boolean;
  standing: boolean;
  /** Des remparts en étoile (voir castles.ts). */
  bastions: boolean;
}
export const NO_DIET: DietView = { sitting: 0, diets: 0, pledged: false, standing: false, bastions: false };
export const dietView = (t: Tribe): DietView => (t.diets || t.standing || t.pledged || t.bastions ? { sitting: t.diet, diets: t.diets, pledged: t.pledged, standing: t.standing, bastions: t.bastions } : NO_DIET);
