import type { Tribe } from '../agents/people';
import type { Kit } from '../society/arms';
import { PIECES } from '../society/arms';
import { fuelled, powder, wired } from '../veins/effects';
import { useOf } from './state';

/**
 * Se battre au temps des fusils.
 *
 * Lois du monde : ce n'est plus le courage qui compte d'abord, c'est l'usine derrière. Un régiment qui a des cartouches en vaut dix qui n'en ont
 * plus ; une mitrailleuse arrête une charge, un char passe la tranchée, un avion voit venir. Et l'arme qui efface une ville
 * fait surtout peur : personne n'attaque celui qui l'a.
 */
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Part des munitions qu'il lui faudrait et qu'elle a. */
export const supply = (t: Tribe) => Math.min(1, t.modern.stock.armes / Math.max(4, 0.06 * t.population));
const fueled = (t: Tribe) => t.modern.stock.carburant >= 2;

/** Ce que valent ses armes de plus que l'arme à la main, munitions comprises (1 : pas plus). */
export function firepower(t: Tribe): number {
  const m = t.modern;
  if (!m.open || m.fx.armes <= 0) return 1;
  return 1 + 2.4 * m.fx.armes * (0.35 + 0.65 * supply(t)) * (0.4 + 0.6 * powder(t));
}
/** Une heure de bataille mange des munitions, une heure de chars mange de l'essence. */
export function spendShells(t: Tribe, men: number): void {
  const s = t.modern.stock;
  if (!t.modern.open) return;
  s.armes = Math.max(0, s.armes - 0.004 * men);
  if (useOf(t, 'char') > 0.25) s.carburant = Math.max(0, s.carburant - 0.006 * men);
}
/** L'a-t-elle, et de quoi l'envoyer ? */
export const armedForDoom = (t: Tribe) => t.modern.open && useOf(t, 'bombe') > 0.3 && t.modern.told.includes('silo');

/** L'allure des soldats : ce que l'on voit d'eux de loin. */
export type Uniform = '' | 'habit' | 'capote' | 'treillis';
export const uniformOf = (t: Tribe): Uniform => (!t.modern.open ? '' : useOf(t, 'char') > 0.4 || useOf(t, 'radar') > 0.3 ? 'treillis' : useOf(t, 'fusilraye') > 0.4 ? 'capote' : useOf(t, 'regiments') > 0.4 || t.age >= 12 ? 'habit' : '');

/** Ce que n soldats emmènent derrière eux. */
export interface Park {
  guns: number;
  tanks: number;
  planes: number;
  drones: number;
}
export const NO_PARK: Park = { guns: 0, tanks: 0, planes: 0, drones: 0 };
export function parkOf(t: Tribe, men: number): Park {
  if (!t.modern.open || men < 4) return NO_PARK;
  const s = t.modern.stock, shells = 0.4 + 0.6 * supply(t), gas = fueled(t);
  const some = (use: number, per: number, most: number) => (use > 0.25 && s.armes >= 0.5 ? Math.min(most, Math.ceil((men / per) * use * shells)) : 0);
  return {
    guns: some(useOf(t, 'artillerie'), 11, 7),
    tanks: gas ? Math.round(some(useOf(t, 'char'), 12, 6) * fuelled(t)) : 0,
    planes: gas ? Math.round(Math.min(some(useOf(t, 'avion'), 12, 5), Math.floor(s.avions)) * fuelled(t)) : 0,
    drones: Math.round(some(useOf(t, 'drones'), 9, 6) * wired(t)),
  };
}

/** Combien d'hommes elle peut armer d'un vrai fusil. */
export const armed = (t: Tribe): number => Math.floor(t.kit.muskets);

/**
 * À quel point ceux qui défendent peuvent s'enterrer devant ceux qui attaquent (0..1) : une mitrailleuse et du fil de fer valent un rempart,
 * jusqu'au jour où quelque chose passe par-dessus.
 */
export function entrenched(D: Tribe, A: Tribe): number {
  if (!D.modern.open) return 0;
  const hold = Math.max(0.45 * useOf(D, 'fusilraye'), useOf(D, 'mitrailleuse')) * (0.4 + 0.6 * supply(D));
  const pass = A.modern.open ? (fueled(A) ? 0.8 * fuelled(A) * useOf(A, 'char') + 0.4 * useOf(A, 'reaction') : 0) + 0.4 * useOf(A, 'drones') : 0;
  return clamp(hold * (1 - pass));
}

/** Ce qu'on gagne à ne plus marcher : des trains, puis des camions. */
export const haste = (t: Tribe): number => (t.modern.open ? 1 + 0.7 * useOf(t, 'locomotive') + (fueled(t) ? 1.1 * useOf(t, 'automobile') : 0) : 1);
export const steamed = (t: Tribe): boolean => t.modern.open && useOf(t, 'bateauvapeur') > 0.25;
/** Des boîtes de conserve et des bottes : l'hiver n'arrête plus une armée. */
export const winters = (t: Tribe): boolean => t.modern.open && useOf(t, 'conserves') > 0.3 && uniformOf(t) !== '';

/** Tous les dix jours : les fusils sortent de l'arsenal, tout le reste part au grenier, puis au musée (`out` : ce que l'armée a emporté). */
export function modernArms(t: Tribe, out: Kit, adults: number): void {
  const s = t.modern.stock;
  for (const k of PIECES) if (k !== 'muskets') t.kit[k] *= k === 'pistols' ? 0.97 : 0.88;
  t.kit.muskets *= 0.996;
  const n = Math.min(0.55 * adults - t.kit.muskets - out.muskets, s.armes / 0.12, 0.06 * adults);
  if (n > 0) (t.kit.muskets += n), (s.armes -= 0.12 * n);
  // Les épées finissent au-dessus des cheminées.
  t.arms *= 0.9;
  t.speared = t.bowed = 1;
}
