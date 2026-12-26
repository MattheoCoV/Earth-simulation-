import { tileAt, type People, type Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { witness } from './beliefs';
import { isVillage } from './cohesion';
import { addHomes } from './homes';
import { hasLaw, wrong } from './laws';
import { monthlyPlanting } from './planting';

/**
 * La forêt recule, et elle revient.
 *
 * Lois du monde :
 * - tout le monde a besoin de bois, tous les jours : pour cuire, se chauffer, bâtir, fondre le métal. On coupe d'abord au plus près ;
 * - une forêt coupée repousse en une cinquantaine d'années, si on la laisse tranquille. Les troupeaux mangent les jeunes pousses.
 *   Une grande ville coupe plus vite que cela ne repousse : autour d'elle, le vide s'élargit, et le bois vient de plus en plus loin ;
 * - sur une pente nue, la pluie emporte la terre et court droit à la rivière. Les champs s'appauvrissent, les crues montent.
 *   Platon disait de l'Attique qu'il n'en restait que les os d'un corps malade ;
 * - qui n'a plus de bois va en chercher chez les autres : l'Égypte faisait venir ses cèdres de Byblos ;
 * - on peut aussi apprendre à se retenir : couper sans tuer la souche, et ne pas toucher au bois des dieux. On peut même replanter (planting.ts) ;
 * - quand un village disparaît, les arbres reviennent.
 */

/** Charges de bois dans une case de pleine forêt : dix-huit ans de feu pour vingt personnes. */
const FULL = 1500;
/** Ce que brûle une personne en un mois, en charges. */
const HEARTH = 0.35;
/** Jusqu'où l'on va couper, et ce que l'on ne peut pas prendre (taillis, ronces, arbres tordus). */
const REACH = 6, SCRUB = 0.08;
/** Part de la forêt qui repousse en un mois. */
const REGROW = 0.0019;
const YEAR = 360 * TICKS_PER_DAY;

const TOLD_FAR = 1, TOLD_BARE = 2;

export function freshForest() {
  return {
    /** Ce que les bois des environs offrent, 0..1, chemin compris (-1 : pas encore regardé, on se contente de ce qu'il y a au camp). */
    nearWood: -1,
    /** Charges coupées depuis le début du mois. */
    felling: 0,
    /** À quel point les pentes d'alentour sont nues, 0..1. */
    bare: 0,
    woodTold: 0,
    lastFlood: -1e9,
  };
}

export type ForestState = ReturnType<typeof freshForest>;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Protège-t-elle ses bois ? */
const spares = (t: Tribe) => hasLaw(t, 'foret');

/** La forêt d'origine, celle qui repousse : gardée le jour où quelqu'un commence à couper. */
const grown = (world: World) => (world.forest ??= world.wood.slice());

/** Les cases autour d'un point, avec leur distance. */
function each(world: World, x: number, y: number, reach: number, f: (tile: number, d: number) => void): void {
  const W = world.width, cx = Math.floor(x), cy = Math.floor(y);
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++) {
      const d = Math.hypot(dx, dy), yy = cy + dy;
      if (d > reach || yy < 0 || yy >= world.height) continue;
      f(yy * W + ((((cx + dx) % W) + W) % W), d);
    }
}

/** Pas chez les autres. */
const ours = (p: People, t: Tribe, tile: number) => {
  const h = p.land ? p.land.holder(tile) : -1;
  return h < 0 || h === t.id;
};

/** Ce que les bois des environs offrent : un arbre lointain vaut moins, parce qu'il faut le porter. */
export function woodAbout(p: People, t: Tribe, world: World): number {
  let best = 0;
  each(world, t.campX, t.campY, REACH, (tile, d) => {
    if (ours(p, t, tile)) best = Math.max(best, (world.wood[tile] / 255) * (1 - 0.13 * d));
  });
  return best;
}

/** Ce que la terre partie des pentes ôte aux récoltes. */
export const soilLoss = (t: Tribe) => 1 - 0.18 * t.bare;

/** Abat `loads` charges autour d'un point, surtout au plus près. Renvoie ce que l'on n'a pas trouvé. */
export function fell(p: People, t: Tribe, world: World, x: number, y: number, loads: number, rng: Rng, reach = REACH): number {
  const full = grown(world), found: [number, number, number][] = [];
  let sum = 0;
  each(world, x, y, reach, (tile, d) => {
    const left = world.wood[tile] - SCRUB * full[tile];
    if (left < 1 || !ours(p, t, tile)) return;
    const w = left * Math.exp(-d / 1.1);
    sum += w;
    found.push([tile, left, w]);
  });
  let units = (loads * 255) / FULL;
  const wanted = units;
  for (const [tile, left, w] of found) {
    const cut = Math.min(Math.floor(left), Math.floor((wanted * w) / sum + rng.next()));
    world.wood[tile] -= cut;
    units -= cut;
  }
  return (Math.max(0, units) * FULL) / 255;
}

/** Une fois par mois : on coupe, cela repousse, la terre s'en va, la rivière monte. */
export function dailyForest(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  if (day % 30 !== 7) return;
  regrow(p, world, climate, rng);
  for (const t of p.tribes) {
    if (t.population <= 0 || !isVillage(t)) {
      if (t.nearWood >= 0) Object.assign(t, freshForest());
      continue;
    }
    const here = tileAt(world, t.campX, t.campY), cold = climate.temperature[here] < 8 ? 1.5 : 1;
    const burnt = HEARTH * t.population * cold * (spares(t) ? 0.75 : 1);
    // Des bûcherons installés au loin abattent là-bas une partie de ce qu'il faut.
    let need = burnt + t.felling;
    for (const h of t.hamlets) if ((h.need === 'bois' || h.need === 'toit') && h.hands > 0) need -= 0.25 * (burnt + t.felling) * h.hands - fell(p, t, world, h.x, h.y, 0.25 * (burnt + t.felling) * h.hands, rng, 2);
    fell(p, t, world, t.campX, t.campY, Math.max(0, need), rng);
    t.felling = 0;
    const before = t.nearWood;
    t.nearWood = woodAbout(p, t, world);
    // Le tas du village sert aussi à se chauffer, quand il faut aller loin pour un fagot.
    if (t.nearWood < 0.3) t.wood -= Math.min(0.3 * t.wood, 0.25 * burnt * (1 - t.nearWood / 0.3));
    t.bare = barren(world, t);
    monthlyPlanting(p, t, world, climate.temperature[here], rng, chronicle, tick);
    tell(t, world, before, chronicle, tick);
    if (t.nearWood < 0.5 && t.bare > 0.2) wrong(t, 'foret', 0.03 * (1 - t.nearWood));
    flood(t, climate, here, rng, chronicle, tick);
  }
}

function regrow(p: People, world: World, climate: Climate, rng: Rng): void {
  const full = world.forest;
  if (!full) return;
  // Sous les maisons et dans les cours, rien ne repousse.
  const trodden = new Set(p.tribes.filter((t) => t.population > 0 && isVillage(t)).map((t) => tileAt(world, t.campX, t.campY)));
  for (let i = 0; i < full.length; i++) {
    if (world.wood[i] >= full[i] || trodden.has(i)) continue;
    const holder = p.land ? p.land.holder(i) : -1, t = holder >= 0 ? p.tribes[holder] : null;
    // Les chèvres mangent les jeunes pousses, sauf là où on les a entourées d'épines.
    const goats = t && t.population > 0 ? Math.min(1, t.herd / Math.max(20, t.population)) * (1 - 0.7 * t.planting) : 0;
    const rate = REGROW * (0.5 + climate.rain[i]) * (t && spares(t) ? 1.8 : 1) * (1 - 0.6 * goats);
    world.wood[i] = Math.min(full[i], world.wood[i] + Math.floor(rate * full[i] + rng.next()));
  }
}

/** Les pentes nues d'alentour : ce qui manque d'arbres, surtout là où cela penche. */
function barren(world: World, t: Tribe): number {
  const full = grown(world), W = world.width;
  let gone = 0, n = 0;
  each(world, t.campX, t.campY, 3, (tile) => {
    if (full[tile] < 50) return;
    const slope = Math.abs(world.elevation[tile] - world.elevation[tile % W ? tile - 1 : tile + W - 1]);
    const w = 0.4 + 0.6 * clamp01(slope / 200);
    gone += w * (1 - world.wood[tile] / full[tile]);
    n += w;
  });
  return n ? clamp01(gone / n) : 0;
}

function tell(t: Tribe, world: World, before: number, chronicle: Chronicle, tick: number): void {
  const full = grown(world);
  let was = 0;
  each(world, t.campX, t.campY, 2, (tile) => (was = Math.max(was, full[tile] / 255)));
  if (was < 0.5 || before < 0) return;
  const where = t.city || `du village de la tribu ${t.name}`;
  if (t.nearWood < 0.5 * was && !(t.woodTold & TOLD_FAR)) {
    t.woodTold |= TOLD_FAR;
    chronicle.add(tick, `Les plus vieux ont connu la forêt au pied ${t.city ? 'des murs' : 'des maisons'} ${t.city ? `de ${where}` : where}. Maintenant, on part à l'aube pour rapporter un fagot le soir.`, t.id);
  } else if (t.bare > 0.6 && !(t.woodTold & TOLD_BARE)) {
    t.woodTold |= TOLD_BARE;
    chronicle.add(tick, `Il ne reste que des souches sur les pentes autour ${t.city ? `de ${where}` : where}. Quand il pleut, l'eau descend brune, et les champs du haut n'ont plus que des cailloux.`, t.id);
  } else if (t.nearWood > 0.8 * was && t.bare < 0.25) t.woodTold = 0;
}

/** Les pluies d'une mauvaise semaine : rien ne les retient plus sur les pentes. */
function flood(t: Tribe, climate: Climate, here: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!t.canalAt || t.bare < 0.25 || tick - t.lastFlood < 6 * YEAR) return;
  if (!rng.chance(0.014 * (t.bare - 0.15) * clamp01((climate.rain[here] - 0.3) / 0.4))) return;
  const again = t.lastFlood > 0;
  t.lastFlood = tick;
  const drowned = t.field > 0 && t.crop > 0;
  t.crop *= 0.3;
  t.canal = Math.max(0, t.canal - 0.35);
  // La crue emporte aussi le sel des champs.
  t.salt *= 0.6;
  addHomes(t, -Math.min(6, 0.07 * t.homes));
  witness(t, 'nourriture', 0.8);
  wrong(t, 'foret', 0.35);
  chronicle.add(tick, again ? `La rivière déborde encore chez la tribu ${t.name}, et ${t.planting > 0.1 ? 'les jeunes arbres des collines ne retiennent encore rien' : 'personne n\'a replanté les collines'}.` : `Trois jours de pluie sur des collines sans arbres, et la rivière sort de son lit chez la tribu ${t.name}. ${drowned ? 'La récolte est sous la boue' : 'La boue couvre les champs'}, des maisons s'écroulent${t.canal > 0.1 ? ', les canaux sont à recreuser' : ''}.`, t.id);
}
