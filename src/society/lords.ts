import { bygone, openTown } from '../modern/state';
import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isFree } from './bondage';
import { isVillage, scribes } from './cohesion';
import { allied, atWar, remember, strength } from './diplomacy';
import { title, will } from './polity';
import { honor } from './prestige';
import { canRule, moveHome, realmOf, rupture, sameRealm, submit, vassalsOf } from './realm';
import { troops } from '../events/news';

/**
 * Tenir les autres par la famille ou par les armes, plutôt que par le grain.
 *
 * Lois du monde :
 * - un chef qui n'a pas de scribes ne peut ni donner d'ordres au loin, ni compter ce qu'on lui doit. Il lui reste ceux de son sang :
 *   il confie un village à un frère, à une fille, à un neveu. Un **seigneur** verse peu, mais il vient avec ses guerriers, et sa place
 *   passe à ses enfants. La parenté s'use : au bout de quelques générations, le roi et ses seigneurs ne sont plus que des cousins
 *   éloignés, et chacun fait ce qu'il veut chez lui (la Chine des Zhou, vers 1000 à 770 avant notre ère) ;
 * - une cité que plusieurs gouvernent ne prend pas de grain à ceux qu'elle a vaincus : elle leur demande des soldats. À force de se battre
 *   pour elle, ces **alliés** veulent y voter aussi. Si elle refuse, ils se lèvent ensemble (Rome et ses alliés, 91 avant notre ère) ;
 * - un village qui s'est mis sous la protection d'un autre finit par en recevoir sa propre terre : c'est l'**hommage**. Le chef reste chez lui,
 *   ses enfants aussi, et ils doivent des guerriers ;
 * - deux familles de chefs s'unissent par un **mariage** : tant que le couple vit, on se fait moins facilement la guerre.
 */
export interface Union {
  /** L'autre tribu, et les deux personnes. */
  with: number;
  a: number;
  b: number;
}

const YEAR = 360 * TICKS_PER_DAY;
const FIEF_SHARE = 0.04;
/** Années de protection avant qu'un serment devienne un hommage. */
const HOMAGE = 10;
/** Un royaume de seigneurs : au moins tant de villages confiés à des proches. */
const LORDS = 3;
/** Ce qui reste de la parenté quand un enfant succède à son père ou à sa mère, quand un inconnu prend la place, et quand le roi change. */
const HEIR = 0.65, STRANGER = 0.35, NEW_KING = 0.8;
/** Tant de campagnes aux côtés d'une cité, et l'on y veut une voix. */
const SERVED = 3;

export function freshLords() {
  return {
    /** La tribu dont celle-ci s'est séparée (-1 : aucune). */
    stem: -1,
    /** Village confié à un seigneur : qui le tient, depuis combien de générations, et ce qui reste de sa parenté avec le suzerain (0..1). */
    lord: -1,
    lineage: 0,
    kin: 0,
    /** Ce village est le centre d'un royaume de seigneurs, et l'on a déjà dit que son roi ne commandait plus grand monde. */
    lords: false,
    hollow: false,
    /** Allié soldat : campagnes menées pour l'autre cité, droit d'y voter, dernière demande. */
    served: 0,
    franchise: false,
    asked: -1e9,
    /** Mariages entre familles de chefs (rangés des deux côtés). */
    unions: [] as Union[],
    wedAt: {} as Record<number, number>,
  };
}

const parentsOf = (p: People, i: number) => [p.mother[i], p.father[i]].filter((x) => x >= 0);

/** De la famille proche de c : son enfant, son frère ou sa sœur, son neveu, son petit-enfant, son parent. */
export function isKin(p: People, i: number, c: number): boolean {
  if (i === c || i < 0 || c < 0) return false;
  const mine = parentsOf(p, i), theirs = parentsOf(p, c);
  if (mine.includes(c) || theirs.includes(i) || mine.some((x) => theirs.includes(x))) return true;
  return mine.some((m) => parentsOf(p, m).some((g) => g === c || theirs.includes(g)));
}

/** « son frère », « sa nièce ». */
function kinWord(p: People, i: number, c: number): string {
  const m = p.sex[i] === 1, mine = parentsOf(p, i), theirs = parentsOf(p, c);
  if (mine.includes(c)) return m ? 'son fils' : 'sa fille';
  if (theirs.includes(i)) return m ? 'son père' : 'sa mère';
  if (mine.some((x) => theirs.includes(x))) return m ? 'son frère' : 'sa sœur';
  if (mine.some((x) => parentsOf(p, x).includes(c))) return m ? 'son petit-fils' : 'sa petite-fille';
  return m ? 'son neveu' : 'sa nièce';
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;

/** V est désormais tenu par un seigneur de la famille de L. */
export function entrust(V: Tribe, lord: number): void {
  V.bond = 'fief';
  V.tribute = FIEF_SHARE;
  V.lord = lord;
  V.lineage = 1;
  V.kin = 1;
  V.lapsed = false;
  V.strain = Math.min(V.strain, 0.1);
}

/** Une fois par mois pour chaque tribu. */
export function dailyLords(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (t.bond === 'fief') descent(p, t, chronicle, tick);
    if ((day + t.id * 13) % 30) continue;
    unions(p, t, tick);
    if (!isVillage(t)) continue;
    const L = t.overlord >= 0 ? p.tribes[t.overlord] : null;
    // Un village vaincu, ou né du sien : le roi s'y sent chez lui.
    if (L && (t.bond === 'conquête' || (t.bond === 'serment' && (t.stem === L.id || t.lapsed)))) grant(p, t, L, rng, chronicle, tick);
    if (L && t.bond === 'serment') homage(p, t, L, rng, chronicle, tick);
    if (!L) cousins(p, t, rng, chronicle, tick);
    if (L && t.bond === 'alliance') vote(p, t, L, rng, chronicle, tick);
    if (t.rule === 'chef' && !openTown(t)) wedding(p, t, rng, chronicle, tick);
    kingdom(p, t, chronicle, tick);
  }
}

/** Un roi a-t-il de quoi donner des villages aux siens ? */
const reigns = (t: Tribe) => canRule(t) && t.rule === 'chef' && (t.kingdom || t.rank === 'duché' || t.hallKind === 'palais');

/** Un village soumis est confié à quelqu'un de la famille : c'est la façon de gouverner de ceux qui n'écrivent pas. */
function grant(p: People, V: Tribe, L: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  // Avec des scribes, on préfère un gouverneur que l'on peut rappeler (voir realm.ts) ; pas toujours. Au temps des gazettes, on ne donne plus un pays à son frère.
  if (bygone(L) || !reigns(L) || V.chartered || tick - V.bondSince < 2 * YEAR || !rng.chance(L.city && scribes(p, L) ? 0.012 : 0.05)) return;
  const king = leaderOf(p, L);
  if (king < 0) return;
  let best = -1, bestScore = 0;
  for (const i of p.members[L.id] ?? []) {
    if (!p.alive[i] || !isFree(p, i) || p.army[i] >= 0 || p.age[i] < 18 || p.age[i] > 50 || p.health[i] < 0.6 || !isKin(p, i, king)) continue;
    const s = 1 + Math.min(2, p.prestige[i]) + 0.5 * p.sociability[i];
    if (s > bestScore) (bestScore = s), (best = i);
  }
  if (best < 0) return;
  const old = leaderOf(p, V), mate = p.partner[best];
  moveHome(p, best, L, V);
  if (mate >= 0 && p.alive[mate] && p.tribe[mate] === L.id && mate !== king) moveHome(p, mate, L, V);
  p.prestige[best] = Math.max(p.prestige[best], (old >= 0 ? p.prestige[old] : 0) + 2.5);
  if (old >= 0) p.prestige[old] *= 0.6;
  V.chief = V.ruler = best;
  V.rule = 'chef';
  V.temper = null;
  V.council = [];
  entrust(V, best);
  chronicle.add(tick, `${title(p, L)} confie le village de la tribu ${V.name} à ${kinWord(p, best, king)} ${p.names[best]}. ${p.sex[best] ? 'Il' : 'Elle'} en gardera presque tout le grain, et ses enfants après ${p.sex[best] ? 'lui' : 'elle'}, mais viendra avec ses ${troops(V)} quand on l'appellera.`, L.id);
}

/** Un serment qui dure passe aux enfants : le chef protégé reçoit sa propre terre des mains de l'autre, et la gardera. */
function homage(p: People, V: Tribe, L: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (bygone(L)) return;
  if (V.rule !== 'chef' || L.rule !== 'chef' || V.chartered || !canRule(L) || tick - V.bondSince < HOMAGE * YEAR || V.strain > 0.4 || !rng.chance(0.03)) return;
  const lord = leaderOf(p, V), king = leaderOf(p, L);
  if (lord < 0 || king < 0) return;
  entrust(V, lord);
  V.kin = 0.5;
  const m = p.sex[lord] === 1;
  chronicle.add(tick, `${p.names[lord]}, à la tête de la tribu ${V.name}, s’agenouille devant ${p.names[king]} et met ses mains entre les siennes. ${m ? 'Il' : 'Elle'} donne sa terre et la reçoit aussitôt : elle passera à ses enfants, tant qu’ils viendront se battre pour la tribu ${L.name}.`, V.id);
}

/** Un village né du royaume, mené par quelqu'un de la famille : il reconnaît le roi comme l'aîné. */
function cousins(p: People, V: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const L = V.stem >= 0 ? p.tribes[V.stem] : null;
  // (Une cité fille est partie pour ne plus obéir à personne : on attend au moins qu'elle soit grande.)
  if (!L || L.population <= V.population || !reigns(L) || V.cradle >= 0 || V.league || V.rule !== 'chef' || atWar(V, L) || sameRealm(p, V, L) || (V.relations[L.id] ?? 0) < 0.2 || !rng.chance(0.15)) return;
  const king = leaderOf(p, L), lord = leaderOf(p, V);
  if (king < 0 || lord < 0 || !isKin(p, lord, king)) return;
  submit(p, V, L, 'serment', tick);
  entrust(V, lord);
  chronicle.add(tick, `${p.names[lord]}, à la tête de la tribu ${V.name}, est de la famille de ${p.names[king]} : son village reste dans la maison de la tribu ${L.name}, qui le lui confie, à ${p.sex[lord] ? 'lui' : 'elle'} et à ses enfants.`, V.id);
}

/** À chaque génération, le sang du roi se dilue. */
function descent(p: People, V: Tribe, chronicle: Chronicle, tick: number): void {
  const now = leaderOf(p, V), before = V.lord;
  // Tant qu'il vit, la maison du roi soutient son seigneur : personne ne prend sa place au village.
  if (now >= 0 && now === before) p.prestige[now] += 0.004 * V.kin;
  if (now < 0 || now === before) return;
  V.lord = now;
  const heir = before >= 0 && parentsOf(p, now).includes(before), had = V.kin;
  V.lineage = heir ? V.lineage + 1 : 1;
  V.kin *= heir ? HEIR : STRANGER;
  const L = p.tribes[V.overlord];
  if (had >= 0.3 && V.kin < 0.3)
    chronicle.add(tick, `${p.names[now]} ${heir ? `hérite à son tour de` : `prend`} la tribu ${V.name}. ${heir ? `Le roi de ses ancêtres n'est plus pour ${p.sex[now] ? 'lui' : 'elle'} qu'un cousin éloigné` : `Rien ne ${p.sex[now] ? 'le' : 'la'} lie plus à la famille qui règne sur la tribu ${L.name}`} : on lui obéit par habitude.`, V.id);
}

/** Le suzerain vient de changer : l'autre famille est un peu moins la sienne. */
export function newKing(V: Tribe): void {
  if (V.bond === 'fief') V.kin *= NEW_KING;
}

function kingdom(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  // Les seigneurs d'un duc comptent aussi : ils tiennent leur terre du royaume (voir crown.ts).
  const fiefs = realmOf(p, t).filter((v) => v !== t && v.bond === 'fief'), direct = fiefs.filter((v) => v.overlord === t.id);
  if (!t.lords) {
    if (fiefs.length < LORDS) return;
    t.lords = true;
    t.hollow = false;
    chronicle.add(tick, `${title(p, t)} n'envoie ni scribes ni impôts : ${fiefs.length} villages sont tenus par des gens de sa famille, qui se les transmettent. C'est un royaume de seigneurs.`, t.id);
    return;
  }
  if (fiefs.length < LORDS - 1) {
    t.lords = false;
    if (fiefs.length || t.overlord < 0) chronicle.add(tick, `Les seigneurs de la tribu ${t.name} sont devenus maîtres chez eux : ${fiefs.length ? 'un seul vient encore à la cour' : 'plus aucun ne vient à la cour'}.`, t.id);
    return;
  }
  if (!direct.length) return;
  const strong = direct.reduce((a, b) => (strength(p, b) > strength(p, a) ? b : a));
  if (t.hollow || strong.kin > 0.45 || strength(p, strong) < strength(p, t)) return;
  t.hollow = true;
  chronicle.add(tick, `La tribu ${strong.name} a maintenant plus de ${troops(strong)} que la tribu ${t.name}, dont elle tient son village. On salue encore le roi, mais c'est chez son seigneur que l'on va demander justice.`, strong.id);
}

/** Ceux qui se battent pour une cité veulent y avoir une voix. Elle partage, ou ils se lèvent ensemble. */
function vote(p: People, V: Tribe, L: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (V.franchise || V.served < SERVED || tick - V.asked < 6 * YEAR || !rng.chance(0.08)) return;
  const all = vassalsOf(p, L).filter((v) => v.bond === 'alliance' && !v.franchise);
  for (const v of all) v.asked = tick;
  const names = all.map((v) => v.name), who = all.length > 1 ? `Les tribus ${names.slice(0, -1).join(', ')} et ${names[names.length - 1]} se battent` : `La tribu ${V.name} se bat`;
  const many = all.length > 1;
  const force = all.reduce((s, v) => s + strength(p, v), 0) / Math.max(1, strength(p, L));
  const soul = will(p, L);
  if (0.6 * soul.generosity + 0.4 * soul.caution * Math.min(1.5, force) + 0.3 * rng.next() > 0.6) {
    for (const v of all) {
      v.franchise = true;
      v.strain = 0;
      remember(v, L, 'citoyens', 0.6, 'nous votons avec eux', tick, 1);
    }
    chronicle.add(tick, `${who} depuis des années pour ${nameOf(L)} et ${many ? 'demandent' : 'demande'} à y voter. ${title(p, L)} accepte : ${many ? 'leurs gens deviennent' : 'ses gens deviennent'} des citoyens comme les autres.`, L.id);
    return;
  }
  for (const v of all) {
    v.strain = Math.min(1, v.strain + 0.35);
    remember(v, L, 'refus', -0.5, 'ils veulent nos soldats, pas notre voix', tick, 1);
  }
  const rise = force > 0.4 && rng.chance(1.1 - will(p, V).caution);
  chronicle.add(tick, `${who} depuis des années pour ${nameOf(L)} et ${many ? 'demandent' : 'demande'} à y voter. ${title(p, L)} refuse${rise ? '.' : ', et la colère monte.'}`, L.id);
  if (rise) rupture(p, V, L, 'bons pour mourir dans ses guerres, ses gens ne le sont pas pour voter ses lois', rng, chronicle, tick);
}

/** Tant que le couple vit, les deux familles sont parentes. */
function unions(p: People, t: Tribe, tick: number): void {
  if (!t.unions.length) return;
  t.unions = t.unions.filter((u) => p.alive[u.a] && p.alive[u.b] && p.tribes[u.with].population > 0);
  for (const u of t.unions) remember(t, p.tribes[u.with], 'mariage', 0.03, `${p.names[u.a]} et ${p.names[u.b]} ont uni nos familles`, tick, 0.5);
}

/** Dans la famille du chef, quelqu'un à marier. */
function match(p: People, t: Tribe, sex: number): number {
  const chief = leaderOf(p, t);
  if (chief < 0) return -1;
  let best = -1;
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || p.sex[i] !== sex || p.partner[i] >= 0 || p.age[i] < 16 || p.age[i] > 35 || !isFree(p, i) || p.army[i] >= 0 || (i !== chief && !isKin(p, i, chief))) continue;
    if (best < 0 || p.prestige[i] > p.prestige[best]) best = i;
  }
  return best;
}

/** Une union entre deux familles de chefs : pour sceller une paix, une alliance, ou garder un seigneur près de soi. */
function wedding(p: People, A: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (A.levy <= 0 && A.hallKind !== 'palais' && !A.kingdom) return; // il faut une famille qui compte
  for (const B of p.tribes) {
    if (B === A || B.population <= 0 || !isVillage(B) || B.rule !== 'chef' || atWar(A, B)) continue;
    const r = A.relations[B.id];
    if (r === undefined || r < -0.35 || A.unions.some((u) => u.with === B.id) || tick - (A.wedAt[B.id] ?? -1e9) < 15 * YEAR) continue;
    const peace = tick < (A.truce[B.id] ?? -1e9), bound = A.overlord === B.id || B.overlord === A.id;
    if (!(peace || bound || allied(A, B)) || !rng.chance(0.05 * (0.5 + will(p, A).sociability))) continue;
    // La mariée rejoint la maison de son époux.
    for (const [X, Y] of [[A, B], [B, A]]) {
      const bride = match(p, X, 0), groom = match(p, Y, 1);
      if (bride < 0 || groom < 0 || bride === leaderOf(p, X) || isKin(p, bride, groom)) continue;
      const from = kinWord(p, bride, leaderOf(p, X)), chief = p.names[leaderOf(p, X)], his = groom === leaderOf(p, Y) ? (p.sex[groom] ? 'le chef' : 'la cheffe') : 'de la famille du chef';
      moveHome(p, bride, X, Y);
      p.partner[bride] = groom;
      p.partner[groom] = bride;
      A.wedAt[B.id] = B.wedAt[A.id] = tick;
      X.unions.push({ with: Y.id, a: bride, b: groom });
      Y.unions.push({ with: X.id, a: bride, b: groom });
      for (const [M, N] of [[A, B], [B, A]]) remember(M, N, 'mariage', 0.35, `${p.names[bride]} et ${p.names[groom]} ont uni nos familles`, tick, 0.5);
      for (const v of [A, B]) if (v.bond === 'fief' && bound) v.kin = Math.min(1, v.kin + 0.25);
      honor(p, bride, 0.3, 'a uni deux familles de chefs');
      const why = peace ? 'La paix tiendra mieux' : bound ? 'Le serment tiendra mieux' : "L'alliance tiendra mieux";
      chronicle.add(tick, `${p.names[bride]}, ${from.replace(/^(son|sa) /, '')} de ${chief}, quitte la tribu ${X.name} pour épouser ${p.names[groom]}, ${his} de la tribu ${Y.name}. ${why} entre deux familles parentes.`, X.id);
      return;
    }
  }
}
