import type { Tribe } from '../agents/people';
import type { Kit } from '../society/arms';
import { metalOf } from '../society/ores';
import { VEINS, type VeinKind } from './kinds';
import { PLAIN, supplyOf } from './state';

/**
 * Ce que change une ressource que l'on a, ou que l'on n'a pas.
 *
 * Tout est réglé pour que « juste de quoi vivre » (PLAIN) ne change rien : un peuple sans grand gisement se débrouille comme avant.
 * En dessous, quelque chose s'arrête. Au-dessus, on forge mieux, plus vite, et l'on tire plus longtemps.
 */
const METAL: Record<'copper' | 'bronze' | 'iron', VeinKind> = { copper: 'cuivre', bronze: 'etain', iron: 'fer' };
const uses = (t: Tribe, kind: VeinKind) => VEINS[kind].use(t) > 0.05;

/** La qualité de ses armes : le métal que l'on n'épargne pas. */
export function steel(t: Tribe): number {
  const m = metalOf(t), kind: VeinKind = m ? METAL[m] : 'obsidienne';
  return uses(t, kind) ? 1 + 0.35 * (supplyOf(t, kind) - PLAIN) : 1;
}
/** À quelle vitesse va la forge. */
export const forgeHeat = (t: Tribe): number => { const m = metalOf(t); return m && uses(t, METAL[m]) ? 0.4 + supplyOf(t, METAL[m]) : 1; };

/** Sans poudre, un canon est une cloche couchée, et un mousquet un bâton lourd (0..1). */
export const powder = (t: Tribe): number => (uses(t, 'salpetre') ? Math.min(1, supplyOf(t, 'salpetre') / PLAIN) : 1);
export function loaded(t: Tribe, k: Kit): Kit {
  const g = powder(t);
  if (g >= 1 || k.guns + k.cannons + k.arquebuses + k.muskets + k.pistols <= 0) return k;
  const small = 0.15 + 0.85 * g;
  return { ...k, cannons: k.cannons * g * g, guns: k.guns * small, arquebuses: k.arquebuses * small, muskets: k.muskets * small, pistols: k.pistols * small };
}

/** Sans pétrole, les chars et les avions restent au garage ; sans terres rares, les drones restent au magasin. */
export const fuelled = (t: Tribe): number => (uses(t, 'petrole') ? Math.min(1, supplyOf(t, 'petrole') / 0.5) : 1);
export const wired = (t: Tribe): number => (uses(t, 'terresrares') ? Math.min(1, supplyOf(t, 'terresrares') / 0.5) : 1);

/** Ce qu'une chaîne de l'usine rend, selon ce qui arrive de la mine. */
export const lineSpeed = (t: Tribe, kind: VeinKind | undefined): number => (kind && uses(t, kind) ? Math.min(1.2, 0.1 + 1.5 * supplyOf(t, kind)) : 1);
