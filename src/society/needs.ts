import { RATION } from './ration';
import { addHomes, homesNeeded, roofless } from './homes';
import { FireFirst, WATER_MIN, dist, tileAt, type People, type Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { worthTelling, anew } from '../events/news';
import { learn } from '../mind/learning';
import { nearestStone } from '../mind/tools';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { isCaptive } from './bondage';
import { isVillage } from './cohesion';
import { allied, atWar, avgHunger, balance, remember, strength, traded } from './diplomacy';
import type { Farm } from './farms';
import { title, will } from './polity';
import { sameRealm } from './realm';
import { holdLand } from './territory';
import { wayTo } from './seafaring';
import { bygone } from '../modern/state';
import { ORE_NAMES, findLodes, metalOf, missingOre, oreAt, recipeOf, type Ore } from './ores';
import { needsArms } from './war';
import { pipedWater } from './water';

/**
 * Ce qui manque à une communauté, et ce qu'elle décide d'y faire.
 *
 * Une bande, un village ou une cité ressent huit besoins : manger, boire, se loger, se couvrir, s'outiller, et, une fois
 * installée, trouver du bois quand la forêt a trop reculé, du sel, et du métal pour ses forges.
 * Quand l'un d'eux n'est plus couvert, la même question se pose toujours, et chacun y répond selon ce qu'il a
 * autour de lui et selon le caractère de ceux qui décident :
 * - s'étendre : un village fonde un hameau là où se trouve ce qui lui manque, sur une terre libre ;
 *   une bande va camper plus loin ;
 * - échanger : trouver un voisin qui en a trop, et lui donner en retour ce que l'on a soi-même en trop ;
 * - conquérir : prendre à un voisin qui en a. C'est le conseil qui décide de la guerre (voir diplomacy.ts), et ce
 *   manque devient l'une de ses raisons.
 *
 * Rien ne dit à l'avance quelle réponse est la bonne : si le manque dure, on s'en souvient et l'on essaie autre
 * chose ; si elle a marché, on y reviendra plus volontiers, et les tribus nées de celle-ci aussi.
 */

export type Need = 'nourriture' | 'eau' | 'toit' | 'vêtements' | 'outils' | 'bois' | 'sel' | 'métal';
export type Way = 'étendre' | 'échanger' | 'conquérir';
export const NEEDS: Need[] = ['nourriture', 'eau', 'toit', 'vêtements', 'outils', 'bois', 'sel', 'métal'];

export interface Answer {
  way: Way;
  /** La tribu avec qui l'on échange, ou que l'on convoite (-1 : aucune). */
  target: number;
  since: number;
  /** Force du manque quand on a choisi. */
  from: number;
  /** Le manque a cessé : la leçon est déjà retenue. */
  worked?: boolean;
}

/** Quelques familles installées loin du village, là où se trouve ce qui lui manque. */
export interface Hamlet {
  tile: number;
  x: number;
  y: number;
  need: Need;
  since: number;
  /** Pris à une autre tribu (-1 : la terre était libre). */
  from: number;
  /** Le minerai que l'on y tire de la terre ('' : aucun). */
  ore: Ore | '';
  /** Y a-t-il assez de monde pour y travailler, 0..1 (voir country.ts). */
  hands: number;
}

export function freshNeeds() {
  return {
    /** Force de chaque manque, 0 (rien ne manque) .. 1 (c'est grave), lissée sur quelques semaines. */
    wants: { nourriture: 0, eau: 0, toit: 0, vêtements: 0, outils: 0, bois: 0, sel: 0, métal: 0 } as Record<Need, number>,
    answers: {} as Partial<Record<Need, Answer>>,
    /** Ce que l'expérience a appris : confiance dans chaque réponse (1 au départ). */
    lessons: { étendre: 1, échanger: 1, conquérir: 1 } as Record<Way, number>,
    hamlets: [] as Hamlet[],
    /** Les fermes loin du village (voir farms.ts), et si la chronique a raconté la première. */
    farms: [] as Farm[],
    farmTold: false,
    /** On boit l'eau apportée d'ailleurs (`carried`) jusqu'à ce tick. */
    waterUntil: -1e9,
    carried: false,
    /** Une victoire toute fraîche : ce qu'on y a gagné reste à prendre. */
    wonOver: -1,
    /** Dernière fois que la chronique a raconté chaque réponse à chaque manque. */
    needTold: {} as Record<string, number>,
  };
}

const YEAR = 360 * TICKS_PER_DAY;
/** On fait le point tous les dix jours. */
const ROUND = 10;
/** À partir de quand un manque demande une réponse, et en dessous de quoi il est réglé. */
export const PRESSING = 0.35;
const SETTLED = 0.12;
/** Une réponse a un an pour faire ses preuves. */
const TRIAL = YEAR;
/** Un hameau : jusqu'où on le fonde. */
const HAMLET_REACH = 8;
const WATER_REACH = 4;
/** Combien de monde un bon hameau nourrit. */
const HAMLET_MOUTHS = 9;
/** Lingots et pains de sel qu'un hameau de mineurs envoie en dix jours, et ce qu'un village en garde par personne. */
const MINED: Record<Ore, number> = { copper: 4, tin: 0.5, iron: 5, salt: 6 };
const MINE_ROOM = 0.6;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const grown = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 14);

/** Sait-elle bâtir ? Sinon, du bois ne lui servirait à rien : c'est ce savoir qu'elle va chercher. */
const knowsRoofs = (t: Tribe) => (t.fireFirsts & FireFirst.Shelter) !== 0;

// --- Ce qui manque ---

/** Un village qui vit de grain et de bêtes cherche du sel ; celui dont les forges s'arrêtent cherche leur métal. */
const lacksSalt = (t: Tribe) => (isVillage(t) && !t.lodes.includes('salt') ? 0.5 * clamp01(1 - t.ores.salt / (SALT_GOAL * Math.max(1, t.population))) : 0);
const lacksMetal = (t: Tribe) => (isVillage(t) && missingOre(t) && needsArms(t) ? (t.atWar.length ? 0.75 : 0.5) : 0);

/** Plus un arbre à portée, et le tas du village est bas. Un hameau se débrouille avec des branches ; une ville, non. */
const lacksWood = (t: Tribe) => (isVillage(t) && t.nearWood >= 0 ? 0.65 * clamp01((0.32 - t.nearWood) / 0.22) * clamp01((t.population - 40) / 80) * clamp01(1.3 - t.wood / (WOOD_GOAL * Math.max(1, t.population))) : 0);

/** Un village plein craint toujours l'hiver prochain. Une ville moderne qui a deux ans de grain dans ses silos pense à autre chose. */
const fearsHunger = (t: Tribe) => (bygone(t) ? clamp01(2 - t.grain / Math.max(1, 360 * RATION * t.population)) : 1);

/** Force de chaque manque aujourd'hui. */
export function lacks(p: People, t: Tribe, world: World, climate: Climate): Record<Need, number> {
  const m = (p.members[t.id] ?? []).filter((i) => p.alive[i]);
  const n = Math.max(1, m.length);
  let thirst = 0, cold = 0, bare = 0, unarmed = 0, adults = 0;
  for (const i of m) {
    thirst += p.thirst[i] / n;
    cold += p.cold[i] / n;
    if (p.clothes[i] < 0.15) bare += 1 / n;
    if (p.age[i] >= 14) adults++, p.tool[i] < 0.05 && unarmed++;
  }
  const here = tileAt(world, t.campX, t.campY);
  // Le bois des environs, ou la terre à bâtir pour qui connaît l'argile.
  const timber = Math.max(t.nearWood >= 0 ? t.nearWood : world.wood[here] / 255, t.found.includes('pottery') ? 0.3 : 0);
  const builds = knowsRoofs(t);
  return {
    // La faim d'aujourd'hui, ou celle qu'on voit venir quand la terre porte déjà trop de monde.
    nourriture: Math.max(clamp01((avgHunger(p, t) - 0.3) / 0.35), 0.7 * clamp01((t.population / Math.max(1, t.capacity) - 0.85) / 0.4) * (t.capacity > 0 ? 1 : 0) * fearsHunger(t)),
    eau: Math.max(clamp01((thirst - 0.35) / 0.3), climate.water[here] < WATER_MIN && !t.well && !pipedWater(t) ? (t.carried ? 0.2 : 0.6) : 0),
    // Le manque suit le nombre de gens sans toit. Là où le bois ne manque pas, il suffit de bâtir (voir decide.ts).
    // Qui ne sait pas bâtir regarde comment font les voisins, surtout s'il ne bouge plus.
    toit: builds ? clamp01((1.6 * roofless(t)) / n) * clamp01((0.4 - timber) / 0.3) : isVillage(t) ? 0.7 : 0.4,
    // Qui ne sait pas encore se couvrir d'une peau ne pense pas à en chercher.
    vêtements: !(t.fireFirsts & FireFirst.Clothes) ? 0 : Math.max(clamp01((cold - 0.2) / 0.3), climate.temperature[here] < 6 ? 0.8 * clamp01(bare * 1.4 - 0.4) : 0),
    outils: t.fireFirsts & FireFirst.Tool && !nearestStone(world, here) ? 0.8 * clamp01((unarmed / Math.max(1, adults) - t.tools / Math.max(1, adults)) * 1.3 - 0.3) : 0,
    bois: lacksWood(t),
    sel: lacksSalt(t),
    métal: lacksMetal(t),
  };
}

// --- Où se trouve ce qui manque ---

/** Ce qu'une case offre pour ce besoin (0..1). */
export function richness(need: Need, t: Tribe, tile: number, world: World, climate: Climate): number {
  if (world.elevation[tile] < 0) return 0;
  if (need === 'toit' && !knowsRoofs(t)) return 0;
  switch (need) {
    case 'nourriture':
      return clamp01((climate.game[tile] + climate.plants[tile] * (world.plants[tile] / 255)) / 1.3);
    case 'eau':
      return climate.water[tile] >= WATER_MIN ? 0.4 + 0.6 * (climate.water[tile] / 255) : 0;
    case 'toit':
    case 'bois':
      return world.wood[tile] / 255;
    case 'vêtements':
      return clamp01(climate.game[tile]);
    case 'outils':
      return world.stone[tile] > 80 ? world.stone[tile] / 255 : 0;
    case 'sel':
      return oreAt(world, tile) === 'salt' ? 0.9 : 0;
    case 'métal': {
      const ore = missingOre(t);
      return ore && oreAt(world, tile) === ore ? 0.95 : 0;
    }
  }
}

/** La meilleure case pour un hameau : ni trop loin, ni déjà prise (ou, après une victoire, chez le vaincu). */
function site(p: People, t: Tribe, need: Need, world: World, climate: Climate, loser?: Tribe): { tile: number; x: number; y: number; score: number } | null {
  const W = world.width, water = waterways(world);
  // Autour du village, on cueille et l'on chasse déjà : pour manger mieux, il faut aller plus loin.
  const from = need === 'nourriture' ? 4 : 1, reach = need === 'eau' ? WATER_REACH : loser ? HAMLET_REACH + 4 : HAMLET_REACH;
  const cx = Math.floor(t.campX), cy = Math.floor(t.campY);
  let best: { tile: number; x: number; y: number; score: number } | null = null;
  for (let dy = -reach; dy <= reach; dy++) {
    const y = cy + dy;
    if (y < 0 || y >= world.height) continue;
    for (let dx = -reach; dx <= reach; dx++) {
      const d = Math.hypot(dx, dy);
      if (d > reach || d < from) continue;
      const tile = y * W + ((cx + dx + W) % W);
      const good = richness(need, t, tile, world, climate);
      if (good < 0.3) continue;
      const holder = p.land ? p.land.holder(tile) : -1;
      if (loser ? holder !== loser.id : holder >= 0 && holder !== t.id) continue;
      const score = good / (1 + 0.08 * d);
      if (best && score <= best.score) continue;
      const spot = water.campSpot(tile);
      if (!spot || p.borders.list.some((o) => o.fallen < 0 && dist(spot[0], spot[1], o.x, o.y, W) < 0.5) || p.tribes.some((o) => o.population > 0 && ((o !== t && dist(spot[0], spot[1], o.campX, o.campY, W) < 1.5) || o.hamlets.some((h) => h.tile === tile) || o.farms.some((f) => f.tile === tile && !(o === t && oreAt(world, tile)))))) continue;
      best = { tile, x: spot[0], y: spot[1], score };
    }
  }
  return best;
}

// --- Ce qu'on peut donner et recevoir ---

/** Ce qu'une tribu a en trop pour ce besoin (0 : rien à céder ; 1 : largement). */
export function spare(p: People, t: Tribe, need: Need, world: World, climate: Climate, seeker?: Tribe): number {
  const here = tileAt(world, t.campX, t.campY), n = Math.max(1, t.population);
  switch (need) {
    case 'nourriture': {
      // Un village garde de quoi attendre la moisson ; une bande, de quoi manger quelques jours.
      const each = (t.store + t.grain) / n, keep = isVillage(t) ? 8 : 0.8;
      return avgHunger(p, t) > 0.35 ? 0 : clamp01((each - keep) / keep);
    }
    case 'eau':
      return climate.water[here] >= 80 ? 1 : 0;
    case 'toit':
      if (seeker && !knowsRoofs(seeker)) return knowsRoofs(t) ? 1 : 0;
      return t.shelter > 0.3 ? clamp01(((t.nearWood >= 0 ? 255 * t.nearWood : world.wood[here]) - 90) / 80) : 0;
    case 'vêtements': {
      let hides = 0;
      for (const i of p.members[t.id] ?? []) if (p.alive[i] && p.clothes[i] > 0.3) hides += p.hides[i];
      return clamp01(Math.max(hides / n - 0.2, (t.herd / n - 0.2) * 2));
    }
    case 'outils':
      return clamp01(Math.max((t.tools / n - 0.12) * 5, t.fireFirsts & FireFirst.Tool && nearestStone(world, here) ? 0.6 : 0));
    case 'bois':
      return clamp01(((t.nearWood >= 0 ? t.nearWood : world.wood[here] / 255) - 0.45) / 0.25);
    case 'sel':
      return t.lodes.includes('salt') ? 1 : clamp01(t.ores.salt / n - 0.4);
    case 'métal': {
      // Qui a le gisement sur ses terres en tire, même s'il ne sait pas quoi en faire.
      const ore = seeker && missingOre(seeker);
      return !ore ? 0 : t.lodes.includes(ore) ? 1 : metalOf(t) && !needsArms(t) ? clamp01(t.ores[ore] / 20) : 0;
    }
  }
}

/** Ce que A donne en échange, pour une valeur en nourriture ; renvoie ce que c'est, en mots, ou '' s'il n'a rien. */
function pay(p: People, A: Tribe, B: Tribe, need: Need, value: number, dry = false): string {
  const n = Math.max(1, A.population);
  const give = (key: 'silver' | 'jars' | 'tools' | 'herd' | 'grain' | 'store', keep: number, price: number): boolean => {
    const amount = value / price;
    if (A[key] - amount < keep * n) return false;
    if (!dry) {
      A[key] -= amount;
      B[key] += amount;
      if (key === 'grain') A.reserved = Math.min(A.reserved, A.grain);
    }
    return true;
  };
  if (A.silver > 0.3 * n && give('silver', 0.1, 1)) return 'de l’argent';
  if (need !== 'nourriture' && give('grain', isVillage(A) ? 6 : 0.6, 1)) return 'du grain';
  if (need !== 'nourriture' && give('store', 0.6, 1)) return 'de la viande';
  if (give('jars', 0.3, 1.5)) return 'des jarres';
  if (need !== 'outils' && give('tools', 0.12, 4)) return 'des outils';
  if (need !== 'vêtements' && give('herd', 0.1, 15)) return 'des bêtes';
  // Des peaux, quelques-unes par personne : ce que les bandes ont le plus souvent à offrir.
  if (need !== 'vêtements') {
    const count = Math.max(1, Math.round(value / 2));
    const from = (p.members[A.id] ?? []).filter((i) => p.alive[i] && p.hides[i] >= 1 && p.clothes[i] > 0.2);
    if (from.length >= count) {
      const to = (p.members[B.id] ?? []).filter((i) => p.alive[i] && p.hides[i] < 2);
      if (!dry) for (let k = 0; k < count; k++) (p.hides[from[k]] -= 1), to[k] !== undefined && (p.hides[to[k]] += 1);
      return 'des peaux';
    }
  }
  return '';
}

/** Quand on a peu à donner, on repart avec moins. */
const SMALL = 0.25;

/** Ce qu'il faut pour dix jours, et ce que cela vaut en nourriture. */
function lot(A: Tribe, need: Need): number {
  return { nourriture: RATION * ROUND * A.population * 0.6, eau: 0.1 * A.population, toit: 0.15 * A.population, vêtements: 4, outils: 4, bois: 0.12 * A.population, sel: 0.03 * A.population, métal: METAL_LOT * 1.5 }[need];
}

/** Ce qu'un convoi apporte de métal, en armes à forger ; et ce qu'un village aime avoir de sel par personne. */
const METAL_LOT = 5;
const SALT_GOAL = 0.3;
/** Le bois qu'un village aime avoir au tas, par personne, en charges ; ce qu'un convoi ou un hameau lui en apporte ; et au-delà de quoi on n'abat plus. */
const WOOD_GOAL = 0.35, WOOD_LOT = 0.15, WOOD_ROOM = 1.2;
const oreLoad = (t: Tribe, ore: Ore) => METAL_LOT * (recipeOf(t)[ore] ?? 0);

/** Ce que l'on reçoit arrive chez ceux qui en manquent le plus. */
function receive(p: People, A: Tribe, need: Need, tick: number, strength = 1): void {
  if (need === 'eau') (A.waterUntil = tick + (ROUND + 2) * TICKS_PER_DAY), (A.carried = true);
  else if (need === 'toit' && !knowsRoofs(A)) {
    const pupil = grown(p, A).reduce((a, b) => (a < 0 || p.drive[b] > p.drive[a] ? b : a), -1);
    if (pupil >= 0) learn(p, pupil, 'build', 0.6), (A.fireFirsts |= FireFirst.Shelter), addHomes(A, Math.max(0, 1 - A.homes));
  } else if (need === 'toit') A.wood += 0.3 * homesNeeded(A) * strength;
  else if (need === 'vêtements') {
    const bare = (p.members[A.id] ?? []).filter((i) => p.alive[i] && p.hides[i] < 1).sort((a, b) => p.clothes[a] - p.clothes[b]);
    for (const i of bare.slice(0, Math.round(2 * strength))) p.hides[i] += 1;
  } else if (need === 'outils') {
    const empty = grown(p, A).sort((a, b) => p.tool[a] - p.tool[b]);
    for (const i of empty.slice(0, Math.round(2 * strength))) p.tool[i] = 1;
  } else if (need === 'bois') A.wood = Math.max(A.wood, Math.min(WOOD_ROOM * A.population, A.wood + WOOD_LOT * A.population * strength));
  else if (need === 'sel') A.ores.salt += 0.12 * A.population * strength;
  else if (need === 'métal') {
    const ore = missingOre(A);
    if (ore) A.ores[ore] += oreLoad(A, ore) * strength;
  }
}

/** Peut-on commercer avec eux ? À quel point est-ce facile (0 : non) ? */
function dealing(p: People, A: Tribe, B: Tribe, need: Need, world: World, climate: Climate): number {
  const r = A.relations[B.id];
  if (B === A || B.population <= 0 || r === undefined || r < -0.25 || atWar(A, B)) return 0;
  const far = wayTo(p, A, B, world.width);
  if (far > (need === 'eau' ? WATER_REACH + 1 : isVillage(A) ? 12 : 5)) return 0;
  const has = spare(p, B, need, world, climate, A);
  if (has <= 0.05) return 0;
  // Entre suzerain et vassal, ou entre alliés, on s'entraide ; un ami fait crédit ; un autre veut être payé.
  const kin = sameRealm(p, A, B) || allied(A, B);
  if (!kin && !pay(p, A, B, need, SMALL * lot(A, need), true) && r < 0.35) return 0;
  return (0.5 + 0.5 * has) * (1 + 0.4 * r + (kin ? 0.3 : 0)) / (1 + 0.06 * far);
}

/** Ce que B a, et que A voudrait lui prendre (0..1). */
function prize(B: Tribe, A: Tribe, need: Need, p: People, world: World, climate: Climate): number {
  if (need === 'nourriture') return clamp01((B.store + B.grain + 2 * B.herd) / Math.max(1, A.population) / (isVillage(A) ? 8 : 1.5));
  return Math.max(richness(need, A, tileAt(world, B.campX, B.campY), world, climate), 0.8 * spare(p, B, need, world, climate, A));
}

// --- Choisir ---

export interface Option {
  way: Way;
  target: number;
  score: number;
}

/** Les réponses possibles à un manque, la meilleure d'abord. */
export function options(p: People, A: Tribe, need: Need, world: World, climate: Climate, tick: number): Option[] {
  const out: Option[] = [];
  const soul = will(p, A), bold = 1 - soul.caution, level = A.wants[need];
  const add = (way: Way, target: number, score: number) => score > 0.12 && out.push({ way, target, score: score * A.lessons[way] });

  // Une terre libre : un prudent la préfère à une querelle, mais il faut des bras à y envoyer.
  if (isVillage(A)) {
    const hands = grown(p, A).length;
    if (hands >= 15 && A.hamlets.length < maxHamlets(A)) {
      const s = site(p, A, need, world, climate);
      if (s) add('étendre', -1, s.score * (0.6 + 0.5 * soul.caution));
    }
  } else if (roomToRoam(A, need, world, climate)) add('étendre', -1, 0.55 + 0.2 * bold);

  for (const B of p.tribes) {
    if (B === A || B.population <= 0 || A.relations[B.id] === undefined) continue;
    const deal = dealing(p, A, B, need, world, climate);
    if (deal) add('échanger', B.id, deal * (0.45 + 0.55 * soul.sociability));
    // On n'apprend pas un savoir en faisant la guerre.
    if (need === 'toit' && !knowsRoofs(A)) continue;
    if (allied(A, B) || sameRealm(p, A, B) || tick < (A.truce[B.id] ?? -1e9)) continue;
    if (wayTo(p, A, B, world.width) > (isVillage(A) ? 14 : 8)) continue;
    // On ne se bat que pour ce qu'ils ont, si l'on croit pouvoir gagner et si l'on n'a pas trop de scrupules.
    const ratio = strength(p, A) / Math.max(1, strength(p, B) * (1 + 0.8 * B.wall));
    if (ratio < 0.7) continue;
    const { grief, good } = balance(A, B);
    add('conquérir', B.id, prize(B, A, need, p, world, climate) * (0.1 + 0.9 * bold) * Math.min(1.4, ratio) * (1.1 - 0.7 * soul.generosity) * (0.5 + level) + 0.2 * Math.min(1, grief) - 0.5 * good);
  }
  return out.sort((a, b) => b.score - a.score);
}

const maxHamlets = (t: Tribe) => Math.min(6, 1 + Math.floor(t.population / 40));

/** Une bande peut-elle trouver mieux en allant camper plus loin ? */
function roomToRoam(t: Tribe, need: Need, world: World, climate: Climate): boolean {
  const W = world.width, cx = Math.floor(t.campX), cy = Math.floor(t.campY);
  const here = richness(need, t, tileAt(world, t.campX, t.campY), world, climate);
  for (let dy = -ROAM; dy <= ROAM; dy++)
    for (let dx = -ROAM; dx <= ROAM; dx++) {
      const y = cy + dy;
      if (y >= 0 && y < world.height && richness(need, t, y * W + ((cx + dx + W) % W), world, climate) > here + 0.2) return true;
    }
  return false;
}

/** Jusqu'où une bande qui manque de quelque chose va planter son camp. */
export const ROAM = 3;
/** Lever le camp fatigue tout le monde : on ne repart pas chercher mieux avant quelques semaines, ni pour un rien. */
export const ROAM_REST = 60;
export const ROAM_TOIL = 0.12;

/** Ce qui attire une bande vers une case quand elle a choisi d'aller chercher ailleurs (voir maybeMoveCamp). */
export function pull(t: Tribe, tile: number, world: World, climate: Climate): number {
  let s = 0;
  for (const need of NEEDS) if (t.answers[need]?.way === 'étendre') s += 0.7 * t.wants[need] * richness(need, t, tile, world, climate);
  return s;
}
export const roams = (t: Tribe) => !isVillage(t) && NEEDS.some((n) => t.answers[n]?.way === 'étendre');

// --- Ce que le manque change ailleurs ---

/** Combien de monde nourrissent les hameaux (voir updateCapacity). */
export const hamletMouths = (t: Tribe) => HAMLET_MOUTHS * t.hamlets.reduce((s, h) => s + (h.need === 'nourriture' ? h.hands : 0), 0);

const LACK: Record<Need, { why: string; what: string; place: string }> = {
  nourriture: { why: 'nous manquons de nourriture alors qu’ils en ont', what: 'de quoi manger', place: 'des terres pleines de gibier et de plantes' },
  eau: { why: 'nous manquons d’eau alors que la leur coule encore', what: 'de l’eau', place: 'un cours d’eau' },
  toit: { why: 'nous n’avons plus de bois pour nos maisons alors qu’ils ont des forêts', what: 'du bois pour ses maisons', place: 'une forêt' },
  vêtements: { why: 'nous avons froid alors que leur pays est plein de bêtes à fourrure', what: 'des peaux contre le froid', place: 'un pays de gibier' },
  outils: { why: 'nous n’avons plus de quoi faire nos outils alors qu’ils en ont', what: 'de quoi faire ses outils', place: 'un affleurement de bonne pierre' },
  bois: { why: 'il ne nous reste que des souches alors qu’ils ont encore des forêts', what: 'du bois', place: 'une forêt' },
  sel: { why: 'nous manquons de sel alors qu’ils ont une source salée', what: 'du sel', place: 'du sel' },
  métal: { why: 'nos forges s’éteignent alors qu’ils ont une mine', what: 'du métal pour ses forges', place: 'un filon' },
};
const ofOre = (ore: Ore) => (ore === 'tin' ? 'de l’étain' : ore === 'salt' ? 'du sel' : `du ${ORE_NAMES[ore]}`);
const place = (t: Tribe, need: Need) => (need === 'métal' && missingOre(t) ? (missingOre(t) === 'tin' ? 'une montagne où l’on trouve de l’étain' : `un filon de ${ORE_NAMES[missingOre(t) as Ore]}`) : LACK[need].place);
const what = (t: Tribe, need: Need) => (need === 'métal' && missingOre(t) ? `${ofOre(missingOre(t) as Ore)} pour ses forges` : need === 'toit' && !knowsRoofs(t) ? 'un toit' : LACK[need].what);

/** Ce que ce manque pèse dans la décision de faire la guerre à B, et les raisons qu'on en donne. */
export function warOfNeed(A: Tribe, B: Tribe, bold: number): { weight: number; why: string[] } {
  let weight = 0;
  const why: string[] = [];
  for (const need of NEEDS) {
    const a = A.answers[need];
    if (a?.way !== 'conquérir' || a.target !== B.id) continue;
    weight = Math.max(weight, (0.5 + 0.9 * A.wants[need]) * (0.5 + bold));
    const ore = need === 'métal' && missingOre(A);
    why.push(ore ? `il nous faut ${ofOre(ore)}, et leur pays en a` : LACK[need].why);
  }
  return { weight, why };
}

/** Le camp est levé : les hameaux et les fermes sont laissés derrière. */
export function leaveHamlets(t: Tribe): void {
  t.hamlets = [];
  t.farms = [];
  t.answers = {};
}

// --- Jour après jour ---

export function dailyNeeds(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) {
      if (t.hamlets.length) t.hamlets = [];
      continue;
    }
    t.carried = tick < t.waterUntil;
    if ((day + t.id * 3) % ROUND) continue;
    t.lodes = findLodes(world, t);
    const now = lacks(p, t, world, climate);
    for (const need of NEEDS) t.wants[need] += (now[need] - t.wants[need]) * 0.3;
    if (t.hamlets.length) keepHamlets(p, t, world, climate, chronicle, tick);
    if (t.wonOver >= 0) spoils(p, t, world, climate, chronicle, tick);
    for (const need of NEEDS) respond(p, t, need, world, climate, rng, chronicle, tick);
  }
}

/** Un manque : garder la même réponse, en changer, ou souffler enfin. */
function respond(p: People, t: Tribe, need: Need, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  const level = t.wants[need];
  let a = t.answers[need];
  if (a && level < SETTLED) {
    // C'est réglé. On retiendra que cette façon de faire a marché.
    if (!a.worked) t.lessons[a.way] = Math.min(1.6, t.lessons[a.way] + 0.12);
    a.worked = true;
    // Tant que l'eau ou le grain viennent d'ailleurs, arrêter ferait revenir le manque : on s'arrête quand un hiver a passé.
    if (a.way !== 'échanger' || tick - a.since > TRIAL) delete t.answers[need];
    else trade(p, t, need, a, world, climate, rng, chronicle, tick);
    return;
  }
  if (!a && level < PRESSING) return;
  if (a) {
    const B = a.target >= 0 ? p.tribes[a.target] : null;
    const over = tick - a.since > TRIAL;
    const lost = B && (B.population <= 0 || (a.way === 'conquérir' && (allied(t, B) || sameRealm(p, t, B) || (tick < (t.truce[B.id] ?? -1e9) && !atWar(t, B)))) || (a.way === 'échanger' && !dealing(p, t, B, need, world, climate)));
    // On ne change pas d'avis au milieu d'une guerre.
    const fighting = a.way === 'conquérir' && B && atWar(t, B);
    if (over && !fighting && !a.worked && level > 0.8 * a.from) t.lessons[a.way] = Math.max(0.4, t.lessons[a.way] * 0.75);
    if (lost || (over && !fighting)) {
      delete t.answers[need];
      a = undefined;
    }
  }
  if (!a) {
    const best = options(p, t, need, world, climate, tick)[0];
    if (!best) return seekNeighbours(p, t, need, world, rng, chronicle, tick);
    a = t.answers[need] = { way: best.way, target: best.target, since: tick, from: level };
    if (a.way === 'conquérir' && tell(t, need, a, tick)) chronicle.add(tick, `Il manque ${what(t, need)} à la tribu ${t.name}. ${title(p, t)} regarde vers la tribu ${p.tribes[a.target].name}, qui en a, et parle de le prendre.`, t.id);
    if (a.way === 'étendre' && !isVillage(t) && tell(t, need, a, tick)) chronicle.add(tick, `Il manque ${what(t, need)} à la tribu ${t.name} : ses éclaireurs cherchent ${place(t, need)} plus loin.`, t.id);
  }
  if (a.way === 'étendre' && isVillage(t)) settle(p, t, need, a, world, climate, chronicle, tick);
  else if (a.way === 'échanger') trade(p, t, need, a, world, climate, rng, chronicle, tick);
}

/** La chronique ne répète pas la même décision avant quelques années. */
function tell(t: Tribe, need: Need, a: Answer, tick: number): boolean {
  // Changer de partenaire n'est pas une nouvelle ; changer de proie en est une.
  const key = `${need}/${a.way}${a.way === 'conquérir' ? a.target : ''}`;
  if (tick - (t.needTold[key] ?? -1e9) < 8 * YEAR) return false;
  t.needTold[key] = tick;
  return true;
}

/** Fonder un hameau, puis attendre de voir ce qu'il donne avant d'en fonder un autre. */
function settle(p: People, t: Tribe, need: Need, a: Answer, world: World, climate: Climate, chronicle: Chronicle, tick: number): void {
  if (t.besieged >= 0 || t.hamlets.length >= maxHamlets(t) || t.hamlets.some((h) => h.need === need && tick - h.since < YEAR / 2)) return;
  const s = site(p, t, need, world, climate);
  if (!s) return;
  // On a trouvé du minerai sous une de ses fermes : ceux qui y vivent deviennent mineurs.
  t.farms = t.farms.filter((f) => f.tile !== s.tile);
  t.hamlets.push({ tile: s.tile, x: s.x, y: s.y, need, since: tick, from: -1, ore: oreAt(world, s.tile), hands: 0 });
  hold(p, t, s.tile, world);
  if (tell(t, need, a, tick)) chronicle.add(tick, `Il manque ${what(t, need)} à la tribu ${t.name} : quelques familles partent fonder un hameau à l'écart du village, là où il y a ${place(t, need)}.`, t.id);
}

const hold = (p: People, t: Tribe, tile: number, world: World, force = false) => void (p.land && holdLand(p.land, world, t.id, tile, force));

/** Ce que rapportent les hameaux ; on les perd si un voisin prend la terre, ou si plus personne ne peut y rester. */
function keepHamlets(p: People, t: Tribe, world: World, climate: Climate, chronicle: Chronicle, tick: number): void {
  if (!isVillage(t)) return void (t.hamlets = []);
  t.hamlets = t.hamlets.filter((h) => {
    const holder = p.land ? p.land.holder(h.tile) : -1;
    if (holder >= 0 && holder !== t.id) {
      const B = p.tribes[holder];
      remember(t, B, 'hameau', -0.4, 'ils ont pris la terre de notre hameau', tick, 1);
      chronicle.add(tick, `Des gens de la tribu ${B.name} s'installent sur les terres d'un hameau de la tribu ${t.name}, qui doit le quitter.`, t.id);
      return false;
    }
    return true;
  });
  while (t.hamlets.length > maxHamlets(t)) t.hamlets.pop();
  for (const h of t.hamlets) {
    hold(p, t, h.tile, world);
    // L'ennemi est aux portes : plus rien n'arrive.
    if (t.besieged >= 0) continue;
    // D'une mine, des porteurs descendent toutes les semaines, que l'on en manque encore ou non.
    if (h.ore) {
      if (h.ore === 'salt' || recipeOf(t)[h.ore]) t.ores[h.ore] = Math.max(t.ores[h.ore], Math.min(MINE_ROOM * t.population, t.ores[h.ore] + MINED[h.ore] * h.hands));
      if (h.need === 'métal' || h.need === 'sel') continue;
    }
    const good = richness(h.need, t, h.tile, world, climate) * h.hands;
    if (good <= 0) continue;
    if (h.need === 'nourriture') {
      t.store += good * HAMLET_MOUTHS * RATION * ROUND;
      // Ce qu'on y chasse n'y court plus.
      climate.game[h.tile] *= 1 - 0.08 * h.hands;
    } else receive(p, t, h.need, tick, good);
  }
}

/** Dix jours d'échanges : les porteurs partent avec ce qu'on a en trop et rapportent ce qui manque. */
function trade(p: People, A: Tribe, need: Need, a: Answer, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  const B = p.tribes[a.target];
  if (A.besieged >= 0 || B.besieged >= 0 || !dealing(p, A, B, need, world, climate)) return;
  let share = 1, paid = '';
  while (!(paid = pay(p, A, B, need, share * lot(A, need))) && share > SMALL) share /= 2;
  const value = share * lot(A, need);
  if (need === 'nourriture') {
    const got = Math.min(value, 0.15 * (B.store + B.grain)), meat = Math.min(B.store, got);
    B.store -= meat;
    B.grain -= got - meat;
    B.reserved = Math.min(B.reserved, B.grain);
    A.store += meat;
    A.grain += got - meat;
    // Avec le grain viennent des semences, et quelqu'un qui montre comment les mettre en terre.
    if (got > meat && A.found.length >= 5) borrowSeeds(p, A, B, rng, chronicle, tick);
  } else if (need === 'toit' && !knowsRoofs(A)) {
    if (!grown(p, A).length) return;
    receive(p, A, need, tick);
    A.wants.toit = 0;
    delete A.answers.toit;
    chronicle.add(tick, `La tribu ${A.name} dormait encore à la belle étoile. Des gens de la tribu ${B.name} lui montrent comment bâtir des maisons${paid ? `, contre ${paid}` : ''}.`, A.id);
    remember(A, B, 'aide', 0.3, 'ils nous ont appris à bâtir', tick, 1.2);
    return;
  } else {
    if (need === 'vêtements') takeHides(p, B);
    if (need === 'outils') B.tools = Math.max(0, B.tools - 1);
    // Les arbres sont abattus chez celui qui les vend.
    if (need === 'bois') B.felling += WOOD_LOT * A.population * Math.max(0.5, share);
    // Qui a la mine en tire de nouveau ; les autres donnent ce qu'ils ont en réserve.
    const ore = need === 'sel' ? 'salt' : need === 'métal' ? missingOre(A) : '';
    if (ore && !B.lodes.includes(ore)) B.ores[ore] = Math.max(0, B.ores[ore] - share * (ore === 'salt' ? 0.12 * A.population : oreLoad(A, ore)));
    receive(p, A, need, tick, Math.max(0.5, share));
  }
  if (tell(A, need, a, tick) && worthTelling(p, A, B)) {
    const terms = paid ? `contre ${paid}` : sameRealm(p, A, B) ? 'au nom du lien qui les unit' : 'à crédit, parce qu’on se fait confiance';
    const it = what(A, need);
    chronicle.add(
      tick,
      anew(p, 'troc', [
        `Il manque ${it} à la tribu ${A.name}. Plutôt que de se battre, elle s'entend avec la tribu ${B.name}, qui lui en donne ${terms}.`,
        `La tribu ${A.name} cherche ${it}. Elle s'entend avec la tribu ${B.name}, qui lui en cède ${terms}.`,
        `Chez la tribu ${A.name}, on compte ce qui reste, et l’on envoie quelqu’un voir la tribu ${B.name}. Il s'entend avec elle, et revient avec ${it}, ${terms}.`,
        `Se battre pour ${it} ? Chez la tribu ${A.name}, personne n’en a envie. On s'entend avec la tribu ${B.name}, et l’affaire se fait ${terms}.`,
      ]),
      A.id,
    );
  }
  A.trades[B.id] ??= 0;
  B.trades[A.id] ??= 0;
  if (paid) traded(A, B, `ce qui manque à l'une contre ${paid}`, chronicle, tick, [`la tribu ${A.name}`, `la tribu ${B.name}`], !worthTelling(p, A, B));
  else {
    remember(A, B, 'aide', 0.1, 'ils nous donnent ce qui nous manque', tick, 1);
    // Un crédit qui dure finit par peser.
    if (!sameRealm(p, A, B) && !allied(A, B)) remember(B, A, 'dette', -0.05, 'ils nous doivent beaucoup', tick, 0.6);
  }
}

function takeHides(p: People, B: Tribe): void {
  const from = (p.members[B.id] ?? []).filter((i) => p.alive[i] && p.hides[i] >= 1 && p.clothes[i] > 0.3).slice(0, 2);
  for (const i of from) p.hides[i] -= 1;
  if (from.length < 2) B.herd = Math.max(0, B.herd - 0.3);
}

function borrowSeeds(p: People, A: Tribe, B: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!rng.chance(0.1) || !(B.fireFirsts & FireFirst.Sown) || A.fireFirsts & FireFirst.Sown) return;
  const pupils = grown(p, A).filter((i) => p.age[i] < 40 && !isCaptive(p, i));
  if (!pupils.length) return;
  const i = pupils.reduce((x, y) => (p.curiosity[y] > p.curiosity[x] ? y : x));
  learn(p, i, 'sow', 0.6);
  A.fireFirsts |= FireFirst.Sown;
  chronicle.add(tick, `Avec le grain de la tribu ${B.name} viennent des semences : ${p.names[i]} apprend à les mettre en terre et le montre aux siens. La tribu ${A.name} se met à cultiver.`, A.id);
}

/** Après la victoire : la terre qui portait ce qui manquait change de mains. */
function spoils(p: People, A: Tribe, world: World, climate: Climate, chronicle: Chronicle, tick: number): void {
  const B = p.tribes[A.wonOver];
  A.wonOver = -1;
  for (const need of NEEDS) {
    const a = A.answers[need];
    if (a?.way !== 'conquérir' || a.target !== B.id) continue;
    // Une bande rentre chez elle avec son butin ; un village garde la terre.
    if (need === 'nourriture') A.lessons.conquérir = Math.min(1.6, A.lessons.conquérir + 0.1);
    if (!isVillage(A) || B.population <= 0 || A.hamlets.length >= maxHamlets(A)) continue;
    const s = site(p, A, need, world, climate, B);
    if (!s) continue;
    A.hamlets.push({ tile: s.tile, x: s.x, y: s.y, need, since: tick, from: B.id, ore: oreAt(world, s.tile), hands: 0 });
    hold(p, A, s.tile, world, true);
    remember(B, A, 'terres', -0.6, 'ils nous ont pris des terres', tick, 1.5);
    chronicle.add(tick, `Victorieuse, la tribu ${A.name} garde une partie des terres de la tribu ${B.name}, avec ${place(A, need)}, et y installe un hameau.`, A.id);
  }
}

/** Personne à qui demander, nulle part où aller : on suit les fumées à la recherche d'autres gens. */
function seekNeighbours(p: People, t: Tribe, need: Need, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!isVillage(t) || !rng.chance(0.06)) return;
  let found: Tribe | null = null, near = 14;
  for (const B of p.tribes) {
    if (B === t || B.population <= 0 || t.relations[B.id] !== undefined) continue;
    const d = wayTo(p, t, B, world.width);
    if (d < near) (near = d), (found = B);
  }
  if (!found) return;
  t.relations[found.id] = found.relations[t.id] = 0.1;
  chronicle.add(tick, `Il manque ${what(t, need)} à la tribu ${t.name}, et rien autour n'y suffit : des marcheurs partent chercher de l'aide et trouvent la tribu ${found.name}.`, t.id);
}

// --- Ce que montre la fiche d'une tribu ---

export interface NeedView {
  need: Need;
  level: number;
  /** Ce qu'elle fait pour y répondre, en mots ('' : rien encore). */
  doing: string;
  target: number;
}

export function needsView(p: People, t: Tribe): NeedView[] {
  return NEEDS.filter((n) => t.wants[n] >= PRESSING || t.answers[n])
    .map((need) => {
      const a = t.answers[need], B = a && a.target >= 0 ? p.tribes[a.target].name : '';
      const doing = !a
        ? 'elle n’a pas encore trouvé comment faire'
        : a.way === 'échanger'
          ? `elle commerce avec la tribu ${B}`
          : a.way === 'conquérir'
            ? t.atWar.includes(a.target) ? `elle fait la guerre à la tribu ${B} pour en prendre` : `elle convoite ce qu’a la tribu ${B}`
            : isVillage(t) ? (t.hamlets.some((h) => h.need === need) ? 'elle a fondé un hameau pour en trouver' : 'elle cherche où fonder un hameau') : 'elle cherche un meilleur pays';
      return { need, level: t.wants[need], doing, target: a?.target ?? -1 };
    })
    .sort((a, b) => b.level - a.level);
}
