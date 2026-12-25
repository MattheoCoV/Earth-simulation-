import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { commune, head, seizePower, shake } from '../society/polity';
import { free } from '../society/realm';
import { buildingsOf, useOf } from './state';

/**
 * Qui commande, au temps des gazettes et des usines.
 *
 * Le jeu ne choisit pas de régime. Il regarde qui décide déjà (voir society/polity.ts), ce que les gens ont lu, s'il y a un parlement,
 * une police, une radio, et il donne à tout cela le nom qui lui va. Ce qui bouge, ce sont les gens : quand la colère monte
 * et que les droits de chacun sont affichés sur les portes, un trône tombe ; quand la peur monte, un homme seul le relève.
 */
export type Regime = '' | 'absolue' | 'eclairee' | 'constitution' | 'republique' | 'democratie' | 'dictature' | 'empire' | 'oligarchie';
export const REGIMES: Record<Exclude<Regime, ''>, [name: string, what: string]> = {
  absolue: ['monarchie absolue', 'Une seule personne décide, et ses soldats rentrent dormir à la caserne. Les autres lisent la gazette.'],
  eclairee: ['despotisme éclairé', 'Une seule personne décide, mais elle invite des philosophes à dîner.'],
  constitution: ['monarchie constitutionnelle', 'Le trône est toujours là. Le parlement aussi, et c’est lui qui paie.'],
  republique: ['république', 'Des citoyens élisent, d’autres attendent encore de pouvoir le faire.'],
  democratie: ['démocratie', 'Tout le monde vote, tout le monde sait lire, et tout le monde se plaint. C’est à cela qu’on la reconnaît.'],
  dictature: ['dictature', 'Une voix à la radio, un portrait dans chaque école, et des voisins qui écoutent aux portes.'],
  empire: ['empire', 'Un seul drapeau sur beaucoup de peuples, dont la plupart n’ont rien demandé.'],
  oligarchie: ['république de notables', 'Quelques familles, une bourse, un port. On vote, entre soi.'],
};

export function regimeOf(p: People, t: Tribe): Regime {
  if (!t.modern.open || useOf(t, 'regiments') + useOf(t, 'gazette') + useOf(t, 'methode') < 0.3) return '';
  const house = buildingsOf(p, t).some((b) => b.works.id === 'parlement' && b.built >= 1);
  if (t.rule === 'chef') {
    if (house) return 'constitution';
    if (useOf(t, 'radio') > 0.2 || (useOf(t, 'droits') > 0.6 && useOf(t, 'usine') > 0.3)) return 'dictature';
    if (t.empire) return 'empire';
    return useOf(t, 'encyclopedie') > 0.3 ? 'eclairee' : 'absolue';
  }
  if (t.rule === 'conseil') return house && useOf(t, 'ecole') > 0.5 ? 'republique' : 'oligarchie';
  return house && useOf(t, 'ecole') > 0.5 ? 'democratie' : 'republique';
}

const YEAR = 360 * 24;

/** Une fois par mois : la rue, et ceux qui en profitent. */
export function politics(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern, place = t.city || `la tribu ${t.name}`, regime = regimeOf(p, t);
  if (!regime || t.atWar.length > 2 || t.besieged >= 0) return;
  const read = useOf(t, 'droits'), once = (k: string) => !p.tribes.some((o) => o.modern.told.includes(k)) && (m.told.push(k), true);

  // Un trône, des gens qui ont lu, et du pain trop cher.
  if (t.rule === 'chef' && read > 0.25 && t.grudge > (regime === 'constitution' ? 0.6 : 0.3) && tick - t.ruleSince > 3 * YEAR && rng.chance(0.05 * read * (1 + 2 * t.grudge) * (1 - 0.5 * Math.min(1, m.fx.ordre)))) {
    const old = head(p, t, false);
    if (!commune(p, t, tick)) return;
    t.grudge = 0.12;
    t.levy *= 0.6;
    shake(t, 0.4);
    chronicle.add(tick, once('revolution')
      ? `Le pain a doublé en un hiver, et la garde passe du côté de la foule. À ${place}, on prend la vieille prison à mains nues : elle ne contenait que sept personnes, mais ce n’est pas la question. ${old[0].toUpperCase()}${old.slice(1)} quitte la ville de nuit, en voiture fermée. Pour la première fois, un peuple entier a renvoyé son maître, et l’a écrit.`
      : regime === 'dictature' ? `La police tire, puis ne tire plus. À ${place}, des gens montent sur les chars, y posent des fleurs, et décrochent le portrait. ${old[0].toUpperCase()}${old.slice(1)} ne commande plus rien.` : `Trois jours de barricades à ${place}, avec des pavés, des lits et une voiture à choux. Au quatrième matin, ${old} n’est plus là, et l’on vote dans une église froide.`, t.id);
    // Ceux qu'elle tenait de force regardent, et comprennent.
    for (const v of p.tribes) if (v.overlord === t.id && v.population > 0 && v.bond !== 'alliance' && rng.chance(0.35)) {
      free(v);
      chronicle.add(tick, `À la nouvelle de ce qui se passe à ${place}, ${v.city || `la tribu ${v.name}`} hisse son propre drapeau.`, v.id);
    }
    return;
  }

  // La peur fait le contraire : une crise, une défaite, et quelqu'un qui parle fort.
  if (t.rule !== 'chef' && useOf(t, 'gazette') > 0.3 && useOf(t, 'usine') > 0.2 && t.grudge > 0.45 && m.level < m.usual - 0.05 && tick - t.ruleSince > 4 * YEAR && rng.chance(0.02 * (1 + useOf(t, 'radio')) * (1 - Math.min(0.8, m.fx.ordre)))) {
    let who = -1, top = 0;
    for (const i of p.members[t.id] ?? []) {
      if (!p.alive[i] || p.age[i] < 28 || p.age[i] > 65 || p.army[i] >= 0) continue;
      const s = p.drive[i] + p.sociability[i] + 1 - p.generosity[i] + 0.3 * Math.min(2, p.prestige[i]);
      if (s > top) (top = s), (who = i);
    }
    if (who < 0) return;
    seizePower(p, t, who, 'chef', tick);
    t.grudge = 0.2;
    const il = p.sex[who] ? 'Il' : 'Elle';
    chronicle.add(tick, once('dictature')
      ? `Tant de gens sans travail, et ${p.names[who]} qui a une réponse à tout : c’est la faute des autres. ${il} promet du pain, de l’ordre et un ennemi. À ${place}, on lui donne tous les pouvoirs pour quatre ans, et les gazettes qui avaient ri sont les premières fermées.`
      : `Une nuit, des camions s’arrêtent devant le parlement de ${place}. Au matin, ${p.names[who]} parle au nom de tous, et personne n’ose demander à qui l’on a demandé.`, t.id);
  }
}
