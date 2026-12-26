import { FireFirst, tileAt, type People, type Tribe } from '../agents/people';
import { KNOWS } from '../mind/learning';
import { nearestStone, stoneAt } from '../mind/tools';
import { LOADS_PER_HOME, homesNeeded } from './homes';
import { betterCost } from './upgrades';
import { shopCost } from './workshops';
import type { World } from '../world/world';

/**
 * Bois, pierre et argile gardés au camp, comptés en charges : ce qu'une personne rapporte sur son dos.
 *
 * Loi du monde : on ne bâtit qu'avec ce que l'on a rapporté. Quand le tas est vide, celui qui voulait travailler
 * passe son heure à aller chercher ce qui manque, et y met plus de temps là où le pays en donne peu.
 * Quand rien ne presse, on refait le tas d'avance (Action.Haul).
 */
export type Material = 'wood' | 'stone' | 'clay';
export const MATERIALS: Material[] = ['wood', 'stone', 'clay'];

export const freshMaterials = () => ({ wood: 0, stone: 0, clay: 0 });

/** Charges rapportées en une heure là où le pays en regorge. */
const LOAD_PER_HOUR = 0.25;
/** À partir de quelle richesse on bâtit en pierre plutôt qu'en terre. */
export const STONY = 0.3;

/** Ce que les environs du camp offrent (0..1). On trouve toujours quelques branches et des galets. */
export function around(world: World, t: Pick<Tribe, 'campX' | 'campY'> & { nearWood?: number }, what: Material): number {
  const here = tileAt(world, t.campX, t.campY);
  if (what === 'wood') return Math.max(0.1, (t.nearWood ?? -1) >= 0 ? t.nearWood! : world.wood[here] / 255);
  if (what === 'clay') return 0.6;
  const vein = nearestStone(world, here);
  return Math.max(0.1, stoneAt(world, here), vein ? 0.8 * stoneAt(world, tileAt(world, vein[0], vein[1])) : 0);
}

export type Cost = Partial<Record<Material, number>>;

/** Ce que prend une heure de chantier : de la pierre si le pays en a, sinon de la terre. */
export function siteCost(world: World, t: Tribe): Cost {
  const stony = around(world, t, 'stone') >= STONY;
  switch (t.site) {
    case 'grenier':
    case 'port':
      return { wood: 0.03 };
    // Un canal ne prend que des bras, et quelques fagots pour tenir les digues.
    case 'canal':
      return { wood: 0.004 };
    case 'égouts':
      return { clay: 0.03 };
    case 'aqueduc':
      return stony ? { stone: 0.03, wood: 0.005 } : { clay: 0.03, wood: 0.01 };
    case 'moulin':
      // Une charpente, une roue, et des meules de bonne pierre.
      return { wood: 0.025, stone: 0.005 };
    case 'rempart':
      return stony ? { wood: 0.01, stone: 0.02 } : { wood: 0.02, clay: 0.01 };
    case 'château':
      // La motte : des troncs et de la terre. Le donjon : de la pierre, ou de la brique.
      return t.keep ? (stony ? { stone: 0.035, wood: 0.005 } : { clay: 0.035, wood: 0.01 }) : { wood: 0.02, clay: 0.01 };
    case 'mieux':
      return betterCost(t, stony);
    case 'atelier':
      return shopCost(stony);
    case 'faubourg':
      return stony ? { stone: 0.0025, wood: 0.002 } : { clay: 0.003, wood: 0.002 };
    case 'monument':
    case 'ouvrage':
      return stony ? { stone: 0.03 } : { clay: 0.03 };
    case '':
      return {};
    default:
      return stony ? { wood: 0.01, stone: 0.015 } : { wood: 0.01, clay: 0.015 };
  }
}

/** Une heure à aller chercher ce matériau. */
export function haul(t: Tribe, world: World, what: Material): void {
  const load = LOAD_PER_HOUR * around(world, t, what);
  t[what] += load;
  if (what === 'wood') t.felling += load;
}

/** Prend au tas de quoi travailler une heure ; s'il manque quelque chose, l'heure passe à aller le chercher (false). */
export function supply(t: Tribe, world: World, cost: Cost): boolean {
  for (const m of MATERIALS)
    if (t[m] < (cost[m] ?? 0)) {
      haul(t, world, m);
      return false;
    }
  for (const m of MATERIALS) t[m] -= cost[m] ?? 0;
  return true;
}

/** Une charge de bois, ou d'argile pour qui sait la travailler : de quoi avancer une maison. */
const building = (t: Tribe): Material | null => (t.wood >= 1 ? 'wood' : t.found.includes('pottery') && t.clay >= 1 ? 'clay' : null);
export const hasTimber = (t: Tribe) => building(t) !== null;

/** Prend une charge pour une maison ; sinon l'heure passe à en chercher (false). */
export function takeTimber(t: Tribe, world: World): boolean {
  const what = building(t);
  if (what) t[what] -= 1;
  // Là où le bois manque, on monte des murs de terre ; sans argile, on tend des peaux sur quelques perches.
  else if (around(world, t, 'wood') < 0.3 && t.found.includes('pottery')) haul(t, world, 'clay');
  else {
    const load = LOAD_PER_HOUR * Math.max(around(world, t, 'wood'), t.fireFirsts & FireFirst.Clothes ? 0.3 : 0);
    t.wood += load;
    t.felling += load;
  }
  return what !== null;
}

/** Bois d'avance pour les maisons à bâtir : pas plus de quelques chantiers à la fois. */
const forHomes = (t: Tribe) => (t.fireFirsts & FireFirst.Shelter ? LOADS_PER_HOME * Math.min(5, Math.max(0, homesNeeded(t) - t.homes)) : 0);

/** Le tas que l'on aime avoir d'avance, selon ce que l'on sait en faire. */
export function wanted(t: Tribe, what: Material): number {
  const n = t.population, village = (t.fireFirsts & FireFirst.Village) !== 0;
  switch (what) {
    case 'wood':
      return (t.campFire > 0 ? 0.1 * n : 0) + (t.fireFirsts & FireFirst.Shelter ? 0.1 * n : 0) + (village ? 0.2 * n : 0) + (t.site ? 10 : 0) + forHomes(t) + (t.preyed > 0.15 || (t.atWar.length && t.ships >= 1) ? 8 : 0);
    case 'stone':
      return (t.fireFirsts & FireFirst.Tool ? 0.1 * n : 0) + (village ? 0.1 * n : 0) + (t.site && t.site !== 'grenier' && t.site !== 'port' ? 10 : 0);
    case 'clay':
      return t.found.includes('pottery') ? (village ? 0.2 : 0.05) * n : 0;
  }
}

/** Ce qui manque le plus au tas, et à quel point (0..1) ; null s'il est assez gros. */
export function shortest(t: Tribe): { what: Material; lack: number } | null {
  let best: { what: Material; lack: number } | null = null;
  for (const what of MATERIALS) {
    const goal = wanted(t, what);
    if (goal <= 0) continue;
    const lack = 1 - t[what] / goal;
    if (lack > 0 && (!best || lack > best.lack)) best = { what, lack };
  }
  return best;
}

export const HAUL_REASONS: Record<Material, string> = {
  wood: 'rapporte du bois au camp, le tas baisse',
  stone: 'rapporte des pierres au camp, il en reste peu',
  clay: 'rapporte de l’argile, il en reste peu',
};

export function performHaul(t: Tribe, world: World): void {
  const s = shortest(t);
  if (s) haul(t, world, s.what);
}

/** Une heure à la forge ou au four : le feu mange du bois, le potier de l'argile, celui qui polit la pierre en use. */
export const potterCost: Cost = { wood: 0.01, clay: 0.02 };
export const smithCost = (metal: boolean): Cost => (metal ? { wood: 0.03 } : { stone: 0.02 });

/** Qui sait se servir de ces matériaux pense à en rapporter. */
export const hauls = (p: People, i: number) => p.kBuild[i] >= KNOWS || p.kKnap[i] >= KNOWS || p.kFeed[i] >= KNOWS || p.know.pottery[i] >= KNOWS;
