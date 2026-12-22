import { FireFirst, type People, type Tribe } from '../agents/people';
import type { Chronicle } from '../events/chronicle';

/**
 * Territoires.
 * Là où les gens d'une tribu chassent et cueillent jour après jour, ils se sentent chez eux.
 * Chaque case retient quelle tribu la fréquente le plus, et à quel point (la « marque » s'efface
 * si plus personne n'y passe). Quand des étrangers y sont croisés, les habitants sont moins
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
