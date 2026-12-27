import { dist, type People, type Tribe } from '../agents/people';
import { hash } from '../core/hash';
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
import { anew } from '../events/news';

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
  /** Combien de gens y vivent vraiment (voir country.ts). */
  people: number;
  /** Le nom de ce petit village ('' : ce n'est encore qu'une ferme). */
  name: string;
  /** Le petit peuple qui vivait là avant d'entrer dans la ville (voir modern/boroughs.ts). */
  was?: number;
}

/** Une ferme commence par une maison, et finit en petit groupe de quatre. */
export const FARM_HOMES = 4;
/** Les fermes les plus proches sont au-delà des champs du village, les plus lointaines à une grosse journée de marche. */
const NEAREST = 2.6, FARTHEST = 9;
/** Distance entre deux fermes. */
const APART = 1.9;
/** Au plus cette part de la tribu vit loin du village. */
const RURAL = 0.45;
/**
 * Un pays n'est pas qu'une ville : à partir de tant d'habitants, certaines fermes deviennent de petits villages, avec un nom,
 * une place et leurs propres champs. Il y en a un de plus à chaque fois que la population grandit d'autant.
 */
const A_VILLAGE_PER = 150, MOST_VILLAGES = 12;
/** Au moins cette part des gens vit alors à la campagne, même quand la terre du bourg suffit encore ; et ce qu'il en reste quand des machines font le travail. */
const VILLAGERS = 0.3, MODERN_VILLAGERS = 0.16;
/** On n'en commence pas un autre tant que le dernier n'a pas cette taille. */
const SETTLED = 7;
/** Entre deux villages, il y a la place de leurs champs. */
const VILLAGES_APART = 2.8;
/** Une maison de plus dans un village rapporte moins que la première : la bonne terre est de plus en plus loin. */
const FARTHER = 0.6;
/** En dessous, le village a assez à faire chez lui. */
const FIRST_FARM = 45;
/** Combien de monde nourrit une maison de paysans, au mieux (elle comprise). */
const HOME_MOUTHS = 13;
/** Moins de monde que cette part de ce que ses maisons peuvent loger : elles sont de trop. */
const EMPTY = 0.45;
/** On y pense tous les dix jours. */
const ROUND = 10;

/** Combien de monde nourrissent les fermes : une bonne terre, de bons outils, et pas trop de route jusqu'au grenier (une charrette la raccourcit). */
export function farmMouths(t: Tribe, world: World): number {
  const tools = 0.45 + 0.55 * tillage(t), road = 0.04 * (1 - 0.6 * haul(t));
  return t.farms.reduce((s, f) => s + ((Math.min(f.homes, FARM_HOMES) + FARTHER * Math.max(0, f.homes - FARM_HOMES)) * HOME_MOUTHS * f.hands * tools * (world.plants[f.tile] / 255)) / (1 + road * dist(f.x, f.y, t.campX, t.campY, world.width)), 0);
}

export function dailyFarms(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || !isVillage(t)) t.farms = t.farms.length ? [] : t.farms;
    if (t.population <= 0 || (day + t.id * 7) % ROUND) continue;
    if (t.farms.length) keep(p, t, world, rng, chronicle, tick);
    if (isVillage(t) && !t.refuge) (spread(p, t, world, rng, chronicle, tick), foundVillage(p, t, world.width, rng, chronicle, tick));
    settleCountry(p, t, world.width, rng);
  }
}

/** Une moissonneuse fait le travail de dix familles : les enfants des paysans partent à la ville. Les villages, eux, restent. */
const exodus = (t: Tribe) => 1 - 0.65 * Math.min(1, t.modern.fx.bras / 0.6);

/** Combien de petits villages un pays de cette taille peut avoir autour de son bourg. */
export const villagesWanted = (population: number) => Math.min(MOST_VILLAGES, Math.floor(population / A_VILLAGE_PER));
/** Jusqu'où grandit cet endroit : une ferme reste une ferme ; un village grandit avec le pays, l'un plus que l'autre. */
const roomFor = (t: Tribe, f: Farm) => (f.name ? Math.round(Math.min(26, 8 + t.population / 110) * (0.6 + 0.8 * hash(f.tile, 41))) : FARM_HOMES);

/** La plus grosse des fermes bien placées devient un village. */
function foundVillage(p: People, t: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const villages = t.farms.filter((f) => f.name);
  if (villages.length >= villagesWanted(t.population) || villages.some((f) => f.homes < Math.min(SETTLED, roomFor(t, f)))) return;
  const apart = (f: Farm, o: { x: number; y: number }, r: number) => dist(f.x, f.y, o.x, o.y, W) >= r;
  // Il lui faut de la place : ni un autre village, ni le camp d'un voisin, ni une usine, ni une mine juste à côté.
  const fit = t.farms.filter((f) => !f.name && f.homes >= FARM_HOMES && villages.every((o) => apart(f, o, VILLAGES_APART)) && p.monuments.every((m) => apart(f, m, 0.95)) && p.tribes.every((o) => (o === t || o.population <= 0 || apart(f, { x: o.campX, y: o.campY }, o.reach + 1)) && o.hamlets.every((h) => apart(f, h, 0.95))));
  if (!fit.length) return;
  const f = fit[0], used = (name: string) => p.tribes.some((o) => o.city === name || o.farms.some((g) => g.name === name));
  f.name = t.language.word(rng, 2, 3);
  for (let k = 0; k < 20 && used(f.name); k++) f.name = t.language.word(rng, 2, 3);
  if (t.villageTold) return;
  t.villageTold = true;
  const who = `une ferme de la tribu ${t.name}`, alone = `${t.city ? `${t.city} n'est plus seule` : "Le bourg n'est plus seul"} dans son pays.`;
  const ways = [
    `Quatre familles, un puits, bientôt une cinquième : ${who} est devenue un petit village. On l'appelle ${f.name}. ${alone}`,
    `Un frère, puis un beau-frère, puis un forgeron qui cherchait du calme : ${who} compte assez de toits pour que l’on se dispute le soir. Un petit village est né, ${f.name}.`,
    `On disait « là-bas, chez les gens de la ferme ». Il a fallu un nom le jour où deux enfants de deux maisons s’y sont mariés : ce sera ${f.name}, petit village de la tribu ${t.name}. ${alone}`,
    `Un four commun, une place où tourner les charrettes, un banc pour les vieux : ${who} n’est plus une ferme. ${f.name} est un petit village.`,
    `Le collecteur de la tribu ${t.name} s’arrête, compte les cheminées, recompte et sort une page neuve : l’ancienne ferme paiera désormais comme un village. Les habitants ont au moins choisi le nom, ${f.name}.`,
  ];
  chronicle.add(tick, anew(p, 'ferme', ways), t.id);
}

/** On quitte une ferme quand un voisin en a pris la terre, ou quand il n'y a plus assez de monde. */
function keep(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  t.farms = t.farms.filter((f) => {
    const holder = p.land ? p.land.holder(f.tile) : -1;
    // (Un quartier de la ville n'est pas un champ que l'on prend en passant.)
    const quarter = f.was !== undefined;
    if (holder >= 0 && holder !== t.id && !quarter) {
      const B = p.tribes[holder];
      remember(t, B, 'hameau', -0.4, 'ils ont pris la terre de nos paysans', tick, 1);
      chronicle.add(tick, `Des gens de la tribu ${B.name} s'installent sur les champs d'une ferme de la tribu ${t.name}, dont les paysans doivent partir.`, t.id);
      addHomes(t, -f.homes);
      return false;
    }
    if (p.land) holdLand(p.land, world, t.id, f.tile, quarter);
    return true;
  });
  // Un village dont les volets restent fermés perd ses maisons une à une : on les démonte, et l'on rebâtit en ville.
  for (const f of t.farms) if (f.homes > FARM_HOMES && f.people < EMPTY * f.homes * PER_HOME && rng.chance(0.4)) f.homes--;
  // Moins de monde, ou des maisons tombées : on se regroupe au village, en quittant d'abord la dernière ferme.
  while (t.farms.length && farmHomes(t) > Math.max(1, (0.62 * exodus(t) * Math.min(t.population, t.homes * PER_HOME)) / PER_HOME)) {
    // Les fermes isolées se vident avant les villages, puis ceux qui furent un peuple, et l'avant-port en dernier.
    const quays = t.modern.outport.tile, last = t.farms.filter((f) => !f.name).at(-1) ?? t.farms.filter((f) => f.tile !== quays && f.was === undefined).at(-1) ?? t.farms.filter((f) => f.tile !== quays).at(-1) ?? t.farms[t.farms.length - 1];
    if (--last.homes <= 0) t.farms.splice(t.farms.indexOf(last), 1);
  }
}

/** Une famille s'en va vivre près de terres neuves, ou rejoint une ferme qui existe déjà. */
function spread(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.population < FIRST_FARM || t.fieldSkill < KNOWS) return;
  // Plus la terre du village est chargée, plus on est nombreux à partir.
  const crowd = t.population / Math.max(1, t.capacity);
  const share = Math.max(RURAL * exodus(t) * Math.min(1, Math.max(0, (crowd - 0.55) / 0.35)), villagesWanted(t.population) ? Math.max(MODERN_VILLAGERS, VILLAGERS * exodus(t)) : 0);
  const want = (share * t.population) / PER_HOME;
  const homes = farmHomes(t);
  if (homes + 1 > want || t.homes - homes < 6) return;
  // On ne bâtit pas là où tant de maisons attendent déjà quelqu'un.
  if (homes >= FARM_HOMES && t.farms.reduce((s, f) => s + f.people, 0) < EMPTY * homes * PER_HOME) return;
  // On rejoint plus volontiers un village, avec ses voisins et son puits, qu'une ferme isolée.
  const open = t.farms.filter((f) => f.homes < roomFor(t, f)), named = open.filter((f) => f.name), small = named.length ? named : open;
  const joined = small.length ? small[rng.int(small.length)] : null;
  if (joined && rng.chance(named.length ? 0.75 : 0.55)) return void joined.homes++;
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
    if (!p.tribes.every((o) => o.hamlets.every((h) => clear(h, 0.8))) || p.borders.list.some((o) => o.fallen < 0 && !clear(o, 0.7))) continue;
    return { tile, x, y, homes: 1, hands: 0, people: 0, name: '' };
  }
  return null;
}
