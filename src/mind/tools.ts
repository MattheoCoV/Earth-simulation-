import { FireFirst, dist, findNear, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { KNOWS, learn, teach } from './learning';
import { describeTraits } from './personality';

/**
 * Outils en pierre. La loi du monde : une pierre qu'on casse contre une autre donne parfois
 * un éclat coupant, et un éclat coupant aide à tuer et à découper une bête.
 * Personne ne sait au départ qu'on peut tailler la pierre exprès : c'est un savoir (kKnap),
 * qui naît d'un hasard remarqué, puis se transmet en regardant faire.
 */

/** Pierre disponible sur une case (0..1). */
export const stoneAt = (world: World, tile: number) => world.stone[tile] / 255;

/** Le meilleur gisement de pierre à deux cases à la ronde (la pierre ne bouge pas : chaque réponse est gardée). */
const quarries = new WeakMap<World, ([number, number] | null | undefined)[]>();
export function nearestStone(world: World, tile: number): [number, number] | null {
  let known = quarries.get(world);
  if (!known) quarries.set(world, (known = []));
  if (known[tile] === undefined)
    known[tile] = findNear(world, tile % world.width, Math.floor(tile / world.width), 2, (j) => (world.stone[j] > 80 ? world.stone[j] : -1));
  return known[tile]!;
}

const SPARK = 0.0012;

/** Un outil s'use : chaque bête tuée l'émousse un peu. */
export function wearTool(p: People, i: number, amount: number): void {
  if (p.tool[i] > 0) p.tool[i] = Math.max(0, p.tool[i] - amount);
}

/** Bonus de chasse et de découpe apporté par l'outil porté. */
export const toolBonus = (p: People, i: number) => (p.tool[i] > 0.05 ? 1 : 0);

export function performKnap(p: People, i: number, tribe: Tribe, world: World, rng: Rng, tile: number, chronicle: Chronicle, tick: number, walk: () => void): void {
  const stone = stoneAt(world, tile);
  if (stone < 0.2) {
    walk();
    return;
  }
  const knows = p.kKnap[i] >= KNOWS;
  // Celui qui sait réussit souvent ; les autres cassent des pierres et tombent rarement sur un bon éclat… qu'il faut encore remarquer.
  const chance = knows ? 0.25 * p.kKnap[i] * (0.5 + stone) : 0.0008 * stone * (0.4 + p.curiosity[i]);
  if (!rng.chance(chance)) return;
  p.tool[i] = 1;
  learn(p, i, 'knap', knows ? 0.05 : 0.6);
  teach(p, i, 'knap', rng);
  if (knows) spark(p, i, tribe, world, rng, chronicle, tick);
  if (!knows && !(tribe.fireFirsts & FireFirst.Tool)) {
    tribe.fireFirsts |= FireFirst.Tool;
    const trait = describeTraits(p.traitsOf(i), p.sex[i] === 1)[0];
    chronicle.add(
      tick,
      `${p.names[i]}${trait ? ` (${trait})` : ''} casse une pierre et remarque que l'éclat coupe : la tribu ${tribe.name} commence à tailler des outils.`,
      tribe.id,
    );
  }
}

/**
 * Pierre contre pierre, des étincelles jaillissent (certaines roches contiennent de la pyrite). Tout près du camp,
 * il arrive qu'une étincelle prenne dans l'herbe sèche : l'autre naissance du feu, avec celle du bois frotté.
 */
function spark(p: People, i: number, tribe: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (tribe.campFire > 0 || p.kMake[i] >= KNOWS || !rng.chance(SPARK * (0.4 + p.curiosity[i]))) return;
  if (dist(p.x[i], p.y[i], tribe.campX, tribe.campY, world.width) > 1.5) return;
  tribe.campFire = 0.6;
  learn(p, i, 'make', 0.8);
  teach(p, i, 'make', rng);
  if (tribe.fireFirsts & FireFirst.Made) return;
  tribe.fireFirsts |= FireFirst.Made;
  chronicle.add(tick, `En taillant une pierre, ${p.names[i]} fait jaillir une étincelle qui prend dans l'herbe sèche. On souffle dessus : la tribu ${tribe.name} sait désormais allumer un feu.`, tribe.id);
}

/** Une fois par jour : la tribu a-t-elle perdu ce savoir ? */
export function dailyTools(p: People, chronicle: Chronicle, tick: number): void {
  for (const tribe of p.tribes) {
    if (tribe.population <= 0 || !(tribe.fireFirsts & FireFirst.Tool)) continue;
    if ((p.members[tribe.id] ?? []).some((i) => p.kKnap[i] >= KNOWS)) continue;
    tribe.fireFirsts &= ~FireFirst.Tool;
    chronicle.add(tick, `Plus personne dans la tribu ${tribe.name} ne sait tailler la pierre.`, tribe.id);
  }
}

