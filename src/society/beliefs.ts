import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { tellStories } from '../mind/learning';
import { describeTraits } from '../mind/personality';

/**
 * Croyances.
 * Ce qui frappe une tribu (la foudre qui embrase la plaine, une famine, la mort d'un doyen respecté)
 * reste dans les mémoires. Quand le souvenir est fort, un conteur en fait un récit, et la tribu se met
 * à croire en un esprit qu'elle nomme dans sa langue. Rien n'est écrit d'avance : chaque tribu a ses
 * croyances selon ce qu'elle a vécu, et elles changent ses choix :
 * - l'esprit du feu : on veille mieux sur le feu du camp ;
 * - l'esprit qui nourrit : on fait des provisions pour lui faire des offrandes, et on chasse avec mesure ;
 * - les ancêtres : on ne quitte pas facilement l'endroit où ils reposent.
 * Une fois par saison, la tribu se réunit pour un rite : tout le monde se retrouve et se raconte ce qu'il sait.
 * Une croyance qu'aucun événement ne ravive finit par s'oublier (en quelques dizaines d'années).
 */

export type BeliefKind = 'feu' | 'nourriture' | 'ancetres';

export interface Belief {
  kind: BeliefKind;
  /** Nom de l'esprit, dans la langue de la tribu. */
  name: string;
  /** Ferveur (0..1) : ravivée par les événements, elle s'éteint lentement. */
  strength: number;
}

/** Souvenirs marquants qui n'ont pas encore donné de croyance. */
export type Awe = Record<BeliefKind, number>;

export const noAwe = (): Awe => ({ feu: 0, nourriture: 0, ancetres: 0 });

const STORY: Record<BeliefKind, (t: Tribe, name: string, who: string) => string> = {
  feu: (t, n, w) => `${w} raconte que la foudre est la colère de ${n}, l'esprit du feu. Depuis, la tribu ${t.name} veille sur son feu comme sur un être vivant.`,
  nourriture: (t, n, w) => `Après les jours de faim, ${w} dit qu'il faut honorer ${n}, l'esprit qui nourrit. La tribu ${t.name} lui offre désormais une part de sa nourriture et chasse avec mesure.`,
  ancetres: (t, n, w) => `${w} dit que l'esprit des anciens veille sur le camp. La tribu ${t.name} les appelle « ${n} » et n'aime plus quitter l'endroit où ils reposent.`,
};

/** Quelque chose de marquant vient d'arriver à la tribu. */
export function witness(t: Tribe, kind: BeliefKind, amount: number): void {
  const b = t.beliefs.find((x) => x.kind === kind);
  if (b) b.strength = Math.min(1, b.strength + amount * 0.3);
  else t.awe[kind] += amount;
}

export const believes = (t: Tribe, kind: BeliefKind) => t.beliefs.some((b) => b.kind === kind && b.strength > 0.1);

/** Une fois par jour : les souvenirs forts deviennent des croyances, les croyances s'estompent, et les rites. */
export function dailyBeliefs(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const members = p.members[t.id] ?? [];
    for (const kind of Object.keys(t.awe) as BeliefKind[]) {
      t.awe[kind] *= 0.999;
      if (t.awe[kind] < 2) continue;
      // Il faut un conteur : quelqu'un de curieux et de sociable, assez âgé pour être écouté.
      let teller = -1, best = 0;
      for (const i of members) {
        if (p.age[i] < 25) continue;
        const s = p.curiosity[i] + p.sociability[i];
        if (s > best) (best = s), (teller = i);
      }
      if (teller < 0 || !rng.chance(0.05 * best)) continue;
      const name = t.language.word(rng, 2, 2);
      t.beliefs.push({ kind, name, strength: 0.7 });
      t.awe[kind] = 0;
      const trait = describeTraits(p.traitsOf(teller), p.sex[teller] === 1)[0];
      chronicle.add(tick, STORY[kind](t, name, trait ? `${p.names[teller]} (${trait})` : p.names[teller]), t.id);
    }
    for (const b of t.beliefs) b.strength -= 0.00015; // quelques dizaines d'années sans rien qui la ravive (les rites la font durer)
    const lost = t.beliefs.filter((b) => b.strength <= 0);
    for (const b of lost) chronicle.add(tick, `Plus personne dans la tribu ${t.name} ne prie ${b.name} : cette croyance s'est perdue.`, t.id);
    if (lost.length) t.beliefs = t.beliefs.filter((b) => b.strength > 0);

    // Le rite de chaque saison : toute la tribu se réunit et se raconte ce qu'elle sait.
    if (t.beliefs.length && day % 90 === 45) {
      for (const b of t.beliefs) b.strength = Math.min(1, b.strength + 0.01);
      for (const i of members) {
        p.loneliness[i] = 0;
        const j = members[rng.int(members.length)];
        if (j !== i) tellStories(p, j, i);
      }
      if (!t.riteTold) {
        t.riteTold = true;
        chronicle.add(tick, `Pour la première fois, toute la tribu ${t.name} se réunit autour du feu pour honorer ${t.beliefs[0].name}.`, t.id);
      }
    }
  }
}
