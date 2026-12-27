import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew } from '../events/news';
import { flatRooms, openTown, bygone } from '../modern/state';
import { isVillage } from './cohesion';
import { countRoofs, farmHomes } from './homes';
import type { Cost } from './materials';
import { honor } from './prestige';
import { Job, countJob } from './trades';

/**
 * Refaire en mieux ce qui est déjà bâti.
 *
 * Lois du monde :
 * - une ville ne change pas d'un coup : on refait **une maison**, puis une autre, en commençant près de la place, où l'on vend le mieux ;
 * - derrière un rempart, la place manque. On ne peut plus s'étaler, alors on monte : des **étages** logent plus de monde sur le même sol ;
 * - qui s'enrichit veut que cela se voie : un marchand, un maître de guilde se fait bâtir un **hôtel** ;
 * - après les arbalètes et les trébuchets, un mur de terre ou de pieux ne rassure plus : on le refait en **maçonnerie**, avec des tours ;
 * - des charrettes, de la boue, des bêtes : une ville qui en a les moyens **pave** ses rues (Paris l'a fait vers 1186, parce que le roi
 *   ne supportait plus l'odeur sous sa fenêtre) ;
 * - trois champs au lieu de deux donnent plus de grain qu'un grenier n'en tient : on bâtit une **grande grange** ;
 * - un seigneur qui a des seigneurs sous lui ne les reçoit plus dans une maison comme les autres : il lui faut un **logis** ;
 * - une roue qui moud peut aussi soulever un **marteau** : la même rivière bat le fer et foule le drap.
 */
export type Better = '' | 'maisons' | 'muraille' | 'pavage' | 'grange' | 'logis' | 'marteaux';
export const BETTER_TEXT: Record<Exclude<Better, ''>, [string, string]> = {
  maisons: ['refait une maison en plus solide et plus haut', 'Des maisons, refaites une par une'],
  muraille: ['maçonne les tours et la muraille', 'Une muraille à tours, bâtie'],
  pavage: ['pose des pavés dans la rue', 'Des rues, pavées'],
  grange: ['bâtit la grande grange', 'Une grande grange, bâtie'],
  logis: ['bâtit le logis du seigneur', 'Un logis de seigneur, bâti'],
  marteaux: ['monte un arbre à cames et des marteaux au moulin', 'Des marteaux au moulin, montés'],
};

const YEAR = 360 * TICKS_PER_DAY;
/** Heures de travail pour chaque chose. (Mesuré : 250 habitants donnent environ 90 000 heures par an ; refaire toute une ville prend une génération.) */
const SOLID = 5000, STOREY = 20000, MANSION = 60000;
const HOURS: Record<Exclude<Better, '' | 'maisons'>, number> = { muraille: 700000, pavage: 200000, grange: 60000, logis: 250000, marteaux: 30000 };
/** Combien de gens de plus loge une maison à étages, et un hôtel (avec ses apprentis et ses servantes). */
const MORE_STOREY = 2, MORE_MANSION = 4;

const TOLD = { solid: 1, storey: 2, tall: 4, mansion: 8, muraille: 16, pavage: 32, grange: 64, logis: 128, marteaux: 256 };

export function freshUpgrades() {
  return {
    /** Maisons du village refaites en dur, puis à étages, puis en hôtels (chacune compte aussi dans les précédentes ; -1 : pas encore compté). */
    solid: -1,
    storeys: 0,
    mansions: 0,
    /** Combien de gens de plus elles logent. */
    rooms: 0,
    /** Part du rempart maçonnée, des rues pavées ; grange, logis du seigneur, marteaux du moulin (0..1). */
    masonry: 0,
    paved: 0,
    barn: 0,
    manor: 0,
    hammers: 0,
    better: '' as Better,
    betterTold: 0,
  };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
/** Les maisons du village, sans les fermes. */
const town = (t: Tribe) => Math.max(0, Math.floor(t.homes + 1e-6) - farmHomes(t));
/** Part des maisons du village qui sont en dur. */
export const sturdy = (t: Tribe) => clamp01(Math.max(0, t.solid) / Math.max(1, town(t)));
/** Elle a le fer, et déjà quelque chose de ce qui vient après l'Antiquité. */
const later = (t: Tribe) => t.found.includes('iron') && (t.chartered || t.rank !== '' || t.guilds.length > 0 || (['plough', 'windmill', 'mail', 'crossbow', 'trebuchet'] as const).some((s) => t.found.includes(s)));

/** Ce qu'une maçonnerie ajoute à ceux qui sont derrière. */
export const stout = (t: Tribe) => 1 + 0.35 * Math.min(t.masonry, t.wall);

/** Jusqu'où l'on veut aller, selon le monde, le rempart et l'argent. */
function goals(p: People, t: Tribe): { solid: number; storeys: number; mansions: number } {
  const n = town(t);
  const solid = t.city ? n : t.found.includes('iron') ? Math.floor(0.3 * n) : 0;
  if (!t.city || !later(t)) return { solid, storeys: 0, mansions: 0 };
  const storeys = Math.floor(n * (0.12 + 0.68 * clamp01((n - 10) / 45)) * (t.wall >= 0.7 ? 1 : 0.6));
  // On ne compte les marchands que si leur nombre peut changer quelque chose : cette question revient à chaque heure de chantier.
  const room = Math.floor(0.16 * n), asks = t.market >= 0.25 && t.mansions < room && t.mansions * 5 < t.storeys && t.solid + 1e-6 >= solid;
  const rich = asks ? countJob(p, t, Job.Merchant) + t.guilds.length + (t.fairs > 0 ? 1 : 0) : 0;
  return { solid, storeys, mansions: Math.min(room, rich) };
}

/** Un chantier attend-il des bras ? */
export const betterWaits = (t: Tribe) => t.better !== '' && t.besieged < 0 && t.blaze <= 0 && t.grain > 8 * t.population;

/** Ce que prend une heure (voir siteCost, dans materials.ts). */
export function betterCost(t: Tribe, stony: boolean): Cost {
  switch (t.better) {
    case 'maisons':
      return stony ? { wood: 0.0007, stone: 0.0007 } : { wood: 0.0007, clay: 0.0008 };
    case 'grange':
    case 'marteaux':
      return { wood: 0.004 };
    default:
      return stony ? { stone: 0.003, wood: 0.0003 } : { clay: 0.003, wood: 0.0006 };
  }
}

const say = (t: Tribe, bit: number) => (t.betterTold & bit ? false : ((t.betterTold |= bit), true));

/** Une heure à refaire en mieux. */
export function raiseBetter(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const what = t.better;
  if (what === '') return;
  if (what === 'maisons') return rebuildHome(p, t, chronicle, tick);
  const step = 1 / HOURS[what], place = nameOf(t);
  const grown = what === 'muraille' ? (t.masonry = Math.min(1, t.masonry + step)) : what === 'pavage' ? (t.paved = Math.min(1, t.paved + step)) : what === 'grange' ? (t.barn = Math.min(1, t.barn + step)) : what === 'logis' ? (t.manor = Math.min(1, t.manor + step)) : (t.hammers = Math.min(1, t.hammers + step));
  if (grown < 1) return;
  t.better = '';
  t.site = '';
  const chief = leaderOf(p, t);
  if (what === 'logis' && chief >= 0) honor(p, chief, 0.4, bygone(t) ? 'a bâti le palais du gouvernement' : 'a bâti le logis des seigneurs');
  if (!say(t, TOLD[what])) return;
  const text = {
    muraille: `Des tours tous les cinquante pas, un chemin de ronde, une grande porte que l’on ferme le soir : ${place} achève sa muraille.`,
    pavage: `${place} achève de paver ses rues. Les charrettes ne s’embourbent plus, et l’on entend venir tout le monde de loin.`,
    grange: `${place} achève sa grande grange. Sous son toit, on rentre trois champs de gerbes en un jour, et une charrette y tourne sans toucher les poteaux.`,
    logis: bygone(t) ? `Des colonnes, un perron, un drapeau, et des couloirs où l’on attend longtemps : ${place} achève le palais de son gouvernement.` : `Une grande salle, des fenêtres hautes, une place à table pour chacun selon son rang : ${place} achève le logis de son seigneur.`,
    marteaux: `Au moulin de ${place}, la roue ne tourne plus seulement la meule : elle soulève de gros marteaux de bois et de fer. On les entend battre jour et nuit, sur le drap mouillé et sur le métal rouge.`,
  }[what];
  chronicle.add(tick, text[0].toUpperCase() + text.slice(1), t.id);
}

function rebuildHome(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const g = goals(p, t), place = nameOf(t);
  if (t.solid < g.solid) {
    t.solid += 1 / SOLID;
    if (t.city && t.solid >= town(t) && say(t, TOLD.solid)) chronicle.add(tick, `La dernière vieille maison de ${place} est refaite en dur.`, t.id);
  } else if (t.mansions < g.mansions && t.mansions * 5 < t.storeys) {
    const before = Math.floor(t.mansions + 1e-9);
    t.mansions += 1 / MANSION;
    if (Math.floor(t.mansions + 1e-9) > before && say(t, TOLD.mansion)) {
      const owner = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.job[i] === Job.Merchant).sort((a, b) => p.prestige[b] - p.prestige[a])[0];
      if (owner !== undefined) honor(p, owner, 0.3, 'a le premier hôtel de la ville');
      chronicle.add(tick, owner === undefined ? `Un premier hôtel s’élève ${t.city ? `à ${t.city}` : 'au village'}, plus haut que le toit des voisins.` : anew(p, 'hôtel', [
      `${p.names[owner]} vend du drap et du sel, et n’a ni terre ni titre. ${p.sex[owner] ? 'Il' : 'Elle'} se fait pourtant bâtir ${t.city ? `à ${t.city}` : 'au village'} une maison plus belle que celle de bien des seigneurs.`,
      `Douze fenêtres sur la rue, et du verre à toutes. ${p.names[owner]}, qui vendait des épingles, a maintenant la plus belle maison ${t.city ? `de ${t.city}` : 'du village'}. On passe devant en baissant la voix, puis on compte les fenêtres.`,
    ]), t.id);
    }
  } else if (t.storeys < g.storeys) {
    const before = t.storeys;
    t.storeys += 1 / STOREY;
    if (before < 1 && t.storeys >= 1 && say(t, TOLD.storey)) chronicle.add(tick, anew(p, 'étage', [
      `La place manque ${t.city ? `à ${t.city}` : 'au village'} : une famille refait sa maison en hauteur, et loge son atelier en bas, ses enfants au-dessus et son grain sous le toit.`,
      `Le voisin de gauche ne veut pas vendre, celui de droite non plus. ${t.city ? `À ${t.city}` : 'Au village'}, une famille refait sa maison en hauteur : personne n’avait pensé à demander au ciel.`,
      `Les enfants dorment maintenant au-dessus de leurs parents, et cela s’entend. ${t.city ? `À ${t.city}` : 'Au village'}, une famille refait sa maison en hauteur, et la moitié de la rue vient essayer l’escalier.`,
    ]), t.id);
    if (t.storeys >= 0.5 * town(t) && say(t, TOLD.tall)) chronicle.add(tick, `Une maison sur deux a maintenant des étages à ${place}. D’une fenêtre à l’autre, au-dessus de la rue, on pourrait se serrer la main.`, t.id);
  } else {
    t.better = '';
    t.site = '';
  }
  lodge(t);
}

function lodge(t: Tribe): void {
  t.rooms = MORE_STOREY * Math.floor(t.storeys + 1e-9) + (MORE_MANSION - MORE_STOREY) * Math.floor(t.mansions + 1e-9) + flatRooms(t);
  countRoofs(t);
}

/** Un incendie prend les belles maisons comme les autres. */
export function burnBetter(t: Tribe, share: number): void {
  for (const k of ['solid', 'storeys', 'mansions'] as const) if (t[k] > 0) t[k] *= 1 - clamp01(share);
  lodge(t);
}

/** Chaque jour, ce qui tombe ; une fois par mois, ce que l'on voudrait refaire. */
export function dailyUpgrades(p: People, rng: Rng, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (!isVillage(t)) {
      if (t.solid || t.storeys || t.masonry || t.better) Object.assign(t, freshUpgrades(), { solid: 0 }), countRoofs(t);
      continue;
    }
    // Une planète d'avant ces règles : ses cités étaient déjà en dur.
    if (t.solid < 0) t.solid = t.city ? town(t) : 0;
    const n = town(t);
    t.solid = Math.min(t.solid, n);
    t.storeys = Math.min(t.storeys, n);
    t.mansions = Math.min(t.mansions, n / 5);
    lodge(t);
    // Un mur abattu est abattu, si beau soit-il ; ce qu'on rebâtit en hâte l'est en terre et en bois.
    t.masonry = Math.min(t.masonry, t.wall);
    t.barn = Math.min(t.barn, t.granary + 0.35);
    t.manor = t.hallKind === 'palais' ? Math.min(t.manor, t.hall + 0.35) : 0;
    if (t.mill <= 0) t.hammers = 0;
    t.paved = Math.max(0, t.paved - 0.00004);
    // Le rempart que l'on refaisait n'arrête plus personne : on abandonne le chantier.
    if (openTown(t) && (t.better === 'muraille' || t.better === 'marteaux' || t.better === 'grange')) (t.better = ''), t.site === 'mieux' && (t.site = '');
    if ((day + t.id * 23) % 30 || t.better) continue;
    t.better = choose(p, t, rng, tick);
  }
}

function choose(p: People, t: Tribe, rng: Rng, tick: number): Better {
  if (t.population < 60 || t.grain < 10 * t.population || t.besieged >= 0) return '';
  const g = goals(p, t), far = later(t), danger = t.atWar.length > 0 || tick - t.attackedAt < 20 * YEAR;
  const wishes: [Better, number][] = [];
  if (Math.floor(t.solid + 1e-6) < g.solid) wishes.push(['maisons', 0.7]);
  else if (t.storeys + 1 <= g.storeys || (t.mansions + 1 <= g.mansions && (t.mansions + 1) * 5 <= t.storeys)) wishes.push(['maisons', 0.55]);
  if (far && t.population >= 110) {
    // (Jusqu'à 0,9 du rempart : le reste s'use et se répare sans cesse.)
    if (!openTown(t) && t.wall >= 0.7 && t.masonry < Math.min(0.9, t.wall - 0.05)) wishes.push(['muraille', danger ? 0.95 : 0.5]);
    if (t.city && t.population >= 150 && t.paved < 0.7 && (t.chartered || t.kingdom || t.market > 0.45)) wishes.push(['pavage', 0.42]);
    if (t.hallKind === 'palais' && t.hall >= 0.7 && t.manor < 0.7 && (t.rank !== '' || t.kingdom)) wishes.push(['logis', 0.5]);
  }
  if (!openTown(t) && t.barn < 0.7 && t.granary >= 0.7 && t.population >= 90 && (t.found.includes('rotation') || t.found.includes('plough'))) wishes.push(['grange', 0.55]);
  if (far && !openTown(t) && t.mill >= 0.7 && t.hammers < 0.7 && countJob(p, t, Job.Smith) + countJob(p, t, Job.Weaver) >= 2) wishes.push(['marteaux', 0.45]);
  if (!wishes.length) return '';
  let best: Better = '', top = 0;
  for (const [b, w] of wishes) {
    const k = w * (0.7 + 0.6 * rng.next());
    if (k > top) (top = k), (best = b);
  }
  return best;
}

export interface BetterView {
  /** Maisons du village en dur, à étages, hôtels (nombres entiers). */
  solid: number;
  storeys: number;
  mansions: number;
  masonry: number;
  paved: number;
  barn: boolean;
  manor: boolean;
  hammers: boolean;
  bastions: boolean;
  /** Ce que l'on refait en ce moment, et où l'on en est (0..1). */
  now: Better;
  done: number;
}
export function betterView(t: Tribe): BetterView {
  const n = town(t), solid = t.solid < 0 ? (t.city ? n : 0) : Math.floor(t.solid + 1e-6);
  const done = { '': 0, maisons: t.solid < n ? clamp01(t.solid / Math.max(1, n)) : clamp01(t.storeys / Math.max(1, n)), muraille: t.masonry, pavage: t.paved, grange: t.barn, logis: t.manor, marteaux: t.hammers }[t.better];
  return { solid, storeys: Math.floor(t.storeys + 1e-6), mansions: Math.floor(t.mansions + 1e-6), masonry: t.masonry, paved: t.paved, barn: t.barn >= 0.7, manor: t.manor >= 0.7, hammers: t.hammers >= 0.7, bastions: t.bastions, now: t.better, done };
}
export const NO_BETTER: BetterView = { solid: 0, storeys: 0, mansions: 0, masonry: 0, paved: 0, barn: false, manor: false, hammers: false, bastions: false, now: '', done: 0 };
