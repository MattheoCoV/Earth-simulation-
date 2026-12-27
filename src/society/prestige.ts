import { bygone } from '../modern/state';
import type { People, Tribe } from '../agents/people';
import type { Chronicle } from '../events/chronicle';
import { describeTraits } from '../mind/personality';
import { isFree } from './bondage';
import { hasLaw, wrong } from './laws';
import { shake, vacancy } from './polity';
import { anew } from '../events/news';
import { feat } from './figures';

/**
 * Le prestige : ce qui fait qu'une tribu écoute quelqu'un.
 * On le gagne en découvrant, en soignant, en chassant bien, en défendant le camp, en donnant ;
 * il s'efface doucement avec les années. L'âge compte aussi : on écoute les anciens.
 * Le chef est la personne la plus respectée ; quand ce n'est plus elle, la chronique le raconte.
 */

/** Ce qui l'a fait connaître, à la suite de son nom : « grand chasseur », « qui a uni deux familles ». */
export const famed = (fame: string | undefined) => (!fame ? '' : /^(a|protège) /.test(fame) ? `qui ${fame}` : fame);

/** Quelqu'un gagne du prestige ; un grand geste reste ce pour quoi on le connaît. */
export function honor(p: People, i: number, amount: number, why?: string): void {
  p.prestige[i] += amount;
  if (!why || amount < 0.1) return;
  p.fame[i] = why;
  feat(p, i, amount, why);
}

/** Ce qui fait l'autorité d'une personne (le chef en place garde un avantage : on ne change pas de chef sans raison). */
function standing(p: People, t: Tribe, i: number): number {
  return p.prestige[i] + Math.min(p.age[i], 60) / 30 + 0.3 * p.sociability[i] + (i === t.chief ? 0.5 + 0.3 * Math.min(2, t.dynasty) : 0) + heirloom(p, t, i);
}

const childOf = (p: People, i: number, parent: number) => parent >= 0 && (p.mother[i] === parent || p.father[i] === parent);

/**
 * Là où le chef a un palais et du grain à lui, il laisse quelque chose à ses enfants : on les écoute avant les autres.
 * Dans une bande où tout se partage, être l'enfant du chef ne compte pas.
 */
function heirloom(p: People, t: Tribe, i: number): number {
  if (t.levy <= 0 && t.hallKind !== 'palais' && t.bond !== 'fief') return 0;
  return t.ruler >= 0 && !p.alive[t.ruler] && childOf(p, i, t.ruler) ? 0.5 + 3 * t.levy + (t.bond === 'fief' ? 1.5 : 0) : 0;
}

/** La personne la plus respectée de la tribu (adultes seulement), ou -1. */
export function mostRespected(p: People, t: Tribe): number {
  let best = -1, bestScore = -1;
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || p.age[i] < 18 || !isFree(p, i)) continue;
    const s = standing(p, t, i);
    if (s > bestScore) (bestScore = s), (best = i);
  }
  return best;
}

/** Un frère, une sœur ou quelqu'un de presque aussi respecté conteste l'héritage : la tribu se partage, et peut se déchirer. */
function dispute(p: People, t: Tribe, old: number, next: number, chronicle: Chronicle, tick: number): void {
  let rival = -1;
  for (const i of p.members[t.id] ?? []) {
    if (i === next || !p.alive[i] || !isFree(p, i) || p.age[i] < 18 || p.caution[i] > 0.5) continue;
    if (!childOf(p, i, old) && p.prestige[i] < p.prestige[next]) continue;
    if (rival < 0 || p.prestige[i] > p.prestige[rival]) rival = i;
  }
  // Une loi dit qui succède : on peut le regretter, on ne le dispute plus.
  if (rival < 0 || hasLaw(t, 'heritage')) return;
  wrong(t, 'heritage', 0.7);
  shake(t, 0.25);
  t.grudge = Math.min(1, t.grudge + 0.3);
  p.prestige[next] *= 0.7;
  const name = p.names[rival], who = name.split(' ')[0] === p.names[old].split(' ')[0] ? `${name}, qui porte le nom du mort,` : name;
  chronicle.add(tick, `${who}${childOf(p, rival, old) ? `, ${p.sex[rival] ? 'frère' : 'sœur'} de ${p.names[next]},` : ''} conteste la succession : la tribu ${t.name} est divisée.`, t.id);
}

/** Une fois par jour : le prestige s'efface un peu, et la tribu suit la personne qu'elle respecte le plus. */
export function dailyPrestige(p: People, chronicle: Chronicle, tick: number): void {
  for (let i = 0; i < p.count; i++) if (p.alive[i]) p.prestige[i] *= 0.9993;
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    // Le dernier chef annoncé : à sa mort, un autre a pu prendre sa place dans la journée.
    const old = t.ruler >= 0 ? t.ruler : t.chief;
    // Un conseil ou des citoyens choisissent eux-mêmes qui les mène (voir polity.ts).
    if (t.rule !== 'chef') continue;
    if (old >= 0 && !p.alive[old] && vacancy(p, t, chronicle, tick, `${p.names[old]} est ${p.sex[old] ? 'mort' : 'morte'}`)) continue;
    const next = mostRespected(p, t);
    if (next < 0) continue;
    t.chief = t.ruler = next;
    if (next === old) continue;
    const heir = old >= 0 && !p.alive[old] && childOf(p, next, old) && (t.levy > 0 || t.hallKind === 'palais' || t.bond === 'fief');
    t.dynasty = heir ? t.dynasty + 1 : 0;
    if (old < 0 || tick < 24 * 2) continue; // le tout premier chef n'est pas raconté
    const male = p.sex[next] === 1, gone = !p.alive[old] || p.tribe[old] !== t.id;
    // (Dans un pays de bourgs et de marchés, on ne se choisit plus un chef parce qu'il court après les cerfs.)
    const feat = t.age >= 7 && /^grande? chasseu/.test(p.fame[next] ?? '') ? '' : famed(p.fame[next]);
    const why = feat ? `, ${feat}${feat.startsWith('qui ') && gone ? '' : ','}` : p.age[next] >= 45 ? `, ${male ? 'un ancien' : 'une ancienne'},` : `, ${describeTraits(p.traitsOf(next), male)[0]},`;
    const role = male ? 'chef' : 'cheffe';
    if (heir) {
      const line = t.dynasty >= 2 ? ` : c'est la ${t.dynasty + 1}e génération de la même famille` : '';
      chronicle.add(tick, `À la mort de ${p.names[old]}, ${male ? 'son fils' : 'sa fille'} ${p.names[next]} hérite de sa place à la tête de la tribu ${t.name}${line}.`, t.id);
      dispute(p, t, old, next, chronicle, tick);
      continue;
    }
    if (bygone(t)) {
      // Pas de vote ici : on s'entend dans un bureau, ou l'on arrive avec des camions.
      const place = t.city || `la tribu ${t.name}`, trait = describeTraits(p.traitsOf(next), male)[0];
      chronicle.add(tick, gone
        ? `Après ${p.alive[old] ? 'le départ' : 'la mort'} de ${p.names[old]}, ceux qui comptent à ${place} s’enferment deux jours, et sortent avec un nom : ${p.names[next]}, ${trait}.`
        : `À ${place}, plus personne ne répond aux lettres de ${p.names[old]}. ${p.names[next]}, ${trait}, prend son bureau, et promet que tout va changer.`, t.id);
      continue;
    }
    const over = `${p.alive[old] ? 'le départ' : 'la mort'} de ${p.names[old]}`;
    const turn = `tribu ${t.name} se tourne vers ${p.names[next]}${why} ${why.startsWith(', qui ') ? 'et' : 'qui'} devient ${male ? 'son' : 'sa'} ${role}.`;
    chronicle.add(
      tick,
      gone
        ? anew(p, 'succession', [
          `Après ${over}, la ${turn}`,
          `Il faut quelqu’un, et vite, après ${over}. La ${turn}`,
          `On a parlé jusqu’au matin de ce que l’on ferait après ${over}. La ${turn}`,
          `Personne ne voulait s’asseoir à la place vide. Après ${over}, la ${turn}`,
          `On pose le bâton de ${p.names[old]} devant ${p.names[next]}${why} et l’on attend. ${male ? 'Il' : 'Elle'} le regarde toute la soirée, puis le ramasse : la tribu ${t.name} a un${male ? '' : 'e'} ${role}.`,
          `Trois veillées, deux disputes, et un silence : ${over} laisse un grand vide. À la fin, la tribu ${t.name} se lève derrière ${p.names[next]}${why} et personne ne demande plus qui commande.`,
        ])
        : `${p.names[next]}${why} est désormais plus écouté${male ? '' : 'e'} que ${p.names[old]} : ${male ? 'il' : 'elle'} devient ${role} de la tribu ${t.name}.`,
      t.id,
    );
  }
}
