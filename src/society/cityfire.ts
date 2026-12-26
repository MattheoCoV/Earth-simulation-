import { eraSeen, over } from '../modern/state';
import { wreck } from '../modern/yards';
import { type People, type Tribe, leaderOf, tileAt } from '../agents/people';
import type { Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { witness } from './beliefs';
import { isVillage } from './cohesion';
import { atHome } from './country';
import { PER_HOME, addHomes, farmHomes } from './homes';
import { hasWork } from './works';
import { burnBetter, sturdy } from './upgrades';
import { wreckShops } from './workshops';
import { hasLaw, wrong } from './laws';
import { haul } from './materials';
import { title, will } from './polity';
import { honor } from './prestige';
import { pipedWater } from './water';

/**
 * Les villes brûlent.
 *
 * Lois du monde :
 * - chaque maison a son feu, et des murs de bois sous un toit de paille. Seule dans son champ, elle brûle seule ;
 *   serrée contre les autres, elle les emporte. Plus une cité est grande et dense, plus elle a de chances de brûler ;
 * - le temps sec et le vent poussent les flammes, l'eau et les bras les arrêtent. À Rome, en 64, le feu dura neuf jours ;
 * - pendant un siège, il suffit d'une flèche enflammée ;
 * - on rebâtit, et l'on apprend : après un grand feu, quelqu'un remarque que le four du potier, lui, est toujours debout.
 *   Un toit d'argile cuite ne prend pas feu, mais il faut de l'argile, et du bois pour la cuire ;
 * - on peut aussi l'écrire : pas de maison contre le mur du voisin, de l'eau gardée dans chaque rue ;
 * - et l'on regarde ce que fait celui qui gouverne, ce jour-là.
 */

const YEAR = 360 * TICKS_PER_DAY;
/** Au-dessous, un feu n'est que le malheur d'une famille : on n'en parle pas dans la chronique. */
const GREAT = 4;
/** Charges d'argile et de bois pour un toit de tuiles. */
const CLAY = 1.2, KILN = 0.5;

export function freshCityFire() {
  return {
    /** Le feu qui court en ce moment dans les rues, 0..1. */
    blaze: 0,
    /** Depuis quand, combien de maisons il a prises, sur combien, combien de morts, et le grenier. */
    blazeSince: 0,
    blazeHomes: 0,
    blazeTown: 0,
    blazeDead: 0,
    blazeStore: false,
    blazeTold: false,
    /** Le dernier grand feu. */
    lastBlaze: -1e9,
    /** Maisons couvertes de tuiles. */
    tileRoofs: 0,
  };
}
export type CityFireState = ReturnType<typeof freshCityFire>;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Les maisons du bourg, sans les fermes. */
const townHomes = (t: Tribe) => Math.max(0, t.homes - farmHomes(t));
/** Part des toits qui ne brûlent pas. */
export const tiled = (t: Pick<Tribe, 'homes' | 'tileRoofs'>) => (t.homes > 0 ? clamp01(t.tileRoofs / t.homes) : 0);
/** A-t-elle brûlé il y a peu ? C'est là qu'on cherche comment faire mieux. */
export const singed = (t: Tribe, tick: number, years = 12) => tick - t.lastBlaze < years * YEAR;
/** À quel point les maisons se touchent, 0..1. */
const dense = (homes: number) => clamp01((homes - 6) / 48);

/** Chaque jour : une braise de trop, ou le feu qui court déjà. */
export function dailyCityFire(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (t.tileRoofs > t.homes) t.tileRoofs = t.homes;
    if (!isVillage(t)) {
      t.blaze = 0;
      continue;
    }
    const here = tileAt(world, t.campX, t.campY);
    const dry = clamp01(1.1 - 1.2 * climate.rain[here]) * clamp01((climate.temperature[here] + 5) / 25);
    if (t.blaze > 0) burn(p, t, world, dry, climate.water[here], rng, chronicle, tick);
    else if (rng.chance(spark(t, dry))) light(t, 0.12 + 0.3 * rng.next(), tick);
    if ((day + t.id) % 30 === 11) reroof(t, world, chronicle, tick);
  }
}

/** Le risque d'un jour : une grande cité de bois et de paille brûle à peu près une fois par génération. */
function spark(t: Tribe, dry: number): number {
  const n = townHomes(t);
  if (n < 8) return 0;
  return ((n / 100) * (0.3 + 0.7 * dense(n)) * (0.4 + dry) * (1 - 0.7 * tiled(t)) * (1 - 0.25 * sturdy(t)) * (hasLaw(t, 'feu') ? 0.6 : 1) * (over(t, 'guet') ? 0.5 : t.watch ? 0.7 : 1) * (t.besieged >= 0 ? 12 : 1)) / (360 * 4.5);
}

/** Le feu prend. */
export function light(t: Tribe, force: number, tick: number): void {
  t.blaze = force;
  t.blazeSince = tick;
  t.blazeHomes = t.blazeDead = 0;
  t.blazeTown = Math.round(townHomes(t));
  t.blazeStore = t.blazeTold = false;
}

/** Un jour de feu : ce qu'il gagne, ce qu'on lui reprend, ce qu'il emporte. */
function burn(p: People, t: Tribe, world: World, dry: number, water: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const n = townHomes(t), clay = tiled(t);
  const taken = Math.min(n, n * 0.18 * t.blaze * (1 - 0.75 * clay) * (0.6 + 0.8 * rng.next()));
  addHomes(t, -taken);
  burnBetter(t, taken / Math.max(1, n));
  wreckShops(t, (1.2 * taken) / Math.max(1, n), 'feu', rng, chronicle, tick);
  if (t.modern.open) wreck(p, t, (0.35 * taken) / Math.max(1, n), rng, chronicle, tick, 'noircie');
  t.tileRoofs = Math.max(0, t.tileRoofs - 0.25 * taken * clay);
  t.blazeHomes += taken;
  t.wood *= 1 - 0.2 * t.blaze;
  if (!t.blazeStore && t.granary > 0.5 && rng.chance(0.16 * t.blaze)) {
    t.blazeStore = true;
    t.granary = 0.3;
    t.grain *= 0.45;
    t.reserved *= 0.45;
  }
  // On sort à temps, presque toujours.
  let caught = taken * PER_HOME * 0.022;
  const inside = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.army[i] < 0 && p.post[i] < 0 && atHome(p, i, t, world.width));
  while (inside.length && rng.chance(Math.min(1, caught--))) {
    const [i] = inside.splice(rng.int(inside.length), 1);
    p.lostInFire.add(i);
    t.blazeDead++;
  }
  if (t.blaze > 0.4 && t.blazeHomes >= 2 && !t.blazeTold) {
    t.blazeTold = true;
    const where = t.city || `le village de la tribu ${t.name}`;
    chronicle.add(tick, `${t.besieged >= 0 ? 'Une flèche enflammée passe le rempart et se plante dans la paille' : ORIGINS[rng.int(ORIGINS.length)]}. Le vent pousse les flammes d'un toit à l'autre : ${where} brûle.`, t.id);
  }
  // De l'eau tout près, beaucoup de bras, des rues assez larges.
  const buckets = 0.1 + 0.16 * clamp01(water / 160) + (pipedWater(t) ? 0.16 : 0) + (t.well ? 0.04 : 0) + 0.08 * t.canal;
  const fight = buckets * (t.besieged >= 0 ? 0.5 : 1) + (hasLaw(t, 'feu') ? 0.14 : 0) + (hasWork(p, t, 'beffroi') ? 0.12 : 0) + 0.05 * Math.min(6, (tick - t.blazeSince) / TICKS_PER_DAY);
  const push = (0.13 + 0.52 * dense(n)) * (0.4 + 0.9 * dry) * (1 - 0.7 * clay) * (0.3 + 1.4 * rng.next());
  t.blaze = clamp01(t.blaze + push - fight);
  if (t.blaze < 0.05) out(p, t, chronicle, tick);
}

/** D'où cela part. */
const ORIGINS = ['Des braises sautent d’un foyer mal couvert, au milieu de la nuit', 'Des étincelles montent d’un four de potier et retombent sur un toit de paille', 'Un tas de foin prend feu, en plein midi', 'Une torche tombe dans une ruelle'];

/** Le feu s'éteint : on compte, on accuse, on rebâtit. */
function out(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  t.blaze = 0;
  const lost = Math.round(t.blazeHomes), days = Math.max(1, Math.round((tick - t.blazeSince) / TICKS_PER_DAY));
  if (lost < GREAT) return;
  const share = clamp01(lost / Math.max(1, t.blazeTown));
  t.lastBlaze = tick;
  witness(t, 'feu', 0.6 + share);
  wrong(t, 'feu', 0.4 + 1.2 * share);
  const dead = t.blazeDead ? ` ${t.blazeDead > 1 ? `${t.blazeDead} personnes n'ont pas pu sortir` : "Une personne n'a pas pu sortir"}.` : ' Tout le monde a pu sortir.';
  let next = '';
  // Ce que fait celui qui gouverne compte autant que le feu.
  const spare = t.grain - 12 * t.population;
  if (will(p, t).generosity > 0.5 && spare > 0) {
    t.grain -= Math.min(spare, 6 * lost);
    t.grudge = Math.max(0, t.grudge - 0.15);
    const chief = leaderOf(p, t);
    if (chief >= 0 && t.rule === 'chef') honor(p, chief, 0.5, 'a nourri les siens après le grand feu');
    next = ` ${title(p, t)} ouvre les réserves et loge les familles sous des tentes.`;
  } else if (share > 0.15) {
    t.grudge = Math.min(1, t.grudge + 0.35 * share);
    next = ' On murmure que ceux qui gouvernent ont surtout sauvé leurs coffres.';
  }
  chronicle.add(tick, `Le feu s'éteint enfin ${t.city ? `à ${t.city}` : `au village de la tribu ${t.name}`}, après ${days > 1 ? `${days} jours` : 'une nuit'} : ${lost} maisons sur ${t.blazeTown}${t.blazeStore ? ', et le grenier,' : ''} ne sont plus que cendres.${dead}${next}`, t.id);
}

/** Une fois par mois : des toits de paille refaits en tuiles, bien plus vite quand on rebâtit après un feu. */
function reroof(t: Tribe, world: World, chronicle: Chronicle, tick: number): void {
  if (!t.found.includes('tile') || t.tileRoofs >= t.homes || t.blaze > 0) return;
  const before = tiled(t);
  let n = Math.min(t.homes - t.tileRoofs, (0.006 + (singed(t, tick, 6) ? 0.025 : 0)) * t.homes * (t.city ? 1 : 0.6));
  n = Math.min(n, t.clay / CLAY, t.wood / KILN);
  if (n <= 0) {
    // Pas assez d'argile ou de bois au tas : quelqu'un y retourne.
    haul(t, world, t.clay < CLAY ? 'clay' : 'wood');
    return;
  }
  t.clay -= n * CLAY;
  t.wood -= n * KILN;
  t.tileRoofs += n;
  // (Une ville qui grandit repasse souvent par la moitié, et au temps des usines plus personne ne regarde les toits : on le raconte une fois.)
  if (before < 0.5 && tiled(t) >= 0.5 && eraSeen(t) < 12 && !chronicle.events.some((e) => e.tribe === t.id && e.text.includes('plus jaune mais rouge'))) chronicle.add(tick, `Du haut de la colline, ${t.city || `le village de la tribu ${t.name}`} n'est plus jaune mais rouge : plus d'une maison sur deux porte un toit de tuiles.`, t.id);
}
