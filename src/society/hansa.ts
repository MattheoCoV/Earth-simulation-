import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { knights } from './castles';
import { isVillage } from './cohesion';
import { allied, atWar, declareWar, remember, startWar, strength } from './diplomacy';
import { markets } from './money';
import { title, will } from './polity';
import { rupture, sameRealm, vassalHelp } from './realm';
import { Job, countJob } from './trades';
import { bygone } from '../modern/state';

/**
 * Le seigneur sans argent et les villes qui en ont.
 *
 * Lois du monde :
 * - un château coûte cher, et une route passe dessous. Un seigneur pauvre et dur tend une chaîne, demande un péage, puis prend tout :
 *   c'est un **seigneur brigand**. Personne n'ose rien dire, parce que ses murs sont épais ;
 * - son suzerain, s'il en a un, peut l'obliger à rendre. Il obéit, ou il rompt son serment ;
 * - des villes qui se gouvernent seules, et qui vivent des mêmes routes, finissent par se jurer aide : une **ligue de villes**. Leurs marchands
 *   ne paient plus de droits les uns chez les autres, et leurs milices partent ensemble. En 1254, plus de cent villes du Rhin se sont liguées
 *   contre les péages, et sont allées abattre des châteaux. Les villes ont aussi les premiers fondeurs de canons.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** Au-delà, on ne se connaît pas assez pour jurer ensemble. */
const REACH = 26;

export function freshHansa() {
  return {
    /** Le seigneur dévalise ceux qui passent sous son château ; depuis quand, et ce qu'il a pris. */
    robber: false,
    robberAt: -1e9,
    tolls: 0,
    /** La ligue de villes dont elle est (la tribu de la ville qui l'a fondée, -1 : aucune). */
    hansa: -1,
    hansaAt: -1e9,
  };
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
/** Une ville qui n'a pas de maître, ou qui a acheté le droit de s'en passer. */
export const selfRuled = (t: Tribe) => t.city !== '' && (t.chartered || (t.rule !== 'chef' && t.overlord < 0));
export const hansaTowns = (p: People, id: number) => (id < 0 ? [] : p.tribes.filter((t) => t.hansa === id && t.population > 0));

export function dailyHansa(p: People, W: number, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) {
      t.hansa = -1;
      t.robber = false;
      continue;
    }
    if ((day + t.id * 7) % 30) continue;
    if (bygone(t)) {
      t.robber = false;
      continue;
    }
    if (t.robber) toll(p, t, rng, chronicle, tick);
    else chain(p, t, rng, chronicle, tick);
    if (t.hansa === t.id) league(p, t, W, rng, chronicle, tick);
    else if (t.hansa < 0) swear(p, t, W, rng, chronicle, tick);
  }
}

// --- Le seigneur brigand ---

/** Il a des murs, des chevaliers à nourrir, et un coffre vide. */
function chain(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.keep < 1 || t.rank === '' || t.chartered || t.hansa >= 0 || t.besieged >= 0 || t.atWar.length || t.pest || leaderOf(p, t) < 0 || knights(p, t) < 2 || tick - t.robberAt < 15 * YEAR) return;
  const poor = t.silver / t.population, soul = will(p, t);
  if (poor > 0.8 || soul.generosity > 0.5 || !rng.chance(0.03 * (1.4 - soul.generosity - 0.5 * soul.caution))) return;
  const links = markets(p, t);
  if (links.length < 2) return;
  const first = !p.tribes.some((o) => o !== t && o.robberAt > 0);
  t.robber = true;
  t.robberAt = tick;
  t.tolls = 0;
  const rich = links.reduce((a, b) => (b[0].silver > a[0].silver ? b : a))[0];
  chronicle.add(tick, `${title(p, t)} a ${t.keep === 2 ? 'un beau château de pierre' : 'un château'} et un coffre vide. Une chaîne barre maintenant la route sous ses murs : on paie pour passer, et quand on ne paie pas, on finit en bas. Des marchands de ${nameOf(rich)} rentrent chez eux à pied${first ? '. C’est un seigneur brigand : la loi, ici, c’est lui' : ''}.`, t.id);
}

function toll(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const L = leaderOf(p, t), soul = will(p, t);
  if (t.keep < 1 || t.chartered || L < 0 || soul.generosity > 0.62 || t.bond === 'conquête' && t.bondSince > t.robberAt || !isVillage(t)) {
    t.robber = false;
    chronicle.add(tick, `La chaîne qui barrait la route de ${nameOf(t)} est tombée dans l’herbe, et personne ne la relève. Les marchands reviennent, un par un.`, t.id);
    return;
  }
  if (t.besieged >= 0 || t.pest) return;
  const links = markets(p, t);
  for (const [o] of links) {
    // Une ligue ne se laisse pas prendre autant : ses marchands voyagent en convoi armé.
    const take = Math.min(0.03 * o.silver, 0.05 * o.population) * (o.hansa >= 0 ? 0.5 : 1);
    o.silver -= take;
    t.silver += 0.7 * take;
    t.tolls += take;
    o.market *= 0.985;
    remember(o, t, 'péage', -0.07, 'leur seigneur dévalise nos marchands', tick, 0.9);
  }
  // Le suzerain finit par recevoir les plaignants.
  const K = t.overlord >= 0 ? p.tribes[t.overlord] : null, king = K ? leaderOf(p, K) : -1;
  if (!K || king < 0 || K.robber || tick - t.robberAt < YEAR || !rng.chance(0.06)) return;
  if (soul.caution > 0.45 || strength(p, K) > 3 * strength(p, t)) {
    const back = Math.min(t.silver, 0.5 * t.tolls);
    t.silver -= back;
    for (const [o] of links) o.silver += back / links.length;
    t.robber = false;
    remember(t, K, 'péage', -0.15, 'il nous a fait honte devant tous', tick, 0.4);
    chronicle.add(tick, `${title(p, K)} fait venir ${p.names[L]} devant toute sa cour, avec les marchands dépouillés en face. ${p.sex[L] ? 'Il' : 'Elle'} rend la moitié, jure de décrocher la chaîne, et rentre sans dire un mot.`, K.id);
  } else rupture(p, t, K, `son seigneur vit de ce qu’il prend sur la route, et n’en rendra rien à personne`, rng, chronicle, tick);
}

// --- La ligue des villes ---

const fit = (p: People, t: Tribe) => selfRuled(t) && isVillage(t) && t.market >= 0.35 && countJob(p, t, Job.Merchant) >= 2 && !t.robber && t.population >= 100;
const linked = (p: People, A: Tribe, B: Tribe, W: number) => !atWar(A, B) && (A.relations[B.id] ?? -1) > -0.1 && dist(A.campX, A.campY, B.campX, B.campY, W) < REACH && markets(p, A).some(([o]) => o === B);

function swear(p: People, t: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!fit(p, t) || !t.found.includes('writing') || !t.found.includes('iron') || t.besieged >= 0 || t.pest) return;
  // Une ligue voisine accepte volontiers une ville de plus.
  const near = p.tribes.find((o) => o !== t && o.hansa >= 0 && linked(p, t, o, W) && !hansaTowns(p, o.hansa).some((x) => atWar(x, t)));
  if (near) {
    if (!rng.chance(0.08)) return;
    t.hansa = near.hansa;
    t.hansaAt = tick;
    chronicle.add(tick, `${nameOf(t)} entre dans la ligue des villes de ${nameOf(p.tribes[near.hansa])}. Ses marchands ne paieront plus rien aux portes des autres, et ses arbalétriers viendront si on les appelle.`, t.id);
    return;
  }
  const others = p.tribes.filter((o) => o !== t && o.hansa < 0 && fit(p, o) && linked(p, t, o, W));
  if (!others.length) return;
  const fear = markets(p, t).some(([o]) => o.robber || o.outlaws.length > 0);
  if (others.length < 2 && !fear || !rng.chance(fear ? 0.12 : 0.03)) return;
  const towns = [t, ...others.slice(0, 5)], first = !p.tribes.some((o) => o.hansaAt > 0);
  for (const o of towns) (o.hansa = t.id), (o.hansaAt = tick);
  const list = towns.map(nameOf);
  chronicle.add(tick, `Des envoyés de ${list.slice(0, -1).join(', ')} et de ${list[list.length - 1]} se retrouvent dans l’arrière-salle d’une auberge. Mêmes poids, mêmes juges, plus de droits à payer entre elles, et qui touche à l’une devra répondre aux autres${first ? '. Aucun roi ne leur a rien demandé : c’est la première ligue de villes' : ''}.`, t.id);
}

/** Une fois par mois, chez celle qui l'a fondée. */
function league(p: People, t: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  let towns = hansaTowns(p, t.id);
  for (const o of towns) if (!selfRuled(o) || !isVillage(o) || o.robber || (o !== t && atWar(o, t))) o.hansa = -1;
  towns = towns.filter((o) => o.hansa === t.id);
  if (towns.length < 2 || t.hansa < 0) {
    // Celle qui l'a fondée peut tomber : une autre garde les sceaux.
    const next = towns.length >= 2 ? towns.reduce((a, b) => (b.silver > a.silver ? b : a)) : null;
    for (const o of towns) o.hansa = next ? next.id : -1;
    if (!next) chronicle.add(tick, `La ligue des villes de ${nameOf(t)} n’envoie plus personne à ses assemblées. Chacune ferme de nouveau ses portes aux marchands des autres.`, t.id);
    return;
  }
  for (const A of towns) {
    A.silver += 0.012 * A.population * A.market * Math.min(4, towns.length - 1);
    A.market = Math.min(1, A.market + 0.01);
    for (const B of towns) if (A !== B) remember(A, B, 'ligue', 0.03, 'nos villes ont juré ensemble', tick, 0.5);
  }
  if (tick - t.hansaAt > YEAR && rng.chance(0.2)) punish(p, towns, W, chronicle, tick);
}

/** On ne discute plus : on va prendre son château. */
export function punish(p: People, towns: Tribe[], W: number, chronicle: Chronicle, tick: number): boolean {
  const ready = towns.filter((o) => !o.atWar.length && o.besieged < 0 && !o.pest && leaderOf(p, o) >= 0 && o.grain > 8 * o.population);
  for (const R of p.tribes) {
    if (!R.robber || R.population <= 0 || R.atWar.length || tick - R.robberAt < YEAR) continue;
    const who = ready.filter((o) => !sameRealm(p, o, R) && !allied(o, R) && dist(o.campX, o.campY, R.campX, R.campY, W) < REACH && !((R.truce[o.id] ?? 0) > tick)).sort((a, b) => strength(p, b) - strength(p, a));
    if (!who.length || who.reduce((s, o) => s + 0.7 * strength(p, o), 0) < strength(p, R) + 0.6 * vassalHelp(p, R)) continue;
    const [A, ...rest] = who;
    declareWar(p, A, R, leaderOf(p, A), ['son seigneur dévalise les marchands depuis son château', 'la ligue des villes l’a juré'], p.tribes.filter((o) => o.population > 0), chronicle, tick, '', 'vengeance');
    for (const o of rest) if (!atWar(o, R)) startWar(o, R, tick);
    if (rest.length) chronicle.add(tick, `Les milices de ${rest.map(nameOf).join(', ')} rejoignent celle de ${nameOf(A)} : des tisserands, des forgerons et des boulangers partent prendre un château${who.some((o) => o.kit.cannons >= 1) ? ', et des bœufs tirent leurs canons' : ''}.`, A.id);
    return true;
  }
  return false;
}

export interface HansaView {
  robber: boolean;
  tolls: number;
  /** Les autres villes de sa ligue. */
  towns: string[];
}
export const NO_HANSA: HansaView = { robber: false, tolls: 0, towns: [] };
export const hansaView = (p: People, t: Tribe): HansaView => (!t.robber && t.hansa < 0 ? NO_HANSA : { robber: t.robber, tolls: t.tolls, towns: hansaTowns(p, t.hansa).filter((o) => o !== t).map(nameOf) });
