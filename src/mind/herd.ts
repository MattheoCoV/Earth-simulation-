import { boost } from '../society/genius';
import { CAMP_RADIUS, FireFirst, dist, tileAt, type People, type Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { pack } from '../society/companions';
import { KNOWS, learn, teach } from './learning';
import { describeTraits } from './personality';

/**
 * Les premières bêtes gardées.
 * Lois du monde : à la chasse, on attrape parfois un petit vivant. Ramené au camp, il s'enfuit ou meurt
 * en quelques jours… sauf si quelqu'un le nourrit et le surveille : il reste alors, et des bêtes
 * qui restent ensemble font des petits. Un troupeau donne du lait et de la viande sans chasser,
 * mais il lui faut de l'herbe autour du camp (et les restes du champ aident).
 * Savoir à découvrir : « garder des bêtes » (kHerd).
 */

const who = (p: People, i: number) => {
  const trait = describeTraits(p.traitsOf(i), p.sex[i] === 1)[0];
  return trait ? `${p.names[i]} (${trait})` : p.names[i];
};

/** À la chasse, un petit est parfois capturé vivant et ramené au camp (plus souvent à plusieurs). */
export function catchYoung(p: People, i: number, tribe: Tribe, hunters: number, rng: Rng, W: number): void {
  // Trop loin du camp, on ne ramène pas une bête qui se débat.
  if (dist(p.x[i], p.y[i], tribe.campX, tribe.campY, W) > 2.5) return;
  const knows = p.kHerd[i] >= KNOWS;
  if (rng.chance((knows ? 0.06 : 0.005) * Math.min(2, 0.5 + 0.5 * hunters))) tribe.herd += 1;
}

/** Ce que l'herbe et les champs autour du camp peuvent nourrir de bêtes. */
export function pasture(tribe: Tribe, world: World, climate: Climate): number {
  const tile = tileAt(world, tribe.campX, tribe.campY);
  // On compte sur l'herbe d'une année entière (l'hiver, on vit sur ce qui a poussé l'été).
  void climate;
  return 6 + 30 * (world.plants[tile] / 255) + 6 * Math.min(1, tribe.harvested / 5);
}

/** Garder le troupeau : le mener à l'herbe, le ramener, le protéger. */
export function performTend(p: People, i: number, tribe: Tribe, rng: Rng): void {
  tribe.tended += 1;
  learn(p, i, 'herd', 0.004);
  if (rng.chance(1 / 15)) teach(p, i, 'herd', rng, 3);
}

/**
 * Une fois par jour : les bêtes gardées font des petits, celles qu'on ne garde pas s'enfuient ;
 * le troupeau nourrit la tribu (lait, et une bête abattue quand les réserves sont vides) ;
 * un curieux peut remarquer qu'une bête nourrie ne s'enfuit pas.
 */
export function dailyHerd(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  const W = world.width;
  for (const tribe of p.tribes) {
    if (tribe.population <= 0) {
      tribe.herd = 0;
      continue;
    }
    const tended = tribe.tended;
    tribe.tended = 0;
    if (tribe.herd <= 0) continue;
    const members = p.members[tribe.id] ?? [];
    let herders = 0;
    for (const i of members) if (p.kHerd[i] >= KNOWS) herders++;

    // Découverte : une bête capturée, un curieux qui la nourrit et voit qu'elle reste.
    if (!herders && tribe.herd >= 1) {
      for (const i of members) {
        if (p.age[i] < 8 || dist(p.x[i], p.y[i], tribe.campX, tribe.campY, W) > CAMP_RADIUS) continue;
        if (!rng.chance(0.0003 * Math.min(3, tribe.herd) * (0.2 + p.curiosity[i]) * (0.5 + p.generosity[i]))) continue;
        learn(p, i, 'herd', 0.6);
        teach(p, i, 'herd', rng);
        herders = 1;
        if (!(tribe.fireFirsts & FireFirst.Tamed)) {
          tribe.fireFirsts |= FireFirst.Tamed;
          chronicle.add(tick, `${who(p, i)} nourrit une bête ramenée de la chasse : elle ne s'enfuit plus. La tribu ${tribe.name} commence à garder des animaux.`, tribe.id);
        }
        break;
      }
    }

    const cap = pasture(tribe, world, climate);
    let hunger = 0;
    for (const i of members) hunger += p.hunger[i];
    hunger /= Math.max(1, members.length);
    if (!herders) {
      // Sans personne pour s'en occuper, les bêtes s'enfuient ou meurent vite (ou finissent mangées).
      tribe.herd *= 0.8;
    } else {
      // Gardé, le troupeau grandit tant qu'il y a de l'herbe ; il se disperse si personne ne le surveille.
      const care = Math.min(1, tended / Math.max(2, tribe.herd * 0.25));
      const tile = tileAt(world, tribe.campX, tribe.campY);
      const grass = Math.min(1, 0.3 + climate.plants[tile]);
      tribe.herd += tribe.herd * 0.006 * boost(tribe, 'troupeau', 0.3) * grass * (1 - tribe.herd / cap) * (0.3 + 0.7 * care);
      tribe.herd *= 1 - 0.01 * (1 - care) * (1 - 0.6 * pack(tribe));
      // Le lait, chaque jour ; on abat les bêtes en trop, ou une bête quand les réserves sont vides.
      tribe.store += tribe.herd * 0.01 * care;
      if (tribe.herd > cap || (hunger > 0.6 && tribe.store + tribe.grain < 0.1 * tribe.population && tribe.herd > 4)) {
        tribe.herd -= 1;
        tribe.store += 3;
      }
    }
    if (tribe.herd < 0.5) tribe.herd = 0;
    if (tribe.fireFirsts & FireFirst.Tamed && !herders) {
      tribe.fireFirsts &= ~FireFirst.Tamed;
      chronicle.add(tick, `Plus personne dans la tribu ${tribe.name} ne sait garder des bêtes.`, tribe.id);
    }
    if (herders && tribe.herd >= 12 && !(tribe.fireFirsts & FireFirst.Herd)) {
      tribe.fireFirsts |= FireFirst.Herd;
      chronicle.add(tick, `La tribu ${tribe.name} possède maintenant un troupeau d'une douzaine de bêtes.`, tribe.id);
    }
  }
}
