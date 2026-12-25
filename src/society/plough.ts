import { tileAt, type People, type Tribe } from '../agents/people';
import type { World } from '../world/world';

/**
 * Labourer autrement.
 *
 * Lois du monde :
 * - une terre humide est lourde : un bâton ou un araire la griffe, une **charrue** à soc de fer la retourne. Sur une terre légère et sèche,
 *   elle n'apporte presque rien (au Danemark, ce sont les pays d'argile qui se sont couverts de villes après l'an mil) ;
 * - un cheval va plus vite qu'un bœuf, à condition qu'un **collier** pose l'effort sur ses épaules et pas sur sa gorge ;
 * - semer des pois ou de l'avoine au printemps ne laisse au repos qu'**un champ sur trois** au lieu d'un sur deux. Il faut qu'il pleuve l'été.
 *
 * Tout cela ne fait que nourrir plus de monde. Les villes, les marchés et les seigneurs viennent ensuite, ou pas.
 */
export function freshPlough() {
  return {
    heavy: 0,
    summer: 0,
  };
}

const HEAVY = 0.45, OXEN = 4, HORSES = 4, COLLAR = 0.2, ROTATION = 0.25;

/** Ce que ces trois idées ajoutent au travail de la terre (voir tillage dans mind/farm.ts). */
export function ploughing(t: Tribe): number {
  const has = (s: 'plough' | 'collar' | 'rotation') => t.found.includes(s);
  return (has('plough') && t.herd >= OXEN ? HEAVY * t.heavy : 0) + (has('collar') && t.horses >= HORSES ? COLLAR : 0) + (has('rotation') ? ROTATION * t.summer : 0);
}

/** Une fois par mois : l'humidité du pays, autour du village. */
export function dailyPlough(p: People, world: World, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id * 3) % 30) continue;
    let sum = 0, n = 0;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const y = t.campY + dy;
        if (y < 0 || y >= world.height) continue;
        const i = tileAt(world, t.campX + dx, y);
        if (world.elevation[i] < 0) continue;
        sum += world.moisture[i];
        n++;
      }
    const wet = n ? sum / n : 0;
    t.heavy = Math.max(0, Math.min(1, (wet - 0.35) / 0.3));
    t.summer = Math.max(0, Math.min(1, (wet - 0.25) / 0.25));
  }
}
