import { dist, leaderOf, tileAt, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { allied, atWar, avgHunger, balance, declareWar, endWar, remember, startWar, strength, traded } from './diplomacy';
import { honor } from './prestige';

/**
 * Soumettre ou s'allier.
 * Lois du monde : un village qui a des champs et un grenier ne peut pas fuir, et son grain peut se partager.
 * Un voisin bien plus fort peut donc exiger une part de ses récoltes au lieu de le piller une seule fois ;
 * un village menacé peut aussi offrir cette part de lui-même, contre une protection.
 *
 * - Le lien est personnel : il est juré au chef. Quand ce chef meurt, chacun décide de jurer de nouveau ou non.
 * - Il pèse : le tribut, la faim, la distance et les vieilles rancunes usent la fidélité, des croyances communes
 *   et un suzerain généreux l'entretiennent. Un vassal rompt quand il est assez en colère et n'a plus assez peur.
 * - Un vassal peut avoir ses propres vassaux : la pyramide se construit (et s'écroule) toute seule.
 * - Des villages alliés qui se valent peuvent se jurer une défense commune : une ligue, sans maître.
 *
 * Le jeu ne décide jamais « ici, un royaume » : il reconnaît la forme quand elle apparaît, et lui donne son nom.
 */
export function freshRealm() {
  return {
    /** Suzerain (-1 : libre), nature du lien, part du grain versée chaque année. */
    overlord: -1,
    bond: '' as '' | 'serment' | 'conquête',
    tribute: 0,
    /** Le chef à qui l'on a juré, et depuis quand. */
    swornTo: -1,
    bondSince: -1e9,
    /** Envie de rompre (0..1). */
    strain: 0,
    /** Un premier tribut a été versé à ce suzerain. */
    paid: false,
    /** Grain reçu (positif) ou versé (négatif) par an, lissé. */
    flow: 0,
    /** Dernière exigence faite à chaque voisin. */
    demanded: {} as Record<number, number>,
    /** Nom de la ligue ('' : aucune). */
    league: '',
    /** Chemins vers les autres villages, de 0 (une piste) à 1 (une route), rangés chez la tribu au plus petit numéro. */
    roads: {} as Record<number, number>,
    kingdom: false,
  };
}

const YEAR = 360 * TICKS_PER_DAY;
const OATH_SHARE = 0.06;
const CONQUEST_SHARE = 0.14;
/** Au-delà, on ne sait plus se faire obéir (en cases ; une route rapproche). */
const REACH = 14;
const ROAD_REACH = 9;
/** À partir de là, un chemin est une route. */
export const ROAD = 0.6;
/** Ce qu'une personne mange en un an, en unités de grain. */
const FOOD_PER_YEAR = 86;

export const vassalsOf = (p: People, t: Tribe) => p.tribes.filter((v) => v.overlord === t.id && v.population > 0);

/** Le suzerain au sommet de la pyramide. */
export function topOf(p: People, t: Tribe): Tribe {
  let top = t;
  for (let k = 0; k < p.tribes.length && top.overlord >= 0; k++) top = p.tribes[top.overlord];
  return top;
}

/** Les deux tribus obéissent-elles au même chef suprême ? */
export const sameRealm = (p: People, A: Tribe, B: Tribe) => (A.overlord >= 0 || B.overlord >= 0) && topOf(p, A) === topOf(p, B);

/** Tout le domaine de cette tribu, elle comprise. */
export function realmOf(p: People, t: Tribe): Tribe[] {
  const out = [t];
  for (let k = 0; k < out.length; k++) out.push(...vassalsOf(p, out[k]));
  return out;
}

/** Peut-elle garder le grain des autres et envoyer des gens le chercher ? */
export const canRule = (t: Tribe) => isVillage(t) && t.granary >= 0.5 && t.population >= 50;

export const roadBetween = (A: Tribe, B: Tribe) => (A.id < B.id ? A.roads[B.id] : B.roads[A.id]) ?? 0;

/** Distance ressentie : une bonne route la réduit presque de moitié. */
const travel = (A: Tribe, B: Tribe, W: number) => dist(A.campX, A.campY, B.campX, B.campY, W) * (1 - 0.45 * roadBetween(A, B));

/** Ce que les vassaux fidèles ajoutent à une armée : ils n'envoient qu'une partie des leurs. */
export function vassalHelp(p: People, t: Tribe): number {
  let s = 0;
  for (const v of vassalsOf(p, t)) if (v.strain < 0.5) s += 0.4 * strength(p, v);
  return s;
}

/** Force totale : la sienne, celle des vassaux fidèles, et le suzerain qui protège. */
function might(p: People, t: Tribe): number {
  let s = strength(p, t) + vassalHelp(p, t);
  if (t.overlord >= 0) s += 0.6 * strength(p, p.tribes[t.overlord]);
  for (const id of t.allies) if (p.tribes[id].population > 0) s += (p.tribes[id].league && p.tribes[id].league === t.league ? 0.7 : 0.4) * strength(p, p.tribes[id]);
  return s;
}

const chiefName = (p: People, c: number) => `${p.sex[c] ? 'le chef' : 'la cheffe'} ${p.names[c]}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** V se met sous l'autorité de L. */
export function submit(p: People, V: Tribe, L: Tribe, bond: 'serment' | 'conquête', tick: number): void {
  // Si le nouveau maître dépendait de celui qu'il soumet, ce lien tombe d'abord.
  for (let t = L; t.overlord >= 0; t = p.tribes[t.overlord]) if (t.overlord === V.id) { free(t); break; }
  const old = V.overlord >= 0 ? p.tribes[V.overlord] : null;
  if (old && old !== L) remember(old, L, 'vassal', -0.5, `ils nous ont pris la tribu ${V.name}`, tick, 1);
  free(V);
  V.overlord = L.id;
  V.bond = bond;
  V.tribute = bond === 'serment' ? OATH_SHARE : CONQUEST_SHARE;
  V.swornTo = leaderOf(p, L);
  V.bondSince = tick;
  V.strain = bond === 'serment' ? 0.1 : 0.35;
  V.league = '';
  // La paix du suzerain vaut pour tout son domaine.
  const domain = realmOf(p, topOf(p, L));
  for (const X of domain) for (const Y of domain) if (X.id < Y.id && atWar(X, Y)) endWar(X, Y, tick);
  V.allies = V.allies.filter((id) => id !== L.id);
  L.allies = L.allies.filter((id) => id !== V.id);
  for (const id of [...V.atWar]) if (allied(p.tribes[id], L)) endWar(V, p.tribes[id], tick);
  const chief = V.swornTo;
  if (chief >= 0) honor(p, chief, 0.4, bond === 'serment' ? 'protège les villages voisins' : 'a soumis un village voisin');
}

/** Le lien est rompu. */
export function free(V: Tribe): void {
  V.overlord = V.swornTo = -1;
  V.bond = '';
  V.tribute = V.strain = 0;
  V.paid = false;
}

/**
 * Un chef ambitieux regarde un voisin plus faible. Il exige d'abord ; l'autre cède ou refuse, et la guerre peut suivre.
 * Renvoie vrai si quelque chose s'est passé.
 */
export function demandSubmission(p: People, A: Tribe, B: Tribe, d: number, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number): boolean {
  if (d > REACH || !canRule(A) || !isVillage(B) || B.population < 15 || allied(A, B) || atWar(A, B) || sameRealm(p, A, B)) return false;
  if (A.atWar.length || tick < (A.truce[B.id] ?? -1e9) || tick - (A.demanded[B.id] ?? -1e9) < 8 * YEAR) return false;
  const ca = leaderOf(p, A), cb = leaderOf(p, B);
  if (ca < 0 || cb < 0) return false;
  const ratio = (strength(p, A) + vassalHelp(p, A)) / Math.max(1, might(p, B));
  if (ratio < 1.3) return false;
  const { good } = balance(A, B);
  // Trop de monde pour ses propres champs, un palais à nourrir, un chef avide et hardi.
  const crowded = Math.max(0, Math.min(1, (A.population / Math.max(1, A.capacity) - 0.7) * 1.5));
  const greed = 1 - p.generosity[ca], bold = 1 - p.caution[ca];
  const want = 0.4 * greed + 0.4 * bold + 0.4 * crowded + (A.hallKind === 'palais' ? 0.2 : 0) + 0.2 * Math.min(1, ratio - 1.3) - 0.6 * good;
  if (want < 0.6 || !rng.chance(0.25 * (want - 0.5))) return false;
  A.demanded[B.id] = tick;
  const why = crowded > 0.4 ? 'ses champs ne suffisent plus à nourrir les siens' : A.hallKind === 'palais' ? 'son palais a besoin de grain' : 'il se sait le plus fort';
  const yields = (ratio - 1) * (0.35 + p.caution[cb]) - 0.3 * balance(B, A).grief - 0.3 * (B.wall >= 0.7 ? 1 : 0) > 0.4;
  if (yields) {
    submit(p, B, A, 'conquête', tick);
    chronicle.add(tick, `${cap(chiefName(p, ca))} de la tribu ${A.name} exige une part des récoltes de la tribu ${B.name} : ${why}. Trop faible pour se battre, elle se soumet et devient sa vassale.`, A.id);
    return true;
  }
  remember(B, A, 'exige', -0.5, 'ils ont voulu nous soumettre', tick, 1);
  chronicle.add(tick, `${cap(chiefName(p, ca))} de la tribu ${A.name} exige une part des récoltes de la tribu ${B.name} : ${why}. ${cap(chiefName(p, cb))} refuse.`, A.id);
  if (bold > 0.35) declareWar(p, A, B, ca, ['elle refuse de se soumettre'], alive, chronicle, tick);
  return true;
}

/** Après une victoire : soumettre rapporte plus que piller, si l'on peut tenir le vaincu. */
export function conquers(p: People, A: Tribe, B: Tribe, sa: number, sb: number, rng: Rng): boolean {
  if (!canRule(A) || !isVillage(B)) return false;
  const chief = leaderOf(p, A);
  return sa > 1.2 * sb && rng.chance(0.35 + 0.5 * (1 - (chief >= 0 ? p.generosity[chief] : 0.5)));
}

/** Une guerre commence entre A et B : les suzerains protègent (ou non), les vassaux suivent (ou non). */
export function callRealm(p: People, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number): void {
  for (const [X, enemy] of [[B, A], [A, B]]) {
    const L = X.overlord >= 0 ? p.tribes[X.overlord] : null;
    // Un suzerain doit protéger son vassal ; il n'a pas à le suivre dans ses propres querelles.
    if (L && X === B && !atWar(L, enemy) && !sameRealm(p, L, enemy)) {
      const chief = leaderOf(p, L);
      const brave = chief >= 0 && 1 - p.caution[chief] + strength(p, L) / Math.max(1, strength(p, enemy)) > 1;
      if (brave) {
        startWar(L, enemy, tick);
        X.strain = Math.max(0, X.strain - 0.2);
        chronicle.add(tick, `La tribu ${L.name} tient parole : elle prend les armes pour défendre sa vassale, la tribu ${X.name}.`, L.id);
      } else {
        X.strain = Math.min(1, X.strain + 0.4);
        remember(X, L, 'abandon', -0.6, 'ils nous ont laissés seuls face à l’ennemi', tick, 1);
        chronicle.add(tick, `La tribu ${L.name} laisse sa vassale, la tribu ${X.name}, seule face à la tribu ${enemy.name}.`, L.id);
      }
    }
    for (const V of vassalsOf(p, X)) {
      if (atWar(V, enemy) || sameRealm(p, V, enemy)) continue;
      if (V.strain < 0.45) {
        startWar(V, enemy, tick);
        chronicle.add(tick, `La tribu ${V.name} envoie ses guerriers auprès de sa suzeraine, la tribu ${X.name}.`, V.id);
      } else remember(X, V, 'lache', -0.3, 'ils n’ont pas répondu à notre appel', tick, 0.8);
    }
  }
}

/** Une fois par jour : tribut, fidélité, serments, ruptures, ligues et chemins. */
export function dailyRealm(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const W = world.width;
  const alive = p.tribes.filter((t) => t.population > 0);
  for (const t of alive) {
    t.flow *= 0.9985;
    if (t.kingdom && !vassalsOf(p, t).length) {
      t.kingdom = false;
      chronicle.add(tick, `Plus aucun village n'obéit à la tribu ${t.name} : son royaume n'est plus qu'un souvenir.`, t.id);
    }
    if (!t.kingdom && (t.city || t.hallKind === 'palais') && vassalsOf(p, t).length >= 2) {
      t.kingdom = true;
      const chief = leaderOf(p, t);
      chronicle.add(tick, `${chief >= 0 ? cap(chiefName(p, chief)) : 'Son chef'} commande désormais plusieurs villages depuis ${t.city || `la grande maison de la tribu ${t.name}`} : c'est un royaume.`, t.id);
    }
    if (t.overlord >= 0) dailyBond(p, t, rng, chronicle, tick, day, W);
    else if ((day + t.id * 7) % 30 === 0) seekProtection(p, t, alive, rng, chronicle, tick, W);
  }
  if (day % 10 === 0) {
    leagues(alive, rng, chronicle, tick);
    visits(alive, rng, chronicle, tick, W);
    roads(alive, world, chronicle, tick);
  }
}

function dailyBond(p: People, V: Tribe, rng: Rng, chronicle: Chronicle, tick: number, day: number, W: number): void {
  const L = p.tribes[V.overlord];
  if (L.population <= 0 || !isVillage(L) || !isVillage(V)) {
    chronicle.add(tick, L.population <= 0 || !isVillage(L) ? `Sa suzeraine, la tribu ${L.name}, n'a plus ni grenier ni maison : la tribu ${V.name} est libre.` : `La tribu ${V.name} a quitté ses champs : la tribu ${L.name} ne reçoit plus son tribut.`, V.id);
    free(V);
    return;
  }
  const cv = leaderOf(p, V), cl = leaderOf(p, L);
  if (cv < 0 || cl < 0) return;
  const far = travel(V, L, W);

  // Une fois par an, le tribut prend la route ; une partie se perd en chemin.
  if (day % 360 === V.id % 360) {
    const due = V.grain * V.tribute;
    const got = due * Math.max(0.3, 1 - 0.05 * far);
    V.grain -= due;
    V.reserved = Math.min(V.reserved, V.grain);
    L.grain += got;
    if (L.levy > 0) L.reserved += got;
    V.flow -= due * 0.45;
    L.flow += got * 0.45;
    if (!V.paid && due > 1) {
      V.paid = true;
      chronicle.add(tick, `Des porteurs de la tribu ${V.name} apportent à la tribu ${L.name} une part de leur récolte : c'est leur premier tribut.`, V.id);
    }
  }

  // La fidélité s'use ou se renforce, sur un an ou deux.
  const { grief, good } = balance(V, L);
  const faith = V.beliefs.some((b) => L.beliefs.some((c) => c.kind === b.kind && c.name === b.name));
  const heavy = 0.08 + 2.2 * V.tribute + 0.9 * avgHunger(p, V) + 0.3 * grief + 0.018 * far + (V.bond === 'conquête' ? 0.15 : 0);
  const kept = 0.35 * p.generosity[cl] + (faith ? 0.1 : 0) + 0.2 * Math.min(1, good) + (V.atWar.length ? 0.15 : 0);
  V.strain += (Math.max(0, Math.min(1, heavy - kept)) - V.strain) * 0.003;

  // Le serment est juré à une personne : à sa mort, on choisit de nouveau.
  if (V.swornTo !== cl) {
    const before = V.swornTo;
    V.swornTo = cl;
    V.strain = Math.min(1, V.strain + 0.12);
    if (wantsOut(p, V, L, cv, tick) > 0.35) return rupture(p, V, L, before >= 0 && !p.alive[before] ? `${p.names[before]} est ${p.sex[before] ? 'mort' : 'morte'}, et la tribu ${V.name} ne doit rien à ${p.names[cl]}` : '', rng, chronicle, tick);
    chronicle.add(tick, `La tribu ${V.name} jure fidélité à ${p.names[cl]}, qui guide désormais la tribu ${L.name}.`, V.id);
    return;
  }
  if ((day + V.id * 3) % 10 === 0 && wantsOut(p, V, L, cv, tick) > 0.5 && rng.chance(0.15)) rupture(p, V, L, '', rng, chronicle, tick);
}

/** Assez en colère, et plus assez peur ? */
function wantsOut(p: People, V: Tribe, L: Tribe, chief: number, tick: number): number {
  // Un suzerain déjà en guerre, ou que d'autres vassaux lâchent, fait moins peur.
  const busy = L.atWar.length ? 0.6 : 1;
  const ratio = (busy * (strength(p, L) + vassalHelp(p, L) - (V.strain < 0.5 ? 0.4 * strength(p, V) : 0))) / Math.max(1, strength(p, V));
  // On se souvient quelques années d'une défaite, et de ce qu'elle a coûté.
  const fresh = V.bond === 'conquête' ? 0.3 * Math.max(0, 1 - (tick - V.bondSince) / (8 * YEAR)) : 0;
  return V.strain * (0.8 + 0.5 * (1 - p.caution[chief])) - fresh - 0.25 * p.caution[chief] * Math.max(0, ratio - 1);
}

/** Un vassal refuse le tribut ; d'autres mécontents peuvent en profiter, et le suzerain peut revenir en force. */
function rupture(p: People, V: Tribe, L: Tribe, because: string, rng: Rng, chronicle: Chronicle, tick: number): void {
  const others = vassalsOf(p, L).filter((o) => o !== V && o.strain > 0.5 && rng.chance(0.5));
  const why = because || (avgHunger(p, V) > 0.35 ? `les siens ont faim pendant que le grain part chez les autres` : V.bond === 'conquête' ? 'elle n’a jamais accepté sa défaite' : 'ce serment lui coûte plus qu’il ne lui rapporte');
  for (const o of [V, ...others]) {
    free(o);
    remember(L, o, 'trahison', -0.6, 'ils ont rompu leur serment', tick, 1);
  }
  chronicle.add(tick, `La tribu ${V.name} refuse le tribut et rompt avec la tribu ${L.name} : ${why}.${others.length ? ` ${others.length > 1 ? 'Les tribus' : 'La tribu'} ${others.map((o) => o.name).join(' et ')} ${others.length > 1 ? 'font' : 'fait'} de même.` : ''}`, V.id);
  const chief = leaderOf(p, L);
  if (chief >= 0 && 1 - p.caution[chief] > 0.45 && strength(p, L) > 0.9 * strength(p, V)) {
    declareWar(p, L, V, chief, ['elle a rompu son serment'], p.tribes.filter((t) => t.population > 0), chronicle, tick);
  }
}

/** Un village menacé ou affamé offre sa fidélité à un voisin fort et bienveillant. */
function seekProtection(p: People, V: Tribe, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  if (!isVillage(V) || V.league) return;
  const chief = leaderOf(p, V);
  if (chief < 0) return;
  const own = strength(p, V);
  const enemy = V.atWar.map((id) => p.tribes[id]).filter((t) => t.population > 0 && might(p, t) > 1.2 * own)[0];
  const hungry = avgHunger(p, V) > 0.45 && V.grain < 2 * V.population;
  if (!enemy && !hungry) return;
  let best: Tribe | null = null, bestScore = 0;
  for (const L of alive) {
    if (L === V || L === enemy || !canRule(L) || atWar(V, L) || sameRealm(p, V, L) || vassalsOf(p, V).includes(L)) continue;
    const far = travel(V, L, W), r = V.relations[L.id] ?? -1;
    if (far > 12 || r < 0 || strength(p, L) < 1.3 * own) continue;
    if (!enemy && L.grain < 10 * L.population) continue;
    const s = r + 0.2 * Math.min(3, strength(p, L) / Math.max(1, own)) - 0.04 * far;
    if (s > bestScore) (bestScore = s), (best = L);
  }
  if (!best || !rng.chance(0.2 + 0.4 * p.caution[chief])) return;
  const L = best;
  submit(p, V, L, 'serment', tick);
  chronicle.add(tick, `${enemy ? `Menacée par la tribu ${enemy.name}` : 'Affamée'}, la tribu ${V.name} jure fidélité à la tribu ${L.name} : une part de ses récoltes contre ${enemy ? 'sa protection' : 'son grain'}.`, V.id);
  if (hungry) {
    const give = Math.min(L.grain * 0.15, 5 * V.population);
    L.grain -= give;
    V.grain += give;
  }
  if (enemy) callRealm(p, enemy, V, chronicle, tick);
}

/** Des villages alliés les uns aux autres, libres et de force comparable, se jurent une défense commune. */
function leagues(alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number): void {
  const byName = new Map<string, Tribe[]>();
  for (const t of alive) if (t.league) byName.set(t.league, [...(byName.get(t.league) ?? []), t]);
  for (const [name, list] of byName) {
    // On n'en est plus si l'on obéit à quelqu'un, ou si l'on s'est brouillé avec la moitié des autres.
    const stay = list.filter((t) => t.overlord < 0 && isVillage(t) && list.filter((o) => o !== t && allied(t, o)).length >= (list.length - 1) / 2);
    const gone = list.filter((t) => !stay.includes(t));
    if (stay.length < 3) {
      for (const t of list) t.league = '';
      chronicle.add(tick, `La ligue de ${name} se défait : ${gone.length ? `la tribu ${gone[0].name} n'en est plus` : 'il ne reste plus assez de villages'}.`, list[0].id);
      continue;
    }
    for (const t of gone) (t.league = ''), chronicle.add(tick, `La tribu ${t.name} quitte la ligue de ${name}.`, t.id);
    const newcomer = alive.find((t) => !t.league && t.overlord < 0 && isVillage(t) && stay.filter((o) => allied(t, o)).length > stay.length / 2);
    if (newcomer) {
      newcomer.league = name;
      chronicle.add(tick, `La tribu ${newcomer.name} rejoint la ligue de ${name}.`, newcomer.id);
    }
  }
  const able = (t: Tribe) => !t.league && t.overlord < 0 && isVillage(t);
  for (const A of alive) {
    if (!able(A)) continue;
    const friends = alive.filter((B) => B.id > A.id && able(B) && allied(A, B));
    for (const B of friends) {
      const C = friends.find((c) => c.id > B.id && allied(B, c));
      if (!C) continue;
      const trio = [A, B, C];
      const sizes = trio.map((t) => t.population);
      // Trop inégaux, l'un d'eux serait le maître plutôt qu'un égal.
      if (Math.max(...sizes) > 2.2 * Math.min(...sizes)) continue;
      const threat = alive.find((t) => trio.some((m) => atWar(m, t)));
      if (!rng.chance(threat ? 0.3 : 0.02)) continue;
      const name = A.language.word(rng, 2, 3);
      for (const t of trio) t.league = name;
      chronicle.add(tick, `Les tribus ${A.name}, ${B.name} et ${C.name} se jurent de se défendre ensemble${threat ? ` face à la tribu ${threat.name}` : ''}, sans qu'aucune ne commande : c'est la ligue de ${name}.`, A.id);
      break;
    }
  }
}

/** Un village ne bouge plus : on finit par savoir qui vit à côté, et par y porter ce qu'on a en trop. */
function visits(alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  for (const A of alive) {
    if (!isVillage(A)) continue;
    for (const B of alive) {
      if (B.id <= A.id || !isVillage(B) || atWar(A, B)) continue;
      const far = travel(A, B, W);
      if (far > 7) continue;
      if (A.relations[B.id] === undefined) {
        if (!rng.chance(0.03 / (1 + far))) continue;
        A.relations[B.id] = B.relations[A.id] = 0.1;
        chronicle.add(tick, `Des marcheurs de la tribu ${A.name} suivent des fumées et trouvent le village de la tribu ${B.name}.`, A.id);
        continue;
      }
      if (A.relations[B.id] < -0.3 || !rng.chance(0.25 / (1 + far))) continue;
      const deal = exchange(A, B) || exchange(B, A);
      if (deal) traded(A, B, deal, chronicle, tick, [`la tribu ${A.name}`, `la tribu ${B.name}`]);
    }
  }
}

/** A donne des jarres ou des outils qu'elle a en trop, contre du grain de B. Renvoie ce qui a été échangé. */
function exchange(A: Tribe, B: Tribe): string {
  if (B.grain < 15 * B.population || A.grain > 1.5 * B.grain) return '';
  const lot = 0.1 * B.population;
  if (A.tools > 2 * lot && B.tools < A.tools / 2) {
    A.tools -= lot;
    B.tools += lot;
  } else if (A.jars > 10 * lot && B.jars < A.jars / 2) {
    A.jars -= 5 * lot;
    B.jars += 5 * lot;
  } else return '';
  B.grain -= 3 * lot;
  A.grain += 3 * lot;
  return 'des outils et des jarres contre du grain';
}

/**
 * Une alliance très inégale : le plus fort protège déjà l'autre, et finit par demander une part de son grain pour cela.
 * L'allié accepte (il devient vassal par serment) ou reprend sa liberté.
 */
export function hegemony(p: People, A: Tribe, B: Tribe, d: number, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  if (d > REACH || !canRule(A) || !isVillage(B) || A.overlord >= 0 || B.overlord >= 0) return false;
  const ca = leaderOf(p, A), cb = leaderOf(p, B);
  const ratio = strength(p, A) / Math.max(1, strength(p, B));
  if (ca < 0 || cb < 0 || ratio < 1.8 || tick - (A.demanded[B.id] ?? -1e9) < 8 * YEAR) return false;
  const greed = 1 - p.generosity[ca];
  if (!rng.chance(0.012 * (0.3 + greed) * Math.min(2, ratio - 1))) return false;
  A.demanded[B.id] = tick;
  if (p.caution[cb] + 0.4 * p.sociability[cb] + 0.2 * (ratio - 1.8) > 0.5) {
    submit(p, B, A, 'serment', tick);
    chronicle.add(tick, `La tribu ${A.name} protège depuis longtemps son alliée, la tribu ${B.name}. ${cap(chiefName(p, ca))} demande maintenant une part de ses récoltes en échange : l'alliée devient vassale.`, A.id);
  } else {
    A.allies = A.allies.filter((x) => x !== B.id);
    B.allies = B.allies.filter((x) => x !== A.id);
    remember(B, A, 'exige', -0.3, 'ils ont voulu faire payer leur alliance', tick, 1);
    chronicle.add(tick, `${cap(chiefName(p, ca))} de la tribu ${A.name} veut faire payer sa protection. La tribu ${B.name} refuse et quitte l'alliance.`, A.id);
  }
  return true;
}

/** Des gens qui vont et viennent tracent un chemin ; s'ils y passent longtemps, il devient une route. */
function roads(alive: Tribe[], world: World, chronicle: Chronicle, tick: number): void {
  for (const A of alive)
    for (const key in A.relations) {
      const B = alive.find((t) => t.id === Number(key));
      if (!B || B.id <= A.id) continue;
      const now = A.roads[B.id] ?? 0;
      if (!isVillage(A) || !isVillage(B) || dist(A.campX, A.campY, B.campX, B.campY, world.width) > ROAD_REACH) {
        delete A.roads[B.id];
        continue;
      }
      const bound = A.overlord === B.id || B.overlord === A.id;
      const use = atWar(A, B) ? 0 : Math.min(1, (bound ? 0.7 : 0) + (allied(A, B) ? 0.45 : 0) + (A.league && A.league === B.league ? 0.25 : 0) + 0.4 * Math.min(1, (A.trades[B.id] ?? 0) / 12));
      if (!now && (use < 0.2 || !dryPath(world, A, B))) continue;
      const next = now + (use - now) * 0.012;
      if (next < 0.02 && use === 0) delete A.roads[B.id];
      else A.roads[B.id] = next;
      if (now < ROAD && next >= ROAD) chronicle.add(tick, `À force d'allées et venues, une vraie route relie les villages des tribus ${A.name} et ${B.name}.`, A.id);
    }
}

/** Peut-on y aller à pied, à peu près tout droit ? */
function dryPath(world: World, A: Tribe, B: Tribe): boolean {
  let dx = B.campX - A.campX;
  dx -= Math.round(dx / world.width) * world.width;
  const dy = B.campY - A.campY;
  const n = Math.ceil(Math.hypot(dx, dy) * 3);
  for (let k = 0; k <= n; k++) if (world.elevation[tileAt(world, A.campX + (dx * k) / n, A.campY + (dy * k) / n)] < 0) return false;
  return true;
}

/** Combien de gens de plus (ou de moins) le tribut permet de nourrir. */
export const tributeMouths = (t: Tribe) => t.flow / FOOD_PER_YEAR;

/** Ce que l'affichage montre des liens de pouvoir d'une tribu. */
export interface RealmView {
  /** Suzerain (-1 : aucun), nature du lien, part du grain versée, envie de rompre. */
  overlord: number;
  bond: '' | 'serment' | 'conquête';
  tribute: number;
  strain: number;
  vassals: number[];
  kingdom: boolean;
  league: string;
  /** Chemins vers d'autres villages : numéro de la tribu et état (0..1). */
  roads: [number, number][];
}

export function realmView(p: People, t: Tribe): RealmView {
  return {
    overlord: t.overlord,
    bond: t.bond,
    tribute: t.tribute,
    strain: t.strain,
    vassals: vassalsOf(p, t).map((v) => v.id),
    kingdom: t.kingdom,
    league: t.league,
    roads: Object.entries(t.roads).filter(([id, r]) => r > 0.05 && p.tribes[Number(id)].population > 0).map(([id, r]) => [Number(id), r]),
  };
}
