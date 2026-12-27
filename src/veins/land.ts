import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { useOf } from '../modern/state';
import { sails } from '../society/seafaring';
import { landPath } from '../world/paths';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { PLACES, RESERVE, VEINS, VEIN_KINDS, type VeinKind, type VeinSize } from './kinds';
import type { Vein } from './state';

/**
 * Où dorment les grands gisements, et qui peut y aller.
 *
 * Chaque pays habité en cache quelques-uns, jamais tous : ce qui manque ici existe ailleurs, et il faudra bien aller le chercher.
 * Les autres sont posés au hasard sur la planète, là où la roche s'y prête, et attendent parfois deux cents ans qu'un navire passe.
 */
/** Deux camps plus proches que cela sont du même pays ; et combien de pays au plus. */
const COUNTRY = 24, COUNTRIES = 16;
/** Chance qu'une ressource existe dans un pays donné. */
const LOCAL = 0.72;
/** Aux premiers âges on ne se sert que de deux ou trois pierres : il y en a un peu partout. */
const FEW = 3;
const GAP = 3;

/** Pose les gisements d'une planète. (Les lieux ne changent plus ensuite.) */
export function sow(p: People, world: World, rng: Rng): void {
  settleCountries(p, world, rng);
  for (const kind of VEIN_KINDS) for (let n = 0; n < VEINS[kind].wild; n++) place(p, world, rng, kind, () => [rng.next() * world.width, world.height * (0.08 + 0.84 * rng.next())], 60);
}

/** Les peuples bougent : quand l'un d'eux s'installe dans un pays où personne ne vivait, ce pays-là cache aussi les siens. */
export function settleCountries(p: People, world: World, rng: Rng): void {
  const done = p.lodes.countries, W = world.width, near = (t: Tribe) => done.some(([x, y]) => dist(x, y, t.campX, t.campY, W) < COUNTRY);
  for (const t of p.tribes.filter((o) => o.population > 0 && !near(o)).sort((a, b) => b.population - a.population || a.id - b.id)) {
    if (done.length >= COUNTRIES) return;
    if (near(t)) continue;
    done.push([t.campX, t.campY]);
    const folk = p.tribes.filter((o) => o.population > 0 && dist(o.campX, o.campY, t.campX, t.campY, W) < COUNTRY), used = VEIN_KINDS.filter((k) => folk.some((o) => VEINS[k].use(o) > 0.05));
    for (const kind of VEIN_KINDS)
      for (let n = used.length <= FEW && used.includes(kind) ? 3 : rng.chance(LOCAL) ? (folk.length > 6 && rng.chance(0.5) ? 2 : 1) : 0; n > 0; n--) {
        const o = folk[rng.int(folk.length)];
        place(p, world, rng, kind, () => { const a = rng.next() * Math.PI * 2, r = 3.5 + rng.next() * 8.5; return [o.campX + Math.cos(a) * r, o.campY + Math.sin(a) * r]; }, 70);
      }
  }
}

const ENDS = ['d’en haut', 'd’en bas', 'du bout', 'du levant', 'du couchant', 'des Loups', 'des Brumes', 'de l’Ours', 'aux Corbeaux', 'du Vieux', 'du Passeur'];
export function nameFor(p: People, rng: Rng, kind: VeinKind): string {
  const used = new Set(p.lodes.list.map((v) => v.name)), free = PLACES[kind].filter((n) => !used.has(n));
  if (free.length) return free[rng.int(free.length)];
  // Tous pris : un deuxième Ravin rouge, mais celui des Loups. (Seulement les noms courts : « le Trou du blaireau du couchant » ne se dit pas.)
  const more = PLACES[kind].filter((n) => !/ (de|du|des|au|aux|qui|sans) | d’| qu’/.test(n)).flatMap((n) => ENDS.map((end) => `${n} ${end}`)).filter((n) => !used.has(n));
  if (more.length) return more[rng.int(more.length)];
  return `${PLACES[kind][0]} ${p.lodes.list.length}`;
}

/** Le meilleur de quelques terrains tirés au sort. */
function place(p: People, world: World, rng: Rng, kind: VeinKind, pick: () => [number, number], tries: number): void {
  const W = world.width, H = world.height, list = p.lodes.list, waters = waterways(world);
  let best = -1, top = 0.22;
  for (let k = 0; k < tries; k++) {
    const [px, py] = pick(), y = Math.floor(py), x = ((Math.floor(px) % W) + W) % W;
    if (y < 3 || y > H - 4) continue;
    const i = y * W + x;
    if (world.elevation[i] < 0) continue;
    const s = VEINS[kind].ground(world, i) * (0.75 + 0.25 * rng.next());
    if (s <= top || !waters.campSpot(i) || list.some((v) => dist(v.x, v.y, x + 0.5, y + 0.5, W) < GAP)) continue;
    if (p.tribes.some((t) => t.population > 0 && dist(t.campX, t.campY, x + 0.5, y + 0.5, W) < t.reach + 1.8)) continue;
    (top = s), (best = i);
  }
  if (best < 0) return;
  const r = rng.next(), size: VeinSize = r < 0.45 ? 1 : r < 0.85 ? 2 : 3, [x, y] = waters.campSpot(best)!, full = Math.round(RESERVE[size] * (0.8 + 0.4 * rng.next()));
  list.push({ kind, size, name: nameFor(p, rng, kind), tile: best, x, y, shore: shoreOf(world, best), left: full, full, found: -1, known: [], rush: -1e9, owner: -1, since: 0, hands: 0, wall: 0, dug: 0, lord: -1, share: 0, fought: -1e9, cut: 0, told: 0, past: [] });
}

/** La mer à moins de cinq cases, de proche en proche. */
function shoreOf(world: World, tile: number): number {
  const W = world.width, x0 = tile % W, y0 = (tile / W) | 0;
  if (world.coastDistance[tile] > 5) return -1;
  let best = -1, near = 6;
  for (let dy = -5; dy <= 5; dy++)
    for (let dx = -5; dx <= 5; dx++) {
      const y = y0 + dy, d = Math.hypot(dx, dy);
      if (y < 0 || y >= world.height || d >= near) continue;
      const i = y * W + ((x0 + dx + W) % W);
      if (world.elevation[i] < 0) (near = d), (best = i);
    }
  return best;
}

/** Jusqu'où l'on envoie des gens par la terre, et par la mer, en cases. */
export function reachOf(t: Tribe): { land: number; sea: number } {
  const has = (s: Tribe['found'][number]) => t.found.includes(s);
  const land = 11 + (has('horse') ? 3 : 0) + (has('wheel') ? 2 : 0) + (t.city ? 3 : 0) + (t.modern.open ? 10 * useOf(t, 'locomotive') + 16 * useOf(t, 'automobile') : 0);
  const sea = !sails(t) ? 0 : (has('caravel') ? 80 : has('sail') ? 34 : 14) + (t.modern.open ? 160 * useOf(t, 'bateauvapeur') : 0);
  return { land, sea };
}

/** De quelle planète parle-t-on, quand on n'a que ses habitants sous la main (à la signature d'une paix). */
const worlds = new WeakMap<People, World>();
export const knowWorld = (p: People, world: World) => void worlds.set(p, world);
export const worldOf = (p: People) => worlds.get(p);

const roads = new WeakMap<World, Map<string, [number, number][]>>();
/** Le chemin par la terre du village au gisement ([] : on n'y va pas à pied). */
export function roadTo(world: World, t: Pick<Tribe, 'campX' | 'campY'>, v: Pick<Vein, 'x' | 'y' | 'tile'>): [number, number][] {
  let seen = roads.get(world);
  if (!seen) roads.set(world, (seen = new Map()));
  const key = `${Math.floor(t.campX)},${Math.floor(t.campY)},${v.tile}`;
  let road = seen.get(key);
  if (!road) {
    if (seen.size > 3000) seen.clear();
    seen.set(key, (road = landPath(world, t.campX, t.campY, v.x, v.y)));
  }
  return road;
}
export const lengthOf = (road: [number, number][]) => road.reduce((s, q, k) => (k ? s + Math.hypot(q[0] - road[k - 1][0], q[1] - road[k - 1][1]) : 0), 0);

/** Combien de cases, ressenties, pour y aller (Infinity : hors de portée). */
export function wayToVein(p: People, world: World, t: Tribe, v: Vein, reach = reachOf(t)): number {
  const far = dist(t.campX, t.campY, v.x, v.y, world.width);
  if (far <= reach.land) {
    const long = lengthOf(roadTo(world, t, v));
    if (long > 0 && long <= 1.7 * reach.land) return long;
  }
  if (reach.sea && v.shore >= 0 && p.sea && t.harbour >= 0) {
    const d = p.sea.distance(t.harbour, v.shore, t.found.includes('caravel') ? 'haute' : t.found.includes('sail'));
    if (d <= reach.sea) return 2 + 0.25 * d;
  }
  return Infinity;
}
