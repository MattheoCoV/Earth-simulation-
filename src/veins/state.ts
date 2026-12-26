import type { People, Tribe } from '../agents/people';
import { VEINS, type VeinKind, type VeinSize } from './kinds';

/** Ce qui est arrivé à un gisement : quoi, quand, à qui (et contre qui). Les mots sont dans words.ts. */
export type Deed = 'trouve' | 'poste' | 'pris' | 'cede' | 'concession' | 'confisque' | 'epuise' | 'laisse' | 'defendu' | 'refus' | 'tribut';
export interface VeinNote {
  what: Deed;
  tick: number;
  by: number;
  to: number;
}
export interface Vein {
  kind: VeinKind;
  size: VeinSize;
  name: string;
  tile: number;
  x: number;
  y: number;
  /** La case de mer la plus proche (-1 : loin de la mer). */
  shore: number;
  /** Ce qu'il reste sous terre, et ce qu'il y avait, en charges. */
  left: number;
  full: number;
  /** Quand on l'a trouvé (-1 : personne n'en sait rien), et quelles tribus savent où il est. */
  found: number;
  known: number[];
  /** Dernière grande nouvelle à son sujet : il brille sur la carte quelque temps. */
  rush: number;
  /** Qui y creuse (-1 : personne), depuis quand, et avec combien des bras qu'il faudrait (0..1). */
  owner: number;
  since: number;
  hands: number;
  /** Palissade, puis fort (0..1), et ce qui en est sorti le mois dernier. */
  wall: number;
  dug: number;
  /** La terre est à une autre tribu, qui prend sa part (-1 : non). */
  lord: number;
  share: number;
  /** Dernier combat devant le poste ; convoi arrêté jusqu'à. */
  fought: number;
  cut: number;
  /** Ce que la chronique a déjà dit : 1, il s'épuise ; 2, un convoi a été pris. */
  told: number;
  past: VeinNote[];
}

/** Des gens en route vers un gisement : pour y fonder un poste, ou pour prendre celui des autres. */
export interface Trek {
  from: number;
  vein: number;
  goal: 'fonder' | 'prendre';
  men: number;
  since: number;
  eta: number;
}

/** Ce qu'une tribu a choisi pour avoir ce qui lui manque. */
export type VeinWay = 'chercher' | 'fonder' | 'acheter' | 'concession' | 'ultimatum' | 'guerre' | 'attendre';
export interface Quest {
  kind: VeinKind;
  way: VeinWay;
  /** Le gisement visé, et avec qui (-1 : aucun). */
  vein: number;
  with: number;
  since: number;
  why: string;
}
/** Un tribut en minerai, promis ou arraché. */
export interface Due {
  to: number;
  kind: VeinKind;
  /** Charges par mois. */
  load: number;
  until: number;
}

export interface VeinLife {
  /** Ce qu'elle garde de chaque ressource, en charges. */
  hoard: Partial<Record<VeinKind, number>>;
  /** À quel point ses besoins sont couverts (0..1). */
  supply: Partial<Record<VeinKind, number>>;
  /** De qui elle en achète, et ce qu'elle a payé la dernière charge. */
  from: Partial<Record<VeinKind, number>>;
  paid: Partial<Record<VeinKind, number>>;
  /** Jusqu'où ses prospecteurs sont allés, en cases. */
  look: Partial<Record<VeinKind, number>>;
  quest: Quest | null;
  dues: Due[];
  /** Pour quel gisement elle se bat, contre qui. */
  aim: Record<number, number>;
  /** À qui elle ne vend plus, jusqu'à quand. */
  shut: Record<number, number>;
  /** Tous ses clients se sont entendus pour ne plus rien lui acheter : depuis quand (-1 : non) ; et jusqu'à quand elle a promis un prix honnête. */
  boycott: number;
  fair: number;
  /** Dernier ultimatum envoyé à chacun. */
  asked: Record<number, number>;
  /** Quand la chronique a raconté chaque chose. */
  told: Record<string, number>;
}

export const freshVeins = () => ({
  veins: { hoard: {}, supply: {}, from: {}, paid: {}, look: {}, quest: null, dues: [], aim: {}, shut: {}, boycott: -1, fair: 0, asked: {}, told: {} } as VeinLife,
});

/** Ce que la planète retient des grands gisements : ceux qu'il y a, les pays où l'on en a déjà posé (leur centre), qui est en route, ce qui manque partout (0 : on en a trop, 1 : introuvable), et qui en tire le plus. */
export const freshLodes = () => ({ list: [] as Vein[], countries: [] as [number, number][], treks: [] as Trek[], rare: {} as Partial<Record<VeinKind, number>>, crowns: {} as Partial<Record<VeinKind, number>> });
export type Lodes = ReturnType<typeof freshLodes>;

/** Sans grand gisement ni mesure, on fait comme avant : ni mieux ni plus mal. */
export const PLAIN = 0.6;
/** À quel point elle a ce qu'il lui faut de cette ressource (0 : rien, PLAIN : juste de quoi vivre, 1 : tout ce qu'elle veut). */
export const supplyOf = (t: Tribe, kind: VeinKind): number => t.veins.supply[kind] ?? PLAIN;
/** Ce qu'elle voudrait en un mois. */
export const wantOf = (t: Tribe, kind: VeinKind): number => (VEINS[kind].use(t) * t.population) / 100;
export const holdings = (p: People, t: Tribe): Vein[] => p.lodes.list.filter((v) => v.owner === t.id);
export const crowned = (p: People, t: Tribe, kind: VeinKind): boolean => p.lodes.crowns[kind] === t.id;

/** Une nouvelle que l'on ne répète pas avant quelques années. */
export function tellOnce(t: Tribe, key: string, tick: number, years: number): boolean {
  if (tick - (t.veins.told[key] ?? -1e9) < years * 8640) return false;
  t.veins.told[key] = tick;
  return true;
}
/** L'histoire d'un gisement : les huit dernières pages. */
export function record(v: Vein, what: Deed, tick: number, by: number, to = -1): void {
  v.past.push({ what, tick, by, to });
  if (v.past.length > 8) v.past.splice(1, 1);
}
