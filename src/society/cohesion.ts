import type { People, Tribe } from '../agents/people';
import { FireFirst } from '../agents/people';
import { storePerPerson } from '../mind/store';

/**
 * Combien de gens peuvent vivre ensemble sans se séparer.
 *
 * Au-delà d'une quarantaine de personnes, une bande de chasseurs-cueilleurs se dispute et se coupe en deux.
 * Un village peut grandir bien plus, mais seulement si quelque chose le tient ensemble : des champs qu'on ne
 * veut pas quitter, des rites, un grenier commun, des coutumes, un chef qu'on écoute.
 * Sans écriture ni lois, on plafonne vers 150 : chez les archéologues, c'est entre 127 et 158 personnes
 * que la tension devient critique dans un groupe où tout le monde doit se connaître (Alberti, PLoS ONE, 2014).
 *
 * Une cité va plus loin : des scribes et des lois remplacent la mémoire de chacun, un rempart dit qui est dedans,
 * un conseil ou une assemblée donne à chacun sa part des décisions (voir laws.ts et polity.ts).
 *
 * Rien n'est acquis : à la mort d'un chef respecté, ou quand le grenier est vide, la limite baisse,
 * et un village trop grand peut se déchirer.
 */
export const BAND_SIZE = 40;

/** À partir de cette taille, un village entre dans la chronique comme un grand village. */
export const BIG_VILLAGE = 80;

/** Job.Scribe (voir trades.ts, qui importe ce module). */
const SCRIBE = 6;

const CUSTOMS = ['music', 'burial', 'ochre', 'jewel', 'count'] as const;

export interface Cohesion {
  /** Nombre de personnes qui peuvent vivre ensemble. */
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
    if (t.found.includes('seal')) bonds.push([10, 'ses sceaux']);
    if (scribes(p, t)) bonds.push([90, 'ses scribes']);
    const shared = Math.max(0, ...Object.values(t.flock));
    if (shared > 0.35) bonds.push([25 * shared, 'sa religion']);
    const great = p.monuments.filter((m) => m.tribe === t.id && m.built >= 1 && !m.ruin).length;
    if (great) bonds.push([15 * great, great > 1 ? 'ses monuments' : 'son monument']);
    if (t.market > 0.1) bonds.push([20 * t.market, 'son marché']);
    if (t.laws.length) bonds.push([12 * t.laws.length, t.laws.length > 1 ? 'ses lois' : 'sa loi']);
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

/** Pourquoi une partie de la tribu voudrait partir aujourd'hui (null : personne ne part). */
export function splitReason(p: People, t: Tribe): 'entente' | 'terres' | null {
  if (t.population < BAND_SIZE) return null;
  if (t.population >= cohesion(p, t).limit) return 'entente';
  // La terre ne nourrit plus tout le monde : les nomades se séparent vite, un village serre les rangs plus longtemps.
  const crowd = t.population / Math.max(1, t.capacity);
  return crowd > (isVillage(t) ? 1.25 : 0.9) ? 'terres' : null;
}
