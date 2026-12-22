import { FireFirst, tileAt, type People, type Tribe } from '../agents/people';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';

/**
 * Territoires.
 * Là où les gens d'une tribu chassent et cueillent jour après jour, ils se sentent chez eux.
 * Chaque case retient quelle tribu la fréquente le plus, et à quel point (la « marque » s'efface
 * si plus personne n'y passe). L'étendue du pays suit aussi le nombre d'habitants (voir growLand). Quand des étrangers y sont croisés, les habitants sont moins
 * accueillants, surtout entre tribus qui ne s'aiment pas, et une tribu évite de s'installer chez une autre.
 */
export class Territory {
  /** Tribu qui fréquente le plus chaque case (-1 : personne). */
  readonly owner: Int16Array;
  /** Force de la marque (0..1). */
  readonly claim: Float32Array;

  constructor(n: number) {
    this.owner = new Int16Array(n).fill(-1);
    this.claim = new Float32Array(n);
  }

  /** La tribu qui tient vraiment cette case (marque assez forte), ou -1. */
  holder(tile: number): number {
    return this.claim[tile] > 0.25 ? this.owner[tile] : -1;
  }
}

/** Chaque heure : quelqu'un qui passe sur une case la marque pour sa tribu (ou efface celle d'une autre). */
export function markLand(land: Territory, tribe: number, tile: number, hours = 1): void {
  const mark = 0.003 * hours;
  const o = land.owner[tile];
  if (o === tribe) land.claim[tile] = Math.min(1, land.claim[tile] + mark);
  else if (o < 0 || land.claim[tile] <= mark) {
    land.owner[tile] = tribe;
    land.claim[tile] = mark;
  } else land.claim[tile] -= mark;
}

/** Une fois par jour : les marques s'effacent peu à peu ; la chronique note les premiers territoires. */
export function dailyLand(p: People, land: Territory, chronicle: Chronicle, tick: number): void {
  const size = new Map<number, number>();
  const { owner, claim } = land;
  for (let t = 0; t < owner.length; t++) {
    if (owner[t] < 0) continue;
    claim[t] *= 0.9985; // on se souvient longtemps des pays où l’on a vécu (moitié en ~1 an et demi)
    if (claim[t] < 0.002) {
      owner[t] = -1;
      claim[t] = 0;
    } else if (claim[t] > 0.25) size.set(owner[t], (size.get(owner[t]) ?? 0) + 1);
  }
  for (const tribe of p.tribes) {
    tribe.land = size.get(tribe.id) ?? 0;
    if (tribe.population > 0 && tribe.land >= 10 && !(tribe.fireFirsts & FireFirst.Land)) {
      tribe.fireFirsts |= FireFirst.Land;
      chronicle.add(tick, `La tribu ${tribe.name} considère désormais le pays autour de son camp comme le sien (${tribe.land} cases).`, tribe.id);
    }
  }
}

/** Cases qu'une tribu occupe pour vivre : quelques-unes pour une poignée de gens, bien plus pour une cité. */
export const landWanted = (population: number) => Math.round(3 + 0.32 * population);
/** On fait le tour de ses terres tous les dix jours. */
const ROUND_DAYS = 10;

/**
 * Le territoire suit la population : plus il y a de bouches, plus on va loin chercher de quoi vivre.
 * Il s'étend de proche en proche là où le terrain s'y prête : vite le long des plaines fertiles,
 * mal en montagne et dans les pays pauvres, jamais par-dessus la mer. Près d'un voisin, chacun tire de son côté :
 * la frontière s'établit là où les deux sont aussi présents. Quand la tribu diminue, ses terres
 * lointaines ne sont plus entretenues, et leur marque s'efface (voir dailyLand).
 */
export function growLand(p: People, land: Territory, world: World, day: number): void {
  const { width: W, height: H, elevation, plants } = world;
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id) % ROUND_DAYS) continue;
    const want = landWanted(t.population), home = tileAt(world, t.campX, t.campY);
    const cost = new Map<number, number>([[home, 0]]), done = new Set<number>();
    for (let k = 0; k < want; k++) {
      let best = -1, least = Infinity;
      for (const [i, c] of cost) if (c < least && !done.has(i)) (best = i), (least = c);
      if (best < 0) break;
      done.add(best);
      // Bien tenu près du village, plus lâche au loin.
      markLand(land, t.id, best, ROUND_DAYS * (2.4 - 1.4 * (k / want)));
      const x = best % W, y = (best / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ny = y + dy, i = ny * W + ((x + dx + W) % W);
        if (ny < 0 || ny >= H || elevation[i] < 0) continue;
        const climb = Math.abs(elevation[i] - elevation[best]) / 400, h = land.holder(i);
        const c = least + 1 + climb + 1.5 * (1 - plants[i] / 255) + (h >= 0 && h !== t.id ? 3 : 0);
        if (c < (cost.get(i) ?? Infinity)) cost.set(i, c);
      }
    }
  }
}

/**
 * Croiser un étranger chez soi : la rencontre est plus tendue, sauf entre amis.
 * Renvoie la tribu qui est chez elle (ou null) et la gêne ressentie (0..1).
 */
export function trespass(land: Territory | null, tile: number, A: Tribe, B: Tribe, relation: number): [Tribe | null, number] {
  if (!land) return [null, 0];
  const h = land.holder(tile);
  const home = h === A.id ? A : h === B.id ? B : null;
  if (!home || relation > 0.2) return [home, 0];
  return [home, land.claim[tile] * (1 - Math.max(0, relation) * 5)];
}

/** Pour déplacer un camp : une case tenue par une autre tribu (pas amie) ne tente pas. */
export function foreignLand(land: Territory | null, tribe: Tribe, tile: number): boolean {
  if (!land) return false;
  const h = land.holder(tile);
  return h >= 0 && h !== tribe.id && (tribe.relations[h] ?? 0) < 0.4;
}

/** Ce que l'affichage reçoit : la tribu qui tient chaque case (-1 : personne). */
/** Le pays parcouru, même rarement (chasses lointaines, cueillette) : plus large que les terres tenues. */
export function packRange(land: Territory): Int16Array {
  const out = new Int16Array(land.owner.length);
  for (let t = 0; t < out.length; t++) out[t] = land.claim[t] > 0.02 ? land.owner[t] : -1;
  return out;
}

export function packLand(land: Territory): Int16Array {
  const out = new Int16Array(land.owner.length);
  for (let t = 0; t < out.length; t++) out[t] = land.claim[t] > 0.25 ? land.owner[t] : -1;
  return out;
}
