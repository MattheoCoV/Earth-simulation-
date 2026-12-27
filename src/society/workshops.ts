import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { isVillage } from './cohesion';
import type { Cost } from './materials';
import { Job, countJob } from './trades';
import { anew, worthTelling } from '../events/news';

/**
 * Les ateliers : à partir d'une certaine époque, un métier ne se fait plus au coin du feu.
 *
 * Lois du monde :
 * - tant qu'une chose se fait avec les mains (polir une pierre, cuire un pot dans un feu de branches, tisser le soir), aucun
 *   bâtiment n'est nécessaire ;
 * - le métal veut un foyer que l'on souffle, une enclume et un toit : sans forge, ni outil ni arme de métal ;
 * - le tour du potier va plus vite que le feu de branches : sans four, il ne sert presque à rien ;
 * - un cuir assez épais pour arrêter une lame passe des mois dans des fosses : sans tannerie, pas de cuirasse ;
 * - dans une ville, on tisse et l'on brasse pour des gens que l'on ne connaît pas : cela ne tient plus dans une cuisine ;
 * - les mailles et les arbalètes demandent un armurier, les canons et les bâtons à feu une fonderie ;
 * - ce qui brûle ou se fait piller s'arrête, et le métier avec, jusqu'à ce que l'on ait rebâti.
 */
export type Shop = 'forge' | 'potier' | 'tannerie' | 'tissage' | 'brasserie' | 'armurerie' | 'fonderie';
/** Dans l'ordre où on les bâtit, quand plusieurs manquent. */
export const SHOPS: Shop[] = ['forge', 'potier', 'armurerie', 'tannerie', 'tissage', 'brasserie', 'fonderie'];

interface ShopFacts {
  /** « une forge », « la forge ». */
  a: string;
  the: string;
  /** Heures de travail. (250 habitants en donnent environ 90 000 par an, un village de 60 quatre fois moins.) */
  hours: number;
  /** Ce que l'on ne sait pas faire sans lui. */
  without: string;
  /** Ce qui reste du métier sans lui, 0..1. */
  rest: number;
  /** Le jour où il est achevé, pour la première fois du monde puis pour les autres. */
  first: (place: string) => string;
  then: (place: string) => string;
}

export const SHOP: Record<Shop, ShopFacts> = {
  forge: {
    a: 'une forge', the: 'la forge', hours: 12000, rest: 0, without: 'ni outils ni armes de métal',
    first: (o) => `Un foyer de pierre, deux soufflets de peau, un toit contre la pluie : ${o} achève sa forge. On ne coule plus le métal dans un trou, au vent.`,
    then: (o) => `${o} achève sa forge.`,
  },
  potier: {
    a: 'un four de potier', the: 'le four du potier', hours: 9000, rest: 0.35, without: 'peu de jarres, cuites dans un feu de branches',
    first: (o) => `${o} achève son four de potier. Le feu en bas, les pots en haut, une voûte par-dessus : il n’en casse plus un sur trois.`,
    then: (o) => `${o} achève son four de potier.`,
  },
  tannerie: {
    a: 'une tannerie', the: 'la tannerie', hours: 15000, rest: 0, without: 'pas de cuirasses',
    first: (o) => `Au bord de l’eau, loin des nez, ${o} achève sa tannerie. Une peau y trempe un an avec des écorces, et en ressort dure comme du bois.`,
    then: (o) => `${o} achève sa tannerie, là où le vent emporte l’odeur.`,
  },
  tissage: {
    a: 'un atelier de tissage', the: 'l’atelier de tissage', hours: 25000, rest: 0.35, without: 'seulement l’étoffe tissée le soir, à la maison',
    first: (o) => `${o} achève son atelier de tissage. On y tisse assis, les pieds sur des pédales qui lèvent les fils : le drap avance trois fois plus vite qu’à la maison.`,
    then: (o) => `${o} achève son atelier de tissage.`,
  },
  brasserie: {
    a: 'une brasserie', the: 'la brasserie', hours: 25000, rest: 0.4, without: 'seulement la bière brassée à la maison',
    first: (o) => `${o} achève sa brasserie : une cuve de cuivre grande comme une barque, et de la bière pour toute une rue.`,
    then: (o) => `${o} achève sa brasserie.`,
  },
  armurerie: {
    a: 'une armurerie', the: 'l’armurerie', hours: 35000, rest: 0, without: 'ni cottes de mailles ni arbalètes',
    first: (o) => `${o} achève son armurerie. Des enfants y ferment des anneaux du matin au soir : il en faut trente mille pour une seule cotte.`,
    then: (o) => `${o} achève son armurerie.`,
  },
  fonderie: {
    a: 'une fonderie', the: 'la fonderie', hours: 80000, rest: 0, without: 'ni canons ni bâtons à feu',
    first: (o) => `Une fosse profonde comme deux hommes, un four à côté, un moule d’argile enterré debout : ${o} achève sa fonderie. On y coulera des cloches, et autre chose.`,
    then: (o) => `${o} achève sa fonderie.`,
  },
};

type Built = Record<Shop, number>;
const all = (v: number): Built => ({ forge: v, potier: v, tannerie: v, tissage: v, brasserie: v, armurerie: v, fonderie: v });

export function freshWorkshops() {
  return {
    /** Chaque atelier, de 0 (rien) à 1 (achevé) ; -1 : pas encore compté (planète d'avant ces règles, ou tribu toute neuve). */
    shops: all(-1),
    /** Celui que l'on bâtit. */
    shop: '' as Shop | '',
    /** Achèvements et pertes déjà racontés (un bit par atelier). */
    shopTold: 0,
  };
}

const bit = (s: Shop) => 1 << SHOPS.indexOf(s);
const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Est-ce l'époque où il en faut un ? */
export function needsShop(t: Tribe, s: Shop): boolean {
  if (!isVillage(t)) return false;
  const knows = (k: Tribe['found'][number]) => t.found.includes(k), iron = knows('iron');
  switch (s) {
    case 'forge':
      return iron || knows('bronze') || knows('copper');
    case 'potier':
      return knows('potwheel');
    case 'tannerie':
      return iron || knows('bronze');
    case 'tissage':
      return iron && t.city !== '' && knows('weave');
    case 'brasserie':
      return iron && t.city !== '' && knows('brew');
    case 'armurerie':
      return knows('mail') || knows('crossbow');
    case 'fonderie':
      return knows('powder');
  }
}

/** Debout, et en état de servir. */
export const hasShop = (t: Tribe, s: Shop) => t.shops[s] < 0 || t.shops[s] >= 1;

/** Ce que ce métier peut donner aujourd'hui, 0..1. */
export const shopWork = (t: Tribe, s: Shop) => (hasShop(t, s) || !needsShop(t, s) ? 1 : SHOP[s].rest);

/** Y a-t-il quelqu'un pour s'en servir ? */
function wanted(p: People, t: Tribe, s: Shop): boolean {
  if (t.shops[s] < 0 || t.shops[s] >= 1 || !needsShop(t, s)) return false;
  switch (s) {
    case 'potier':
      return countJob(p, t, Job.Potter) > 0;
    case 'tissage':
      return countJob(p, t, Job.Weaver) > 0;
    case 'fonderie':
      // C'est l'affaire des villes et des rois.
      return t.population >= 100;
    default:
      return s === 'forge' || t.population >= 60;
  }
}

/** Un atelier attend-il des bras ? */
export const shopWaits = (t: Tribe) => t.shop !== '' && t.besieged < 0 && t.blaze <= 0 && t.grain > 5 * t.population;

/** Ce que prend une heure de chantier (voir siteCost, dans materials.ts). */
export const shopCost = (stony: boolean): Cost => (stony ? { wood: 0.0015, stone: 0.002 } : { wood: 0.002, clay: 0.0025 });

/** Une heure à bâtir l'atelier. */
export function raiseShop(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const s = t.shop;
  if (s === '') return;
  t.shops[s] = Math.min(1, Math.max(0, t.shops[s]) + 1 / SHOP[s].hours);
  if (t.shops[s] < 1) return;
  t.shop = '';
  t.site = '';
  if (t.shopTold & bit(s)) return;
  t.shopTold |= bit(s);
  const first = !p.tribes.some((o) => o !== t && o.shopTold & bit(s));
  // Une forge ou une fonderie de plus se raconte partout ; le reste, seulement la première fois.
  if (first) chronicle.add(tick, cap(SHOP[s].first(nameOf(t))), t.id);
  else if ((s === 'forge' || s === 'armurerie' || s === 'fonderie') && worthTelling(p, t)) chronicle.add(tick, cap(s === 'forge' ? anew(p, 'forge', FORGES.map((say) => say(nameOf(t)))) : SHOP[s].then(nameOf(t))), t.id);
}
/** Une forge de plus. */
const FORGES: ((place: string) => string)[] = [
  SHOP.forge.then,
  (o) => `${o} achève sa forge, un peu à l’écart, à cause des étincelles. Les enfants y sont du matin au soir.`,
  (o) => `Le premier coup de marteau réveille tout le monde, et personne ne se plaint : ${o} achève sa forge.`,
  (o) => `${o} achève sa forge. On n’ira plus supplier le forgeron des voisins pour une houe fendue.`,
];

/** Le feu ou les pillards en prennent une partie : à chaque atelier sa chance. */
export function wreckShops(t: Tribe, chance: number, why: 'feu' | 'pillage', rng: Rng, chronicle: Chronicle, tick: number): void {
  const lost: Shop[] = [];
  for (const s of SHOPS)
    if (t.shops[s] >= 1 && needsShop(t, s) && rng.chance(Math.min(1, chance))) {
      t.shops[s] = 0.35;
      lost.push(s);
    }
  const worst = lost.find((s) => SHOP[s].rest === 0);
  if (!worst) return;
  chronicle.add(tick, `${cap(SHOP[worst].the)} de ${nameOf(t)} ${why === 'feu' ? 'a brûlé' : 'est en ruine, et ses outils sont partis avec les pillards'}. Tant qu’on ne l’aura pas rebâtie : ${worst === 'forge' && t.modern.open ? 'ni outils ni pièces de rechange' : SHOP[worst].without}.`, t.id);
}

/** Chaque jour : ce qui manque, et par quoi l'on commence. */
export function dailyWorkshops(p: People): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const village = isVillage(t);
    for (const s of SHOPS) {
      // Une planète d'avant ces règles : ce que l'on y fabriquait déjà avait bien un toit.
      if (t.shops[s] < 0) {
        t.shops[s] = needsShop(t, s) ? 1 : 0;
        if (t.shops[s]) t.shopTold |= bit(s);
      } else if (!village) t.shops[s] = 0;
    }
    if (t.shop !== '' && wanted(p, t, t.shop)) continue;
    t.shop = SHOPS.find((s) => wanted(p, t, s)) ?? '';
  }
}

/** Ce que fait un artisan qui attend son atelier ('' : il travaille comme d'habitude). */
export function idleWords(t: Tribe, job: Job): string {
  if (job === Job.Smith && !shopWork(t, 'forge')) return 'taille des outils de pierre, en attendant une forge';
  if (job === Job.Potter && shopWork(t, 'potier') < 1) return 'cuit quelques jarres dans un feu de branches, faute de four';
  if (job === Job.Weaver && shopWork(t, 'tissage') < 1) return 'tisse chez soi, sur un petit métier, faute d’atelier';
  return '';
}

/** Où en est un atelier : on y travaille, ou bien ce qui l'arrête (voir shopstate.ts). */
export interface ShopNow {
  why: 'actif' | 'assez' | 'matière' | 'bras' | 'chantier' | 'ruine' | 'absent';
  /** Ses artisans (0 : personne n'en fait son métier, on y vient le soir). */
  hands: number;
  /** La matière qui manque ('' : aucune). */
  lack: string;
}
export interface ShopView {
  /** Chaque atelier, de 0 à 1. */
  built: Built;
  /** Ceux qu'il lui faudrait pour produire comme à son époque. */
  lacks: Shop[];
  now: Shop | '';
  state: Record<Shop, ShopNow>;
}
const IDLE: ShopNow = { why: 'absent', hands: 0, lack: '' };
export const NO_SHOPS: ShopView = { built: all(0), lacks: [], now: '', state: { forge: IDLE, potier: IDLE, tannerie: IDLE, tissage: IDLE, brasserie: IDLE, armurerie: IDLE, fonderie: IDLE } };

export const shopView = (t: Tribe): Omit<ShopView, 'state'> => ({
  built: Object.fromEntries(SHOPS.map((s) => [s, t.shops[s] < 0 ? (needsShop(t, s) ? 1 : 0) : t.shops[s]])) as Built,
  lacks: SHOPS.filter((s) => needsShop(t, s) && !hasShop(t, s)),
  now: t.shop,
});
