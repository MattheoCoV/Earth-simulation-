import type { Tribe } from '../agents/people';
import type { TechId } from './ids';
import { useOf } from './state';

/**
 * Ce que deviennent les vieux métiers quand les usines font la même chose, mille fois plus vite.
 * Aucun ne disparaît d'un coup : le nombre de gens qu'une ville en garde baisse avec l'usage de ce qui les remplace,
 * et ceux qui restent changent de nom, d'outils et de clients.
 * (Les numéros sont ceux de Job, dans society/trades.ts, qui lit ce tableau.)
 */
export interface OldJob {
  /** Part qu'on en garde quand ces technologies sont partout (chacune en retire autant). */
  less: Partial<Record<TechId, number>>;
  /** Son nom et ce qu'il fait à partir de cet âge, du plus ancien au plus récent. */
  since: [age: number, names: [string, string, string], reason: string][];
  /** La première fois que l'un d'eux ferme boutique. */
  last?: (who: string, il: string, place: string) => string;
}
const KEEPER = 1, POTTER = 2, SMITH = 3, PRIEST = 4, GUARD = 5, SCRIBE = 6, SAILOR = 7, SOLDIER = 8, MERCHANT = 9, WEAVER = 10, SCHOLAR = 11, KNIGHT = 12;

export const OLD_JOBS: Record<number, OldJob> = {
  [KEEPER]: { less: {}, since: [[11, ['magasinier', 'magasinière', 'magasiniers'], 'tient les comptes des entrepôts de la ville'], [15, ['gestionnaire des stocks', 'gestionnaire des stocks', 'gestionnaires des stocks'], 'surveille les réserves sur un écran']] },
  [POTTER]: {
    less: { usine: 0.45, conserves: 0.15, plastique: 0.2 },
    since: [[11, ['faïencier', 'faïencière', 'faïenciers'], 'tourne et peint des assiettes'], [13, ['céramiste', 'céramiste', 'céramistes'], 'fait des carreaux, des lavabos et quelques beaux bols']],
    last: (who, il, c) => `Les assiettes arrivent par caisses entières, toutes pareilles, trois fois moins chères. À ${c}, ${who} éteint son four et accroche une pancarte à la porte. Le lendemain, ${il} demande une place à l’usine, où l’on fait des assiettes.`,
  },
  [SMITH]: {
    less: { usine: 0.4, machinesoutils: 0.2, chaine: 0.15 },
    since: [[11, ['serrurier', 'serrurière', 'serruriers'], 'ajuste, soude et répare'], [14, ['réparateur', 'réparatrice', 'réparateurs'], 'répare ce que l’on n’a pas encore jeté']],
    last: (who, il, c) => `Un marteau d’usine coûte moins cher que le fer dont ${who} faisait les siens. À ${c}, ${il} forge encore une grille, pour le plaisir, puis range l’enclume dans la cour, où les enfants montent dessus.`,
  },
  [PRIEST]: { less: { encyclopedie: 0.2, evolution: 0.15, television: 0.3 }, since: [[11, ['prêtre', 'prêtresse', 'prêtres'], 'marie, enterre et console'], [14, ['prêtre', 'prêtresse', 'prêtres'], 'parle devant des bancs à moitié vides']] },
  [GUARD]: { less: {}, since: [[11, ['gendarme', 'gendarme', 'gendarmes'], 'fait sa ronde en uniforme'], [13, ['policier', 'policière', 'policiers'], 'patrouille, un sifflet dans la poche'], [15, ['policier', 'policière', 'policiers'], 'patrouille, l’oreille collée à sa radio']] },
  [SCRIBE]: { less: { ordinateur: 0.35, internet: 0.2 }, since: [[11, ['greffier', 'greffière', 'greffiers'], 'recopie des actes en trois exemplaires'], [13, ['employé de mairie', 'employée de mairie', 'employés de mairie'], 'tamponne des formulaires derrière un guichet'], [15, ['agent public', 'agente publique', 'agents publics'], 'répond à des messages au nom de la ville']] },
  [SAILOR]: { less: { bateauvapeur: 0.25, conteneurs: 0.45 }, since: [[12, ['matelot', 'matelot', 'matelots'], 'graisse les machines et surveille la jauge']] },
  [SOLDIER]: { less: { satellite: 0.25, drones: 0.25 }, since: [[11, ['soldat', 'soldate', 'soldats'], 'marche au pas dans la cour de la caserne'], [15, ['militaire', 'militaire', 'militaires'], 's’entraîne devant un simulateur']] },
  [MERCHANT]: { less: {}, since: [[11, ['boutiquier', 'boutiquière', 'boutiquiers'], 'pèse, emballe et rend la monnaie'], [14, ['commerçant', 'commerçante', 'commerçants'], 'tient sa boutique, entre deux grandes enseignes']] },
  [WEAVER]: {
    less: { filature: 0.55, plastique: 0.2 },
    since: [[11, ['tailleur', 'couturière', 'tailleurs'], 'coupe et coud sur mesure'], [15, ['styliste', 'styliste', 'stylistes'], 'dessine ce que l’on portera dans six mois']],
    last: (who, il, c) => `Une seule fileuse mécanique fait le travail de quarante rouets, et ne demande pas à manger. ${who} regarde par la fenêtre de la filature de ${c}, longtemps. ${il[0].toUpperCase()}${il.slice(1)} rentre, démonte son métier, et en fait du petit bois pour l’hiver.`,
  },
  [SCHOLAR]: { less: {}, since: [[12, ['professeur', 'professeure', 'professeurs'], 'corrige des copies et cherche le soir'], [14, ['chercheur', 'chercheuse', 'chercheurs'], 'rédige une demande de crédits']] },
  [KNIGHT]: { less: {}, since: [[10, ['officier de cavalerie', 'officière de cavalerie', 'officiers de cavalerie'], 'passe en revue des cavaliers qui ne chargeront plus personne']] },
};

const stage = (job: number, age: number) => OLD_JOBS[job]?.since.filter(([a]) => age >= a).at(-1);
/** Comment ce métier s'appelle à cette époque (null : comme avant). */
export const jobNames = (job: number, age: number): [string, string, string] | null => (age >= 10 ? stage(job, age)?.[1] ?? null : null);
export const jobReason = (job: number, age: number): string => (age >= 10 ? stage(job, age)?.[2] ?? '' : '');

/** Combien une ville garde de ces gens-là, par rapport à autrefois. */
export function keeps(t: Tribe, job: number): number {
  const less = t.modern.open && t.age >= 11 ? OLD_JOBS[job]?.less : undefined;
  if (!less) return 1;
  let k = 1;
  for (const id in less) k -= less[id as TechId]! * useOf(t, id as TechId);
  return Math.max(0.1, k);
}
