import { boost } from './genius';
import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { DAYS_PER_SEASON, SEASONS, TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { worthTelling } from '../events/news';
import { KNOWS } from '../mind/learning';
import { inland, seaward } from '../modern/outport';
import { bygone, shutIn } from '../modern/state';
import { type Rig, SAIL_RANGE } from '../world/sea';
import { waterways } from '../world/waterways';
import { lighthouse } from './monuments';
import type { World } from '../world/world';
import { knowsArt } from './scholars';
import { isVillage } from './cohesion';
import { shareSkills } from './contact';
import { atWar, remember, traded } from './diplomacy';
import { catchDisease } from './disease';
import { farmRadius } from './homes';
import { honor } from './prestige';
import { swap, vassalsOf } from './realm';
import { borrowWord, understanding } from './speech';
import { Job, countJob } from './trades';
import { rides } from './war';

/**
 * La mer : un mur pour qui marche, un chemin pour qui a des bateaux.
 *
 * Lois du monde : sur l'eau on porte bien plus lourd et bien plus loin qu'à dos d'homme. Une pirogue ne quitte
 * pas la côte ; une voile traverse. L'hiver, les tempêtes prennent des navires et leurs équipages.
 *
 * Le reste en découle, sans que personne ne le décide d'avance :
 * - un village au bord de la mer, avec des pirogues et du grain, bâtit un port et nourrit des marins ;
 * - ses marins rencontrent des peuples qu'aucun marcheur n'aurait trouvés, échangent, et ramènent leurs savoirs
 *   (c'est ainsi que l'alphabet des Phéniciens est arrivé chez les Grecs), mais aussi leurs fièvres ;
 * - quand la terre ne suffit plus, on embarque avec des braises du foyer : une colonie naît sur un autre rivage,
 *   libre, mais attachée à sa cité mère ;
 * - ce qui se fait de proche en proche (tribut, serment, guerre) peut se faire par-dessus la mer.
 */
export function freshSeafaring() {
  return {
    /** Le port, de 0 (rien) à 1 (achevé), les navires en état (la partie entière compte), et la case de mer où ils mouillent (-1 : pas au bord de la mer). */
    port: 0,
    ships: 0,
    harbour: -1,
    /** Routes de mer vers d'autres villages, de 0 à 1 selon l'usage, rangées chez la tribu au plus petit numéro. */
    seaRoutes: {} as Record<number, number>,
    /** La cité mère, si cette tribu est née d'un départ en mer (-1 sinon). */
    metropolis: -1,
    /** Ses navires relient bien des rivages : le jeu la reconnaît comme une puissance de la mer. */
    seaPower: false,
    /** Ce que la chronique a déjà raconté. */
    seaTold: 0,
  };
}

const TOLD_COLONY = 1;
const TOLD_WRECK = 2;

/** Une case de mer fatigue bien moins qu'une case à pied : ce que « loin » veut dire pour qui a des navires. */
const SEA_EASE = 0.28;
const OCEAN_EASE = 0.08;
/** Une ligne de mer régulière. */
export const SEA_LANE = 0.3;
/** Tant de rivages reliés font une puissance de la mer ; elle cesse de l'être en dessous de la moitié. */
const SEA_POWER = 4;
const VOYAGE_DAYS = 10;

/** Peut-elle prendre la mer ? */
export const sails = (t: Tribe) => t.port >= 0.5 && t.ships >= 1;

/** Avec quels bateaux ces deux-là se rejoignent-ils ? On ne traverse l'océan que vers quelqu'un que l'on sait là (voir voyages.ts). */
export function rigOf(_p: People, A: Tribe, B: Tribe): Rig {
  const a = sails(A), b = sails(B), has = (s: 'sail' | 'caravel') => (a && A.found.includes(s)) || (b && B.found.includes(s));
  if (A.relations[B.id] !== undefined && has('caravel')) return 'haute';
  return has('sail');
}

/** Distance ressentie d'un village à l'autre par la mer (Infinity : aucun des deux n'a de navires pour y aller). */
export function seaLeg(p: People, A: Tribe, B: Tribe): number {
  if (!p.sea || A.harbour < 0 || B.harbour < 0) return Infinity;
  const a = sails(A), b = sails(B);
  if (!a && !b) return Infinity;
  const [from, to] = a ? [A, B] : [B, A];
  const rig = rigOf(p, A, B);
  const far = p.sea.distance(from.harbour, to.harbour, rig);
  // En haute mer, le vent pousse jour et nuit : loin sur la carte, mais pas si loin pour qui y va.
  return Math.min(far, SAIL_RANGE) * SEA_EASE + Math.max(0, far - SAIL_RANGE) * OCEAN_EASE + inland(p, A, p.sea.width) + inland(p, B, p.sea.width);
}

/** Distance ressentie par la terre : à cheval, tout est plus près. */
const landLeg = (A: Tribe, B: Tribe, W: number) => dist(A.campX, A.campY, B.campX, B.campY, W) * (rides(A) || rides(B) ? 0.75 : 1);

/** Distance ressentie, à pied, à cheval ou en bateau : on prend le plus court. */
export const wayTo = (p: People, A: Tribe, B: Tribe, W: number) => Math.min(landLeg(A, B, W), seaLeg(p, A, B));

/** Est-ce par la mer qu'on y va ? */
export const goesBySea = (p: People, A: Tribe, B: Tribe, W: number) => seaLeg(p, A, B) < landLeg(A, B, W);

export const laneBetween = (A: Tribe, B: Tribe) => (A.id < B.id ? A.seaRoutes[B.id] : B.seaRoutes[A.id]) ?? 0;

/** Reçoit-elle par les routes ou par la mer ce qui manque à son pays (l'étain du bronze, par exemple) ? */
export function trafficOf(p: People, t: Tribe): number {
  let best = 0;
  for (const o of p.tribes) if (o !== t && o.population > 0) best = Math.max(best, laneBetween(t, o), (t.id < o.id ? t.roads[o.id] : o.roads[t.id]) ?? 0);
  return best;
}

export const coloniesOf = (p: People, t: Tribe) => p.tribes.filter((c) => c.metropolis === t.id && c.population > 0);

/** Une fois par jour : bateaux, voyages, puissances de la mer. */
export function dailySea(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number, W: number, H: number): void {
  if (!p.sea) return;
  const alive = p.tribes.filter((t) => t.population > 0);
  for (const t of alive) {
    t.harbour = p.sea.harbour(t.campX, t.campY);
    // Une ville de l'intérieur peut avoir bâti son port ailleurs.
    if (t.harbour < 0 && t.modern.outport.built >= 1) t.harbour = t.modern.outport.cell;
  }
  for (const t of alive) {
    if (!t.port) continue;
    if (t.harbour < 0 || !isVillage(t)) {
      t.port = t.ships = 0;
      continue;
    }
    t.port = Math.max(0, t.port - 0.0002);
    const crew = countJob(p, t, Job.Sailor);
    // On en construit tant qu'il y a des bras et du monde à embarquer ; un vieux navire finit par pourrir.
    const fleet = t.port >= 0.5 && t.found.includes('boat') ? boost(t, 'mer', 0.25) * Math.min(t.found.includes('caravel') ? 18 : 12, 1 + t.population / 25 + crew) : 0;
    t.ships = t.ships < fleet ? Math.min(fleet, t.ships + 0.006 * (0.5 + crew) * boost(t, 'mer', 0.6)) : Math.max(fleet, t.ships * 0.998);
    if ((day + t.id) % VOYAGE_DAYS === 0 && sails(t) && !shutIn(t)) voyages(p, t, alive, crew, rng, chronicle, tick, H);
    if ((day + t.id) % 30 === 0) seaPower(p, t, chronicle, tick, W);
  }
  // Une ligne que personne ne prend plus s'oublie.
  for (const t of alive)
    for (const key in t.seaRoutes) if ((t.seaRoutes[key] *= 0.9985) < 0.03 || p.tribes[Number(key)].population <= 0) delete t.seaRoutes[key];
}

/** L'hiver, la mer est mauvaise (la saison s'inverse de l'autre côté de l'équateur). */
function stormy(tick: number, y: number, H: number): boolean {
  const season = Math.floor(tick / (TICKS_PER_DAY * DAYS_PER_SEASON)) % SEASONS.length;
  return season === (y < H / 2 ? 3 : 1);
}

function voyages(p: People, A: Tribe, alive: Tribe[], crew: number, rng: Rng, chronicle: Chronicle, tick: number, H: number): void {
  const chief = leaderOf(p, A);
  const storm = stormy(tick, A.campY, H);
  // Un village prudent tire ses bateaux au sec pour l'hiver.
  if (storm && chief >= 0 && rng.chance(0.4 + 0.6 * p.caution[chief])) return;
  const zeal = 0.4 + 0.3 * Math.min(4, crew);
  for (const B of alive) {
    if (B === A || atWar(A, B) || shutIn(B)) continue;
    const far = seaLeg(p, A, B);
    if (far === Infinity) continue;
    const known = A.relations[B.id];
    if (known === undefined) {
      if (rng.chance((0.04 * zeal) / (1 + 0.3 * far))) meetBySea(p, A, B, rng, chronicle, tick);
      continue;
    }
    if (known < -0.3 || A.ships < 1 || !rng.chance((0.3 * zeal) / (1 + 0.35 * far))) continue;
    if (rng.chance(0.0007 * (far / SEA_EASE) * (A.found.includes('caravel') ? 0.5 : A.found.includes('sail') ? 1 : 1.5) * (storm ? 5 : 1) * (lighthouse(p, A) || lighthouse(p, B) ? 0.4 : 1) * (knowsArt(A, 'ciel', 2) ? 0.6 : 1) * (A.found.includes('compass') ? 0.6 : 1))) wreck(p, A, B, storm, rng, chronicle, tick);
    else land(p, A, B, rng, chronicle, tick);
  }
}

function meetBySea(p: People, A: Tribe, B: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  A.relations[B.id] = B.relations[A.id] = 0.15;
  const kin = A.language === B.language;
  chronicle.add(
    tick,
    kin
      ? `Des marins de la tribu ${A.name} retrouvent sur un autre rivage la tribu ${B.name}, issue des mêmes ancêtres.`
      : `Des marins de la tribu ${A.name} longent des côtes inconnues et accostent chez la tribu ${B.name}, dont personne n'avait jamais entendu parler.`,
    A.id,
  );
  catchDisease(A, B, rng, chronicle, tick, p);
}

/** Les navires de A arrivent chez B : on échange des biens, des savoirs, des mots, et parfois une fièvre. */
function land(p: People, A: Tribe, B: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const [lo, hi] = A.id < B.id ? [A, B] : [B, A];
  const lane = lo.seaRoutes[hi.id] ?? 0;
  lo.seaRoutes[hi.id] = lane + (1 - lane) * 0.06;
  // Une route qui faiblit puis reprend reste la même route : on ne la raconte qu'une fois.
  const known = `mer ${hi.id}`;
  if (lo.seaRoutes[hi.id] >= SEA_LANE && !lo.routesTold.includes(known)) lo.routesTold.push(known), chronicle.add(tick, `Les navires des tribus ${A.name} et ${B.name} vont et viennent chaque année : c'est une route de mer.`, A.id);

  // Un navire porte ce que vingt porteurs ne porteraient pas. Le grain venu de loin nourrit des bouches que la terre d'ici ne nourrirait pas.
  const load = 2 * Math.min(2, A.ships);
  const [rich, poor] = A.grain / A.population > B.grain / B.population ? [A, B] : [B, A];
  const got = swap(poor, rich, load);
  if (got) {
    poor.flow += got.grain * 0.45;
    traded(A, B, got.what, chronicle, tick, [`les marins de la tribu ${A.name}`, `la tribu ${B.name}`], !worthTelling(p, A, B));
  } else {
    remember(A, B, 'troc', 0.04, 'leurs navires et les nôtres se connaissent', tick, 0.8);
    remember(B, A, 'troc', 0.04, 'leurs navires et les nôtres se connaissent', tick, 0.8);
  }

  const u = 0.25 + 0.75 * understanding(A, B);
  const crew = (p.members[A.id] ?? []).filter((i) => p.alive[i] && p.army[i] < 0 && p.age[i] >= 14 && (p.job[i] === Job.Sailor || p.know.boat[i] >= KNOWS));
  const hosts = (p.members[B.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 14);
  if (crew.length && hosts.length) {
    const i = crew[rng.int(crew.length)], j = hosts[rng.int(hosts.length)];
    shareSkills(p, i, j, A, B, u, chronicle, tick);
    shareSkills(p, j, i, B, A, u, chronicle, tick);
    honor(p, i, 0.02, 'a traversé la mer');
  }
  if (rng.chance(0.03)) borrowWord(A, B, rng);
  if (rng.chance(0.03)) borrowWord(B, A, rng);
  catchDisease(A, B, rng, chronicle, tick, p);
}

function wreck(p: People, A: Tribe, B: Tribe, storm: boolean, rng: Rng, chronicle: Chronicle, tick: number): void {
  A.ships = Math.max(0, A.ships - 1);
  const crew = (p.members[A.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 14 && p.age[i] <= 55 && p.army[i] < 0 && (p.job[i] === Job.Sailor || p.know.boat[i] >= KNOWS));
  const lost: number[] = [];
  for (let k = 1 + rng.int(3); k > 0 && crew.length; k--) lost.push(...crew.splice(rng.int(crew.length), 1));
  for (const i of lost) p.lostAtSea.add(i);
  if (!lost.length || (A.seaTold & TOLD_WRECK && lost.length < 3)) return;
  A.seaTold |= TOLD_WRECK;
  chronicle.add(tick, `Un navire de la tribu ${A.name}, parti chez la tribu ${B.name}, ne revient pas${storm ? ' : une tempête d’hiver l’a pris' : ''}. On ne reverra plus ${lost.map((i) => p.names[i]).join(', ')}.`, A.id);
}

/** Combien d'autres rivages ses navires tiennent-ils ensemble ? */
function seaPower(p: People, t: Tribe, chronicle: Chronicle, tick: number, W: number): void {
  const tied = new Set<number>();
  for (const c of coloniesOf(p, t)) if ((c.relations[t.id] ?? 0) > 0.2 && seaLeg(p, t, c) < Infinity) tied.add(c.id);
  for (const v of vassalsOf(p, t)) if (goesBySea(p, t, v, W)) tied.add(v.id);
  for (const o of p.tribes) if (o !== t && o.population > 0 && laneBetween(t, o) >= SEA_LANE) tied.add(o.id);
  const name = t.city || `la tribu ${t.name}`;
  // Quelques voiles ne font plus une puissance quand des vapeurs et des murs de fer passent au large.
  if (!bygone(t) && p.tribes.some((o) => o.population > 0 && bygone(o) && o.harbour >= 0)) {
    if (t.seaPower && worthTelling(p, t)) chronicle.add(tick, `Les navires de ${name} vont toujours de port en port. Mais ce qui passe au large fume, et ne se penche plus dans le vent : personne n’appelle encore cela une puissance de la mer.`, t.id);
    t.seaPower = false;
  } else if (!t.seaPower && tied.size >= SEA_POWER && t.found.includes('sail')) {
    t.seaPower = true;
    chronicle.add(tick, `Des voiles de ${name} dans chaque port : ses navires relient ${tied.size} autres rivages. C'est une puissance de la mer.`, t.id);
  } else if (t.seaPower && tied.size < SEA_POWER / 2) {
    t.seaPower = false;
    chronicle.add(tick, `Les navires de ${name} ne relient plus grand monde : sa puissance sur la mer est passée.`, t.id);
  }
}

/** Un rivage où fonder une colonie : libre, fertile, à portée de navire. Renvoie le camp et la qualité de la terre. */
export function colonySite(p: People, t: Tribe, world: World, rng: Rng): { x: number; y: number; score: number } | null {
  if (!p.sea || !sails(t) || t.harbour < 0) return null;
  const withSail = t.found.includes('sail');
  const shores = p.sea.landings(t.harbour, withSail);
  const water = waterways(world), W = world.width;
  let best: { x: number; y: number; score: number } | null = null;
  for (let k = 0; k < 80 && shores.length; k++) {
    const at = shores[rng.int(shores.length)];
    const beside = p.sea.landBeside(at);
    const j = beside[rng.int(beside.length)];
    const spot = water.campSpot(j);
    if (!spot || p.sea.harbour(spot[0], spot[1]) < 0) continue;
    if (p.tribes.some((o) => o.population > 0 && dist(spot[0], spot[1], o.campX, o.campY, W) < (o === t ? 5 : 3))) continue;
    const far = p.sea.distance(t.harbour, at, withSail);
    const score = world.plants[j] + world.game[j] + (world.freshwater[j] >= 45 ? 120 : 0) + rng.next() * 30 - 1.2 * far;
    if (!best || score > best.score) best = { x: spot[0], y: spot[1], score };
  }
  return best;
}

/** Ceux qui s'embarquent emportent de quoi recommencer : du grain, des bêtes, et des braises du foyer commun. */
export function foundColony(p: People, mother: Tribe, colony: Tribe, founder: number, count: number, chronicle: Chronicle, tick: number): void {
  colony.metropolis = mother.id;
  colony.harbour = p.sea!.harbour(colony.campX, colony.campY);
  mother.ships = Math.max(0, mother.ships - 1);
  colony.ships = 1;
  const grain = Math.min(mother.grain * 0.25, 20 * colony.population);
  mother.grain -= grain;
  mother.reserved = Math.min(mother.reserved, mother.grain);
  colony.grain = grain;
  const beasts = Math.floor(Math.min(4, mother.herd * 0.2));
  mother.herd -= beasts;
  colony.herd = beasts;
  const embers = mother.campFire > 0;
  if (embers) colony.campFire = mother.campFire;
  for (const i of p.members[colony.id]) {
    p.x[i] = p.targetX[i] = colony.campX;
    p.y[i] = p.targetY[i] = colony.campY;
    p.provisions[i] = 1;
  }
  remember(colony, mother, 'mere', 0.6, 'ils sont notre cité mère', tick, 1);
  remember(mother, colony, 'mere', 0.6, 'nos enfants y ont porté notre foyer', tick, 1);
  colony.relations[mother.id] = mother.relations[colony.id] = 0.8;
  const [lo, hi] = mother.id < colony.id ? [mother, colony] : [colony, mother];
  lo.seaRoutes[hi.id] = 0.2;
  const again = mother.seaTold & TOLD_COLONY;
  mother.seaTold |= TOLD_COLONY;
  honor(p, founder, 0.6, 'a fondé une colonie de l’autre côté de la mer');
  chronicle.add(
    tick,
    `${p.names[founder]} embarque avec ${count} autres sur les navires de la tribu ${mother.name}${embers ? ', des braises du foyer commun gardées au fond d’un pot' : ''}. Sur un autre rivage, ils fondent la tribu ${colony.name}${again ? '' : " : c'est la première colonie"}.`,
    colony.id,
  );
}

/** Ce que l'affichage montre de la vie en mer d'une tribu. */
export interface SeaView {
  port: number;
  ships: number;
  /** Case de mer où mouillent ses navires (-1 : aucune), et s'ils ont des voiles. */
  harbour: number;
  sail: boolean;
  /** Des caravelles, et des galions à canons. */
  caravel: boolean;
  galleon: boolean;
  /** Routes de mer vers d'autres villages (rangées une seule fois par paire) : numéro et usage (0..1). */
  lanes: [number, number][];
  /** Cité mère (-1 : aucune) et colonies. */
  mother: number;
  colonies: number[];
  power: boolean;
  /** L'avant-port d'une ville de l'intérieur : sa place, son rayon, son nom, et où en sont les quais (0..1). */
  out?: { x: number; y: number; r: number; name: string; built: number };
}

function outView(t: Tribe): NonNullable<SeaView['out']> {
  const { x, y, tile, name, built } = t.modern.outport, f = t.farms.find((o) => o.tile === tile);
  return { x, y, name, built, r: farmRadius(f ?? { homes: 1 }) };
}

export function seaView(p: People, t: Tribe): SeaView {
  return {
    port: t.port,
    ships: Math.floor(t.ships),
    harbour: t.harbour,
    sail: t.found.includes('sail'),
    caravel: t.found.includes('caravel'),
    galleon: t.found.includes('gunport'),
    lanes: Object.entries(t.seaRoutes).filter(([id, r]) => r > 0.05 && p.tribes[Number(id)].population > 0).map(([id, r]) => [Number(id), r]),
    mother: t.metropolis >= 0 && p.tribes[t.metropolis].population > 0 ? t.metropolis : -1,
    colonies: coloniesOf(p, t).map((c) => c.id),
    power: t.seaPower,
    ...(t.modern.outport.cell >= 0 && (t.harbour < 0 || seaward(t)) && { out: outView(t) }),
  };
}
