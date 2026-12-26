import { type People, type Tribe, dist } from '../agents/people';
import type { Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { describeTraits } from '../mind/personality';
import { Biome } from '../world/biomes';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { atWar, avgHunger } from './diplomacy';
import { wayTo } from './seafaring';

/**
 * Le chien, la souris et le chat.
 *
 * Lois du monde :
 * - des loups suivent les chasseurs : là où l'on tue de grandes bêtes, il reste des os. Les moins farouches s'approchent.
 *   Un jour, quelqu'un nourrit un petit au lieu de le chasser. Il grandit avec les enfants, et ses petits aussi.
 *   Près de Bonn, il y a quatorze mille ans, un jeune chien fut enterré avec un homme et une femme. Il avait été très malade,
 *   et n'aurait pas survécu si personne ne s'en était occupé ;
 * - un chien rabat le gibier, garde les bêtes, et aboie quand quelqu'un vient la nuit. Il mange les restes ; quand il n'y a plus
 *   de restes, on ne le nourrit plus ;
 * - qui garde du grain nourrit des souris. Plus il y en a, plus il en manque, et plus on tombe malade ;
 * - personne n'invite le chat. Il vient pour les souris, dort sous le grenier, et reste. À Chypre, il y a 9 500 ans, on en
 *   avait enterré un à côté de quelqu'un ;
 * - un chiot se donne à un ami, un chat monte sur les bateaux : c'est ainsi qu'ils vont partout où vont les gens.
 */
export function freshCompanions() {
  return {
    /** À quel point les loups d'ici se sont faits au camp, 0..1. */
    wolves: -1,
    dogs: 0,
    /** Les souris du grenier, 0..1. */
    mice: 0,
    cats: 0,
    petsTold: 0,
  };
}
export type CompanionState = ReturnType<typeof freshCompanions>;

const TOLD_DOG = 1, TOLD_CAT = 2, TOLD_GRAVE = 4, TOLD_LOST = 8;
/** Un chien pour tant de gens : au-delà, il n'y a plus assez de restes. */
const DOGS_EACH = 0.16;
/** Un chat pour tant de gens, dans un village plein de souris. */
const CATS_EACH = 0.06;
/** Ce qu'un chien mange de la réserve en un jour, en plus des os. */
const BOWL = 0.03;
/** On ne va pas porter un chiot plus loin que cela. */
const NEARBY = 12;
/** Des peuples si loin l'un de l'autre ne se racontent rien. */
const FAR_AWAY = 50;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Les forêts chaudes et humides n'ont pas de loups. */
const noWolf = (b: Biome) => b === Biome.Rainforest || b === Biome.TropicalForest;
/** Le chat sauvage vit au chaud et au tempéré ; dans le froid, il n'arrive qu'avec des gens. */
const wildCats = (b: Biome) => b === Biome.Savanna || b === Biome.Grassland || b === Biome.Shrubland || b === Biome.Desert || b === Biome.TemperateForest || b === Biome.Beach || b === Biome.TropicalForest;

/** Ce que ses chiens apportent, 0..1 : assez de chiens pour accompagner ceux qui sortent. */
export const pack = (t: Pick<Tribe, 'dogs' | 'population'>) => clamp01(t.dogs / Math.max(2, 0.12 * t.population));
/** Ce que les souris prennent ou laissent : de 0,85 (bien gardé) à 1,45 fois les pertes ordinaires. */
export const gnawed = (t: Tribe) => (isVillage(t) ? 0.85 + 0.6 * t.mice : 1);

/** Tous les dix jours : les loups s'approchent, les chiens et les chats font des petits, les souris aussi. */
export function dailyCompanions(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const W = world.width;
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id * 3) % 10) continue;
    const tile = Math.max(0, Math.min(world.height - 1, Math.floor(t.campY))) * W + (((Math.floor(t.campX) % W) + W) % W);
    const biome = world.biome[tile] as Biome;
    // Une planète gardée d'avant les chiens : des loups y suivent les gens depuis longtemps.
    if (t.wolves < 0) t.wolves = noWolf(biome) ? 0 : Math.min(0.5, tick / (200 * 360 * 24));
    dogs(p, t, biome, climate.game[tile], rng, chronicle, tick, W);
    vermin(p, t, biome, climate.temperature[tile], rng, chronicle, tick);
    if (t.dogs < 1 || t.cats < 1) given(p, t, rng, chronicle, tick, W);
  }
}

/** Combien d'autres peuples connaissent déjà cela : la première fois est une nouvelle, la vingtième n'en est plus une. */
const elsewhere = (p: People, t: Tribe, what: number) => p.tribes.reduce((n, o) => n + (o !== t && o.petsTold & what ? 1 : 0), 0);

function dogs(p: People, t: Tribe, biome: Biome, game: number, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const hunger = avgHunger(p, t);
  if (t.dogs < 1) {
    // Les restes de chasse les attirent, et chaque loup moins farouche que les autres revient.
    const scraps = noWolf(biome) ? 0 : clamp01(0.1 + 1.6 * game) * clamp01(t.population / 25);
    t.wolves = clamp01(t.wolves + 0.0014 * (scraps - t.wolves));
    if (t.wolves < 0.2 || hunger > 0.6 || !rng.chance(0.02 * (t.wolves - 0.1))) return;
    const who = keeper(p, t, rng);
    if (who < 0) return;
    t.dogs = 2;
    if (t.petsTold & TOLD_DOG) return;
    t.petsTold |= TOLD_DOG;
    // Ailleurs sur la planète, d'autres l'ont peut-être déjà fait sans qu'on le sache ici.
    if (p.tribes.some((o) => o !== t && o.petsTold & TOLD_DOG && dist(o.campX, o.campY, t.campX, t.campY, W) < FAR_AWAY)) return;
    const trait = describeTraits(p.traitsOf(who), p.sex[who] === 1)[0];
    chronicle.add(tick, `Des loups suivent les chasseurs de la tribu ${t.name} depuis des années, pour les os. ${p.names[who]}${trait ? ` (${trait})` : ''} trouve un louveteau seul, le nourrit et le garde contre ${p.sex[who] ? 'lui' : 'elle'} la nuit. Il ne repart plus : c'est le premier chien.`, t.id);
    return;
  }
  // La faim : les restes manquent, on ne partage plus.
  const room = DOGS_EACH * t.population * (hunger > 0.65 ? 0.5 : 1);
  t.dogs += t.dogs < room ? Math.min(room - t.dogs, 0.05 * t.dogs + 0.05) : 0.12 * (room - t.dogs);
  t.store = Math.max(0, t.store - 10 * BOWL * t.dogs * 0.3);
  if (t.dogs >= 1) return;
  t.dogs = 0;
  if (!(t.petsTold & TOLD_LOST) && hunger > 0.65) (t.petsTold |= TOLD_LOST), chronicle.add(tick, `On a trop faim dans la tribu ${t.name} pour nourrir quelqu'un d'autre : les chiens ont disparu.`, t.id);
}

/** Qui garderait un louveteau : un enfant ou quelqu'un de curieux et de généreux. */
function keeper(p: People, t: Tribe, rng: Rng): number {
  let best = -1, most = 0;
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || p.age[i] < 8 || p.age[i] > 55 || p.army[i] >= 0) continue;
    const w = (p.curiosity[i] + p.generosity[i] + (p.age[i] < 16 ? 0.4 : 0) - 0.5 * p.caution[i]) * (0.5 + rng.next());
    if (w > most) (most = w), (best = i);
  }
  return best;
}

function vermin(p: People, t: Tribe, biome: Biome, warmth: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!isVillage(t)) {
    t.mice = 0;
    t.cats *= 0.8;
    return;
  }
  // Un grenier sur pilotis leur complique la vie ; l'hiver aussi.
  const feast = clamp01(t.grain / (18 * t.population)) * (1 - 0.3 * clamp01(t.granary)) * (warmth < 0 ? 0.7 : 1);
  const hunters = clamp01(t.cats / Math.max(1, 0.8 * CATS_EACH * t.population));
  t.mice += (feast * (1 - 0.8 * hunters) - t.mice) * 0.08;
  if (t.cats >= 1) {
    const room = CATS_EACH * t.population * clamp01(0.35 + feast);
    t.cats += t.cats < room ? Math.min(room - t.cats, 0.04 * t.cats + 0.03) : 0.1 * (room - t.cats);
    if (t.cats < 1) t.cats = t.population > 25 ? 1 : 0;
    return;
  }
  t.cats = 0;
  if (!wildCats(biome) || t.mice < 0.25 || !rng.chance(0.02 * t.mice)) return;
  t.cats = 1;
  if (t.petsTold & TOLD_CAT) return;
  t.petsTold |= TOLD_CAT;
  // La première fois au monde, c'est une nouvelle ; ensuite, seulement dans une ville.
  if (!elsewhere(p, t, TOLD_CAT)) chronicle.add(tick, `Un chat sauvage dort sous le ${t.granary >= 0.7 ? 'grenier' : 'tas de grain'} ${t.city ? `de ${t.city}` : `de la tribu ${t.name}`}. Personne ne l'a invité. Il ne demande rien à personne, et il y a moins de souris.`, t.id);
  else if (t.city) chronicle.add(tick, `À ${t.city}, ${pickLine(t)}`, t.id);
}

const pickLine = (t: Tribe) =>
  ['un chat a fait ses petits entre deux jarres de grain. Les enfants ont donné un nom à chacun.', 'on trouve les sacs intacts pour la première fois depuis longtemps : des chats chassent la nuit sur les toits.', 'le gardien du grenier laisse un bol de lait sur le seuil. Le matin, le bol est vide, et il y a trois souris à côté.'][t.id % 3];

/** Un ami donne un chiot ; un chat descend d'un bateau ou d'une charrette. */
function given(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  for (const o of p.tribes) {
    if (o === t || o.population <= 0 || (t.relations[o.id] ?? -1) < 0.15 || atWar(t, o)) continue;
    const pup = t.dogs < 1 && o.dogs >= 4 && avgHunger(p, t) < 0.6, cat = t.cats < 1 && o.cats >= 2 && isVillage(t) && t.grain > 2 * t.population;
    if ((!pup && !cat) || !rng.chance(0.03) || wayTo(p, t, o, W) > NEARBY) continue;
    if (pup) {
      t.dogs = 2;
      o.dogs -= 2;
      if (!(t.petsTold & TOLD_DOG) && (t.petsTold |= TOLD_DOG) && elsewhere(p, t, TOLD_DOG) < 3) chronicle.add(tick, `Des gens de la tribu ${o.name} donnent deux chiots à la tribu ${t.name}, qui n'avait jamais dormi si près d'un loup.`, t.id);
    } else {
      t.cats = 1;
      if (!(t.petsTold & TOLD_CAT) && (t.petsTold |= TOLD_CAT) && elsewhere(p, t, TOLD_CAT) < 3) chronicle.add(tick, `Un chat descend ${t.harbour >= 0 && o.harbour >= 0 ? 'd’un bateau' : 'du chargement d’un marchand'} de la tribu ${o.name} et file sous le grain de la tribu ${t.name}. Il n'en repart pas.`, t.id);
    }
    return;
  }
}

/** Ceux qui partent fonder une tribu emmènent leurs chiens. */
export function shareCompanions(from: Tribe, to: Tribe, share: number): void {
  const d = Math.floor(from.dogs * share), c = Math.floor(from.cats * share);
  to.dogs = d >= 1 ? Math.max(2, d) : 0;
  to.cats = c;
  from.dogs = Math.max(0, from.dogs - d);
  from.cats = Math.max(0, from.cats - c);
  to.wolves = from.wolves;
  to.petsTold = from.petsTold;
}

/** Quelqu'un que l'on aimait est mort : la première fois, on enterre son chien avec lui. */
export function buryWithDog(p: People, i: number, t: Tribe, chronicle: Chronicle, tick: number): void {
  if (t.petsTold & TOLD_GRAVE || t.dogs < 3 || !t.found.includes('burial') || p.age[i] < 20 || p.prestige[i] < 0.6) return;
  t.petsTold |= TOLD_GRAVE;
  t.dogs -= 1;
  // Pour quelqu'un que l'on connaissait bien, ou parce que c'est la première fois que l'on voit cela.
  if (p.prestige[i] < 4 && elsewhere(p, t, TOLD_GRAVE)) return;
  const him = p.sex[i] ? 'lui' : 'elle';
  chronicle.add(tick, `Le chien de ${p.names[i]} ne quitte plus sa tombe, puis meurt à son tour. La tribu ${t.name} l'enterre contre ${him}, avec un os à ronger.`, t.id);
}

/** Pour la fiche. */
export interface PetsView {
  dogs: number;
  cats: number;
  mice: number;
}
export const NO_PETS: PetsView = { dogs: 0, cats: 0, mice: 0 };
export const petsView = (t: Tribe): PetsView => ({ dogs: Math.floor(t.dogs), cats: Math.floor(t.cats), mice: t.mice });
