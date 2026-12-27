import type { People, Tribe } from '../agents/people';
import { Job } from '../society/trades';
import { armed, firepower, NO_PARK, parkOf, supply, uniformOf, type Park, type Uniform } from './army';
import { ERAS, FIRST_ERA } from './eras';
import { CRAFT_IDS, STUFF_IDS, type Craft, type EdificeId, type Stuff, type TechId } from './ids';
import { navyView, NO_NAVY, type NavyView } from './navy';
import type { Program } from './programs';
import type { Load } from './recipes';
import type { Calling } from './renown';
import { EACH } from './cattle';
import { regimeOf, type Regime } from './regimes';
import { customOf } from './registry';
import { missingFor } from './research';
import { buildingsOf, eraSeen, flatsOf, inSlump, useOf } from './state';
import { TECHS } from './techs';

/** Ce que l'affichage sait des temps modernes d'une tribu. */
export interface ModernView {
  open: boolean;
  /** L'âge que l'on voit à ses maisons, à ses champs et à ses habits : le sien, ou celui qu'une ville lui a apporté (0 : rien de moderne). */
  era: number;
  lent: number;
  /** Les noms de famille les plus portés, quand l'état civil les tient (voir registry.ts). */
  families: [name: string, bearers: number][];
  mothers: boolean;
  /** Chaque technologie connue et à quel point elle est entrée dans la vie (0..1), et le jour où on l'a apprise. */
  known: Partial<Record<TechId, number>>;
  at: Partial<Record<TechId, number>>;
  /** Ce que l'on cherche, et où l'on en est (0..1). */
  study: TechId | '';
  progress: number;
  /** Ce qui manque pour chercher les technologies à portée (l'arbre des technologies le dit en toutes lettres). */
  missing: Partial<Record<TechId, string[]>>;
  /** Réserves, besoins, production et consommation du mois, provenance, pénuries. */
  stock: Partial<Record<Stuff, number>>;
  want: Partial<Record<Stuff, number>>;
  made: Partial<Record<Load, number>>;
  used: Partial<Record<Load, number>>;
  from: Partial<Record<Stuff, number>>;
  lack: Load[];
  power: number;
  load: number;
  /** Bras, places, embauchés, et combien dans chaque métier. */
  hands: number;
  /** Enfants à l'école en ce moment. */
  classes: number;
  /** Part des enfants qui travaillent (voir rights.ts). */
  minors: number;
  /** L'envie d'avoir son nom sur la carte (0..1). */
  flag: number;
  /** Sa marine d'acier, et qui ferme son port. */
  navy: NavyView;
  places: number;
  staff: number;
  trades: [Craft, number][];
  /** Confort (0..1), fumée (0..1), crise en cours. */
  level: number;
  smog: number;
  slump: boolean;
  /** Maisons refaites : en façades, en rangées, en immeubles, en tours, en tours de verre, en maisons-jardins. */
  fronts: number;
  rows: number;
  flats: number;
  towers: number;
  glass: number;
  gardens: number;
  /** Les bêtes que ses fermes nourrissent au grain, et jusqu'où elles ont rempli leurs étables (0..1, voir cattle.ts). */
  cattle: number;
  meadow: number;
  /** Part des fenêtres et des rues éclairées la nuit : au gaz, puis à l'électricité. */
  light: number;
  electric: boolean;
  regime: Regime;
  uniform: Uniform;
  /** Canons, chars, avions et drones que l'armée peut sortir, et si les obus et le carburant suivent. */
  park: Park;
  /** Ce que vaut son feu, par rapport à l'arme à la main (voir army.ts). */
  fire: number;
  short: boolean;
  /** Ses étudiants partis au loin (combien, chez qui), ce qu'ils ont rapporté, et à qui un traité l'oblige (-1 : personne). */
  away: number;
  host: number;
  tutor: boolean;
  grip: number;
  /** Le programme en cours, et s'il sort des urnes ; le virus est-il là ; combien de visiteurs par mois. */
  program: Program | '';
  elected: boolean;
  ill: boolean;
  guests: number;
  /** Le métier pour lequel on la connaît, et à quel point (0..1). */
  calling: Calling | '';
  renown: number;
  /** De quoi dessiner ce qui roule : ce que l'on utilise vraiment. */
  cars: number;
  steam: number;
  fast: boolean;
  planes: number;
  /** Quels bâtiments elle a debout, et combien. */
  has: Partial<Record<EdificeId, number>>;
}

export const NO_MODERN: ModernView = {
  open: false, era: 0, lent: 0, families: [], mothers: false, known: {}, at: {}, study: '', progress: 0, missing: {}, stock: {}, want: {}, made: {}, used: {}, from: {}, lack: [], power: 0, load: 0, hands: 0, classes: 0, minors: 0, flag: 0, navy: NO_NAVY, places: 0, staff: 0, trades: [],
  level: 0, smog: 0, slump: false, fronts: 0, rows: 0, flats: 0, towers: 0, glass: 0, gardens: 0, cattle: 0, meadow: 0, light: 0, electric: false, regime: '', uniform: '', park: NO_PARK, fire: 1, short: false, away: 0, host: -1, tutor: false, grip: -1, program: '', elected: false, ill: false, guests: 0, calling: '', renown: 0, cars: 0, steam: 0, fast: false, planes: 0, has: {},
};

const round = (v: number) => Math.round(v * 100) / 100;
/** Seulement ce qui n'est pas nul, arrondi : c'est envoyé à la page plusieurs fois par seconde. */
function brief<K extends string>(from: Partial<Record<K, number>>): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const k in from) if (from[k]! >= 0.005) out[k] = round(from[k]!);
  return out;
}

/** Un village qui n'a rien inventé, mais que la ville éclaire (voir countryside.ts). Le même pour tous ceux du même âge. */
const LENT: Record<number, ModernView> = {};
const lentView = (era: number): ModernView => ({ ...NO_MODERN, era, lent: era, light: [0, 0.12, 0.55, 0.7, 0.8, 0.85][era - 11] ?? 0, electric: era >= 13, cars: era >= 14 ? 0.11 : 0 });

export function modernView(p: People, t: Tribe, tick: number): ModernView {
  const m = t.modern;
  if (!m.open) return m.lent ? (LENT[m.lent] ??= lentView(m.lent)) : NO_MODERN;
  const mine = buildingsOf(p, t), has: ModernView['has'] = {}, count = new Array<number>(CRAFT_IDS.length + 1).fill(0);
  for (const b of mine) if (b.built >= 1) has[b.works.id] = (has[b.works.id] ?? 0) + 1;
  for (const i of p.members[t.id] ?? []) if (p.alive[i] && p.job[i] === Job.Worker) count[p.craft[i]]++;
  const missing: ModernView['missing'] = {};
  for (const id in TECHS) {
    const d = TECHS[id as TechId];
    if (m.known[id as TechId] === undefined && d.era <= Math.max(FIRST_ERA, t.age + 1)) missing[id as TechId] = missingFor(t, id as TechId, mine);
  }
  const flats = flatsOf(t);
  const juice = m.load > 0 ? Math.min(1, m.power / m.load) : 0, dynamo = useOf(t, 'dynamo') * juice, gas = 0.5 * useOf(t, 'gaz') * Math.min(1, m.stock.gaz / Math.max(1, 0.5 * m.want.gaz));
  return {
    open: true,
    era: eraSeen(t),
    lent: m.lent,
    families: m.registry.top.map(([n, k]): [string, number] => [n, k]),
    mothers: m.registry.since >= 0 && customOf(t).mother,
    known: brief(m.known),
    at: { ...m.at },
    study: m.study,
    progress: m.study ? Math.min(1, m.done / TECHS[m.study].effort) : 0,
    missing,
    stock: brief(m.stock),
    want: brief(m.want),
    made: brief(m.made),
    used: brief(m.used),
    from: { ...m.from },
    lack: [...m.lack],
    power: Math.round(m.power),
    load: Math.round(m.load),
    hands: m.hands,
    classes: 0,
    minors: round(m.minors),
    flag: round(m.flag),
    navy: navyView(p, t, tick),
    places: m.places,
    staff: m.staff,
    trades: CRAFT_IDS.map((c, k): [Craft, number] => [c, count[k + 1]]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]),
    level: round(m.level),
    smog: round(m.smog),
    slump: inSlump(t, tick),
    fronts: flats.fronts,
    rows: flats.rows,
    flats: flats.mid,
    towers: flats.high,
    glass: flats.glass,
    gardens: flats.green,
    cattle: Math.floor(m.cattle),
    meadow: Math.round(20 * Math.min(1, m.cattle / Math.max(1, EACH * t.population))) / 20,
    light: round(Math.max(dynamo, gas)),
    electric: dynamo > gas,
    regime: regimeOf(p, t),
    uniform: uniformOf(t),
    fire: round(firepower(t)),
    park: uniformOf(t) ? parkOf(t, armed(t)) : NO_PARK,
    short: !!uniformOf(t) && supply(t) < 0.4,
    away: m.mission?.who.length ?? 0,
    host: m.mission?.to ?? -1,
    tutor: tick < m.tutor,
    grip: m.grip?.by ?? -1,
    program: m.program,
    elected: m.elected,
    ill: m.ill >= 0,
    guests: Math.round(m.guests),
    calling: m.calling,
    renown: round(m.renown),
    cars: round(useOf(t, 'automobile') * Math.min(1, 0.25 + m.stock.automobiles / Math.max(1, m.want.automobiles))),
    steam: useOf(t, 'moteur') > 0.6 ? 0 : 1,
    fast: useOf(t, 'tgv') > 0.3,
    planes: (has.aerodrome || has.aeroport) && useOf(t, 'avion') > 0.2 ? (useOf(t, 'reaction') > 0.3 ? 2 : 1) : 0,
    has,
  };
}
/** Le nom de l'âge en cours, et son siècle. */
export const eraOf = (age: number) => ERAS[age - FIRST_ERA] ?? null;
export { STUFF_IDS };
