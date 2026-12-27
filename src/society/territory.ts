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
/** Autour de ses maisons, un village est chez lui quoi qu'il arrive. */
const HEART = 1.6;

/** La lisière : des cases à prendre, d'où sort toujours la moins coûteuse (à égalité, la première trouvée). Un tas, pour ne pas tout relire à chaque case. */
class Frontier {
  /** Ce que coûtait la dernière case prise. */
  least = 0;
  private heap: { tile: number; cost: number; rank: number }[] = [];
  private ranks = new Map<number, number>();
  private taken = new Set<number>();
  private before = (a: number, b: number) => {
    const p = this.heap[a], q = this.heap[b];
    return p.cost < q.cost || (p.cost === q.cost && p.rank < q.rank);
  };
  private swap(a: number, b: number) {
    [this.heap[a], this.heap[b]] = [this.heap[b], this.heap[a]];
  }

  add(tile: number, cost: number): void {
    const rank = this.ranks.get(tile) ?? this.ranks.size;
    this.ranks.set(tile, rank);
    let k = this.heap.push({ tile, cost, rank }) - 1;
    for (; k > 0 && this.before(k, (k - 1) >> 1); k = (k - 1) >> 1) this.swap(k, (k - 1) >> 1);
  }

  /** La case suivante, ou -1 s'il n'y en a plus. */
  take(): number {
    while (this.heap.length) {
      const { tile, cost } = this.heap[0], last = this.heap.pop()!, n = this.heap.length;
      if (n) this.heap[0] = last;
      for (let k = 0; ; ) {
        let low = k;
        for (const c of [2 * k + 1, 2 * k + 2]) if (c < n && this.before(c, low)) low = c;
        if (low === k) break;
        this.swap(k, low);
        k = low;
      }
      if (this.taken.has(tile)) continue;
      this.taken.add(tile);
      this.least = cost;
      return tile;
    }
    return -1;
  }
}

/** Un étranger qui chasse sur les terres d'un village n'en devient pas le maître. */
export function passBy(p: People, land: Territory, tribe: Tribe, tile: number, hours: number): void {
  const h = land.holder(tile);
  if (h >= 0 && h !== tribe.id && isSettled(p.tribes[h])) return;
  markLand(land, tribe.id, tile, hours);
}
const isSettled = (t: Tribe) => t.population > 0 && (t.fireFirsts & FireFirst.Village) !== 0;

/**
 * Le territoire suit la population : plus il y a de bouches, plus on va loin chercher de quoi vivre.
 * Il s'étend de proche en proche là où le terrain s'y prête : vite le long des plaines fertiles,
 * mal en montagne et dans les pays pauvres, jamais par-dessus la mer. Une terre libre se prend simplement ; celle
 * d'un voisin se dispute à la lisière, où le plus nombreux pèse davantage, mais on ne passe pas à travers son pays.
 * Seul un village en dispute un autre : une bande de passage ne lui prend rien. Quand la tribu diminue, ses terres
 * lointaines ne sont plus entretenues, et leur marque s'efface (voir dailyLand).
 */
export function growLand(p: People, land: Territory, world: World, day: number): void {
  const { width: W, height: H, elevation, plants } = world;
  const far = (t: Tribe, x: number, y: number) => {
    const dx = Math.abs(x + 0.5 - t.campX);
    return Math.hypot(Math.min(dx, W - dx), y + 0.5 - t.campY);
  };
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id) % ROUND_DAYS) continue;
    const want = landWanted(t.population), home = tileAt(world, t.campX, t.campY), settled = isSettled(t);
    const cost = new Map<number, number>([[home, 0]]), next = new Frontier();
    next.add(home, 0);
    // Les terres d'autrui ne comptent pas dans celles dont on a besoin : on en cherche d'autres ailleurs.
    for (let k = 0; k < want; ) {
      const best = next.take(), least = next.least;
      if (best < 0) break;
      const x = best % W, y = (best / W) | 0, h = land.holder(best);
      const other = h >= 0 && h !== t.id && p.tribes[h].population > 0 ? p.tribes[h] : null;
      // Bien tenu près du village, plus lâche au loin.
      const care = ROUND_DAYS * (2.4 - 1.4 * (k / want));
      if (other && best !== home) {
        const theirs = far(other, x, y);
        if (isSettled(other) && (!settled || (theirs < HEART && theirs <= far(t, x, y)))) continue;
        markLand(land, t.id, best, care * Math.min(1.4, Math.max(0.7, Math.sqrt(t.population / other.population))));
        continue;
      }
      markLand(land, t.id, best, care);
      k++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ny = y + dy, i = ny * W + ((x + dx + W) % W);
        if (ny < 0 || ny >= H || elevation[i] < 0) continue;
        const climb = Math.abs(elevation[i] - elevation[best]) / 400;
        const c = least + 1 + climb + 1.5 * (1 - plants[i] / 255);
        if (c < (cost.get(i) ?? Infinity)) cost.set(i, c), next.add(i, c);
      }
    }
  }
}

/** Ceux qui vivent dans un hameau ou une ferme tiennent la terre autour d'eux ; `force` : même chez un autre. */
export function holdLand(land: Territory, world: World, tribe: number, tile: number, force = false): void {
  const W = world.width, { owner, claim } = land;
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const y = ((tile / W) | 0) + dy, i = y * W + (((tile % W) + dx + W) % W);
    if (y < 0 || y >= world.height || world.elevation[i] < 0) continue;
    if (owner[i] !== tribe && !force && land.holder(i) >= 0) continue;
    const mine = owner[i] === tribe ? claim[i] : 0;
    owner[i] = tribe;
    claim[i] = Math.max(mine, dx || dy ? 0.4 : 0.7);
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
