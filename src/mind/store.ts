import { FireFirst, type People, type Tribe } from '../agents/people';
import { eraSeen } from '../modern/state';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { KNOWS, learn, teach } from './learning';
import { describeTraits } from './personality';
import { saltDay } from '../society/ores';
import { grainFor, isFed } from '../society/trades';

/**
 * Réserves de nourriture.
 * Loi du monde : la nourriture laissée en tas au camp pourrit en quelques jours,
 * mais la viande suspendue dans la fumée d'un feu sèche et se garde des mois.
 * Savoir à découvrir : « sécher la viande au-dessus du feu » (kDry).
 * Une tribu qui le sait peut se constituer des réserves pour l'hiver.
 */

/** Combien de repas (0,3 de faim chacun) une tribu peut garder par personne. */
export const STORE_PER_PERSON = 6;

const who = (p: People, i: number) => {
  const trait = describeTraits(p.traitsOf(i), p.sex[i] === 1)[0];
  return trait ? `${p.names[i]} (${trait})` : p.names[i];
};

/** Réserves par personne (en repas). */
export const storePerPerson = (t: Tribe) => (t.population > 0 ? (t.store + t.grain) / 0.3 / t.population : 0);

/** Déposer le surplus de ses provisions au camp. */
export function performStore(p: People, i: number, tribe: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const give = p.provisions[i] - 0.2;
  if (give <= 0) return;
  const room = STORE_PER_PERSON * 0.3 * Math.max(1, tribe.population) - tribe.store;
  const put = Math.min(give, Math.max(0, room));
  if (put <= 0) return;
  p.provisions[i] -= put;
  tribe.store += put;
  if (p.kDry[i] >= KNOWS) {
    learn(p, i, 'dry', 0.01);
    teach(p, i, 'dry', rng);
    return;
  }
  // Posée près du feu, la viande prend la fumée… et quelqu'un remarque, des jours plus tard, qu'elle ne pourrit pas.
  if (tribe.campFire > 0.2 && rng.chance(0.012 * (0.3 + p.curiosity[i]))) {
    learn(p, i, 'dry', 0.6);
    teach(p, i, 'dry', rng);
    if (!(tribe.fireFirsts & FireFirst.Dried)) {
      tribe.fireFirsts |= FireFirst.Dried;
      chronicle.add(tick, `${who(p, i)} remarque que la viande restée dans la fumée du feu ne pourrit pas : la tribu ${tribe.name} apprend à la faire sécher.`, tribe.id);
    }
  }
}

/** Manger dans les réserves du camp. */
export function performTakeStore(p: People, i: number, tribe: Tribe, byCampFire: boolean): void {
  // La viande d'abord (elle se garde moins bien), le grain ensuite.
  const meat = tribe.store > 0.02;
  const eat = Math.min(meat ? tribe.store : grainFor(p, tribe, i), 0.3, p.hunger[i] / 1.5 + 0.05);
  if (eat <= 0) return;
  if (meat) tribe.store -= eat;
  else {
    tribe.grain -= eat;
    if (isFed(p, tribe, i)) tribe.reserved = Math.max(0, tribe.reserved - eat);
  }
  tribe.storeEaten += eat;
  p.hunger[i] = Math.max(0, p.hunger[i] - eat * (byCampFire ? 2 : 1.5));
}

/**
 * Une fois par jour : les réserves pourrissent (lentement si on sait les sécher et qu'un feu brûle),
 * la chronique note les hivers passés sur les réserves et les savoirs perdus.
 */
export function dailyStore(p: People, chronicle: Chronicle, tick: number, day: number): void {
  for (const tribe of p.tribes) {
    if (tribe.population <= 0) {
      tribe.store = 0;
      continue;
    }
    const members = p.members[tribe.id] ?? [];
    const dryers = members.some((i) => p.kDry[i] >= KNOWS);
    // Dans des pots fermés, les réserves se gardent mieux ; salées, mieux encore.
    const salted = saltDay(tribe);
    const rate = (dryers ? (tribe.campFire > 0 ? 0.004 : 0.025) : 0.08) * (tribe.found.includes('pottery') ? 0.6 : 1) * salted;
    tribe.store *= 1 - rate;
    if (tribe.store < 0.01) tribe.store = 0;
    if (tribe.fireFirsts & FireFirst.Dried && !dryers && !eraSeen(tribe)) {
      tribe.fireFirsts &= ~FireFirst.Dried;
      chronicle.add(tick, `Plus personne dans la tribu ${tribe.name} ne sait faire sécher la viande.`, tribe.id);
    }
    // Tous les 90 jours : a-t-on vécu sur ses réserves ?
    if (day % 90 === 0) {
      const meals = tribe.storeEaten / 0.3 / tribe.population;
      if (dryers && meals >= 5 && !(tribe.fireFirsts & FireFirst.Stores))
        (tribe.fireFirsts |= FireFirst.Stores),
          chronicle.add(tick, `Pour la première fois, la tribu ${tribe.name} passe une saison maigre en mangeant ses réserves de viande séchée.`, tribe.id);
      tribe.storeEaten = 0;
    }
  }
}
