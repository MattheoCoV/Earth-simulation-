import type { TechId } from '../modern/ids';
import { useOf } from '../modern/state';
import type { People, Tribe } from '../agents/people';
import { FireFirst } from '../agents/people';
import { storePerPerson } from '../mind/store';
import { PRESSING } from './needs';
import { isGrand } from './monuments';
import { hasWork } from './works';

/**
 * Ce qui tient les gens ensemble.
 *
 * Au-delà d'une quarantaine de personnes, une bande de chasseurs-cueilleurs se dispute et se coupe en deux.
 * Un village peut grandir bien plus, mais seulement si quelque chose le tient ensemble : des champs qu'on ne
 * veut pas quitter, des rites, un grenier commun, des coutumes, un chef qu'on écoute.
 * Sans écriture ni lois, la tension devient forte entre 127 et 158 personnes, quand tout le monde doit se connaître
 * (Alberti, PLoS ONE, 2014). Mais aucun nombre n'oblige un village à se séparer : on y a ses champs et sa maison.
 * On ne le quitte que si l'on a faim, ou si l'on ne supporte plus ceux qui commandent. Au-delà de ce que ses liens
 * tiennent ensemble, il est seulement plus fragile : la colère y suffit pour que des familles s'en aillent.
 *
 * Une cité va plus loin : des scribes et des lois remplacent la mémoire de chacun, un rempart dit qui est dedans,
 * un conseil ou une assemblée donne à chacun sa part des décisions (voir laws.ts et polity.ts).
 *
 * Rien n'est acquis : à la mort d'un chef respecté, ou quand le grenier est vide, la limite baisse,
 * et un village mécontent peut se déchirer.
 */
export const BAND_SIZE = 40;

/** À partir de cette taille, un village entre dans la chronique comme un grand village. */
export const BIG_VILLAGE = 80;

/** Job.Scribe (voir trades.ts, qui importe ce module). */
const SCRIBE = 6;

const CUSTOMS = ['music', 'burial', 'ochre', 'jewel', 'count'] as const;

/** Ce qui fait une nation, technologie par technologie. */
const NATION: [TechId, number, string][] = [
  ['ecole', 260, 'ses écoles'],
  ['droits', 220, 'les droits de chacun'],
  ['gazette', 160, 'ses journaux'],
  ['radio', 200, 'sa radio'],
  ['television', 240, 'sa télévision'],
  ['regiments', 90, 'son drapeau'],
  ['locomotive', 120, 'son chemin de fer'],
  ['syndicats', 120, 'ses syndicats'],
  ['antibiotiques', 120, 'ses hôpitaux'],
  ['mobile', 200, 'le téléphone dans chaque poche'],
];

export interface Cohesion {
  /** Nombre de personnes que ces liens tiennent bien ensemble : une bande se sépare au-delà, un village devient fragile. */
  limit: number;
  /** Ce qui les tient ensemble, en mots, du plus fort au plus faible. */
  bonds: string[];
}

export const isVillage = (t: Tribe) => (t.fireFirsts & FireFirst.Village) !== 0;

export function cohesion(p: People, t: Tribe): Cohesion {
  const bonds: [number, string][] = [];
  const customs = CUSTOMS.filter((c) => t.found.includes(c)).length;
  bonds.push([customs * 3, 'ses coutumes']);
  if (isVillage(t)) {
    bonds.push([25, 'ses champs']);
    bonds.push([25 * t.beliefs.reduce((m, b) => Math.max(m, b.strength), 0), 'ses rites']);
    bonds.push([20 * Math.min(1, storePerPerson(t) / 6), 'son grenier']);
    const chief = t.chief >= 0 && p.alive[t.chief] ? p.prestige[t.chief] : 0;
    bonds.push([20 * Math.min(1, chief / 2.5), 'le respect de son chef']);
    if (t.hall >= 0.7) bonds.push([15, t.hallKind === 'temple' ? 'son temple' : 'son palais']);
    if (t.wall >= 0.7) bonds.push([10, 'son rempart']);
    if (t.canal >= 0.5) bonds.push([15 * t.canal, 'ses canaux']);
    if (t.aqueduct >= 0.7) bonds.push([10, 'son aqueduc']);
    if (t.found.includes('seal')) bonds.push([10, 'ses sceaux']);
    if (scribes(p, t)) bonds.push([90, 'ses scribes']);
    const shared = Math.max(0, ...Object.values(t.flock));
    if (shared > 0.35) bonds.push([25 * shared, 'sa religion']);
    const great = p.monuments.filter((m) => m.tribe === t.id && m.built >= 1 && !m.ruin && isGrand(m)).length;
    if (great) bonds.push([15 * great, great > 1 ? 'ses monuments' : 'son monument']);
    if (hasWork(p, t, 'sanctuaire')) bonds.push([25, 'son grand sanctuaire']);
    if (t.chartered) bonds.push([20, 'sa charte']);
    if (t.market > 0.1) bonds.push([20 * t.market, 'son marché']);
    if (t.comfort > 0.2) bonds.push([25 * t.comfort, 'la vie douce qu’on y mène']);
    const songs = p.epics.filter((e) => e.sung[t.id] && !e.sung[t.id].hostile).length;
    if (songs) bonds.push([6 * Math.min(3, songs), songs > 1 ? 'ses grands chants' : 'son grand chant']);
    if (t.school > 0.5) bonds.push([10, 'son école']);
    if (t.laws.length) bonds.push([12 * t.laws.length, t.laws.length > 1 ? 'ses lois' : 'sa loi']);
    // Une ville de deux mille personnes ne tient plus par ceux que l'on connaît, mais par ce que l'on apprend, lit et écoute tous ensemble.
    if (t.modern.open) for (const [id, n, what] of NATION) bonds.push([n * useOf(t, id), what]);
    // Qui décide avec les autres accepte mieux de vivre avec eux.
    if (t.rule === 'conseil') bonds.push([15, 'son conseil']);
    if (t.rule === 'citoyens') bonds.push([45, 'le vote de ses citoyens']);
  }
  bonds.sort((a, b) => b[0] - a[0]);
  return {
    // La colère contre un chef qui garde le grain défait ce que le reste avait noué.
    limit: Math.round(Math.max(BAND_SIZE, BAND_SIZE + bonds.reduce((s, [n]) => s + n, 0) - 60 * t.grudge)),
    bonds: bonds.filter(([n]) => n >= 5).map(([, w]) => w),
  };
}

/** La tribu a-t-elle quelqu'un dont c'est le métier d'écrire ? */
export const scribes = (p: People, t: Tribe) => t.found.includes('writing') && (p.members[t.id] ?? []).some((i) => p.alive[i] && p.job[i] === SCRIBE);

export type SplitReason = 'entente' | 'terres' | 'colère';
/** À partir de là, la colère contre le chef ou les riches fait partir des familles. */
const ANGER = 0.45;

/** Pourquoi une partie de la tribu voudrait partir aujourd'hui (null : personne ne part). */
export function splitReason(p: People, t: Tribe): SplitReason | null {
  if (t.population < BAND_SIZE) return null;
  const crowd = t.population / Math.max(1, t.capacity);
  // Les nomades n'ont rien à quitter : ils se séparent dès qu'ils sont trop nombreux ou que le gibier se fait rare.
  if (!isVillage(t)) return t.population >= cohesion(p, t).limit ? 'entente' : crowd > 0.9 ? 'terres' : null;
  // Un village grandit tant que ses champs et ses fermes le nourrissent.
  // Avec des navires, on n'attend pas la famine pour chercher des terres outre-mer.
  if (crowd > 1.25 && (t.wants.nourriture > PRESSING || t.ships > 0)) return 'terres';
  return t.grudge > ANGER && t.population >= cohesion(p, t).limit ? 'colère' : null;
}
