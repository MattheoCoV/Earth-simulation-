import { boost } from '../society/genius';
import type { People, Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { note } from '../events/ledger';
import { KNOWS } from '../mind/learning';
import { atWar } from '../society/diplomacy';
import { markets } from '../society/money';
import { honor } from '../society/prestige';
import { topOf } from '../society/realm';
import { Job } from '../society/trades';
import { latecomer, tutored } from './abroad';
import { FIRST_ERA } from './eras';
import { EDIFICES } from './edifices';
import { TECH_IDS, type Craft, type Stuff, type TechId } from './ids';
import { bold, pullOf } from './needs';
import { buildingsOf, craftOf, knows, type Building } from './state';
import type { Pull } from './ids';
import { TECHS } from './techs';

/**
 * Chercher, trouver, copier, adopter.
 *
 * Lois du monde :
 * - une découverte n'arrive pas parce que l'heure est venue : il faut des gens que l'on paie pour chercher, ce qu'il faut déjà savoir,
 *   parfois un bâtiment et de quoi rater ses essais ;
 * - on cherche ce qui fait mal. Une mine noyée donne une pompe, une guerre un fusil, une vie monotone un cinéma ;
 * - copier va bien plus vite que trouver. Une idée passe par les marchands, les gazettes, les dépêches, les vassaux et les prisonniers ;
 * - savoir n'est pas se servir. Une nouveauté met des années à entrer dans les ateliers, bien plus là où l'on s'en méfie.
 */
/** Réglé en laissant vivre des planètes : une dizaine d'années par âge pour la ville de tête, le temps que chaque nouveauté entre dans la vie. */
export const TEMPO = { pace: 0.42 };
/**
 * Chaque découverte demande plus de monde que la précédente : un curé trouve seul une loi de la nature, un réacteur occupe une ville.
 * Sans cela, des villes toujours plus savantes traversaient tout le XXe siècle en douze ans, sans que personne ait le temps de le voir.
 */
const HARDER = [1.5, 1.8, 2.6, 7, 9, 20, 24];

/** Ce que vaut un mois de recherche, selon le métier. */
const WIT: Partial<Record<Craft, number>> = { academicien: 1.3, physicien: 1.7, ingenieur: 1.1, chimiste: 0.35, medecin: 0.3, informaticien: 1.1, agronome: 0.7, astronaute: 0.5, instituteur: 0.15, technicien: 0.1, mecanicien: 0.12, journaliste: 0.1 };

export interface Mind {
  who: number;
  wit: number;
}
/** Ceux qui cherchent, et ce que chacun apporte en un mois. */
export function mindsOf(p: People, t: Tribe): Mind[] {
  const out: Mind[] = [];
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i]) continue;
    const craft = p.job[i] === Job.Worker ? craftOf(p.craft[i]) : null;
    const base = p.job[i] === Job.Scholar ? 1 : craft ? (WIT[craft] ?? 0) : 0;
    if (base) out.push({ who: i, wit: base * (0.4 + p.curiosity[i]) });
  }
  return out;
}

/** Part des adultes qui savent lire : une ville qui lit cherche avec toutes ses têtes. */
export function literacy(p: People, t: Tribe): number {
  let read = 0, all = 0;
  for (const i of p.members[t.id] ?? []) if (p.alive[i] && p.age[i] >= 12) (all++, (read += p.know.writing[i] >= KNOWS ? 1 : 0));
  return all ? read / all : 0;
}

/** Ce qui lui manque encore pour chercher ceci ([] : elle peut s'y mettre). Sert aussi à l'arbre des technologies. */
export function missingFor(t: Tribe, id: TechId, mine: Building[]): string[] {
  const d = TECHS[id], out: string[] = [], m = t.modern;
  for (const n of d.needs) if ((m.known[n] ?? 0) < 0.2) out.push(knows(t, n) ? `${TECHS[n].name}, mieux répandue` : TECHS[n].name);
  for (const f of d.found ?? []) if (!t.found.includes(f)) out.push(FOUND_NAMES[f] ?? f);
  for (const [a, v] of Object.entries(d.arts ?? {})) if ((t.arts[a as 'ciel'] ?? 0) < v) out.push(ART_NAMES[a]);
  for (const e of d.has ?? []) if (!mine.some((b) => b.built >= 1 && (b.works.id === e || later(b.works.id, e)))) out.push(EDIFICES[e].names[1]);
  for (const [s, v] of Object.entries(d.tries ?? {})) if (m.stock[s as Stuff] < v) out.push(`assez ${STUFF_WORDS(s as Stuff)}`);
  if (d.coast && t.harbour < 0) out.push('la mer');
  return out;
}
/** Un bâtiment rebâti en mieux compte toujours pour l'ancien. */
export function later(id: string, was: string): boolean {
  for (let e = EDIFICES[was as 'usine']?.next; e; e = EDIFICES[e].next) if (e === id) return true;
  return false;
}
import { STUFF } from './stuff';
import { crowned } from '../society/laurels';
import { gift, promise } from '../society/figures';
import { spur } from '../society/rivals';
import { heeded } from '../society/wishes';
const STUFF_WORDS = (s: Stuff) => STUFF[s].some.replace(/^du /, 'de ').replace(/^de la /, 'de ').replace(/^de l’/, 'd’').replace(/^des /, 'de ');
const ART_NAMES: Record<string, string> = { ciel: 'mieux connaître le ciel', nombres: 'plus de mathématiques', corps: 'mieux connaître le corps', terre: 'mieux connaître les pays lointains' };
const FOUND_NAMES: Record<string, string> = { press: 'l’imprimerie', glasses: 'les lunettes', spyglass: 'la longue-vue', clock: 'l’horloge', weave: 'le tissage', musket: 'le mousquet', wheellock: 'la platine à rouet', pike: 'la pique', rotation: 'les trois champs', iron: 'le fer', powder: 'la poudre', compass: 'la boussole' };

/** À quel point cette ville apprend de celle-là (0..1) : le chemin, puis ce que l'on y fait passer. */
function hears(t: Tribe, o: Tribe, use: number): number {
  return Math.min(1, use * (0.35 + 0.3 * t.modern.fx.nouvelles + 0.2 * o.modern.fx.nouvelles + 0.15 * t.modern.fx.transport));
}

/** De qui peut-elle copier : ses marchés, son suzerain, ses vassaux, ses ennemis (un fusil pris s'ouvre et se regarde). */
export function teachersOf(p: People, t: Tribe): [Tribe, number][] {
  const out = new Map<Tribe, number>();
  const add = (o: Tribe, k: number) => o !== t && o.population > 0 && o.modern.open && out.set(o, Math.max(out.get(o) ?? 0, k));
  for (const [o, use] of markets(p, t)) add(o, hears(t, o, use));
  const top = topOf(p, t);
  for (const o of p.tribes) if (o.modern.open && o.population > 0 && o !== t) {
    if (topOf(p, o) === top) add(o, 0.6);
    else if (t.modern.grip?.by === o.id || t.modern.mission?.to === o.id) add(o, 0.6);
    else if (atWar(t, o)) add(o, 0.25);
    else if (t.allies.includes(o.id)) add(o, 0.5);
  }
  return [...out];
}

/** Une fois par mois. */
export function research(p: People, t: Tribe, pulls: Record<Pull, number>, rng: Rng, chronicle: Chronicle, tick: number, teachers = teachersOf(p, t)): void {
  const m = t.modern, mine = buildingsOf(p, t), spirit = bold(t);
  // Ce que l'on sait entre peu à peu dans la vie : vite chez les curieux, là où l'on sait lire et où l'argent circule.
  const pace = (0.012 + 0.03 * spirit) * (1 + m.fx.nouvelles * 0.5 + m.fx.savoir * 0.15);
  for (const id of TECH_IDS) {
    const u = m.known[id];
    if (u !== undefined && u < 1) m.known[id] = Math.min(1, u + pace);
  }
  const minds = mindsOf(p, t);
  if (!minds.length && !teachers.length) return;
  if (m.study && missingFor(t, m.study, mine).length) m.study = '';
  if (!m.study) choose(p, t, pulls, mine, teachers, rng);
  if (!m.study) return;
  const d = TECHS[m.study];
  // Même sans savant, des artisans finissent par copier ce qu'ils voient passer.
  const copy = copied(teachers, m.study), late = copy > 0 ? latecomer(lead(teachers, m.study) - d.era) * tutored(t, tick) : 1;
  const wit = minds.reduce((s, k) => s + k.wit, 0) ** 0.85 * (1 + m.fx.savoir) * (0.55 + 0.9 * literacy(p, t)) * boost(t, 'savoir', 0.2) * crowned(p, t, 'livre', 0.1) * gift(p, t, 'savant', 0.16) * spur(p, t) * heeded(p, t, 'apprendre', 0.15) + (copy > 0 ? 0.6 + 0.0015 * t.population : 0);
  m.done += (TEMPO.pace * wit * (1 + 3.5 * copy * late) * (0.85 + 0.3 * spirit)) / (HARDER[d.era - FIRST_ERA] ?? 1);
  if (m.done < d.effort) return;
  for (const [s, v] of Object.entries(d.tries ?? {})) m.stock[s as Stuff] -= v;
  const from = teachers.filter(([o]) => knows(o, m.study as TechId)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  // Qui a déjà trouvé trouve plus souvent encore : on lui confie les questions difficiles.
  const luck = (k: (typeof minds)[number]) => k.wit * (0.6 + hash(k.who, tick)) * (1 + 0.6 * promise(p, k.who, 'savant'));
  const best = minds.length ? minds.reduce((a, b) => (luck(b) > luck(a) ? b : a)).who : t.chief;
  learnTech(p, t, m.study, best, from, chronicle, tick);
  m.done = 0;
  m.study = '';
}

/** L'âge du plus avancé de ceux qui savent déjà cela. */
const lead = (teachers: [Tribe, number][], id: TechId) => teachers.reduce((a, [o, k]) => (k > 0.12 && knows(o, id) ? Math.max(a, o.age) : a), 0);
/** Combien il est facile de copier ceci (0 : personne d'autre ne le sait, 1 : tout le monde autour). */
const copied = (teachers: [Tribe, number][], id: TechId) => 1 - teachers.reduce((s, [o, k]) => s * (1 - k * (o.modern.known[id] ?? 0)), 1);

function choose(p: People, t: Tribe, pulls: Record<Pull, number>, mine: Building[], teachers: [Tribe, number][], rng: Rng): void {
  const m = t.modern;
  let top = 0;
  for (const id of TECH_IDS) {
    const d = TECHS[id];
    // On ne saute pas deux âges : il faut déjà vivre dans le précédent.
    if (m.known[id] !== undefined || d.era > Math.max(FIRST_ERA, t.age + 1) || t.age < FIRST_ERA - 1 || missingFor(t, id, mine).length) continue;
    const s = (0.25 + pullOf(pulls, d.pull)) * (1 + 1.5 * copied(teachers, id)) * (1 + 0.35 * Math.max(0, t.age - d.era + 1)) * (0.5 + rng.next()) / Math.sqrt(d.effort);
    if (s > top) (top = s), (m.study = id);
  }
  m.done = 0;
  if (!m.study && !p) return;
}

/** Elle sait, à partir d'aujourd'hui. */
export function learnTech(p: People, t: Tribe, id: TechId, who: number, from: Tribe | null, chronicle: Chronicle, tick: number): void {
  const m = t.modern, d = TECHS[id], place = t.city || `la tribu ${t.name}`;
  if (m.known[id] !== undefined) return;
  m.open = true;
  m.known[id] = from ? 0.12 : 0.05;
  m.at[id] = tick;
  const first = !p.tribes.some((o) => o !== t && o.modern.known[id] !== undefined);
  if (first) {
    note(p, 'technique', id, tick, t.id, who);
    if (who >= 0) honor(p, who, 1.2, `a trouvé ${d.name}`);
    chronicle.add(tick, d.tale(who >= 0 ? p.names[who] : 'Quelqu’un', place), t.id);
  } else if (KEY.has(id)) {
    const model = from ? (from.city || `la tribu ${from.name}`) : 'ses voisins';
    chronicle.add(tick, `${place[0].toUpperCase()}${place.slice(1)} connaît maintenant ${d.name}, ${from && atWar(t, from) ? `volé${/^(la|une) /.test(d.name) ? 'e' : /^les /.test(d.name) ? 's' : ''} à ${model}` : `sur le modèle de ${model}`}.`, t.id);
  }
}
/** Celles qui méritent une ligne, même quand on n'est pas les premiers. */
const KEY: ReadonlySet<TechId> = new Set(['methode', 'vapeur', 'usine', 'locomotive', 'dynamo', 'moteur', 'antibiotiques', 'bombe', 'internet', 'fusion']);

/** Une ville tombe trop bas pour garder tout cela : ce qu'elle savait redevient de l'encre. */
export function forget(t: Tribe): void {
  const m = t.modern;
  for (const id of TECH_IDS) if (m.known[id] !== undefined) m.known[id] = Math.max(0.02, m.known[id]! - 0.05);
}
