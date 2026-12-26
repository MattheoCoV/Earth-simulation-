import { boost } from './genius';
import type { Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { World } from '../world/world';

/**
 * Les gisements : cuivre, étain, fer et sel.
 *
 * Lois du monde :
 * - le sous-sol ne donne pas la même chose partout. Le cuivre se trouve dans les collines de pierre, l'étain dans
 *   quelques montagnes seulement, le fer un peu partout (roche ou marais), le sel au bord des mers chaudes et
 *   à de rares sources salées ;
 * - une arme de bronze demande neuf parts de cuivre pour une d'étain. Qui n'a pas de gisement ramasse des miettes
 *   (paillettes de rivière, vieux métal refondu) et coule très peu ;
 * - le sel garde la viande bien plus longtemps que la fumée seule, et ceux qui vivent surtout de grain en cherchent.
 *
 * Personne ne sait d'avance où est le métal : un village n'exploite que ce qui est à portée de marche, ou là où il a
 * fondé un hameau. Pour le reste, il échange ou il prend (voir needs.ts).
 */
export type Ore = 'copper' | 'tin' | 'iron' | 'salt';
export const ORES: Ore[] = ['copper', 'tin', 'iron', 'salt'];
export const ORE_NAMES: Record<Ore, string> = { copper: 'cuivre', tin: 'étain', iron: 'fer', salt: 'sel' };

export function freshOres() {
  return {
    /** Métal et sel gardés au village, en lingots et en pains : ce qu'il faut pour une arme de cuivre ou de fer. */
    ores: { copper: 0, tin: 0, iron: 0, salt: 0 } as Record<Ore, number>,
    /** Ce que donnent les gisements à portée : autour du camp, ou là où elle a un hameau. */
    lodes: [] as Ore[],
  };
}

/** On va à la mine à pied, dans la journée. */
const MINE_REACH = 3;

const maps = new WeakMap<World, Uint8Array>();

/** La carte des gisements : 0 (rien), ou le rang du minerai dans ORES, plus un. Elle ne dépend que de la planète. */
export function oreMap(world: World): Uint8Array {
  const done = maps.get(world);
  if (done) return done;
  const { width: W, height: H, elevation, stone, moisture, temperature, coastDistance } = world;
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (elevation[i] < 0) continue;
      // Les filons vont par districts : quelques vallées riches, et rien à la ronde.
      const district = (x >> 2) + (y >> 2) * 1024;
      let ore: Ore | '' = '';
      if (stone[i] > 120 && elevation[i] > 650 && hash(district, 91) < 0.2 && hash(i, 92) < 0.4) ore = 'tin';
      else if (stone[i] > 95 && elevation[i] > 250 && hash(district, 93) < 0.4 && hash(i, 94) < 0.35) ore = 'copper';
      else if ((coastDistance[i] <= 1 && moisture[i] < 0.5 && temperature[i] > 13 && hash(i, 95) < 0.35) || hash(i, 96) < 0.012) ore = 'salt';
      else if ((moisture[i] > 0.55 || stone[i] > 110) && hash(i, 97) < 0.22) ore = 'iron';
      if (ore) out[i] = ORES.indexOf(ore) + 1;
    }
  maps.set(world, out);
  return out;
}

export const oreAt = (world: World, tile: number): Ore | '' => ORES[oreMap(world)[tile] - 1] ?? '';

/** Les gisements que ce village peut exploiter aujourd'hui. */
export function findLodes(world: World, t: Pick<Tribe, 'campX' | 'campY' | 'hamlets'>): Ore[] {
  const W = world.width, map = oreMap(world), found = new Set<number>();
  const cx = Math.floor(t.campX), cy = Math.floor(t.campY);
  for (let dy = -MINE_REACH; dy <= MINE_REACH; dy++)
    for (let dx = -MINE_REACH; dx <= MINE_REACH; dx++) {
      const y = cy + dy;
      if (y >= 0 && y < world.height && dx * dx + dy * dy <= MINE_REACH * MINE_REACH) found.add(map[y * W + ((cx + dx + W) % W)]);
    }
  for (const h of t.hamlets) found.add(map[h.tile]);
  return ORES.filter((_, k) => found.has(k + 1));
}

/** Ce que demande une arme, selon le métal que l'on sait travailler. */
const RECIPE: Record<string, Partial<Record<Ore, number>>> = { copper: { copper: 1 }, bronze: { copper: 0.9, tin: 0.1 }, iron: { iron: 1 } };
export const metalOf = (t: Pick<Tribe, 'found'>): '' | 'copper' | 'bronze' | 'iron' => (t.found.includes('iron') ? 'iron' : t.found.includes('bronze') ? 'bronze' : t.found.includes('copper') ? 'copper' : '');
export const recipeOf = (t: Pick<Tribe, 'found'>) => RECIPE[metalOf(t)] ?? {};

/** Lingots rapportés en une heure : d'un vrai gisement, ou des miettes ramassées sans lui. */
const DUG: Record<Ore, number> = { copper: 0.06, tin: 0.006, iron: 0.08, salt: 0.1 };
const CRUMBS: Record<Ore, number> = { copper: 0.006, tin: 0.0002, iron: 0.018, salt: 0.002 };

export const mine = (t: Tribe, ore: Ore, hours = 1): void => void (t.ores[ore] += hours * (t.lodes.includes(ore) ? DUG[ore] : CRUMBS[ore]) * boost(t, 'mine', 0.33));

/** Prend de quoi forger une part d'arme ; s'il manque un métal, l'heure passe à en chercher (faux). */
export function smelt(t: Tribe, amount: number): boolean {
  const need = Object.entries(recipeOf(t)) as [Ore, number][];
  if (!need.length) return false;
  for (const [ore, part] of need)
    if (t.ores[ore] < part * amount) {
      mine(t, ore);
      return false;
    }
  for (const [ore, part] of need) t.ores[ore] -= part * amount;
  return true;
}

/** Le métal qui l'empêche d'armer les siens ('' : aucun) : ni gisement, ni réserve pour une dizaine d'armes. */
export function missingOre(t: Tribe): Ore | '' {
  let worst: Ore | '' = '', least = 10;
  for (const [ore, part] of Object.entries(recipeOf(t)) as [Ore, number][]) {
    const left = t.ores[ore] / part;
    if (!t.lodes.includes(ore) && left < least) (worst = ore), (least = left);
  }
  return worst;
}

// --- Le sel ---

/** Un pain de sel par personne et par an, à peu près ; saler la viande en demande davantage. */
const SALT_YEAR = 1;
const SALT_KEEP = 0.5;

/** Le sel d'une journée : ce que l'on mange, et ce que l'on met sur la viande. Renvoie de combien la viande se garde mieux (1 : pas de sel). */
export function saltDay(t: Tribe): number {
  if (t.lodes.includes('salt')) t.ores.salt = Math.max(t.ores.salt, Math.min(0.6 * t.population, t.ores.salt + 0.02 * t.population));
  const eaten = (SALT_YEAR * t.population) / 360 + 0.002 * t.store;
  const got = Math.min(t.ores.salt, eaten);
  t.ores.salt -= got;
  return eaten > 0 ? 1 - SALT_KEEP * (got / eaten) : 1;
}
