import { type People, type Tribe, leaderOf } from '../agents/people';
import type { Rng } from '../core/rng';
import { guarded } from '../borders/state';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isFree } from './bondage';
import { isVillage } from './cohesion';
import { pack } from './companions';
import { allied, atWar, balance, remember, strength } from './diplomacy';
import { hasLaw } from './laws';
import { title, will } from './polity';
import { honor } from './prestige';
import { sameRealm } from './realm';
import { wayTo } from './seafaring';
import { Job, countJob } from './trades';
import { away } from './war';

/**
 * Vols de bêtes, sang versé, et ce qui l'efface.
 *
 * Lois du monde :
 * - des jeunes sans peur, qui n'ont encore rien à eux, regardent les bêtes du voisin. Une nuit, ils y vont ;
 *   ceux qui en ramènent sont fêtés. Un chef prudent, ou qui tient à ses voisins, les retient ;
 * - si on les surprend, on se bat, et il arrive que quelqu'un y reste ;
 * - un mort appelle une vengeance : ses proches vont en chercher une chez l'autre, qui en cherchera une à son tour ;
 * - un chef qui veut arrêter cela rend les bêtes et en donne d'autres pour le sang. En face, on accepte, ou l'on n'oublie pas ;
 * - ce qui n'est pas réglé reste dans les mémoires, et finit par peser dans les conseils de guerre (voir diplomacy.ts).
 */
export interface Feud {
  /** Bêtes volées et vies prises, pas encore rendues ni payées. */
  beasts: number;
  blood: number;
  /** Le dernier des leurs tombé dans cette querelle. */
  who: string;
  since: number;
  /** Quand on a proposé de régler l'affaire pour la dernière fois. */
  offered: number;
}

export function freshFeuds() {
  return {
    /** Ce que d'autres tribus lui doivent, par tribu. */
    feuds: {} as Record<number, Feud>,
    /** Dernière sortie de ses jeunes. */
    prowled: -1e9,
  };
}

const YEAR = 360 * TICKS_PER_DAY;
const ROUND = 10;
/** Jusqu'où l'on va de nuit chercher des bêtes, et ce que des chevaux y ajoutent. */
const PROWL = 7;
const RIDE = 4;
/** Des jeunes ne repartent pas avant la saison suivante. */
const REST = YEAR / 2;
/** Le prix d'une vie, en bêtes. */
const LIFE = 4;
/** Une querelle dont personne ne parle plus. */
const FORGOTTEN = 12 * YEAR;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const beasts = (n: number) => (n > 1 ? `${n} bêtes` : 'une bête');
const list = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`);
const debt = (B: Tribe, A: Tribe, tick: number): Feud => (B.feuds[A.id] ??= { beasts: 0, blood: 0, who: '', since: tick, offered: -1e9 });

/** Les jeunes hommes hardis du village, les plus téméraires d'abord. */
function lads(p: People, t: Tribe): number[] {
  return (p.members[t.id] ?? [])
    .filter((i) => p.alive[i] && p.sex[i] === 1 && p.age[i] >= 15 && p.age[i] < 27 && p.caution[i] < 0.5 && p.health[i] > 0.7 && isFree(p, i) && !away(p, i))
    .sort((a, b) => p.caution[a] - p.caution[b]);
}

export function dailyFeuds(p: People, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const day = Math.floor(tick / TICKS_PER_DAY);
  for (const A of alive) {
    if ((day + A.id * 3 + 5) % ROUND) continue;
    for (const key in A.feuds) {
      const B = p.tribes[Number(key)];
      if (!B || B.population <= 0 || tick - A.feuds[key].since > FORGOTTEN) delete A.feuds[key];
      else if (!atWar(A, B)) amends(p, B, A, A.feuds[key], rng, chronicle, tick);
    }
    prowl(p, A, alive, rng, chronicle, tick, W);
  }
}

/** Des jeunes sortent la nuit : pour des bêtes, ou pour venger l'un des leurs. */
function prowl(p: People, A: Tribe, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  if (A.besieged >= 0 || tick - A.prowled < REST) return;
  const band = lads(p, A);
  if (band.length < 3) return;
  const reach = PROWL + (A.horses >= band.length ? RIDE : 0), own = A.herd / Math.max(1, A.population);
  let prey: Tribe | null = null, best = 0, revenge = false;
  for (const B of alive) {
    const r = A.relations[B.id];
    if (B === A || r === undefined || allied(A, B) || atWar(A, B) || sameRealm(p, A, B) || tick < (A.truce[B.id] ?? -1e9)) continue;
    const d = wayTo(p, A, B, W);
    if (d > reach) continue;
    // Qui a beaucoup de bêtes à lui regarde moins celles des autres.
    const envy = B.herd < 4 ? 0 : clamp01(B.herd / Math.max(1, A.population) * 2) * clamp01(1.3 - 2 * own);
    const blood = (A.feuds[B.id]?.blood ?? 0) > 0 && !hasLaw(A, 'sang');
    const pull = ((envy + (blood ? 0.9 : 0)) * (1 - 0.8 * Math.max(0, r))) / (1 + 0.08 * d);
    if (pull > best) (best = pull), (prey = B), (revenge = blood);
  }
  if (!prey) return;
  const soul = will(p, A);
  const hold = 0.35 * soul.caution + 0.35 * soul.generosity + (hasLaw(A, 'sang') ? 0.2 : 0);
  if (!rng.chance(0.05 * best * Math.min(1, band.length / 8) * (1.1 - hold))) return;
  A.prowled = tick;
  if (revenge) avenge(p, A, prey, band.slice(0, 4), rng, chronicle, tick);
  else rustle(p, A, prey, band.slice(0, 3 + rng.int(4)), rng, chronicle, tick, W);
}

/** Surpris, ou pas ? Des gardes veillent, des chiens aboient, un rempart arrête, des chevaux emmènent vite. */
const caught = (p: People, A: Tribe, B: Tribe, rng: Rng, W: number) => rng.chance(Math.max(0.1, 0.3 + 0.35 * guarded(p, B, A, W) + 0.06 * Math.min(5, countJob(p, B, Job.Guard)) + 0.2 * B.wall + 0.2 * pack(B) - (A.horses > 3 ? 0.12 : 0)));

function rustle(p: People, A: Tribe, B: Tribe, band: number[], rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const names = band.slice(0, 2).map((i) => p.names[i]).join(', ');
  const first = !A.feuds[B.id] && !B.feuds[A.id];
  const seen = caught(p, A, B, rng, W), n = seen && rng.chance(0.6) ? 0 : Math.max(1, Math.min(band.length + rng.int(3), Math.floor(0.3 * B.herd)));
  B.herd -= n;
  A.herd += n;
  const wrong = debt(B, A, tick);
  wrong.beasts += n;
  remember(B, A, 'bétail', n ? -0.3 : -0.15, n ? 'ils volent nos bêtes' : 'ils ont voulu voler nos bêtes', tick, 1.2);
  if (n) for (const i of band) honor(p, i, 0.12, `a pris des bêtes à la tribu ${B.name}`);
  const hurt = seen ? scuffle(p, A, B, band, rng, tick) : '';
  if (first || seen || n >= 5)
    chronicle.add(
      tick,
      n
        ? `De nuit, ${names} et quelques jeunes de la tribu ${A.name} emmènent ${beasts(n)} de la tribu ${B.name}.${hurt ? ` On les poursuit : ${hurt}.` : ' On les fête à leur retour.'}`
        : `Des jeunes de la tribu ${A.name} se glissent parmi les bêtes de la tribu ${B.name}. ${B.dogs >= 1 ? 'Les chiens aboient' : 'Une branche craque'}, on se bat dans le noir : ${hurt}.`,
      A.id,
    );
}

function avenge(p: People, A: Tribe, B: Tribe, band: number[], rng: Rng, chronicle: Chronicle, tick: number): void {
  const old = A.feuds[B.id], who = old.who;
  const hurt = scuffle(p, A, B, band, rng, tick, 0.5);
  old.blood = Math.max(0, old.blood - 1);
  remember(B, A, 'attaque', -0.3, 'ils nous ont tendu une embuscade', tick, 1.5);
  chronicle.add(tick, `${who ? `Les proches de ${who} veulent sa vengeance` : 'Le sang versé appelle le sang'}. ${p.names[band.find((i) => p.names[i] !== who) ?? band[0]]} et ${band.length - 1} autres de la tribu ${A.name} guettent ceux de la tribu ${B.name} sur le chemin : ${hurt}.`, A.id);
}

/** On se bat dans le noir. Renvoie ce qui s'y est passé, en mots. */
function scuffle(p: People, A: Tribe, B: Tribe, band: number[], rng: Rng, tick: number, edge = 0.35): string {
  const guards = (p.members[B.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 15 && p.age[i] <= 50 && p.sex[i] === 1 && !away(p, i));
  const fallen: string[] = [], hurt: string[] = [];
  const blow = (i: number, from: Tribe, to: Tribe): void => {
    const deadly = rng.chance(0.4);
    p.health[i] = deadly ? 0 : Math.max(0.05, p.health[i] - 0.25 - 0.3 * rng.next());
    p.woundedAt[i] = tick;
    p.woundedBy[i] = from.id;
    (deadly ? fallen : hurt).push(`${p.names[i]} (${to.name})`);
    if (!deadly) return;
    const f = debt(to, from, tick);
    f.blood++;
    f.who = p.names[i];
    f.since = tick;
  };
  // Les mieux armés s'en tirent mieux ; ceux qui surprennent aussi.
  const share = clamp01(edge + 0.15 * Math.log2(Math.max(0.25, strength(p, A) / A.population / Math.max(0.05, strength(p, B) / B.population))));
  if (guards.length && rng.chance(share + 0.2)) blow(guards[rng.int(guards.length)], A, B);
  if (rng.chance(1 - share)) blow(band[rng.int(band.length)], B, A);
  if (!fallen.length && !hurt.length) return 'il n’y a que des bosses';
  return [fallen.length ? `${list(fallen)} ${fallen.length > 1 ? 'y laissent' : 'y laisse'} la vie` : '', hurt.length ? `${list(hurt)} ${hurt.length > 1 ? 'sont blessés' : 'est blessé'}` : ''].filter(Boolean).join(', ');
}

/** A doit quelque chose à B : son chef propose-t-il de payer, et B s'en contente-t-elle ? */
function amends(p: People, A: Tribe, B: Tribe, owed: Feud, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (tick - owed.offered < YEAR || (owed.blood <= 0 && owed.beasts <= 0) || leaderOf(p, A) < 0 || leaderOf(p, B) < 0) return;
  const ours = will(p, A), theirs = will(p, B), r = A.relations[B.id] ?? 0;
  const afraid = clamp01(strength(p, B) / Math.max(1, strength(p, A)) - 0.8);
  // On doit aussi compter ce qu'eux nous ont pris.
  const back = A.feuds[B.id], due = Math.max(0, owed.beasts + LIFE * owed.blood - (back ? back.beasts + LIFE * back.blood : 0));
  const urge = 0.4 * ours.generosity + 0.45 * ours.caution + 0.3 * Math.max(0, r) + 0.4 * afraid + (hasLaw(A, 'sang') ? 0.25 : 0) - 0.25 * Math.min(1, balance(A, B).grief);
  if (urge < 0.45 || !rng.chance(0.25 * urge)) return;
  const byHerd = A.herd - due >= 0.05 * A.population, grain = due * 15;
  if (!byHerd && A.grain - grain < (isVillage(A) ? 5 : 1) * A.population) return;
  owed.offered = tick;
  const price = due <= 0 ? '' : byHerd ? beasts(Math.ceil(due)) : 'des sacs de grain';
  const calm = 0.4 * theirs.generosity + 0.3 * theirs.caution + 0.35 + (hasLaw(B, 'sang') ? 0.2 : 0) - 0.12 * owed.blood - 0.1 * balance(B, A).grief;
  const matter = owed.blood ? (owed.who ? `la mort de ${owed.who}` : 'le sang versé') : 'les bêtes volées';
  if (calm < 0.4) {
    remember(B, A, 'attaque', -0.05, 'le sang versé chez nous n’est pas payé', tick, 1.5);
    return void chronicle.add(tick, `${title(p, A)} offre ${price || 'd’oublier les torts des deux côtés'} à la tribu ${B.name} pour ${matter}. ${title(p, B)} refuse : cela ne s'achète pas.`, A.id);
  }
  if (due > 0 && byHerd) (A.herd -= Math.ceil(due)), (B.herd += Math.ceil(due));
  else if (due > 0) (A.grain -= grain), (B.grain += grain), (A.reserved = Math.min(A.reserved, A.grain));
  delete B.feuds[A.id];
  delete A.feuds[B.id];
  for (const [X, Y] of [[A, B], [B, A]]) for (const m of X.memory[Y.id] ?? []) if (m.w < 0 && ['bétail', 'tue', 'attaque', 'coups'].includes(m.key)) m.w *= 0.35;
  remember(B, A, 'réparé', 0.25, 'ils ont réparé leurs torts', tick, 0.5);
  honor(p, leaderOf(p, A), 0.1);
  chronicle.add(tick, price ? `${title(p, A)} fait mener ${price} à la tribu ${B.name} pour ${matter}. ${title(p, B)} accepte, et la querelle s'arrête là.` : `Les tribus ${A.name} et ${B.name} comptent leurs torts : ils se valent. On mange ensemble, et la querelle s'arrête là.`, A.id);
}

/** Pour la fiche : la querelle ouverte avec B, vue de A. */
export function feudLine(A: Tribe, B: Tribe): string {
  const f = A.feuds[B.id];
  if (!f || (f.blood <= 0 && f.beasts <= 0)) return '';
  return f.blood > 0 ? `Un mort n'est pas payé${f.who ? ` : ${f.who}` : ''}` : `${f.beasts > 1 ? `${f.beasts} bêtes volées n'ont pas été rendues` : 'Une bête volée n’a pas été rendue'}`;
}
