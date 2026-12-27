import type { People, Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { atWar, remember } from '../society/diplomacy';
import { will } from '../society/polity';
import { free, rupture } from '../society/realm';
import { capital } from '../veins/kinds';
import { regimeOf } from './regimes';
import { useOf } from './state';
import { anew } from '../events/news';

/**
 * Les villes qui veulent leur nom sur la carte.
 *
 * Un village obéit parce qu'on le protège. Une ville de deux cents habitants, qui a sa gazette et ses écoles, finit par se demander pourquoi.
 *
 * Lois du monde :
 * - l'idée vient de ce qu'on lit et de ce qu'on paie. Une ville conquise y pense plus tôt, une ville qui a son conseil plus tard ;
 * - à force de vivre ensemble, on peut aussi ne plus rien vouloir du tout ;
 * - quand l'une y arrive, les autres prennent des notes ;
 * - celle qui commande peut rendre les clefs, et garder une amie. Ou refuser, et perdre les deux.
 */
const YEAR = 360 * 24;
const BIG = 110;
const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;

/** Assez grande, et assez d'écoles, pour se demander pourquoi elle obéit. */
export const mayDream = (V: Tribe): boolean => V.population >= BIG && !!V.city && V.age >= 11 && V.modern.open;

/** Le vote d'une ville qui en tient une autre : ce qui la pousse à rendre les clefs (0,45 : elle les rend). */
export function lettingGo(p: People, V: Tribe, L: Tribe, tick: number): number {
  const soul = will(p, L), regime = regimeOf(p, L);
  return 0.4 * soul.generosity - 0.3 * (1 - soul.caution) + (regime === 'democratie' ? 0.3 : regime === 'republique' || regime === 'constitution' ? 0.15 : regime === 'dictature' || regime === 'empire' ? -0.2 : 0) + 0.3 * Math.min(1.5, V.population / Math.max(1, L.population)) + (L.atWar.length ? 0.2 : 0) + 0.25 * L.crisis + (p.nations >= 0 ? 0.15 : 0) + 0.3 * (hash(V.id * 31 + L.id, Math.floor(tick / YEAR)) - 0.4);
}

/** Une fois par mois, pour chaque ville qui obéit. */
export function dreams(p: People, V: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = V.modern, L = p.tribes[V.overlord];
  if (!L || L.population <= 0 || V.bond === 'alliance' || atWar(V, L)) return void (m.flag = 0);
  if (!mayDream(V) || V.besieged >= 0) return;
  const read = useOf(V, 'droits') + 0.5 * m.fx.nouvelles;
  const seen = p.tribes.filter((t) => tick - t.modern.freed < 12 * YEAR).length;
  const grows = 0.007 * (0.3 + read) * (0.5 + 1.6 * V.strain + (V.bond === 'conquête' ? 0.4 : 0) + 0.5 * Math.min(1, V.population / Math.max(1, L.population)) + 0.35 * Math.min(3, seen)) - 0.006 * V.blend - (V.franchise ? 0.002 : 0);
  const was = m.flag;
  m.flag = Math.max(0, Math.min(1, m.flag + grows));
  const here = placeOf(V), there = placeOf(L);
  if (was < 0.55 && m.flag >= 0.55) chronicle.add(tick, anew(p, 'drapeau', [
    `Au matin, un drapeau que personne n’a jamais vu flotte sur le clocher de ${here}. La police de ${there} met deux heures à l’enlever. Le soir, il y en a dans toutes les cuisines.`,
    `À ${here}, un instituteur demande à ses élèves de dessiner leur pays. Aucun ne dessine ${there}. Il est convoqué, et toute la classe l’accompagne.`,
    `On joue une vieille chanson au théâtre de ${here}, et la salle se lève. Le gouverneur envoyé par ${there} se lève aussi, par politesse, puis comprend.`,
  ]), V.id);
  if (m.flag < 1 || !rng.chance(0.25)) return;
  m.flag = 0;
  if (lettingGo(p, V, L, tick) > 0.45) return letGo(p, V, L, chronicle, tick);
  m.freed = tick;
  rupture(p, V, L, `on a demandé poliment, puis par écrit, puis sur la grand-place, et ${there} a répondu par des soldats`, rng, chronicle, tick);
  if (atWar(V, L)) backers(p, V, L, chronicle, tick);
}

function letGo(p: People, V: Tribe, L: Tribe, chronicle: Chronicle, tick: number): void {
  const here = placeOf(V), there = placeOf(L), mines = L.modern.reach > 0.4;
  free(V);
  V.modern.freed = tick;
  remember(V, L, 'liberte', 0.7, 'ils nous ont laissés partir sans un coup de feu', tick, 1.2);
  remember(L, V, 'amis', 0.4, 'nous nous sommes quittés en amis', tick, 1);
  if (!V.allies.includes(L.id) && !V.atWar.length && !L.atWar.length) (V.allies.push(L.id), L.allies.push(V.id));
  chronicle.add(tick, anew(p, 'clefs', [
    `Il pleut sur la tribune. Le gouverneur envoyé par ${there} serre des mains, oublie son parapluie, et personne ne court après lui pour le lui rendre. ${capital(here)} est indépendante depuis onze minutes.`,
    `Oui : neuf voix sur dix. Le conseil de ${there} avait promis de respecter le vote, et le respecte, ce qui surprend tout le monde, à commencer par lui. ${capital(here)} devient un pays. Il lui manque encore un hymne, des timbres et une monnaie.`,
    `${capital(there)} rend ses clefs à ${here}, avec un discours sur l’amitié entre les peuples${mines ? ' et un contrat de quarante ans sur les mines' : ''}. On danse trois jours. Le quatrième, il faut ouvrir les guichets, et l’on s’aperçoit que c’est un métier.`,
  ]), V.id);
}

/** L'ennemi de celui qui nous tient a toujours quelques caisses en trop. */
function backers(p: People, V: Tribe, L: Tribe, chronicle: Chronicle, tick: number): void {
  const r = p.concert.pairs.filter((o) => (o.a === L.id || o.b === L.id) && o.heat > 0.3).sort((a, b) => b.heat - a.heat)[0];
  if (!r) return;
  const R = p.tribes[r.a === L.id ? r.b : r.a], guns = 0.2 * R.modern.stock.armes;
  if (guns < 2) return;
  R.modern.stock.armes -= guns;
  V.modern.stock.armes += guns;
  r.heat = Math.min(1, r.heat + 0.12);
  remember(V, R, 'secours', 0.5, 'leurs caisses sont arrivées quand il le fallait', tick, 1.2);
  remember(L, R, 'caisses', -0.3, 'ils arment ceux qui nous quittent', tick, 0.9);
  chronicle.add(tick, `Des caisses marquées « tracteurs » arrivent de nuit à ${placeOf(V)}, de la part de ${placeOf(R)}, qui trouve soudain très belle la liberté des peuples. ${capital(placeOf(L))} connaît bien ces tracteurs : elle a les mêmes.`, V.id);
}
