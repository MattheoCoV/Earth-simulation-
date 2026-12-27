import { plantWords, plantingSeason, plantsToday } from '../society/planting';
import { barricade, brawls } from '../society/factions';
import { Action, CAMP_RADIUS, FireFirst, NEAR, WATER_MIN, countNear, dist, findNear, hungriestNear, type People, type Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import type { Fire } from '../climate/fire';
import { KNOWS, fireValue } from './learning';
import { homesNeeded, roofless } from '../society/homes';
import { fieldMax, growingSeason } from './farm';
import { believes } from '../society/beliefs';
import { sitsInDiet } from '../society/diet';
import { hasPest, isPenitent, procession } from '../society/plague';
import { gallery } from '../society/chivalry';
import { drinks } from '../society/table';
import { crowdAt } from '../society/roamers';
import { boonDay } from '../society/estates';
import { isBound, isCaptive } from '../society/bondage';
import { called, seat } from '../society/polity';
import { dancer, feasting } from '../society/festival';
import { AT_VILLAGE, countryHome, farmWork, hamletWork, motherAway, roadReason } from '../society/country';
import { localHour } from '../climate/sun';
import { pipedWater } from '../society/water';
import { mounted } from '../society/castles';
import { WATCHING, onWatch, patrol } from '../society/court';
import { idleWords } from '../society/workshops';
import { JOB_REASONS, Job, SITE_TEXT, grainFor } from '../society/trades';
import { HAUL_REASONS, hasTimber, hauls, shortest } from '../society/materials';
import { isVillage } from '../society/cohesion';
import { nearestStone } from './tools';
import { STORE_PER_PERSON, storePerPerson } from './store';
import type { TechId } from '../modern/ids';
import { jobReason } from '../modern/oldjobs';
import { bygone, useOf } from '../modern/state';
import type { Rng } from '../core/rng';
import { tileIndex, type World } from '../world/world';

export interface DecideContext {
  people: People;
  world: World;
  climate: Climate;
  fire: Fire;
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
  /** Une note qui dépend de qui est autour : sa plus haute valeur possible, et le vrai compte, qui coûte cher. On ne le fait que s'il peut changer le choix. */
  atMost?: number;
  weigh?: () => [score: number, reason: string];
}

/** Au-delà de quatre chasseurs, un de plus ne change rien. */
const PARTY = 4;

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
  // Chez lui : le village, ou la ferme et le hameau où il vit (voir society/country.ts). « Au camp » veut dire là.
  const country = countryHome(p, i, tribe, ctx.day), away = country !== null;
  const homeX = away ? country.x : tribe.campX, homeY = away ? country.y : tribe.campY;
  const homeD = dist(x, y, homeX, homeY, W);
  const atCamp = homeD < CAMP_RADIUS;
  const arrived = dist(x, y, p.targetX[i], p.targetY[i], W) < 0.04;
  // De l'eau au milieu du village : un puits, ou la fontaine d'un aqueduc.
  const tap = tribe.well || pipedWater(tribe);
  // Qui n'est plus libre travaille d'abord pour les autres (voir society/bondage.ts).
  const bound = isBound(p, i), toil = bound ? 0.3 : 0;
  const options: Option[] = [];
  const add = (score: number, action: Action, reason: string, target: Option['target'] = null) => {
    if (score > 0) options.push({ score, action, reason, target });
  };

  const seen = ctx.fire.active.length && ctx.fire.maybeNear(x, y) ? senseFire(ctx.fire, world, x, y) : null;

  // --- Petits enfants : ils suivent leur mère ; si elle est loin, les siens les gardent ---
  const mother = p.mother[i];
  const small = p.age[i] < 6 && mother >= 0 && p.alive[mother] === 1;
  if (small && motherAway(p, i, W) && !(seen && seen.flameD < 1.2)) {
    if (!atCamp) add(1, Action.GoCamp, 'on le ramène à la maison, sa mère est loin', [homeX, homeY]);
    else if (night) add(0.9, Action.Sleep, 'dort chez sa grand-mère, sa mère est loin');
    add(0.3, Action.Idle, 'sa mère est loin, une voisine le garde');
    return pick(options, rng, current, arrived);
  }
  if (small) {
    if (seen && seen.flameD < 1.2) {
      // Avec le feu tout près, on reste collé à sa mère (qui porte les plus petits) ; seul, on se sauve.
      if (p.action[mother] === Action.Flee && p.age[i] < 3) add(1.6, Action.Flee, 'sa mère l’emporte loin du feu', [p.x[mother], p.y[mother]]);
      else if (ctx.fire.flame[tile] > 0.15) add(1.5, Action.Flee, 'a peur du feu, se sauve', seen.safe);
    }
    const d = dist(x, y, p.x[mother], p.y[mother], W);
    // Il ne s'endort que tout près d'elle : sinon, on le lui porte d'abord.
    if (d < NEAR && (p.action[mother] === Action.Sleep || (night && atCamp))) add(0.9, Action.Sleep, 'dort contre sa mère');
    if (d > 0.08) add(0.8, Action.Socialize, `suit sa mère, ${p.names[mother]}`, [p.x[mother], p.y[mother]]);
    add(0.3, Action.Idle, `joue près de sa mère`);
    return pick(options, rng, current, arrived);
  }

  // Seuil à partir duquel un besoin inquiète : plus bas chez les prudents.
  const worry = (need: number) => clamp01((need - (0.45 - 0.25 * ca)) / (0.55 + 0.25 * ca));
  const hungry = worry(p.hunger[i]);
  // La soif tue vite : passé un certain point, elle passe avant tout le reste.
  const thirsty = worry(p.thirst[i]) + (p.thirst[i] > 0.85 ? 1 : 0);

  // --- En route entre le village et sa ferme ---
  const onRoad = p.post[i] !== AT_VILLAGE && homeD > 0.6;
  if (onRoad && (!night || tribe.refuge)) add((tribe.refuge ? 1.7 : 0.8) - hungry * 0.5 - thirsty * 0.6, Action.GoCamp, roadReason(p, i, tribe, country, ctx.day), () => jitter(rng, homeX, homeY, 0.12));

  // --- Soif ---
  if (thirsty > 0) {
    const water = climate.water;
    if (water[tile] >= WATER_MIN) add(0.4 + thirsty * 1.2, Action.Drink, 'a soif');
    else if (away && atCamp) add(0.4 + thirsty * 1.2, Action.Drink, 'a soif, puise au puits de la ferme');
    else if (tap && atCamp) add(0.4 + thirsty * 1.2, Action.Drink, tribe.well ? 'a soif, puise au puits du village' : 'a soif, boit à la fontaine de l’aqueduc');
    else if (tribe.carried && atCamp) add(0.4 + thirsty * 1.2, Action.Drink, 'a soif, boit l’eau rapportée au village');
    else if ((away || tap || tribe.carried) && homeD < 1.5) add(0.3 + thirsty * 1.2, Action.GoDrink, away || tap ? 'a soif, rentre boire au puits' : 'a soif, rentre boire au village', [homeX, homeY]);
    else {
      // Un point d'eau dont on se souvient (s'il n'a pas tari), s'il est assez proche ; sinon on cherche autour,
      // plus loin quand la soif devient grave.
      const remembered = p.knowsWater[i] && water[tileIndex(world, p.waterX[i], p.waterY[i])] >= WATER_MIN;
      if (p.knowsWater[i] && !remembered) p.knowsWater[i] = 0;
      const memory = remembered && dist(x, y, p.waterX[i], p.waterY[i], W) < 3;
      const target = memory
        ? ([p.waterX[i], p.waterY[i]] as [number, number])
        : findNear(world, x, y, thirsty > 1 ? 12 : 3, (j) => (water[j] >= WATER_MIN ? water[j] : -1)) ??
          (remembered ? ([p.waterX[i], p.waterY[i]] as [number, number]) : null);
      if (target) {
        const d = dist(x, y, target[0], target[1], W);
        add(0.3 + thirsty * 1.2 - d * 0.05, Action.GoDrink, memory ? "a soif, se souvient d'un point d'eau" : 'a soif, cherche une source', target);
      }
      // Rien de proche : on creuse le lit d'un ruisseau à sec, on suce des racines. Ça soulage un peu,
      // et c'est mieux que de marcher des jours vers une rivière lointaine.
      if (water[tile] >= 10 || world.freshwater[tile] >= WATER_MIN) add(0.35 + thirsty * 1.15, Action.Drink, 'creuse le lit asséché pour trouver un peu d\'eau');
    }
  }

  // --- Faim ---
  const plantsHere = climate.plants[tile] * (world.plants[tile] / 255);
  const gameHere = climate.game[tile];
  if (p.provisions[i] > 0.05 && hungry > 0) add(0.35 + hungry * 1.1, Action.EatProvisions, 'a faim et porte des provisions');
  // --- Réserves du camp ---
  const dries = p.kDry[i] >= KNOWS;
  const reserve = storePerPerson(tribe);
  // Une tribu qui sèche sa viande la garde pour les temps maigres : tant qu'il y a à manger dehors, on n'y touche pas.
  const rationed = (tribe.fireFirsts & FireFirst.Dried) !== 0;
  const lean = plantsHere + gameHere < 0.2 || climate.temperature[tile] < 4 || hungry > 0.6;
  // Ceux qui ont un métier vivent du grenier : c'est leur part.
  const job = p.job[i] as Job;
  if (tribe.store + grainFor(p, tribe, i) > 0.05 && hungry > 0 && (!rationed || lean || job)) {
    if (atCamp) add(0.4 + hungry * 1.1, Action.TakeStore, away ? 'a faim, mange ce que la ferme a gardé' : 'a faim, mange dans les réserves du camp');
    else if (homeD < 3 && reserve > 0.5) add(0.15 + hungry * 1.0 - homeD * 0.08, Action.GoCamp, 'a faim, rentre manger les réserves', [homeX, homeY]);
  }
  if (p.age[i] >= 8 && p.provisions[i] > 0.6 && hungry < 0.3 && reserve < STORE_PER_PERSON) {
    // Ceux qui savent sécher la viande font des réserves, surtout quand le froid arrive.
    const coming = climate.temperature[tile] < 14 ? 1 : 0.4;
    const want = (p.provisions[i] - 0.4) * (0.25 + 0.3 * ge + 0.2 * dr + (dries ? 0.5 * coming : 0)) * (1 - reserve / STORE_PER_PERSON);
    if (atCamp) add(want, Action.Store, dries ? 'met de la viande à sécher au-dessus du feu' : 'dépose ce qu’il reste au camp');
    else if (dries && p.provisions[i] > 0.85 && !night) add(want * 0.7, Action.GoCamp, 'rapporte ses provisions au camp', [homeX, homeY]);
  }
  // Affamé, on cherche à manger même la nuit (moins efficacement) et on se contente de peu.
  const starving = clamp01((p.hunger[i] - 0.75) / 0.25);
  if (!night || starving > 0) {
    const nightFactor = night ? 0.7 : 1;
    // Les travailleurs remplissent leurs provisions même sans avoir faim.
    // Ceux qui savent sécher la viande chassent aussi pour les réserves de la tribu.
    const stock = night ? 0 : (believes(tribe, 'nourriture') ? 0.1 : 0) + dr * 0.45 * (1 - p.provisions[i]) + (dries && reserve < 3 ? 0.2 * (1 - reserve / 3) * (climate.temperature[tile] < 14 ? 1 : 0.5) : 0);
    if (plantsHere > 0.08 * (1 - 0.6 * starving))
      add((hungry * 1.1 + stock + starving * 0.6) * (0.5 + 0.5 * Math.min(1, plantsHere * 1.5)) * nightFactor, Action.Gather, hungry > 0.3 ? 'a faim, il y a de quoi manger ici' : `travailleu${male ? 'r' : 'se'}, fait des provisions`);
    if (gameHere > 0.08 && !child && !elder) {
      const boldness = 0.6 + 0.6 * (1 - ca);
      // Les hardis aiment la chasse pour elle-même, surtout avec une bonne pierre en main ; pas s'ils ont déjà les bras pleins.
      const taste = p.provisions[i] < 0.5 ? 0.22 * (1 - ca) + (p.tool[i] > 0.05 ? 0.1 : 0) : 0;
      const worth = (hunters: number) => (hungry * 0.9 + stock + taste + 0.15 * hunters + starving * 0.5) * Math.min(1, gameHere * 2) * boldness * nightFactor;
      const weigh = (): [number, string] => {
        const hunters = countNear(p, i, NEAR, PARTY, Action.Hunt);
        return [worth(hunters), hunters > 0 ? `chasse avec ${hunters} autre${hunters > 1 ? 's' : ''}` : (1 - ca) > 0.65 ? `téméraire, chasse seul${e}` : 'a faim, du gibier passe par ici'];
      };
      if (worth(0) > 0) options.push({ score: 0, action: Action.Hunt, reason: '', target: null, atMost: worth(PARTY), weigh });
      else {
        const [score, why] = weigh();
        add(score, Action.Hunt, why);
      }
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

  // --- Le feu : peur, fascination, chaleur, et bêtes tuées par les flammes ---
  if (seen) {
    const { fire } = ctx;
    if (seen.flameD < 1.6) {
      // Tout le monde craint les flammes ; les prudents fuient de plus loin.
      const fear = clamp01((1.6 - seen.flameD) / 1.2);
      const onFire = fire.flame[tile] > 0.15 ? 2 : 0;
      const away = seen.safe;
      add(fear * (0.9 + 0.9 * ca) + onFire, Action.Flee, ca > 0.65 ? `prudent${e}, a peur du feu et s'enfuit` : "le feu approche, s'enfuit", away);
    }
    if (seen.flameD > 0.7 && !child) {
      // Les curieux et les téméraires sont fascinés : ils vont regarder, sans trop s'approcher.
      const urge = cu * (1 - ca) * 1.3 - hungry * 0.4 - thirsty * 0.6;
      const toward = towards(x, y, seen.fx, seen.fy, seen.flameD - 0.85, W);
      add(urge, Action.WatchFire, cu > 0.6 ? `curieu${male ? 'x' : 'se'}, fasciné${e} par le feu, s'approche` : `téméraire, va voir le feu de plus près`, toward);
    }
    if (seen.emberD < 2.5 && p.cold[i] > 0.15) {
      // Avoir froid et sentir la chaleur des braises : on y va, d'autant plus qu'on est curieux et peu craintif.
      const d = seen.emberD;
      add(p.cold[i] * (0.7 + 0.6 * cu) * (1 - 0.4 * ca) + (night ? 0.1 : 0) - d * 0.05, Action.WarmByFire, `a froid, sent la chaleur des braises`, d > 0.2 ? [seen.ex, seen.ey] : null);
    }
    if (seen.carcassD < 2.5 && fire.flame[seen.carcassTile] < 0.1) {
      const smell = Math.min(1, fire.carcass[seen.carcassTile] * 3);
      add((0.25 + hungry * 1.1 + dr * 0.2) * smell * (1 - 0.35 * ca) - seen.carcassD * 0.05, Action.Scavenge, hungry > 0.3 ? 'a faim, des bêtes ont péri dans le feu' : 'ramasse la viande laissée par le feu', [seen.cx, seen.cy]);
    }
  }

  // --- Ce qu'on a appris du feu : le rapporter, l'entretenir, l'allumer ---
  const value = fireValue(p, i);
  const knowsCarry = p.kCarry[i] >= KNOWS, knowsFeed = p.kFeed[i] >= KNOWS, knowsMake = p.kMake[i] >= KNOWS;
  if (p.torch[i] > 0 && tribe.campFire < 0.3) {
    add(0.55 + value * 0.8, Action.CarryFire, value > 0.4 ? 'rapporte le feu pour réchauffer les siens' : 'rapporte au camp la branche qui brûle', [tribe.campX, tribe.campY]);
  }
  if (seen && p.torch[i] <= 0 && p.age[i] >= 10 && tribe.campFire < 0.3) {
    const source: [number, number] | null =
      seen.emberD < 2.5 ? [seen.ex, seen.ey] : seen.flameD < 2.5 && seen.flameD > 0.9 ? towards(x, y, seen.fx, seen.fy, seen.flameD - 0.95, W) : null;
    if (source) {
      const urge = knowsCarry ? 0.3 + value * 0.9 : cu * (1 - 0.5 * ca) * (0.4 + value * 0.8);
      add(
        urge - hungry * 0.3 - thirsty * 0.5,
        Action.TakeFire,
        knowsCarry ? 'sait qu’une branche garde le feu, va en chercher' : value > 0.3 ? `curieu${male ? 'x' : 'se'}, veut emporter un peu de cette chaleur` : `curieu${male ? 'x' : 'se'}, ramasse une branche qui brûle`,
        source,
      );
    }
  }
  // Le feu du camp, c'est celui du village : il a ses gardiens sur place. (Dans une ville à cheminées, chacun a le sien.)
  const hearth = !bygone(tribe);
  if (hearth && atCamp && !away && p.age[i] >= 8 && tribe.campFire > 0 && tribe.campFire < 0.75) {
    // Plus le feu est près de mourir, plus c'est pressant (au point de se relever la nuit).
    const urgency = tribe.campFire < 0.3 ? (0.3 - tribe.campFire) * 2.5 * (0.5 + value) : 0;
    const s = knowsFeed ? (0.75 - tribe.campFire) * (0.6 + 0.5 * dr + 0.5 * value) + 0.15 + urgency : cu * (0.3 + 0.3 * (1 - ca)) * (1 - tribe.campFire);
    // Ceux qui croient en l'esprit du feu ne le laissent pas faiblir.
    const devout = knowsFeed && believes(tribe, 'feu');
    add(s + (devout ? 0.2 : 0), Action.FeedFire, devout ? `nourrit le feu pour ne pas fâcher ${tribe.beliefs.find((b) => b.kind === 'feu')!.name}` : knowsFeed ? 'le feu faiblit, lui donne du bois' : `curieu${male ? 'x' : 'se'}, jette une branche dans le feu`);
  }
  if (hearth && atCamp && !away && knowsFeed && tribe.campFire > 0 && p.age[i] >= 12) {
    // Quelqu'un reste veiller sur le feu : plutôt les prudents et ceux qui y tiennent, surtout s'il n'y a personne d'autre.
    add((0.2 + 0.4 * value + 0.2 * ca) * (ctx.company < 2 ? 1 : 0.45), Action.Idle, 'veille sur le feu du camp');
  }
  if (!atCamp && !away && knowsFeed && p.age[i] >= 8 && tribe.campFire > 0 && tribe.campFire < 0.45) {
    // Le feu du camp va mourir : ceux qui savent l'entretenir rentrent s'en occuper (les plus attachés au feu d'abord).
    const d = dist(x, y, tribe.campX, tribe.campY, W);
    if (d < 2) add((0.45 - tribe.campFire) * 2 * (0.4 + value + 0.3 * dr) - d * 0.1, Action.GoCamp, 'le feu du camp faiblit, rentre le nourrir', () => jitter(rng, tribe.campX, tribe.campY, 0.1));
  }
  if (atCamp && !away && !night && p.age[i] >= 12 && tribe.campFire <= 0) {
    if (knowsMake) add(0.25 + value * 0.6 + p.cold[i] * 0.6, Action.MakeFire, 'sait allumer le feu, frotte des bois');
    else if (knowsFeed && value > 0.35) add(cu * value * 0.45 * (0.5 + p.boredom[i]), Action.MakeFire, 'regrette le feu, cherche comment le faire naître');
  }

  // --- Pierre taillée ---
  if (!night && p.age[i] >= 10) {
    const stoneHere = world.stone[tile] / 255;
    if (p.kKnap[i] >= KNOWS && p.tool[i] < 0.25) {
      // On sait tailler : on refait un outil quand le sien est émoussé, là où il y a de la bonne pierre.
      const target = stoneHere >= 0.25 ? null : nearestStone(world, tile);
      if (stoneHere >= 0.25 || target)
        add((0.25 - p.tool[i]) * 2 * (0.5 + dr) + 0.15 - hungry * 0.4 - thirsty * 0.5, Action.Knap, 'son outil est émoussé, en taille un autre', target);
    } else if (p.kKnap[i] < KNOWS && stoneHere >= 0.3 && hungry < 0.3 && thirsty < 0.2) {
      // Les curieux désœuvrés cassent des pierres pour voir.
      add(cu * (0.12 + 0.2 * p.boredom[i]), Action.Knap, `curieu${male ? 'x' : 'se'}, casse des pierres pour voir`);
    }
  }

  // --- La peste --- (on se couche, ou l'on marche pour que cela s'arrête)
  if (hasPest(p, i)) add(2.4 - thirsty, Action.Sleep, 'a la peste, ne peut plus se lever', [tribe.campX + (x - tribe.campX) * 0.5, tribe.campY + (y - tribe.campY) * 0.5]);
  else if (tribe.penance > 0 && !away && atCamp && isPenitent(p, tribe, i)) {
    const hour = localHour(ctx.day * 24, x, W);
    if (hour >= 9 && hour < 17) add(1.3 - hungry * 0.6 - thirsty * 0.7, Action.Assemble, 'marche pieds nus en se frappant le dos', () => procession(tribe, i, Math.floor(ctx.day * 24), W));
  }

  // --- La fête ---
  if (atCamp && !away && tribe.feastDay >= 0) {
    const hour = localHour(ctx.day * 24, x, W);
    if (feasting(tribe, Math.floor(ctx.day), hour)) add(1.1 - hungry * 0.5 - thirsty * 0.6, Action.Assemble, p.age[i] >= 60 ? 'regarde danser les autres' : 'danse autour du grand feu', () => dancer(tribe, i, hour));
  }

  // --- Le tournoi --- (deux sur trois y vont ; il faut bien quelqu'un au four)
  if (tribe.joust > 0 && !night && !child && i % 3 && homeD < 2.4) {
    const hour = localHour(ctx.day * 24, x, W), spot = hour >= 10 && hour < 17 ? gallery(p, tribe, i, W) : null;
    if (spot) add(1.05 - hungry * 0.6 - thirsty * 0.7, Action.Assemble, 'regarde les chevaliers jouter', spot);
  }

  // --- Les mystères --- (voir society/roamers.ts)
  if (tribe.play > 0 && !night && i % 2 && homeD < 1.2) {
    const hour = localHour(ctx.day * 24, x, W);
    if (hour >= 9 && hour < 18) add(0.95 - hungry * 0.6 - thirsty * 0.7, Action.Assemble, 'regarde les guildes jouer les mystères sur leurs chariots', crowdAt(tribe, i, W));
  }

  // --- La taverne et les vendanges --- (voir society/table.ts)
  if (!child && homeD < 1.2 && !hasPest(p, i)) {
    const day = Math.floor(ctx.day), hour = localHour(ctx.day * 24, x, W), table = drinks(p, tribe, i, day, hour);
    if (table) add(1.1 - hungry * 0.5 - thirsty * 0.3, Action.Assemble, 'boit à la taverne, et parle plus fort que d’habitude', table);
    if (tribe.picking && i % 4 === 0 && hour >= 14 && hour < 20) add(1 - hungry * 0.5 - thirsty * 0.6, Action.Assemble, 'foule le raisin, pieds nus dans la cuve', crowdAt(tribe, i, W));
  }

  // --- L'assemblée du royaume ---
  if (tribe.diet > 0 && atCamp && !away && sitsInDiet(p, tribe, i, localHour(ctx.day * 24, x, W))) add(1.15 - hungry * 0.5 - thirsty * 0.6, Action.Assemble, i === tribe.chief ? 'demande de l’argent au royaume' : 'siège à l’assemblée du royaume', () => seat(tribe, i));

  // --- Le guet ---
  if (night && tribe.watch && atCamp && !away && onWatch(p, tribe, i, Math.floor(ctx.day * 24), W)) add(1.2 - hungry * 0.5 - thirsty * 0.6, Action.Assemble, WATCHING, () => patrol(tribe, i, Math.floor(ctx.day * 24), W));

  // --- Deux camps dans la rue ---
  if (tribe.riot && !child && atCamp && !away) {
    const why = brawls(p, tribe, i, localHour(ctx.day * 24, x, W));
    if (why) add(2.2, Action.Fight, why, () => barricade(tribe, i));
  }

  // --- Décider ensemble ---
  if (!night && !child && atCamp && !away && tribe.rule !== 'chef') {
    const why = called(p, tribe, i, ctx.day, localHour(ctx.day * 24, x, W));
    if (why) add(1 - hungry * 0.5 - thirsty * 0.5, Action.Assemble, why, () => seat(tribe, i));
  }

  // --- Champs ---
  if (!night && p.age[i] >= 10) {
    const d = atCamp ? 0 : homeD;
    if (tribe.crop >= 1 && tribe.field > 0) {
      // La moisson n'attend pas : tout le monde s'y met.
      if (atCamp) add(0.55 + 0.4 * dr - hungry * 0.2 + toil, Action.Harvest, bound ? 'moissonne pour ses maîtres' : boonDay(p, i, ctx.day) ? 'moissonne le champ du seigneur : c’est son jour de corvée' : 'le grain est mûr, récolte le champ');
      else if (d < 3) add(0.35 + 0.3 * dr - d * 0.05, Action.GoCamp, 'rentre pour la moisson', [homeX, homeY]);
    } else if (p.kSow[i] >= KNOWS && tribe.crop < 0.3 && tribe.field < fieldMax(tribe) && growingSeason(climate, tile) && p.provisions[i] > 0.1) {
      if (atCamp) add(0.25 + 0.4 * dr + 0.15 * ca - hungry * 0.4 + toil + 0.3 * tribe.wants.nourriture, Action.Sow, bound ? 'sème les champs de ses maîtres' : 'sème des graines pour la saison prochaine');
      else if (d < 2 && p.provisions[i] > 0.5) add(0.15 + 0.25 * dr - d * 0.05, Action.GoCamp, 'rentre semer au camp', [homeX, homeY]);
    }
  }

  // --- Métier ---
  if (!night && job) {
    if (atCamp || (job === Job.Knight && homeD < tribe.reach + 0.3) || (job === Job.Monk && homeD < tribe.reach + 1.6)) add(0.5 + 0.3 * dr - hungry * 0.4 - thirsty * 0.4, Action.Work, job === Job.Knight && !mounted(tribe) ? 's’exerce à l’épée, en armure, contre un compagnon' : jobReason(job, tribe.modern.open ? tribe.age : 0) || idleWords(tribe, job) || JOB_REASONS[job]);
    else add(0.4 + 0.2 * dr - hungry * 0.3 - thirsty * 0.4, Action.GoCamp, 'rentre travailler au village', () => jitter(rng, tribe.campX, tribe.campY, 0.15));
  }

  // --- La journée au hameau ou à la ferme ---
  if (!night && atCamp && country && p.age[i] >= 10) add(0.38 + 0.3 * dr - hungry * 0.5 - thirsty * 0.4, Action.Toil, 'need' in country ? hamletWork(country) : farmWork(tribe, i, climate.temperature[tile] < 6));

  // --- Troupeau ---
  if (!night && p.age[i] >= 8 && tribe.herd >= 1 && p.kHerd[i] >= KNOWS) {
    // Il faut quelqu'un pour mener les bêtes à l'herbe : plus le troupeau est grand, plus on y passe de temps.
    const need = Math.min(1, tribe.herd / 15);
    if (atCamp) add((0.1 + 0.3 * need) * (0.6 + 0.5 * ca + 0.3 * dr) * (ctx.company > 6 ? 1 : 0.6) - hungry * 0.6, Action.Tend, 'mène les bêtes à l’herbe');
  }

  // --- Vêtements et abri ---
  if (!night && p.age[i] >= 12 && p.kWear[i] >= KNOWS && p.hides[i] >= 1 && p.clothes[i] < 0.35) {
    add((0.35 - p.clothes[i]) * 1.5 * (0.5 + dr) + p.cold[i] * 0.5 + 0.1 - hungry * 0.3, Action.MakeClothes, 'son vêtement est usé, en taille un autre dans une peau');
  }
  if (!night && atCamp && p.age[i] >= 12) {
    const coldSeason = climate.temperature[tile] < 14 || climate.rain[tile] > 0.5;
    // Sans bois, qui sait cuire l'argile bâtit en terre, et qui coud les peaux dresse une tente.
    const canBuild = world.wood[tile] > 30 || tribe.found.includes('pottery') || (tribe.fireFirsts & FireFirst.Clothes) !== 0;
    // Une fois les huttes debout, le grenier, puis le temple ou la grande maison.
    // Dans une ville moderne, bâtir est un métier : celui de ceux qui n'ont pas de place ailleurs.
    const mason = !bygone(tribe) || (p.job[i] === Job.None && i % 5 < 2);
    if (tribe.site && mason && !away && tribe.shelter >= 0.5 && p.kBuild[i] >= KNOWS && canBuild)
      add(0.22 + 0.3 * dr - hungry * 0.5 + 0.5 * toil, Action.Build, SITE_TEXT[tribe.site][0]);
    if (p.kBuild[i] >= KNOWS && tribe.homes < homesNeeded(tribe) && canBuild)
      add((1 - tribe.shelter) * (0.4 + 0.5 * dr) * (coldSeason ? 1.3 : 0.7) + 0.06 - hungry * 0.3, Action.Build, !hasTimber(tribe) ? 'rapporte de quoi bâtir une maison' : roofless(tribe) >= 5 ? 'bâtit une maison pour ceux qui n’ont pas de toit' : 'répare une maison');
    else if (p.kBuild[i] < KNOWS && p.cold[i] > 0.25 && world.wood[tile] > 60)
      add(p.cold[i] * cu * 0.5, Action.Build, 'a froid, appuie des branches contre le vent');
  }

  // --- Refaire le tas de bois, de pierre et d'argile ---
  if (!night && atCamp && p.age[i] >= 10 && hauls(p, i)) {
    const low = shortest(tribe);
    if (low) add(0.05 + (0.06 + 0.14 * dr + (isVillage(tribe) ? 0.12 : 0)) * low.lack - hungry * 0.5 - thirsty * 0.5 + 0.5 * toil, Action.Haul, HAUL_REASONS[low.what]);
  }

  // --- Replanter ---
  if (!night && tribe.planting > 0 && tribe.grove && p.age[i] >= 7 && !country && plantingSeason(climate.temperature[tile])) {
    const [gx, gy] = tribe.grove, going = current === Action.Plant && dist(p.targetX[i], p.targetY[i], gx, gy, W) < 0.3;
    // Les vieux et les généreux y vont les premiers ; les autres quand le champ ne demande rien.
    if (going || (atCamp && plantsToday(tribe, i, ctx.day)))
      add(0.2 + 0.3 * tribe.planting + 0.18 * ge + (p.age[i] >= 50 ? 0.12 : 0) + 0.08 * dr - hungry * 0.7 - thirsty * 0.6 + (going ? 0.15 : 0), Action.Plant, plantWords(p, i), () => (going ? [p.targetX[i], p.targetY[i]] : jitter(rng, gx, gy, 0.2)));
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
      add(sleepiness * (0.8 + 0.3 * ca), Action.GoCamp, night ? 'la nuit tombe, rentre dormir au camp' : 'fatigué' + e + ', rentre au camp', () => jitter(rng, homeX, homeY, 0.15));
      if (onRoad && night && !tribe.refuge) add(sleepiness * 1.3, Action.Sleep, 'dort au bord du chemin');
    }
  }
  if (p.cold[i] > 0.3) {
    const c = p.cold[i] * (1 + 0.5 * ca);
    if (atCamp) add(c, Action.Shelter, "a froid, se serre contre les autres");
    else add(c * 0.9, Action.GoCamp, 'a froid, rentre se mettre à l’abri', [homeX, homeY]);
  }

  // --- Compagnie ---
  const lonely = p.loneliness[i] * (0.3 + so);
  if (lonely > 0.2 && !atCamp) add(lonely, Action.Socialize, so > 0.65 ? 'sociable, rejoint les autres' : 'se sent seul' + e, () => jitter(rng, homeX, homeY, 0.15));

  // --- Exploration (jamais la nuit ; les enfants restent près du camp) ---
  if (!night && !child && !isCaptive(p, i)) {
    const urge = p.boredom[i] * (0.2 + cu * 1.1) * (1 - 0.5 * ca) - hungry * 0.3 - thirsty * 0.5;
    if (bygone(tribe)) {
      // Toute la planète est sur les cartes : pour se changer les idées, on sort en ville.
      if (urge > 0.15) add(urge, Action.Wander, outing(tribe, rng), () => jitter(rng, homeX, homeY, 0.3));
    } else if (current === Action.Explore && !arrived) add(urge + 0.3, Action.Explore, exploreReason(cu, e), null);
    else if (urge > 0.15) {
      // Les curieux vont plus loin.
      const range = 0.8 + 3 * cu * (1 - 0.5 * ca);
      const a = rng.next() * Math.PI * 2;
      const r = range * (0.5 + 0.5 * rng.next());
      add(urge, Action.Explore, exploreReason(cu, e), [homeX + Math.cos(a) * r, homeY + Math.sin(a) * r]);
    }
  }

  // --- Ne rien faire de spécial ---
  add(0.12 + (1 - dr) * 0.15, Action.Idle, dr < 0.35 ? `nonchalant${e}` : '');
  if (!night && !atCamp && current !== Action.Explore) add(0.18 + ca * 0.2, Action.GoCamp, away ? 'rentre à la ferme' : 'reste près du camp', () => jitter(rng, homeX, homeY, 0.25));
  if (!night && atCamp) add(0.1 + 0.1 * cu, Action.Wander, '', () => jitter(rng, homeX, homeY, away ? 0.2 : 0.3));

  return pick(options, rng, current, arrived);
}

/** Où l'on va quand on s'ennuie en ville, d'après ce que la ville a. */
const OUTINGS: [TechId | '', string][] = [['', 'flâne en ville'], ['', 'regarde les gens passer sur un banc'], ['gazette', 'lit la gazette au café'], ['charpentes', 'regarde les vitrines'], ['cinema', 'va au cinéma'], ['photographie', 'se fait tirer le portrait'], ['automobile', 'est de sortie, pour rien, pour la route'], ['ecologie', 'marche en forêt'], ['mobile', 'marche en regardant son téléphone']];
function outing(t: Tribe, rng: Rng): string {
  const open = OUTINGS.filter(([id]) => !id || useOf(t, id) > 0.3);
  return open[rng.int(open.length)][1];
}

function pick(options: Option[], rng: Rng, current: Action, arrived: boolean): Choice {
  // Continuer ce qu'on a commencé (un trajet en cours) est un peu favorisé.
  const moving = current === Action.GoDrink || current === Action.GoEat || current === Action.GoCamp || current === Action.Socialize || current === Action.Wander || current === Action.WatchFire;
  let best: Option | null = null;
  let bestScore = -Infinity;
  let late: Option | null = null, luck = 0;
  for (const o of options) {
    const chance = rng.next() * 0.08;
    if (o.weigh) {
      (late = o), (luck = chance);
      continue;
    }
    let s = o.score + chance;
    if (moving && !arrived && o.action === current) {
      s += 0.15;
      o.target = null; // on garde la cible actuelle
    }
    if (s > bestScore) (bestScore = s), (best = o);
  }
  if (late && late.atMost! + luck > bestScore) {
    const [score, reason] = late.weigh!();
    if (score + luck > bestScore) (best = late), (late.reason = reason);
  }
  if (!best) return { action: Action.Idle, target: null, reason: '' };
  const target = typeof best.target === 'function' ? best.target() : best.target;
  return { action: best.action, reason: best.reason, target };
}

interface FireSense {
  flameD: number;
  fx: number;
  fy: number;
  emberD: number;
  ex: number;
  ey: number;
  carcassD: number;
  cx: number;
  cy: number;
  carcassTile: number;
  /** Refuge le plus proche : sans flammes à côté, de préférence déjà brûlé (le feu n'y reviendra pas). */
  safe: [number, number];
}

/** Ce qu'on voit du feu autour de soi (deux cases à la ronde) : flammes, braises, bêtes mortes. */
function senseFire(fire: Fire, world: World, x: number, y: number): FireSense | null {
  const W = world.width;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  let s: FireSense | null = null;
  for (let dy = -2; dy <= 2; dy++) {
    const yy = y0 + dy;
    if (yy < 0 || yy >= world.height) continue;
    for (let dx = -2; dx <= 2; dx++) {
      const j = yy * W + ((x0 + dx + W) % W);
      const f = fire.flame[j], em = fire.ember[j], c = fire.carcass[j];
      if (f <= 0 && em <= 0.05 && c <= 0.05) continue;
      s ??= { flameD: 99, fx: 0, fy: 0, emberD: 99, ex: 0, ey: 0, carcassD: 99, cx: 0, cy: 0, carcassTile: j, safe: [x, y] };
      const cx = x0 + dx + 0.5, cy = yy + 0.5;
      const d = Math.hypot(cx - x, cy - y);
      if (f > 0 && d < s.flameD) (s.flameD = d), (s.fx = cx), (s.fy = cy);
      if (em > 0.05 && f <= 0 && d < s.emberD) (s.emberD = d), (s.ex = cx), (s.ey = cy);
      if (c > 0.05 && d < s.carcassD) (s.carcassD = d), (s.cx = cx), (s.cy = cy), (s.carcassTile = j);
    }
  }
  if (s && s.flameD < 2) {
    let best = Infinity;
    for (let dy = -2; dy <= 2; dy++) {
      const yy = y0 + dy;
      if (yy < 0 || yy >= world.height) continue;
      for (let dx = -2; dx <= 2; dx++) {
        const j = yy * W + ((x0 + dx + W) % W);
        if (fire.flame[j] > 0 || world.elevation[j] < 0) continue;
        let around = 0;
        for (let ky = -1; ky <= 1; ky++) {
          const ny = yy + ky;
          if (ny < 0 || ny >= world.height) continue;
          for (let kx = -1; kx <= 1; kx++) if (fire.flame[ny * W + ((x0 + dx + kx + W) % W)] > 0) around++;
        }
        const cx = x0 + dx + 0.5, cy = yy + 0.5;
        const score = Math.hypot(cx - x, cy - y) + around * 0.4 - fire.burnt[j] * (around ? 0.3 : 1.2);
        if (score < best) (best = score), (s.safe = [cx, cy]);
      }
    }
  }
  return s;
}

function towards(x: number, y: number, fx: number, fy: number, r: number, W: number): [number, number] {
  let dx = fx - x;
  if (dx > W / 2) dx -= W;
  if (dx < -W / 2) dx += W;
  const dy = fy - y;
  const d = Math.hypot(dx, dy) || 1;
  return [x + (dx / d) * r, y + (dy / d) * r];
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
