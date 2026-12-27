import { CRAFT_IDS, EDIFICE_IDS, FX_IDS, STUFF_IDS, TECH_IDS, type Craft, type EdificeId, type Fx, type Stuff, type TechId } from './ids';
import type { Grip, Mission } from './abroad';
import type { Block } from './blocks';
import type { Outport } from './outport';
import type { Program } from './programs';
import type { Load } from './recipes';
import type { Registry } from './registry';
import type { Calling } from './renown';
import type { Monument } from '../society/monuments';
import type { People, Tribe } from '../agents/people';

/** Tout ce qu'une tribu retient des temps modernes, dans un seul champ : une vieille planète l'ajoute d'un bloc (voir core/save.ts). */
export interface Modern {
  /** Au moins une technologie connue : sinon, rien de tout cela n'est calculé. */
  open: boolean;
  /** Chaque technologie connue, et à quel point la ville s'en sert vraiment (0 : dans un livre, 1 : partout) ; quand elle l'a apprise. */
  known: Partial<Record<TechId, number>>;
  at: Partial<Record<TechId, number>>;
  /** Ce que cherchent ses savants, et le travail déjà fait. */
  study: TechId | '';
  done: number;
  /** Ce que tout cela change, additionné une fois par mois. */
  fx: Record<Fx, number>;
  stock: Record<Stuff, number>;
  /** Ce qu'elle voudrait avoir devant elle, ce qu'elle a fait et usé le mois dernier. */
  want: Record<Stuff, number>;
  made: Partial<Record<Load, number>>;
  used: Partial<Record<Load, number>>;
  /** D'où vient ce qu'elle ne fait pas (numéro de tribu). */
  from: Partial<Record<Stuff, number>>;
  /** Ce qui arrête ses ateliers en ce moment, le plus gênant d'abord. */
  lack: Load[];
  /** Courant produit et demandé le mois dernier. */
  power: number;
  load: number;
  /** Bras que l'on peut enlever aux champs, places offertes, gens embauchés. */
  hands: number;
  places: number;
  staff: number;
  /** Comment on vit (0 : comme avant, 1 : très bien), et à quoi l'on s'est habitué. */
  level: number;
  usual: number;
  /** Fumée au-dessus de la ville (0..1). */
  smog: number;
  /** Naissances permises par la place qu'il reste sur la planète (voir life.ts). */
  brake: number;
  /** Logis dans des immeubles, en personnes. */
  flats: number;
  /** Les bêtes que ses fermes nourrissent au grain (voir cattle.ts). */
  cattle: number;
  /** L'âge que la ville voisine a apporté à ses maisons et à ses champs (0 : rien, voir countryside.ts). */
  lent: number;
  /** L'état civil : qui y est écrit, et les noms de famille les plus portés (voir registry.ts). */
  registry: Registry;
  /** Ce que la chronique a déjà raconté ici, et quand sa dernière crise a commencé (-1 : jamais ; voir inSlump). */
  told: string[];
  slump: number;
  /** Ses étudiants à l'étranger, quand elle en a envoyé, jusqu'à quand elle profite de ce qu'ils rapportent, et le traité qu'on lui impose (voir abroad.ts). */
  mission: Mission | null;
  sent: number;
  tutor: number;
  grip: Grip | null;
  /** Jusqu'où vont ses vapeurs et ses avions (voir worldwide.ts). */
  reach: number;
  /** Ce que l'on a décidé de faire de l'argent de tous, quand, si l'on a voté, et depuis combien de mandats (voir programs.ts). */
  program: Program | '';
  voted: number;
  elected: boolean;
  terms: number;
  /** Depuis quand le virus est ici (-1 : il n'y est pas), et combien de visiteurs ce mois-ci (voir today.ts). */
  ill: number;
  guests: number;
  /** Le métier pour lequel on la connaît, et depuis combien de temps il la tient (0..1, voir renown.ts). */
  calling: Calling | '';
  renown: number;
  /** Part des enfants qui ont un banc à l'école (0..1). */
  desks: number;
  /** Part des enfants de cet âge qui travaillent à l'atelier ou à la mine (voir rights.ts). */
  minors: number;
  /** À quel point une grande rivale l'inquiète (0..1, voir concert.ts). */
  alarm: number;
  /** L'envie d'avoir son nom sur la carte (0..1), et depuis quand elle l'a (voir freedom.ts). */
  flag: number;
  /** Quand elle a signé son dernier pacte contre une rivale. */
  wooed: number;
  freed: number;
  /** Sa marine d'acier, et qui ferme son port (voir navy.ts). */
  navy: Navy;
  /** Le port qu'une ville de l'intérieur est allée bâtir sur la côte (voir outport.ts). */
  outport: Outport;
  /** Les bâtiments que ses maisons contournent (voir blocks.ts). */
  blocks: Block[];
  /** Ceux de ses gens qui sont sur la Lune, ou en route, et le dernier départ (voir moon/). */
  aloft: number[];
  launched: number;
}
/** Les cuirassés et les porte-avions sont comptés ensemble dans `tribe.galleys`, avec les navires de guerre d'autrefois. */
export interface Navy {
  subs: number;
  decks: number;
  /** Qui bloque son port (-1 : personne), et depuis quand. */
  by: number;
  since: number;
  /** Cargos perdus depuis le début de ses guerres en mer, et la dernière bataille. */
  sunk: number;
  fought: number;
}

const zeros = <K extends string>(ids: readonly K[]) => Object.fromEntries(ids.map((k) => [k, 0])) as Record<K, number>;

export const freshModern = () => ({
  modern: {
    open: false, known: {}, at: {}, study: '', done: 0, fx: zeros(FX_IDS), stock: zeros(STUFF_IDS), want: zeros(STUFF_IDS), made: {}, used: {}, from: {}, lack: [],
    power: 0, load: 0, hands: 0, places: 0, staff: 0, level: 0, usual: 0, smog: 0, brake: 1, flats: 0, cattle: 0, lent: 0, registry: { since: -1, share: 0, top: [] }, told: [], slump: -1, mission: null, sent: -1e6, tutor: 0, grip: null, reach: 0, program: '', voted: -1e6, elected: false, terms: 0, ill: -1, guests: 0, calling: '', renown: 0, desks: 0, minors: 0, alarm: 0, flag: 0, wooed: -1e9, freed: -1e9, navy: { subs: 0, decks: 0, by: -1, since: -1, sunk: 0, fought: -1e9 }, outport: { cell: -1, tile: -1, x: 0, y: 0, name: '', built: 0, since: 0 }, blocks: [], aloft: [], launched: -1e6,
  } as Modern,
});

export type ModernState = ReturnType<typeof freshModern>;

/** Ce qu'un bâtiment des temps modernes a de plus qu'un monument (voir society/monuments.ts). */
export interface Works {
  id: EdificeId;
  /** Combien y travaillent, métier par métier (dans l'ordre de `staff`), et combien il en faudrait. */
  men: number[];
  full: number;
  /** Places vraiment offertes ce mois-ci : un entrepôt plein renvoie du monde. */
  open?: number;
  /** Heures faites depuis le début du mois ; à quel point il a tourné le mois dernier (0..1). */
  hours: number;
  run: number;
  /** Usure (0 : neuf, 1 : il ferme). */
  wear: number;
  /** Mois passés sans rien avoir à faire. */
  idle?: number;
  /** Ce qu'il fait, ou ce qui lui manque, en deux mots ('' : rien à dire). */
  stop: Load | 'bras' | 'courant' | 'savoir' | '';
}
export type Building = Monument & { works: Works };

const isBuilding = (m: Monument): m is Building => m.works !== undefined;
/** Les bâtiments modernes de cette tribu, debout ou en chantier. */
export const buildingsOf = (p: People, t: Tribe): Building[] => (t.modern.open ? (p.monuments.filter((m) => m.tribe === t.id && !m.ruin && isBuilding(m)) as Building[]) : []);

export const knows = (t: Tribe, id: TechId) => t.modern.known[id] !== undefined;
export const useOf = (t: Tribe, id: TechId) => t.modern.known[id] ?? 0;
/** Ses navires de guerre sont en acier : les chantiers de navy.ts remplacent ceux de piracy.ts. */
export const ironclad = (t: Tribe) => t.modern.open && useOf(t, 'cuirasse') > 0.25;
/** Une flotte ennemie est devant son port : rien n'entre ni ne sort par la mer. */
export const shutIn = (t: Tribe) => t.modern.navy.by >= 0;
export const techCount = (t: Tribe) => Object.keys(t.modern.known).length;
/** Les temps ont changé : plus de tournois, de fer rouge, de châteaux ni d'alchimistes (depuis les Lumières). */
/** L'âge que l'on voit à ses maisons, à ses ponts et à ses champs : le sien, ou celui que la ville lui a apporté (0 : rien de moderne). */
export const eraSeen = (t: Tribe) => Math.max(t.modern.open && t.age >= 11 ? t.age : 0, t.modern.lent);
/** Une crise dure trois ans ; `slump` garde la date de la dernière, même finie depuis longtemps. */
export const inSlump = (t: Tribe, tick: number) => t.modern.slump >= 0 && tick - t.modern.slump < 3 * 360 * 24;
export const bygone = (t: Tribe) => t.modern.open && t.age >= 11;
/**
 * Ce qui a remplacé les maisons d'autrefois. Chaque âge a sa façon de loger les gens : les façades des Lumières, les rangées de l'usine,
 * les immeubles du moteur, les barres de l'atome, les tours de verre, puis les maisons-jardins. La ville garde un peu de chacune.
 */
export function flatsOf(t: Tribe): { fronts: number; rows: number; mid: number; high: number; glass: number; green: number } {
  const all = Math.floor(t.modern.flats + 1e-9);
  const green = t.age < 16 ? 0 : Math.floor(all * Math.min(0.24, 0.35 * Math.max(useOf(t, 'renaturation'), useOf(t, 'etages'), 0.3)));
  const glass = t.age < 15 ? 0 : Math.floor(all * Math.min(0.22, 0.32 * useOf(t, 'gratteciel')));
  const high = t.age < 14 ? 0 : Math.floor((all - green - glass) * Math.min(0.4, 0.5 * useOf(t, 'beton')));
  const left = all - green - glass - high;
  const mid = Math.floor(left * Math.min(t.age < 13 ? 0.25 : 0.7, Math.max(useOf(t, 'ciment'), useOf(t, 'charpentes'), useOf(t, 'gaz'))));
  const fronts = t.age < 12 ? left - mid : Math.floor((left - mid) * 0.35);
  return { fronts, rows: left - mid - fronts, mid, high, glass, green };
}
/** Combien de personnes de plus y logent, par rapport à une simple maison. */
export function flatRooms(t: Tribe): number {
  if (!t.modern.flats) return 0;
  const { fronts, rows, mid, high, glass, green } = flatsOf(t);
  return 2 * fronts + 3 * rows + 5 * mid + 12 * high + 14 * glass + 10 * green;
}
/** Ce qui a fini ici pour de bon (voir farewell.ts) : le servage, les guildes, le fer rouge… */
export const over = (t: Tribe, what: string) => t.modern.open && t.modern.told.includes(`fin-${what}`);
/** Depuis la révolution industrielle, un mur n'arrête plus rien, sauf la ville elle-même : on l'abat, on n'en bâtit plus. */
export const openTown = (t: Tribe) => t.modern.open && t.age >= 12;
/** Le rang d'un métier dans la colonne `craft` des habitants (0 : aucun). */
export const craftCode = (c: Craft) => CRAFT_IDS.indexOf(c) + 1;
export const craftOf = (code: number): Craft | null => CRAFT_IDS[code - 1] ?? null;

export { CRAFT_IDS, EDIFICE_IDS, STUFF_IDS, TECH_IDS };
