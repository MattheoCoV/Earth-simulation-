import type { TribeView } from '../agents/people';
import { FLAT, type Home, type VillagePlan } from './village';

/**
 * Les maisons perdues : ce que le feu ou l'abandon laisse derrière lui, le temps qu'on rebâtisse ou que l'herbe pousse.
 * On compare la ville d'aujourd'hui à celle que l'on a vue juste avant : c'est l'affichage qui se souvient, pas la partie.
 */
export interface Ruin extends Home {
  burnt: boolean;
}
/** Combien de temps on voit les décombres, en heures de la partie, et combien il en reste au plus dans une ville. */
const LASTS = 24 * 150, MOST = 40;
interface Past { homes: Home[]; at: string; lost: (Ruin & { since: number })[]; fire: number }
const past = new Map<number, Past>();
let clock = 0;

/** Une autre planète : on ne se souvient de rien. */
export const forgetRuins = () => past.clear();
/** À chaque nouvel état de la partie : l'heure qu'il est, et qui brûle. */
export function noteRuins(tribes: TribeView[], tick: number): void {
  if (tick < clock) past.clear();
  clock = tick;
  for (const t of tribes) if (t.blaze > 0) (past.get(t.id) ?? past.set(t.id, { homes: [], at: '', lost: [], fire: tick }).get(t.id)!).fire = tick;
}

export function ruinsOf(t: Pick<TribeView, 'id' | 'campX' | 'campY' | 'culture'>, plan: VillagePlan): Ruin[] {
  const at = `${t.campX.toFixed(2)},${t.campY.toFixed(2)},${t.culture.tradition}`;
  let own = past.get(t.id);
  if (!own) past.set(t.id, (own = { homes: plan.homes, at, lost: [], fire: -LASTS }));
  if (own.at !== at) (own.homes = plan.homes), (own.at = at), (own.lost = []);
  if (own.homes !== plan.homes) {
    // Ni sur la place, ni dans la cour, ni sur un atelier.
    const busy = plan.town ? [[plan.town.square.x, plan.town.square.y, plan.town.square.r], [plan.town.yard.x, plan.town.yard.y, plan.town.yard.r], [...plan.hall, 0.09], ...Object.values(plan.town.shops).flatMap((s) => (s ? [[s.x, s.y, 0.045]] : []))] : [];
    // Ni sur le rempart, ni au-delà : la ville qui se resserre rebâtit son mur devant elles.
    const taken = (h: Home) => Math.hypot(h.x, h.y / FLAT) > plan.radius - 0.06 || plan.homes.some((o) => Math.hypot(o.x - h.x, o.y - h.y) < 0.075) || (plan.next !== null && Math.hypot(plan.next.x - h.x, plan.next.y - h.y) < 0.075) || busy.some(([x, y, r]) => Math.hypot(x - h.x, y - h.y) < r + 0.03) || !plan.dry(h.x, h.y, 0.03);
    // (Une ville qui a tout remué d'un coup s'est agrandie : elle n'a rien perdu.)
    if (plan.homes.length < own.homes.length) for (const h of own.homes) if (!taken(h)) own.lost.push({ ...h, burnt: clock - own.fire < 24 * 12, since: clock });
    own.lost = own.lost.filter((h) => !taken(h)).slice(-MOST);
    own.homes = plan.homes;
  }
  if (own.lost.length && clock - own.lost[0].since > LASTS) own.lost = own.lost.filter((h) => clock - h.since <= LASTS);
  return own.lost;
}
