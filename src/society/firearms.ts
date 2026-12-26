import type { People, Tribe } from '../agents/people';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isVillage } from './cohesion';
import { knightPlaces } from './castles';
import { title } from './polity';
import { vassalsOf } from './realm';
import { Job } from './trades';

/**
 * Ce que la poudre change à ceux qui commandaient (les armes elles-mêmes sont dans arms.ts, les tranchées dans war.ts).
 *
 * Lois du monde :
 * - quinze ans pour faire un chevalier, quinze jours pour faire un arquebusier. Le jour où l'on compte, les seigneurs gardent leur nom,
 *   leur table et leur fauconnier, mais plus grand monde ne leur demande de charger. Ils vont à la cour ;
 * - un château qui résistait un an tombe en une semaine, et un canon coûte plus que ce qu'un seigneur possède.
 *   Un roi qui a des canons n'a presque plus besoin de s'en servir : ses vassaux obéissent mieux.
 */
export function freshFirearms() {
  return {
    /** Les chevaliers qui ont posé l'armure pour l'habit de cour. */
    courtiers: 0,
    tamed: false,
  };
}
export type FirearmState = ReturnType<typeof freshFirearms>;

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;

/** Une fois par mois. */
export function dailyFirearms(p: People, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id * 9) % 30 || !isVillage(t) || !t.found.includes('powder')) continue;
    if (t.found.includes('matchlock') && t.kit.arquebuses + t.kit.muskets >= 5 && !t.atWar.length) retire(p, t, chronicle, tick);
    tame(p, t, chronicle, tick);
  }
}

/** Un chevalier de trop par an range son armure : le plus vieux d'abord. */
function retire(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const knights = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.job[i] === Job.Knight && p.army[i] < 0 && !p.joust[i]);
  if (knights.length <= Math.max(1, knightPlaces(t)) || Math.floor(tick / TICKS_PER_DAY / 30) % 8) return;
  const i = knights.reduce((a, b) => (p.age[b] > p.age[a] ? b : a));
  p.job[i] = Job.None;
  if (t.courtiers++) return;
  const he = p.sex[i] ? 'Il' : 'Elle', first = !p.tribes.some((o) => o !== t && o.courtiers);
  chronicle.add(tick, first
    ? `${p.names[i]} a mis quinze ans à apprendre la lance. À l’exercice, une balle tirée par un apprenti boulanger a traversé son armure posée sur un piquet. ${he} l’accroche au-dessus de la cheminée, se commande un col de dentelle, et apprend à danser. C’est la fin des chevaliers, et le début des courtisans.`
    : `À ${nameOf(t)}, ${p.names[i]} range aussi son armure. Elle brillera les jours de fête.`, t.id);
}

/** « Le dernier argument des rois » : on obéit mieux à qui peut ouvrir un château en trois jours. */
function tame(p: People, L: Tribe, chronicle: Chronicle, tick: number): void {
  const own = vassalsOf(p, L);
  if (L.kit.cannons < 2 || !own.length) return;
  for (const v of own) if (v.kit.cannons < 0.5 * L.kit.cannons) v.strain *= 0.94;
  if (L.tamed || own.length < 2 || !own.some((v) => v.keep)) return;
  L.tamed = true;
  if (p.tribes.some((o) => o !== L && o.tamed)) return;
  chronicle.add(tick, `${title(p, L)} fait rouler ${Math.floor(L.kit.cannons)} canons de château en château, sans tirer. À chaque étape, on ouvre la porte, on offre à dîner, et l’on se souvient soudain d’avoir prêté serment.`, L.id);
}
