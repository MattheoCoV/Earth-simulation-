import type { People, Tribe } from '../agents/people';
import { IRON, MADE_IN, PIECES, armsWanted } from './arms';
import { makes, plenty, stockOf } from './goods';
import { potterCost, smithCost } from './materials';
import { missingOre } from './ores';
import { Job, countJob } from './trades';
import { metalOf, needsArms } from './war';
import { SHOPS, hasShop, needsShop, type Shop, type ShopNow } from './workshops';

/**
 * Où en est chaque atelier, pour la carte et pour sa fiche : y travaille-t-on, et sinon pourquoi.
 * On relit les règles que suivent déjà les artisans (performWork dans trades.ts, make dans goods.ts, dailyArms dans arms.ts) :
 * rien n'est décidé ici, et rien ne change dans la partie.
 */
export function shopStates(p: People, t: Tribe, tick: number): Record<Shop, ShopNow> {
  let want: ReturnType<typeof armsWanted> | null = null;
  const state = (s: Shop): ShopNow => {
    const built = Math.max(0, t.shops[s]);
    if (!hasShop(t, s)) return { why: t.shop === s ? 'chantier' : built > 0 ? 'ruine' : 'absent', hands: 0, lack: '' };
    if (!needsShop(t, s)) return { why: 'absent', hands: 0, lack: '' };
    const now = (why: ShopNow['why'], hands: number, lack = ''): ShopNow => ({ why, hands, lack });
    switch (s) {
      case 'forge': {
        const hands = countJob(p, t, Job.Smith), ore = missingOre(t), metal = metalOf(t) !== '';
        if (!hands) return now('bras', 0);
        if (t.tools >= 0.5 * t.population - 1 && !needsArms(t)) return now('assez', hands);
        if (metal && ore) return now('matière', hands, ore);
        return t.wood < smithCost(true).wood! ? now('matière', hands, 'wood') : now('actif', hands);
      }
      case 'potier': {
        const hands = countJob(p, t, Job.Potter);
        if (!hands) return now('bras', 0);
        if (t.jars >= 5 * t.population - 1) return now('assez', hands);
        if (t.clay < potterCost.clay!) return now('matière', hands, 'clay');
        return t.wood < potterCost.wood! ? now('matière', hands, 'wood') : now('actif', hands);
      }
      case 'tissage': {
        const hands = countJob(p, t, Job.Weaver);
        if (!hands) return now('bras', 0);
        if (!makes(t, 'étoffe')) return now('matière', hands, 'laine');
        return stockOf(t, 'étoffe') > 3 * plenty(t, 'étoffe') + 5 ? now('assez', hands) : now('actif', hands);
      }
      case 'brasserie':
        if (!makes(t, 'bière')) return now('matière', 0, 'grain');
        return stockOf(t, 'bière') > 3 * plenty(t, 'bière') + 5 ? now('assez', 0) : now('actif', 0);
      default: {
        // Tannerie, armurerie, fonderie : on y vient le soir, tant qu'il manque une pièce d'équipement.
        want ??= armsWanted(p, t, tick);
        const w = want, due = PIECES.filter((k) => MADE_IN[k] === s && w[k] > t.kit[k] + 0.5);
        if (!due.length) return now('assez', 0);
        const fed = due.some((k) => !IRON[k] || t.ores.iron >= 0.5 || (s === 'fonderie' && t.ores.copper >= 6));
        return fed ? now('actif', 0) : now('matière', 0, 'iron');
      }
    }
  };
  return Object.fromEntries(SHOPS.map((s) => [s, state(s)])) as Record<Shop, ShopNow>;
}
