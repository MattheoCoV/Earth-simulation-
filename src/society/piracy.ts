import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { DAYS_PER_SEASON, SEASONS, TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { awake } from '../borders/state';
import { KNOWS } from '../mind/learning';
import { ironclad } from '../modern/state';
import type { World } from '../world/world';
import { kitPower } from './arms';
import { enslave, isCaptive, isFree, moveTo } from './bondage';
import { isVillage } from './cohesion';
import { allied, atWar, avgHunger, remember } from './diplomacy';
import { plunder, unload } from './goods';
import { gain } from './pacts';
import { will } from './polity';
import { honor } from './prestige';
import { sameRealm } from './realm';
import { goesBySea, sails, wayTo, rigOf } from './seafaring';
import { Job, countJob } from './trades';
import { equipment, fighter } from './war';

/**
 * La mer disputée : pirates, rançons, navires de guerre et batailles sur l'eau.
 *
 * Lois du monde :
 * - un navire chargé passe devant une côte pauvre ; on le voit venir, il va lentement et peu de gens le gardent. Qui a faim, ou qui est
 *   hardi et peu scrupuleux, finit par aller le prendre. C'est un métier où l'on entre petit à petit, et dont on sort quand il ne paie plus ;
 * - un marin pris vaut plus vivant que mort : on le rend contre rançon. Jules César, pris vers 75 avant notre ère, est resté trente-huit
 *   jours chez des pirates, a trouvé leur prix trop bas pour lui, a payé, puis est revenu les prendre ;
 * - qui vit de la mer et s'y fait voler bâtit des navires qui ne portent que des rameurs et des soldats. Ils escortent, ils patrouillent,
 *   et là où ils passent, la piraterie recule ;
 * - une armée qui vient par la mer est lourde, serrée et malade : le meilleur endroit pour l'arrêter est l'eau, juste devant la côte.
 *   Vers 1175 avant notre ère, l'Égypte arrête ainsi les Peuples de la mer à l'entrée du Nil, avec des archers sur la rive.
 */
export function freshPiracy() {
  return {
    /** À quel point elle vit de ce qu'elle prend sur l'eau (0..1), et jusqu'à quand elle n'ose plus. */
    piracy: 0,
    cowed: 0,
    /** Ce que les pirates lui ont pris ces derniers temps (0..1), et ses navires de guerre (la partie entière compte). */
    preyed: 0,
    galleys: 0,
    /** Ce que la chronique a déjà raconté. */
    pirateTold: 0,
  };
}

export type PiracyState = ReturnType<typeof freshPiracy>;

const TOLD_PIRATE = 1;
const TOLD_GALLEY = 2;
const TOLD_CALM = 4;
/** On lui a déjà pris un navire. */
const ROBBED = 8;

/** Un combat sur l'eau : deux flottes, et l'heure à laquelle chaque navire coule. */
export interface SeaFight {
  id: number;
  kind: 'abordage' | 'bataille';
  x: number;
  y: number;
  /** Direction de a vers b. */
  dx: number;
  dy: number;
  a: number;
  b: number;
  shipsA: number;
  shipsB: number;
  /** Chaque camp a-t-il des voiles ? */
  sailA: boolean;
  sailB: boolean;
  start: number;
  end: number;
  /** Navires perdus : le camp (0 : a, 1 : b), le tick, et ceux qui se noient avec lui. */
  sunk: { side: 0 | 1; at: number; men: number[] }[];
  won: boolean;
  /** L'armée arrêtée en mer (-1 : aucune). */
  army: number;
  /** Ce que la chronique racontera quand ce sera fini. */
  tale?: string;
}

/** Un prisonnier que l'on rendra contre rançon. */
export interface Ransom {
  who: number;
  home: number;
  by: number;
  due: number;
  price: number;
  tries: number;
}

/** À partir de là, on parle de pirates. */
export const PIRATE = 0.35;
/** Portée d'un repaire, en cases de mer autour de son port. */
const LOOKOUT = 7;
/** Ce que coûte un navire de guerre, en charges de bois, et combien d'hommes il embarque. */
const KEEL = 14;
const CREW = 9;
const MAX_GALLEYS = 8;
/** On se bat sur l'eau pendant une demi-journée ; un abordage est plus court. */
export const FIGHT_HOURS = 9;
/** Avant le choc, les deux flottes se rangent. */
export const FORM = 3;
const BOARD_HOURS = 5;
/** Un combat reste dans les mémoires (et sur la carte) quarante jours. */
const KEEP = 40 * TICKS_PER_DAY;
const YEAR = 360 * TICKS_PER_DAY;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const isPirate = (t: Pick<Tribe, 'piracy'>) => t.piracy >= PIRATE;
const place = (t: Tribe) => t.city || `la tribu ${t.name}`;
const ofPlace = (t: Tribe) => (t.city ? `de ${t.city}` : `de la tribu ${t.name}`);

/** Une fois par jour : la tentation, les prises, les rançons, les chantiers navals. */
export function dailyPiracy(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  p.seaFights = p.seaFights.filter((f) => tick - f.end < KEEP);
  payRansoms(p, chronicle, tick);
  if (!p.sea) return;
  const alive = p.tribes.filter((t) => t.population > 0);
  for (const t of alive) {
    t.preyed *= 0.996;
    if (t.harbour < 0 || t.port < 0.5) {
      t.piracy *= 0.98;
      t.galleys = 0;
      continue;
    }
    shipyard(p, t, alive, world, chronicle, tick);
    if ((day + t.id * 7) % 30 === 0) temptation(p, t, alive, world, chronicle, tick);
    if (isPirate(t) && (day + t.id) % 10 === 0) prowl(p, t, alive, world, rng, chronicle, tick);
    if ((day + t.id) % 90 === 0) calmSea(p, t, chronicle, tick);
  }
}

// --- Vivre de ce qui passe ---

interface Passing {
  a: Tribe;
  b: Tribe;
  use: number;
  x: number;
  y: number;
}

/** Les routes de mer des autres qui passent en vue de son port, et le point où l'on peut les couper. */
function passing(p: People, t: Tribe, alive: Tribe[], world: World): Passing[] {
  const W = world.width, sea = p.sea!, hx = (t.harbour % W) + 0.5, hy = Math.floor(t.harbour / W) + 0.5;
  const out: Passing[] = [];
  for (const a of alive)
    for (const key in a.seaRoutes) {
      const b = p.tribes[Number(key)], use = a.seaRoutes[key];
      if (a === t || b === t || b.population <= 0 || use < 0.08 || a.harbour < 0 || b.harbour < 0) continue;
      let best = LOOKOUT, at: [number, number] | null = null;
      for (const [x, y] of sea.path(a.harbour, b.harbour, rigOf(p, a, b))) {
        const d = dist(x, y, hx, hy, W);
        if (d < best) (best = d), (at = [x, y]);
      }
      if (at) out.push({ a, b, use, x: ((at[0] % W) + W) % W, y: at[1] });
    }
  return out;
}

/** On ne vole pas les siens. */
const friends = (p: People, t: Tribe, o: Tribe) => allied(t, o) || sameRealm(p, t, o) || t.metropolis === o.id || o.metropolis === t.id;

function temptation(p: People, t: Tribe, alive: Tribe[], world: World, chronicle: Chronicle, tick: number): void {
  const was = isPirate(t);
  const soul = will(p, t);
  let pull = 0;
  if (sails(t) && isVillage(t) && t.besieged < 0 && tick >= t.cowed) {
    const prey = passing(p, t, alive, world).filter((l) => !friends(p, t, l.a) || !friends(p, t, l.b));
    const rich = clamp01(prey.reduce((s, l) => s + l.use, 0));
    // Des navires de guerre sur cette route, et l'on réfléchit à deux fois.
    const watch = new Set(prey.flatMap((l) => [l.a, l.b]));
    const patrol = [...watch].reduce((s, o) => s + Math.floor(o.galleys), 0);
    const need = clamp01(1.3 * avgHunger(p, t) + (t.grain + t.store < 1.5 * t.population ? 0.3 : 0) + (t.silver < 0.3 * t.population ? 0.15 : 0));
    pull = (rich * (0.38 + need) * (1 - 0.6 * soul.caution) * (1.15 - soul.generosity)) / (1 + 0.35 * patrol);
  }
  t.piracy = clamp01(t.piracy + (pull > 0.26 ? 0.12 * pull + 0.02 : -0.03));
  if (!was && isPirate(t) && !(t.pirateTold & TOLD_PIRATE)) {
    t.pirateTold |= TOLD_PIRATE;
    const chief = leaderOf(p, t);
    chronicle.add(tick, `Trop de navires chargés passent devant ${place(t)}, et ${avgHunger(p, t) > 0.4 ? 'on y a faim' : 'on y est pauvre'}. ${chief >= 0 ? `${p.names[chief]} laisse faire` : 'On laisse faire'} : ses marins vont maintenant à leur rencontre, et pas pour commercer.`, t.id);
  }
}

const sailorsOf = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.army[i] < 0 && isFree(p, i) && p.age[i] >= 14 && p.age[i] <= 55 && (p.job[i] === Job.Sailor || p.know.boat[i] >= KNOWS));

/** La mauvaise saison : même un pirate reste à terre. */
const rough = (tick: number, y: number, H: number) => Math.floor(tick / (TICKS_PER_DAY * DAYS_PER_SEASON)) % SEASONS.length === (y < H / 2 ? 3 : 1);

function prowl(p: People, t: Tribe, alive: Tribe[], world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!sails(t) || t.besieged >= 0 || rough(tick, t.campY, world.height)) return;
  const lanes = passing(p, t, alive, world);
  if (!lanes.length) return;
  const l = lanes[rng.int(lanes.length)];
  const owners = [l.a, l.b].filter((o) => o.ships >= 1 && !friends(p, t, o));
  if (!owners.length || !rng.chance(0.3 * t.piracy * Math.min(1, 2 * l.use))) return;
  const V = owners[rng.int(owners.length)], other = V === l.a ? l.b : l.a;
  const crew = sailorsOf(p, V), band = sailorsOf(p, t);
  if (!crew.length || !band.length) return;
  const guarded = V.galleys >= 1 && rng.chance(Math.min(0.75, 0.3 * Math.floor(V.galleys)));
  // Du haut des rochers, on allume un feu, et le marchand a le temps de rentrer.
  const warned = p.borders.list.some((o) => o.tribe === V.id && o.why === 'cote' && awake(o) && dist(o.x, o.y, l.x, l.y, world.width) < 5) ? 0.25 : 0;
  const edge = 0.15 * (clamp01(t.arms / Math.max(1, 0.2 * t.population)) - clamp01(V.arms / Math.max(1, 0.2 * V.population)));
  const won = rng.chance((guarded ? 0.28 : 0.82) + edge - warned);
  const old = (V.memory[t.id] ?? []).some((m) => m.key === 'pirates' && m.w < -0.15);
  const angle = rng.next() * Math.PI * 2;
  const f: SeaFight = {
    id: p.nextArmy++, kind: 'abordage', x: l.x, y: l.y, dx: Math.cos(angle), dy: Math.sin(angle), a: t.id, b: V.id,
    shipsA: Math.min(2, Math.floor(t.ships)), shipsB: guarded ? 2 : 1, sailA: t.found.includes('sail'), sailB: V.found.includes('sail'),
    start: tick, end: tick + BOARD_HOURS, sunk: [], won, army: -1,
  };
  p.seaFights.push(f);
  const [lo, hi] = l.a.id < l.b.id ? [l.a, l.b] : [l.b, l.a];
  if (lo.seaRoutes[hi.id]) lo.seaRoutes[hi.id] *= won ? 0.88 : 0.97;
  if (!won) {
    // Une escorte les attendait, ou l'équipage s'est bien défendu.
    const men = pick(band, 1 + rng.int(2), rng);
    f.sunk.push({ side: 0, at: tick + BOARD_HOURS - 1, men });
    t.piracy = clamp01(t.piracy - (guarded ? 0.12 : 0.05));
    remember(V, t, 'pirates', -0.15, 'ils ont attaqué nos navires', tick, 1.6);
    if (guarded || !old) chronicle.add(tick, `Des navires de la tribu ${t.name} attaquent un marchand ${ofPlace(V)}. ${guarded ? 'Deux navires de guerre l’accompagnaient' : 'Son équipage se défend à coups de rames'} : un des assaillants coule avec ${men.map((i) => p.names[i]).join(' et ')}.`, V.id);
    return;
  }
  // Le navire change de mains, avec ce qu'il portait.
  V.ships = Math.max(0, V.ships - 1);
  t.ships = Math.min(12, t.ships + 1);
  const grain = Math.min(0.06 * V.grain, 6 + 10 * rng.next()), silver = Math.min(0.06 * V.silver, 12);
  V.grain -= grain;
  V.reserved = Math.min(V.reserved, V.grain);
  V.silver -= silver;
  t.grain += grain;
  t.silver += silver;
  unload(t, plunder(V, 0.08));
  t.piracy = clamp01(t.piracy + 0.04);
  V.preyed = clamp01(V.preyed + 0.3);
  V.pirateTold = (V.pirateTold | ROBBED) & ~TOLD_CALM;
  const chief = leaderOf(p, V);
  const taken = pick(crew.filter((i) => i !== chief || rng.chance(0.3)), 1 + rng.int(3), rng);
  for (const i of taken) {
    enslave(p, i, t, -1, tick);
    p.x[i] = p.targetX[i] = p.waterX[i] = t.campX;
    p.y[i] = p.targetY[i] = p.waterY[i] = t.campY;
    p.ransoms.push({ who: i, home: V.id, by: t.id, due: tick + (28 + rng.int(20)) * TICKS_PER_DAY, price: Math.round(6 + 10 * Math.min(3, p.prestige[i]) + 4 * rng.next()), tries: 0 });
  }
  remember(V, t, 'pirates', -0.4, 'leurs pirates prennent nos navires', tick, 1.6);
  remember(other, t, 'pirates', -0.1, 'leurs pirates vident la mer', tick, 0.8);
  if (old && !taken.some((i) => p.prestige[i] > 0.8)) return;
  chronicle.add(tick, `Un navire ${ofPlace(V)}, parti chez la tribu ${other.name}, est pris en mer par des pirates de la tribu ${t.name}, avec sa cargaison${taken.length ? `. Ils gardent ${taken.map((i) => p.names[i]).join(', ')} et font dire leur prix` : ''}.`, V.id);
}

function pick(from: number[], n: number, rng: Rng): number[] {
  const pool = [...from], out: number[] = [];
  while (out.length < n && pool.length) out.push(...pool.splice(rng.int(pool.length), 1));
  return out;
}

/** Le délai est passé : les siens paient, demandent du temps, ou n'ont rien. */
function payRansoms(p: People, chronicle: Chronicle, tick: number): void {
  if (!p.ransoms.length) return;
  p.ransoms = p.ransoms.filter((r) => {
    const home = p.tribes[r.home], by = p.tribes[r.by], i = r.who;
    if (!p.alive[i] || p.tribe[i] !== r.by || !isCaptive(p, i) || home.population <= 0) return false;
    if (tick < r.due) return true;
    const silver = home.silver >= 1.5 * r.price, grain = home.grain > 3 * r.price + home.population;
    if (!silver && !grain) {
      r.due = tick + 60 * TICKS_PER_DAY;
      if (++r.tries < 4) return true;
      chronicle.add(tick, `Personne n'a pu payer pour ${p.names[i]}, pris${p.sex[i] ? '' : 'e'} en mer par les pirates de la tribu ${by.name}. ${p.sex[i] ? 'Il' : 'Elle'} ne rentrera pas.`, home.id);
      return false;
    }
    const purse = silver ? 'silver' : 'grain';
    home[purse] -= r.price;
    by[purse] += r.price;
    home.reserved = Math.min(home.reserved, home.grain);
    moveTo(p, i, home, false);
    by.piracy = clamp01(by.piracy + 0.03);
    remember(home, by, 'pirates', -0.12, 'il a fallu payer pour revoir les nôtres', tick, 1.6);
    if (p.prestige[i] < 0.6) return false;
    // Quelqu'un de connu : il s'en souviendra, et il a vu le repaire.
    const he = p.sex[i] ? 'il' : 'elle';
    remember(home, by, 'pirates', -0.3 * (1 - p.caution[i]), `${p.names[i]} a promis de revenir les pendre`, tick, 1.6);
    chronicle.add(tick, `${p.names[i]} rentre après ${Math.round(38 + 60 * r.tries)} jours chez les pirates de la tribu ${by.name}, contre ${r.price} mesures ${silver ? 'd’argent' : 'de grain'}. ${p.caution[i] < 0.45 ? `Là-bas, ${he} a trouvé qu'on ${p.sex[i] ? 'le' : 'la'} vendait trop bon marché, et a promis de revenir les pendre` : `${he === 'il' ? 'Il' : 'Elle'} raconte où leurs navires sont cachés`}.`, home.id);
    return false;
  });
}

// --- Les navires de guerre ---

/** Combien de navires de guerre elle voudrait. */
function fleetWanted(p: People, t: Tribe, alive: Tribe[], world: World): number {
  if (!t.found.includes('sail') || !isVillage(t) || t.population < 60 || t.port < 0.7) return 0;
  const enemy = alive.some((o) => atWar(t, o) && o.harbour >= 0 && goesBySea(p, t, o, world.width) && wayTo(p, t, o, world.width) < 20);
  const why = (t.preyed > 0.15 ? 1 + 2 * t.preyed : 0) + (enemy ? 1.5 : 0) + (t.seaPower ? 1.5 : 0) + (isPirate(t) ? 0.7 : 0);
  return why ? Math.min(MAX_GALLEYS, Math.floor(why * Math.min(2, t.population / 110))) : 0;
}

function shipyard(p: People, t: Tribe, alive: Tribe[], world: World, chronicle: Chronicle, tick: number): void {
  if (ironclad(t)) return;
  const want = fleetWanted(p, t, alive, world);
  if (t.galleys >= want) return void (t.galleys = Math.max(want, t.galleys * 0.9985));
  const before = Math.floor(t.galleys), step = 0.012 * (1 + Math.min(4, countJob(p, t, Job.Sailor) + countJob(p, t, Job.Smith) / 2));
  if (t.wood < 4 + KEEL * step) return;
  t.wood -= KEEL * step;
  t.galleys = Math.min(want, t.galleys + step);
  if (Math.floor(t.galleys) === before || t.pirateTold & TOLD_GALLEY) return;
  t.pirateTold |= TOLD_GALLEY;
  if (!t.city && p.tribes.some((o) => o !== t && o.pirateTold & TOLD_GALLEY)) return;
  const hull = t.age >= 12 ? 'une coque de fer, des tourelles, et une cheminée que l’on voit de très loin' : t.age >= 9 ? 'deux ponts de canons, et des sabords que l’on ouvre tous ensemble' : "une coque étroite, des rameurs sur toute la longueur et une poutre à l'avant pour crever les autres";
  chronicle.add(tick, `${place(t)[0].toUpperCase()}${place(t).slice(1)} met à l'eau un navire qui ne portera jamais de grain : ${hull}. C'est son premier navire de guerre${t.preyed > 0.15 ? ', contre les pirates' : ''}.`, t.id);
}

/** Le repaire est pris : on brûle ses navires, et il se passe des années avant que quelqu'un ose recommencer. */
export function burnLair(p: People, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number): void {
  if (!isPirate(B)) return;
  B.piracy = 0;
  B.cowed = tick + 12 * YEAR;
  const n = Math.floor(B.ships) + Math.floor(B.galleys);
  B.ships = Math.min(1, B.ships);
  B.galleys = 0;
  B.pirateTold &= ~TOLD_PIRATE;
  let freed = 0;
  for (const r of p.ransoms) {
    const home = p.tribes[r.home];
    if (r.by !== B.id || !p.alive[r.who] || p.tribe[r.who] !== B.id || home.population <= 0) continue;
    moveTo(p, r.who, home, false);
    remember(home, A, 'libres', 0.4, 'ils ont délivré les nôtres des pirates', tick, 1);
    freed++;
  }
  p.ransoms = p.ransoms.filter((r) => r.by !== B.id);
  for (const o of p.tribes) if (o !== A && o !== B && o.population > 0 && o.preyed > 0.05) remember(o, A, 'mersure', 0.25, 'grâce à eux, la mer est sûre', tick, 0.8);
  chronicle.add(tick, `La tribu ${A.name} brûle ${n > 1 ? `les ${n} navires` : 'le navire'} des pirates ${ofPlace(B)}${freed ? ` et délivre ${freed} prisonnier${freed > 1 ? 's' : ''}` : ''}. La mer est plus sûre pour tout le monde.`, A.id);
}

/** À la paix, les pirates vaincus livrent leurs navires. */
export function strikeSails(p: People, W: Tribe, L: Tribe, tick: number): boolean {
  const n = Math.floor(L.ships);
  if (!n) return false;
  L.piracy = 0;
  L.cowed = tick + 12 * YEAR;
  L.ships -= n;
  if (W.port >= 0.5) W.ships = Math.min(12, W.ships + n);
  for (const r of p.ransoms) if (r.by === L.id && r.home === W.id && p.alive[r.who] && p.tribe[r.who] === L.id) moveTo(p, r.who, W, false);
  return true;
}

/** Quand plus aucun pirate ne guette, on le remarque. */
function calmSea(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  if (t.preyed > 0.02 || !(t.pirateTold & ROBBED) || t.pirateTold & TOLD_CALM || Math.floor(t.galleys) < 2 || !t.seaPower || p.tribes.some((o) => o.population > 0 && isPirate(o))) return;
  t.pirateTold |= TOLD_CALM;
  chronicle.add(tick, `Les navires de guerre ${ofPlace(t)} passent et repassent devant les côtes. Un marchand peut dormir en mer : il n'y a plus de pirates.`, t.id);
}

// --- La bataille sur l'eau ---

/** Ceux qui montent sur les navires pour défendre la côte. */
export function boarders(p: People, t: Tribe, places: number): number[] {
  const able = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.army[i] < 0 && !isCaptive(p, i) && p.age[i] >= 15 && p.age[i] <= 52 && p.health[i] > 0.5 && (p.sex[i] === 1 || p.job[i] === Job.Sailor));
  const ready = (i: number) => (p.job[i] === Job.Soldier ? 2 : p.job[i] === Job.Sailor ? 1.5 : 0) - p.caution[i];
  return able.sort((a, b) => ready(b) - ready(a)).slice(0, Math.min(places, Math.ceil(able.length * 0.7)));
}

/** L'armée qui arrive, vue par ceux qui défendent leur côte. */
export interface Landing {
  id: number;
  men: number[];
  might: number;
  ships: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/**
 * Une flotte ennemie est en vue de la côte de T. Si T a des navires et assez d'audace, elle va à sa rencontre.
 * Renvoie le combat, ou null si elle attend derrière ses murs.
 */
/** Une bordée de canons par les sabords : on ne s'approche plus pour sauter à bord. */
const broadside = (t: Tribe) => (t.found.includes('gunport') ? 1 + 0.25 * Math.min(4, t.kit.cannons) : 1);

/** Une part des navires d'un camp coule, à des heures différentes, avec une part de ceux qui sont à bord. */
export function sink(f: SeaFight, side: 0 | 1, men: number[], part: number, rng: Rng): number {
  const n = side ? f.shipsB : f.shipsA, down = Math.min(n, Math.max(0, Math.round(n * part))), left = [...men];
  for (let k = 0; k < down; k++) {
    const aboard = Math.ceil(men.length / n);
    const lost = pick(left, Math.round(aboard * (0.35 + 0.35 * rng.next())), rng);
    for (const i of lost) left.splice(left.indexOf(i), 1);
    f.sunk.push({ side, at: f.start + 2 + Math.floor(((FIGHT_HOURS - 3) * (k + 0.6 * rng.next())) / Math.max(1, down)), men: lost });
  }
  return down;
}
export const drowned = (f: SeaFight, side: 0 | 1) => f.sunk.filter((s) => s.side === side).reduce((n, s) => n + s.men.length, 0);
/** « La tribu X perd deux navires et onze noyés ». */
export const toll = (n: number, d: number, who: string) => (n ? `${who} perd ${n > 1 ? `${n} navires` : 'un navire'}${d ? ` et ${d > 1 ? `${d} noyés` : 'un noyé'}` : ''}` : `${who} ne perd aucun navire`);

export function meetAtSea(p: People, A: Tribe, T: Tribe, a: Landing, rng: Rng, tick: number): SeaFight | null {
  if (!sails(T) || T.besieged >= 0) return null;
  const war = Math.floor(T.galleys), crew = boarders(p, T, CREW * (war + Math.floor(T.ships)));
  const ships = Math.min(war + Math.floor(T.ships), Math.ceil(crew.length / CREW));
  if (crew.length < 5 || !ships) return null;
  // Une armée entassée sur des navires de charge se bat mal ; des archers sur la rive aident ceux du pays.
  const escort = Math.min(1, Math.floor(A.galleys) / Math.max(1, a.ships));
  const sa = a.might * (0.6 + 0.5 * escort) * broadside(A);
  const bows = clamp01(T.kit.bows / 20);
  const sb = crew.reduce((s, i) => s + fighter(p, i), 0) * equipment(T, crew.length) * kitPower(T.kit, crew.length) * (0.85 + 0.6 * Math.min(1, war / ships) + 0.25 * bows) * broadside(T);
  const soul = will(p, T);
  if (sb < sa * (0.45 + 0.6 * soul.caution)) return null;
  const won = !rng.chance(sb ** 1.5 / (sb ** 1.5 + sa ** 1.5));
  const f: SeaFight = {
    id: p.nextArmy++, kind: 'bataille', x: a.x, y: a.y, dx: a.dx, dy: a.dy, a: A.id, b: T.id, shipsA: a.ships, shipsB: ships,
    sailA: A.found.includes('sail'), sailB: T.found.includes('sail'), start: tick + FORM, end: tick + FORM + FIGHT_HOURS, sunk: [], won, army: a.id,
  };
  const lostA = sink(f, 0, a.men, won ? 0.1 + 0.15 * rng.next() : 0.35 + 0.3 * rng.next(), rng);
  const lostB = sink(f, 1, crew, won ? 0.35 + 0.35 * rng.next() : 0.1 + 0.15 * rng.next(), rng);
  p.seaFights.push(f);
  const da = drowned(f, 0), db = drowned(f, 1);
  const captain = crew.reduce((x, y) => (p.prestige[y] > p.prestige[x] ? y : x));
  if (!won) {
    gain(p, T, A, 1.2);
    honor(p, captain, 0.4, 'a arrêté une flotte devant la côte');
  } else gain(p, A, T, 0.5);
  if (da) remember(A, T, 'noyés', -0.35, 'ils ont coulé nos navires', tick, 1);
  if (db) remember(T, A, 'noyés', -0.35, 'ils ont coulé nos navires', tick, 1);
  f.tale =
    `Bataille en mer devant ${place(T)}. ${a.ships > 1 ? `Les ${a.ships} navires` : 'Le navire'} de la tribu ${A.name} ${a.ships > 1 ? 'arrivent chargés' : 'arrive chargé'} de soldats ; ${p.names[captain]} mène ${ships > 1 ? `${ships} navires` : 'un navire'} à leur rencontre${T.age >= 10 && T.found.includes('powder') ? ', et les canons du port tirent par-dessus leurs têtes' : T.kit.bows >= 6 ? ', et des archers tirent depuis la rive' : ''}. ${toll(lostA, da, `La tribu ${A.name}`)}, ${toll(lostB, db, `la tribu ${T.name}`)}. ${won ? 'Les autres débarquent' : 'Ceux qui restent font demi-tour'}.`;
  return f;
}

/** Chaque heure : des navires coulent, avec ceux qui étaient dessus. */
export function sinkShips(p: People, chronicle: Chronicle, tick: number): void {
  for (const f of p.seaFights) {
    if (tick > f.end) continue;
    if (tick === f.end && f.tale) chronicle.add(tick, f.tale, f.b);
    for (const s of f.sunk) {
      if (s.at !== tick) continue;
      const t = p.tribes[s.side ? f.b : f.a];
      if (t.galleys >= 1 && f.kind === 'bataille') t.galleys -= 1;
      else t.ships = Math.max(0, t.ships - 1);
      for (const i of s.men) if (p.alive[i] && p.tribe[i] === t.id) p.lostAtSea.add(i);
    }
  }
}

/** Les batailles en mer, telles que les voit le ralenti : la fin n'est connue que quand elle est là. */
export const navalBattles = (p: People, tick: number) => p.seaFights.filter((f) => f.kind === 'bataille').map((f) => ({ id: f.id, start: f.start, end: tick > f.end ? f.end : -1, fight: f }));

/** Cette armée est-elle arrêtée par un combat en mer ? */
export const heldAtSea = (p: People, army: number, tick: number) => p.seaFights.find((f) => f.army === army && tick <= f.end);

// --- Pour l'affichage ---

export interface PiracyView {
  piracy: number;
  preyed: number;
  galleys: number;
  /** Des siens retenus contre rançon, et par qui. */
  held: { name: string; by: number; price: number }[];
  /** Ceux qu'elle garde. */
  keeps: number;
}

export const NO_PIRACY: PiracyView = { piracy: 0, preyed: 0, galleys: 0, held: [], keeps: 0 };

export function piracyView(p: People, t: Tribe): PiracyView {
  if (!t.piracy && !t.preyed && !t.galleys && !p.ransoms.length) return NO_PIRACY;
  return {
    piracy: t.piracy,
    preyed: t.preyed,
    galleys: Math.floor(t.galleys),
    held: p.ransoms.filter((r) => r.home === t.id && p.alive[r.who]).map((r) => ({ name: p.names[r.who], by: r.by, price: r.price })),
    keeps: p.ransoms.filter((r) => r.by === t.id && p.alive[r.who]).length,
  };
}

/** Un combat en mer, pour le dessin : les heures où des navires coulent, camp par camp. */
export interface SeaFightView extends Omit<SeaFight, 'sunk'> {
  downA: number[];
  downB: number[];
}

export const seaFightViews = (p: People): SeaFightView[] =>
  p.seaFights.map(({ sunk, ...f }) => ({ ...f, downA: sunk.filter((s) => !s.side).map((s) => s.at), downB: sunk.filter((s) => s.side).map((s) => s.at) }));
