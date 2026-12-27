import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { isVillage } from '../society/cohesion';
import { bygone } from './state';

/**
 * Les villages suivent la ville.
 *
 * Un bourg de vingt maisons n'invente pas l'électricité, mais il finit par l'avoir : la ville dont il dépend tire une ligne, un colporteur vend
 * des tuiles, une route arrive. Il garde un temps de retard, et ce qu'on lui a apporté reste, même si la ville le quitte.
 * `lent` est l'âge que ses maisons, ses champs et ses lampes ont pris à d'autres (0 : aucun). Ce que lui-même sait n'a pas changé.
 */

/** Un village sans suzerain regarde ce que font ses voisins, pas plus loin que cela (en cases). */
const NEAR = 16;
/** Chances par mois de rattraper un âge : trois ans environ quand la ville est la sienne. */
const PACE = 0.03;

const nameOf = (t: Tribe) => t.city || t.name;
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);

/** La ville moderne qui l'éclaire, et l'âge qu'elle peut lui apporter. */
function lamp(p: People, t: Tribe, W: number): { from: Tribe; age: number } | null {
  let best: { from: Tribe; age: number } | null = null;
  const take = (o: Tribe, age: number) => age >= 11 && age > (best?.age ?? 0) && (best = { from: o, age });
  // Son suzerain, ou le suzerain de celui-ci : à eux de tirer les lignes.
  for (let o = t, k = 0; o.overlord >= 0 && k < 4; k++) if (bygone((o = p.tribes[o.overlord]))) take(o, o.age - 1);
  for (const o of p.tribes) if (o !== t && o.population > 0 && bygone(o) && !o.atWar.includes(t.id) && dist(o.campX, o.campY, t.campX, t.campY, W) < NEAR) take(o, o.age - 2);
  return best;
}

/** Ce que l'on raconte la première fois qu'un village change ainsi (`v` : le village, `c` : la ville). */
const TOLD: Record<number, (v: string, c: string) => string> = {
  11: (v, c) => `Un couvreur de ${c} fait le tour des villages avec une charrette de tuiles. À ${v}, on ôte le chaume maison après maison. Les vieux disent que l’on entend moins bien la pluie.`,
  12: (v, c) => `${upper(v)} achète sa première charrue de fonte à ${c}, à six familles. On la garde chacun son jour, et on la rend plus propre qu’on ne l’a prise.`,
  13: (v, c) => `Des hommes de ${c} plantent des poteaux jusqu’à ${v}. Le soir venu, une lampe s’allume au-dessus d’une table. Une très vieille femme souffle dessus, deux fois, puis va se coucher en la laissant faire.`,
  14: (v, c) => `La route de ${c} arrive goudronnée jusqu’à ${v}. Le premier dimanche, tout le village marche dessus dans un sens, puis dans l’autre, pour voir.`,
  15: (v, c) => `À ${v}, dix-sept personnes et du réseau partout. Les enfants savent ce qui se passe à ${c} avant ceux qui y habitent, et ils n’ont plus du tout envie d’y aller. Ou seulement cela.`,
};

/** Une fois par mois, pour ceux que les temps modernes n'ont pas encore gagnés d'eux-mêmes. */
export function reach(p: People, t: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern;
  if (bygone(t) || !isVillage(t) || t.besieged >= 0) return;
  if (!m.open) borrowed(t);
  const l = lamp(p, t, W);
  if (!l || l.age <= m.lent || !rng.chance(PACE * (l.from.age - 1 === l.age ? 1 : 0.6) * (1 + 0.5 * Math.min(4, l.age - Math.max(10, m.lent))))) return;
  m.lent = Math.max(11, m.lent + 1);
  const first = !p.tribes.some((o) => o !== t && (o.modern.lent ?? 0) >= m.lent);
  if (first && TOLD[m.lent]) chronicle.add(tick, TOLD[m.lent](nameOf(t), nameOf(l.from)).replace('dix-sept personnes', `${t.population} personnes`), t.id);
  if (!m.open) borrowed(t);
}

/** Ce que cela change vraiment : des charrues et de l'engrais, un médecin qui vient en voiture, une pompe au lieu du puits. */
export function borrowed(t: Tribe): void {
  const { fx, lent } = t.modern;
  if (!lent) return;
  const k = lent - 10;
  fx.champs = 0.05 * k;
  fx.sante = lent >= 12 ? 0.06 * (k - 1) : 0;
  fx.hygiene = lent >= 13 ? 0.08 * (k - 2) : 0;
}
