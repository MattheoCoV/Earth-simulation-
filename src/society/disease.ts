import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_YEAR } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew, worthTelling } from '../events/news';
import { barked } from './exchange';
import { knowsArt } from './scholars';
import { nursed } from './suburb';
import { witness } from './beliefs';
import { feverOdds, feverSpread } from './water';

/**
 * Les épidémies (lois du monde) :
 * - une fièvre naît plus souvent là où l'on vit nombreux et serrés, avec des bêtes ;
 * - elle passe d'une personne à l'autre dans la tribu, et d'une tribu à l'autre quand on se rencontre ;
 * - elle affaiblit surtout les tout-petits, les vieux et ceux qui ont faim ou froid ;
 * - des rues sales la font naître plus souvent ; des égouts et l'eau d'une source la gênent (voir water.ts) ;
 * - qui y a survécu en est protégé pour longtemps, ce qui protège aussi la tribu.
 */

/** Une tribu de 25 personnes voit naître une fièvre environ tous les 30 ans. */
const YEARS_BETWEEN = 30;
/** Après une épidémie, la tribu en est protégée une douzaine d'années. */
const IMMUNE_YEARS = 12;

/** À quel point la fièvre affaiblit cette personne. */
export function feverRisk(p: People, i: number): number {
  const age = p.age[i];
  let r = age < 5 ? 2.2 : age > 50 ? 2 : age < 12 ? 1 : 0.6;
  r += p.hunger[i] * 1.2 + p.cold[i] * 0.8;
  return r * p.sick[i] * nursed(p, p.tribes[p.tribe[i]]);
}

function outbreak(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number, from?: Tribe) {
  t.plague = 1;
  t.plagueDeaths = 0;
  const members = p.members[t.id] ?? [];
  const first = members[rng.int(members.length)];
  if (first === undefined) return;
  p.sick[first] = 1;
  // Dans un monde peuplé, une fièvre dans un hameau n'est plus une nouvelle ; ses morts, si.
  if (!worthTelling(p, t)) return;
  chronicle.add(
    tick,
    from
      ? `Une fièvre gagne la tribu ${t.name}, rapportée d'une rencontre avec la tribu ${from.name}. ${p.names[first]} est le premier à tomber malade.`.replace('est le premier', p.sex[first] ? 'est le premier' : 'est la première')
      : `Une fièvre se déclare dans la tribu ${t.name} : ${p.names[first]} tombe malade.`,
    t.id,
  );
}

/** Une fois par jour : naissance, contagion, guérison. */
export function dailyDisease(p: People, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const members = p.members[t.id] ?? [];
    if (!t.plague) {
      if (tick < t.immuneUntil) continue;
      const crowd = (t.population / 25) * (1 + (t.herd > 2 ? 0.6 : 0) + (t.field > 0 ? 0.4 : 0));
      if (rng.chance((crowd * feverOdds(t) * barked(t) * (knowsArt(t, 'corps', 3) ? 0.7 : 1) * (0.9 + 0.5 * t.mice)) / YEARS_BETWEEN / 360)) outbreak(p, t, rng, chronicle, tick);
      continue;
    }
    // Contagion : chaque malade peut en contaminer d'autres ; les malades guérissent en une douzaine de jours.
    let sick = 0;
    for (const i of members) if (p.sick[i] > 0) sick++;
    const pressure = Math.min(0.5, (sick / Math.max(1, members.length)) * 1.8 * feverSpread(t));
    let still = 0;
    for (const i of members) {
      if (p.sick[i] > 0) {
        p.sick[i] -= 0.08;
        if (p.sick[i] > 0) still++;
        else p.sick[i] = -1; // guéri : on ne retombe pas malade de la même fièvre
      } else if (p.sick[i] === 0 && rng.chance(pressure)) {
        p.sick[i] = 1;
        still++;
      }
    }
    if (still === 0) {
      t.plague = 0;
      t.immuneUntil = tick + IMMUNE_YEARS * TICKS_PER_YEAR;
      for (const i of members) p.sick[i] = 0;
      const n = t.plagueDeaths;
      if (n > 0) witness(t, 'ancetres', Math.min(2, n * 0.3));
      // (Un hameau qui guérit sans perdre personne : une nouvelle quand le monde compte six tribus, plus quand il en compte cinquante.)
      if (n || worthTelling(p, t)) chronicle.add(tick, n ? `La fièvre quitte la tribu ${t.name}. Elle a emporté ${n} ${n > 1 ? 'personnes' : 'personne'}.` : anew(p, 'guéris', [
        `La fièvre quitte la tribu ${t.name} sans faire de morts.`,
        `Chez la tribu ${t.name}, on rouvre les portes et l’on brûle les paillasses. La fièvre est partie, et tout le monde est là pour le dire.`,
        `Le dernier malade de la tribu ${t.name} demande à manger, puis se plaint de la soupe. La fièvre est finie, et personne n’en est mort.`,
      ]), t.id);
    }
  }
}

/** Deux tribus se rencontrent : la fièvre peut passer de l'une à l'autre. */
export function catchDisease(A: Tribe, B: Tribe, rng: Rng, chronicle: Chronicle, tick: number, p: People): void {
  for (const [from, to] of [
    [A, B],
    [B, A],
  ]) {
    if (from.plague && !to.plague && tick >= to.immuneUntil && rng.chance(0.08)) outbreak(p, to, rng, chronicle, tick, from);
  }
}
