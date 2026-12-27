import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew } from '../events/news';
import { rivalry } from '../modern/concert';
import { bygone } from '../modern/state';
import { hunger } from '../veins/monthly';
import { isVillage } from './cohesion';
import { allied, atWar, balance, declareWar, remember, strength } from './diplomacy';
import { mainFaith } from './faith';
import { chases } from './laurels';
import { cedeLand } from './pacts';
import { shake, will } from './polity';
import { guardian, roadBetween, sameRealm, topOf, vassalHelp } from './realm';
import { wayTo } from './seafaring';
import { STUNTS, STUNT_IDS, type StuntId, type Trophy } from './stunts';
import { heeds } from './wishes';

/**
 * Les villes rivales.
 *
 * On ne déteste vraiment que celle qui nous ressemble, et que l'on voit de sa fenêtre.
 *
 * Lois du monde :
 * - deux villes voisines, à peu près aussi grandes l'une que l'autre, finissent par se comparer. Une seule rivale par ville : cela suffit ;
 * - la rivalité monte de petites choses : une borne, une cloche, un tabouret. Chacune a lieu pour de vrai, et l'on en tient le compte ;
 * - être regardée fait travailler : on bâtit et l'on cherche un peu plus vite quand la rivale bâtit et cherche aussi ;
 * - au bout, il y a la guerre, si l'une des deux pense la gagner. Sous une même couronne, c'est la couronne qui tranche ;
 * - et cela peut finir bien : un ennemi commun, une noce, des chariots de grain un mauvais hiver.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** À partir de quand une ville se compare, et combien de fois plus grande est « une autre catégorie ». */
const FROM_AGE = 4, FOLK = 45, MATCH = 2.6;
/** En dessous, ce n'est qu'une voisine ; au-dessus, on en vient aux mains. */
const BIRTH = 0.55, BOIL = 0.9, GONE = 0.07;
/** À partir d'ici, la carte et la fiche parlent de rivale. */
export const SHOWN = 0.12;
/** Entre deux affaires d'une même rivalité, et entre deux affaires sur toute la planète. */
const APART = 200 * TICKS_PER_DAY, HUSH = 40 * TICKS_PER_DAY;

export type Reason = 'voisines' | 'egales' | 'mine' | 'couronne' | 'faveur' | 'memoire' | 'dieux' | 'marche';
/** Pourquoi elles se comparent : « Elles… ». */
export const REASON_WORDS: Record<Reason, string> = {
  voisines: 'on voit les toits de l’une depuis l’autre',
  egales: 'aucune des deux n’est vraiment la plus grande',
  mine: 'il leur faut la même mine',
  couronne: 'chacune veut être la première',
  faveur: 'elles veulent toutes les deux plaire à la même couronne',
  memoire: 'de vieux comptes ne sont pas réglés',
  dieux: 'on n’y prie pas de la même façon',
  marche: 'elles vendent les mêmes choses aux mêmes gens',
};

export type Deed = StuntId | 'guerre' | 'arbitre';
export const DEED_NAMES = (d: Deed): string => (d === 'guerre' ? 'La guerre' : d === 'arbitre' ? 'L’affaire portée devant la couronne' : STUNTS[d].name);
export interface RivalPage {
  what: Deed;
  tick: number;
  /** Qui a commencé, et qui l'a emporté (-1 : personne). */
  by: number;
  won: number;
}
export interface Rival {
  a: number;
  b: number;
  /** De 0 (on se salue) à 1 (on compte les lances). */
  heat: number;
  /** Depuis quand (-1 : personne ne s'en souvient). */
  since: number;
  why: Reason[];
  /** Combien de fois chacune l'a emporté. */
  score: [number, number];
  last: number;
  /** On les laisse souffler jusque-là. */
  until: number;
  /** La dernière noce, le dernier chariot : on s'en souvient quinze ans. */
  kind: number;
  /** Elles se battent depuis (-1 : non), et qui l'emporte (plus de 0 : a). */
  war: number;
  tally: number;
  trophy: Trophy | null;
  past: RivalPage[];
}
/** Une rivalité qui n'en est plus une. */
export interface Buried {
  a: number;
  b: number;
  tick: number;
  how: 'amies' | 'oubli' | 'couronne';
  years: number;
}
export const freshRivals = () => ({ list: [] as Rival[], ended: [] as Buried[], open: false, told: -1e9 });
export type Rivals = ReturnType<typeof freshRivals>;

const the = (t: Tribe) => `la tribu ${t.name}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const host = (p: People, t: Tribe) => Math.max(1, strength(p, t) + vassalHelp(p, t));
const bold = (p: People, t: Tribe) => 1 - will(p, t).caution;

/** Celle à qui l'on se compare. */
export const rivalOf = (p: People, t: Tribe): Rival | undefined => p.rivals.list.find((r) => r.a === t.id || r.b === t.id);
export const between = (p: People, A: Tribe, B: Tribe): Rival | undefined => p.rivals.list.find((r) => (r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id));
/** Être regardée fait travailler : ce que l'on bâtit et ce que l'on cherche va un peu plus vite. */
export function spur(p: People, t: Tribe): number {
  for (const r of p.rivals.list) if (r.a === t.id || r.b === t.id) return 1 + 0.12 * Math.min(0.8, r.heat);
  return 1;
}
/** Ce que la rivalité fait à l'humeur entre deux peuples. */
export function sour(p: People, A: Tribe, B: Tribe): number {
  for (const r of p.rivals.list) if ((r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id)) return r.heat;
  return 0;
}

/** Ce qui les pousse à se comparer, du plus fort au plus faible. */
export function reasonsOf(p: People, A: Tribe, B: Tribe, W: number): [Reason, number][] {
  const age = Math.min(A.age, B.age), reach = Math.min(28, 13 + (age - FROM_AGE)), part = Math.min(A.population, B.population) / Math.max(1, A.population, B.population);
  const ore = p.lodes.list.some((v) => v.left > 0.15 * v.full && ((v.owner === A.id && v.known.includes(B.id) && hunger(B, v.kind) > 0.25) || (v.owner === B.id && v.known.includes(A.id) && hunger(A, v.kind) > 0.25)));
  const f = mainFaith(A), g = mainFaith(B);
  return ([
    ['voisines', 0.42 * clamp(1.15 - wayTo(p, A, B, W) / reach)],
    ['egales', 0.3 * clamp((part - 0.35) / 0.5)],
    ['mine', ore ? 0.18 : 0],
    ['couronne', chases(p, A, B) ? 0.16 : 0],
    ['faveur', sameRealm(p, A, B) ? 0.12 : 0],
    ['memoire', 0.2 * Math.min(1.2, balance(A, B).grief + balance(B, A).grief)],
    ['dieux', f >= 0 && g >= 0 && f !== g ? (age <= 11 ? 0.12 : 0.04) : 0],
    ['marche', age >= 6 && roadBetween(A, B) >= 0.3 ? 0.08 : 0],
  ] as [Reason, number][]).sort((x, y) => y[1] - x[1]);
}
/** Un ennemi commun. */
const foes = (p: People, A: Tribe, B: Tribe): boolean => A.atWar.some((id) => id !== B.id && p.tribes[id].population > 0 && atWar(B, p.tribes[id]));
/** Et ce qui les calme. */
function balm(p: People, A: Tribe, B: Tribe, r: Rival | null, tick: number): number {
  return (foes(p, A, B) ? 0.35 : 0) + (allied(A, B) ? 0.12 : 0) + (heeds(p, A, 'apaiser') || heeds(p, B, 'apaiser') ? 0.35 : 0) + (r && tick < r.until ? 0.2 : 0) + (r && tick - r.kind < 15 * YEAR ? 0.14 : 0);
}

/** Peuvent-elles seulement se comparer ? Ni un maître et sa servante, ni une mère et son enfant, ni deux mondes qui ne se voient pas. */
function comparable(p: People, A: Tribe, B: Tribe): boolean {
  const ok = (t: Tribe) => t.population >= FOLK && t.age >= FROM_AGE && isVillage(t) && t.cradle < 0 && leaderOf(p, t) >= 0;
  return ok(A) && ok(B) && A.relations[B.id] !== undefined && Math.max(A.population, B.population) <= MATCH * Math.min(A.population, B.population) && !above(p, A, B) && !above(p, B, A) && !rivalry(p, A, B);
}
/** A commande-t-elle à B, de près ou de loin ? */
function above(p: People, A: Tribe, B: Tribe): boolean {
  let t = B;
  for (let k = 0; k < 12 && t.overlord >= 0; k++) if ((t = p.tribes[t.overlord]) === A) return true;
  return false;
}

export function dailyRivals(p: People, W: number, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const R = p.rivals;
  for (const r of R.list) {
    const A = p.tribes[r.a], B = p.tribes[r.b];
    if (atWar(A, B)) {
      if (r.war < 0) r.war = tick;
      r.tally = A.tally[B.id] ?? 0;
    } else if (r.war >= 0) quiet(r, rng, tick);
  }
  if (day % 30 !== 23) return;
  R.list = R.list.filter((r) => !over(p, r, chronicle, tick));
  meet(p, W, rng, chronicle, tick);
  for (const r of R.list) month(p, r, W, rng, chronicle, tick);
}

// --- Elles se remarquent ---

function meet(p: People, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const R = p.rivals, first = !R.open, pairs: { A: Tribe; B: Tribe; v: number; why: Reason[] }[] = [];
  R.open = true;
  const free = p.tribes.filter((t) => t.population >= FOLK && t.age >= FROM_AGE && !rivalOf(p, t) && isVillage(t));
  for (const A of free) for (const B of free) {
    if (A.id >= B.id || !comparable(p, A, B) || atWar(A, B) || R.ended.some((e) => tick - e.tick < 20 * YEAR && ((e.a === A.id && e.b === B.id) || (e.a === B.id && e.b === A.id)))) continue;
    const list = reasonsOf(p, A, B, W);
    if (list.every(([k, v]) => k !== 'voisines' || v < 0.06)) continue;
    const v = list.reduce((s, [, x]) => s + x, 0) + 0.12 * (bold(p, A) + bold(p, B) - 1) - balm(p, A, B, null, tick);
    if (v >= BIRTH) pairs.push({ A, B, v, why: list.filter(([, x]) => x > 0.05).slice(0, 3).map(([k]) => k) });
  }
  // Deux hameaux se détestent aussi bien que deux capitales, mais les capitales passent devant.
  const size = (o: { A: Tribe; B: Tribe }) => 0.35 * Math.min(1, Math.min(o.A.population, o.B.population) / 350), most = clamp(Math.round(p.tribes.filter((t) => t.population >= FOLK && isVillage(t)).length / 4), 2, 8);
  pairs.sort((x, y) => y.v + size(y) - x.v - size(x));
  // Une planète d'avant ouvre son livre avec ce que tout le monde y savait déjà.
  if (first) {
    for (const { A, B, why } of pairs) if (R.list.length < Math.min(5, most) && !rivalOf(p, A) && !rivalOf(p, B)) R.list.push(begin(A, B, why, 0.3, -1, tick));
    return;
  }
  const best = pairs[0];
  if (!best || R.list.length >= most || tick - R.told < HUSH || !rng.chance(0.1 + 0.4 * (best.v - BIRTH))) return;
  const { A, B, why } = best;
  R.list.push(begin(A, B, why, 0.2, tick, tick));
  R.told = tick;
  const lord = why.includes('faveur') ? topOf(p, A) : null, [G, S] = A.population >= B.population ? [A, B] : [B, A], more = G.population - S.population;
  chronicle.add(tick, lord && lord !== A && lord !== B && p.concert.told['rivales-nees'] % 2 ? anew(p, 'rivales-cour', [
    `À la table de ${the(lord)}, on a servi ${the(A)} avant ${the(B)}. D’une assiette. Depuis ce soir-là, les deux villes sont rivales.`,
    `${cap(the(lord))} félicite ${the(A)} pour sa récolte, et oublie ${the(B)}, qui avait envoyé deux sacs de plus. On les a recomptés toute la nuit. Voilà deux rivales.`,
  ]) : bygone(A) && bygone(B) ? anew(p, 'rivales-nees', [
    `On a imprimé la liste des plus grandes villes. ${cap(the(G))} est une ligne au-dessus de ${the(S)}, à cause ${more > 1 ? `de ${more} habitants` : 'd’un seul habitant'} et d’un hospice. Les voilà rivales, et pour longtemps.`,
    `Un voyageur demande dans le train si ${the(A)} et ${the(B)}, c’est la même chose. Tout le wagon lui répond, en même temps, et pas du tout la même chose. Il descend entre deux villes rivales.`,
    `${cap(the(A))} éclaire sa grande rue. ${cap(the(B))} éclaire la sienne, et la petite. On rallume la première, plus fort. Les deux villes sont rivales, et l’on dort mal des deux côtés.`,
  ]) : anew(p, 'rivales-nees', [
    `Au marché, un enfant demande qui est la plus grande, de ${the(A)} ou de ${the(B)}. Les conversations s’arrêtent. On lui donne une galette, et l’on ne répond pas. Les voilà rivales.`,
    `On demandait son chemin chez ${the(A)}. « Par là, c’est chez ${the(B)}. Vous n’y trouverez rien. » C’est la première fois qu’on le dit sans sourire. Les voilà rivales.`,
    `${cap(the(A))} a compté ses toits. ${cap(the(B))} l’a su, et a compté les siens. Puis chacune est allée recompter ceux de l’autre, la nuit. C’est ainsi que l’on devient rivales.`,
    `Chez ${the(B)}, on appelle maintenant « ${A.name} » la pluie qui tombe le jour des foins. Chez ${the(A)}, on a donné le nom de ${B.name} à un âne. Elles sont rivales.`,
  ]), A.id);
}
const begin = (A: Tribe, B: Tribe, why: Reason[], heat: number, since: number, tick: number): Rival => ({ a: A.id, b: B.id, heat, since, why, score: [0, 0], last: tick, until: -1, kind: -1e9, war: -1, tally: 0, trophy: null, past: [] });

// --- Un mois de plus ---

function month(p: People, r: Rival, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const A = p.tribes[r.a], B = p.tribes[r.b], list = reasonsOf(p, A, B, W);
  r.why = list.filter(([, v]) => v > 0.05).slice(0, 3).map(([k]) => k);
  // L'humeur va vers ce que la vie en commande ; les affaires, elles, la poussent plus loin.
  const calls = comparable(p, A, B) ? list.reduce((s, [, v]) => s + v, 0) + 0.3 * (bold(p, A) + bold(p, B) - 1) - balm(p, A, B, r, tick) - 0.1 : 0;
  r.heat = clamp(r.heat + (clamp(calls) - r.heat) * 0.015);
  if (r.war >= 0 || tick < r.until) return;
  if (r.heat > 0.5 && allied(A, B) && !foes(p, A, B)) {
    A.allies = A.allies.filter((id) => id !== B.id);
    B.allies = B.allies.filter((id) => id !== A.id);
    const key = `alliance ${r.a}-${r.b}`, before = p.concert.told[key] ?? -1e9;
    p.concert.told[key] = tick;
    if (tick - before > 15 * YEAR) chronicle.add(tick, anew(p, 'rivales-alliance', [
      `On relit l’alliance de ${the(A)} et de ${the(B)} à voix haute, comme tous les ans. À chaque phrase, quelqu’un tousse. On la replie, et l’on ne sait plus qui l’a gardée. Il ne reste que deux rivales.`,
      `${cap(the(A))} et ${the(B)} étaient alliées. Personne n’a rien rompu : on a cessé de s’inviter, puis de répondre, puis de faire semblant d’avoir perdu la lettre. Les rivales n’ont plus d’excuse.`,
    ]), A.id);
  }
  if (r.heat >= BOIL && rng.chance(0.2) && boil(p, r, W, chronicle, tick, rng)) return;
  if (tick - r.last < APART || tick - p.rivals.told < HUSH || A.besieged >= 0 || B.besieged >= 0 || !rng.chance(0.08 + 0.16 * r.heat)) return;
  incident(p, r, W, rng, chronicle, tick);
}

function incident(p: People, r: Rival, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const A = p.tribes[r.a], B = p.tribes[r.b], recent = r.past.slice(-3).map((o) => o.what), lately = r.past.at(-1);
  const list: { id: StuntId; X: Tribe; Y: Tribe; w: number }[] = [];
  for (const [X, Y] of [[A, B], [B, A]]) {
    const age = Math.min(X.age, Y.age), sting = lately && lately.won === Y.id ? 1.8 : 1;
    for (const id of STUNT_IDS) {
      const d = STUNTS[id];
      if (age < d.ages[0] || age > d.ages[1] || r.heat < d.heat[0] || r.heat > d.heat[1] || recent.includes(id)) continue;
      list.push({ id, X, Y, w: d.weight * (d.stir > 0 ? sting * (0.4 + bold(p, X)) : 1) });
    }
  }
  // On prend la première idée ; si rien ne s'y prête, la suivante.
  for (let n = 0; n < 7 && list.length; n++) {
    let u = rng.next() * list.reduce((s, o) => s + o.w, 0);
    const k = Math.max(0, list.findIndex((o) => (u -= o.w) <= 0)), { id, X, Y } = list.splice(k, 1)[0];
    const out = STUNTS[id].act({ p, A: X, B: Y, W, heat: r.heat, trophy: r.trophy, tick, rng });
    if (!out) continue;
    const { stir } = STUNTS[id];
    // Plus on est fâché, plus il en faut pour l'être davantage.
    r.heat = clamp(r.heat + (stir > 0 ? stir * (1 - 0.5 * r.heat) : stir));
    r.last = p.rivals.told = tick;
    if (out.trophy !== undefined) r.trophy = out.trophy;
    if (stir < -0.1) {
      r.kind = tick;
      remember(Y, X, 'bonte', 0.5, id === 'secours' ? 'ils sont venus le jour où tout allait mal' : 'nos familles sont mêlées', tick, 1);
      remember(X, Y, 'bonte', 0.25, 'nous leur avons ouvert la porte', tick, 1);
    }
    if (out.grief) remember(Y, X, 'rivale', -0.12, out.grief, tick, 0.8);
    note(r, { what: id, tick, by: X.id, won: out.won });
    chronicle.add(tick, anew(p, `rivales-${id}${out.ways.length}`, out.ways), X.id);
    return;
  }
}
function note(r: Rival, page: RivalPage): void {
  if (page.won === r.a) r.score[0]++;
  if (page.won === r.b) r.score[1]++;
  r.past.push(page);
  r.past.splice(0, r.past.length - 12);
}

// --- Quand cela déborde ---

/** Vrai si quelque chose s'est décidé. */
function boil(p: People, r: Rival, W: number, chronicle: Chronicle, tick: number, rng: Rng): boolean {
  const A = p.tribes[r.a], B = p.tribes[r.b];
  if (A.atWar.length || B.atWar.length || A.pest || B.pest) return false;
  if (sameRealm(p, A, B)) return judge(p, r, topOf(p, A), W, chronicle, tick, rng), true;
  // Une vassale ne part pas en guerre sans sa suzeraine.
  if (A.overlord >= 0 || B.overlord >= 0 || guardian(p, A) || guardian(p, B)) return false;
  const odds = host(p, A) / host(p, B), [X, Y, o] = odds * (0.6 + bold(p, A)) >= (1 / odds) * (0.6 + bold(p, B)) ? [A, B, odds] : [B, A, 1 / odds], chief = leaderOf(p, X);
  if (chief < 0 || o < 0.75 + 0.45 * will(p, X).caution || tick < (X.truce[Y.id] ?? -1e9)) return false;
  const k = p.lodes.list.findIndex((v) => v.owner === Y.id && v.left > 0.15 * v.full && v.known.includes(X.id) && hunger(X, v.kind) > 0.2), last = [...r.past].reverse().find((q) => q.by === Y.id && q.won === Y.id);
  if (k >= 0) X.veins.aim[Y.id] = k;
  X.allies = X.allies.filter((id) => id !== Y.id);
  Y.allies = Y.allies.filter((id) => id !== X.id);
  r.war = tick;
  r.heat = 1;
  const why = [last ? STRAW[last.what] ?? 'il y a eu l’affaire de trop' : 'il y a eu l’affaire de trop', ...(k >= 0 ? [`${p.lodes.list[k].name} n’est pas du bon côté de la borne`] : []), 'on ne supporte plus de voir leurs toits'];
  declareWar(p, X, Y, chief, why, p.tribes.filter((t) => t.population > 0), chronicle, tick, '', k >= 0 ? 'gisement' : X.population > 0.8 * X.capacity ? 'terres' : 'tribut');
  return true;
}
/** La goutte d'eau, dans la phrase de la guerre. */
const STRAW: Partial<Record<Deed, string>> = {
  borne: 'la borne a encore marché', cloche: 'ils n’ont jamais rendu ce qu’ils ont volé', debauche: 'ils nous prennent nos artisans un par un', octroi: 'ils nous font payer le chemin',
  grange: 'ils ont brûlé une grange', lampes: 'ils ont éteint nos lampes', clocher: 'leur toit nous fait de l’ombre', plans: 'ils ont copié jusqu’aux erreurs de nos plans', gazette: 'ils ont ri, et c’est imprimé', champion: 'ils ont gagné, et ils le chantent',
};

/** Sous une même couronne, on ne se bat pas : on va se plaindre, tous les deux à la fois. */
function judge(p: People, r: Rival, L: Tribe, W: number, chronicle: Chronicle, tick: number, rng: Rng): void {
  const A = p.tribes[r.a], B = p.tribes[r.b], fair = will(p, L).generosity;
  // Qui a le plus pris rend ; mais une couronne a ses préférées.
  const debt = 0.15 * (r.score[0] - r.score[1]) + (1 - fair) * ((B.relations[L.id] ?? 0) - (A.relations[L.id] ?? 0)) + 0.3 * (rng.next() - 0.5), [W1, L1] = debt >= 0 ? [B, A] : [A, B];
  const coins = 0.08 * L1.silver, land = cedeLand(p, W1, L1, 0.04, W);
  L1.silver -= coins;
  W1.silver += coins;
  if (r.trophy) r.trophy = null;
  r.heat = 0.45;
  r.until = tick + (2 + rng.int(3)) * YEAR;
  r.last = p.rivals.told = tick;
  L1.strain = Math.min(1, L1.strain + 0.08);
  shake(L1, 0.05);
  note(r, { what: 'arbitre', tick, by: W1.id, won: W1.id });
  const field = land ? 'un pré, une amende' : 'une amende';
  chronicle.add(tick, anew(p, 'rivales-juge', [
    `${cap(the(A))} et ${the(B)} arrivent le même matin chez ${the(L)}, chacune avec ses témoins, ses œufs cassés et sa version. On écoute trois jours. ${cap(the(L1))} paiera ${field}, et les deux rivales rentrent par deux chemins différents.`,
    `« Encore elles », dit-on chez ${the(L)}. On coupe la poire en deux, et la plus petite moitié est pour ${the(L1)}, qui doit aussi ${field}. ${cap(the(W1))} chante tout le long du retour. Sa rivale prend des notes.`,
    `${cap(the(L))} fait construire une salle exprès pour les plaintes de ${the(A)} et de ${the(B)}, avec deux portes. Aujourd’hui, c’est ${the(L1)} qui sort par la petite : ${field}. Les rivales ont promis d’être sages. Les greffiers ont noté la date.`,
  ]), L.id);
}

/** Les armes se sont tues : on compte, et l'on souffle. */
function quiet(r: Rival, rng: Rng, tick: number): void {
  const clear = Math.abs(r.tally) >= 0.6, won = !clear ? -1 : r.tally > 0 ? r.a : r.b;
  note(r, { what: 'guerre', tick, by: r.a, won });
  r.war = -1;
  r.tally = 0;
  r.heat = 0.4;
  r.last = tick;
  r.until = tick + (4 + rng.int(4)) * YEAR;
}

// --- Et comment cela finit ---

/** Vrai si ce n'est plus une rivalité. */
function over(p: People, r: Rival, chronicle: Chronicle, tick: number): boolean {
  const A = p.tribes[r.a], B = p.tribes[r.b], R = p.rivals, years = r.since < 0 ? -1 : Math.floor((tick - r.since) / YEAR);
  const bury = (how: Buried['how']) => (R.ended.push({ a: r.a, b: r.b, tick, how, years }), R.ended.splice(0, R.ended.length - 40), true);
  if (A.population <= 0 || B.population <= 0) return true;
  const grand = rivalry(p, A, B);
  // Devenues grandes toutes les deux, elles se détestent maintenant avec des ambassadeurs (voir concert.ts).
  if (grand) return (grand.heat = Math.max(grand.heat, Math.min(0.6, r.heat))), true;
  if (r.war >= 0) return false;
  if (above(p, A, B) || above(p, B, A)) return bury('couronne');
  if (r.heat > GONE) return false;
  const warm = tick - r.kind < 25 * YEAR || r.past.some((q) => q.what === 'guerre');
  if (!warm || tick - R.told < HUSH / 4) return bury('oubli');
  R.told = tick;
  for (const [X, Y] of [[A, B], [B, A]]) remember(X, Y, 'reconciliation', 0.5, 'nous avons été rivales, et c’est fini', tick, 1);
  if (r.trophy) r.trophy = null;
  chronicle.add(tick, anew(p, 'rivales-amies', bygone(A) && bygone(B) ? [
    `On inaugure un pont, une école, on ne sait plus bien. Les maires de ${the(A)} et de ${the(B)} tiennent les mêmes ciseaux. Les anciennes rivales n’ont plus rien à se reprocher, et cela leur manque déjà un peu.`,
    `${cap(the(A))} et ${the(B)} signent un jumelage. Quelqu’un fait remarquer qu’elles se voient depuis toujours par la fenêtre. Les anciennes rivales font semblant de se découvrir.`,
  ] : [
    `On a retrouvé la vraie place de la borne. Personne ne se souvient de qui avait commencé. ${cap(the(A))} et ${the(B)} mangent assises dessus, et ne sont plus rivales.`,
    `Une vieille de ${the(A)} raconte les histoires de ${the(B)} : la cloche, la foire, le tabouret. Dans la salle, des gens de ${the(B)} rient plus fort que les autres. On n’est plus rivales, quand on rit des mêmes choses.`,
  ]), A.id);
  return bury('amies');
}

// --- Ce que l'on en montre ---

export interface RivalView {
  a: number;
  b: number;
  heat: number;
  mood: string;
  why: Reason[];
  since: number;
  score: [number, number];
  war: number;
  trophy: Trophy | null;
  past: RivalPage[];
}
export interface RivalsView {
  list: RivalView[];
  ended: Buried[];
}
/** « On se compare »… */
export const rivalMood = (heat: number): string => (heat < 0.25 ? 'On se compare' : heat < 0.45 ? 'On se taquine' : heat < 0.65 ? 'On se joue des tours' : heat < BOIL ? 'On ne se pardonne plus rien' : 'On compte les lances');
export const rivalsView = (p: People): RivalsView => ({
  list: p.rivals.list.map((r) => ({ a: r.a, b: r.b, heat: r.heat, mood: r.war >= 0 ? 'En guerre' : rivalMood(r.heat), why: r.why, since: r.since, score: r.score, war: r.war, trophy: r.trophy, past: r.past })),
  ended: p.rivals.ended,
});
