import type { Tribe } from '../agents/people';

/**
 * Les maisons. Chacune est bâtie par quelqu'un, avec des matériaux qu'il a fallu rapporter : du bois là où il y a
 * des arbres, sinon de l'argile ou des peaux. Une maison loge cinq personnes. Quand la population grandit, des gens
 * restent sans toit jusqu'à ce qu'on ait bâti pour eux ; ils ont froid, et les familles à l'étroit ont moins d'enfants.
 */
export const PER_HOME = 5;
/** Charges de matériaux pour une maison, et ce qu'on en garde d'avance. */
export const LOADS_PER_HOME = 3;

/** Combien de maisons il faudrait pour loger tout le monde. */
/** (`rooms` : les étages logent des gens de plus, voir upgrades.ts.) */
type Lodged = Pick<Tribe, 'population'> & { rooms?: number };
export const homesNeeded = (t: Lodged) => Math.ceil(Math.max(0, t.population - (t.rooms ?? 0)) / PER_HOME);
/** Combien de ces maisons sont dans des fermes, loin du village (voir farms.ts). */
export const farmHomes = (t: { farms: { homes: number }[] }) => t.farms.reduce((s, f) => s + f.homes, 0);
/** À peu près jusqu'où va une ferme ou un petit village autour de son centre, en cases. */
export const farmRadius = (f: { homes: number }) => (f.homes <= 4 ? 0.2 : 0.14 + 0.085 * Math.sqrt(f.homes));
/** Combien de personnes n'ont pas de toit. */
export const roofless = (t: Lodged & Pick<Tribe, 'homes'>) => Math.max(0, Math.round(t.population - Math.floor(t.homes + 1e-6) * PER_HOME - (t.rooms ?? 0)));

/** Part de la population logée, 0..1 : à refaire dès que le nombre de maisons ou d'habitants change. */
export function countRoofs(t: Tribe): void {
  t.shelter = t.homes <= 0 ? 0 : Math.min(1, (t.homes * PER_HOME + (t.rooms ?? 0)) / Math.max(1, t.population));
}

/** Des maisons apparaissent ou disparaissent. */
export function addHomes(t: Tribe, n: number): void {
  t.homes = Math.max(0, t.homes + n);
  countRoofs(t);
}

/**
 * Une journée passe : une hutte de branches ne tient guère plus d'un an, une maison de village quelques années
 * de plus à chaque réparation, une maison en dur bien davantage. Une maison vide, que personne n'entretient, tombe bien plus vite.
 */
export function wearHomes(t: Tribe, village: boolean): void {
  const lived = Math.min(t.homes, homesNeeded(t)), empty = t.homes - lived;
  addHomes(t, -lived * (village ? 0.0004 - 0.00025 * Math.min(1, Math.max(0, t.solid) / Math.max(1, t.homes)) : 0.003) - Math.min(empty, 0.02 + empty * 0.002));
}

/** Une maison est-elle en train de se monter ? */
export const raising = (t: Lodged & Pick<Tribe, 'homes'>) => t.homes % 1 > 0.02 && t.homes < homesNeeded(t);
