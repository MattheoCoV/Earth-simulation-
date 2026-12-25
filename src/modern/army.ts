import type { Tribe } from '../agents/people';
import { useOf } from './state';

/**
 * Se battre au temps des fusils.
 *
 * Lois du monde : ce n'est plus le courage qui compte d'abord, c'est l'usine derrière. Un régiment qui a des cartouches en vaut dix qui n'en ont
 * plus ; une mitrailleuse arrête une charge, un char passe la tranchée, un avion voit venir. Et l'arme qui efface une ville
 * fait surtout peur : personne n'attaque celui qui l'a.
 */
/** Ce que valent ses armes de plus que l'arme à la main, munitions comprises (1 : pas plus). */
export function firepower(t: Tribe): number {
  const m = t.modern;
  if (!m.open || m.fx.armes <= 0) return 1;
  const shells = Math.min(1, m.stock.armes / Math.max(4, 0.06 * t.population));
  return 1 + 2.4 * m.fx.armes * (0.35 + 0.65 * shells);
}
/** Une journée de guerre mange des munitions. */
export function spendShells(t: Tribe, men: number): void {
  t.modern.stock.armes = Math.max(0, t.modern.stock.armes - 0.03 * men);
}
/** L'a-t-elle, et de quoi l'envoyer ? */
export const armedForDoom = (t: Tribe) => t.modern.open && useOf(t, 'bombe') > 0.3 && t.modern.told.includes('silo');

/** L'allure des soldats : ce que l'on voit d'eux de loin. */
export type Uniform = '' | 'habit' | 'capote' | 'treillis';
export const uniformOf = (t: Tribe): Uniform => (!t.modern.open ? '' : useOf(t, 'char') > 0.4 || useOf(t, 'radar') > 0.3 ? 'treillis' : useOf(t, 'fusilraye') > 0.4 ? 'capote' : useOf(t, 'regiments') > 0.4 ? 'habit' : '');
