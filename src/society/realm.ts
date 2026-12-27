import { bygone } from '../modern/state';
import { dist, leaderOf, tileAt, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { troops, worthTelling } from '../events/news';
import { named } from '../events/nations';
import { network, type Network } from '../world/network';
import type { World } from '../world/world';
import { riverEase } from './bridges';
import { isVillage, scribes } from './cohesion';
import { allied, atWar, avgHunger, balance, declareWar, endWar, remember, startWar, strength, traded } from './diplomacy';
import { isFree } from './bondage';
import { hasLaw } from './laws';
import { keepWorth } from './castles';
import { sameFaith } from './faith';
import { blendDay, breakWord, holdsHostage } from './pacts';
import type { Custom, Rank } from './crown';
import { newKing } from './lords';
import { leaderWords, title, will } from './polity';
import { honor } from './prestige';
import { understanding } from './speech';
import { goesBySea, seaLeg, wayTo } from './seafaring';
import { Job, countJob } from './trades';
import { learnHorses, rides } from './war';
import { holds } from './laurels';
import { oaths } from '../events/telling';

/**
 * Nature du lien : juré, imposé, gouverné de l'intérieur par quelqu'un que le suzerain a envoyé, confié à un seigneur de sa famille,
 * ou allié qui ne doit que des soldats (voir lords.ts pour ces deux-là).
 */
export type Bond = '' | 'serment' | 'conquête' | 'province' | 'fief' | 'alliance';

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
 * Tenir loin et longtemps (les empires) :
 * - un suzerain qui a des scribes peut remplacer le chef d'un village soumis par un gouverneur choisi parmi les siens ;
 *   la province donne plus, mais un gouverneur ambitieux et loin de la capitale peut se proclamer maître chez lui ;
 * - des relais sur les routes rapprochent les provinces, tant que le grain de la capitale les nourrit ;
 * - plus il y a de sujets, plus il est dur de tous les tenir : une mort, une disette ou une défaite peut tout emporter.
 *
 * Le jeu ne décide jamais « ici, un royaume » : il reconnaît la forme quand elle apparaît, et lui donne son nom.
 */
export function freshRealm() {
  return {
    /** Suzerain (-1 : libre), nature du lien, part du grain versée chaque année. */
    overlord: -1,
    bond: '' as Bond,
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
    /** La personne envoyée pour gouverner cette province (-1 : aucune). */
    governor: -1,
    /** Relais entretenus sur les routes, et quand on les a perdus (on ne les rebâtit pas tout de suite) ; nom de l'empire ('' : ce n'en est pas un) et sa plus grande étendue. */
    relays: false,
    relaysLost: -1e9,
    empire: '',
    peak: 0,
  };
}

const YEAR = 360 * TICKS_PER_DAY;
const OATH_SHARE = 0.06;
const CONQUEST_SHARE = 0.14;
const PROVINCE_SHARE = 0.2;
/** Au-delà, on ne sait plus se faire obéir (en cases ; une route rapproche). */
const REACH = 14;
/** Avec l'écriture et des villages soumis en chemin, on commande bien plus loin. */
const FAR_REACH = 32;
/** Un empire : au moins tant de villages soumis, de plusieurs peuples. */
const EMPIRE_SIZE = 4;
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

/** Au temps des gazettes, un village sous la main d'une ville ne fait plus la guerre tout seul : voici la ville qui en décide pour lui. */
export function guardian(p: People, t: Tribe): Tribe | null {
  if (t.overlord < 0 || bygone(t)) return null;
  const L = topOf(p, t);
  return bygone(L) ? L : null;
}

/** Tout le domaine de cette tribu, elle comprise. */
export function realmOf(p: People, t: Tribe): Tribe[] {
  const out = [t];
  for (let k = 0; k < out.length; k++) out.push(...vassalsOf(p, out[k]));
  return out;
}

/**
 * Deux suzerains font la paix : ceux qui n'étaient venus que pour les suivre rentrent chez eux le même jour. Combien ont posé les armes.
 * (Qui se battait pour ses propres raisons continue, et fera sa paix lui-même.)
 */
export function followersRest(p: People, A: Tribe, B: Tribe, tick: number): Tribe[] {
  const home = new Set<Tribe>();
  for (const X of realmOf(p, A))
    for (const Y of realmOf(p, B)) {
      if (X === Y || !atWar(X, Y) || (X.aims[Y.id] !== 'aide' && Y.aims[X.id] !== 'aide')) continue;
      endWar(X, Y, tick);
      for (const V of [X, Y]) if (V !== A && V !== B) home.add(V);
    }
  return [...home];
}

/** Peut-elle garder le grain des autres et envoyer des gens le chercher ? */
export const canRule = (t: Tribe) => isVillage(t) && t.granary >= 0.5 && t.population >= 50;

/**
 * Au nom de qui A prend-elle le village de B ? Qui n'était venu qu'aider en remet les clefs à celle dont c'était la guerre :
 * d'abord sa suzeraine, sinon son alliée la plus forte.
 */
export function conquestFor(p: People, A: Tribe, B: Tribe): Tribe {
  if (A.aims[B.id] !== 'aide') return A;
  const lead = B.atWar.map((id) => p.tribes[id]).filter((X) => X !== A && X.population > 0 && X.aims[B.id] !== 'aide' && canRule(X) && (sameRealm(p, A, X) || allied(A, X)));
  return lead.find((X) => sameRealm(p, A, X)) ?? lead.sort((x, y) => strength(p, y) - strength(p, x))[0] ?? A;
}

/** Le réseau des chemins de tous les peuples (voir world/network.ts). */
export const netOf = (p: People, W: number): Network => network(p.tribes, (id) => Object.entries(p.tribes[id].roads).map(([o, use]) => [Number(o), use] as const), W);
export const roadBetween = (A: Tribe, B: Tribe) => (A.id < B.id ? A.roads[B.id] : B.roads[A.id]) ?? 0;

/** Distance ressentie : une bonne route la réduit presque de moitié, des relais et des chevaux encore plus, et des navires passent par la mer. */
const travel = (p: People, A: Tribe, B: Tribe, W: number) =>
  Math.min(dist(A.campX, A.campY, B.campX, B.campY, W) * (1 - 0.45 * roadBetween(A, B)) * (A.relays || B.relays ? 0.6 : 1) * (rides(A) || rides(B) ? 0.75 : 1), seaLeg(p, A, B));

/** Distance de B au village le plus proche du domaine de A : on avance de proche en proche. */
export const realmDistance = (p: People, A: Tribe, B: Tribe, W: number) => Math.min(...realmOf(p, A).map((t) => wayTo(p, t, B, W)));

const inReach = (p: People, A: Tribe, B: Tribe, W: number) => {
  const d = wayTo(p, A, B, W);
  return d <= REACH || (d <= FAR_REACH && scribes(p, A) && realmDistance(p, A, B, W) <= REACH);
};

/** La part des siens qu'un vassal envoie : un seigneur doit d'abord ses guerriers, tant qu'il se sent de la famille ; un allié ne doit que cela. */
export const followers = (v: Tribe) => (v.bond === 'province' || v.bond === 'alliance' ? 0.6 : v.bond === 'fief' ? 0.3 + 0.4 * v.kin : 0.4);

/** Ce que les vassaux fidèles ajoutent à une armée : ils n'envoient qu'une partie des leurs. */
export function vassalHelp(p: People, t: Tribe): number {
  let s = 0;
  // Un duc vient avec les siens, mais il en garde une bonne part chez lui.
  for (const v of vassalsOf(p, t)) if (v.strain < 0.5) s += followers(v) * (strength(p, v) + 0.6 * vassalHelp(p, v));
  return s;
}

/** Force totale : la sienne, celle des vassaux fidèles, et le suzerain qui protège. */
function might(p: People, t: Tribe): number {
  let s = strength(p, t) + vassalHelp(p, t);
  if (t.overlord >= 0) s += 0.6 * strength(p, p.tribes[t.overlord]);
  for (const id of t.allies) if (p.tribes[id].population > 0) s += (p.tribes[id].league && p.tribes[id].league === t.league ? 0.7 : 0.4) * strength(p, p.tribes[id]);
  return s;
}

/** À qui l'on jure : au chef, ou à la cité elle-même quand plusieurs la gouvernent. */
const CITY_OATH = -2;
const oath = (p: People, L: Tribe) => (L.rule === 'chef' ? leaderOf(p, L) : CITY_OATH);

const chiefName = (p: People, c: number) => leaderWords(p, p.tribes[p.tribe[c]], c);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** V se met sous l'autorité de L. Une cité que plusieurs gouvernent ne prend pas le grain de ceux qu'elle a vaincus : elle leur demande des soldats. */
export function submit(p: People, V: Tribe, L: Tribe, bond: 'serment' | 'conquête', tick: number): void {
  // Si le nouveau maître dépendait de celui qu'il soumet, ce lien tombe d'abord.
  for (let t = L; t.overlord >= 0; t = p.tribes[t.overlord]) if (t.overlord === V.id) { free(t); break; }
  const old = V.overlord >= 0 ? p.tribes[V.overlord] : null;
  if (old && old !== L) remember(old, L, 'vassal', -0.5, `ils nous ont pris la tribu ${V.name}`, tick, 1);
  free(V);
  V.overlord = L.id;
  V.bond = bond === 'conquête' && L.rule !== 'chef' ? 'alliance' : bond;
  V.tribute = V.bond === 'alliance' ? 0 : bond === 'serment' ? OATH_SHARE : CONQUEST_SHARE;
  V.swornTo = oath(p, L);
  V.bondSince = tick;
  V.strain = bond === 'serment' ? 0.1 : 0.35;
  V.league = '';
  // La paix du suzerain vaut pour tout son domaine.
  const domain = realmOf(p, topOf(p, L));
  for (const X of domain) for (const Y of domain) if (X.id < Y.id && atWar(X, Y)) endWar(X, Y, tick);
  V.allies = V.allies.filter((id) => id !== L.id);
  L.allies = L.allies.filter((id) => id !== V.id);
  for (const id of [...V.atWar]) if (allied(p.tribes[id], L)) endWar(V, p.tribes[id], tick);
  const chief = leaderOf(p, L);
  if (chief >= 0) honor(p, chief, 0.4, bond === 'serment' ? 'protège les villages voisins' : 'a soumis un village voisin');
}

/** Le lien est rompu. */
export function free(V: Tribe): void {
  V.overlord = V.swornTo = -1;
  V.bond = '';
  V.tribute = V.strain = 0;
  V.paid = false;
  V.governor = V.lord = -1;
  V.kin = V.lineage = V.served = 0;
  V.franchise = false;
  V.blend = 0;
  V.lapsed = false;
}

/**
 * Un chef ambitieux regarde un voisin plus faible. Il exige d'abord ; l'autre cède ou refuse, et la guerre peut suivre.
 * Renvoie vrai si quelque chose s'est passé.
 */
export function demandSubmission(p: People, A: Tribe, B: Tribe, W: number, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number): boolean {
  if (!canRule(A) || !isVillage(B) || B.population < 15 || !inReach(p, A, B, W) || allied(A, B) || atWar(A, B) || sameRealm(p, A, B) || guardian(p, A)) return false;
  if (A.atWar.length || tick < (A.truce[B.id] ?? -1e9) || tick - (A.demanded[B.id] ?? -1e9) < 8 * YEAR) return false;
  // Un pays tout neuf : le monde entier regarde.
  if (tick - B.modern.freed < 15 * YEAR || B.cradle > tick) return false;
  const ca = leaderOf(p, A), cb = leaderOf(p, B);
  if (ca < 0 || cb < 0) return false;
  const asks = A.rule === 'chef' ? 'une part des récoltes' : 'des soldats';
  const ratio = (strength(p, A) + vassalHelp(p, A)) / Math.max(1, might(p, B));
  if (ratio < 1.3) return false;
  const { good } = balance(A, B);
  // Trop de monde pour ses propres champs, un palais à nourrir, un chef avide et hardi.
  const crowded = Math.max(0, Math.min(1, (A.population / Math.max(1, A.capacity) - 0.7) * 1.5));
  const soul = will(p, A);
  const greed = 1 - soul.generosity, bold = 1 - soul.caution;
  const want = 0.4 * greed + 0.4 * bold + 0.4 * crowded + (A.hallKind === 'palais' ? 0.2 : 0) + 0.2 * Math.min(1, ratio - 1.3) - 0.6 * good;
  if (want < 0.6 || !rng.chance(0.25 * (want - 0.5))) return false;
  A.demanded[B.id] = tick;
  const why = crowded > 0.4 ? 'ses champs ne suffisent plus à nourrir les siens' : A.rule !== 'chef' ? 'ses guerres demandent plus de bras qu’elle n’en a' : A.hallKind === 'palais' ? 'son palais a besoin de grain' : 'sa tribu se sait la plus forte';
  // Un rempart rassure, et ceux qui ont leur mot à dire défendent ce qui est à eux.
  const yields = (ratio - 1) * (0.35 + will(p, B).caution) - 0.3 * balance(B, A).grief - 0.3 * (B.wall >= 0.7 ? 1 : 0) - 0.3 * B.voice > 0.4;
  if (yields) {
    submit(p, B, A, 'conquête', tick);
    chronicle.add(tick, `${title(p, A)} exige ${asks} de la tribu ${B.name} : ${why}. Trop faible pour se battre, elle se soumet et devient ${B.bond === 'alliance' ? 'son alliée, sans tribut mais sans choisir ses guerres' : 'sa vassale'}.`, A.id);
    return true;
  }
  remember(B, A, 'exige', -0.5, 'ils ont voulu nous soumettre', tick, 1);
  chronicle.add(tick, `${title(p, A)} exige ${asks} de la tribu ${B.name} : ${why}. ${title(p, B)} refuse.`, A.id);
  if (bold > 0.35) declareWar(p, A, B, ca, ['elle refuse de se soumettre'], alive, chronicle, tick, '', 'tribut');
  return true;
}

/** Après une victoire : soumettre rapporte plus que piller, si l'on peut tenir le vaincu. */
export function conquers(p: People, A: Tribe, B: Tribe, sa: number, sb: number, rng: Rng): boolean {
  if (!canRule(A) || !isVillage(B)) return false;
  return sa > 1.2 * sb && rng.chance(0.35 + 0.5 * (1 - will(p, A).generosity));
}

/** Les vassaux de X entrent en guerre avec lui, puis les vassaux de ceux-là. */
function follow(p: People, X: Tribe, enemy: Tribe, chronicle: Chronicle, tick: number): void {
  const came: Tribe[] = [];
  for (const V of vassalsOf(p, X)) {
    if (atWar(V, enemy) || sameRealm(p, V, enemy)) continue;
    if (V.strain < 0.45) {
      startWar(V, enemy, tick);
      V.served++;
      came.push(V);
    } else remember(X, V, 'lache', -0.3, 'ils n’ont pas répondu à notre appel', tick, 0.8);
  }
  // Un empire appelle dix villages d'un coup : une seule phrase suffit.
  if (came.length > 2) chronicle.add(tick, `La tribu ${X.name} appelle ses vassaux, et ${came.length} viennent avec leurs ${troops(X)} : ${named(came)}.`, X.id);
  else for (const V of came) chronicle.add(tick, `La tribu ${V.name} envoie ses ${troops(V)} auprès de sa suzeraine, la tribu ${X.name}.`, V.id);
  for (const V of came) follow(p, V, enemy, chronicle, tick);
}

/** Une guerre commence entre A et B : les suzerains protègent (ou non), les vassaux suivent (ou non). */
export function callRealm(p: People, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number): void {
  for (const [X, enemy] of [[B, A], [A, B]]) {
    const L = X.overlord >= 0 ? p.tribes[X.overlord] : null;
    // Un suzerain doit protéger son vassal ; il n'a pas à le suivre dans ses propres querelles.
    if (L && X === B && !atWar(L, enemy) && !sameRealm(p, L, enemy)) {
      const chief = leaderOf(p, L);
      const brave = chief >= 0 && 1 - will(p, L).caution + strength(p, L) / Math.max(1, strength(p, enemy)) > 1;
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
    follow(p, X, enemy, chronicle, tick);
  }
}

/** Les serments prêtés aujourd'hui, par seigneur. */
const sworn = new Map<Tribe, Tribe[]>();

/** Une fois par jour : tribut, fidélité, serments, ruptures, ligues et chemins. */
export function dailyRealm(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const W = world.width;
  const alive = p.tribes.filter((t) => t.population > 0);
  for (const t of alive) {
    t.flow *= 0.9985;
    if (t.kingdom && !vassalsOf(p, t).length && !t.empire) {
      t.kingdom = false;
      chronicle.add(tick, `Plus aucun village n'obéit à la tribu ${t.name} : ${t.rule === 'chef' ? "son royaume n'est plus qu'un souvenir" : "sa puissance n'est plus qu'un souvenir"}.`, t.id);
    }
    // Qui obéit à quelqu'un n'est pas roi, même avec ses propres vassaux : c'est un grand seigneur (voir crown.ts).
    if (t.overlord >= 0) t.kingdom = false;
    else if (!t.kingdom && (t.city || t.hallKind === 'palais') && vassalsOf(p, t).length >= 2) {
      t.kingdom = true;
      const chief = leaderOf(p, t);
      chronicle.add(tick, t.rule === 'chef' ? `${chief >= 0 ? cap(chiefName(p, chief)) : 'Son chef'} commande désormais plusieurs villages depuis ${t.city || `la grande maison de la tribu ${t.name}`} : c'est un royaume.` : `${title(p, t)} commande désormais plusieurs villages : c'est une république, et elle a des sujets.`, t.id);
    }
    if ((day + t.id) % 30 === 0) empire(p, t, chronicle, tick);
    if (t.overlord >= 0) dailyBond(p, t, rng, chronicle, tick, day, W);
    else if ((day + t.id * 7) % 30 === 0) seekProtection(p, t, alive, rng, chronicle, tick, W);
  }
  // Les vassaux d'un même seigneur jurent souvent le même jour : une phrase pour tous.
  for (const [L, list] of sworn) {
    const chief = leaderOf(p, L);
    if (chief >= 0 && worthTelling(p, L, ...list)) chronicle.add(tick, oaths(p, list, p.names[chief], `la tribu ${L.name}`), list.length > 1 ? L.id : list[0].id);
  }
  sworn.clear();
  if (day % 10 === 0) {
    leagues(alive, rng, chronicle, tick);
    visits(p, alive, rng, chronicle, tick, W);
    roads(p, alive, world, chronicle, tick);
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
  const far = travel(p, V, L, W);

  // Une fois par an, le tribut prend la route ; une partie se perd en chemin.
  if (day % 360 === V.id % 360) {
    // L'argent tient dans une bourse : ce que l'on verse ainsi ne se perd pas en route.
    const whole = V.grain * V.tribute, coins = Math.min(0.5 * whole, 0.3 * V.silver);
    V.silver -= coins;
    L.silver += coins;
    const due = whole - coins;
    const got = due * Math.max(0.3, 1 - 0.05 * far);
    V.grain -= due;
    V.reserved = Math.min(V.reserved, V.grain);
    L.grain += got;
    if (L.levy > 0) L.reserved += got;
    V.flow -= due * 0.45;
    L.flow += got * 0.45;
    if (!V.paid && due > 1) {
      V.paid = true;
      chronicle.add(tick, `${goesBySea(p, V, L, W) ? 'Des navires' : 'Des porteurs'} de la tribu ${V.name} apportent à la tribu ${L.name} une part de leur récolte : c'est leur premier tribut.`, V.id);
    }
  }

  // La fidélité s'use ou se renforce, sur un an ou deux.
  const { grief, good } = balance(V, L);
  const faith = V.beliefs.some((b) => L.beliefs.some((c) => c.kind === b.kind && c.name === b.name)) || sameFaith(V, L);
  const heavy = 0.08 + 2.2 * V.tribute + 0.9 * avgHunger(p, V) + 0.3 * grief + 0.018 * far + (V.bond === 'conquête' ? 0.15 : 0) + (V.bond === 'fief' ? 0.45 * (1 - V.kin) : 0) + (V.bond === 'alliance' ? 0.05 * Math.min(8, V.served) : 0) + sprawl(p, L);
  const kept = 0.35 * will(p, L).generosity + (faith ? 0.1 : 0) + 0.2 * Math.min(1, good) + (V.atWar.length ? 0.15 : 0) + (V.bond === 'fief' ? 0.3 * V.kin : 0) + (V.franchise ? 0.5 : 0) + 0.35 * V.blend + (holds(p, L, 'fer') ? 0.08 : 0);
  V.strain += (Math.max(0, Math.min(1, heavy - kept)) - V.strain) * 0.003;

  blendDay(p, V, L, rng, chronicle, tick);

  // La capitale soutient son gouverneur : son autorité s'use moins vite.
  if (V.governor === cv) p.prestige[cv] += 0.0015;
  if (V.bond === 'province' && V.governor !== cv) lostGovernor(p, V, L, chronicle, tick);
  else if ((day + V.id) % 30 === 0 && (V.bond === 'conquête' || V.bond === 'serment')) appoint(p, V, L, rng, chronicle, tick);

  // Le serment est juré à une personne : à sa mort, on choisit de nouveau. Juré à une cité que plusieurs gouvernent, il ne meurt pas.
  const to = oath(p, L);
  if (V.swornTo !== to) {
    const before = V.swornTo;
    newKing(V);
    V.swornTo = to;
    V.strain = Math.min(1, V.strain + 0.12);
    if (wantsOut(p, V, L, cv, tick) > 0.35) return rupture(p, V, L, before >= 0 && !p.alive[before] ? `${p.names[before]} est ${p.sex[before] ? 'mort' : 'morte'}, et la tribu ${V.name} ne doit rien à ${p.names[cl]}` : '', rng, chronicle, tick);
    if (bygone(V)) return void chronicle.add(tick, `${V.city || `La tribu ${V.name}`} reconnaît le nouveau gouvernement de ${L.city || `la tribu ${L.name}`}${to === CITY_OATH ? '' : `, celui de ${p.names[cl]}`}. On change le portrait dans les écoles.`, V.id);
    if (to === CITY_OATH) chronicle.add(tick, `La tribu ${V.name} jure fidélité non plus à un chef, mais à ${L.city || `la tribu ${L.name}`} : son serment ne mourra avec personne.`, V.id);
    else sworn.set(L, [...(sworn.get(L) ?? []), V]);
    return;
  }
  if ((day + V.id * 3) % 10 === 0 && wantsOut(p, V, L, cv, tick) > 0.5 && rng.chance(0.15)) rupture(p, V, L, '', rng, chronicle, tick);
}

export const ambition = (p: People, i: number) => (p.drive[i] + 1 - p.caution[i] + 1 - p.generosity[i]) / 3;

/** Plus on a de sujets, moins on peut écouter chacun ; des scribes et des relais y aident. */
function sprawl(p: People, L: Tribe): number {
  // (Un seigneur se débrouille seul : il pèse moitié moins.)
  const n = vassalsOf(p, L).reduce((s, v) => s + (v.bond === 'fief' ? 0.5 : 1), 0) - 2;
  return n <= 0 ? 0 : 0.03 * n * (L.relays ? 0.5 : 1) * (scribes(p, L) ? 0.7 : 1);
}

/** Un village soumis depuis longtemps reçoit un gouverneur, si la capitale sait écrire (il faut des ordres et des comptes). */
function appoint(p: People, V: Tribe, L: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!L.city || V.chartered || !scribes(p, L) || L.overlord >= 0 || tick - V.bondSince < 5 * YEAR || !rng.chance(0.04)) return;
  let best = -1, bestScore = 0;
  for (const i of p.members[L.id] ?? []) {
    if (!p.alive[i] || !isFree(p, i) || i === L.chief || p.job[i] || p.army[i] >= 0 || p.age[i] < 22 || p.age[i] > 50 || p.health[i] < 0.6) continue;
    // Un chef envoie quelqu'un qu'on écoute, de préférence de sa famille, et se méfie des ambitieux.
    const kin = p.father[i] === L.chief || p.mother[i] === L.chief || p.partner[i] === L.chief ? 0.6 : 0;
    const s = 1 + Math.min(2, p.prestige[i]) + 0.5 * p.sociability[i] + kin - ambition(p, i);
    if (s > bestScore) (bestScore = s), (best = i);
  }
  if (best < 0) return;
  moveHome(p, best, L, V);
  // Il arrive avec l'autorité de la capitale : on l'écoute, au moins au début.
  const old = leaderOf(p, V);
  p.prestige[best] = Math.max(p.prestige[best], (old >= 0 ? p.prestige[old] : 0) + 2.5);
  if (old >= 0) p.prestige[old] *= 0.6;
  V.chief = V.ruler = V.governor = best;
  V.bond = 'province';
  V.tribute = PROVINCE_SHARE;
  // Il arrive avec les lois de la capitale, et l'on n'y vote pas.
  V.rule = 'chef';
  V.temper = null;
  V.council = [];
  for (const l of L.laws) if (!hasLaw(V, l.kind)) V.laws.push({ ...l, tick });
  V.strain = Math.min(1, V.strain + 0.1);
  chronicle.add(tick, `La tribu ${L.name} envoie ${p.names[best]} gouverner la tribu ${V.name} à la place de ${old >= 0 ? p.names[old] : 'son chef'}, avec des ${bygone(L) ? 'fonctionnaires pour compter les usines' : 'scribes pour compter les récoltes'} : c'est désormais une province.`, L.id);
}

/** Le gouverneur est mort, ou les gens du pays en écoutent un autre : la province redevient une vassale, moins docile. */
function lostGovernor(p: People, V: Tribe, L: Tribe, chronicle: Chronicle, tick: number): void {
  const g = V.governor;
  const dead = g < 0 || !p.alive[g];
  V.governor = -1;
  V.bond = 'conquête';
  V.bondSince = tick;
  V.tribute = CONQUEST_SHARE;
  V.strain = Math.min(1, V.strain + (dead ? 0.05 : 0.2));
  if (g < 0) return;
  if (dead) return void chronicle.add(tick, `${p.names[g]}, qui gouvernait la tribu ${V.name} pour la tribu ${L.name}, est ${p.sex[g] ? 'mort' : 'morte'}. Les gens du pays reprennent leurs affaires en main, mais versent encore le tribut.`, V.id);
  if (p.tribe[g] === V.id) moveHome(p, g, V, L);
  chronicle.add(tick, `La tribu ${V.name} n'écoute plus ${p.names[g]}, ${p.sex[g] ? 'le gouverneur' : 'la gouverneure'} venu${p.sex[g] ? '' : 'e'} de la tribu ${L.name}, et ${p.sex[g] ? 'le' : 'la'} renvoie chez ${p.sex[g] ? 'lui' : 'elle'}.`, V.id);
}

/** Quelqu'un part vivre dans une autre tribu, avec les porteurs qui font la route. */
export function moveHome(p: People, i: number, from: Tribe, to: Tribe): void {
  // Quelqu'un qui était sur la Lune en redescend (sa base s'en rend compte à l'appel du matin, voir moon/life.ts).
  if (from.modern.aloft.length) from.modern.aloft = from.modern.aloft.filter((k) => k !== i);
  p.tribe[i] = to.id;
  p.job[i] = 0;
  p.serf[i] = 0;
  p.post[i] = -1;
  from.population--;
  to.population++;
  p.members[from.id] = (p.members[from.id] ?? []).filter((k) => k !== i);
  (p.members[to.id] ??= []).push(i);
  if (from.chief === i) from.chief = -1;
  p.x[i] = p.targetX[i] = p.waterX[i] = to.campX;
  p.y[i] = p.targetY[i] = p.waterY[i] = to.campY;
  p.provisions[i] = 1;
}

/** Une fois par mois : relais, nouvelles qui remontent à la capitale, naissance et fin des empires. */
function empire(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const subjects = vassalsOf(p, t);
  // Ce que savent les vassaux, le suzerain l'apprend : il connaît les voisins de ses voisins.
  for (const v of subjects)
    for (const key in v.relations) {
      const o = p.tribes[Number(key)];
      if (o === t || o.population <= 0 || t.relations[o.id] !== undefined) continue;
      t.relations[o.id] = o.relations[t.id] = 0.05;
    }

  const roads = subjects.filter((v) => roadBetween(t, v) >= ROAD).length;
  if (!t.relays && roads >= 2 && t.grain > 15 * t.population && scribes(p, t) && tick - t.relaysLost > 10 * YEAR) {
    t.relays = true;
    chronicle.add(tick, `La tribu ${t.name} bâtit des relais le long de ses routes : un ordre de la capitale arrive maintenant en quelques jours.`, t.id);
  } else if (t.relays) {
    t.grain -= Math.min(t.grain, 0.05 * t.population);
    if (!subjects.length || t.grain < 3 * t.population) {
      t.relays = false;
      t.relaysLost = tick;
      chronicle.add(tick, `Plus de grain pour les nourrir : les relais de la tribu ${t.name} sont abandonnés, et les ordres se perdent en route.`, t.id);
    }
  }

  const realm = realmOf(p, t).length - 1;
  if (!t.empire) {
    if (t.overlord >= 0 || realm < EMPIRE_SIZE || !t.city || !scribes(p, t)) return;
    // D'autres peuples : ceux dont la langue s'est assez éloignée pour qu'on ne se comprenne plus qu'à moitié.
    if (!realmOf(p, t).some((v) => understanding(t, v) < 0.5)) return;
    t.empire = t.city;
    t.peak = realm;
    chronicle.add(tick, `${t.city} commande à ${realm} villages, qui ne parlent pas tous la même langue : c'est l'empire de ${t.empire}.`, t.id);
    return;
  }
  t.peak = Math.max(t.peak, realm);
  if (t.overlord < 0 && realm >= EMPIRE_SIZE / 2) return;
  chronicle.add(tick, `L'empire de ${t.empire} s'est effondré : ${realm > 0.7 * t.peak && t.overlord >= 0 ? `ses villages obéissent toujours à la tribu ${t.name}, mais la tribu ${t.name} obéit maintenant à la tribu ${p.tribes[t.overlord].name}` : `de ses ${t.peak} villages, ${realm ? `il lui en reste ${realm}` : 'aucun ne lui obéit plus'}`}.`, t.id);
  t.empire = '';
  t.peak = 0;
}

/** Assez en colère, et plus assez peur ? */
function wantsOut(p: People, V: Tribe, L: Tribe, chief: number, tick: number): number {
  // Un suzerain déjà en guerre, ou que d'autres vassaux lâchent, fait moins peur.
  const busy = L.atWar.length ? 0.6 : 1;
  // (Un duc compte aussi ses propres vassaux : c'est ce qui le rend dangereux.)
  // (Et derrière les murs d'un château, on se sent plus fort qu'on n'est.)
  const own = (strength(p, V) + vassalHelp(p, V)) * (1 + 0.5 * keepWorth(V));
  const ratio = (busy * (strength(p, L) + vassalHelp(p, L) - (V.strain < 0.5 ? 0.4 * own : 0))) / Math.max(1, own);
  // On se souvient quelques années d'une défaite, et de ce qu'elle a coûté.
  // (Une cité conquise devient « alliée de force » : elle s'en souvient tout autant.)
  const fresh = V.bond === 'conquête' || V.bond === 'alliance' ? 0.3 * Math.max(0, 1 - (tick - V.bondSince) / (8 * YEAR)) : 0;
  // Un gouverneur vient de la capitale : il pèse surtout sa propre ambition, plus grande quand la capitale est loin des yeux.
  const mood = V.bond === 'province' ? 0.45 * V.strain + 0.45 * ambition(p, chief) * (L.relays ? 0.6 : 1) : V.bond === 'fief' ? 0.6 * V.strain + 0.7 * ambition(p, chief) * (1 - V.kin) : V.strain * (0.8 + 0.5 * (1 - will(p, V).caution));
  // Un même peuple ne se quitte pas pour un rien, et l'on pense à l'enfant qui vit là-bas.
  return mood - fresh - 0.3 * V.blend - (holdsHostage(L, V) ? 0.15 : 0) - 0.25 * will(p, V).caution * Math.max(0, ratio - 1);
}

/** Un vassal refuse le tribut ; d'autres mécontents peuvent en profiter, et le suzerain peut revenir en force. */
export function rupture(p: People, V: Tribe, L: Tribe, because: string, rng: Rng, chronicle: Chronicle, tick: number): void {
  const others = vassalsOf(p, L).filter((o) => o !== V && o.strain > 0.5 && rng.chance(0.5));
  const ruler = leaderOf(p, V);
  const secedes = V.bond === 'province' && ruler >= 0 && ruler === V.governor;
  const cousin = V.bond === 'fief', far = V.lineage;
  if (V.bond === 'serment' && !because) breakWord(V, 0.25);
  const why = because || (avgHunger(p, V) > 0.35 ? `les siens ont faim pendant que le grain part chez les autres` : V.bond === 'conquête' ? 'elle n’a jamais accepté sa défaite' : 'ce serment lui coûte plus qu’il ne lui rapporte');
  for (const o of [V, ...others]) {
    free(o);
    o.felon = L.id;
    o.felonAt = tick;
    remember(L, o, 'trahison', -0.6, 'ils ont rompu leur serment', tick, 1);
    // Un chef qui ne part pas en guerre tout de suite attend quelques années avant d'exiger de nouveau.
    L.demanded[o.id] = tick - 4 * YEAR;
  }
  if (cousin && ruler >= 0) chronicle.add(tick, `${p.names[ruler]} ne va plus à la cour de la tribu ${L.name}. ${far > 1 ? `Sa famille tient la tribu ${V.name} depuis ${far} générations` : `La tribu ${V.name} est à ${p.sex[ruler] ? 'lui' : 'elle'}`} : ${p.sex[ruler] ? 'il n’a' : 'elle n’a'} plus de roi.${others.length ? ` ${others.map((o) => `La tribu ${o.name}`).join(' et ')} en profite${others.length > 1 ? 'nt' : ''} pour se libérer.` : ''}`, V.id);
  else if (secedes) chronicle.add(tick, `${p.names[ruler]}, ${p.sex[ruler] ? 'envoyé' : 'envoyée'} par la tribu ${L.name} pour gouverner la tribu ${V.name}, garde le tribut et se proclame ${p.sex[ruler] ? 'maître' : 'maîtresse'} de sa province.${others.length ? ` ${others.map((o) => `La tribu ${o.name}`).join(' et ')} en profite${others.length > 1 ? 'nt' : ''} pour se libérer.` : ''}`, V.id);
  else chronicle.add(tick, `La tribu ${V.name} refuse le tribut et rompt avec la tribu ${L.name} : ${why}.${others.length ? ` ${others.length > 1 ? 'Les tribus' : 'La tribu'} ${others.map((o) => o.name).join(' et ')} ${others.length > 1 ? 'font' : 'fait'} de même.` : ''}`, V.id);
  const chief = leaderOf(p, L);
  if (chief >= 0 && 1 - will(p, L).caution > 0.45 && strength(p, L) > 0.9 * strength(p, V)) {
    declareWar(p, L, V, chief, ['elle a rompu son serment'], p.tribes.filter((t) => t.population > 0), chronicle, tick, '', 'serment');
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
    const far = travel(p, V, L, W), r = V.relations[L.id] ?? -1;
    if (far > 12 || r < 0 || strength(p, L) < 1.3 * own) continue;
    if (!enemy && L.grain < 10 * L.population) continue;
    const s = r + 0.2 * Math.min(3, strength(p, L) / Math.max(1, own)) - 0.04 * far;
    if (s > bestScore) (bestScore = s), (best = L);
  }
  if (!best || !rng.chance(0.2 + 0.4 * will(p, V).caution)) return;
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
function visits(p: People, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  for (const A of alive) {
    if (!isVillage(A)) continue;
    for (const B of alive) {
      if (B.id <= A.id || !isVillage(B) || atWar(A, B)) continue;
      const far = travel(p, A, B, W);
      if (far > 7) continue;
      if (A.relations[B.id] === undefined) {
        if (!rng.chance(0.03 / (1 + far))) continue;
        A.relations[B.id] = B.relations[A.id] = 0.1;
        chronicle.add(tick, `Des marcheurs de la tribu ${A.name} suivent des fumées et trouvent le village de la tribu ${B.name}.`, A.id);
        continue;
      }
      if (A.relations[B.id] < -0.3 || !rng.chance((0.25 * (1 + 0.3 * Math.min(4, countJob(p, A, Job.Merchant) + countJob(p, B, Job.Merchant)))) / (1 + far))) continue;
      const deal = sellHorses(p, A, B) || sellHorses(p, B, A) || swap(A, B) || swap(B, A);
      if (deal) traded(A, B, deal.what, chronicle, tick, [`la tribu ${A.name}`, `la tribu ${B.name}`], !worthTelling(p, A, B));
    }
  }
}

/** Qui vit loin des prairies achète ses chevaux à ceux qui en ont trop, et apprend à les tenir. */
function sellHorses(p: People, A: Tribe, B: Tribe): { what: string; grain: number } | null {
  if (A.horses < 10 || B.horses > A.horses / 4 || B.grain < 12 * B.population || B.herd < 1) return null;
  const n = 3, grain = Math.min(0.1 * B.grain, 40 * n);
  A.horses -= n;
  B.horses += n;
  B.grain -= grain;
  A.grain += grain;
  learnHorses(p, B);
  return { what: 'des chevaux contre du grain', grain };
}

/** A donne des jarres ou des outils qu'elle a en trop, contre du grain de B (`load` : combien on peut en porter). Renvoie ce qui a été échangé. */
export function swap(A: Tribe, B: Tribe, load = 1): { what: string; grain: number } | null {
  if (B.grain < 15 * B.population || A.grain > 1.5 * B.grain) return null;
  const lot = 0.1 * B.population * load;
  if (A.tools > 2 * lot && B.tools < A.tools / 2) {
    A.tools -= lot;
    B.tools += lot;
  } else if (A.jars > 10 * lot && B.jars < A.jars / 2) {
    A.jars -= 5 * lot;
    B.jars += 5 * lot;
  } else return null;
  B.grain -= 3 * lot;
  A.grain += 3 * lot;
  return { what: 'des outils et des jarres contre du grain', grain: 3 * lot };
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
  // Un pays tout neuf : le monde entier regarde.
  if (tick - B.modern.freed < 15 * YEAR || B.cradle > tick) return false;
  const greed = 1 - will(p, A).generosity;
  if (!rng.chance(0.012 * (0.3 + greed) * Math.min(2, ratio - 1))) return false;
  A.demanded[B.id] = tick;
  if (will(p, B).caution + 0.4 * will(p, B).sociability + 0.2 * (ratio - 1.8) > 0.5) {
    submit(p, B, A, 'serment', tick);
    chronicle.add(tick, `La tribu ${A.name} protège depuis longtemps son alliée, la tribu ${B.name}. ${title(p, A)} demande maintenant une part de ses récoltes en échange : l'alliée devient vassale.`, A.id);
  } else {
    A.allies = A.allies.filter((x) => x !== B.id);
    B.allies = B.allies.filter((x) => x !== A.id);
    remember(B, A, 'exige', -0.3, 'ils ont voulu faire payer leur alliance', tick, 1);
    chronicle.add(tick, `${title(p, A)} veut faire payer sa protection. La tribu ${B.name} refuse et quitte l'alliance.`, A.id);
  }
  return true;
}

/** Des gens qui vont et viennent tracent un chemin ; s'ils y passent longtemps, il devient une route. */
function roads(p: People, alive: Tribe[], world: World, chronicle: Chronicle, tick: number): void {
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
      const use = atWar(A, B) ? 0 : Math.min(1, (bound ? 0.7 : 0) + (allied(A, B) ? 0.45 : 0) + (A.league && A.league === B.league ? 0.25 : 0) + 0.4 * Math.min(1, (A.trades[B.id] ?? 0) / 12) + riverEase(p, A, B, tick, world.height));
      if (!now && (use < 0.2 || !dryPath(world, A, B))) continue;
      const next = now + (Math.max(0, use) - now) * 0.012;
      if (next < 0.02 && use <= 0) delete A.roads[B.id];
      else A.roads[B.id] = next;
      if (now < ROAD && next >= ROAD && worthTelling(p, A, B)) chronicle.add(tick, `À force d'allées et venues, une vraie route relie les villages des tribus ${A.name} et ${B.name}.`, A.id);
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
  bond: Bond;
  tribute: number;
  strain: number;
  /** Nom de la personne qui gouverne cette province, nom de l'empire, relais entretenus. */
  governor: string;
  empire: string;
  relays: boolean;
  /** Seigneur de ce village, depuis combien de générations, et parenté avec le suzerain (0..1) ; droit de vote chez l'autre ; centre d'un royaume de seigneurs. */
  lord: string;
  lineage: number;
  kin: number;
  franchise: boolean;
  lords: boolean;
  /** Mariages avec d'autres familles de chefs : la tribu, et les deux noms. */
  unions: { id: number; names: string }[];
  vassals: number[];
  kingdom: boolean;
  /** Rang lu dans ses liens, et comment la couronne passe aux enfants (voir crown.ts). */
  rank: Rank;
  custom: Custom;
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
    governor: t.governor >= 0 ? p.names[t.governor] : '',
    empire: t.empire,
    relays: t.relays,
    lord: t.lord >= 0 ? p.names[t.lord] : '',
    lineage: t.lineage,
    kin: t.kin,
    franchise: t.franchise,
    lords: t.lords,
    unions: t.unions.map((u) => ({ id: u.with, names: `${p.names[u.a]} et ${p.names[u.b]}` })),
    vassals: vassalsOf(p, t).map((v) => v.id),
    kingdom: t.kingdom,
    rank: t.rank,
    custom: t.custom,
    league: t.league,
    roads: Object.entries(t.roads).filter(([id, r]) => r > 0.05 && p.tribes[Number(id)].population > 0).map(([id, r]) => [Number(id), r]),
  };
}
