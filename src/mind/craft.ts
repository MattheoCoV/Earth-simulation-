import { FireFirst, tileAt, type People, type Tribe } from '../agents/people';
import { atHome } from '../society/country';
import type { Climate } from '../climate/climate';
import { TICKS_PER_DAY } from '../core/time';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { takeTimber } from '../society/materials';
import { LOADS_PER_HOME, addHomes, wearHomes } from '../society/homes';
import type { World } from '../world/world';
import { KNOWS, learn, teach } from './learning';
import { describeTraits } from './personality';
import { worthTelling } from '../events/news';

/**
 * Peaux, vêtements et abris.
 * Lois du monde : chaque bête tuée laisse une peau ; une peau sur le dos protège du froid ;
 * des branches appuyées les unes contre les autres arrêtent le vent et la pluie.
 * Savoirs à découvrir : « se couvrir d'une peau » (kWear, puis la tailler en vêtement)
 * et « bâtir un abri » (kBuild).
 */

const who = (p: People, i: number) => {
  const trait = describeTraits(p.traitsOf(i), p.sex[i] === 1)[0];
  return trait ? `${p.names[i]} (${trait})` : p.names[i];
};

/** Chaleur apportée par les vêtements (en °C ressentis). */
/** Cousus avec une aiguille en os, les vêtements ferment bien et tiennent plus chaud. */
export const clothesWarmth = (p: People, i: number) => p.clothes[i] * (p.know.needle[i] >= KNOWS ? 12 : 9);

/** Chaleur apportée par l'abri du camp pour qui y dort ou s'y abrite (en °C). */
export function shelterWarmth(p: People, i: number, tribe: Tribe, W: number): number {
  if (tribe.shelter <= 0) return 0;
  return atHome(p, i, tribe, W) ? tribe.shelter * 7 : 0;
}

/** Une bête tuée : le chasseur garde la peau (on ne peut pas en porter beaucoup). */
export function gainHide(p: People, i: number): void {
  p.hides[i] = Math.min(3, p.hides[i] + 1);
}

/**
 * Chaque heure : quelqu'un qui a froid et porte une peau peut avoir l'idée de s'en couvrir.
 * Les vêtements s'usent en un an environ.
 */
export function hourlyClothes(p: People, i: number, tribe: Tribe, rng: Rng, chronicle: Chronicle, tick: number, hours = 1): void {
  if (p.clothes[i] > 0) p.clothes[i] = Math.max(0, p.clothes[i] - hours / (24 * 365));
  if (p.kWear[i] < KNOWS && p.hides[i] >= 1 && p.cold[i] > 0.3 && rng.chance(0.004 * hours * (0.3 + p.curiosity[i]) * p.cold[i])) {
    p.hides[i] -= 1;
    p.clothes[i] = 0.6;
    learn(p, i, 'wear', 0.6);
    teach(p, i, 'wear', rng);
    if (!(tribe.fireFirsts & FireFirst.Clothes)) {
      tribe.fireFirsts |= FireFirst.Clothes;
      // (Un bourg où l'on tisse depuis cent ans a beau compter un marmot de plus dans une peau de mouton, ce n'est plus une découverte.)
      if (tribe.age < 4) chronicle.add(tick, `${who(p, i)}, transi${p.sex[i] ? '' : 'e'} de froid, s'enroule dans la peau d'une bête : la tribu ${tribe.name} découvre le vêtement.`, tribe.id);
    }
  }
}

/** Tailler un vêtement dans une peau (mieux avec un outil de pierre). */
export function performMakeClothes(p: People, i: number, rng: Rng): void {
  if (p.hides[i] < 1 || !rng.chance(0.25)) return;
  p.hides[i] -= 1;
  p.clothes[i] = p.tool[i] > 0.05 ? 1 : 0.7;
  learn(p, i, 'wear', 0.05);
  teach(p, i, 'wear', rng);
}

/** Bâtir ou réparer l'abri du camp avec les branches des environs. */
export function performBuild(p: People, i: number, tribe: Tribe, world: World, tile: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  // Avec de l'argile, on monte des murs de terre là où le bois manque.
  // Et avec des peaux tendues sur quelques perches, on a une tente, même dans la steppe.
  const wood = Math.max(tribe.found.includes('pottery') ? 0.4 : 0, tribe.fireFirsts & FireFirst.Clothes ? 0.3 : 0, Math.min(1, world.wood[tile] / 255 + 0.1));
  if (p.kBuild[i] >= KNOWS) {
    // D'abord rapporter du bois, de l'argile ou des peaux ; ensuite bâtir, une maison après l'autre.
    if (!takeTimber(tribe, world)) return;
    addHomes(tribe, 1 / LOADS_PER_HOME);
    learn(p, i, 'build', 0.02);
    teach(p, i, 'build', rng);
    return;
  }
  // Sans savoir, on appuie quelques branches pour couper le vent… et parfois on remarque que ça marche.
  if (rng.chance(0.01 * wood * (0.4 + p.curiosity[i]))) {
    if (tribe.homes < 1) addHomes(tribe, 1 - tribe.homes);
    learn(p, i, 'build', 0.6);
    teach(p, i, 'build', rng);
    if (!(tribe.fireFirsts & FireFirst.Shelter)) {
      tribe.fireFirsts |= FireFirst.Shelter;
      chronicle.add(tick, `${who(p, i)} appuie des branches les unes contre les autres et s'abrite du vent : la tribu ${tribe.name} construit son premier abri.`, tribe.id);
    }
  }
}

/**
 * Le froid n'est pas la seule raison de bâtir : on en a assez de dormir sous la pluie, ou l'on vit au même endroit
 * depuis longtemps, et quelqu'un finit par arranger des branches au-dessus de sa couche. Sans cela, un peuple des
 * pays chauds pouvait fonder un village et fondre le bronze sans avoir une seule maison.
 */
function firstRoof(p: People, tribe: Tribe, members: number[], rain: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const settled = Math.min(1, (tick / TICKS_PER_DAY - tribe.lastMoveDay) / 720);
  const why = 0.3 + 1.5 * Math.min(1, rain) + settled + (tribe.fireFirsts & FireFirst.Village ? 6 : 0);
  if (!rng.chance(0.0002 * why * (tribe.fireFirsts & FireFirst.Tool ? 1.5 : 1))) return;
  const grown = members.filter((i) => p.alive[i] && p.age[i] >= 12);
  if (!grown.length) return;
  const i = grown.reduce((a, b) => (p.curiosity[b] > p.curiosity[a] ? b : a));
  learn(p, i, 'build', 0.6);
  teach(p, i, 'build', rng);
  if (tribe.homes < 1) addHomes(tribe, 1 - tribe.homes);
  tribe.fireFirsts |= FireFirst.Shelter;
  chronicle.add(tick, `${who(p, i)} ${settled > 0.9 ? 'en a assez de dormir à la belle étoile au même endroit depuis des années' : 'en a assez de dormir sous la pluie'} et pose un toit de branches et de peaux sur quelques perches : la tribu ${tribe.name} construit son premier abri.`, tribe.id);
}

/** Une fois par jour : l'abri se dégrade, et la chronique note les savoirs perdus. */
export function dailyCraft(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const tribe of p.tribes) {
    if (tribe.population <= 0) continue;
    wearHomes(tribe, (tribe.fireFirsts & FireFirst.Village) !== 0);
    const members = p.members[tribe.id] ?? [];
    if (tribe.fireFirsts & FireFirst.Clothes && !members.some((i) => p.kWear[i] >= KNOWS)) {
      tribe.fireFirsts &= ~FireFirst.Clothes;
      // (Dans une ville, on porte du drap : personne ne s'en aperçoit.)
      if (!tribe.city && worthTelling(p, tribe)) chronicle.add(tick, `Plus personne dans la tribu ${tribe.name} ne sait se vêtir de peaux.`, tribe.id);
    }
    if (tribe.fireFirsts & FireFirst.Shelter && !members.some((i) => p.kBuild[i] >= KNOWS)) {
      tribe.fireFirsts &= ~FireFirst.Shelter;
      if (!tribe.city && worthTelling(p, tribe)) chronicle.add(tick, `Plus personne dans la tribu ${tribe.name} ne sait bâtir d'abri.`, tribe.id);
    }
    if (!(tribe.fireFirsts & FireFirst.Shelter)) {
      // On a pu l'apprendre d'une autre tribu.
      if (members.some((i) => p.alive[i] && p.kBuild[i] >= KNOWS)) tribe.fireFirsts |= FireFirst.Shelter;
      else firstRoof(p, tribe, members, climate.rain[tileAt(world, tribe.campX, tribe.campY)], rng, chronicle, tick);
    }
  }
}

/** Part des membres d'une tribu qui savent s'habiller (pour décider d'aller vers le froid). */
export function clothedShare(p: People, tribe: Tribe): number {
  const m = p.members[tribe.id] ?? [];
  if (!m.length) return 0;
  return m.filter((i) => p.kWear[i] >= KNOWS).length / m.length;
}
