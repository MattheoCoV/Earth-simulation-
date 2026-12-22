import { CAMP_RADIUS, FireFirst, dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { KNOWS, learn, teach } from './learning';
import { describeTraits } from './personality';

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
  return dist(p.x[i], p.y[i], tribe.campX, tribe.campY, W) < CAMP_RADIUS ? tribe.shelter * 7 : 0;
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
      chronicle.add(tick, `${who(p, i)}, transi${p.sex[i] ? '' : 'e'} de froid, s'enroule dans la peau d'une bête : la tribu ${tribe.name} découvre le vêtement.`, tribe.id);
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
  const wood = Math.max(tribe.found.includes('pottery') ? 0.4 : 0, Math.min(1, world.wood[tile] / 255 + 0.1));
  const knows = p.kBuild[i] >= KNOWS;
  if (knows) {
    if (rng.chance(wood)) {
      tribe.shelter = Math.min(1, tribe.shelter + 0.06);
      learn(p, i, 'build', 0.02);
      teach(p, i, 'build', rng);
    }
    return;
  }
  // Sans savoir, on appuie quelques branches pour couper le vent… et parfois on remarque que ça marche.
  if (rng.chance(0.01 * wood * (0.4 + p.curiosity[i]))) {
    tribe.shelter = Math.max(tribe.shelter, 0.2);
    learn(p, i, 'build', 0.6);
    teach(p, i, 'build', rng);
    if (!(tribe.fireFirsts & FireFirst.Shelter)) {
      tribe.fireFirsts |= FireFirst.Shelter;
      chronicle.add(tick, `${who(p, i)} appuie des branches les unes contre les autres et s'abrite du vent : la tribu ${tribe.name} construit son premier abri.`, tribe.id);
    }
  }
}

/** Une fois par jour : l'abri se dégrade, et la chronique note les savoirs perdus. */
export function dailyCraft(p: People, chronicle: Chronicle, tick: number): void {
  for (const tribe of p.tribes) {
    if (tribe.population <= 0) continue;
    tribe.shelter = Math.max(0, tribe.shelter - 0.004);
    const members = p.members[tribe.id] ?? [];
    if (tribe.fireFirsts & FireFirst.Clothes && !members.some((i) => p.kWear[i] >= KNOWS)) {
      tribe.fireFirsts &= ~FireFirst.Clothes;
      chronicle.add(tick, `Plus personne dans la tribu ${tribe.name} ne sait se vêtir de peaux.`, tribe.id);
    }
    if (tribe.fireFirsts & FireFirst.Shelter && !members.some((i) => p.kBuild[i] >= KNOWS)) {
      tribe.fireFirsts &= ~FireFirst.Shelter;
      chronicle.add(tick, `Plus personne dans la tribu ${tribe.name} ne sait bâtir d'abri.`, tribe.id);
    }
  }
}

/** Part des membres d'une tribu qui savent s'habiller (pour décider d'aller vers le froid). */
export function clothedShare(p: People, tribe: Tribe): number {
  const m = p.members[tribe.id] ?? [];
  if (!m.length) return 0;
  return m.filter((i) => p.kWear[i] >= KNOWS).length / m.length;
}
