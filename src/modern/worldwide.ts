import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { anew } from '../events/news';
import { remember } from '../society/diplomacy';
import { bringScourge, sameWorld } from '../society/exchange';
import { buildingsOf, knows, useOf } from './state';

/**
 * La planète rétrécit.
 *
 * Un chariot va chez le voisin, un voilier va d'un port à l'autre. Un vapeur tient ses horaires contre le vent, laisse ses caisses au port le plus
 * proche, et des porteurs font le reste ; un avion se pose dans un pré ; un avion à réaction met le bout du monde à dix heures.
 * À partir de là, plus aucune ville n'est seule : ce qu'elle vend, ce qu'elle sait et ce qui la rend malade peut faire le tour de la Terre.
 */
export const REACH = { vapeur: 0.42, avion: 0.6, jet: 0.85 };
/** Trop petit, un village n'intéresse aucune compagnie. */
const WORTH = 120;

/** Jusqu'où vont ses navires et ses avions (0 : chez les voisins, 1 : partout). Une fois par mois. */
export function reachOf(p: People, t: Tribe): number {
  const m = t.modern, fuel = m.stock.carburant >= 1;
  const steam = t.harbour >= 0 && useOf(t, 'bateauvapeur') > 0.35 ? REACH.vapeur : 0;
  if (!fuel || useOf(t, 'avion') < 0.35) return steam;
  const field = buildingsOf(p, t).find((b) => b.built >= 1 && (b.works.id === 'aerodrome' || b.works.id === 'aeroport'));
  return !field ? steam : field.works.id === 'aeroport' && useOf(t, 'reaction') > 0.3 ? REACH.jet : Math.max(steam, REACH.avion);
}

/** Le lien entre deux villes par-dessus les mers et les montagnes : le mieux équipé va chez l'autre, et à deux l'on va plus vite. */
export function worldLink(A: Tribe, B: Tribe): number {
  const a = A.modern.reach, b = B.modern.reach;
  if ((!a && !b) || A.population < WORTH || B.population < WORTH || (A.relations[B.id] ?? -1) < -0.25) return 0;
  return Math.max(Math.min(a, b), 0.62 * Math.max(a, b));
}

/** Une fois par mois : jusqu'où l'on va, et qui l'on trouve au bout. */
export function widen(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern;
  m.reach = reachOf(p, t);
  if (!m.reach || t.population < WORTH || t.besieged >= 0) return;
  const lost = p.tribes.filter((o) => o !== t && o.population >= 45 && t.relations[o.id] === undefined);
  if (!lost.length || !rng.chance(0.12 * m.reach * Math.min(3, lost.length))) return;
  const o = lost.reduce((a, b) => (b.population * (0.3 + rng.next()) > a.population * (0.3 + rng.next()) ? b : a));
  const apart = !sameWorld(p, t, o), wings = m.reach !== REACH.vapeur, here = t.city || `la tribu ${t.name}`, there = o.city || `la tribu ${o.name}`;
  t.relations[o.id] = o.relations[t.id] = 0.12;
  remember(o, t, 'rencontre', 0.2, wings ? 'ils sont tombés du ciel, et ils étaient polis' : 'leurs navires sans voiles apportent des nouvelles du monde', tick, 0.6);
  // Le lendemain, c'est dans toutes les gazettes : leurs voisins le savent aussi.
  for (const q of p.tribes) if (q !== o && q.modern.open && q.population > 0 && t.relations[q.id] !== undefined && q.relations[o.id] === undefined) q.relations[o.id] = o.relations[q.id] = 0.05;
  // Deux mondes qui ne se sont jamais toussé dessus. Avec le premier médecin arrive aussi la vaccine.
  if (apart && !knows(t, 'vaccin')) bringScourge(o, tick);
  const known = p.tribes.some((q) => q.modern.told.includes('bout du monde'));
  if (known && o.population < 200) return;
  if (!known) m.told.push('bout du monde');
  chronicle.add(tick, wings
    ? `Perdu au-dessus des nuages, un avion de ${here} descend, cherche un pré, et trouve une ville que personne n’avait mise sur une carte : ${there}. On apporte du lait à l’aviateur, et l’on touche les ailes du bout des doigts pour voir si elles sont chaudes.`
    : known ? anew(p, 'côte-blanche', [
      `Un vapeur de ${here} remonte une côte que ses cartes laissaient en blanc. Au bout de la baie, des toits, des champs, des gens qui courent : ${there}, ${o.population} habitants. On échange des cadeaux, puis des catalogues.`,
      `Le géographe de ${here} avait écrit « rien » sur cette côte que ses cartes laissaient en blanc. ${o.population} personnes y habitent, une ville entière : ${there}. Il demande à réimprimer, et l’on fait semblant de ne pas avoir entendu.`,
      `Une fumée à l’horizon, des deux côtés. À ${there}, ${o.population} habitants montent sur les toits pour voir arriver le navire. À bord, on n’en revient pas non plus : ${here} ajoute un point sur une côte que ses cartes laissaient en blanc.`,
    ])
    : `Un vapeur de ${here} remonte une côte que ses cartes laissaient en blanc. Au bout de la baie, des toits, des champs, des gens qui courent : ${there}, ${o.population} habitants, qui croyait elle aussi être seule au monde. On échange des cadeaux, puis des catalogues.`, t.id);
}
