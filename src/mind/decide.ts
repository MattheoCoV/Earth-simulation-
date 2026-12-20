import { Action, CAMP_RADIUS, NEAR, WATER_MIN, countNear, dist, findNear, hungriestNear, type People, type Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import type { World } from '../world/world';

export interface DecideContext {
  people: People;
  world: World;
  climate: Climate;
  rng: Rng;
  tribe: Tribe;
  tile: number;
  night: boolean;
  day: number;
  /** Nombre de membres de la tribu tout près. */
  company: number;
}

export interface Choice {
  action: Action;
  target: [number, number] | null;
  reason: string;
}

interface Option {
  score: number;
  action: Action;
  reason: string;
  /** Cible, ou fonction qui la calcule (seulement si l'option est choisie). */
  target: [number, number] | null | (() => [number, number]);
}

/**
 * Le cœur des décisions (« utility AI ») : chaque action possible reçoit une note
 * qui dépend des besoins, de ce qu'il y a autour, des souvenirs… et du caractère.
 * La meilleure note l'emporte, avec une petite part de hasard.
 *
 * Exemples de l'effet du caractère :
 * - un prudent boit et mange plus tôt, rentre plus tôt et s'éloigne peu ;
 * - un curieux s'ennuie vite et part explorer loin ;
 * - un sociable revient vers les autres et raconte ce qu'il sait ;
 * - un généreux donne ses provisions à ceux qui ont faim ;
 * - un travailleur cueille et chasse même sans faim, un nonchalant se repose.
 */
export function decide(i: number, ctx: DecideContext): Choice {
  const { people: p, world, climate, rng, tribe, tile, night } = ctx;
  const W = world.width;
  const male = p.sex[i] === 1;
  const e = male ? '' : 'e'; // accord au féminin
  const cu = p.curiosity[i], ca = p.caution[i], so = p.sociability[i], ge = p.generosity[i], dr = p.drive[i];
  const child = p.age[i] < 12;
  const elder = p.age[i] > 50;
  const current = p.action[i] as Action;
  const x = p.x[i], y = p.y[i];
  const atCamp = dist(x, y, tribe.campX, tribe.campY, W) < CAMP_RADIUS;
  const arrived = dist(x, y, p.targetX[i], p.targetY[i], W) < 0.04;
  const options: Option[] = [];
  const add = (score: number, action: Action, reason: string, target: Option['target'] = null) => {
    if (score > 0) options.push({ score, action, reason, target });
  };

  // --- Petits enfants : ils suivent leur mère ---
  const mother = p.mother[i];
  if (p.age[i] < 6 && mother >= 0 && p.alive[mother]) {
    if (p.action[mother] === Action.Sleep || (night && atCamp)) add(0.9, Action.Sleep, 'dort contre sa mère');
    const d = dist(x, y, p.x[mother], p.y[mother], W);
    if (d > 0.08) add(0.8, Action.Socialize, `suit sa mère, ${p.names[mother]}`, [p.x[mother], p.y[mother]]);
    add(0.3, Action.Idle, `joue près de sa mère`);
    return pick(options, rng, current, arrived);
  }

  // Seuil à partir duquel un besoin inquiète : plus bas chez les prudents.
  const worry = (need: number) => clamp01((need - (0.45 - 0.25 * ca)) / (0.55 + 0.25 * ca));
  const hungry = worry(p.hunger[i]);
  // La soif tue vite : passé un certain point, elle passe avant tout le reste.
  const thirsty = worry(p.thirst[i]) + (p.thirst[i] > 0.85 ? 1 : 0);

  // --- Soif ---
  if (thirsty > 0) {
    if (world.freshwater[tile] >= WATER_MIN) add(0.4 + thirsty * 1.2, Action.Drink, 'a soif');
    else {
      // Un point d'eau dont on se souvient, s'il est assez proche ; sinon on cherche autour.
      const memory = p.knowsWater[i] && dist(x, y, p.waterX[i], p.waterY[i], W) < 3;
      const target = memory
        ? ([p.waterX[i], p.waterY[i]] as [number, number])
        : findNear(world, x, y, 3, (j) => (world.freshwater[j] >= WATER_MIN ? world.freshwater[j] : -1)) ??
          (p.knowsWater[i] ? ([p.waterX[i], p.waterY[i]] as [number, number]) : null);
      if (target) {
        const d = dist(x, y, target[0], target[1], W);
        add(0.3 + thirsty * 1.2 - d * 0.05, Action.GoDrink, memory ? "a soif, se souvient d'un point d'eau" : 'a soif, cherche une source', target);
      }
    }
  }

  // --- Faim ---
  const plantsHere = climate.plants[tile] * (world.plants[tile] / 255);
  const gameHere = climate.game[tile];
  if (p.provisions[i] > 0.05 && hungry > 0) add(0.35 + hungry * 1.1, Action.EatProvisions, 'a faim et porte des provisions');
  // Affamé, on cherche à manger même la nuit (moins efficacement) et on se contente de peu.
  const starving = clamp01((p.hunger[i] - 0.75) / 0.25);
  if (!night || starving > 0) {
    const nightFactor = night ? 0.7 : 1;
    // Les travailleurs remplissent leurs provisions même sans avoir faim.
    const stock = night ? 0 : dr * 0.45 * (1 - p.provisions[i]);
    if (plantsHere > 0.08 * (1 - 0.6 * starving))
      add((hungry * 1.1 + stock + starving * 0.6) * (0.5 + 0.5 * Math.min(1, plantsHere * 1.5)) * nightFactor, Action.Gather, hungry > 0.3 ? 'a faim, il y a de quoi manger ici' : `travailleu${male ? 'r' : 'se'}, fait des provisions`);
    if (gameHere > 0.08 && !child && !elder) {
      const hunters = countNear(p, i, NEAR, 4, Action.Hunt);
      const boldness = 0.6 + 0.6 * (1 - ca);
      const why = hunters > 0 ? `chasse avec ${hunters} autre${hunters > 1 ? 's' : ''}` : (1 - ca) > 0.65 ? `téméraire, chasse seul${e}` : 'a faim, du gibier passe par ici';
      add((hungry * 0.9 + stock + 0.15 * hunters + starving * 0.5) * Math.min(1, gameHere * 2) * boldness * nightFactor, Action.Hunt, why);
    }
    if (hungry > 0.2 && plantsHere + gameHere < 0.25) {
      // Un souvenir n'est utile que s'il n'est ni trop vieux ni trop loin (aller-retour dans la journée).
      const remembered =
        p.foodValue[i] > 0.3 && ctx.day - p.foodDay[i] < 40 && dist(x, y, p.foodX[i], p.foodY[i], W) < 1.5 + 2 * cu;
      const target = remembered
        ? ([p.foodX[i], p.foodY[i]] as [number, number])
        : findNear(world, x, y, 2, (j) => climate.plants[j] * (world.plants[j] / 255) + climate.game[j]);
      if (target) {
        const d = dist(x, y, target[0], target[1], W);
        add(0.2 + hungry * 1.0 - d * 0.04 * (0.5 + ca), Action.GoEat, remembered ? 'a faim, se souvient d’un bon coin' : 'a faim, part chercher plus loin', target);
      }
    }
  }

  // --- Partager ---
  if (p.provisions[i] > 0.25 && ctx.company > 0) {
    const j = hungriestNear(p, i);
    if (j >= 0 && p.hunger[j] > 0.55) {
      add(ge * 1.2 * p.hunger[j] - p.hunger[i] * 0.5, Action.Share, `généreu${male ? 'x' : 'se'}, donne à ${p.names[j]} qui a faim`);
    }
  }

  // --- Sommeil et froid ---
  const tired = p.fatigue[i];
  const sleepiness =
    ((night ? 0.55 + tired * 0.5 : tired > 0.75 ? tired * 0.9 : 0) + (current === Action.Sleep && tired > 0.1 ? 0.25 : 0)) * (1 - 0.6 * starving);
  if (sleepiness > 0) {
    if (atCamp) add(sleepiness, Action.Sleep, night ? 'la nuit est tombée' : 'est épuisé' + e);
    else {
      // Les aventuriers (curieux et peu prudents) dorment à la belle étoile plutôt que de rentrer.
      const adventurous = cu * (1 - ca) * (1 - p.cold[i]);
      if (adventurous > 0.2) add(sleepiness * (0.6 + adventurous), Action.Sleep, 'dort à la belle étoile, loin du camp');
      add(sleepiness * (0.8 + 0.3 * ca), Action.GoCamp, night ? 'la nuit tombe, rentre dormir au camp' : 'fatigué' + e + ', rentre au camp', () => jitter(rng, tribe.campX, tribe.campY, 0.15));
    }
  }
  if (p.cold[i] > 0.3) {
    const c = p.cold[i] * (1 + 0.5 * ca);
    if (atCamp) add(c, Action.Shelter, "a froid, se serre contre les autres");
    else add(c * 0.9, Action.GoCamp, 'a froid, rentre se mettre à l’abri', [tribe.campX, tribe.campY]);
  }

  // --- Compagnie ---
  const lonely = p.loneliness[i] * (0.3 + so);
  if (lonely > 0.2 && !atCamp) add(lonely, Action.Socialize, so > 0.65 ? 'sociable, rejoint les autres' : 'se sent seul' + e, () => jitter(rng, tribe.campX, tribe.campY, 0.15));

  // --- Exploration (jamais la nuit ; les enfants restent près du camp) ---
  if (!night && !child) {
    const urge = p.boredom[i] * (0.2 + cu * 1.1) * (1 - 0.5 * ca) - hungry * 0.3 - thirsty * 0.5;
    if (current === Action.Explore && !arrived) add(urge + 0.3, Action.Explore, exploreReason(cu, e), null);
    else if (urge > 0.15) {
      // Les curieux vont plus loin.
      const range = 0.8 + 3 * cu * (1 - 0.5 * ca);
      const a = rng.next() * Math.PI * 2;
      const r = range * (0.5 + 0.5 * rng.next());
      add(urge, Action.Explore, exploreReason(cu, e), [tribe.campX + Math.cos(a) * r, tribe.campY + Math.sin(a) * r]);
    }
  }

  // --- Ne rien faire de spécial ---
  add(0.12 + (1 - dr) * 0.15, Action.Idle, dr < 0.35 ? `nonchalant${e}` : '');
  if (!night && !atCamp && current !== Action.Explore) add(0.18 + ca * 0.2, Action.GoCamp, 'reste près du camp', () => jitter(rng, tribe.campX, tribe.campY, 0.25));
  if (!night && atCamp) add(0.1 + 0.1 * cu, Action.Wander, '', () => jitter(rng, tribe.campX, tribe.campY, 0.3));

  return pick(options, rng, current, arrived);
}

function pick(options: Option[], rng: Rng, current: Action, arrived: boolean): Choice {
  // Continuer ce qu'on a commencé (un trajet en cours) est un peu favorisé.
  const moving = current === Action.GoDrink || current === Action.GoEat || current === Action.GoCamp || current === Action.Socialize || current === Action.Wander;
  let best: Option | null = null;
  let bestScore = -Infinity;
  for (const o of options) {
    let s = o.score + rng.next() * 0.08;
    if (moving && !arrived && o.action === current) {
      s += 0.15;
      o.target = null; // on garde la cible actuelle
    }
    if (s > bestScore) (bestScore = s), (best = o);
  }
  if (!best) return { action: Action.Idle, target: null, reason: '' };
  const target = typeof best.target === 'function' ? best.target() : best.target;
  return { action: best.action, reason: best.reason, target };
}

function exploreReason(cu: number, e: string): string {
  if (cu > 0.8) return `très curieu${e ? 'se' : 'x'}, veut voir ce qu'il y a plus loin`;
  if (cu > 0.6) return `curieu${e ? 'se' : 'x'}, explore les environs`;
  return "s'ennuie, va voir ailleurs";
}

function jitter(rng: Rng, x: number, y: number, r: number): [number, number] {
  const a = rng.next() * Math.PI * 2, d = rng.next() * r;
  return [x + Math.cos(a) * d, y + Math.sin(a) * d];
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
