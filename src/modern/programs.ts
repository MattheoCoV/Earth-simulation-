import type { People, Tribe } from '../agents/people';
import { will } from '../society/polity';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import type { Fx, Pull } from './ids';
import { inSlump, useOf } from './state';

/**
 * Ce que l'on fait de l'argent de tous.
 *
 * Au temps des gazettes, gouverner veut dire choisir : on ne peut pas bâtir des hôpitaux, des chars et des forêts avec la même pièce.
 * Là où l'on vote, tous les cinq ans, c'est ce qui fait le plus mal qui décide. Là où l'on ne vote pas, c'est celui qui commande,
 * et ce qu'il aime. Chaque programme coûte, donne quelque chose, et en abîme une autre.
 */
export const PROGRAM_IDS = ['travail', 'soins', 'ordre', 'nature', 'commerce', 'grandeur', 'partage'] as const;
export type Program = (typeof PROGRAM_IDS)[number];

interface Facts {
  /** « Élus pour … ». */
  name: string;
  what: string;
  gives: Partial<Record<Fx, number>>;
  /** Argent par habitant et par mois. */
  cost: number;
  /** Ce que cela change à la colère, chaque mois. */
  mood: number;
  told: string;
}
export const PROGRAMS: Record<Program, Facts> = {
  travail: { name: 'du travail pour tous', what: 'De grands chantiers payés par la ville : on bâtit plus vite, et l’air s’en ressent.', gives: { batir: 0.25, industrie: 0.08, propre: -0.1 }, cost: 0.012, mood: -0.004, told: 'des chantiers pour ceux qui attendent devant les grilles' },
  soins: { name: 'des soins pour tous', what: 'Les hôpitaux d’abord. On vit plus vieux, et l’on paie plus d’impôts.', gives: { sante: 0.15, hygiene: 0.12, industrie: -0.03 }, cost: 0.02, mood: -0.003, told: 'un lit et un médecin pour chacun, riche ou non' },
  ordre: { name: 'de l’ordre', what: 'Plus d’uniformes dans les rues, moins de choses dans les gazettes.', gives: { ordre: 0.4, nouvelles: -0.12, garde: 0.1 }, cost: 0.008, mood: 0.001, told: 'que l’on puisse rentrer chez soi le soir sans se retourner' },
  nature: { name: 'un air que l’on respire', what: 'Des arbres, des filtres et des vélos. Les usines en font un peu moins.', gives: { propre: 0.35, industrie: -0.06, confort: 0.03 }, cost: 0.012, mood: -0.001, told: 'que les enfants sachent encore de quelle couleur est le ciel' },
  commerce: { name: 'des affaires libres', what: 'Moins de règles, moins d’impôts, plus d’argent, et pas pour tout le monde.', gives: { tresor: 0.2, transport: 0.08, ordre: -0.15 }, cost: 0, mood: 0.003, told: 'que l’on laisse travailler ceux qui travaillent' },
  grandeur: { name: 'un pays craint et respecté', what: 'Des défilés, des laboratoires et des arsenaux.', gives: { armes: 0.12, savoir: 0.1, garde: 0.15, confort: -0.03 }, cost: 0.02, mood: 0.001, told: 'que l’on se lève quand passe le drapeau' },
  partage: { name: 'une part pour chacun', what: 'Un revenu pour tous, même sans travail. Les caisses se vident plus vite, les colères aussi.', gives: { confort: 0.12, ordre: 0.12, tresor: -0.1 }, cost: 0.03, mood: -0.01, told: 'que les machines travaillent pour tout le monde, et pas pour trois familles' },
};

const YEAR = 360 * 24;
/** Tous les cinq ans dans l'isoloir ; un chef change d'idée moins souvent. */
const TERM = 5, REIGN = 11;
export const votes = (regime: string) => regime === 'democratie' || regime === 'republique' || regime === 'constitution' || regime === 'oligarchie';

/** Ce qu'il change ce mois-ci (après tout le reste : voir effects dans life.ts). */
export function applyProgram(t: Tribe): void {
  const m = t.modern;
  if (!m.program) return;
  const f = PROGRAMS[m.program], pay = f.cost * t.population, part = pay ? Math.min(1, Math.max(0, t.silver) / pay) : 1;
  t.silver -= pay * part;
  // Une promesse que l'on ne peut plus payer ne donne plus rien, et cela se remarque.
  for (const k in f.gives) m.fx[k as Fx] += f.gives[k as Fx]! * (f.gives[k as Fx]! > 0 ? part : 1);
  t.grudge = Math.max(0, Math.min(1, t.grudge + (part > 0.5 ? f.mood : 0.004)));
}

/** Ce que veulent les gens, ou celui qui commande. */
export function wishes(p: People, t: Tribe, pulls: Record<Pull, number>, regime: string, heat: number, tick = 0): Record<Program, number> {
  const m = t.modern, idle = useOf(t, 'usine') > 0.2 && m.hands > 0 ? Math.max(0, 1 - m.places / m.hands) : 0;
  const s: Record<Program, number> = {
    travail: 0.9 * idle + (inSlump(t, tick) ? 0.25 : 0) + 0.15,
    soins: 0.6 * pulls.maladie + 0.2 * useOf(t, 'microbes') + (t.pest || m.ill >= 0 ? 0.5 : 0),
    ordre: 0.7 * pulls.colere + (t.atWar.length ? 0.2 : 0),
    nature: 0.8 * pulls.air + 0.35 * Math.max(0, heat - 0.5) + 0.25 * useOf(t, 'ecologie'),
    commerce: 0.45 * pulls.commerce + 0.1,
    grandeur: 0.5 * pulls.guerre + 0.35 * pulls.pouvoir,
    partage: 1.2 * useOf(t, 'ia') * idle + 0.35 * useOf(t, 'syndicats') + 0.4 * t.grudge - 0.1,
  };
  if (!votes(regime)) {
    // Celui qui commande seul se demande d'abord ce qu'il aime.
    const w = will(p, t);
    s.grandeur += 0.35 + 0.3 * (1 - w.caution);
    s.ordre += 0.35 * (1 - w.generosity);
    s.soins += 0.3 * w.generosity - 0.15;
    s.partage += 0.3 * w.generosity - 0.5;
    s.nature -= 0.35;
  }
  return s;
}

/** Une fois par mois : est-ce l'année où l'on vote ? */
export function govern(p: People, t: Tribe, pulls: Record<Pull, number>, regime: string, heat: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern;
  if (!regime || useOf(t, 'gazette') < 0.3 || t.age < 11 || t.besieged >= 0) return;
  const ballot = votes(regime);
  if (tick - m.voted < (ballot ? TERM : REIGN) * YEAR && m.elected === ballot) return;
  const s = wishes(p, t, pulls, regime, heat, tick), was = m.program;
  let best: Program = 'commerce', top = -1;
  for (const k of PROGRAM_IDS) {
    // Deux mandats de suite, et l'on a surtout envie d'autre chose.
    const v = s[k] + 0.3 * rng.next() + (k === was ? 0.12 - 0.22 * m.terms : 0);
    if (v > top) (top = v), (best = k);
  }
  m.program = best;
  m.voted = tick;
  m.elected = ballot;
  m.terms = best === was ? m.terms + 1 : 0;
  const place = t.city || `la tribu ${t.name}`, Place = place[0].toUpperCase() + place.slice(1), f = PROGRAMS[best];
  if (ballot && useOf(t, 'droits') > 0.2 && !p.tribes.some((o) => o.modern.told.includes('urnes'))) {
    m.told.push('urnes');
    chronicle.add(tick, `Un rideau, un papier plié, une boîte. À ${place}, on fait la queue sous la pluie pour choisir qui décidera, et personne ne sait très bien quelle tête prendre en ressortant. On a voulu ${f.told}. Les perdants serrent des mains, et tout le monde trouve cela plus étonnant que le reste.`, t.id);
    return;
  }
  if (best === was || t.population < 250) return;
  chronicle.add(tick, ballot
    ? was ? `${Place} vote, et change d’avis : on veut maintenant ${f.told}.` : `${Place} vote à son tour, et l’on veut ${f.told}.`
    : `Un nouveau plan est affiché sur tous les murs de ${place} : ${f.name}. Personne n’a été consulté, mais tout le monde est prié d’être content.`, t.id);
}
