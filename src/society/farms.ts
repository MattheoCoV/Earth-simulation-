import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { KNOWS } from '../mind/learning';
import { tillage } from '../mind/farm';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { remember } from './diplomacy';
import { PER_HOME, addHomes, farmHomes } from './homes';
import { haul } from './mills';
import { holdLand } from './territory';
import { settleCountry } from './country';

/**
 * Les fermes loin du village. Quand les champs voisins ne suffisent plus, des familles vont bâtir près de terres
 * neuves, à plusieurs heures de marche. Elles restent de la tribu : leur récolte la nourrit, et c'est ce qui permet
 * à un village de devenir une vraie ville. Avant la guerre du Péloponnèse, la plupart des Athéniens vivaient ainsi
 * à la campagne (Thucydide, II, 14 et 16).
 */
export interface Farm {
  tile: number;
  x: number;
  y: number;
  /** Maisons bâties là ; elles comptent dans celles de la tribu. */
  homes: number;
  /** Y a-t-il assez de bras pour ses terres, 0..1 (voir country.ts). */
  hands: number;
}

/** Une ferme commence par une maison, et finit en petit groupe de quatre. */
export const FARM_HOMES = 4;
/** Les fermes les plus proches sont au-delà des champs du village, les plus lointaines à une grosse journée de marche. */
const NEAREST = 2.6, FARTHEST = 9;
/** Distance entre deux fermes. */
const APART = 1.9;
/** Au plus cette part de la tribu vit loin du village. */
const RURAL = 0.45;
/** En dessous, le village a assez à faire chez lui. */
const FIRST_FARM = 45;
/** Combien de monde nourrit une maison de paysans, au mieux (elle comprise). */
const HOME_MOUTHS = 13;
/** On y pense tous les dix jours. */
const ROUND = 10;

/** Combien de monde nourrissent les fermes : une bonne terre, de bons outils, et pas trop de route jusqu'au grenier (une charrette la raccourcit). */
export function farmMouths(t: Tribe, world: World): number {
  const tools = 0.45 + 0.55 * tillage(t), road = 0.04 * (1 - 0.6 * haul(t));
  return t.farms.reduce((s, f) => s + (f.homes * HOME_MOUTHS * f.hands * tools * (world.plants[f.tile] / 255)) / (1 + road * dist(f.x, f.y, t.campX, t.campY, world.width)), 0);
}

export function dailyFarms(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || !isVillage(t)) t.farms = t.farms.length ? [] : t.farms;
    if (t.population <= 0 || (day + t.id * 7) % ROUND) continue;
    if (t.farms.length) keep(p, t, world, chronicle, tick);
    if (isVillage(t) && !t.refuge) spread(p, t, world, rng, chronicle, tick);
    settleCountry(p, t, world.width, rng);
  }
}

/** Une moissonneuse fait le travail de dix familles : les enfants des paysans partent à la ville. */
const exodus = (t: Tribe) => 1 - 0.8 * Math.min(1, t.modern.fx.bras / 0.6);

/** On quitte une ferme quand un voisin en a pris la terre, ou quand il n'y a plus assez de monde. */
function keep(p: People, t: Tribe, world: World, chronicle: Chronicle, tick: number): void {
  t.farms = t.farms.filter((f) => {
    const holder = p.land ? p.land.holder(f.tile) : -1;
    if (holder >= 0 && holder !== t.id) {
      const B = p.tribes[holder];
      remember(t, B, 'hameau', -0.4, 'ils ont pris la terre de nos paysans', tick, 1);
      chronicle.add(tick, `Des gens de la tribu ${B.name} s'installent sur les champs d'une ferme de la tribu ${t.name}, dont les paysans doivent partir.`, t.id);
      addHomes(t, -f.homes);
      return false;
    }
    if (p.land) holdLand(p.land, world, t.id, f.tile);
    return true;
  });
  // Moins de monde, ou des maisons tombées : on se regroupe au village, en quittant d'abord la dernière ferme.
  while (t.farms.length && farmHomes(t) > Math.max(1, (0.62 * exodus(t) * Math.min(t.population, t.homes * PER_HOME)) / PER_HOME)) {
    const last = t.farms[t.farms.length - 1];
    if (--last.homes <= 0) t.farms.pop();
  }
}

/** Une famille s'en va vivre près de terres neuves, ou rejoint une ferme qui existe déjà. */
function spread(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.population < FIRST_FARM || t.fieldSkill < KNOWS) return;
  // Plus la terre du village est chargée, plus on est nombreux à partir.
  const crowd = t.population / Math.max(1, t.capacity);
  const want = (RURAL * exodus(t) * Math.min(1, Math.max(0, (crowd - 0.55) / 0.35)) * t.population) / PER_HOME;
  const homes = farmHomes(t);
  if (homes + 1 > want || t.homes - homes < 6) return;
  const small = t.farms.filter((f) => f.homes < FARM_HOMES);
  const joined = small.length ? small[rng.int(small.length)] : null;
  if (joined && rng.chance(0.55)) return void joined.homes++;
  const s = site(p, t, world, rng);
  if (!s) return void (joined && joined.homes++);
  t.farms.push(s);
  if (p.land) holdLand(p.land, world, t.id, s.tile);
  if (t.farms.length === 1 && !t.farmTold) {
    t.farmTold = true;
    chronicle.add(tick, `Les champs autour du village de la tribu ${t.name} ne suffisent plus : une famille part bâtir sa maison plus loin, près de terres neuves.`, t.id);
  }
}

/** Une bonne terre, libre ou à soi, pas trop loin. Les familles n'ont pas toutes le même avis : un peu de hasard. */
function site(p: People, t: Tribe, world: World, rng: Rng): Farm | null {
  const W = world.width, cx = Math.floor(t.campX), cy = Math.floor(t.campY), R = Math.ceil(FARTHEST);
  const water = waterways(world), rivals = p.tribes.filter((o) => o !== t && o.population > 0 && dist(o.campX, o.campY, t.campX, t.campY, W) < FARTHEST + 4);
  const all: { tile: number; score: number }[] = [];
  for (let dy = -R; dy <= R; dy++) {
    const y = cy + dy;
    if (y < 0 || y >= world.height) continue;
    for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dy), tile = y * W + ((cx + dx + W) % W);
      if (d < NEAREST || d > FARTHEST || world.elevation[tile] < 0 || world.plants[tile] < 70) continue;
      const holder = p.land ? p.land.holder(tile) : -1;
      if (holder >= 0 && holder !== t.id) continue;
      const wet = world.freshwater[tile] >= 45 ? 0.15 : 0, climb = Math.abs(world.elevation[tile] - world.elevation[cy * W + ((cx + W) % W)]) / 4000;
      all.push({ tile, score: (world.plants[tile] / 255 + wet - climb) / (1 + 0.1 * d) + 0.08 * rng.next() });
    }
  }
  all.sort((a, b) => b.score - a.score);
  for (const { tile } of all.slice(0, 40)) {
    const spot = water.campSpot(tile);
    if (!spot) continue;
    const [x, y] = spot, clear = (o: { x: number; y: number }, r: number) => dist(x, y, o.x, o.y, W) >= r;
    if (!clear({ x: t.campX, y: t.campY }, NEAREST) || !t.farms.every((f) => clear(f, APART))) continue;
    if (!rivals.every((o) => clear({ x: o.campX, y: o.campY }, 2.4) && o.farms.every((f) => clear(f, APART)))) continue;
    if (!p.tribes.every((o) => o.hamlets.every((h) => clear(h, 0.8)))) continue;
    return { tile, x, y, homes: 1, hands: 0 };
  }
  return null;
}
