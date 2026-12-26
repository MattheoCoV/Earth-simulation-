import type { People, Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { computeRivers, type Rivers } from '../world/rivers';
import { waterways } from '../world/waterways';
import { type World, tileIndex } from '../world/world';
import { isVillage } from './cohesion';
import { remember } from './diplomacy';
import { hasLaw, wrong } from './laws';
import { title, will } from './polity';

/**
 * L'eau que l'on mène où l'on veut, et celle que l'on salit.
 *
 * Lois du monde :
 * - une rivière qui passe près des champs peut les arroser, si beaucoup de bras creusent un canal. Plus le pays est sec, plus
 *   il y gagne : l'eau fait d'un désert le meilleur des champs. Les premiers canaux connus ont environ 8 000 ans (Choga Mami) ;
 * - un canal s'envase. Il faut le recreuser tous les ans, tous ensemble, sinon il se perd ;
 * - dans un pays chaud et sec, l'eau s'en va et le sel reste. En quelques générations la terre blanchit, le blé recule devant
 *   l'orge, puis plus rien ne pousse (Jacobsen et Adams, 1958). La terre qu'on laisse reposer se remet, mais il faut accepter
 *   de moins récolter : un chef prudent le fait, un chef avide non ;
 * - une rivière ne sert qu'une fois : par temps sec, ceux d'aval reprochent à ceux d'amont l'eau qui n'arrive plus ;
 * - beaucoup de monde au même endroit salit son eau et ses rues. La fièvre y vient plus souvent, et les petits y meurent davantage.
 *   Des égouts couverts la font reculer (Mohenjo-daro, vers 2500 av. J.-C.) ;
 * - l'eau d'une source plus haute descend toute seule. Un aqueduc (Jerwan, vers 690 av. J.-C.) l'amène au milieu de la cité.
 *   Mais qui l'assiège peut le couper, comme les Goths devant Rome en 537.
 */

/** Une prise d'eau dans la rivière, ou une source : la case, le point de départ et le chemin jusqu'au village, en cases depuis le camp. */
export interface Conduit {
  tile: number;
  x: number;
  y: number;
}

export function freshWater() {
  return {
    /** Les canaux des champs (0 : aucun, 1 : tout le pays autour du village est arrosé). */
    canal: 0,
    canalAt: null as Conduit | null,
    /** L'eau y coule-t-elle en ce moment ? */
    flowing: false,
    /** Le sel remonté dans la terre arrosée, 0..1. */
    salt: 0,
    /** On laisse reposer une partie des champs pour que la terre se remette. */
    resting: false,
    drains: 0,
    aqueduct: 0,
    springAt: null as Conduit | null,
    /** Rues et eaux sales, 0..1. */
    filth: 0,
    /** Premières fois racontées (bits TOLD_…). */
    waterTold: 0,
    /** Dernière fois que l'on a crié contre ceux d'amont. */
    waterCry: -1e9,
  };
}

export type WaterState = ReturnType<typeof freshWater>;

const TOLD_CANAL = 1, TOLD_SALT = 2, TOLD_RUIN = 4, TOLD_REST = 8, TOLD_DRAINS = 16, TOLD_AQUEDUCT = 32, TOLD_UPSTREAM = 64, TOLD_GREEN = 128;

/** Il faut du monde pour creuser et entretenir. */
const CANAL_PEOPLE = 45, DRAIN_PEOPLE = 120, AQUEDUCT_PEOPLE = 170;
/** Jusqu'où l'on va chercher la rivière, puis la source (en cases). */
const CANAL_REACH = 2.6, SPRING_REACH = 7;
/** Ce qu'une heure de travail ajoute à chaque chantier. */
const DIG = 0.00012, DRAIN = 0.00002, ARCH = 0.00001;
/** Un canal que personne ne cure est comblé en trois ans. */
const SILT = 0.0009;
/** Assez d'eau dans la rivière pour en détourner. */
const FLOW = 40;
/** La terre se sale en trois ou quatre générations, dans le pire des pays ; elle se remet un peu plus vite. */
const SALTING = 1 / (110 * 360), RESTED = 1 / (45 * 360);
const YEAR = 360 * TICKS_PER_DAY;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** À quel point le pays manque de pluie, 0..1 : c'est là qu'un canal change tout. */
export const dryness = (world: World, t: Pick<Tribe, 'campX' | 'campY'>) => clamp01((0.6 - world.moisture[tileIndex(world, t.campX, t.campY)]) / 0.4);

/** Ce que ses canaux ajoutent à ses champs, 0..1,2 : rien sans eau dans la rivière, moins sur une terre salée ou qui se repose. */
export function irrigation(t: Tribe, world: World): number {
  if (t.canal < 0.1 || !t.flowing) return 0;
  return t.canal * (0.2 + dryness(world, t)) * (1 - 0.9 * t.salt) * (t.resting ? 0.75 : 1);
}

/** Le sel gâche aussi la terre que la pluie arrose un peu. */
export const saltLoss = (t: Tribe) => 1 - 0.5 * t.salt;

/** Un champ arrosé pousse aussi quand il ne pleut pas. */
export const watered = (t: Tribe, plants: number) => (t.flowing ? Math.max(plants, (0.25 + 0.55 * t.canal) * (1 - 0.6 * t.salt)) : plants);

/** De l'eau propre au milieu de la cité. */
export const pipedWater = (t: Tribe) => t.aqueduct >= 0.7;

/** Combien de fois plus souvent la fièvre naît, et à quelle vitesse elle passe : la saleté l'aide, les égouts et l'eau propre la gênent. */
export const feverOdds = (t: Tribe) => (1 + 0.8 * t.filth) * (1 - 0.45 * t.drains) * (pipedWater(t) ? 0.8 : 1) * (1 - 0.15 * t.paved) * (1 - 0.8 * Math.min(1, t.modern.fx.hygiene));
export const feverSpread = (t: Tribe) => (1 - 0.3 * t.drains) * (pipedWater(t) ? 0.85 : 1) * (1 - 0.6 * Math.min(1, t.modern.fx.hygiene));
/** Ce que la saleté ajoute au risque de perdre un tout-petit. */
export const infantToll = (t: Tribe) => (1 + 0.6 * t.filth) * (1 - 0.75 * Math.min(1, 0.6 * t.modern.fx.hygiene + 0.4 * t.modern.fx.sante));

// --- Où creuser ---

const rivers = new WeakMap<World, Rivers>();
function riversOf(world: World): Rivers {
  let r = rivers.get(world);
  if (!r) rivers.set(world, (r = computeRivers(world)));
  return r;
}

/** Le bord de rivière le plus proche du village, en préférant l'amont : l'eau descend jusqu'aux champs. */
export function intake(world: World, t: Pick<Tribe, 'campX' | 'campY' | 'reach'>): Conduit | null {
  const waters = waterways(world);
  let best: Conduit | null = null, score = -Infinity;
  for (let far = t.reach + 0.35; far <= CANAL_REACH; far += 0.08)
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2, x = Math.cos(a) * far, y = Math.sin(a) * far;
      const ax = t.campX + x, ay = t.campY + y;
      if (ay < 0 || ay >= world.height || waters.riverDistance(ax, ay) > 0.03) continue;
      const s = waters.elevationAt(ax, ay) / 400 - far;
      if (s > score) (score = s), (best = { tile: tileIndex(world, ax, ay), x, y });
    }
  return best;
}

/** Une source plus haute que le village, d'où l'eau peut descendre : pas trop loin, jamais de l'autre côté de la mer. */
export function spring(world: World, t: Pick<Tribe, 'campX' | 'campY'>, free: (tile: number) => boolean = () => true): Conduit | null {
  const W = world.width, here = world.elevation[tileIndex(world, t.campX, t.campY)];
  const { flow } = riversOf(world);
  let best: Conduit | null = null, score = 0;
  for (let dy = -SPRING_REACH; dy <= SPRING_REACH; dy++)
    for (let dx = -SPRING_REACH; dx <= SPRING_REACH; dx++) {
      const d = Math.hypot(dx, dy), cy = Math.floor(t.campY) + dy;
      if (d < 1.5 || d > SPRING_REACH || cy < 0 || cy >= world.height) continue;
      const tile = tileIndex(world, t.campX + dx, cy);
      if (world.elevation[tile] < here + 60 || world.freshwater[tile] < 80 || flow[tile] < 1) continue;
      const s = Math.min(1, (world.elevation[tile] - here) / 400) + 0.4 * (world.freshwater[tile] / 255) - 0.12 * d;
      if (s <= score || !free(tile)) continue;
      const x = Math.floor(t.campX) + dx + 0.5 - t.campX, y = cy + 0.5 - t.campY;
      // Pas de mer ni de creux profond sur le chemin.
      let dry = true;
      for (let k = 1; k < 12 && dry; k++) {
        const e = world.elevation[(Math.floor(t.campY + (y * k) / 12)) * W + ((Math.floor(t.campX + (x * k) / 12) % W) + W) % W];
        dry = e >= 0 && e > here - 80;
      }
      if (dry) (score = s), (best = { tile, x, y });
    }
  return best;
}

/** Une source que personne d'autre ne tient ni ne capte déjà. */
function freeSpring(p: People, world: World, t: Tribe): (tile: number) => boolean {
  const W = world.width, taken = p.tribes.filter((o) => o !== t && o.population > 0 && o.springAt && o.aqueduct > 0).map((o) => o.springAt!.tile);
  return (tile) => {
    const holder = p.land?.holder(tile) ?? -1;
    return (holder < 0 || holder === t.id) && !taken.some((k) => Math.max(Math.abs((k % W) - (tile % W)), Math.abs(Math.floor(k / W) - Math.floor(tile / W))) < 2);
  };
}

/** A boit-elle avant B à la même rivière ? */
export function upstream(world: World, A: Tribe, B: Tribe): boolean {
  if (!A.canalAt || !B.canalAt) return false;
  const { down } = riversOf(world), W = world.width, goal = B.canalAt.tile;
  let i = A.canalAt.tile;
  for (let k = 0; k < 40 && i >= 0; k++) {
    i = down[i];
    if (i < 0) return false;
    const dx = Math.abs((i % W) - (goal % W));
    if (Math.min(dx, W - dx) <= 1 && Math.abs(Math.floor(i / W) - Math.floor(goal / W)) <= 1) return true;
  }
  return false;
}

// --- Les chantiers ---

const calm = (t: Tribe) => t.besieged < 0;

export const wantsCanal = (t: Tribe) => t.canalAt !== null && t.found.includes('canal') && calm(t) && t.population >= CANAL_PEOPLE && t.salt < 0.8 && t.canal < (t.site === 'canal' || !(t.waterTold & TOLD_CANAL) ? 1 : 0.75);
export const wantsDrains = (t: Tribe) => t.city !== '' && t.found.includes('drain') && calm(t) && t.population >= DRAIN_PEOPLE && t.drains < (t.site === 'égouts' || !(t.waterTold & TOLD_DRAINS) ? 1 : 0.7);
export const wantsAqueduct = (t: Tribe) => t.city !== '' && t.springAt !== null && t.found.includes('aqueduct') && calm(t) && !t.atWar.length && t.population >= AQUEDUCT_PEOPLE && t.aqueduct < (t.site === 'aqueduc' || !(t.waterTold & TOLD_AQUEDUCT) ? 1 : 0.7);

/** Une heure de travail sur l'un de ces chantiers. */
export function raiseWaterwork(t: Tribe, chronicle: Chronicle, tick: number): void {
  const done = (bit: number, text: string) => {
    t.site = '';
    if (t.waterTold & bit) return;
    t.waterTold |= bit;
    chronicle.add(tick, text, t.id);
  };
  if (t.site === 'canal') {
    // Quand la loi dit à qui revient quel tronçon, on ne cure plus à moitié.
    t.canal = Math.min(1, t.canal + DIG * (hasLaw(t, 'eau') ? 1.3 : 1));
    if (t.canal >= 1) done(TOLD_CANAL, `La tribu ${t.name} ouvre la dernière digue : la rivière entre dans ses canaux et court entre les champs. Il faudra les recreuser chaque année, tous ensemble.`);
  } else if (t.site === 'égouts') {
    t.drains = Math.min(1, t.drains + DRAIN);
    if (t.drains >= 1) done(TOLD_DRAINS, `Sous les rues de ${t.city}, des rigoles de brique couvertes emportent l'eau sale hors des murs : la cité a des égouts.`);
  } else if (t.site === 'aqueduc') {
    t.aqueduct = Math.min(1, t.aqueduct + ARCH);
    if (t.aqueduct >= 1) done(TOLD_AQUEDUCT, `L'eau d'une source des hauteurs descend jusqu'au milieu de ${t.city} : son aqueduc est achevé, et l'on boit frais même en plein été.`);
  }
}

/** Les assiégeants coupent l'aqueduc : la cité boit de nouveau à ses puits, ou n'a plus rien. */
export function cutAqueduct(A: Tribe, B: Tribe, chronicle: Chronicle, tick: number): void {
  if (!pipedWater(B)) return;
  B.aqueduct = 0.45;
  chronicle.add(tick, `La tribu ${A.name} coupe l'aqueduc de ${B.city || `la tribu ${B.name}`} : l'eau ne coule plus dans la cité.`, B.id);
}

/** Le village s'en va : ses canaux se comblent, le reste est abandonné. */
export function leaveWaterworks(t: Tribe): void {
  const { waterTold } = t;
  Object.assign(t, freshWater(), { waterTold });
}

/** Une fois par jour : l'eau coule ou non, la vase, le sel, la saleté ; une fois par mois : où creuser, et les reproches d'aval. */
export function dailyWater(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (!isVillage(t)) {
      if (t.canal || t.drains || t.aqueduct || t.canalAt || t.salt) leaveWaterworks(t);
      continue;
    }
    if ((day + t.id * 7) % 30 === 0) monthly(p, t, world, rng, chronicle, tick);

    // Beaucoup de monde serré entre des murs, et des bêtes.
    const crowd = clamp01((t.population - 70) / 260) * (t.wall >= 0.7 ? 1 : 0.8);
    t.filth += (crowd * (1 - 0.75 * t.drains) * (pipedWater(t) ? 0.8 : 1) - t.filth) * 0.01;
    t.drains = Math.max(0, t.drains - 0.00012);
    t.aqueduct = Math.max(0, t.aqueduct - 0.00008);

    if (!t.canal || !t.canalAt) {
      t.flowing = false;
      t.salt = Math.max(0, t.salt - RESTED);
      continue;
    }
    const tile = t.canalAt.tile, dry = dryness(world, t);
    t.canal = Math.max(0, t.canal - SILT * (hasLaw(t, 'eau') ? 0.7 : 1));
    t.flowing = t.canal >= 0.1 && climate.water[tile] >= FLOW && climate.temperature[tile] > -2;
    if (t.flowing && !(t.waterTold & TOLD_GREEN) && t.canal >= 0.7 && dry > 0.5) {
      t.waterTold |= TOLD_GREEN;
      chronicle.add(tick, `Autour du village de la tribu ${t.name}, tout est jaune, sauf ses champs : l'eau des canaux les garde verts quand il ne pleut pas.`, t.id);
    }
    // L'eau s'évapore, le sel reste.
    const heat = clamp01((climate.temperature[tile] - 12) / 14);
    if (t.flowing && !t.resting) t.salt = Math.min(1, t.salt + SALTING * t.canal * dry * heat * 1.6);
    else t.salt = Math.max(0, t.salt - RESTED * (t.resting ? 0.8 : 1));

    if (t.canal < 0.08 && t.site !== 'canal' && t.waterTold & TOLD_CANAL) {
      t.canal = 0;
      t.waterTold &= ~TOLD_CANAL;
      chronicle.add(tick, `Plus personne ne cure les canaux de la tribu ${t.name} : la vase les a comblés.`, t.id);
    }
  }
}

function monthly(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  // Le village a grandi jusqu'à la prise d'eau, ou n'en a pas encore.
  if (t.canalAt && Math.hypot(t.canalAt.x, t.canalAt.y) < t.reach + 0.15) t.canalAt = null;
  if (!t.canalAt && t.population >= CANAL_PEOPLE - 10) t.canalAt = intake(world, t);
  if (t.city && t.aqueduct <= 0) {
    // Tant que rien n'est bâti, on regarde encore où aller chercher l'eau : la colline a pu changer de mains.
    const free = freeSpring(p, world, t);
    if (!t.springAt || !free(t.springAt.tile)) t.springAt = spring(world, t, free);
  }
  if (t.canal < 0.3) return;
  wrong(t, 'eau', 0.012 * t.canal);

  // --- La terre blanchit : la laisser reposer, ou continuer quand même ? ---
  const soul = will(p, t);
  if (t.salt > 0.3 && !(t.waterTold & TOLD_SALT)) {
    t.waterTold |= TOLD_SALT;
    chronicle.add(tick, `Une croûte blanche paraît sur les champs de la tribu ${t.name} : à force d'arroser, le sel remonte. Le blé jaunit, on sème de l'orge à la place.`, t.id);
  }
  if (t.resting) {
    if (t.salt < 0.12 || (t.wants.nourriture > 0.5 && rng.chance(0.3))) t.resting = false;
  } else if (t.salt > 0.3 && t.wants.nourriture < 0.35 && rng.chance(0.12 * soul.caution * (0.3 + soul.generosity))) {
    t.resting = true;
    if (!(t.waterTold & TOLD_REST)) {
      t.waterTold |= TOLD_REST;
      chronicle.add(tick, `${title(p, t)} fait laisser un champ sur deux au repos. On récoltera moins, mais les mauvaises herbes boiront l'eau salée et la terre se remettra.`, t.id);
    }
  }
  if (t.salt > 0.7 && !(t.waterTold & TOLD_RUIN)) {
    t.waterTold |= TOLD_RUIN;
    chronicle.add(tick, `La terre de la tribu ${t.name} est blanche de sel et ne rend presque plus rien. Ce que les canaux avaient donné, ils l'ont repris.`, t.id);
  } else if (t.salt < 0.2) t.waterTold &= ~(TOLD_RUIN | TOLD_SALT);

  // --- Ceux d'aval regardent l'eau baisser. ---
  if (!t.hardship.some((h) => h.kind === 'secheresse') && t.flowing) return;
  for (const A of p.tribes) {
    if (A === t || A.population <= 0 || A.canal < 0.4 || A.overlord === t.id || t.overlord === A.id || !upstream(world, A, t)) continue;
    t.flowing = false;
    t.canal = Math.max(0.1, t.canal - 0.02);
    remember(t, A, 'eau', -0.35, 'ils gardent l’eau de la rivière en amont', tick, 1.4);
    if (!(t.waterTold & TOLD_UPSTREAM) || tick - t.waterCry > 15 * YEAR) {
      t.waterTold |= TOLD_UPSTREAM;
      t.waterCry = tick;
      chronicle.add(tick, `La rivière est presque à sec. En amont, la tribu ${A.name} remplit ses canaux ; en aval, ceux de la tribu ${t.name} restent vides, et l'on y parle d'aller ouvrir les digues.`, t.id);
    }
  }
}

// --- Ce que l'affichage reçoit ---

export interface WaterView {
  canal: number;
  flowing: boolean;
  /** Prise d'eau et source, en cases depuis le camp ([0, 0] : aucune). */
  from: [number, number];
  salt: number;
  resting: boolean;
  dry: boolean;
  drains: number;
  aqueduct: number;
  spring: [number, number];
  filth: number;
}

export const NO_WATER: WaterView = { canal: 0, flowing: false, from: [0, 0], salt: 0, resting: false, dry: false, drains: 0, aqueduct: 0, spring: [0, 0], filth: 0 };

export function waterView(t: Tribe): WaterView {
  if (!t.canal && !t.drains && !t.aqueduct && t.filth < 0.05) return NO_WATER;
  return {
    canal: t.canalAt ? t.canal : 0, flowing: t.flowing, from: t.canalAt ? [t.canalAt.x, t.canalAt.y] : [0, 0], salt: t.salt, resting: t.resting, dry: t.canal > 0 && !t.flowing,
    drains: t.drains, aqueduct: t.springAt ? t.aqueduct : 0, spring: t.springAt ? [t.springAt.x, t.springAt.y] : [0, 0], filth: t.filth,
  };
}
