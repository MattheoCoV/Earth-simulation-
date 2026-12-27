import { boost } from '../society/genius';
import { blocksFor } from '../modern/blocks';
import { cropBoon } from '../society/exchange';
import { boonDay } from '../society/estates';
import { CAMP_RADIUS, FireFirst, dist, tileAt, type People, type Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import { calendar } from '../society/scholars';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { KNOWS, learn, teach } from './learning';
import { describeTraits } from './personality';
import type { Invention } from './invention-ids';
import { isBound } from '../society/bondage';
import { haul } from '../society/mills';
import { ploughing } from '../society/plough';
import { grainLoss, takeLevy } from '../society/trades';
import { villageRadius } from '../render/village';
import { waterways } from '../world/waterways';
import { soilLoss } from '../society/forest';
import { heldLand, thrift } from '../modern/cattle';
import { saltLoss, watered } from '../society/water';

/**
 * Les premières cultures.
 * Lois du monde : les graines des plantes cueillies, jetées autour du camp, germent à la belle saison
 * et y poussent (des « plantes spontanées ») ; une graine enterrée exprès pousse mieux encore,
 * mûrit en trois mois environ et donne bien plus que ce qu'on a semé. Le gel tue ce qui pousse.
 * Le grain sec se garde presque indéfiniment.
 * Savoir à découvrir : « semer » (kSow). Un champ attache la tribu à son camp.
 */

const who = (p: People, i: number) => {
  const trait = describeTraits(p.traitsOf(i), p.sex[i] === 1)[0];
  return trait ? `${p.names[i]} (${trait})` : p.names[i];
};

/** Surface semée au plus, par habitant (en unités de nourriture semées), avec un simple bâton pour creuser. */
const FIELD_PER_PERSON = 0.6;
/** Combien de monde les champs d'un village nourrissent en plus, au mieux, sur une bonne terre. */
export const FIELD_LAND = 90;

/**
 * De quoi travailler la terre, 0..1 dans l'Antiquité, jusqu'à 2 environ avec la charrue, le collier et les trois champs : des haches polies pour défricher, des bêtes dont le fumier l'enrichit,
 * du métal pour l'ouvrir (le fer, dont on peut faire des socs pour tous, mieux que les autres), un calendrier pour semer au bon moment.
 */
export function tillage(t: Tribe): number {
  const has = (s: Invention) => t.found.includes(s);
  return 0.2 + (has('polish') ? 0.25 : 0) + (t.herd >= 4 ? 0.2 : 0) + (has('iron') ? 0.3 : has('copper') || has('bronze') ? 0.2 : 0) + (has('count') ? 0.15 : 0) + ploughing(t);
}

/** Ce que la tribu peut semer en tout : un village bien équipé cultive bien plus grand, et plus loin s'il a des charrettes pour rentrer la récolte. */
export const fieldMax = (t: Tribe) => thrift(t) * FIELD_PER_PERSON * Math.max(1, t.population) * (t.fireFirsts & FireFirst.Village ? 1 + 1.5 * tillage(t) + 0.3 * haul(t) : 1);

/** La belle saison : assez chaud et des plantes qui poussent autour. */
export const growingSeason = (climate: Climate, tile: number) => climate.temperature[tile] > 9 && climate.plants[tile] > 0.25;

/** Quelqu'un mange au camp des plantes cueillies : quelques graines tombent par terre. */
export function dropSeeds(tribe: Tribe, world: World, campTile: number): void {
  if (world.plants[campTile] < 30) return;
  tribe.volunteer = Math.min(1, tribe.volunteer + 0.001);
}

/** Semer au camp (on garde un peu de ses provisions pour les mettre en terre). */
export function performSow(p: People, i: number, tribe: Tribe, rng: Rng): void {
  // Un semoir, puis un tracteur : la graine vient des greniers, et la même personne en sème bien plus.
  const wide = 1 + 4 * tribe.modern.fx.bras, stored = wide > 1.2 && tribe.grain > 20;
  if ((!stored && p.provisions[i] < 0.05) || !rng.chance(0.5)) return;
  const k = p.kSow[i];
  const max = fieldMax(tribe);
  const put = Math.min((0.03 + 0.03 * k) * wide, max - tribe.field, stored ? 1 : p.provisions[i]);
  if (put <= 0) return;
  // Une graine, c'est un peu de nourriture qu'on ne mange pas.
  if (stored) tribe.grain -= put * 0.5;
  else p.provisions[i] -= put * 0.5;
  tribe.field += put;
  learn(p, i, 'sow', 0.01);
  // Un semis sur quatre, quatre leçons d'un coup : on apprend aussi vite, pour bien moins de calcul.
  if (rng.chance(0.25)) teach(p, i, 'sow', rng, 4);
}

/** Récolter ce qui a mûri : le grain va dans les réserves, le reste dans les provisions. */
export function performHarvest(p: People, i: number, tribe: Tribe, day = 0): void {
  if (tribe.crop < 1 || tribe.field <= 0) return;
  // Une faux, puis une moissonneuse, puis un tracteur : la même personne rentre bien plus de grain dans sa journée.
  const take = Math.min(0.08 * (1 + 4 * tribe.modern.fx.bras), tribe.field);
  tribe.field -= take;
  // Ce qu'on sait du champ (choisir les bonnes graines, désherber) multiplie la récolte.
  let food = take * (3 + 5 * Math.max(p.kSow[i], tribe.fieldSkill)) * saltLoss(tribe) * soilLoss(tribe) * boost(tribe, 'terre', 1 / 12) * (tribe.flowing ? 1 + 0.3 * tribe.canal : 1) * calendar(tribe) * cropBoon(tribe) * (1 + tribe.modern.fx.champs);
  // Moudre le grain le rend plus nourrissant ; compter les lunes aide à semer au bon moment.
  if (p.know.grind[i] >= KNOWS) food *= 1.3;
  if (tribe.found.includes('count')) food *= 1.15;
  learn(p, i, 'sow', 0.005);
  tribe.grain += food * 0.8;
  takeLevy(tribe, food * 0.8, !isBound(p, i) && !boonDay(p, i, day));
  food *= 0.2;
  p.provisions[i] = Math.min(1, p.provisions[i] + food);
  tribe.harvested += take;
  if (tribe.field <= 0.001) (tribe.field = 0), (tribe.crop = 0), (tribe.reaped = true);
}

/**
 * Une fois par jour : les plantes spontanées et les champs poussent à la belle saison,
 * gèlent l'hiver ; on remarque parfois que les plantes poussent là où on a jeté des graines ;
 * la chronique raconte les premières récoltes et les premiers villages.
 */
export function dailyFarm(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const W = world.width;
  for (const tribe of p.tribes) {
    if (tribe.population <= 0) continue;
    const tile = tileAt(world, tribe.campX, tribe.campY);
    const plants = watered(tribe, climate.plants[tile]);
    const grow = climate.temperature[tile] > 9 && plants > 0.25;
    const frost = climate.temperature[tile] < -1;
    // Plantes spontanées autour du camp.
    if (frost) tribe.volunteer *= 0.97;
    else if (!grow) tribe.volunteer *= 0.995;
    // Le champ.
    if (tribe.field > 0) {
      if (frost && tribe.crop < 1) tribe.crop = Math.max(0, tribe.crop - 0.05);
      else if (grow && tribe.crop < 1) tribe.crop = Math.min(1, tribe.crop + 0.012 * (0.5 + plants));
      // Trop de pluie : les épis pourrissent debout, et la terre glisse des champs.
      const soaked = climate.anomalies?.soaked(tribe.campX, tribe.campY, day) ?? 0;
      if (soaked > 0.15) (tribe.field *= 1 - 0.009 * soaked), (tribe.grain *= 1 - 0.0015 * soaked);
      // Un âge de glace : des gelées en plein été noircissent une partie des pousses.
      if (climate.chill > 1 && tribe.crop < 1) tribe.field *= 1 - 0.0006 * climate.chill;
      // Une planète qui chauffe : des étés qui grillent les champs des pays déjà chauds.
      else if (climate.chill < -0.8 && tribe.crop < 1 && climate.temperature[tile] > 24) tribe.field *= 1 + 0.0008 * climate.chill;
      // Mûr et pas récolté : les grains tombent, les bêtes mangent.
      if (tribe.crop >= 1) tribe.field *= 0.985;
      if (tribe.field < 0.01) (tribe.field = 0), (tribe.crop = 0);
    }
    // Ce qu'on sème cette année est défriché ; ce qu'on ne sème plus retourne en friche (la moitié en trois ans).
    tribe.tilled = Math.max(tribe.field, tribe.tilled * 0.9994, Math.min(tribe.tilled, heldLand(tribe)));
    if (tribe.tilled < 0.5 && tribe.field <= 0) tribe.tilled = 0;
    // (Une ville ne grandit pas en un jour : inutile de la mesurer chaque matin.)
    if (tribe.population < 200 || (day + tribe.id) % 5 === 0) {
      const { id, homes, farms, culture, campX, campY } = tribe;
      if (tribe.modern.open) tribe.modern.blocks = blocksFor(p.monuments, campX, campY, tribe.reach, world.width);
      tribe.reach = villageRadius({ id, homes, farms, culture, campX, campY, blocks: tribe.modern.blocks, village: (tribe.fireFirsts & FireFirst.Village) !== 0 }, waterways(world));
    }
    tribe.grain *= 1 - grainLoss(p, tribe);
    const members = p.members[tribe.id] ?? [];
    let sowers = 0, best = 0;
    for (const i of members) if (p.kSow[i] >= KNOWS) (sowers++, (best = Math.max(best, p.kSow[i])));
    tribe.fieldSkill = best;

    // Découverte : un curieux, au camp, remarque que des plantes poussent là où on a jeté des graines.
    // Il faut déjà une longue expérience des plantes : des paniers pour rapporter les graines,
    // et bien d'autres petits savoirs. L'agriculture arrive tard.
    if (!sowers && tribe.volunteer > 0.15 && grow && tribe.found.length >= 5) {
      for (const i of members) {
        if (p.age[i] < 10 || p.know.basket[i] < KNOWS || dist(p.x[i], p.y[i], tribe.campX, tribe.campY, W) > CAMP_RADIUS) continue;
        if (!rng.chance(0.00003 * tribe.volunteer * (0.3 + p.curiosity[i]))) continue;
        learn(p, i, 'sow', 0.6);
        sowers = 1;
        teach(p, i, 'sow', rng);
        if (!(tribe.fireFirsts & FireFirst.Sown)) {
          tribe.fireFirsts |= FireFirst.Sown;
          chronicle.add(tick, `${who(p, i)} remarque que des plantes poussent là où la tribu ${tribe.name} jette ses graines, et décide d'en enterrer exprès.`, tribe.id);
        }
        break;
      }
    }
    if (tribe.fireFirsts & FireFirst.Sown && !sowers) {
      tribe.fireFirsts &= ~FireFirst.Sown;
      chronicle.add(tick, `Plus personne dans la tribu ${tribe.name} ne sait semer.`, tribe.id);
    }
    if (tribe.harvested > 0.5 && !(tribe.fireFirsts & FireFirst.Harvest)) {
      tribe.fireFirsts |= FireFirst.Harvest;
      chronicle.add(tick, `Première récolte pour la tribu ${tribe.name} : ce qu'elle avait semé a donné bien plus de grain.`, tribe.id);
    }
    // Un village : une tribu qui cultive, qui a des maisons et ne quitte plus son camp depuis trois ans.
    if (tribe.harvested > 0 && tribe.shelter >= 0.2 && day - tribe.lastMoveDay > 3 * 360 && !(tribe.fireFirsts & FireFirst.Village)) {
      const again = tribe.fireFirsts & FireFirst.HadVillage;
      tribe.fireFirsts |= FireFirst.Village | FireFirst.HadVillage;
      chronicle.add(tick, `Cela fait trois ans que la tribu ${tribe.name} ne quitte plus ses champs : ${again ? 'elle a de nouveau un village' : "c'est son premier village"}.`, tribe.id);
    }
  }
}

/** Une tribu qui a un champ en train de pousser ou du grain en réserve hésite à partir. */
export function attachment(tribe: Tribe): number {
  // Un village a ses huttes, ses champs défrichés et son grenier : on ne l'abandonne que pour de graves raisons.
  return (tribe.fireFirsts & FireFirst.Village ? 0.5 : 0) + (tribe.field > 0 ? 0.6 + 0.4 * tribe.crop : 0) + Math.min(0.6, tribe.grain / 0.3 / Math.max(1, tribe.population) / 10);
}
