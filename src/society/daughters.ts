import { Action, FireFirst, dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew, chain } from '../events/news';
import { jobNames } from '../modern/oldjobs';
import { bygone } from '../modern/state';
import { tellOnce } from '../veins/state';
import { landPath } from '../world/paths';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { moveTo } from './bondage';
import { isVillage } from './cohesion';
import { atWar, remember } from './diplomacy';
import { landAt } from './exchange';
import { foundAcross } from './family';
import { isKin } from './lords';
import { honor } from './prestige';
import { RATION } from './ration';
import { JOB_NAMES, JOBS_TOLD, Job, TOLD_GRANARY } from './trades';
import { families } from './voyages';
import { heeds } from './wishes';

/**
 * Les cités filles.
 *
 * Une ville grandit, ses rues se serrent, et la bonne terre est vide à vingt jours de marche. Les Grecs d'Asie Mineure tiraient au sort ceux
 * qui partiraient ; au Moyen Âge, un seigneur traçait une place et quatre rues dans un bois, et promettait dix ans sans impôt.
 *
 * Lois du monde :
 * - personne n'est chassé. Quelqu'un en a envie (un cadet sans héritage, un mécontent, une rêveuse), et des familles suivent ;
 * - on part avec du grain, des bêtes, des graines et des braises du foyer commun. On marche le jour, on dort la nuit ; ou l'on prend la mer ;
 * - une cité fille est **libre** dès le premier soir. Elle aime sa mère, elle en parle la langue, et ne lui doit rien ;
 * - pendant quinze ans, d'autres la rejoignent, de sa mère et des villes où l'on est trop serré : on y donne de la terre ;
 * - ses petits-enfants n'auront jamais vu la vieille ville. Un jour, elles seront deux grandes villes, et une seule rivière.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** Une ville ne se partage pas tous les ans. */
const REST = 12 * YEAR;
/** Combien de temps on vient encore la rejoindre, et jusqu'à quelle taille on y donne de la terre. */
const CRADLE = 15 * YEAR, GROWN = 420;
/** En cases par jour : à pied derrière des bœufs, puis en mer, jour et nuit. */
const WALK = 0.8, SAIL = 1.3;
/** Les heures où l'on marche. */
const DAWN = 6, DUSK = 20;
/** La place qu'il faut entre deux villes. */
const ROOM = 7;
/** Jusqu'où l'on va, par terre et par mer, en cases. */
const LAND = 38, SEA = 90;
/** Au-delà de tant de villages, il n'y a plus de terre « à personne ». */
const MANY = 60;

export type Why = 'place' | 'cadet' | 'colère' | 'horizon' | 'plan';
export interface Convoy {
  id: number;
  goal: 'fonder' | 'rejoindre';
  why: Why;
  lead: number;
  folk: number[];
  /** Combien ils étaient au départ. */
  size: number;
  /** Chemin : x, y, et 1 quand on arrive à ce point par la mer (les abscisses dépassent le bord de la carte). */
  path: [number, number, number][];
  /** Où l'on dort au soir de chaque jour : près du chemin, mais au sec. */
  beds: [number, number][];
  left: number;
  /** Chez qui l'on va (-1 : chez personne). */
  to: number;
  grain: number;
  herd: number;
  told: number;
}
export const freshDaughters = () => ({
  convoys: [] as Convoy[],
  daughterAt: -1e9,
  /** Sa jeunesse : on vient encore la rejoindre jusqu'à ce jour (-1 : elle n'est la fille de personne, ou elle est grande). */
  cradle: -1,
});

const the = (t: Tribe) => `la tribu ${t.name}`;
const him = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);
const live = (p: People) => p.tribes.filter((t) => t.population > 0);
export const inConvoy = (t: Tribe, i: number) => t.convoys.some((c) => c.folk.includes(i));

// --- La route ---

/** À quel moment du voyage on passe à chaque point, en jours de route. */
const clocks = new WeakMap<Convoy['path'], number[]>();
function clockOf(path: Convoy['path']): number[] {
  let c = clocks.get(path);
  if (!c) {
    c = [0];
    for (let k = 1; k < path.length; k++) c.push(c[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]) / (path[k][2] ? SAIL : WALK));
    clocks.set(path, c);
  }
  return c;
}
export const daysOf = (path: Convoy['path']) => clockOf(path)[path.length - 1] ?? 0;
interface Spot { x: number; y: number; dx: number; dy: number; sea: boolean; }
function pointAt(path: Convoy['path'], days: number): Spot {
  const c = clockOf(path), last = c.length - 1;
  let k = 1;
  while (k < last && c[k] < days) k++;
  const [ax, ay] = path[k - 1], [bx, by, sea] = path[k], f = Math.max(0, Math.min(1, (days - c[k - 1]) / (c[k] - c[k - 1] || 1))), len = Math.hypot(bx - ax, by - ay) || 1;
  return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f, dx: (bx - ax) / len, dy: (by - ay) / len, sea: !!sea };
}
/** Les jours de route déjà faits : en mer, on avance aussi la nuit. */
function wentBy(c: Convoy, tick: number): number {
  const whole = Math.max(0, Math.floor(tick / TICKS_PER_DAY) - Math.floor(c.left / TICKS_PER_DAY)), hour = tick % TICKS_PER_DAY;
  return pointAt(c.path, whole).sea ? whole + hour / TICKS_PER_DAY : whole + Math.max(0, Math.min(1, (hour - DAWN) / (DUSK - DAWN)));
}

/** La place que prend un camp de tant de personnes, charrettes comprises. */
const ringOf = (folk: number) => 0.1 + 0.021 * Math.sqrt(folk);
/** Où passer la nuit : au bord du chemin si l'on y est au sec, sinon un peu plus haut. */
function bedsOf(world: World, path: Convoy['path'], folk: number): Convoy['beds'] {
  const water = waterways(world), W = world.width, r = ringOf(folk) + 0.05, dry = (x: number, y: number) => !water.afloat(((x % W) + W) % W, y, r);
  return Array.from({ length: Math.ceil(daysOf(path)) + 1 }, (_, n) => {
    const { x, y, sea } = pointAt(path, n);
    if (sea || dry(x, y)) return [x, y];
    for (let k = 1; k <= 48; k++) {
      const a = k * 2.4, d = 0.16 * Math.sqrt(k);
      if (dry(x + Math.cos(a) * d, y + Math.sin(a) * d)) return [x + Math.cos(a) * d, y + Math.sin(a) * d];
    }
    return [x, y];
  });
}
/** Où ils dorment ce soir, s'ils dorment à terre. */
function campOf(c: Convoy, tick: number): [number, number] | null {
  const hour = tick % TICKS_PER_DAY, went = wentBy(c, tick);
  return (hour >= DAWN && hour < DUSK) || pointAt(c.path, went).sea ? null : c.beds[Math.min(Math.round(went), c.beds.length - 1)];
}

/** Sont-ils en mer ? On voit alors leur navire, pas eux. */
export const sailing = (c: Convoy, tick: number) => pointAt(c.path, wentBy(c, tick)).sea;

/** Le chemin jusqu'à cet endroit : à pied si l'on peut, par la mer si c'est bien plus court ou s'il n'y a pas d'autre moyen. */
export function wayThere(p: People, t: Tribe, world: World, x: number, y: number): Convoy['path'] {
  const foot: Convoy['path'] = landAt(world, t.campX, t.campY) === landAt(world, x, y) && dist(t.campX, t.campY, x, y, world.width) < 1.4 * LAND
    ? landPath(world, t.campX, t.campY, x, y).map(([a, b]) => [a, b, 0]) : [];
  const berth = p.sea && t.harbour >= 0 && t.ships >= 2 ? p.sea.harbour(x, y) : -1;
  if (berth < 0) return foot;
  const rig = t.found.includes('caravel') ? 'haute' as const : t.found.includes('sail');
  if (!(p.sea!.distance(t.harbour, berth, rig) < Infinity)) return foot;
  const lane = p.sea!.path(t.harbour, berth, rig);
  if (lane.length < 2) return foot;
  const W = world.width, out: Convoy['path'] = [[lane[0][0] + near(t.campX - lane[0][0], W), t.campY, 0]];
  lane.forEach(([a, b], k) => out.push([a, b, k ? 1 : 0]));
  const [ex] = lane[lane.length - 1];
  out.push([ex + near(x - ex, W), y, 0]);
  return foot.length > 1 && daysOf(foot) <= 1.4 * daysOf(out) ? foot : out;
}
const near = (dx: number, W: number) => dx - Math.round(dx / W) * W;

// --- Où aller ---

/** Une terre bonne, vide, et assez loin pour y être chez soi. */
export function siteFor(p: People, t: Tribe, world: World, rng: Rng): Convoy['path'] | null {
  const W = world.width, H = world.height, water = waterways(world), here = landAt(world, t.campX, t.campY), others = live(p);
  // Là où quelqu'un va déjà, il y aura bientôt quelqu'un.
  const taken = others.flatMap((o) => o.convoys.filter((c) => c.goal === 'fonder').map((c) => c.path[c.path.length - 1]));
  const spots: { x: number; y: number; score: number }[] = [], lived = new Set(others.map((o) => landAt(world, o.campX, o.campY)));
  const look = (j: number, far: number) => {
    if (world.plants[j] < 85 || world.freshwater[j] < 45) return;
    const at = water.campSpot(j);
    if (!at) return;
    const [x, y] = at;
    let gap = Infinity;
    for (const o of others) gap = Math.min(gap, dist(o.campX, o.campY, x, y, W) - (o === t ? 3 : 0));
    for (const [cx, cy] of taken) gap = Math.min(gap, dist(cx, cy, x, y, W));
    if (gap < ROOM) return;
    const lode = p.lodes.list.some((v) => v.found >= 0 && v.owner < 0 && v.left > 0 && dist(v.x, v.y, x, y, W) < 5);
    spots.push({ x, y, score: 0.5 * world.plants[j] + 0.3 * world.game[j] + 3.5 * Math.min(18, gap) + (p.sea && p.sea.harbour(x, y) >= 0 ? 35 : 0) + (landAt(world, x, y) === here ? 0 : lived.has(landAt(world, x, y)) ? 20 : 45) + (lode ? 45 : 0) - 0.9 * far + 25 * rng.next() });
  };
  for (let k = 0; k < 160; k++) {
    const a = rng.next() * Math.PI * 2, r = 9 + rng.next() * (LAND - 9), x = t.campX + Math.cos(a) * r, y = Math.floor(t.campY + Math.sin(a) * r);
    if (y < 0 || y >= H) continue;
    const j = y * W + (((Math.floor(x) % W) + W) % W);
    if (world.elevation[j] >= 0 && landAt(world, x, y) === here) look(j, r);
  }
  if (p.sea && t.harbour >= 0 && t.ships >= 2) {
    const sail = t.found.includes('sail'), shores = p.sea.landings(t.harbour, sail);
    for (let k = 0; k < 100 && shores.length; k++) {
      const at = shores[rng.int(shores.length)], beside = p.sea.landBeside(at);
      const far = p.sea.distance(t.harbour, at, sail);
      if (beside.length && far <= SEA) look(beside[rng.int(beside.length)], 0.6 * far);
    }
    // Et, de l'autre côté de l'océan, les baies où ses marins ont déjà mouillé (voir voyages.ts) : là-bas, tout est à prendre.
    if (t.found.includes('caravel'))
      for (const h of t.havens)
        for (let k = 0; k < 12; k++) {
          const x = Math.floor(h.x + (rng.next() - 0.5) * 14), y = Math.floor(h.y + (rng.next() - 0.5) * 14);
          if (y < 0 || y >= H) continue;
          const j = y * W + ((x % W) + W) % W;
          if (world.elevation[j] >= 0 && p.sea.harbour(x + 0.5, y + 0.5) >= 0) look(j, 12);
        }
  }
  spots.sort((a, b) => b.score - a.score);
  for (const s of spots.slice(0, 5)) {
    const path = wayThere(p, t, world, s.x, s.y);
    if (path.length > 1) return path;
  }
  return null;
}

// --- Une fois par jour ---

export function dailyDaughters(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) {
      if (t.convoys.length) t.convoys = [];
      continue;
    }
    if (t.convoys.length) t.convoys = t.convoys.filter((c) => march(p, t, c, world, rng, chronicle, tick));
    if (t.cradle >= 0 && Math.floor((tick - (t.cradle - CRADLE)) / TICKS_PER_DAY) === 360) firstYear(p, t, chronicle, tick);
    if ((day + t.id * 17) % 30) continue;
    if (t.cradle >= 0) welcome(p, t, world, rng, tick);
    leave(p, t, world, rng, chronicle, tick);
    outgrow(p, t, chronicle, tick);
  }
}

/** Un an après le premier feu, on compte : tout ce que l'on a refait, d'un coup, au lieu d'une ligne par métier. */
function firstYear(p: People, d: Tribe, chronicle: Chronicle, tick: number): void {
  const t = p.tribes[d.metropolis];
  if (!t || d.population < 12) return;
  const folk = (p.members[d.id] ?? []).filter((i) => p.alive[i]), born = folk.filter((i) => p.age[i] < 1).length, n = d.population;
  const crafts = new Map<Job, string>(), apart = [Job.None, Job.Guard, Job.Soldier, Job.Knight, Job.Monk, Job.Worker];
  for (const i of folk) {
    const job = p.job[i] as Job;
    if (apart.includes(job) || crafts.has(job)) continue;
    const [m, f] = jobNames(job, d.age) ?? JOB_NAMES[job];
    crafts.set(job, p.sex[i] ? `un ${m}` : `une ${f}`);
  }
  const has = [...crafts.values()].slice(0, 4);
  if (d.granary >= 1) has.push('un grenier');
  const all = has.length ? chain(has, 'et') : 'des bras et de la patience', cradles = born > 1 ? `${born} berceaux` : born ? 'un berceau' : 'pas encore de berceau';
  chronicle.add(tick, anew(p, 'premier-an', [
    `Un an a passé depuis le premier feu. Chez la tribu ${d.name}, on compte : ${n} personnes, ${cradles}, ${all}. Personne n’a rien inventé. On a tout refait comme chez la tribu ${t.name}, en plus petit, et avec la porte de l’autre côté.`,
    `Premier anniversaire de la tribu ${d.name}. ${n} personnes, ${cradles}, ${all}. Le soir, quand quelqu’un dit « chez nous », il faut maintenant lui demander où.`,
    `Chez la tribu ${d.name}, on a planté un arbre le premier jour. Un an a passé, il arrive au genou. Autour, il y a ${n} personnes, ${cradles}, ${all}. On a cessé de dire « là-bas » en parlant d’ici.`,
    `Un an a passé, et une lettre part chez la tribu ${t.name} : « Nous sommes ${n}. Nous avons ${all}. Envoyez des clous, et surtout ne vous inquiétez pas. » Il a fallu trois jours pour se mettre d’accord sur la dernière phrase.`,
  ]), d.id);
}

/** Le jour où la fille est plus grande que sa mère, on ne la regarde plus de la même façon. */
function outgrow(p: People, d: Tribe, chronicle: Chronicle, tick: number): void {
  const t = d.metropolis >= 0 ? p.tribes[d.metropolis] : null;
  if (!t || t.population <= 0 || d.population < 200 || d.population < 1.05 * t.population || !tellOnce(d, 'aînée', tick, 1000)) return;
  if (t.relations[d.id] !== undefined) t.relations[d.id] = Math.max(-1, t.relations[d.id] - 0.15);
  chronicle.add(tick, anew(p, 'fille-aînée', [
    `La tribu ${d.name} compte ${d.population} habitants, ${the(t)} ${t.population}. Une mère est fière de cela, en public. La lettre de félicitations a mis trois mois à partir.`,
    `On demande son chemin pour « la grande ville ». Il y a vingt ans, on indiquait ${the(t)} ; aujourd’hui, on indique la tribu ${d.name}, sa cité fille. Personne n’a rien annoncé, les voyageurs ont décidé seuls.`,
    `La tribu ${d.name} invite ${the(t)}, sa cité mère, à la fête de sa fondation. On y offre des braises, comme autrefois, mais dans l’autre sens : la fille est maintenant la plus grande des deux.`,
  ]), d.id);
}

/** Ce qui pèse à cette ville : la place, la colère, ou rien, et l'on part quand même. */
export function pressure(t: Tribe): number {
  return 1 + 4 * Math.max(0, t.population / Math.max(1, t.capacity) - 0.75) + 2 * Math.max(0, t.grudge - 0.2);
}

function leave(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const L = leaderOf(p, t);
  if (L < 0 || t.population < 220 || t.age < 6 || !isVillage(t) || t.overlord >= 0 || t.convoys.length || t.atWar.length || t.besieged >= 0 || t.pest || t.plague || t.scourge > 0 || t.cradle >= 0 || t.grain < 8 * RATION * 30 * 0.2 * t.population) return;
  if (tick - t.daughterAt < REST / Math.min(2, pressure(t))) return;
  if (!rng.chance(0.014 * pressure(t) * (0.6 + p.curiosity[L]) * (heeds(p, t, 'grandir') ? 4 : 1)) || live(p).filter(isVillage).length >= MANY) return;
  const path = siteFor(p, t, world, rng);
  if (!path) return;
  const folk = families(p, t, Math.round(Math.max(34, Math.min(80, 0.09 * t.population))));
  if (folk.length < 24) return;
  const grown = folk.filter((i) => p.age[i] >= 18), nerve = (i: number) => p.drive[i] + 0.7 * p.curiosity[i] - 0.4 * p.caution[i] + 0.3 * p.prestige[i] + (isKin(p, i, L) ? 0.5 : 0);
  if (!grown.length) return;
  const lead = grown.reduce((a, b) => (nerve(b) > nerve(a) ? b : a));
  const why: Why = bygone(t) ? 'plan' : t.grudge > 0.3 ? 'colère' : isKin(p, lead, L) ? 'cadet' : t.population > 0.85 * t.capacity ? 'place' : 'horizon';
  const c = setOut(p, t, folk, lead, 'fonder', why, path, -1, world, tick);
  t.daughterAt = tick;
  if (path.some((q) => q[2])) t.ships = Math.max(0, t.ships - 1);
  chronicle.add(tick, `${goodbye(p, t, c)} ${path.some((q) => q[2]) ? `Des navires les attendent au port. Il faudra ${Math.round(daysOf(path))} jours, et sur l’autre rive il n’y a personne` : `Il y a ${Math.round(daysOf(path))} jours de route, et au bout, personne`}.`, t.id);
}

function setOut(p: People, t: Tribe, folk: number[], lead: number, goal: Convoy['goal'], why: Why, path: Convoy['path'], to: number, world: World, tick: number): Convoy {
  // De quoi manger en route, puis de quoi semer et tenir jusqu'à la moisson ; jamais plus d'un cinquième du grenier.
  const grain = Math.min(0.2 * t.grain, folk.length * RATION * (daysOf(path) + (goal === 'fonder' ? 300 : 40))), herd = goal === 'fonder' ? Math.floor(Math.min(12, 0.15 * t.herd)) : 0;
  t.grain -= grain;
  t.reserved = Math.min(t.reserved, t.grain);
  t.herd -= herd;
  for (const i of folk) (p.job[i] = 0), (p.post[i] = -1);
  const c: Convoy = { id: p.nextArmy++, goal, why, lead, folk, size: folk.length, path, beds: bedsOf(world, path, folk.length), left: tick, to, grain: Math.max(0, grain - folk.length * RATION * daysOf(path)), herd, told: 0 };
  t.convoys.push(c);
  return c;
}

/** Vrai tant qu'ils sont en route. */
function march(p: People, t: Tribe, c: Convoy, world: World, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  c.folk = c.folk.filter((i) => p.alive[i] && p.tribe[i] === t.id && p.army[i] < 0);
  const gone = wentBy(c, tick);
  if (c.folk.length < 5) {
    // Trop peu pour continuer : ils rentrent sur les chariots des autres.
    for (const i of c.folk) (p.x[i] = p.targetX[i] = t.campX), (p.y[i] = p.targetY[i] = t.campY);
    return false;
  }
  if (!c.folk.includes(c.lead)) c.lead = c.folk.reduce((a, b) => (p.age[b] >= 18 && p.drive[b] + p.curiosity[b] > (p.age[a] >= 18 ? p.drive[a] + p.curiosity[a] : -1) ? b : a));
  if (gone < daysOf(c.path)) {
    if (!c.told && gone > 4 && rng.chance(0.03)) trouble(p, t, c, pointAt(c.path, gone).sea, chronicle, tick);
    return true;
  }
  const [ex, y] = c.path[c.path.length - 1], W = world.width, x = ((ex % W) + W) % W;
  if (c.goal === 'rejoindre') {
    const T = p.tribes[c.to], ok = T.population > 0 && !atWar(t, T);
    if (ok) join(p, t, T, c, chronicle, tick);
    else for (const i of c.folk) (p.x[i] = p.targetX[i] = t.campX), (p.y[i] = p.targetY[i] = t.campY);
    return false;
  }
  const there = live(p).filter((o) => o !== t).reduce<Tribe | null>((b, o) => (!b || dist(o.campX, o.campY, x, y, W) < dist(b.campX, b.campY, x, y, W) ? o : b), null);
  if (there && dist(there.campX, there.campY, x, y, W) < 3.5) {
    chronicle.add(tick, `La terre n’était à personne quand on l’a vue. Depuis, ${the(there)} y a planté ses choux. ${p.names[c.lead]} regarde les siens, puis les choux, et demande s’il reste une place à table : ${c.folk.length} personnes de ${the(t)} s’installent là.`, there.id);
    for (const i of c.folk) if (p.tribe[i] === t.id) moveTo(p, i, there);
    there.grain += c.grain;
    there.herd += c.herd;
    return false;
  }
  found(p, t, c, world, x, y, rng, chronicle, tick);
  return false;
}

/** Un voyage sans ennuis ne se raconte pas. */
function trouble(p: People, t: Tribe, c: Convoy, sea: boolean, chronicle: Chronicle, tick: number): void {
  c.told = 1;
  c.grain *= 0.8;
  const who = p.names[c.lead];
  chronicle.add(tick, sea
    ? anew(p, 'convoi-mer', [
      `Trois jours de vent contraire. Ceux qui ont quitté ${the(t)} derrière ${who} jettent par-dessus bord une armoire, une enclume et un cinquième du grain. On garde les poules, à cause des enfants.`,
      `Une vague plus haute que les autres entre dans la cale. Le convoi parti de ${the(t)} arrivera avec du grain mouillé, et ${who} apprend à tout le monde à faire de la bière.`,
      `On n’a pas vu la terre depuis neuf jours, et une chèvre a mangé la carte. ${who}, qui mène ceux de ${the(t)}, dit que cela ne change rien. On rationne le grain quand même.`,
    ])
    : anew(p, 'convoi-gue', [
      `Au gué, une charrette du convoi de ${who} part avec le courant, et le grain avec elle. On repêche la vache, qui n’a pas l’air surprise.`,
      `Un essieu casse, puis un autre. ${who} fait brûler la charrette pour cuire la soupe, et ceux de ${the(t)} portent le reste sur le dos.`,
      `Une nuit, des loups tournent autour du convoi de ${who}. Au matin il manque deux chèvres et un sac, que les loups n’ont sûrement pas pris.`,
      `Le convoi de ${who} suit la rivière pendant trois jours, puis s’aperçoit que c’est la mauvaise. On fait demi-tour. Personne ne parle, sauf un enfant, qui l’avait dit.`,
      `Une roue, puis la pluie, puis une vache qui ne veut plus. ${who} s’assied sur une caisse et rit tout seul. Le grain est à moitié mouillé, mais ceux de ${the(t)} rient aussi.`,
      `Un village demande un sac de grain pour laisser passer le convoi de ${who}, le suivant deux. Au troisième, ceux de ${the(t)} font le tour par la colline.`,
    ]), t.id);
}

function found(p: People, t: Tribe, c: Convoy, world: World, x: number, y: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const sea = c.path.some((q) => q[2]), d = foundAcross(p, t, c.folk, x, y, rng, tick);
  d.metropolis = t.id;
  d.harbour = p.sea ? p.sea.harbour(x, y) : -1;
  d.ships = sea ? 2 : 0;
  d.grain = c.grain;
  d.herd = c.herd;
  d.crops = { ...t.crops };
  d.lemons = t.lemons;
  d.cradle = tick + CRADLE;
  // Un premier potier, un premier grenier, une première moisson : là d'où ils viennent, ce n'est plus une nouvelle depuis longtemps.
  d.fireFirsts |= t.fireFirsts & (FireFirst.Kept | FireFirst.Stores | FireFirst.Harvest | FireFirst.Herd | FireFirst.Land | FireFirst.Healed);
  d.told |= t.told & (JOBS_TOLD | TOLD_GRANARY);
  d.kitTold |= t.kitTold;
  d.warTold |= t.warTold;
  d.feastTold ||= t.feastTold;
  if (t.campFire > 0) d.campFire = t.campFire;
  // Ils savent ce que leur ville savait, et bâtissent comme on y bâtit ; mais une usine ne tient pas dans une charrette.
  if (bygone(t) || t.modern.lent) d.modern.lent = Math.max(t.modern.lent, t.age >= 11 ? Math.max(11, t.age - 1) : 0);
  if (t.modern.open) {
    d.modern.open = true;
    d.modern.at = { ...t.modern.at };
    for (const [id, use] of Object.entries(t.modern.known) as [keyof typeof t.modern.known, number][]) d.modern.known[id] = Math.max(0.05, 0.3 * use);
  }
  d.chief = c.lead;
  honor(p, c.lead, 1.4, 'a fondé une ville');
  remember(d, t, 'mere', 0.6, 'ils sont notre cité mère', tick, 1);
  remember(t, d, 'mere', 0.6, 'nos enfants y ont porté notre foyer', tick, 1);
  d.relations[t.id] = t.relations[d.id] = 0.8;
  const next = live(p).find((o) => o !== t && o !== d && isVillage(o) && dist(o.campX, o.campY, x, y, world.width) < 11);
  if (next && next.relations[d.id] === undefined) next.relations[d.id] = d.relations[next.id] = 0;
  const who = p.names[c.lead], n = c.folk.length;
  chronicle.add(tick, `${bygone(t)
    ? anew(p, 'fille-plan', [
      `Un ruban, un maire, une grue. ${who} coupe le ruban devant un champ vide, et ${n} personnes venues de ${the(t)} applaudissent. Le soir, trois fenêtres sont allumées. C’est la tribu ${d.name}, et elle votera toute seule.`,
      `Le premier bâtiment est un café, le deuxième un panneau : « Ici, bientôt, tout ». ${who} et ${n - 1} autres, venus de ${the(t)}, s’y installent quand même. C’est la tribu ${d.name}.`,
    ])
    : sea
      ? anew(p, 'fille-mer', [
        `${who} saute dans l’eau jusqu’à la taille et marche vers la plage sans se retourner. Derrière, ${n - 1} personnes, des chèvres et un pot de braises prises chez ${the(t)}. Avant la nuit, le feu est allumé : c’est la tribu ${d.name}, et elle n’obéit à personne.`,
        `On tire les navires sur le sable, et l’on en démonte un : ses planches font la première maison. ${n} personnes parties de ${the(t)} tirent au sort leurs champs, ${who} comme les autres. C’est la tribu ${d.name}.`,
      ])
      : anew(p, 'fille-terre', [
        `${who} plante un piquet, marche cent pas, en plante un autre : ce sera la grande rue. ${n} personnes parties de ${the(t)} allument leur premier feu avec des braises de là-bas. C’est la tribu ${d.name}, et elle n’obéit à personne.`,
        `Les charrettes se rangent en rond, et ne repartent pas. « Ici », dit ${who}, qui l’avait déjà dit trois fois. Cette fois, ${n} personnes déchargent. ${d.name} est le nom de la source ; ce sera celui de la tribu ${d.name}, fille de ${the(t)}.`,
        `Pas de seigneur, pas de rempart, pas de toit. ${who} écrit quand même une charte, sur une peau, au milieu d’un pré : dix ans sans impôt pour qui bâtira. ${n} personnes parties de ${the(t)} signent d’une croix. La tribu ${d.name} commence comme cela.`,
      ])}${next ? ` ${cap(the(next))} a maintenant des voisins.` : ''}`, d.id);
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function goodbye(p: People, t: Tribe, c: Convoy): string {
  const who = p.names[c.lead], n = c.folk.length, L = leaderOf(p, t), he = him(p, c.lead, 'il', 'elle');
  switch (c.why) {
    case 'cadet': return anew(p, 'depart-cadet', [
      `Dans la famille de ${p.names[L]}, il n’y a qu’une chaise, et elle est prise. ${who} en a assez de rester debout. ${n} personnes quittent ${the(t)} derrière ${him(p, c.lead, 'lui', 'elle')}, avec des bœufs, des graines et des braises dans un pot.`,
      `${who} a reçu en héritage un cheval, une épée et de bons conseils. ${cap(he)} vend l’épée, garde le cheval, et emmène ${n - 1} personnes de ${the(t)} chercher une terre où personne ne donne de conseils.`,
    ]);
    case 'colère': return anew(p, 'depart-colere', [
      `« Si cela ne vous plaît pas, partez. » C’était une façon de parler. Au matin, ${who} attelle ses bœufs, et ${n - 1} personnes de ${the(t)} attellent les leurs.`,
      `${who} a dit tout haut, au marché, ce que l’on pense de ${p.names[L]}. On lui a conseillé de voyager. ${n - 1} personnes de ${the(t)}, qui pensaient la même chose tout bas, partent aussi.`,
    ]);
    case 'place': return anew(p, 'depart-place', [
      `Chez la tribu ${t.name}, on dort à six par chambre et l’on fait la queue au puits. ${who} monte sur une charrette et demande qui veut de la place. ${n - 1} mains se lèvent.`,
      `On a tracé un trait à la craie dans chaque cour de la tribu ${t.name} pour dire où commence le voisin. ${who} efface le sien du pied, charge une porte, un poulailler et sa mère sur un chariot, et ${n - 1} personnes suivent.`,
      `Le pain est cher, les toits se touchent, et l’on enterre les gens debout. ${n} personnes de ${the(t)} suivent ${who}, qui promet à chacun un champ dont on ne voit pas le bout.`,
    ]);
    case 'plan': return anew(p, 'depart-plan', [
      `Sur le plan, la ville nouvelle a déjà ses rues, son école et ses arbres. Il ne lui manque que des gens. ${who} part de chez ${the(t)} avec ${n - 1} volontaires et une maquette sous le bras.`,
      `« De l’air, un jardin, et une heure de sommeil en plus », promet l’affiche collée dans tout ${t.city || the(t)}. ${n} personnes y croient assez pour suivre ${who}.`,
    ]);
    default: return anew(p, 'depart-horizon', [
      `Un berger est rentré chez la tribu ${t.name} en parlant d’une terre noire, d’une rivière et de personne. On s’est moqué de lui. ${who} lui a demandé le chemin, et ${n - 1} personnes y vont.`,
      `${who} n’a rien à reprocher à ${the(t)}, sinon d’être toujours au même endroit. ${n - 1} personnes trouvent l’argument suffisant, et l’on attelle les bœufs.`,
    ]);
  }
}

// --- Ceux qui la rejoignent ---

/** On y donne de la terre : cela se sait dans les villes où l'on est serré. */
function welcome(p: People, d: Tribe, world: World, rng: Rng, tick: number): void {
  if (tick >= d.cradle || d.population >= GROWN) {
    d.cradle = -1;
    return;
  }
  if (d.atWar.length || d.besieged >= 0 || d.pest || d.plague || d.grain < 25 * RATION * d.population || live(p).some((o) => o.convoys.some((c) => c.to === d.id)) || !rng.chance(0.16)) return;
  const W = world.width, heart = (o: Tribe) => (o.id === d.metropolis ? 1.2 : 0.4) * pressure(o) * (1 + (d.relations[o.id] ?? 0)) * Math.max(0, 1 - dist(o.campX, o.campY, d.campX, d.campY, W) / 80);
  const from = live(p).filter((o) => o !== d && o.population >= 200 && o.cradle < 0 && !o.convoys.length && !atWar(o, d) && o.besieged < 0 && !o.pest && !o.plague && (d.relations[o.id] ?? -1) >= 0).sort((a, b) => heart(b) - heart(a))[0];
  if (!from || heart(from) <= 0) return;
  const path = wayThere(p, from, world, d.campX, d.campY);
  if (path.length < 2) return;
  const folk = families(p, from, 8 + rng.int(13)), grown = folk.filter((i) => p.age[i] >= 18);
  if (folk.length < 6 || !grown.length) return;
  setOut(p, from, folk, grown[0], 'rejoindre', 'place', path, d.id, world, tick);
}

function join(p: People, t: Tribe, d: Tribe, c: Convoy, chronicle: Chronicle, tick: number): void {
  const n = c.folk.length, who = p.names[c.lead], first = d.arrivals < 1;
  for (const i of c.folk) if (p.tribe[i] === t.id) moveTo(p, i, d);
  d.grain += c.grain;
  d.arrivals += n;
  t.departures += n;
  if ((first || n >= 14) && tellOnce(d, 'rejoindre', tick, first ? 0 : 3)) chronicle.add(tick, anew(p, 'rejoindre', [
    `« Il reste de la place ? » ${n} personnes de ${the(t)} descendent de leurs charrettes chez la tribu ${d.name}. On leur montre un pré, et on leur prête une scie.`,
    `Chez la tribu ${d.name}, on a compté les bols pour l’hiver. Il en manque ${n} : ${who} arrive de ${the(t)} avec toute une rue.`,
    `${who} et ${n - 1} autres, partis de ${the(t)}, trouvent la tribu ${d.name} au bout du chemin. C’est plus petit que dans la lettre.`,
    `${n} personnes de ${the(t)} arrivent chez la tribu ${d.name} un jour de pluie. On leur dit que ce n’est pas toujours comme cela. ${who} répond que là-bas non plus, et l’on rit.`,
    `Un cousin, puis le cousin du cousin : ${n} personnes de ${the(t)} rejoignent la tribu ${d.name}, et chacune connaît quelqu’un. ${who} a planté ses choux avant d’avoir un toit.`,
  ]), d.id);
}

// --- Leurs heures ---

const ROAD = ['marche derrière les bœufs', 'pousse une charrette dans la montée', 'porte un enfant endormi', 'raconte la ville où l’on va, que personne n’a vue', 'compte les bêtes, encore une fois', 'chante pour ne pas penser à ses pieds', 'cherche de l’eau et du bois pour ce soir', 'se retourne, et ne voit plus que des collines'];
const DECK = ['regarde la côte s’éloigner', 'tient la tête d’une chèvre qui a le mal de mer', 'garde le pot de braises à l’abri du vent', 'écope sans rien dire', 'apprend un nœud à un enfant', 'demande si c’est encore loin'];
export function convoyHour(p: People, i: number, t: Tribe, W: number, tick: number): void {
  const c = t.convoys.find((o) => o.folk.includes(i))!, k = c.folk.indexOf(i), days = wentBy(c, tick), at = pointAt(c.path, days), bed = campOf(c, tick), night = !!bed;
  p.hunger[i] = Math.min(p.hunger[i], 0.4);
  p.thirst[i] = Math.min(p.thirst[i], 0.4);
  p.cold[i] = Math.min(p.cold[i], 0.4);
  p.boredom[i] = p.loneliness[i] = 0;
  p.fatigue[i] = night ? 0.2 : 0.4;
  let { x, y } = at;
  if (bed) {
    // Les charrettes en rond, et tout le monde dedans.
    const a = k * 2.4, r = 0.05 + 0.021 * Math.sqrt(k);
    x = bed[0] + Math.cos(a) * r;
    y = bed[1] + Math.sin(a) * r * 0.8;
  } else if (!at.sea) {
    // En file, de part et d'autre des charrettes, derrière celui ou celle qui connaît le chemin.
    const row = k >> 1, wide = 0.05 + 0.03 * ((k * 0.618) % 1), back = pointAt(c.path, days - (i === c.lead ? 0 : (0.06 + 0.036 * row + 0.012 * ((k * 0.37) % 1)) / WALK)), side = i === c.lead ? 0 : k % 2 ? wide : -wide;
    x = back.x - back.dy * side;
    y = back.y + back.dx * side;
  }
  p.x[i] = p.targetX[i] = ((x % W) + W) % W;
  p.y[i] = p.targetY[i] = y;
  p.action[i] = night ? Action.Sleep : Action.Explore;
  const list = at.sea ? DECK : ROAD, goal = c.goal === 'fonder' ? 'une terre où il n’y a personne' : `la tribu ${p.tribes[c.to].name}`;
  p.reason[i] = night ? 'dort sous un chariot, tout habillé'.replace('habillé', him(p, i, 'habillé', 'habillée')) : i === c.lead ? `mène ${c.folk.length - 1} personnes vers ${goal}` : list[(i * 7 + Math.floor(tick / 7)) % list.length];
}

// --- Pour l'affichage ---

export interface ConvoyView {
  id: number;
  tribe: number;
  goal: Convoy['goal'];
  to: number;
  name: string;
  folk: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  sea: boolean;
  /** À l'arrêt pour la nuit. */
  camp: boolean;
  /** Jours de route qu'il reste, et ce qu'il reste du chemin (x, y, x, y…). */
  days: number;
  way: number[];
  /** Ses charrettes, l'une derrière l'autre dans les virages : x, y, et la direction. */
  carts: [number, number, number, number][];
}
/** Une charrette pour tant de personnes, et la place de chacune dans la file. */
const CART_FOR = 12;
const cartsOf = (c: Convoy, went: number): ConvoyView['carts'] => {
  const n = Math.max(1, Math.min(7, Math.round(c.folk.length / CART_FOR)));
  return Array.from({ length: n }, (_, k) => {
    const p = pointAt(c.path, went - (0.12 + (k * 0.018 * c.folk.length) / n) / WALK);
    return [p.x, p.y, p.dx, p.dy];
  });
};
export function convoyViews(p: People, tick: number): ConvoyView[] {
  const out: ConvoyView[] = [];
  for (const t of p.tribes)
    for (const c of t.convoys) {
      const went = wentBy(c, tick), clock = clockOf(c.path), bed = campOf(c, tick), { x, y, dx, dy, sea } = pointAt(c.path, went), last = c.path.length - 1;
      out.push({ id: c.id, tribe: t.id, goal: c.goal, to: c.to, name: p.names[c.lead] ?? '', folk: c.folk.length, x: bed?.[0] ?? x, y: bed?.[1] ?? y, dx, dy, sea, camp: !!bed, days: Math.max(1, Math.ceil(clock[last] - went)), carts: sea ? [] : cartsOf(c, went), way: c.path.filter((_, k) => clock[k] > went && (k % 3 === 0 || k === last)).flatMap(([a, b]) => [a, b]) });
    }
  return out;
}
