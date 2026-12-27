import { shopWork } from './workshops';
import { leaderOf, tileAt, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { guildSkill } from './charter';
import { isVillage } from './cohesion';
import { remember } from './diplomacy';
import { type Country, countryAt } from './monuments';
import { markets, usesCoin } from './money';
import { honor } from './prestige';
import { knowsArt } from './scholars';
import { Job, countJob } from './trades';

/**
 * Ce que chaque pays fait de mieux, et le chemin que cela parcourt.
 *
 * Lois du monde :
 * - la laine, le lin ou le coton filés puis croisés font une étoffe. Elle habille sans qu'il faille tuer une bête ;
 * - du grain ou des fruits oubliés dans une jarre fermentent : c'est de la bière, ou du vin là où pousse la vigne
 *   (Gadachrili Gora, en Géorgie, vers 5900 av. J.-C.) ;
 * - certaines choses ne viennent que d'un seul genre de pays : l'encens du désert, l'ambre des rivages froids, la pierre bleue des
 *   montagnes, l'ivoire de la savane. Personne n'en a besoin pour vivre, et tout le monde en veut ;
 * - elles passent de marché en marché. Chacun ne connaît que son voisin : à Ur, vers 2500 av. J.-C., on portait des perles de lapis
 *   venues de montagnes à plus de 2 000 km, et l'ambre de la Baltique est arrivé jusqu'à Mycènes ;
 * - plus une chose vient de loin, plus elle vaut cher. Ce qu'on trouve à son marché rend la vie plus douce, on se plaint moins ;
 * - une guerre coupe la route, et ces choses disparaissent des étals.
 */
export type Good = 'étoffe' | 'bière' | 'vin' | 'huile' | 'encens' | 'ivoire' | 'plumes' | 'tapis' | 'miel' | 'ambre' | 'fourrures' | 'lapis';

interface Ware {
  /** « de l'étoffe », et « les étoffes » quand on en parle de loin. */
  some: string;
  the: string;
  /** Pour en parler : « le », « il vient », « celui », « passé », et le nom de sa route. */
  words: [it: 'le' | 'la' | 'les', comes: string, that: string, passed: string];
  road: string;
  /** Ce qu'il faut savoir pour en faire ou en récolter ('' : rien de plus). */
  skill: '' | 'weave' | 'brew' | 'grind';
  /** Par travailleur et par jour. */
  yield: number;
  /** Ce que coûte une charge, avant le voyage. */
  price: number;
  /** Ce que chacun aime en avoir, et ce qui s'en boit, s'en brûle ou s'en perd tous les dix jours. */
  each: number;
  used: number;
}

const HE: Ware['words'] = ['le', 'Il vient', 'celui', 'passé'], SHE: Ware['words'] = ['la', 'Elle vient', 'celle', 'passée'];
const THEY: Ware['words'] = ['les', 'Elles viennent', 'celles', 'passées'];

export const GOODS: Record<Good, Ware> = {
  étoffe: { some: 'des étoffes', the: 'les étoffes', words: THEY, road: 'des étoffes', skill: 'weave', yield: 0.05, price: 1.2, each: 0.15, used: 0.02 },
  bière: { some: 'de la bière', the: 'la bière', words: SHE, road: 'de la bière', skill: 'brew', yield: 0.12, price: 0.4, each: 0.3, used: 0.08 },
  vin: { some: 'du vin', the: 'le vin', words: HE, road: 'du vin', skill: 'brew', yield: 0.06, price: 1.4, each: 0.15, used: 0.05 },
  huile: { some: 'de l’huile', the: 'l’huile', words: SHE, road: 'de l’huile', skill: 'grind', yield: 0.06, price: 1.2, each: 0.15, used: 0.05 },
  encens: { some: 'de l’encens', the: 'l’encens', words: HE, road: 'de l’encens', skill: '', yield: 0.02, price: 4, each: 0.05, used: 0.05 },
  ivoire: { some: 'de l’ivoire', the: 'l’ivoire', words: HE, road: 'de l’ivoire', skill: '', yield: 0.015, price: 4, each: 0.04, used: 0.01 },
  plumes: { some: 'des plumes de toutes les couleurs', the: 'les plumes', words: THEY, road: 'des plumes', skill: '', yield: 0.025, price: 3, each: 0.06, used: 0.03 },
  tapis: { some: 'des tapis de feutre', the: 'les tapis', words: ['les', 'Ils viennent', 'ceux', 'passés'], road: 'des tapis', skill: '', yield: 0.03, price: 2.5, each: 0.08, used: 0.01 },
  miel: { some: 'du miel', the: 'le miel', words: HE, road: 'du miel', skill: '', yield: 0.05, price: 1.4, each: 0.1, used: 0.05 },
  ambre: { some: 'de l’ambre', the: 'l’ambre', words: HE, road: 'de l’ambre', skill: '', yield: 0.012, price: 5, each: 0.03, used: 0.008 },
  fourrures: { some: 'des fourrures', the: 'les fourrures', words: THEY, road: 'des fourrures', skill: '', yield: 0.03, price: 2.2, each: 0.08, used: 0.015 },
  lapis: { some: 'de la pierre bleue', the: 'la pierre bleue', words: SHE, road: 'de la pierre bleue', skill: '', yield: 0.012, price: 5, each: 0.03, used: 0.008 },
};
export const GOOD_LIST = Object.keys(GOODS) as Good[];
const COMMON: Good[] = ['étoffe', 'bière'];

/** Ce que donne chaque genre de pays. L'ambre se ramasse sur les rivages. */
const OF_COUNTRY: Record<Country, Good[]> = {
  desert: ['encens'],
  maquis: ['vin', 'huile'],
  savane: ['ivoire'],
  jungle: ['plumes'],
  steppe: ['tapis'],
  foret: ['miel'],
  froid: ['fourrures', 'ambre'],
  roche: ['lapis'],
};

export interface Stocked {
  have: number;
  /** Le village d'où cela vient, et combien de marchés cela a traversé (0 : fait ici). */
  from: number;
  hops: number;
  /** À qui on l'a acheté. */
  via?: number;
}

export function freshGoods() {
  return {
    goods: {} as Partial<Record<Good, Stocked>>,
    /** Le tour de main, 0..1 : il vient en des générations, et se perd si l'on arrête. */
    knack: {} as Partial<Record<Good, number>>,
    /** Ce que son pays donne. */
    localGoods: [] as Good[],
    /** La vie est-elle douce ? 0..1, selon tout ce qu'on trouve au marché. */
    comfort: 0,
    /** Routes et renoms déjà racontés. */
    routesTold: [] as string[],
  };
}
export type GoodsState = ReturnType<typeof freshGoods>;

/** Une route se raconte quand la chose a traversé tant de marchés. */
const LONG_ROAD = 3;

/** De quoi contenter tout le village. */
export const plenty = (t: Tribe, g: Good) => GOODS[g].each * t.population;
export const stockOf = (t: Tribe, g: Good) => t.goods[g]?.have ?? 0;
/** Y en a-t-il assez pour qu'on en voie aux étals ? */
export const enjoys = (t: Tribe, g: Good) => stockOf(t, g) > 0.25 * plenty(t, g);

/** Peut-elle le faire elle-même ? */
export function makes(t: Tribe, g: Good): boolean {
  const { skill } = GOODS[g];
  if (skill && !t.found.includes(skill)) return false;
  if (g === 'étoffe') return t.herd >= 5 || t.field > 5;
  if (g === 'bière') return t.grain > 8 * t.population;
  return t.localGoods.includes(g) && (g !== 'tapis' || t.herd >= 5);
}

const put = (t: Tribe, g: Good, n: number, from: number, hops: number, via = from) => {
  const s = (t.goods[g] ??= { have: 0, from, hops, via });
  // Ce qui vient du plus près donne son origine au tas.
  if (s.have < 0.5 || hops < s.hops) (s.from = from), (s.hops = hops), (s.via = via);
  s.have += n;
};

/** Tous les dix jours : on fabrique, on use, on s'habille. Tous les mois : les marchés se passent les choses de main en main. */
export function dailyGoods(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if ((day + t.id * 3) % 10) continue;
    if (!isVillage(t)) {
      if (t.comfort || GOOD_LIST.some((g) => t.goods[g])) (t.goods = {}), (t.comfort = 0), (t.localGoods = []);
      continue;
    }
    if (!t.localGoods.length || (day + t.id * 3) % 360 === 0) t.localGoods = localGoods(world, t);
    make(p, t, chronicle, tick);
    use(p, t);
    if ((day + t.id * 3) % 30 === 0) exchange(p, t, rng, chronicle, tick);
  }
}

export function localGoods(world: World, t: Pick<Tribe, 'campX' | 'campY'>): Good[] {
  const country = countryAt(world, t.campX, t.campY), list = OF_COUNTRY[country].filter((g) => g !== 'ambre' || nearSea(world, t));
  // La vigne pousse aussi dans une forêt claire au climat doux.
  if (country === 'foret' && world.temperature[tileAt(world, t.campX, t.campY)] > 11) list.push('vin');
  if (country === 'foret' && nearSea(world, t) && world.temperature[tileAt(world, t.campX, t.campY)] < 9) list.push('ambre');
  return list;
}

function nearSea(world: World, t: Pick<Tribe, 'campX' | 'campY'>): boolean {
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (t.campY + dy >= 0 && t.campY + dy < world.height && world.elevation[tileAt(world, t.campX + dx, t.campY + dy)] < 0) return true;
  return false;
}

function make(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  // Une fois le grain rentré, quelques bras se tournent vers ce que le pays a de mieux ; les tisserands ne font que cela.
  const spare = 0.05 * t.population * Math.min(1, t.grain / Math.max(1, 15 * t.population)) * (t.besieged >= 0 ? 0 : 1);
  const kinds = GOOD_LIST.filter((g) => makes(t, g));
  for (const g of GOOD_LIST) {
    if (!kinds.includes(g)) {
      if (t.knack[g]) t.knack[g] = Math.max(0, t.knack[g] - 0.001);
      continue;
    }
    const hands = (g === 'étoffe' ? 3 * countJob(p, t, Job.Weaver) * guildSkill(t, Job.Weaver) * shopWork(t, 'tissage') : 0) + spare / kinds.length;
    if (hands <= 0) continue;
    const knack = (t.knack[g] = Math.min(1, (t.knack[g] ?? 0) + 0.0005 * Math.min(2, hands / 3)));
    // Au-delà de ce que l'on use et de ce que l'on vend, on fait autre chose.
    if (stockOf(t, g) > 3 * plenty(t, g) + 5) continue;
    put(t, g, 10 * GOODS[g].yield * hands * (0.5 + knack) * (g === 'bière' ? shopWork(t, 'brasserie') : 1), t.id, 0);
    if (g === 'bière') t.grain = Math.max(0, t.grain - 0.4 * hands);
    if (knack > 0.85 && !t.routesTold.includes(`renom ${g}`) && buyers(p, t, g) >= 3) {
      t.routesTold.push(`renom ${g}`);
      const chief = leaderOf(p, t);
      if (chief >= 0) honor(p, chief, 0.3);
      chronicle.add(tick, `Sur tous les marchés, on demande ${GOODS[g].the} de ${t.city || `la tribu ${t.name}`}, et on ${GOODS[g].words[0]} paie plus cher que ${GOODS[g].words[2]} des autres.`, t.id);
    }
  }
}

/** Dans combien de villages trouve-t-on ce qu'elle a fait ? */
export const buyers = (p: People, t: Tribe, g: Good) => p.tribes.filter((o) => o !== t && o.population > 0 && o.goods[g]?.from === t.id && enjoys(o, g)).length;

function use(p: People, t: Tribe): void {
  // Une étoffe pour qui n'a plus rien sur le dos.
  const cloth = t.goods.étoffe;
  if (cloth && cloth.have >= 1) {
    for (const i of p.members[t.id] ?? []) {
      if (cloth.have < 1) break;
      if (!p.alive[i] || p.clothes[i] > 0.2) continue;
      p.clothes[i] = 0.9;
      cloth.have -= p.age[i] < 12 ? 0.4 : 0.8;
    }
  }
  let sweet = 0;
  for (const g of GOOD_LIST) {
    const s = t.goods[g];
    if (!s) continue;
    const full = Math.min(1, s.have / plenty(t, g));
    // Ce qui vient de loin fait davantage rêver.
    sweet += full * (COMMON.includes(g) ? 0.1 : 0.12 + 0.02 * Math.min(4, s.hops));
    s.have -= Math.min(s.have, GOODS[g].used * plenty(t, g) * full);
    if (s.have < 0.05) delete t.goods[g];
  }
  t.comfort += (Math.min(1, sweet) - t.comfort) * 0.08;
  t.grudge = Math.max(0, t.grudge - 0.004 * t.comfort);
}

/** Les marchands passent à leurs voisins ce qui leur manque : chacun ne fait qu'un bout du chemin. */
function exchange(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const links = markets(p, t);
  if (!links.length) return;
  const sellers = (1 + 0.5 * countJob(p, t, Job.Merchant)) * (knowsArt(t, 'terre', 2) ? 1.4 : 1);
  for (const [o, road] of links)
    for (const g of GOOD_LIST) {
      const s = t.goods[g];
      if (!s || s.from === o.id) continue;
      const lack = plenty(o, g) - stockOf(o, g), extra = s.have - (s.hops ? 0.35 : 0.6) * plenty(t, g);
      if (lack <= 0.1 * plenty(o, g) || extra <= 0.1) continue;
      // Un voisin qui en fait lui-même n'en achète que si c'est bien mieux fait.
      if (makes(o, g) && (t.knack[g] ?? 0) < (o.knack[g] ?? 0) + 0.3) continue;
      const each = GOODS[g].price * (1 + 0.35 * s.hops) * (1 + 0.4 * (s.hops ? 0 : t.knack[g] ?? 0));
      const silver = usesCoin(p, o) || o.silver > 0.3 * o.population;
      const purse = silver ? 0.12 * o.silver : 0.03 * o.grain;
      const n = Math.min(lack, extra, road * sellers * 1.5, purse / each);
      if (n < 0.05) continue;
      const isNew = !o.goods[g], from = s.from, hops = s.hops + 1;
      s.have -= n;
      put(o, g, n, from, hops, t.id);
      if (silver) (o.silver -= n * each), (t.silver += n * each);
      else (o.grain -= n * each), (o.reserved = Math.min(o.reserved, o.grain)), (t.grain += n * each);
      if (isNew && rng.chance(0.5)) remember(o, t, 'troc', 0.05, 'nous faisons du troc', tick, 0.8);
      if (isNew) arrival(p, o, g, from, hops, chronicle, tick);
    }
}

/** Une chose arrive là où personne n'a vu le pays d'où elle vient : c'est une route. */
function arrival(p: People, o: Tribe, g: Good, from: number, hops: number, chronicle: Chronicle, tick: number): void {
  const maker = p.tribes[from];
  if (COMMON.includes(g) || hops < 2 || !maker) return;
  const [it, comes, , passed] = GOODS[g].words;
  const road = `route ${g}`;
  if (hops >= LONG_ROAD && !maker.routesTold.includes(road)) {
    maker.routesTold.push(road);
    chronicle.add(tick, `${cap(GOODS[g].some)} chez la tribu ${o.name} ! ${COUNT[hops] ?? hops} marchands se ${it} sont ${passed} de main en main depuis le pays de la tribu ${maker.name}. Aucun n'a fait tout le chemin : c'est la route ${GOODS[g].road}.`, o.id);
  } else if (o.relations[from] === undefined && !o.routesTold.includes(g)) {
    o.routesTold.push(g);
    chronicle.add(tick, `Au marché de la tribu ${o.name}, on voit pour la première fois ${GOODS[g].some}. ${comes} d'un pays que personne ici ne connaît.`, o.id);
  }
}

const COUNT: Record<number, string> = { 3: 'Trois', 4: 'Quatre', 5: 'Cinq', 6: 'Six', 7: 'Sept', 8: 'Huit' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Ce qui se vole dans un village pris : on le charge, puis on le déballe chez soi. */
export function plunder(t: Tribe, share: number): GoodsState['goods'] {
  const out: GoodsState['goods'] = {};
  for (const g of GOOD_LIST) {
    const s = t.goods[g];
    if (!s) continue;
    out[g] = { ...s, have: s.have * share };
    s.have *= 1 - share;
  }
  return out;
}
export function unload(t: Tribe, goods: GoodsState['goods']): void {
  for (const g of GOOD_LIST) {
    const s = goods[g];
    if (s && isVillage(t)) put(t, g, s.have, s.from, s.from === t.id ? 0 : s.hops + 1);
  }
}

/** Combien de choses venues d'ailleurs on trouve à ce marché : elles attirent du monde. */
export const wonders = (t: Tribe) => GOOD_LIST.filter((g) => t.goods[g]?.hops && enjoys(t, g)).length;

// --- Pour la fiche de tribu ---

export interface GoodsView {
  /** Ce qu'elle fait elle-même : la quantité, le tour de main, et dans combien d'autres villages on en trouve. */
  made: { good: Good; have: number; knack: number; users: number }[];
  /** Ce qui vient d'ailleurs, de quel village, et par quel vendeur. */
  bought: { good: Good; have: number; from: number; hops: number; via: number }[];
  comfort: number;
}
export const NO_GOODS: GoodsView = { made: [], bought: [], comfort: 0 };

export function goodsView(p: People, t: Tribe): GoodsView {
  if (!isVillage(t)) return NO_GOODS;
  const v: GoodsView = { made: [], bought: [], comfort: t.comfort };
  for (const g of GOOD_LIST) {
    const s = t.goods[g];
    if (!s || s.have < 0.5) continue;
    if (s.hops) v.bought.push({ good: g, have: s.have, from: s.from, hops: s.hops, via: s.via ?? s.from });
    else v.made.push({ good: g, have: s.have, knack: t.knack[g] ?? 0, users: buyers(p, t, g) });
  }
  return v;
}
