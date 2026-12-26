import type { TribeView } from '../agents/people';
import { hash } from './detail';
import type { Home, VillagePlan } from './village';

/**
 * Le feu qui court dans une ville. Il dure quelques jours, soit un clin d'œil quand le temps passe vite :
 * on le garde un moment à l'écran en l'estompant, pour qu'on ait le temps de le voir.
 */
const FADE = 2200;
const seen = new Map<number, { t: number; f: number }>();

/** À appeler à chaque nouvel état reçu de la simulation. */
export function noteBlazes(tribes: TribeView[], now: number): void {
  for (const t of tribes) if (t.blaze > 0 && t.population > 0) seen.set(t.id, { t: now, f: t.blaze });
}

/** Une autre planète : plus rien ne brûle. */
export const forgetBlazes = () => seen.clear();

/** Faut-il continuer d'animer ? */
export const blazing = () => seen.size > 0;

/** Force du feu à montrer chez cette tribu, 0..1. En pause, il brûle toujours. */
export function blazeOf(t: Pick<TribeView, 'id' | 'blaze'>, now: number): number {
  if (t.blaze > 0) {
    seen.set(t.id, { t: now, f: t.blaze });
    return t.blaze;
  }
  const s = seen.get(t.id);
  if (!s) return 0;
  const age = now - s.t;
  if (age > FADE) {
    seen.delete(t.id);
    return 0;
  }
  return s.f * (age < 200 ? 1 : 1 - (age - 200) / (FADE - 200));
}

/** Cette maison a-t-elle un toit de tuiles ? Les toits se refont un par un, dans le désordre. */
export const hasTiles = (t: Pick<TribeView, 'id' | 'tiles'>, n: number) => t.tiles > 0 && hash(t.id * 13 + n, 9) < t.tiles;

/** Les maisons en flammes : un quartier entier, de proche en proche, plutôt que des maisons au hasard. */
export function burningHomes(t: Pick<TribeView, 'id'>, plan: VillagePlan, f: number): Home[] {
  const n = Math.min(plan.homes.length, Math.ceil(plan.homes.length * 0.45 * f + 1));
  if (!plan.homes.length || f <= 0) return [];
  const from = plan.homes[(t.id * 7 + 3) % plan.homes.length];
  return [...plan.homes].sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y)).slice(0, n);
}
