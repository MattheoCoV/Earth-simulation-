import { type People, type Tribe, dist } from '../agents/people';
import { eraSeen } from '../modern/state';
import type { Rng } from '../core/rng';
import { DAYS_PER_SEASON, SEASONS, TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { type Crossing, crossings, roadPath } from '../world/roads';
import { direct } from '../world/network';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { anew } from '../events/news';
import { atWar, remember } from './diplomacy';
import { STONY, around } from './materials';
import { will } from './polity';
import { netOf } from './realm';
import type { Army } from './war';

/**
 * Les ponts : là où une route que l'on prend tout le temps rencontre une rivière.
 *
 * Lois du monde :
 * - une rivière se passe à gué, sauf au printemps, quand elle est haute : la route est coupée et les marchands attendent ;
 * - deux villages qui se voient beaucoup finissent par jeter des troncs d'une rive à l'autre. Une forte crue les emporte ;
 * - une cité qui a des charrettes et de la pierre bâtit une arche. Celle d'Arkadiko, en Grèce, porte encore des gens après plus de trois mille ans :
 *   elle était assez large pour les chars, sur la route de Tirynthe à Épidaure. Elle reste debout même quand la route est oubliée ;
 * - un pont sert aussi à l'ennemi. Quand une armée arrive, on le coupe, et elle perd des jours à chercher un passage. Après la guerre, on le refait.
 */
export interface Bridge extends Crossing {
  id: number;
  /** Les deux villages que la route relie (a < b). */
  a: number;
  b: number;
  stone: boolean;
  /** Avancement du chantier (0..1), et quand on l'a coupé (-1 : il est entier). */
  built: number;
  cut: number;
}

export function freshBridges() {
  return {
    /** Combien de rivières passe chacune de ses routes (rangées chez la tribu au plus petit numéro). */
    fords: {} as Record<number, number>,
    /** Combien de ses ponts une crue a emportés. */
    washed: 0,
  };
}
export type BridgeState = ReturnType<typeof freshBridges>;

/** Une route assez prise pour que l'on y bâtisse un pont ; en dessous de l'autre, elle s'oublie. */
const BUSY = 0.45;
const FAINT = 0.15;
const DAYS_WOOD = 45;
const DAYS_STONE = 220;
const loads = (b: { stone: boolean; span: number }) => (b.stone ? 40 + 180 * b.span : 12 + 70 * b.span);
/** Une crue emporte un pont de bois tous les vingt ans environ, une arche presque jamais. */
const FLOOD_WOOD = 0.0006;
const FLOOD_STONE = 0.00002;
/** On refait un pont deux mois après la paix. */
const MEND = 60 * TICKS_PER_DAY;

export const stands = (b: Bridge) => b.built >= 1 && b.cut < 0;
const ofPair = (p: People, A: Tribe, B: Tribe) => (p.bridges.length ? p.bridges.filter((b) => b.a === Math.min(A.id, B.id) && b.b === Math.max(A.id, B.id)) : []);
const spring = (tick: number, y: number, H: number) => Math.floor(tick / (TICKS_PER_DAY * DAYS_PER_SEASON)) % SEASONS.length === (y < H / 2 ? 0 : 2);

/** Ce que les rivières ajoutent ou retirent aux allées et venues entre deux villages. */
export function riverEase(p: People, A: Tribe, B: Tribe, tick: number, H: number): number {
  const n = (A.id < B.id ? A.fords[B.id] : B.fords[A.id]) ?? 0;
  if (!n) return 0;
  const list = ofPair(p, A, B);
  if (list.some((b) => b.cut >= 0)) return -0.25;
  return list.filter(stands).length >= n ? 0.12 : spring(tick, A.campY, H) ? -0.1 : 0;
}

/** Une fois par jour : les chantiers, les crues, et chaque mois, les routes qui auraient besoin d'un pont. */
export function dailyBridges(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const H = world.height, net = netOf(p, world.width);
  for (const A of p.tribes) {
    if (A.population <= 0) continue;
    for (const key in A.roads) {
      const B = p.tribes[Number(key)];
      if (B.population > 0 && (day + A.id * 11 + B.id) % 30 === 0) survey(p, A, B, world, direct(net, A.id, B.id));
    }
  }
  if (!p.bridges.length) return;
  p.bridges = p.bridges.filter((b) => {
    const A = p.tribes[b.a], B = p.tribes[b.b], open = direct(net, b.a, b.b), used = open && A.population > 0 && B.population > 0 ? (A.roads[B.id] ?? 0) : 0;
    if (b.cut >= 0) {
      if (used >= FAINT && tick - b.cut > MEND && !A.atWar.length && !B.atWar.length) (b.cut = -1), (b.built = b.stone ? 0.6 : 0.3);
      else if (used < FAINT && !b.stone && rng.chance(0.004)) return false;
      return true;
    }
    if (b.built < 1) return used < FAINT ? rng.chance(0.99) : (work(p, b, A, B, chronicle, tick), true);
    if (spring(tick, b.y, H) && rng.chance((b.stone ? FLOOD_STONE : FLOOD_WOOD) * (1 + 4 * b.span))) {
      for (const t of [A, B]) t.washed++;
      // Un tronc emporté de plus n'étonne plus personne.
      const what = `le pont ${b.stone ? 'de pierre' : 'de bois'} entre ${name(A)} et ${name(B)}`;
      if (used >= FAINT && (b.stone || ((A.city || B.city) && Math.max(A.washed, B.washed) === 1))) chronicle.add(tick, `${anew(p, 'crue', [
        `La rivière monte plus haut que d'habitude et emporte ${what}.`,
        `Il a plu neuf jours en amont. La dixième nuit, on entend un craquement, puis plus rien : la rivière est passée, et ${what} avec elle.`,
        `Un arbre entier descend la rivière, les racines devant, et se met en travers. Au matin, il ne reste que les deux bouts : la crue a pris ${what}.`,
      ])}${!b.stone && builder(A, B, world) ? ' On parle d’en bâtir un en pierre.' : ''}`, A.id);
      return false;
    }
    // Tout le monde passe maintenant par le village d'à côté : on reprend les pierres.
    if (!open) return !rng.chance(0.01);
    // Plus personne n'y passe : les troncs pourrissent, l'arche reste.
    return used >= FAINT || b.stone || !rng.chance(0.003);
  });
}

const name = (t: Tribe) => t.city || `la tribu ${t.name}`;

/** Celle des deux qui sait et peut bâtir une arche. */
const builder = (A: Tribe, B: Tribe, world: World): Tribe | undefined =>
  [A, B].find((t) => t.city && t.population >= 120 && t.found.includes('wheel') && (t.washed > 0 || t.population >= 260) && around(world, t, 'stone') >= STONY && !t.atWar.length && t.besieged < 0);

function survey(p: People, A: Tribe, B: Tribe, world: World, open: boolean): void {
  const road = A.roads[B.id] ?? 0;
  // On y va par un autre village : ce sont ses ponts qui comptent.
  if (!open) return void (A.fords[B.id] = 0);
  if (road < 0.2) return;
  const all = crossings(roadPath(A, B, world.width, waterways(world)), waterways(world));
  A.fords[B.id] = all.length;
  const have = ofPair(p, A, B);
  // La route bouge un peu quand les villages grandissent, et le pont se refait avec elle. Si elle ne passe plus par là, il reste où il est.
  for (const b of have) {
    const c = all.find((o) => dist(b.x, b.y, o.x, o.y, world.width) < 0.35);
    if (c) Object.assign(b, c, { x: ((c.x % world.width) + world.width) % world.width });
  }
  const free = all.filter((c) => !have.some((b) => dist(b.x, b.y, c.x, c.y, world.width) < 0.35));
  if (!free.length || road < BUSY || !isVillage(A) || !isVillage(B) || atWar(A, B) || A.besieged >= 0 || B.besieged >= 0 || have.some((b) => b.built < 1)) return;
  const c = free.reduce((x, y) => (y.span > x.span ? y : x));
  const mason = builder(A, B, world);
  if (!mason && Math.max(A.population, B.population) < 45) return;
  p.bridges.push({ ...c, x: ((c.x % world.width) + world.width) % world.width, id: p.nextArmy++, a: A.id, b: B.id, stone: !!mason, built: 0, cut: -1 });
}

/** Une journée de chantier : chacun apporte de son côté, tant que les tas le permettent. */
function work(p: People, b: Bridge, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number): void {
  if (atWar(A, B) || A.besieged >= 0 || B.besieged >= 0) return;
  const what = b.stone ? 'stone' : 'wood', step = 1 / (b.stone ? DAYS_STONE : DAYS_WOOD), cost = loads(b) * step;
  const giver = A[what] >= B[what] ? A : B;
  if (giver[what] < cost + 2) return;
  giver[what] -= cost;
  b.built = Math.min(1, b.built + step);
  if (b.built < 1) return;
  for (const [X, Y] of [[A, B], [B, A]]) remember(X, Y, 'pont', 0.12, 'un pont nous relie', tick, 0.3);
  const told = `pont ${b.b} ${b.stone ? 'pierre' : 'bois'}`;
  if (A.routesTold.includes(told)) return;
  // On raconte leur premier pont, et toutes les arches.
  const first = !p.bridges.some((o) => o !== b && o.built >= 1 && [o.a, o.b].some((id) => id === A.id || id === B.id));
  A.routesTold.push(told);
  if (!b.stone && !first) return;
  chronicle.add(
    tick,
    b.stone
      ? anew(p, 'arche', [
        `Une arche de pierre enjambe maintenant la rivière entre ${name(A)} et ${name(B)}. Deux charrettes chargées y passent l'une derrière l'autre, et l'eau peut monter.`,
        `On retire le bois qui tenait les pierres, et tout le monde recule d'un pas. Rien ne tombe : ${name(A)} et ${name(B)} ont entre elles un pont de pierre. Le maçon le traverse le premier, parce qu'on le lui a demandé.`,
        `Entre ${name(A)} et ${name(B)}, le passeur vend sa barque. Le nouveau pont de pierre a trois arches, un banc au milieu, et déjà des gens qui s'y attardent.`,
      ])
      : `Un pont de troncs passe la rivière entre ${name(A)} et ${name(B)}. Au printemps, quand l'eau est haute, les marchands n'attendent plus sur la rive.`,
    A.id,
  );
}

// --- En temps de guerre ---

/** Combien de temps une armée cherche un passage, quand le pont est coupé. */
const wade = (b: Bridge) => Math.round((1.2 + 12 * b.span) * TICKS_PER_DAY);

/**
 * Une armée marche sur T. On la voit venir : faut-il couper le pont devant elle ? Si c'est fait, elle s'arrête sur la rive.
 * `ahead` : ce qu'il lui reste de chemin. Renvoie vrai tant qu'elle attend.
 */
export function stoppedAtRiver(p: People, a: Army, T: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  if (a.wading && tick < a.wading) return true;
  if (!p.bridges.length) return false;
  for (const b of p.bridges) {
    if (b.built < 1 || a.passed?.includes(b.id)) continue;
    const d = dist(b.x, b.y, a.x, a.y, W);
    if (d > 4 || (b.a !== T.id && b.b !== T.id)) continue;
    if (!a.path.some((s) => s.at > a.gone - 0.1 && dist(s.x, s.y, b.x, b.y, W) < 0.45)) continue;
    if (d < 0.3) {
      (a.passed ??= []).push(b.id);
      if (b.cut < 0) continue;
      a.wading = tick + wade(b);
      if (a.passed.length < 2) chronicle.add(tick, `Le pont est coupé : l'armée de la tribu ${p.tribes[a.tribe].name} perd ${Math.round((a.wading - tick) / TICKS_PER_DAY)} jours au bord de la rivière à chercher un gué, et mange ses vivres.`, a.tribe);
      return true;
    }
    // Un seul essai par jour, tant qu'il est encore temps ; une arche se défait bien moins vite que des planches.
    if (b.cut >= 0 || d < 0.8 || T.besieged >= 0 || tick % TICKS_PER_DAY !== 8 || !rng.chance((b.stone ? 0.2 : 0.55) * (0.4 + will(p, T).caution))) continue;
    // Une ville qui a plusieurs ponts les coupe tous : on ne le raconte qu'une fois.
    const again = p.bridges.some((o) => o.cut >= 0 && tick - o.cut < 10 * TICKS_PER_DAY && (o.a === T.id || o.b === T.id));
    b.cut = tick;
    if (again) continue;
    const other = p.tribes[b.a === T.id ? b.b : b.a];
    chronicle.add(tick, `L'armée de la tribu ${p.tribes[a.tribe].name} approche. Des gens de la tribu ${T.name} ${b.stone ? 'font tomber le milieu de l’arche qui les reliait' : 'arrachent les planches du pont et mettent le feu aux piles, sur la route qui les reliait'} à ${name(other)}.`, T.id);
  }
  return false;
}

/** Pour la fiche et pour le dessin. */
export interface BridgeView extends Crossing {
  id: number;
  a: number;
  b: number;
  stone: boolean;
  built: number;
  cut: boolean;
  /** L'âge de la plus avancée des deux rives : du fer depuis l'usine, du béton depuis l'atome (0 : comme autrefois). */
  era: number;
}

export const bridgeViews = (p: People): BridgeView[] => p.bridges.map((b) => ({ ...b, cut: b.cut >= 0, era: Math.max(eraSeen(p.tribes[b.a]), eraSeen(p.tribes[b.b])) }));
