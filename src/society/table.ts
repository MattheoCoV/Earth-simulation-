import { RATION } from './ration';
import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { bygone, useOf } from '../modern/state';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { avgHunger } from './diplomacy';
import { GOODS, makes } from './goods';
import { markets } from './money';
import { title } from './polity';
import { realmOf } from './realm';
import { Job, countJob } from './trades';
import { hasWork, worksOf } from './works';

/**
 * Ce que l'on boit, ce que l'on garde pour l'hiver, et ce que l'on compte.
 *
 * Lois du monde :
 * - là où la **vigne** pousse, on finit par lui donner la meilleure pente. Il faut des années avant de boire, et une nuit de gel suffit à tout perdre ;
 * - de la bière ou du vin, une table et du feu : une **taverne**. On s'y console, on y parle, on s'y bat parfois ;
 * - un poisson pourrit en trois jours, sauf dans le sel ou la fumée. Un port qui a les deux remplit des **tonneaux de poisson** pour l'hiver, et en vend
 *   (les harengs de la Baltique ont nourri les villes de la Hanse) ;
 * - un roi qui prête, donne et taxe des terres qu'il n'a jamais vues finit par envoyer quelqu'un les compter : le **grand compte** (le Domesday Book, 1086).
 */
const VINES = 3;
/** Un baril nourrit une personne pendant six jours ; le port en garde au plus pour trois semaines. */
const CELLAR = 21 * RATION;
/** Jours de vendange, au début de l'automne. */
const PICKING = 195, PICK_DAYS = 8;

export interface Survey {
  by: string;
  who: number;
  souls: number;
  fields: number;
  herds: number;
  mills: number;
  lands: number;
}

export function freshTable() {
  return {
    /** Vignobles plantés, 0..3. */
    vines: 0,
    vinesTold: false,
    /** Poisson salé ou fumé, en mesures de nourriture. */
    fishStock: 0,
    fishTold: false,
    survey: null as Survey | null,
    /** On vendange en ce moment. */
    picking: false,
    brawls: 0,
  };
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const nearSea = (world: World, t: Tribe) => world.coastDistance[Math.floor(t.campY) * world.width + (((Math.floor(t.campX) % world.width) + world.width) % world.width)] <= 3;
/** Un port qui pêche, et de quoi conserver. */
export const cures = (t: Tribe, world: World) => t.found.includes('fish') && t.found.includes('iron') && nearSea(world, t);

export function dailyTable(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || !isVillage(t)) {
      if (t.vines || t.fishStock) (t.vines = 0), (t.fishStock = 0);
      t.picking = false;
      continue;
    }
    // Au sud, l'automne tombe six mois plus tard.
    const date = (day + (t.campY > world.height / 2 ? 180 : 0)) % 360;
    t.picking = t.vines >= 1 && t.besieged < 0 && !t.pest && date >= PICKING && date < PICKING + PICK_DAYS;
    if (t.vines && date === PICKING + PICK_DAYS && t.besieged < 0) harvest(t);
    if (t.vines && date === 45 && rng.chance(0.07)) frost(t, rng, chronicle, tick);
    if (t.fishStock > 0 || (day + t.id) % 10 === 0) salt(p, t, world, chronicle, tick, day);
    if ((day + t.id * 23) % 30) continue;
    plant(t, rng, chronicle, tick);
    if (hasWork(p, t, 'taverne')) night(p, t, rng, chronicle, tick);
    count(p, t, rng, chronicle, tick);
  }
}

// --- La vigne ---

function plant(t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!t.localGoods.includes('vin') || !makes(t, 'vin')) return void (t.vines = Math.max(0, t.vines - (t.vines ? 0.02 : 0)));
  if (!t.found.includes('iron') || t.population < 60 || t.grain < 10 * t.population || t.vines >= Math.min(VINES, t.population / 90)) return;
  const before = t.vines;
  t.vines = Math.min(VINES, t.vines + 0.03 * (0.5 + rng.next()));
  if (before < 1 && t.vines >= 1 && !t.vinesTold) {
    t.vinesTold = true;
    chronicle.add(tick, `Trois ans que l’on taille, que l’on attache et que l’on attend. Les premières vraies vignes de ${nameOf(t)} donnent un vin que tout le monde trouve aigre, et dont il ne reste rien le lendemain.`, t.id);
  }
}

function harvest(t: Tribe): void {
  const s = (t.goods.vin ??= { have: 0, from: t.id, hops: 0, via: t.id });
  s.have += Math.floor(t.vines) * 0.35 * GOODS.vin.each * t.population;
  t.silver += 0.02 * Math.floor(t.vines) * t.population * t.market;
}

function frost(t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.vines < 1) return;
  t.vines = Math.max(0.4, t.vines - 1);
  if (rng.chance(0.4)) chronicle.add(tick, `Une nuit de gel au printemps. À ${nameOf(t)}, on allume des feux entre les rangs de vigne jusqu’au matin, et l’on n’en sauve qu’une partie.`, t.id);
}

// --- Le poisson pour l'hiver ---

function salt(p: People, t: Tribe, world: World, chronicle: Chronicle, tick: number, day: number): void {
  if ((day + t.id) % 10 === 0 && cures(t, world) && t.besieged < 0) {
    const house = hasWork(p, t, 'saurisserie'), room = (house ? 1 : 0.3) * CELLAR * t.population - t.fishStock;
    if (room > 0) {
      // De la fumée suffit ; avec du sel, on en garde deux fois plus.
      const salted = t.ores.salt > 0.05 * t.population, more = Math.min(room, 10 * RATION * (0.012 * t.population + 1.5 * countJob(p, t, Job.Sailor)) * (house ? 1.5 : 0.6) * (salted ? 1 : 0.5));
      t.fishStock += more;
      if (salted) t.ores.salt = Math.max(0, t.ores.salt - 0.02 * more);
    } else if (house) t.silver += 0.01 * t.population * t.market * Math.min(3, markets(p, t).length);
  }
  if (t.fishStock <= 0) return;
  // Assiégé ou affamé, on ouvre les tonneaux.
  const hungry = avgHunger(p, t);
  if (t.store < 0.2 * t.population && (hungry > 0.4 || t.grain < 2 * t.population)) {
    const out = Math.min(t.fishStock, 0.7 * RATION * t.population);
    t.fishStock -= out;
    t.store += out;
    if (!t.fishTold && hungry > 0.4) {
      t.fishTold = true;
      chronicle.add(tick, `Il n’y a plus de grain à ${nameOf(t)}. On ouvre les tonneaux de poisson. Au bout de dix jours, les enfants jurent qu’ils n’en mangeront plus jamais de leur vie, et ils en ont une.`, t.id);
    }
  }
}

// --- La taverne ---

/** Où il boit ce soir (null : pas de taverne, ou pas ce soir). Une personne sur cinq, à tour de rôle. */
export function drinks(p: People, t: Tribe, i: number, day: number, hour: number): [number, number] | null {
  if (hour < 18 || hour >= 22 || (i + day) % 5 || t.pest || t.besieged >= 0) return null;
  const m = worksOf(p, t, 'taverne').find((o) => o.built >= 1);
  if (!m) return null;
  const a = Math.PI * (0.1 + 0.8 * ((i * 0.618) % 1)), r = 0.075 + 0.07 * ((i * 0.377) % 1);
  return [m.x + Math.cos(a) * r * 1.3, m.y + 0.02 + Math.sin(a) * r];
}

function night(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  t.silver += 0.006 * t.population;
  t.grudge = Math.max(0, t.grudge - 0.01);
  if (!rng.chance(0.05)) return;
  const bold = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 18 && p.age[i] < 50 && p.army[i] < 0 && p.caution[i] < 0.4 && p.pregnantSince[i] < 0 && p.health[i] > 0.5 && dist(p.x[i], p.y[i], t.campX, t.campY, 1e9) < 2);
  if (bold.length < 2) return;
  const a = bold[rng.int(bold.length)], b = bold[rng.int(bold.length)];
  if (a === b) return;
  for (const i of [a, b]) p.health[i] -= 0.15 + 0.1 * rng.next();
  if (t.brawls++ > 0 && !rng.chance(0.06)) return;
  // (Le même mensonge, à chaque époque.)
  if (bygone(t)) {
    const ride = useOf(t, 'automobile') > 0.3 ? ['sa voiture va plus vite que celle', 'de voiture'] : ['sa machine à vapeur tire plus fort que celle', 'de machine à vapeur'];
    return void chronicle.add(tick, `Dans un café de ${nameOf(t)}, ${p.names[a]} dit que ${ride[0]} de ${p.names[b]}. Aucun des deux n’a ${ride[1]}. On ramasse un banc, trois dents et une oreille.`, t.id);
  }
  chronicle.add(tick, `À la taverne de ${nameOf(t)}, ${p.names[a]} dit que son cheval va plus vite que celui de ${p.names[b]}. Aucun des deux n’a de cheval. On ramasse un banc, trois dents et une oreille.`, t.id);
}

// --- Le grand compte ---

function count(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const L = leaderOf(p, t);
  if ((t.rank !== 'royaume' && t.rank !== 'duché') || t.rule !== 'chef' || L < 0 || t.minor >= 0 || !t.found.includes('writing') || t.survey?.who === L || t.atWar.length || t.pest || t.silver < 0.2 * t.population || !rng.chance(0.02)) return;
  const lands = realmOf(p, t), sum = (f: (o: Tribe) => number) => Math.round(lands.reduce((s, o) => s + f(o), 0));
  const first = !p.tribes.some((o) => o.survey);
  t.survey = { by: p.names[L], who: L, souls: sum((o) => o.population), fields: sum((o) => o.tilled), herds: sum((o) => o.herd), mills: p.monuments.filter((m) => m.kind === 'vent' && m.built >= 1 && !m.ruin && lands.some((o) => o.id === m.tribe)).length + lands.filter((o) => o.mill >= 1).length, lands: lands.length };
  t.silver -= 0.1 * t.population;
  // Ce qui est écrit se paie : plus personne ne peut dire qu'il a oublié une vache.
  for (const o of lands) if (o !== t) {
    const due = Math.min(o.silver, 0.12 * o.population);
    o.silver -= due;
    t.silver += due;
    o.strain = Math.min(1, o.strain + 0.04);
    o.grudge = Math.min(1, o.grudge + 0.03);
  }
  const s = t.survey;
  chronicle.add(tick, first
    ? `${title(p, t)} veut savoir ce que ${p.sex[L] ? 'le roi' : 'la reine'} possède vraiment. Des clercs vont dans ${s.lands > 1 ? `les ${s.lands} terres du royaume` : 'chaque ferme'} et posent à tous les mêmes questions : ${s.souls} personnes, ${s.herds} bêtes, ${s.mills} moulin${s.mills > 1 ? 's' : ''}. Pas un bœuf n’est oublié. On appelle ce livre le Jugement, parce qu’on ne peut pas y faire appel.`
    : `${title(p, t)} fait recompter ses terres : ${s.souls} personnes et ${s.herds} bêtes, écrites dans un livre que l’on garde sous trois serrures.`, t.id);
}

export interface TableView {
  vines: number;
  picking: boolean;
  /** Jours de poisson en réserve. */
  fish: number;
  survey: Survey | null;
}
export const NO_TABLE: TableView = { vines: 0, picking: false, fish: 0, survey: null };
export const tableView = (t: Tribe): TableView =>
  t.vines < 1 && t.fishStock <= 0 && !t.survey ? NO_TABLE : { vines: Math.floor(t.vines), picking: t.picking, fish: Math.round(t.fishStock / Math.max(1, RATION * t.population)), survey: t.survey };
