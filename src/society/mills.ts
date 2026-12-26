import type { People, Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { Biome } from '../world/biomes';
import { waterways } from '../world/waterways';
import { type World, tileIndex } from '../world/world';
import { isVillage } from './cohesion';

/**
 * La roue et les moulins.
 *
 * Loi du monde : ce qui roule porte plus que ce qu'on traîne, si le sol est ouvert et s'il y a une bête pour tirer.
 * Et moudre le grain à la main prend des heures chaque jour : une meule qui tourne, puis une bête, puis une rivière
 * rendent ces heures à ceux qui moulaient. Le grain ne nourrit pas davantage, mais des bras se libèrent pour les métiers.
 *
 * Personne ne passe d'un moulin à l'autre par décision : chaque idée vient à quelqu'un en travaillant (voir mind/inventions.ts).
 * Le moulin à eau est le seul qu'il faille bâtir : il lui faut une vraie rivière, et il s'arrête quand elle est basse ou gelée.
 */

/** Ce que chaque sorte de sol laisse passer aux roues : la steppe porte un chariot, pas la jungle ni la montagne. */
const ROLLING: Partial<Record<Biome, number>> = {
  [Biome.Grassland]: 1,
  [Biome.Savanna]: 0.9,
  [Biome.Shrubland]: 0.8,
  [Biome.TemperateForest]: 0.55,
  [Biome.Desert]: 0.5,
  [Biome.Tundra]: 0.4,
  [Biome.Beach]: 0.4,
  [Biome.TropicalForest]: 0.35,
  [Biome.Taiga]: 0.3,
  [Biome.Rainforest]: 0.1,
  [Biome.Mountain]: 0.1,
};

/** Il faut du monde pour qu'un moulin à eau vaille la peine d'être bâti, et des bêtes pour en faire tourner un autre. */
const MILL_PEOPLE = 60;
const BEASTS = 3;
/** Environ 100 journées de travail. */
const MILL_PER_HOUR = 0.001;
/** Entre la berge et le milieu de la maison : la roue, sur le côté, trempe dans le courant. */
const BANK = 0.05;
/** En dessous, un ruisseau n'a plus la force de pousser la roue. */
const FLOW = 60;

export interface MillPlace {
  /** Par rapport au centre du camp, en cases. */
  x: number;
  y: number;
  /** La maison tourne son côté droit, celui de la roue, vers la rivière. */
  rot: number;
}

export function freshMills() {
  return {
    /** Le pays se prête-t-il aux roues (0..1) ? */
    rolling: 0,
    /** Le moulin à eau : sa place (null : pas de rivière commode), ce qui en est bâti (0..1), s'il tourne aujourd'hui. */
    millAt: null as MillPlace | null,
    mill: 0,
    milling: false,
    millTold: false,
    /** Ses moulins à vent qui tournent (voir works.ts). */
    windmills: 0,
    /** Dernière fois que la chronique a parlé d'une rivière trop basse. */
    millDry: -1e9,
  };
}

/** Le moulin reste derrière quand on quitte le village. */
export function leaveMill(t: Tribe): void {
  t.mill = 0;
  t.milling = false;
  t.millAt = null;
}

/** Ce que les charrettes apportent, 0..1 : savoir les faire, avoir des bêtes pour les tirer, et un pays où elles passent. */
export const haul = (t: Tribe) => (t.found.includes('wheel') && t.herd >= 2 ? t.rolling : 0);

/** Qui moud le grain, du plus pénible au plus commode. */
export type Grinding = '' | 'main' | 'tournante' | 'bete' | 'vent' | 'eau';
export function grinding(t: Tribe): Grinding {
  if (t.milling) return 'eau';
  if (t.windmills && t.besieged < 0) return 'vent';
  if (isVillage(t) && t.found.includes('beastmill') && t.herd >= BEASTS) return 'bete';
  return t.found.includes('quern') ? 'tournante' : t.found.includes('grind') ? 'main' : '';
}

/** Part des gens que les moulins libèrent pour un métier (moudre à la main occupait quelqu'un dans chaque maison). */
const FREED: Record<Grinding, number> = { '': 0, main: 0, tournante: 0.015, bete: 0.03, vent: 0.05, eau: 0.05 };
/** (Le vent s'ajoute à la rivière : plus personne n'attend son tour.) */
export const freedArms = (t: Tribe) => FREED[grinding(t)] + (t.windmills && t.milling ? 0.02 : 0);

/** Faut-il bâtir ou réparer le moulin à eau ? */
export const wantsMill = (t: Tribe) => t.millAt !== null && t.found.includes('watermill') && t.population >= MILL_PEOPLE && t.besieged < 0 && t.mill < (t.site === 'moulin' || !t.mill ? 1 : 0.7);

/** Une heure de chantier au moulin. */
export function raiseMill(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  t.mill = Math.min(1, t.mill + MILL_PER_HOUR);
  if (t.mill < 1) return;
  t.site = '';
  if (t.millTold) return;
  t.millTold = true;
  const first = !p.tribes.some((o) => o !== t && o.millTold);
  chronicle.add(tick, `Au bord de la rivière, la tribu ${t.name} achève son moulin : l'eau pousse la roue, la roue tourne la meule${first ? ". C'est la première machine qui travaille sans bras ni bêtes" : ''}.`, t.id);
}

/** Une berge au sec près du village, à l'écart de la porte, des voisins et des monuments : la plus proche. */
export function riverbank(p: People, world: World, t: Tribe): MillPlace | null {
  const waters = waterways(world), W = world.width, e = 0.01;
  const river = (x: number, y: number) => waters.riverDistance(t.campX + x, t.campY + y);
  const gate = t.reach * 0.86;
  const apart = (ox: number, oy: number, x: number, y: number) => {
    const dx = ox - t.campX - x;
    return Math.hypot(dx - Math.round(dx / W) * W, oy - t.campY - y);
  };
  for (let far = t.reach + 0.22; far < t.reach + 1.2; far += 0.06)
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      let x = Math.cos(a) * far, y = Math.sin(a) * far;
      const d = river(x, y);
      if (d < 0.02 || d > 0.12) continue;
      // Vers l'eau, puis à la bonne distance de la berge.
      let gx = river(x - e, y) - river(x + e, y), gy = river(x, y - e) - river(x, y + e);
      const len = Math.hypot(gx, gy);
      if (!(len > 1e-6) || len === Infinity) continue;
      (gx /= len), (gy /= len);
      x += gx * (d - BANK);
      y += gy * (d - BANK);
      if (Math.abs(river(x, y) - BANK) > 0.015 || Math.hypot(x, y / 0.86) < t.reach + 0.15) continue;
      if (Math.abs(x) < 0.27 && y > 0 && y < gate + 0.4) continue;
      const ax = t.campX + x, ay = t.campY + y;
      if (waters.lakeDistance(ax, ay) < 0.1 || waters.elevationAt(ax, ay) < 12) continue;
      if (p.monuments.some((m) => apart(m.x, m.y, x, y) < 0.35)) continue;
      if (p.tribes.some((o) => o !== t && o.population > 0 && apart(o.campX, o.campY, x, y) < o.reach + 0.3)) continue;
      return { x, y, rot: Math.atan2(-gy, gx) };
    }
  return null;
}

function rollingAt(world: World, t: Tribe): number {
  let sum = 0, n = 0;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const y = Math.floor(t.campY) + dy;
      if (y < 0 || y >= world.height) continue;
      const i = tileIndex(world, t.campX + dx, y);
      if (world.elevation[i] < 0) continue;
      sum += ROLLING[world.biome[i] as Biome] ?? 0;
      n++;
    }
  return n ? sum / n : 0;
}

/** Une fois par jour : la rivière pousse-t-elle la roue ? Une fois par mois : le pays, et la place du moulin. */
export function dailyMills(p: People, world: World, climate: Climate, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if ((day + t.id * 7) % 30 === 0) {
      t.rolling = rollingAt(world, t);
      // Le village a grandi jusqu'au moulin : on le démonte pour le remonter plus loin.
      if (t.millAt && Math.hypot(t.millAt.x, t.millAt.y / 0.86) < t.reach + 0.08) leaveMill(t);
      if (!t.millAt && isVillage(t) && t.population >= MILL_PEOPLE) t.millAt = riverbank(p, world, t);
    }
    if (!t.mill || !t.millAt) continue;
    t.mill = Math.max(0, t.mill - (t.besieged >= 0 ? 0.01 : 0.0003));
    const tile = tileIndex(world, t.campX + t.millAt.x, t.campY + t.millAt.y);
    const flows = climate.water[tile] >= FLOW && climate.temperature[tile] > -3;
    const ready = t.mill >= 0.7 && t.found.includes('watermill') && t.besieged < 0 && (t.milling || t.mill >= 0.95 || t.site !== 'moulin');
    if (t.milling && ready && !flows && climate.water[tile] < FLOW && tick - t.millDry > 10 * 360 * TICKS_PER_DAY) {
      t.millDry = tick;
      chronicle.add(tick, `La rivière est trop basse pour pousser la roue : le moulin de la tribu ${t.name} s'arrête, et l'on ressort les meules à bras.`, t.id);
    }
    t.milling = ready && flows;
  }
}

/** Ce que l'affichage reçoit. */
export interface MillView {
  /** Le moulin à eau (0 : aucun), sa place par rapport au camp, et s'il tourne. */
  built: number;
  x: number;
  y: number;
  rot: number;
  turning: boolean;
  grinding: Grinding;
  /** Une meule tournée par une bête, dans la cour du grenier. */
  beast: boolean;
  /** Ses marchands ont des charrettes. */
  carts: boolean;
}
export const NO_MILL: MillView = { built: 0, x: 0, y: 0, rot: 0, turning: false, grinding: '', beast: false, carts: false };

export function millView(t: Tribe): MillView {
  const by = grinding(t), at = t.mill > 0 ? t.millAt : null;
  return {
    built: at ? t.mill : 0, x: at?.x ?? 0, y: at?.y ?? 0, rot: at?.rot ?? 0, turning: t.milling, grinding: by,
    // Le moulin à eau ne chasse pas tout de suite la meule à âne : elle reprend quand la rivière est basse.
    beast: isVillage(t) && t.found.includes('beastmill') && t.herd >= BEASTS, carts: haul(t) > 0.25,
  };
}
