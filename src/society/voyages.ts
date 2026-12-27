import { useOf } from '../modern/state';
import { Action, dist, leaderOf, type People, type Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { waterways } from '../world/waterways';
import { isFree } from './bondage';
import { isVillage } from './cohesion';
import { remember } from './diplomacy';
import { bringScourge, flood, landAt, landsOf, PLANTS, plantsAt, sameWorld, words, type Plant } from './exchange';
import { foundAcross } from './family';
import { silverAt } from './money';
import { ORE_NAMES, findLodes, missingOre, type Ore } from './ores';
import { title } from './polity';
import { gift } from './figures';
import { honor } from './prestige';
import { knowsArt } from './scholars';
import { foundColony } from './seafaring';
import { Job } from './trades';

/**
 * Les grandes découvertes.
 *
 * Avant, on va en mer chez quelqu'un. Ici, on part sans savoir s'il y a quelque chose au bout.
 *
 * Lois du monde :
 * - une caravelle remonte au vent : elle peut donc revenir. Une ville riche, un port, des marins curieux et une boussole suffisent pour que
 *   quelqu'un demande deux navires. Personne ne lui dit où aller : il choisit un cap, là où la carte est vide ;
 * - ce sont de vrais habitants, partis pour un an ou trois. Ils mangent ce qu'ils ont embarqué. Après six semaines sans rien de frais,
 *   les gencives saignent : le **scorbut** a tué plus de marins que toutes les tempêtes et toutes les guerres. Des fruits l'arrêtent, mais
 *   il faut le comprendre ;
 * - un équipage qui ne voit plus de terre depuis longtemps ne demande plus où l'on va, mais quand on rentre : c'est la **mutinerie** ;
 * - ce que l'on a vu n'existe pour les siens qu'au retour. Un navire perdu, c'est une carte perdue ;
 * - au bout de la même route, un jour, quelqu'un retrouve son propre port par l'autre côté : le **tour du monde** ;
 * - derrière les curieux viennent les marchands (la **compagnie** et ses comptoirs), puis des familles entières avec leurs poules.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** Ce qu'une expédition couvre en un jour et une nuit, en cases, à la voile. */
export const SPEED = 1.3;
/** Des machines dans la cale : on n'attend plus le vent, et l'on passe là où une voile se serait couchée (1 : à la voile, 2,5 : à la vapeur). */
const engines = (t: Tribe) => 1 + 1.5 * useOf(t, 'bateauvapeur');
/** Jours de vivres au départ, et ce que les cales peuvent porter. */
const HOLD = 210;
/** Au-delà de tant de jours sans rien de frais, le scorbut commence. */
const FRESH = 45;
/** Une case de la carte des marins fait tant de cases du monde. */
export const CHART = 4;

export type Goal = 'large' | 'tour' | 'commerce' | 'colonie';
export interface Expedition {
  id: number;
  goal: Goal;
  lead: number;
  crew: number[];
  size: number;
  ships: number;
  fleet: number;
  /** Le chemin de cette étape, ce qui en est fait (au dernier matin), et la case de mer où il mène. */
  path: [number, number][];
  gone: number;
  moved: number;
  /** De combien ses machines la font aller plus vite que le vent (absent : à la voile). */
  pace?: number;
  state: 'mer' | 'escale';
  until: number;
  /** Où est l'expédition : la case de mer du départ de l'étape, puis celle de l'arrivée ; et le port. */
  from: number;
  to: number;
  home: number;
  back: boolean;
  heading: number;
  left: number;
  food: number;
  stale: number;
  /** Tout le chemin fait vers l'est (ou vers l'ouest, en négatif) : à une planète près, c'est le tour du monde. */
  turned: number;
  legs: number;
  stops: number;
  lands: string[];
  plants: Plant[];
  met: number[];
  silver: number;
  /** Le métal que ses cales rapportent. */
  ore?: Ore;
  scurvy: number;
  told: number;
  /** Ce que ses pilotes ont dessiné (voir chart). */
  log: Uint8Array;
}
/** Une terre que l'on a nommée. */
export interface FarLand {
  land: number;
  name: string;
  by: number;
  who: string;
  x: number;
  y: number;
  at: number;
  /** Quelqu'un y vivait. */
  peopled: boolean;
}
interface Haven {
  cell: number;
  x: number;
  y: number;
  land: string;
  silver: boolean;
}

export function freshVoyages() {
  return {
    expeditions: [] as Expedition[],
    /** Sa carte du monde (une case pour CHART × CHART), ou null si elle n'en a jamais dessiné de si grande. */
    atlas: null as Uint8Array | null,
    /** Expéditions rentrées, perdues ; la dernière partie ; les bonnes baies où l'on sait mouiller. */
    voyaged: 0,
    voyagesLost: 0,
    sailedAt: -1e9,
    havens: [] as Haven[],
    /** Quand l'un de ses navires a fait le tour du monde (0 : jamais), et sous quel nom. */
    girdled: 0,
    girdler: '',
    /** Elle embarque des citrons. */
    lemons: false,
  };
}
export type VoyageState = ReturnType<typeof freshVoyages>;

const TOLD_MUTINY = 1, TOLD_SCURVY = 2, TOLD_EMPTY = 4;
const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const him = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);
export const isAboard = (t: Tribe, i: number) => t.expeditions.some((e) => e.crew.includes(i));

// --- La carte ---

const chartSize = (world: { width: number; height: number }) => Math.ceil(world.width / CHART) * Math.ceil(world.height / CHART);
/** Dessine ce que l'on voit autour de ce point, à r cases. */
function chart(log: Uint8Array, world: World, x: number, y: number, r: number): void {
  const w = Math.ceil(world.width / CHART), h = Math.ceil(world.height / CHART), n = Math.ceil(r / CHART);
  const cx = x / CHART, cy = y / CHART;
  for (let j = Math.floor(cy) - n; j <= Math.floor(cy) + n; j++) {
    if (j < 0 || j >= h) continue;
    for (let i = Math.floor(cx) - n; i <= Math.floor(cx) + n; i++) if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) * CHART <= r) log[j * w + (((i % w) + w) % w)] = 1;
  }
}
const charted = (log: Uint8Array, world: World, x: number, y: number) => {
  const w = Math.ceil(world.width / CHART), i = Math.floor((((x % world.width) + world.width) % world.width) / CHART);
  return log[Math.max(0, Math.min(Math.ceil(world.height / CHART) - 1, Math.floor(y / CHART))) * w + i] > 0;
};
/** Ce que ses marins, ses marchands et ses voisins ont déjà raconté. */
export function atlasOf(p: People, world: World, t: Tribe): Uint8Array {
  const log = (t.atlas ??= new Uint8Array(chartSize(world)));
  chart(log, world, t.campX, t.campY, 22);
  for (const k in t.relations) {
    const o = p.tribes[Number(k)];
    if (o.population > 0 && dist(t.campX, t.campY, o.campX, o.campY, world.width) < 60) chart(log, world, o.campX, o.campY, 12);
  }
  return log;
}

// --- Où elle est ---

const lengths = new WeakMap<Expedition['path'], number[]>();
function alongOf(path: Expedition['path']): number[] {
  let a = lengths.get(path);
  if (!a) {
    a = [0];
    for (let k = 1; k < path.length; k++) a.push(a[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
    lengths.set(path, a);
  }
  return a;
}
/** Un point du chemin, et le cap (les abscisses dépassent le bord de la carte). */
function pointAt(e: Expedition, d: number): [number, number, number, number] {
  const a = alongOf(e.path), last = a.length - 1;
  let k = 1;
  while (k < last && a[k] < d) k++;
  if (last < 1) return [e.path[0][0], e.path[0][1], 1, 0];
  const [ax, ay] = e.path[k - 1], [bx, by] = e.path[k], len = a[k] - a[k - 1] || 1, f = Math.max(0, Math.min(1, (d - a[k - 1]) / len));
  return [ax + (bx - ax) * f, ay + (by - ay) * f, (bx - ax) / len, (by - ay) / len];
}
const totalOf = (e: Expedition) => alongOf(e.path)[e.path.length - 1] ?? 0;
const goneAt = (e: Expedition, tick: number) => Math.min(totalOf(e), e.gone + (e.state === 'mer' ? SPEED * (e.pace ?? 1) * Math.min(1, (tick - e.moved) / TICKS_PER_DAY) : 0));

// --- Une fois par jour ---

export function dailyVoyages(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  if (!p.sea) return;
  for (const t of p.tribes) {
    if (t.population <= 0) {
      if (t.expeditions.length) t.expeditions = [];
      continue;
    }
    if (t.expeditions.length) t.expeditions = t.expeditions.filter((e) => sail(p, t, e, world, rng, chronicle, tick));
    if ((day + t.id * 23) % 30 || !t.found.includes('caravel') || !isVillage(t)) continue;
    share(p, t, world, rng);
    company(p, t, rng, chronicle, tick);
    if (!fromAbove(p, t, world, chronicle, tick)) depart(p, t, world, rng, chronicle, tick);
  }
}

/** Un appareil photo sous une aile : mois après mois, les derniers blancs disparaissent, et plus personne ne part vers l'inconnu. */
function fromAbove(p: People, t: Tribe, world: World, chronicle: Chronicle, tick: number): boolean {
  if (useOf(t, 'avion') < 0.4) return false;
  const log = atlasOf(p, world, t), sat = useOf(t, 'satellite') > 0.2;
  let left = 0;
  for (let i = 0; i < log.length; i++) if (!log[i]) (sat || hash(i, tick) < 0.06 ? (log[i] = 1) : left++);
  if (!left && !t.modern.told.includes('carte')) {
    if (!p.tribes.some((o) => o.modern.told.includes('carte'))) chronicle.add(tick, `Le dernier blanc de la carte disparaît un mardi. ${sat ? 'Un satellite' : 'Un avion'} de ${nameOf(t)} a photographié une baie vide, trois rochers et des oiseaux. Au service des cartes, on ouvre une bouteille, puis quelqu’un demande ce que l’on va faire maintenant.`, t.id);
    t.modern.told.push('carte');
  }
  return true;
}

/** Une carte se copie, se vend, se vole, et finit par s'imprimer. */
function share(p: People, t: Tribe, world: World, rng: Rng): void {
  for (const k in t.relations) {
    const o = p.tribes[Number(k)];
    if (!o.atlas || o.population <= 0 || t.relations[Number(k)] < 0 || !rng.chance(o.found.includes('press') ? 0.02 : 0.005)) continue;
    const mine = atlasOf(p, world, t);
    for (let i = 0; i < mine.length; i++) mine[i] |= o.atlas[i];
    for (const h of o.havens) if (!t.havens.some((q) => q.cell === h.cell)) t.havens.push({ ...h });
  }
}

/** Ceux qui partiraient : des marins d'abord, puis qui s'ennuie ici. */
function volunteers(p: People, t: Tribe, n: number, W: number): number[] {
  const nursing = new Set((p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] < 6).map((i) => p.mother[i]));
  const heart = (i: number) => p.curiosity[i] - 0.6 * p.caution[i] + (p.job[i] === Job.Sailor ? 0.8 : 0) - 0.012 * p.age[i];
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 16 && p.age[i] < 46 && (!p.job[i] || p.job[i] === Job.Sailor || p.job[i] === Job.Merchant || p.job[i] === Job.Soldier) && isFree(p, i) && !p.serf[i] && p.army[i] < 0 && i !== t.chief && i !== t.ruler && p.health[i] > 0.7 && p.sick[i] <= 0 && p.pregnantSince[i] < 0 && !nursing.has(i) && !p.joust[i] && !t.outlaws.includes(i) && !t.lepers.includes(i) && !t.roamers.some((r) => r.who === i) && !isAboard(t, i) && dist(p.x[i], p.y[i], t.campX, t.campY, W) < t.reach + 0.6);
  // Il doit rester des marins au port.
  const sailors = folk.filter((i) => p.job[i] === Job.Sailor).sort((a, b) => heart(b) - heart(a)).slice(0, Math.ceil(0.5 * n)), rest = folk.filter((i) => p.job[i] !== Job.Sailor).sort((a, b) => heart(b) - heart(a));
  return [...sailors, ...rest].slice(0, n);
}

/** Des familles, avec leurs enfants : ceux-là ne comptent pas revenir. */
export function families(p: People, t: Tribe, n: number): number[] {
  const out = new Set<number>(), folk = p.members[t.id] ?? [];
  const ok = (i: number) => p.alive[i] && isFree(p, i) && p.army[i] < 0 && i !== t.chief && i !== t.ruler && p.health[i] > 0.6 && p.sick[i] <= 0 && !p.joust[i] && !isAboard(t, i) && !t.roamers.some((r) => r.who === i) && !t.lepers.includes(i) && !t.outlaws.includes(i);
  const heads = folk.filter((i) => ok(i) && p.age[i] >= 18 && p.age[i] < 42 && (!p.job[i] || p.job[i] === Job.Sailor)).sort((a, b) => p.curiosity[b] - p.caution[b] - p.curiosity[a] + p.caution[a]);
  for (const i of heads) {
    if (out.size >= n) break;
    out.add(i);
    const w = p.partner[i];
    if (w >= 0 && p.tribe[w] === t.id && ok(w) && p.age[w] < 50) out.add(w);
    for (const c of folk) if (ok(c) && p.age[c] < 14 && (p.mother[c] === i || p.father[c] === i)) out.add(c);
  }
  return [...out];
}

function depart(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const L = leaderOf(p, t), W = world.width;
  if (L < 0 || t.harbour < 0 || t.port < 0.7 || t.population < 110 || t.atWar.length || t.besieged >= 0 || t.pest || t.plague || t.scourge > 0 || t.grain < 9 * t.population || t.expeditions.length >= 2 || t.ships < 3) return;
  const busy = t.expeditions, idle = tick - t.sailedAt;
  let goal: Goal | null = null;
  // Un comptoir attend son navire chaque année ou presque.
  if (t.company && t.havens.length && !busy.some((e) => e.goal === 'commerce') && rng.chance(0.09)) goal = 'commerce';
  else if (t.havens.length && t.voyaged >= 1 && t.population >= 170 && !busy.some((e) => e.goal === 'colonie') && rng.chance(0.006 * (t.population > 0.85 * t.capacity ? 2 : 1) * (t.grudge > 0.3 ? 1.6 : 1) * (1 + 5 * t.exiles))) goal = 'colonie';
  else if (busy.some((e) => e.goal === 'large' || e.goal === 'tour') || idle < 2 * YEAR || t.silver < 0.4 * t.population) return;
  else if (t.voyaged >= 2 && !t.girdled && rng.chance(0.035)) goal = 'tour';
  else if (rng.chance((t.voyaged ? 0.05 : 0.09) * (0.5 + p.curiosity[L]) * (t.voyagesLost > t.voyaged ? 0.5 : 1))) goal = 'large';
  if (!goal) return;
  const haven = goal === 'colonie' || goal === 'commerce' ? pickHaven(p, t, world, goal, rng) : null;
  if ((goal === 'colonie' || goal === 'commerce') && !haven) return;
  const crew = goal === 'colonie' ? families(p, t, 26) : volunteers(p, t, Math.min(goal === 'tour' ? 20 : 14, Math.floor(t.population * 0.07)), W);
  if (crew.length < (goal === 'colonie' ? 14 : 7)) return;
  const adults = crew.filter((i) => p.age[i] >= 18), lead = adults.reduce((a, b) => (nerve(p, b) > nerve(p, a) ? b : a), adults[0]);
  if (lead === undefined) return;
  const ships = Math.min(Math.floor(t.ships) - 1, goal === 'tour' ? 4 : goal === 'commerce' ? 2 : 3), first = !p.tribes.some((o) => o.sailedAt > 0);
  const log = atlasOf(p, world, t).slice();
  const e: Expedition = {
    id: p.nextArmy++, goal, lead, crew, size: crew.length, ships, fleet: ships, path: [], gone: 0, moved: tick, state: 'mer', until: 0, from: t.harbour, to: t.harbour, home: t.harbour, back: false,
    heading: rng.chance(0.5) ? 0 : Math.PI, left: tick, food: HOLD * (goal === 'tour' ? 1.25 : 1), stale: 0, turned: 0, legs: 0, stops: 0, lands: [], plants: [], met: [], silver: 0, scurvy: 0, told: 0, log,
  };
  if (haven) {
    e.path = p.sea!.voyage(t.harbour, haven.cell);
    e.to = haven.cell;
  } else {
    // On va d'abord refaire de l'eau dans la baie connue la plus lointaine : de là, on ira plus loin que les autres.
    const { cost } = p.sea!.ocean(t.harbour), far = goal === 'large' ? t.havens.filter((h) => cost[h.cell] > 60 && cost[h.cell] < 190) : [];
    const stop = far.length && rng.chance(0.65) ? far[rng.int(far.length)] : null;
    if (!(stop && steer(p, e, stop.cell)) && !chooseLeg(p, e, world, rng)) return;
    if (stop && e.path.length) e.heading = Math.atan2(0, e.path[e.path.length - 1][0] - e.path[0][0]);
  }
  if (e.path.length < 2) return;
  t.expeditions.push(e);
  t.sailedAt = tick;
  t.ships -= ships;
  for (const i of crew) p.post[i] = -1;
  const stock = Math.min(0.12 * t.grain, 5 * crew.length);
  t.grain -= stock;
  t.reserved = Math.min(t.reserved, t.grain);
  if (goal === 'large' || goal === 'tour') t.silver -= 0.15 * t.population;
  const who = p.names[lead], toward = Math.cos(e.heading) > 0 ? 'le soleil levant' : 'le soleil couchant';
  if (goal === 'large') chronicle.add(tick, first
    ? `Sur la carte de ${nameOf(t)}, après la dernière île, il n’y a que du parchemin. ${who} demande ${ships} caravelles ${to(lower(title(p, t)))}, avec des vivres pour sept mois, et met le cap vers ${toward}. Au port, on compte ceux qui partent : ils sont ${crew.length}. On n’ose pas compter ceux qui reviendront.`
    : `${ships} navires quittent ${nameOf(t)} vers ${toward}. ${who} les mène, avec ${crew.length - 1} autres, là où la carte est encore vide.`, t.id);
  else if (goal === 'tour') chronicle.add(tick, `« Si la Terre est une boule, dit ${who}, il suffit de ne jamais faire demi-tour. » ${ships} navires et ${crew.length} personnes quittent ${nameOf(t)} vers ${toward}. ${him(p, lead, 'Il', 'Elle')} compte rentrer par l’autre côté.`, t.id);
  else if (goal === 'colonie') chronicle.add(tick, `${crew.length} personnes embarquent à ${nameOf(t)} pour ${haven!.land}, avec des enfants, des poules, des graines et une porte de maison. ${who} répète que là-bas la terre n’est à personne. Quelques-uns lui demandent s’il en est sûr.`.replace('s’il en est sûr', him(p, lead, 's’il en est sûr', 'si elle en est sûre')), t.id);
}
const to = (s: string) => (s.startsWith('le ') ? `au ${s.slice(3)}` : `à ${s}`);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const nerve = (p: People, i: number) => p.curiosity[i] - 0.5 * p.caution[i] + 0.3 * p.drive[i] + (p.job[i] === Job.Sailor ? 0.4 : 0);

/** Une baie connue où retourner : pour commercer, là où sont le comptoir ou l'argent ; pour s'installer, là où il y a de la bonne terre libre. */
function pickHaven(p: People, t: Tribe, world: World, goal: Goal, rng: Rng): Haven | null {
  const W = world.width, { cost } = p.sea!.ocean(t.harbour);
  const ore = missingOre(t);
  let best: Haven | null = null, top = -Infinity;
  for (const h of t.havens) {
    if (cost[h.cell] > 260) continue;
    let s = rng.next() * 0.4 - cost[h.cell] / 300;
    if (goal === 'commerce') s += (t.company?.posts.some((q) => q.cell === h.cell) ? 1.2 : 0) + (h.silver ? 0.6 : 0) + (ore && lodeNear(world, h.x, h.y, ore) ? 1.5 : 0) + (p.tribes.some((o) => o.population > 0 && o !== t && dist(o.campX, o.campY, h.x, h.y, W) < 8) ? 0.4 : 0);
    else {
      const spot = campNear(world, h);
      if (!spot || p.tribes.some((o) => o.population > 0 && dist(o.campX, o.campY, spot[0], spot[1], W) < (o.metropolis === t.id ? 7 : 5))) continue;
      s += spot[2] / 300 + (h.silver ? 0.3 : 0);
    }
    if (s > top) (top = s), (best = h);
  }
  return best;
}
/** Trouve-t-on ce métal autour de cette baie, à quelques jours de marche ? */
const lodeNear = (world: World, x: number, y: number, ore: Ore) => [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].some(([dx, dy]) => findLodes(world, { campX: x + dx, campY: Math.max(4, Math.min(world.height - 5, y + dy)), hamlets: [] }).includes(ore));
/** La meilleure terre à deux jours de marche de la baie, encore au bord de l'eau. */
function campNear(world: World, h: Haven): [number, number, number] | null {
  const W = world.width, water = waterways(world);
  let best: [number, number, number] | null = null;
  for (let k = 0; k < 40; k++) {
    const x = h.x + Math.cos(k * 2.4) * 0.5 * Math.sqrt(k), y = h.y + Math.sin(k * 2.4) * 0.5 * Math.sqrt(k);
    if (y < 0 || y >= world.height) continue;
    const j = Math.floor(y) * W + (((Math.floor(x) % W) + W) % W), spot = water.campSpot(j);
    if (!spot) continue;
    const s = world.plants[j] + world.game[j] + (world.freshwater[j] >= 45 ? 120 : 0) - 12 * Math.sqrt(k);
    if (!best || s > best[2]) best = [spot[0], spot[1], s];
  }
  return best && best[2] > 120 ? best : null;
}

// --- En mer ---

/** Le prochain cap : là où la carte est vide, plutôt devant que derrière, sans aller plus loin que la moitié des vivres. */
function chooseLeg(p: People, e: Expedition, world: World, rng: Rng): boolean {
  const W = world.width, H = world.height, sea = p.sea!, { cost } = sea.ocean(e.to), x0 = (e.to % W) + 0.5, y0 = Math.floor(e.to / W) + 0.5, round = e.goal === 'tour';
  const max = Math.min(round ? 150 : 110, e.food * SPEED * (e.pace ?? 1) * (round ? 0.8 : 0.5));
  // Des fumées, des oiseaux qui ne vont pas si loin, du bois taillé qui flotte : quelqu'un vit par là.
  const smoke = p.tribes.filter((o) => o.population > 0 && !e.met.includes(o.id) && !charted(e.log, world, o.campX, o.campY));
  let best = -1, top = round ? -Infinity : 0.22;
  for (let k = 0; k < 160; k++) {
    const a = e.heading + (rng.next() * 2 - 1) * (round ? 0.9 : e.legs ? 1.8 : 1.1), r = 14 + rng.next() * max, x = x0 + Math.cos(a) * r, y = y0 + 0.8 * Math.sin(a) * r;
    if (y < 6 || y >= H - 6) continue;
    const j = Math.floor(y) * W + (((Math.floor(x) % W) + W) % W);
    if (!sea.isSea(j) || cost[j] > max) continue;
    let blank = 0;
    for (let q = 1; q <= 6; q++) if (!charted(e.log, world, x0 + ((x - x0) * q) / 6, y0 + ((y - y0) * q) / 6)) blank += 1 / 6;
    // Loin des pôles, où la mer gèle ; et l'on préfère une mer qui mène quelque part.
    const s = (round ? 0.3 * blank + (2.2 * Math.cos(a - e.heading) * r) / 150 - cost[j] / 300 : blank + 0.25 * Math.cos(a - e.heading)) - (Math.abs(y / H - 0.5) > 0.38 ? 0.5 : 0) + (smoke.some((o) => dist(o.campX, o.campY, x, y, W) < 14) ? 0.35 : 0) + 0.2 * rng.next();
    if (s > top) (top = s), (best = j);
  }
  if (best < 0) return false;
  return steer(p, e, best);
}
function steer(p: People, e: Expedition, to: number): boolean {
  const path = p.sea!.voyage(e.to, to);
  if (path.length < 2) return false;
  e.from = e.to;
  e.to = to;
  e.path = path;
  e.gone = 0;
  e.state = 'mer';
  e.legs++;
  return true;
}
/** On rentre, si l'on sait encore par où. */
function homeward(p: People, e: Expedition): boolean {
  e.back = true;
  return e.to === e.home ? false : steer(p, e, e.home);
}

/** Une journée d'expédition ; faux quand elle est finie. */
function sail(p: People, t: Tribe, e: Expedition, world: World, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const W = world.width;
  e.crew = e.crew.filter((i) => p.alive[i] && p.tribe[i] === t.id && !p.lostFar.has(i));
  if (!e.crew.length || e.ships < 1) return vanish(p, t, e, chronicle, tick);
  if (!e.crew.includes(e.lead)) e.lead = e.crew.reduce((a, b) => (nerve(p, b) > nerve(p, a) ? b : a));
  if (e.state === 'escale') {
    e.food = Math.min(HOLD * (e.goal === 'tour' ? 1.25 : 1), e.food + 5);
    e.stale = 0;
    if (tick < e.until) return true;
    return onward(p, t, e, world, rng, chronicle, tick);
  }
  const [x0] = pointAt(e, e.gone);
  e.gone = Math.min(totalOf(e), e.gone + SPEED * (e.pace ?? 1));
  // (On change d'allure le matin, jamais au milieu d'une journée déjà dessinée.)
  const pace = engines(t);
  if (pace > 1) e.pace = pace;
  e.moved = tick;
  const [x, y] = pointAt(e, e.gone);
  e.turned += x - x0;
  e.food--;
  e.stale++;
  perils(p, t, e, rng, chronicle, tick);
  if (!e.crew.length || e.ships < 1) return vanish(p, t, e, chronicle, tick);
  // Terre ! Un trait bleu, puis un arbre, puis plus personne ne travaille.
  const shore = e.back || e.goal === 'commerce' || e.goal === 'colonie' ? -1 : sight(p, e, world, x, y);
  chart(e.log, world, x, y, 8);
  if (shore >= 0) {
    const here = Math.floor(y) * W + (((Math.floor(x) % W) + W) % W);
    if (p.sea!.isSea(here)) {
      const path = here === shore ? [[x, y], [x + 0.01, y]] as [number, number][] : p.sea!.voyage(here, shore);
      // (Le chemin repart du milieu de la case : on le recolle au navire.)
      if (path.length >= 2) {
        const shift = Math.round((x - path[0][0]) / W) * W;
        e.path = path.map(([a, b], k): [number, number] => (k ? [a + shift, b] : [x, y]));
        e.to = shore;
        e.gone = 0;
      }
    }
  }
  if (e.gone < totalOf(e) - 1e-6) return true;
  if (e.to === e.home && e.back) return comeHome(p, t, e, world, rng, chronicle, tick);
  return landfall(p, t, e, world, rng, chronicle, tick);
}

/** Une côte que personne n'a dessinée, à portée de regard : la case de mer où l'on jettera l'ancre (-1 : rien en vue). */
function sight(p: People, e: Expedition, world: World, x: number, y: number): number {
  const W = world.width, H = world.height, sea = p.sea!;
  let best = -1, near = Infinity;
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) {
      const yy = Math.floor(y) + dy, xx = Math.floor(x) + dx, d = Math.hypot(dx, dy);
      if (yy < 0 || yy >= H || d > 4.2 || d >= near) continue;
      const j = yy * W + (((xx % W) + W) % W);
      if (!sea.isSea(j) || sea.offing(j) !== 1) continue;
      if (sea.landBeside(j).some((l) => !charted(e.log, world, l % W, Math.floor(l / W)) && landsOf(world).size[landsOf(world).of[l]] >= 12)) (near = d), (best = j);
    }
  return best;
}

function lose(p: People, e: Expedition, who: number[]): void {
  for (const i of who) p.lostFar.add(i);
  e.crew = e.crew.filter((i) => !who.includes(i));
}

function perils(p: People, t: Tribe, e: Expedition, rng: Rng, chronicle: Chronicle, tick: number): void {
  // La tempête prend un navire, et ceux qui sont dessus.
  if (rng.chance(0.0006 * (t.found.includes('compass') ? 1 : 1.8) * (knowsArt(t, 'ciel', 2) ? 0.7 : 1) * Math.min(3, e.ships) * (1 - 0.75 * useOf(t, 'bateauvapeur')) * (1 - 0.6 * useOf(t, 'radio')) * gift(p, t, 'voyageur', -0.35))) {
    const n = Math.ceil(e.crew.length / e.ships), aboard = e.crew.filter((i) => i !== e.lead).slice(0, e.ships === 1 ? e.crew.length : n);
    e.ships--;
    lose(p, e, e.ships ? aboard : [...e.crew]);
    if (e.ships) chronicle.add(tick, `Au large, une vague plus haute que les mâts. L’un des navires partis de ${nameOf(t)} n’est plus là quand elle retombe. Il reste ${e.ships} ${e.pace ? 'fumée' : 'voile'}${e.ships > 1 ? 's' : ''}, et ${p.names[e.lead]} fait l’appel deux fois.`, t.id);
    if (!e.crew.length) return;
  }
  // Le scorbut, puis la faim.
  if (e.stale > FRESH && !t.lemons && useOf(t, 'conserves') < 0.3) {
    const bad = 0.0021 * gift(p, t, 'voyageur', -0.35) * Math.min(3, (e.stale - FRESH) / 25), gone = e.crew.filter((i) => i !== e.lead && rng.chance(bad));
    for (const i of e.crew) p.health[i] = Math.max(0.35, p.health[i] - 0.004);
    if (gone.length) {
      e.scurvy += gone.length;
      lose(p, e, gone);
      if (!(e.told & TOLD_SCURVY) && e.scurvy >= 2) {
        e.told |= TOLD_SCURVY;
        if (!p.tribes.some((o) => o !== t && o.sailedAt > 0 && o.voyaged + o.voyagesLost > 0) && t.voyaged + t.voyagesLost === 0) chronicle.add(tick, `${e.stale} jours de biscuit et de viande salée. Sur les navires de ${p.names[e.lead]}, les gencives saignent, les dents bougent, et de vieilles blessures se rouvrent. On coud ${gone.map((i) => p.names[i])[0]} dans sa couverture, avec un boulet aux pieds. Personne ne sait ce que c’est : on l’appelle le mal de mer longue, puis le scorbut.`, t.id);
      }
    }
  }
  if (e.food <= 0) lose(p, e, e.crew.filter(() => rng.chance(0.05)));
  if (!e.crew.length) return;
  // Plus de terre depuis longtemps : quelqu'un demande, assez fort pour que tout le monde l'entende, quand on rentre.
  if (!e.back && !(e.told & TOLD_MUTINY) && (e.goal === 'large' || e.goal === 'tour') && e.stale > 38 && rng.chance(0.012 * (1.4 - p.sociability[e.lead]))) {
    e.told |= TOLD_MUTINY;
    const L = p.names[e.lead], firm = p.drive[e.lead] + p.generosity[e.lead] + 0.5 * rng.next() > 1.15;
    if (firm) chronicle.add(tick, `${e.stale} jours sans voir autre chose que de l’eau. L’équipage de ${L} s’assemble au pied du mât, avec des couteaux. ${him(p, e.lead, 'Il', 'Elle')} partage sa propre eau devant eux, montre une branche verte qui flotte, et demande trois jours. On les lui donne.`, t.id);
    else {
      const chief = e.crew.filter((i) => i !== e.lead).sort((a, b) => p.caution[b] - p.caution[a])[0];
      if (chief !== undefined && rng.chance(0.4)) e.lead = chief;
      const here = Math.floor(e.gone);
      e.back = true;
      turnBack(p, e);
      chronicle.add(tick, `${e.stale} jours sans terre, et l’eau a une couleur. L’équipage de ${L} prend les clés de la réserve : on rentre${e.lead === chief ? `, et c’est ${p.names[chief!]} qui tient maintenant la barre` : ''}. ${here > 40 ? 'Personne ne saura ce qu’il y avait trois jours plus loin.' : ''}`.trim(), t.id);
    }
  }
}
/** Demi-tour en pleine mer. */
function turnBack(p: People, e: Expedition): void {
  const [x, y] = pointAt(e, e.gone), W = p.sea!.width, here = Math.floor(y) * W + (((Math.floor(x) % W) + W) % W);
  if (p.sea!.isSea(here)) e.to = here;
  homeward(p, e);
}

/** Personne ne reviendra. À terre, on l'apprend en ne voyant rien venir. */
function vanish(p: People, t: Tribe, e: Expedition, chronicle: Chronicle, tick: number): boolean {
  lose(p, e, [...e.crew]);
  t.voyagesLost++;
  t.grudge = Math.min(1, t.grudge + 0.05);
  if (t.company && e.goal === 'commerce') (t.company.lost++), (t.company.share *= 0.6);
  chronicle.add(tick, `Des ${e.size} personnes parties de ${nameOf(t)}, plus une seule n’est en vie. ${e.lands.length ? `Elles avaient vu ${words(e.lands.slice(0, 2))}, et l’avaient dessinée. La carte est au fond aussi.` : 'On ne saura jamais jusqu’où elles étaient allées.'} Au port, on allumera encore la lampe pendant des mois.`, t.id);
  return false;
}

// --- À terre ---

/** Dire « on dirait » quand il y a de quoi : la terre, le peuple, les plantes, l'argent. */
function landfall(p: People, t: Tribe, e: Expedition, world: World, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const W = world.width, beside = p.sea!.landBeside(e.to);
  if (!beside.length) return onward(p, t, e, world, rng, chronicle, tick);
  const j = beside.reduce((a, b) => (world.plants[b] + world.freshwater[b] > world.plants[a] + world.freshwater[a] ? b : a)), x = (j % W) + 0.5, y = Math.floor(j / W) + 0.5;
  e.state = 'escale';
  e.until = tick + (15 + rng.int(30)) * TICKS_PER_DAY;
  e.stops++;
  chart(e.log, world, x, y, 11);
  if (e.goal === 'colonie') return settleDown(p, t, e, world, x, y, rng, chronicle, tick);
  if (e.goal === 'commerce') return tradeThere(t, e, world, x, y, chronicle, tick);

  const land = landAt(world, x, y), mine = landAt(world, t.campX, t.campY), size = landsOf(world).size[land] ?? 0;
  // Pendant l'escale, on remonte la côte et les rivières ; et ceux d'ici ont vu les voiles depuis longtemps.
  const reach = (o: Tribe) => dist(o.campX, o.campY, x, y, W), near = p.tribes.filter((o) => o !== t && o.population > 0 && reach(o) < 15 && landAt(world, o.campX, o.campY) === land && !e.met.includes(o.id));
  const natives = near.length ? near.reduce((a, b) => (reach(b) < reach(a) ? b : a)) : undefined;
  let known = p.lands.find((l) => l.land === land), said = '';
  if (land !== mine && !known) {
    // On lui donne le nom de celle qui l'a vue, de son roi, ou d'un mot de chez soi.
    let name = rng.chance(0.35) ? `la terre de ${p.names[e.lead].split(' ')[0]}` : '';
    for (let k = 0; k < 9 && (!name || p.lands.some((l) => l.name === name)); k++) name = `la terre de ${t.language.word(rng, 2, 3)}`;
    known = { land, name, by: t.id, who: p.names[e.lead], x, y, at: tick, peopled: !!natives };
    p.lands.push(known);
    e.lands.push(name);
    const first = p.lands.length === 1, days = Math.round((tick - e.left) / TICKS_PER_DAY), wide = size > 2500 ? 'On longe la côte pendant des jours sans en voir la fin' : size > 400 ? 'Il faut deux semaines pour en faire le tour' : 'On en fait le tour en trois jours';
    said = first
      ? `« Terre ! » Après ${days} jours de mer, un marin de ${nameOf(t)} crie, et tout le monde pleure sans se cacher. ${p.names[e.lead]} pose le pied sur une plage que personne, chez les siens, n’avait jamais vue. ${wide}. ${him(p, e.lead, 'Il', 'Elle')} l’appelle ${name}.`
      : `Les navires de ${p.names[e.lead]} touchent une autre côte inconnue. ${wide}. Sur la carte, ce sera ${name}.`;
  } else if (known && land !== mine && !e.lands.includes(known.name)) e.lands.push(known.name);
  if (said) chronicle.add(tick, said, t.id);
  const silver = [0, 1, 2, 3, 4, 5].some((k) => silverAt(world, { campX: x + Math.cos(k * 1.05) * 3 * (k > 0 ? 1 : 0), campY: Math.max(2, Math.min(world.height - 3, y + Math.sin(k * 1.05) * 3 * (k > 0 ? 1 : 0))) }));
  if (land !== mine && !t.havens.some((h) => h.cell === e.to)) t.havens.push({ cell: e.to, x, y, land: known?.name ?? 'la côte d’en face', silver });
  for (const q of plantsAt(world, t, x, y, !!natives)) if (!e.plants.includes(q) && rng.chance(natives ? 0.8 : 0.45)) e.plants.push(q);
  if (silver) e.silver += 0.25 * t.population;
  if (natives) meet(p, t, natives, e, rng, chronicle, tick);
  return true;
}

/** Deux peuples qui ne savaient pas l'un de l'autre. */
function meet(p: People, t: Tribe, o: Tribe, e: Expedition, rng: Rng, chronicle: Chronicle, tick: number): void {
  e.met.push(o.id);
  const known = o.relations[t.id] !== undefined, apart = !known && !sameWorld(p, t, o), L = e.lead, who = p.names[L];
  if (!known) t.relations[o.id] = o.relations[t.id] = 0.15;
  // Tout dépend de qui débarque.
  const greedy = p.generosity[L] < 0.38 && t.found.includes('powder') && o.age < 7 && e.crew.length >= 6;
  if (greedy) {
    const took = Math.min(0.5 * o.silver, 0.6 * t.population) + 0.1 * o.population;
    o.silver = Math.max(0, o.silver - took);
    e.silver += took;
    o.grain *= 0.7;
    remember(o, t, 'pillage', -0.9, 'ils ont tiré le tonnerre sur nous et pris ce qui brillait', tick, 1.5);
    for (const i of (p.members[o.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 18).slice(0, 2 + rng.int(3))) p.lostFar.add(i);
    chronicle.add(tick, `Chez la tribu ${o.name}, on apporte des fruits à ces gens au visage poilu. ${who} regarde leurs colliers. Le lendemain, un canon tire dans un arbre, et l’on demande tout ce qui brille. Quelques-uns ne se relèvent pas. ${him(p, L, 'Il', 'Elle')} écrira que ces gens étaient très accueillants.`, t.id);
  } else {
    remember(o, t, 'rencontre', 0.25, 'ils sont venus de la mer avec des cadeaux', tick, 0.6);
    remember(t, o, 'rencontre', 0.25, 'ils ont nourri nos marins', tick, 0.6);
    e.silver += 0.08 * t.population;
    const tale = [
      `Des gens sortent des arbres. Personne ne comprend personne. ${who} pose un miroir par terre et recule ; quelqu’un de la tribu ${o.name} y pose un oiseau, et recule aussi. Le soir, on mange ensemble, et l’on apprend trois mots : eau, feu, demain.`,
      `Une pirogue s’arrête à portée de voix des navires de ${who}. Un enfant de la tribu ${o.name} touche la coque du bout du doigt, rit, et recommence. On échange un clou contre un poisson, et chacun croit avoir volé l’autre.`,
      `Sur la plage, il y a déjà quelqu’un. La tribu ${o.name} a vu les voiles depuis trois jours et a eu le temps de discuter : des dieux, des morts, ou des gens perdus ? ${who} a faim et se gratte : ce sont des gens.`,
    ];
    chronicle.add(tick, tale[p.lands.length && p.tribes.some((q) => q !== t && q.voyaged > 0) ? rng.int(3) : e.stops % 3], t.id);
  }
  if (apart) bringScourge(o, tick);
}

/** L'escale est finie : plus loin, ou chez soi ? */
function onward(p: People, t: Tribe, e: Expedition, world: World, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const W = world.width;
  if (e.to === e.home) return comeHome(p, t, e, world, rng, chronicle, tick);
  if (e.goal === 'commerce' || e.goal === 'colonie') return homeward(p, e) || comeHome(p, t, e, world, rng, chronicle, tick);
  const weak = e.crew.length < 0.45 * e.size, long = tick - e.left > (e.goal === 'tour' ? 5 : 2) * YEAR;
  if (e.goal === 'tour') {
    // Passé la moitié, le plus court est de continuer.
    const way = p.sea!.voyage(e.to, e.home), dx = way.length ? way[way.length - 1][0] - way[0][0] : 0;
    if (Math.abs(e.turned) > 0.3 * W && dx * Math.cos(e.heading) > 0) return homeward(p, e);
    if (!long && e.legs < 16 && !(weak && Math.abs(e.turned) < 0.25 * W) && chooseLeg(p, e, world, rng)) return true;
    return homeward(p, e);
  }
  const bold = p.curiosity[e.lead] - 0.5 * p.caution[e.lead], more = !weak && !long && e.food > 60 && e.stops < 2 + 3 * bold + rng.next() * 2;
  // À partir d'une côte, on repart dans n'importe quel sens, sauf vers chez soi.
  if (more) e.heading += (rng.next() - 0.5) * 1.6;
  if (more && chooseLeg(p, e, world, rng)) return true;
  if (!e.lands.length && !(e.told & TOLD_EMPTY)) e.told |= TOLD_EMPTY;
  return homeward(p, e);
}

function comeHome(p: People, t: Tribe, e: Expedition, world: World, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const W = world.width, L = e.lead, who = p.names[L], n = e.crew.length, years = (tick - e.left) / YEAR, long = years < 0.75 ? `${Math.max(2, Math.round(years * 12))} mois` : years < 1.5 ? 'un an' : `${Math.round(years)} ans`;
  t.ships += e.ships;
  for (const i of e.crew) {
    [p.x[i], p.y[i]] = [t.campX, t.campY];
    [p.targetX[i], p.targetY[i]] = [t.campX, t.campY];
    p.health[i] = Math.min(1, p.health[i] + 0.2);
    p.boredom[i] = p.loneliness[i] = 0;
    // (Qui commandait a droit à mieux, plus bas.)
    if (i !== L) honor(p, i, 0.2, 'est allé au bout de la mer'.replace('allé', p.sex[i] ? 'allé' : 'allée'));
  }
  const atlas = atlasOf(p, world, t);
  for (let i = 0; i < atlas.length; i++) atlas[i] |= e.log[i];
  if (e.goal === 'colonie') return false;
  const fresh = e.plants.filter((q) => t.crops[q] === undefined), firstPlants = !p.tribes.some((o) => Object.keys(o.crops).length);
  for (const q of fresh) t.crops[q] = tick;
  if (e.silver) flood(t, e.silver);
  const worth = e.plants.reduce((s, q) => s + PLANTS[q].worth, 0);
  if (e.goal === 'commerce') {
    const c = t.company;
    if (c) {
      const gain = (0.25 + 0.12 * worth + 0.1 * Object.keys(t.crops).length) * t.population;
      flood(t, gain);
      c.trips++;
      c.share = Math.min(9, c.share * 1.14 + 0.05);
      if (e.ore) {
        t.ores[e.ore] += 0.35 * t.population;
        if (!c.metal) chronicle.add(tick, `Sous les ballots du navire de la compagnie, il y a des lingots. ${nameOf(t).replace(/^./, (s) => s.toUpperCase())} manquait ${e.ore === 'tin' ? 'd’étain' : `de ${ORE_NAMES[e.ore]}`} depuis toujours : les forges se rallument toutes le même soir.`, t.id);
        c.metal = true;
      }
      if (c.trips === 1) chronicle.add(tick, `Le premier navire de la compagnie rentre à ${nameOf(t)}, si chargé que l’eau passe par les sabords. On déballe sur le quai ce que personne n’a jamais senti. Chaque part de la compagnie a doublé de prix avant midi, et le boulanger qui a vendu la sienne hier est rentré se coucher.`, t.id);
    }
    return false;
  }
  t.voyaged++;
  t.arts.terre = Math.min(1, (t.arts.terre ?? 0) + 0.08 + 0.05 * e.lands.length);
  honor(p, L, 0.8 + 0.6 * e.lands.length, 'a mené une expédition au bout de la mer');
  // Un médecin compare ceux qui sont morts et ceux qui ont mangé des fruits à l'escale.
  if (!t.lemons && e.scurvy >= 2 && (knowsArt(t, 'corps', 2) || t.voyaged + t.voyagesLost >= 3) && rng.chance(0.5)) {
    t.lemons = true;
    if (!p.tribes.some((o) => o !== t && o.lemons)) chronicle.add(tick, `À ${nameOf(t)}, quelqu’un note enfin qui est mort et qui ne l’est pas : ceux qui ont sucé les fruits aigres de l’escale ont encore leurs dents. Désormais, chaque navire embarquera des citrons. Des milliers de marins ne sauront jamais à qui ils doivent la vie.`, t.id);
  }
  if (e.goal === 'tour' && Math.abs(e.turned) > 0.8 * W) {
    const first = !p.tribes.some((o) => o.girdled);
    t.girdled = tick;
    t.girdler = who;
    t.arts.terre = 1;
    honor(p, L, 4, 'a fait le tour du monde');
    chronicle.add(tick, `Un navire troué, une voile rapiécée, ${n} personne${n > 1 ? 's' : ''} sur ${e.size}. ${who} entre au port de ${nameOf(t)} par l’est après en être parti${p.sex[L] ? '' : 'e'} par l’ouest, ${long} plus tôt, sans jamais avoir fait demi-tour.${first ? ' La Terre est ronde : on ne le calcule plus, on l’a fait.' : ''} Le carnet de bord a un jour de moins que le calendrier du port, et personne ne comprend pourquoi.`.replace(/par l’est après (en être partie?) par l’ouest/, Math.cos(e.heading) > 0 ? 'par l’ouest après $1 par l’est' : 'par l’est après $1 par l’ouest'), t.id);
    return false;
  }
  const lost = e.size - n, back = `${n} sur ${e.size}`;
  if (!e.lands.length) chronicle.add(tick, `${who} rentre à ${nameOf(t)} après ${long}, ${lost ? `avec ${back} des siens` : 'avec tout son monde'}, et rien à montrer que de l’eau dessinée sur une carte. ${lost ? 'Les veuves n’ont pas envie de regarder la carte.' : 'C’est déjà quelque chose, dit-on, de savoir où il n’y a rien.'}`, t.id);
  else chronicle.add(tick, `Les cloches de ${nameOf(t)} sonnent toutes seules, ou presque : ${who} est de retour après ${long}, ${lost ? `avec ${back} des siens` : 'avec tout son monde'}. ${him(p, L, 'Il', 'Elle')} a vu ${words(e.lands.slice(0, 3))}${fresh.length ? `. Des cales sortent ${words(fresh.slice(0, 3).map((q) => PLANTS[q].name))}${firstPlants ? ` : ${PLANTS[fresh[0]].seen}` : ''}` : ''}${e.silver > 0.2 * t.population ? ', et des lingots que l’on compte à voix basse' : ''}. Demain, dix personnes demanderont des navires.`, t.id);
  return false;
}

// --- Derrière les curieux ---

/** Cent personnes, chacune un peu : la compagnie. */
function company(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.company || !t.havens.length || t.voyaged < 1 || !t.city || !(t.credit || t.bank || t.guilds.length >= 2) || t.silver < 0.8 * t.population || !rng.chance(0.03)) return;
  const holders = Math.max(12, Math.round(t.population * 0.12)), first = !p.tribes.some((o) => o.company);
  t.company = { at: tick, holders, trips: 0, lost: 0, share: 1, posts: [] };
  t.silver -= 0.3 * t.population;
  chronicle.add(tick, first
    ? `Un navire perdu ruine celui qui l’a payé. À ${nameOf(t)}, ${holders} personnes trouvent mieux : chacune met ce qu’elle peut dans le même coffre, une servante autant de sous qu’un banquier de sacs, et l’on partagera ce qui revient, ou ce qui coule. On écrit les noms dans un grand livre : c’est la première compagnie.`
    : `${nameOf(t).replace(/^./, (c) => c.toUpperCase())} a aussi sa compagnie : ${holders} personnes y ont mis leur argent, et regardent maintenant la météo.`, t.id);
}

function tradeThere(t: Tribe, e: Expedition, world: World, x: number, y: number, chronicle: Chronicle, tick: number): boolean {
  const c = t.company, h = t.havens.find((o) => o.cell === e.to), land = h?.land ?? 'la côte d’en face';
  if (c && !c.posts.some((q) => q.cell === e.to) && c.posts.length < 4) {
    c.posts.push({ cell: e.to, x, y, land });
    if (c.posts.length === 1) chronicle.add(tick, `Une palissade, un hangar, un drapeau et quatre canons tournés vers la mer : la compagnie de ${nameOf(t)} a son premier comptoir, sur ${land}. On y pèse, on y compte, et l’on y attend le navire de l’an prochain.`, t.id);
  }
  if (h?.silver) e.silver += 0.35 * t.population;
  // Ce qui manque aux forges de chez soi se trouve peut-être ici.
  const ore = missingOre(t);
  if (ore && lodeNear(world, x, y, ore)) e.ore = ore;
  // On remplit les cales au comptoir : le retour est aussi long que l’aller.
  e.food = HOLD;
  e.until = tick + 12 * TICKS_PER_DAY;
  return true;
}

/** On ne repart plus. */
function settleDown(p: People, t: Tribe, e: Expedition, world: World, x: number, y: number, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const W = world.width, h = t.havens.find((o) => o.cell === e.to), spot = campNear(world, h ?? { cell: e.to, x, y, land: '', silver: false });
  if (!spot || e.crew.length < 8 || p.tribes.some((o) => o.population > 0 && dist(o.campX, o.campY, spot[0], spot[1], W) < 3.5)) {
    // La place est prise, ou la terre ne vaut rien : on rentre comme on est venu.
    return true;
  }
  t.expeditions = t.expeditions.filter((o) => o !== e);
  const colony = foundAcross(p, t, e.crew, spot[0], spot[1], rng, tick);
  const quiet = { add: () => {} } as unknown as Chronicle;
  foundColony(p, t, colony, e.lead, e.crew.length - 1, quiet, tick);
  t.ships += 1;
  colony.crops = { ...t.crops };
  colony.lemons = t.lemons;
  colony.atlas = e.log;
  // Ce qui pousse ici n'a pas besoin de bateau.
  for (const q of plantsAt(world, t, x, y, true)) if (colony.crops[q] === undefined) colony.crops[q] = tick;
  const first = !p.tribes.some((o) => o !== colony && o.metropolis >= 0 && o.atlas && landAt(world, o.campX, o.campY) !== landAt(world, p.tribes[o.metropolis].campX, p.tribes[o.metropolis].campY));
  const near = p.tribes.find((o) => o !== t && o !== colony && o.population > 0 && dist(o.campX, o.campY, colony.campX, colony.campY, W) < 10);
  chronicle.add(tick, `${e.crew.length} personnes posent leurs coffres sur ${h?.land ?? 'l’autre rive'}. ${p.names[e.lead]} plante la porte de maison dans le sable, pour rire, et l’on bâtit autour : c’est la tribu ${colony.name}, de l’autre côté de l’océan${first ? '. Jamais une ville n’avait eu une fille si loin' : ''}.${near ? ` La tribu ${near.name} regarde s’élever des palissades sur ses terrains de chasse.` : ''}`, colony.id);
  if (near) {
    if (near.relations[colony.id] === undefined) near.relations[colony.id] = colony.relations[near.id] = 0;
    remember(near, colony, 'intrus', -0.35, 'ils ont bâti sur nos terrains de chasse', tick, 1);
    if (near.scourgeAt < 0 && near.age <= 6 && !sameWorld(p, t, near)) bringScourge(near, tick);
  }
  return false;
}

// --- Leurs heures ---

const LIFE = ['frotte le pont au vinaigre', 'recoud une voile, les pieds dans le vide', 'pêche derrière le navire, sans y croire', 'compte les biscuits et les charançons', 'écoute quelqu’un jurer qu’il a vu une sirène', 'monte au mât regarder encore', 'pompe l’eau de la cale', 'joue sa part du butin aux dés'];
/** Sur un navire à machines, personne ne monte plus au mât. */
const STEAM = ['graisse un palier, et chante avec la machine', 'fait le tour du pont, toujours dans le même sens', 'écrit une lettre à poster on ne sait où', 'compte les caisses de la cale, encore une fois', 'regarde la fumée partir en arrière', 'joue aux dominos dans la salle des machines', 'repeint une rambarde que la mer a déjà repeinte', 'prend le quart, avec un café et rien à voir'];
export function aboardHour(p: People, i: number, t: Tribe, W: number, tick: number): void {
  const e = t.expeditions.find((o) => o.crew.includes(i))!, night = tick % 24 < 5;
  p.hunger[i] = e.food > 0 ? Math.min(p.hunger[i], 0.4) : Math.min(p.hunger[i], 0.9);
  p.thirst[i] = Math.min(p.thirst[i], 0.4);
  p.cold[i] = Math.min(p.cold[i], 0.4);
  p.boredom[i] = p.loneliness[i] = 0;
  p.fatigue[i] = 0.3;
  const [x, y] = pointAt(e, goneAt(e, tick));
  if (e.state === 'mer') {
    p.x[i] = p.targetX[i] = ((x % W) + W) % W;
    p.y[i] = p.targetY[i] = y;
    p.action[i] = night ? Action.Sleep : Action.Explore;
    p.reason[i] = night ? `dort dans ${e.pace ? 'sa couchette' : 'un hamac'}, ${him(p, i, 'bercé', 'bercée')} par ${e.pace ? 'les machines' : 'la houle'}` : i === e.lead ? (e.back ? `cherche sur la carte le chemin de ${nameOf(t)}` : e.stale > 38 ? 'promet la terre pour demain, comme hier' : 'mesure la hauteur du soleil, et note tout') : e.stale > FRESH && !t.lemons ? 'n’arrive plus à mâcher son biscuit' : (e.pace ? STEAM : LIFE)[Math.floor(hash(i, Math.floor(tick / 6)) * LIFE.length)];
    return;
  }
  // À l'escale, sur la plage, autour des tonneaux.
  const land = p.sea!.landBeside(e.to)[0] ?? e.to, k = e.crew.indexOf(i), a = k * 2.4 + Math.floor(tick / 8) * 0.5, r = 0.05 + 0.02 * (k % 5);
  let lx = (land % W) + 0.5;
  lx = x + (lx - x - Math.round((lx - x) / W) * W) * 0.75;
  const ly = y + (Math.floor(land / W) + 0.5 - y) * 0.75;
  p.x[i] = p.targetX[i] = (((lx + Math.cos(a) * r) % W) + W) % W;
  p.y[i] = p.targetY[i] = ly + Math.sin(a) * r;
  p.action[i] = night ? Action.Sleep : k % 3 ? Action.Work : Action.Explore;
  p.reason[i] = night ? 'dort enfin sur quelque chose qui ne bouge pas' : i === e.lead ? 'dessine la côte, et invente des noms' : k % 3 ? 'remplit des tonneaux d’eau douce' : 'cherche des fruits que personne n’a jamais goûtés';
}

// --- Pour l'affichage ---

export interface VoyageView {
  id: number;
  tribe: number;
  goal: Goal;
  state: Expedition['state'];
  back: boolean;
  x: number;
  y: number;
  dx: number;
  dy: number;
  ships: number;
  fleet: number;
  crew: number;
  size: number;
  lead: number;
  name: string;
  food: number;
  days: number;
  stale: number;
  /** Le chemin déjà fait et ce qui reste de cette étape (x, y, x, y…). */
  wake: number[];
}
export function voyageViews(p: People, tick: number): VoyageView[] {
  const out: VoyageView[] = [];
  for (const t of p.tribes)
    for (const e of t.expeditions) {
      const d = goneAt(e, tick), [x, y, dx, dy] = pointAt(e, d), a = alongOf(e.path);
      const wake = e.path.filter((_, k) => a[k] < d && (k % 3 === 0 || k === 0)).flat();
      out.push({ id: e.id, tribe: t.id, goal: e.goal, state: e.state, back: e.back, x, y, dx, dy, ships: e.ships, fleet: e.fleet, crew: e.crew.length, size: e.size, lead: e.lead, name: p.names[e.lead] ?? '', food: Math.max(0, Math.floor(e.food)), days: Math.floor((tick - e.left) / TICKS_PER_DAY), stale: e.stale, wake });
    }
  return out;
}
/** Les cartes de ceux qui en ont (avec ce que leurs navires voient en ce moment). */
export function atlases(p: People): { tribe: number; seen: Uint8Array }[] {
  const out: { tribe: number; seen: Uint8Array }[] = [];
  for (const t of p.tribes) {
    if (!t.atlas || t.population <= 0) continue;
    const seen = t.atlas.slice();
    // 2 : vu par ses navires, mais pas encore raconté au port.
    for (const e of t.expeditions) for (let i = 0; i < seen.length; i++) if (!seen[i] && e.log[i]) seen[i] = 2;
    out.push({ tribe: t.id, seen });
  }
  return out;
}

export interface VoyagesView {
  done: number;
  lost: number;
  havens: number;
  girdler: string;
  lemons: boolean;
  /** La part du monde qui est sur sa carte (0..1). */
  known: number;
}
export const NO_VOYAGES: VoyagesView = { done: 0, lost: 0, havens: 0, girdler: '', lemons: false, known: 0 };
export function voyagesView(_p: People, t: Tribe): VoyagesView {
  if (!t.atlas) return NO_VOYAGES;
  let n = 0;
  for (const v of t.atlas) n += v;
  return { done: t.voyaged, lost: t.voyagesLost, havens: t.havens.length, girdler: t.girdler, lemons: t.lemons, known: n / t.atlas.length };
}
