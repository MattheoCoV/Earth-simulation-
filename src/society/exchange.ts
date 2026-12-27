import type { People, Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew } from '../events/news';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { markets } from './money';
import { countryAt, type Country } from './monuments';
import { Job, countJob } from './trades';

/**
 * Ce qui passe d'un monde à l'autre quand un océan cesse d'être un mur.
 *
 * Lois du monde :
 * - chaque grande terre a ses plantes, que l'on ne trouve nulle part ailleurs. Ramenées, elles poussent là où le blé ne donne rien.
 *   On s'en méfie d'abord (une génération les donne aux cochons), puis elles nourrissent bien plus de monde ;
 * - deux peuples séparés depuis toujours n'ont pas eu les mêmes maladies. Ce qui donne un rhume à l'un tue l'autre. Personne ne l'a voulu,
 *   personne ne sait le soigner, et le mal marche plus vite que ceux qui l'ont apporté : c'est un désastre, et le jeu le montre comme tel ;
 * - l'argent des mines lointaines arrive par navires entiers. Il y a plus de pièces, pas plus de pain : tout devient cher. Les marchands s'y
 *   retrouvent, les journaliers non ;
 * - une expédition coûte trop pour un seul : cent personnes mettent chacune un peu, et se partagent ce qui revient. C'est une **compagnie**.
 */
const YEAR = 360 * TICKS_PER_DAY;

export type Plant = 'patate' | 'mais' | 'manioc' | 'haricot' | 'tomate' | 'cacao' | 'ecorce' | 'tabac' | 'riz' | 'cafe';
interface Look {
  name: string;
  /** « Des tubercules… » : ce que l'on en dit en la voyant. */
  seen: string;
  /** Les pays où elle pousse sauvage. */
  wild: Country[];
  /** Ce qu'elle ajoute à la terre qui la reçoit. */
  food: number;
  /** Ce qu'un navire en tire au marché. */
  worth: number;
}
export const PLANTS: Record<Plant, Look> = {
  patate: { name: 'la pomme de terre', seen: 'une racine ronde et sale, que l’on cuit sous la cendre', wild: ['roche', 'froid'], food: 0.2, worth: 0.1 },
  mais: { name: 'le maïs', seen: 'un épi gros comme le bras, avec des grains rangés comme des dents', wild: ['savane', 'steppe'], food: 0.18, worth: 0.1 },
  riz: { name: 'le riz', seen: 'une herbe qui pousse les pieds dans l’eau', wild: ['jungle', 'foret'], food: 0.12, worth: 0.2 },
  manioc: { name: 'le manioc', seen: 'une racine qui tue crue et nourrit cuite', wild: ['jungle'], food: 0.1, worth: 0 },
  haricot: { name: 'les haricots', seen: 'des graines rouges qui grimpent toutes seules', wild: ['foret', 'steppe'], food: 0.07, worth: 0.1 },
  tomate: { name: 'la tomate', seen: 'un fruit si rouge que personne n’ose le goûter', wild: ['maquis', 'desert'], food: 0.03, worth: 0.2 },
  cacao: { name: 'le cacao', seen: 'des fèves amères qui servent aussi de monnaie', wild: ['jungle'], food: 0, worth: 1 },
  cafe: { name: 'le café', seen: 'des baies rouges qui empêchent les chèvres de dormir', wild: ['desert', 'savane'], food: 0, worth: 0.8 },
  tabac: { name: 'le tabac', seen: 'des feuilles que l’on roule, que l’on allume, et que l’on respire', wild: ['savane', 'maquis'], food: 0, worth: 0.8 },
  ecorce: { name: 'l’écorce des fièvres', seen: 'une écorce si amère qu’elle fait peur à la fièvre', wild: ['roche', 'jungle'], food: 0, worth: 0.5 },
};
const PLANT_LIST = Object.keys(PLANTS) as Plant[];

export interface Company {
  /** Elle a déjà rapporté le métal qui manquait. */
  metal?: boolean;
  at: number;
  holders: number;
  trips: number;
  lost: number;
  /** Ce que vaut une part, par rapport à son premier prix. */
  share: number;
  /** Ses comptoirs : la case de mer où l'on mouille, et la terre à côté. */
  posts: { cell: number; x: number; y: number; land: string }[];
}

export function freshExchange() {
  return {
    /** Les plantes venues d'une autre terre, et quand on les a eues. */
    crops: {} as Partial<Record<Plant, number>>,
    /** Ce qu'elles ajoutent à chaque champ (1 : rien). */
    boon: 1,
    /** Un mal inconnu court : jours qui restent, et part des gens qu'il prendra en tout. */
    scourge: 0,
    scourgeToll: 0,
    scourgeWaves: 0,
    scourgeAt: -1e9,
    scourgeDead: 0,
    /** Tout est cher : 0 (les prix d'avant) à 1 (le double). */
    dear: 0,
    dearTold: false,
    company: null as Company | null,
  };
}
export type ExchangeState = ReturnType<typeof freshExchange>;

// --- Les terres et leurs plantes ---

interface Lands {
  /** Numéro de la terre de chaque case (-1 : la mer), et taille de chacune. */
  of: Int32Array;
  size: number[];
  home: Record<Plant, number>;
}
const known = new WeakMap<World, Lands>();
/** Les continents et les îles, et ce qui ne pousse que là. */
export function landsOf(world: World): Lands {
  const had = known.get(world);
  if (had) return had;
  const { width: W, height: H, elevation } = world, of = new Int32Array(W * H).fill(-1), size: number[] = [], countries: Map<Country, number>[] = [];
  for (let i = 0; i < of.length; i++) {
    if (of[i] >= 0 || elevation[i] < 0) continue;
    const id = size.length, list = [i], here = new Map<Country, number>();
    of[i] = id;
    for (let k = 0; k < list.length; k++) {
      const x = list[k] % W, y = (list[k] / W) | 0;
      if (k % 7 === 0) {
        const c = countryAt(world, x, y);
        here.set(c, (here.get(c) ?? 0) + 1);
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (y + dy) * W + ((x + dx + W) % W);
        if (y + dy >= 0 && y + dy < H && of[j] < 0 && elevation[j] >= 0) (of[j] = id), list.push(j);
      }
    }
    size.push(list.length);
    countries.push(here);
  }
  const big = size.map((_, id) => id).filter((id) => size[id] >= 150);
  const home = {} as Record<Plant, number>;
  for (const [k, plant] of PLANT_LIST.entries()) {
    const fits = big.filter((id) => PLANTS[plant].wild.some((c) => (countries[id].get(c) ?? 0) >= 4)), from = fits.length ? fits : big;
    home[plant] = from.length ? from[Math.floor(hash(size.length * 31 + k, W + of.length) * from.length)] : -1;
  }
  const out = { of, size, home };
  known.set(world, out);
  return out;
}

export const landAt = (world: World, x: number, y: number) => landsOf(world).of[Math.max(0, Math.min(world.height - 1, Math.floor(y))) * world.width + (((Math.floor(x) % world.width) + world.width) % world.width)];

/** Ce que l'on trouve d'inconnu ici : des plantes de cette terre-là, dans leur pays (ou dans les champs de ceux qui y vivent, `grown`). */
export function plantsAt(world: World, t: Tribe, x: number, y: number, grown: boolean): Plant[] {
  const land = landAt(world, x, y), mine = landAt(world, t.campX, t.campY), { home } = landsOf(world);
  if (land < 0 || land === mine) return [];
  const around = new Set<Country>();
  if (!grown) for (let k = 0; k < 24; k++) around.add(countryAt(world, x + Math.cos(k * 2.4) * (1 + k * 0.45), Math.max(0, Math.min(world.height - 1, y + Math.sin(k * 2.4) * (1 + k * 0.45)))));
  return PLANT_LIST.filter((q) => home[q] === land && t.crops[q] === undefined && (grown || PLANTS[q].wild.some((c) => around.has(c))));
}

/** Quinze ans pour passer de la curiosité à la soupe. */
const taken = (t: Tribe, q: Plant, tick: number) => Math.max(0, Math.min(1, (tick - (t.crops[q] ?? tick)) / (15 * YEAR)));
/** Ce que ces plantes ajoutent à chaque champ. */
export const cropBoon = (t: Tribe) => t.boon;
/** L'écorce des fièvres soigne pour de bon. */
export const barked = (t: Tribe) => (t.crops.ecorce !== undefined ? 0.75 : 1);

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const words = (list: string[]) => (list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} et ${list[list.length - 1]}`);

export function dailyExchange(p: People, _world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (t.scourge > 0) sicken(p, t, rng, chronicle, tick);
    else if (t.scourgeWaves > 0 && tick - t.scourgeAt > 3 * YEAR && rng.chance(0.004)) (t.scourge = 60), (t.scourgeAt = tick), t.scourgeWaves--;
    if ((day + t.id * 19) % 30 || !isVillage(t)) continue;
    spreadCrops(p, t, rng, chronicle, tick);
    t.boon = 1 + Math.min(0.5, (Object.keys(t.crops) as Plant[]).reduce((s, q) => s + PLANTS[q].food * taken(t, q, tick), 0));
    prices(p, t, chronicle, tick);
  }
}

// --- Le mal inconnu ---

/** Deux mondes se rencontrent : sont-ils reliés depuis toujours, de voisin en voisin ? */
export function sameWorld(p: People, A: Tribe, B: Tribe): boolean {
  const seen = new Set([A.id]), list = [A.id];
  for (const id of list) {
    if (id === B.id) return true;
    for (const k in p.tribes[id].relations) if (!seen.has(Number(k))) seen.add(Number(k)), list.push(Number(k));
  }
  return false;
}

export function bringScourge(t: Tribe, tick: number): void {
  if (t.scourgeAt > 0 || t.scourge > 0) return;
  t.scourge = 60;
  t.scourgeAt = tick;
  // Trois vagues, à quelques années d'écart : la dernière trouve moins de monde à prendre.
  t.scourgeWaves = 2;
  t.scourgeToll = 0.24;
  t.scourgeDead = 0;
}

function sicken(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i]);
  for (const i of folk)
    if (rng.chance(t.scourgeToll / 60)) {
      p.lostFar.add(i);
      t.scourgeDead++;
    } else if (rng.chance(0.01)) p.health[i] = Math.min(p.health[i], 0.5);
  // Le mal arrive chez les voisins avant même que l'on y ait vu une voile.
  for (const k in t.relations) {
    const o = p.tribes[Number(k)];
    if (o.population > 0 && o.scourgeAt < 0 && o.age <= 6 && !Object.keys(o.crops).length && rng.chance(0.008) && !o.found.includes('caravel') && o.metropolis < 0) bringScourge(o, tick);
  }
  if (--t.scourge > 0) return;
  // Le premier peuple touché a droit à toute l'histoire. Ensuite, on compte ; et l'on ne compte plus les hameaux.
  const known = p.tribes.some((o) => o !== t && o.scourgeAt > 0 && (o.scourgeAt < t.scourgeAt || (o.scourgeAt === t.scourgeAt && o.id < t.id))), grave = !known || t.scourgeDead > 9;
  if (!grave) return;
  if (t.scourgeWaves === 2 && known) chronicle.add(tick, `Les taches sur la peau, chez la tribu ${t.name} aussi : ${t.scourgeDead} morts en deux mois. Le mal marche tout seul, d’un village à l’autre, et plus vite que les nouvelles.`, t.id);
  else if (t.scourgeWaves === 2 && t.scourgeDead) chronicle.add(tick, `Personne n’avait jamais vu ces taches sur la peau. ${upper(nameOf(t))} a perdu ${t.scourgeDead} des siens en deux mois, les anciens et les enfants d’abord, et avec eux des chansons que plus personne ne sait. Ceux qui étaient venus de la mer, eux, n’avaient qu’un peu toussé.`, t.id);
  else if (!t.scourgeWaves) chronicle.add(tick, `Le mal venu de la mer est repassé trois fois chez la tribu ${t.name} : ${t.scourgeDead} morts en tout. Ceux qui restent ne tombent plus malades, et se comptent.`, t.id);
}

// --- Les plantes ---

function spreadCrops(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const q in t.crops) {
    const plant = q as Plant, age = tick - t.crops[plant]!;
    // Une dizaine d'années après : on ne s'en méfie plus.
    if (PLANTS[plant].food >= 0.1 && age > 9 * YEAR && age <= 9 * YEAR + 30 * TICKS_PER_DAY && !p.tribes.some((o) => o !== t && (o.crops[plant] ?? Infinity) < t.crops[plant]!))
      chronicle.add(tick, anew(p, 'plante-adoptée', [
        `Au début, ${nameOf(t)} donnait ${PLANTS[plant].name} aux cochons. Puis un hiver a été long, et l’on a goûté. On en voit maintenant dans chaque champ, là même où le blé boude, et les enfants sont plus nombreux que les bancs de l’école.`,
        `Il y a dix ans, le prêtre disait que ${PLANTS[plant].name} donnait la fièvre, et le médecin aussi. Chez la tribu ${t.name}, on en mange aujourd’hui deux fois par jour, chez l’un comme chez l’autre.`,
        `Un jardinier de la tribu ${t.name} a fait garder son carré par des hommes en armes, le jour seulement. La nuit, tout le voisinage est venu voler. C’était le but : ${PLANTS[plant].name}, on en trouve maintenant partout.`,
      ]), t.id);
  }
  for (const [o, use] of markets(p, t))
    for (const q in o.crops) if (t.crops[q as Plant] === undefined && tick - o.crops[q as Plant]! > 3 * YEAR && rng.chance(0.012 * use)) t.crops[q as Plant] = tick;
}

// --- Les prix ---

/** De l'argent arrive du bout du monde. */
export function flood(t: Tribe, silver: number): void {
  t.silver += silver;
  t.dear = Math.min(1, t.dear + (0.06 * silver) / Math.max(40, t.population));
}

function prices(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  if (t.dear < 0.01) t.dear = 0;
  for (const [o, use] of markets(p, t)) if (o.dear > t.dear + 0.05) t.dear += 0.015 * use * (o.dear - t.dear);
  t.dear *= 0.996;
  if (t.dear < 0.15) return;
  // Le marchand vend plus cher ce qu'il a acheté hier. Le journalier achète aujourd'hui avec la paie d'hier.
  t.silver += 0.02 * t.dear * countJob(p, t, Job.Merchant) * t.market * 10;
  t.grudge = Math.min(1, t.grudge + 0.012 * t.dear);
  if (t.dearTold || t.dear < 0.3) return;
  t.dearTold = true;
  if (p.tribes.some((o) => o !== t && o.dearTold)) return;
  chronicle.add(tick, `Jamais il n’y a eu autant d’argent à ${nameOf(t)}, et jamais le pain n’a coûté si cher. Les navires ramènent des pièces, pas du blé. Les marchands haussent les épaules et leurs prix ; ceux que l’on paie à la journée cherchent un coupable.`, t.id);
}

export interface ExchangeView {
  crops: string[];
  dear: number;
  scourge: boolean;
  dead: number;
  company: { holders: number; trips: number; lost: number; share: number; posts: { x: number; y: number; land: string }[] } | null;
}
export const NO_EXCHANGE: ExchangeView = { crops: [], dear: 0, scourge: false, dead: 0, company: null };
export const exchangeView = (t: Tribe): ExchangeView => {
  const crops = Object.keys(t.crops) as Plant[];
  if (!crops.length && !t.dear && t.scourgeAt < 0 && !t.company) return NO_EXCHANGE;
  const c = t.company;
  return { crops: crops.map((q) => PLANTS[q].name), dear: t.dear, scourge: t.scourge > 0, dead: t.scourgeDead, company: c && { holders: c.holders, trips: c.trips, lost: c.lost, share: c.share, posts: c.posts.map(({ x, y, land }) => ({ x, y, land })) } };
};
