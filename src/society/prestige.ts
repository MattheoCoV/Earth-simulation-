import type { People, Tribe } from '../agents/people';
import type { Chronicle } from '../events/chronicle';
import { describeTraits } from '../mind/personality';

/**
 * Le prestige : ce qui fait qu'une tribu écoute quelqu'un.
 * On le gagne en découvrant, en soignant, en chassant bien, en défendant le camp, en donnant ;
 * il s'efface doucement avec les années. L'âge compte aussi : on écoute les anciens.
 * Le chef est la personne la plus respectée ; quand ce n'est plus elle, la chronique le raconte.
 */

/** Quelqu'un gagne du prestige ; un grand geste reste ce pour quoi on le connaît. */
export function honor(p: People, i: number, amount: number, why?: string): void {
  p.prestige[i] += amount;
  if (why && amount >= 0.1) p.fame[i] = why;
}

/** Ce qui fait l'autorité d'une personne (le chef en place garde un avantage : on ne change pas de chef sans raison). */
function standing(p: People, t: Tribe, i: number): number {
  return p.prestige[i] + Math.min(p.age[i], 60) / 30 + 0.3 * p.sociability[i] + (i === t.chief ? 0.5 : 0);
}

/** La personne la plus respectée de la tribu (adultes seulement), ou -1. */
export function mostRespected(p: People, t: Tribe): number {
  let best = -1, bestScore = -1;
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || p.age[i] < 18) continue;
    const s = standing(p, t, i);
    if (s > bestScore) (bestScore = s), (best = i);
  }
  return best;
}

/** Une fois par jour : le prestige s'efface un peu, et la tribu suit la personne qu'elle respecte le plus. */
export function dailyPrestige(p: People, chronicle: Chronicle, tick: number): void {
  for (let i = 0; i < p.count; i++) if (p.alive[i]) p.prestige[i] *= 0.9993;
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const old = t.chief;
    const next = mostRespected(p, t);
    if (next === old || next < 0) continue;
    t.chief = next;
    if (old < 0 || tick < 24 * 2) continue; // le tout premier chef n'est pas raconté
    const male = p.sex[next] === 1;
    const why = p.fame[next] ? `, ${p.fame[next]},` : p.age[next] >= 45 ? `, ${male ? 'un ancien' : 'une ancienne'},` : `, ${describeTraits(p.traitsOf(next), male)[0]},`;
    const role = male ? 'chef' : 'cheffe';
    const gone = !p.alive[old] || p.tribe[old] !== t.id;
    chronicle.add(
      tick,
      gone
        ? `Après ${p.alive[old] ? 'le départ' : 'la mort'} de ${p.names[old]}, la tribu ${t.name} se tourne vers ${p.names[next]}${why} qui devient ${male ? 'son' : 'sa'} ${role}.`
        : `${p.names[next]}${why} est désormais plus écouté${male ? '' : 'e'} que ${p.names[old]} : ${male ? 'il' : 'elle'} devient ${role} de la tribu ${t.name}.`,
      t.id,
    );
  }
}
