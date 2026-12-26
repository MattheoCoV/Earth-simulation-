import { FireFirst, type Tribe } from '../agents/people';
import { startIce } from '../climate/iceage';
import type { Simulation } from '../core/simulation';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../core/time';
import { BREATH_MAX } from './deeds';

/**
 * Les défis : quelque chose à réussir sur une planète donnée, toujours la même pour tout le monde.
 * On n'y commande toujours personne : on n'a que les pouvoirs sur la nature, et le souffle qu'ils coûtent.
 * Un défi regarde la planète sans jamais la changer (sauf l'âge de glace qui ouvre « Le grand hiver »),
 * et la planète continue de vivre quand il est fini.
 */
export type Medal = 0 | 1 | 2 | 3;
export const MEDALS = ['', 'bronze', 'argent', 'or'] as const;

interface Base {
  id: string;
  title: string;
  icon: string;
  /** Où il se joue : une planète neuve (son numéro), ou une planète déjà vécue (son nom dans ui/starts.ts). */
  place: number | 'champs' | 'cites' | 'chateaux';
  about: string;
  /** De quoi s'en sortir. */
  hint: string;
  /** Bronze, argent, or : l'année à ne pas dépasser, le nombre d'années à tenir, ou le nombre à atteindre. */
  medals: readonly [number, number, number];
  setup?: (s: Simulation, day: number) => void;
}
/** Y arriver avant telle année ; tenir tant d'années ; ou compter, une fois le temps écoulé. */
export type TrialDef =
  | (Base & { kind: 'vite'; met: (s: Simulation) => boolean; gauge?: (s: Simulation) => string })
  | (Base & { kind: 'tenir'; broken: (s: Simulation, t: Trial) => string; worry: (s: Simulation, t: Trial) => string })
  | (Base & { kind: 'compter'; years: number; value: (s: Simulation, t: Trial) => number; what: string; gauge?: (s: Simulation, t: Trial) => string });

export interface Trial {
  id: string;
  from: number;
  /** Combien de fois on a agi sur la nature. */
  gestures: number;
  state: 'cours' | 'fini';
  /** L'année, les années tenues, ou le nombre atteint. */
  score: number;
  medal: Medal;
  /** Pourquoi c'est fini, si cela mérite un mot. */
  why: string;
  /** La famille suivie, et combien ils étaient quand on l'a choisie. */
  root: number;
  first: number;
  /** Depuis quand il y a la guerre quelque part (-1 : la paix). */
  war: number;
}
/** Ce que la page en montre. */
export interface TrialView extends Trial {
  line: string;
  /** Une tribu en guerre qui met le défi en danger (-1 : aucune), et contre qui. */
  danger: number;
  against: string;
}

const alive = (s: Simulation) => s.people.tribes.filter((t) => t.population > 0);
const folk = (s: Simulation) => alive(s).reduce((n, t) => n + t.population, 0);
const number = (n: number) => n.toLocaleString('fr-FR');
const some = (ok: (t: Tribe) => boolean) => (s: Simulation) => alive(s).some(ok);
const wisest = (s: Simulation) => Math.max(0, ...alive(s).map((t) => t.found.length));

/** Une guerre qui dure plus d'une saison met fin aux défis de paix : le temps de la voir venir, et d'un signe. */
const SEASON = 90;
const fighter = (s: Simulation) => alive(s).find((x) => x.atWar.length);
const fighters = (s: Simulation) => {
  const t = fighter(s);
  return t ? `${t.name} et ${s.people.tribes[t.atWar[0]].name}` : '';
};
const warDays = (s: Simulation, t: Trial) => (t.war < 0 ? 0 : Math.floor((s.tick - t.war) / TICKS_PER_DAY));
const peace = {
  broken: (s: Simulation, t: Trial) => (warDays(s, t) > SEASON ? `La guerre dure depuis plus d’une saison entre ${fighters(s)}.` : ''),
  worry: (s: Simulation, t: Trial) => (t.war < 0 || !fighter(s) ? '' : `guerre entre ${fighters(s)}, encore ${Math.max(0, SEASON - warDays(s, t))} jours pour l’arrêter`),
};
export const yearNow = (tick: number) => Math.floor(tick / TICKS_PER_YEAR) + 1;

export const TRIALS: readonly TrialDef[] = [
  {
    id: 'semer', kind: 'vite', title: 'Rester', icon: 'house', place: 77, medals: [44, 35, 27],
    about: 'Une tribu doit poser ses affaires pour de bon et fonder le premier village.',
    hint: 'On ne reste que là où l’on sème, et on ne sème qu’après bien d’autres petites trouvailles.',
    met: some((t) => (t.fireFirsts & FireFirst.Village) !== 0),
  },
  {
    id: 'hiver', kind: 'compter', title: 'Le grand hiver', icon: 'mountain-snow', place: 'champs', years: 39, medals: [1050, 1130, 1200],
    about: 'Un âge de glace commence le jour de votre arrivée. Trente-neuf ans plus tard, combien seront-ils ?',
    hint: 'Sans aide, ils seront à peu près mille. Les fièvres et les guerres emportent plus de monde que le gel : gardez du souffle pour elles.',
    setup: startIce,
    value: folk,
    what: 'habitants',
  },
  {
    id: 'paix', kind: 'tenir', title: 'Personne ne lève la main', icon: 'handshake', place: 'champs', medals: [8, 18, 30],
    about: 'Aussi longtemps que possible, aucune guerre ne doit durer plus d’une saison, nulle part.',
    hint: 'Le jeu s’arrête quand une guerre éclate : un signe de paix sur l’une des deux tribus, et l’on repose les armes.',
    ...peace,
  },
  {
    id: 'savoirs', kind: 'vite', title: 'La ville qui savait tout', icon: 'book-open', place: 'cites', medals: [156, 150, 145],
    about: 'Une même ville doit réunir quarante savoirs.',
    hint: 'Un rêve donne un savoir à la ville qui est prête à le comprendre. Chaque page du carnet rend un peu de souffle.',
    met: (s) => wisest(s) >= 40,
    gauge: (s) => `${wisest(s)} sur 40`,
  },
  {
    id: 'lignee', kind: 'compter', title: 'Une seule famille', icon: 'heart', place: 'cites', years: 25, medals: [3.5, 4.2, 5],
    about: 'Choisissez une famille à suivre. En l’an 156, combien de fois sera-t-elle plus nombreuse que le jour de votre choix ?',
    hint: 'Une petite famille grandit plus vite qu’une grande, si les fièvres la laissent en paix. En changer remet le compte à zéro.',
    value: (s, t) => (s.house ? Math.floor((10 * s.house.alive.length) / Math.max(1, t.first)) / 10 : 0),
    what: 'fois plus nombreuse',
    gauge: (s, t) => `${number(s.house?.alive.length ?? 0)} vivants, ils étaient ${t.first}`,
  },
  {
    id: 'treve', kind: 'tenir', title: 'La trêve', icon: 'shield', place: 'chateaux', medals: [7, 10, 14],
    about: 'Des comtes, des villes libres, de vieilles rancunes : combien d’années sans une guerre de plus d’une saison ?',
    hint: 'Le souffle ne remonte qu’avec les pages du carnet et les années : gardez de quoi faire deux signes de paix. Planète très peuplée, donc plus lente.',
    ...peace,
  },
];
export const TRIAL = new Map(TRIALS.map((t) => [t.id, t]));

/** Un nombre mérite-t-il une médaille ? Pour une course, le plus petit gagne ; ailleurs, le plus grand. */
export function medalFor(d: TrialDef, score: number): Medal {
  const good = (k: number) => (d.kind === 'vite' ? score <= d.medals[k] : score >= d.medals[k]);
  return good(2) ? 3 : good(1) ? 2 : good(0) ? 1 : 0;
}

export function startTrial(s: Simulation, id: string): void {
  const d = TRIAL.get(id);
  if (!d) return void (s.trial = null);
  s.trial = { id, from: s.tick, gestures: 0, state: 'cours', score: 0, medal: 0, why: '', root: -1, first: 0, war: -1 };
  // Tout le monde part à égalité : personne n'est suivi, et le souffle est plein.
  s.house = null;
  s.breath = BREATH_MAX;
  d.setup?.(s, Math.floor(s.tick / TICKS_PER_DAY / 7) * 7);
}

function finish(t: Trial, d: TrialDef, score: number, why = ''): void {
  (t.state = 'fini'), (t.score = score), (t.medal = medalFor(d, score)), (t.why = why);
}

/** Tous les cinq jours : où en est-on ? Ne touche jamais au hasard de la partie. */
export function watchTrial(s: Simulation): void {
  const t = s.trial;
  if (!t || t.state !== 'cours' || s.tick % (5 * TICKS_PER_DAY)) return;
  const d = TRIAL.get(t.id);
  if (!d) return void (s.trial = null);
  const year = yearNow(s.tick), held = Math.floor((s.tick - t.from) / TICKS_PER_YEAR);
  if (s.house && s.house.root !== t.root) (t.root = s.house.root), (t.first = Math.max(1, s.house.alive.length));
  if (!fighters(s)) t.war = -1;
  else if (t.war < 0) t.war = s.tick;
  if (!folk(s)) return finish(t, d, d.kind === 'vite' ? Infinity : d.kind === 'tenir' ? held : 0, 'Plus personne ne vit sur cette planète.');
  if (d.kind === 'vite') {
    if (d.met(s)) finish(t, d, year);
    else if (year > d.medals[0]) finish(t, d, year, `L’an ${d.medals[0]} est passé.`);
  } else if (d.kind === 'tenir') {
    const why = d.broken(s, t);
    if (why || held >= d.medals[2]) finish(t, d, held, why);
  } else if (held >= d.years) finish(t, d, d.value(s, t));
}

/** Où l'on en est, en une ligne. */
export function trialLine(s: Simulation, t: Trial): string {
  const d = TRIAL.get(t.id);
  if (!d) return '';
  if (t.state === 'fini') return t.medal ? `Médaille ${t.medal === 1 ? 'de' : 'd’'}${t.medal === 1 ? ' ' : ''}${MEDALS[t.medal]}` : 'Manqué';
  const held = Math.floor((s.tick - t.from) / TICKS_PER_YEAR);
  if (d.kind === 'vite') {
    const year = yearNow(s.tick), next = [...d.medals].reverse().find((m) => year <= m) ?? d.medals[0];
    return `${d.gauge ? `${d.gauge(s)}, ` : ''}an ${year}, ${MEDALS[medalFor(d, year)] || 'bronze'} jusqu’à l’an ${next}`;
  }
  if (d.kind === 'tenir') {
    const worry = d.worry(s, t);
    return `${held} an${held > 1 ? 's' : ''} tenu${held > 1 ? 's' : ''}${worry ? `, ${worry}` : ''}`;
  }
  const left = d.years - held;
  return d.id === 'lignee' && !s.house ? 'Choisissez une famille à suivre' : `${d.gauge?.(s, t) ?? `${number(d.value(s, t))} ${d.what}`}, encore ${left} an${left > 1 ? 's' : ''}`;
}

export function viewTrial(s: Simulation): TrialView | null {
  const t = s.trial;
  if (!t) return null;
  const foe = t.state === 'cours' && t.war >= 0 && TRIAL.get(t.id)?.kind === 'tenir' ? fighter(s) : undefined;
  return { ...t, line: trialLine(s, t), danger: foe?.id ?? -1, against: foe ? s.people.tribes[foe.atWar[0]].name : '' };
}

/** Ce qu'il faut pour chaque médaille, en clair. */
export const askOf = (d: TrialDef, k: 0 | 1 | 2) => (d.kind === 'vite' ? `an ${d.medals[k]}` : d.kind === 'tenir' ? `${d.medals[k]} ans` : d.id === 'lignee' ? `${number(d.medals[k])} fois` : number(d.medals[k]));
export const scoreOf = (d: TrialDef, score: number) => (d.kind === 'vite' ? `an ${score}` : d.kind === 'tenir' ? `${score} an${score > 1 ? 's' : ''}` : `${number(score)} ${d.what}`);
