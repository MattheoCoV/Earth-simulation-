import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { named } from '../events/nations';
import { anew, troops } from '../events/news';
import { powersOf } from '../modern/concert';
import { bygone } from '../modern/state';
import { PLAIN, supplyOf } from '../veins/state';
import { isVillage } from './cohesion';
import { allied, atWar, balance, declareWar, remember, startWar, strength } from './diplomacy';
import { breakWord, holdsHostage } from './pacts';
import { will } from './polity';
import { ambition, canRule, followers, free, guardian, sameRealm, vassalHelp, vassalsOf } from './realm';
import { wayTo } from './seafaring';
import { heeds } from './wishes';

/**
 * Les visées : ce que veulent ceux qui commandent, et qu'ils préparent sans le dire.
 *
 * Une région finit toujours par obéir à une seule ville, et la paix qui suit dure trop. Dans les livres, elle ne dure jamais : le duc le plus
 * fidèle a un fils, un château, et une bonne mémoire des humiliations.
 *
 * Lois du monde :
 * - **la couronne** : un seigneur assez fort, assez ambitieux, trouve un jour qu'il n'a pas besoin de roi. Que les deux peuples n'en fassent
 *   plus qu'un n'y change rien : ce n'est pas le peuple qui se fâche, c'est lui ;
 * - **la conquête** : une ville libre regarde une voisine, sa mine, son port, ou celle qui lui a repris sa parole il y a vingt ans ;
 * - cela se prépare pendant des années. On forge, on compte, on cherche des amis. Plus on est nombreux, plus on est fort, et plus on parle ;
 * - on ne se lève que si l'on peut gagner. Beaucoup de couronnes ne sortent jamais du tiroir.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** On n'y repense pas tout de suite. */
const REST = 12 * YEAR;
/** Au-delà, l'occasion est passée. */
const STALE = 7 * YEAR;
/** Jusqu'où l'on convoite, à pied, puis avec des navires. */
const LAND = 26, SEA = 60;

export type DesignKind = 'couronne' | 'conquête';
export interface Design {
  kind: DesignKind;
  /** À qui l'on veut prendre sa couronne, ou sa ville. */
  of: number;
  since: number;
  /** Où en sont les préparatifs, 0..1. */
  ready: number;
  /** Ceux qui se lèveront le même jour. */
  with: number[];
  /** Le jour où l'on s'est levé (-1 : on prépare encore). */
  war: number;
  /** Le gisement que l'on veut (-1 : aucun), et si l'on vient reprendre une ancienne vassale. */
  vein: number;
  back: boolean;
}
export const freshDesigns = () => ({ design: null as Design | null, designedAt: -1e9 });

const him = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const the = (t: Tribe) => `la tribu ${t.name}`;
const host = (p: People, t: Tribe) => strength(p, t) + vassalHelp(p, t);
/** Quand L est occupée ailleurs, malade ou gouvernée pour un enfant, on y pense davantage. */
const weak = (L: Tribe) => (L.atWar.length ? 0.5 : 0) + (L.minor >= 0 ? 0.3 : 0) + (L.pest ? 0.3 : 0) + 0.4 * L.crisis;

/** Ce qu'il resterait à L si V et ses amis se levaient. */
function left(p: People, L: Tribe, gone: Tribe[]): number {
  return Math.max(1, host(p, L) - gone.reduce((s, v) => s + (v.overlord === L.id && v.strain < 0.5 ? followers(v) * (strength(p, v) + 0.6 * vassalHelp(p, v)) : 0), 0));
}

/** À quel point ce seigneur veut sa propre couronne (0,5 : il commence à y penser vraiment). */
export function crownWish(p: People, V: Tribe, L: Tribe): number {
  const c = leaderOf(p, V);
  if (c < 0) return 0;
  return 0.5 * ambition(p, c) + 0.5 * Math.min(1, (1.6 * host(p, V)) / left(p, L, [V])) + 0.25 * V.strain + 0.2 * weak(L) - 0.35 * V.kin - (holdsHostage(L, V) ? 0.2 : 0) - (V.franchise ? 0.15 : 0);
}

/** Une fois par mois, pour chacun. */
export function dailyDesigns(p: People, W: number, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if ((day + t.id * 11) % 30) continue;
    if (t.population <= 0 || !isVillage(t) || leaderOf(p, t) < 0) {
      t.design = null;
      continue;
    }
    if (!t.design) consider(p, t, W, rng, chronicle, tick);
    else if (t.design.war >= 0) resolve(p, t, t.design, chronicle, tick);
    else prepare(p, t, t.design, rng, chronicle, tick);
  }
}

function drop(t: Tribe, tick: number): void {
  t.design = null;
  t.designedAt = tick;
}

// --- L'idée ---

function consider(p: People, t: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.population < 80 || t.age < 4 || t.atWar.length || t.besieged >= 0 || tick - t.designedAt < REST || heeds(p, t, 'apaiser')) return;
  const c = leaderOf(p, t);
  if (t.overlord >= 0) {
    const L = p.tribes[t.overlord], wish = crownWish(p, t, L);
    if (guardian(p, t) || tick - t.bondSince < 3 * YEAR || host(p, t) < 0.15 * left(p, L, [t]) || wish < 0.5 || !rng.chance(0.25 * (wish - 0.45))) return;
    t.design = { kind: 'couronne', of: L.id, since: tick, ready: 0, with: [], war: -1, vein: -1, back: false };
    chronicle.add(tick, bygone(t)
      ? anew(p, 'visee-moderne', [
        `Au grand conseil, ${the(t)} a quatre voix sur quarante et paie le tiers de l’impôt. ${p.names[c]} fait le calcul à voix haute devant ceux de ${the(L)}. Personne ne rit.`,
        `Un journal imprime une carte où ${the(t)} et ${the(L)} n’ont plus la même couleur. Le rédacteur s’excuse d’une erreur, et réimprime la même. ${p.names[c]} en commande cent.`,
      ])
      : anew(p, 'visee-couronne', [
        `${p.names[c]}, qui tient ${the(t)} pour ${the(L)}, se fait faire une chaise. Elle a des bras, un dossier, et presque la forme d’un trône.`,
        `Au banquet de ${the(L)}, on a placé ${p.names[c]} près de la porte, dans le courant d’air. ${him(p, c, 'Il', 'Elle')} sourit toute la soirée, et compte les lances en sortant.`,
        `Le graveur a fini le nouveau sceau de ${the(t)}. « Il manque le nom de ${the(L)} », dit-il. ${p.names[c]} répond qu’il n’y avait pas la place.`,
      ]), t.id);
    return;
  }
  if (!canRule(t) || t.population < 120) return;
  const best = prey(p, t, W, tick);
  if (!best || best.wish < 0.5 || !rng.chance(0.25 * (best.wish - 0.45))) return;
  const B = best.B;
  t.design = { kind: 'conquête', of: B.id, since: tick, ready: 0, with: [], war: -1, vein: best.vein, back: best.back };
  chronicle.add(tick, anew(p, 'visee-conquete', [
    `Dans la grande salle, ${the(t)} a changé la carte au mur. Celle-ci s’arrête un peu plus loin : ${the(B)} est dessus, et personne ne l’a prévenue.`,
    `${p.names[c]} demande combien de jours il faut pour aller jusqu’à ${the(B)}. On lui répond. « Et avec des chariots ? » On comprend, et l’on ne dort pas très bien.`,
    `Des marchands de ${the(t)} rentrent de chez ${the(B)} avec peu de marchandises et beaucoup de chiffres : la hauteur du mur, la largeur de la porte, l’heure où on la ferme.`,
  ]), t.id);
}

/** Qui vaudrait la peine d'être pris : une ancienne vassale, une mine, un port, une voisine qui grandit. */
function prey(p: People, t: Tribe, W: number, tick: number): { B: Tribe; wish: number; vein: number; back: boolean } | null {
  const soul = will(p, t), bold = 1 - soul.caution, greed = 1 - soul.generosity, own = host(p, t), reach = t.ships >= 3 ? SEA : LAND, great = powersOf(p);
  const crowd = Math.max(0, Math.min(1, (t.population / Math.max(1, t.capacity) - 0.6) * 1.5));
  let best: { B: Tribe; wish: number; vein: number; back: boolean } | null = null;
  for (const B of p.tribes) {
    if (B === t || B.population < 40 || B.overlord >= 0 || !isVillage(B) || t.relations[B.id] === undefined || sameRealm(p, t, B) || tick < (t.truce[B.id] ?? -1e9)) continue;
    // Entre grandes puissances, on a des ambassades, des crises et des pactes (voir concert.ts).
    if ((great.includes(t) && great.includes(B)) || wayTo(p, t, B, W) > reach) continue;
    const ratio = own / Math.max(1, host(p, B) + B.allies.reduce((s, id) => s + (id !== t.id && p.tribes[id].population > 0 ? 0.4 * strength(p, p.tribes[id]) : 0), 0));
    if (ratio < 0.7) continue;
    const back = B.felon === t.id && tick - B.felonAt < 60 * YEAR, { grief, good } = balance(t, B);
    const vein = p.lodes.list.findIndex((v) => v.owner === B.id && v.left > 0.2 * v.full && v.known.includes(t.id) && supplyOf(t, v.kind) < PLAIN);
    const wish = 0.25 * bold + 0.2 * greed + 0.25 * crowd + 0.25 * Math.min(1, B.population / t.population) + (back ? 0.3 : 0) + (vein >= 0 ? 0.2 : 0) + (B.harbour >= 0 && t.harbour < 0 ? 0.12 : 0) + 0.2 * Math.min(1, grief)
      - 0.45 * Math.min(1, good) - (allied(t, B) ? 0.3 : 0) - (holdsHostage(B, t) ? 0.3 : 0) - soul.caution * Math.max(0, 1.2 - ratio);
    if (!best || wish > best.wish) best = { B, wish, vein, back };
  }
  return best;
}

// --- Les préparatifs ---

function prepare(p: People, t: Tribe, d: Design, rng: Rng, chronicle: Chronicle, tick: number): void {
  const T = p.tribes[d.of], c = leaderOf(p, t);
  // La vie a décidé avant lui : un autre maître, une guerre, une ville qui n'est plus là.
  if (T.population <= 0 || heeds(p, t, 'apaiser') || (d.kind === 'couronne' ? t.overlord !== T.id || !!guardian(p, t) : t.overlord >= 0 || T.overlord >= 0 || sameRealm(p, t, T))) return drop(t, tick);
  if (atWar(t, T)) return void ((d.war = tick), t.aims[T.id] !== undefined && d.kind === 'couronne' && (t.aims[T.id] = 'couronne'));
  if (t.atWar.length || t.besieged >= 0 || t.pest) return;
  if (tick - d.since > STALE) {
    chronicle.add(tick, anew(p, 'visee-oubliee', [
      `${cap(the(t))} avait tout préparé contre ${the(T)} : des lances, des amis, une date. La date est passée. ${p.names[c]} dit que l’on verra au printemps.`,
      `On retrouve chez ${the(t)} un plan plié en huit, avec ${the(T)} au milieu et des flèches tout autour. Il sert depuis longtemps à caler une table.`,
    ]), t.id);
    return drop(t, tick);
  }
  const drive = ambition(p, c);
  d.ready = Math.min(1, d.ready + (0.025 + 0.03 * drive) * (heeds(p, t, 'armer') ? 1.6 : 1));
  // On forge, et cela se paie en grain.
  const forged = Math.min(0.004 * t.population, t.grain / 40);
  t.arms += forged;
  t.grain -= 10 * forged;
  // Une voisine qui a des yeux refait son mur.
  if (d.kind === 'conquête') T.arms += 0.002 * T.population;
  else {
    d.with = d.with.filter((id) => p.tribes[id].population > 0 && p.tribes[id].overlord === T.id);
    if (d.with.length < 3 && rng.chance(0.3) && !recruit(p, t, T, d, chronicle, tick)) return;
    // Plus on est nombreux, plus on parle.
    if (tick - d.since > YEAR && rng.chance(0.012 * (1 + d.with.length))) return discovered(p, t, T, d, chronicle, tick);
  }
  if (d.ready < 1 || !rng.chance(0.4)) return;
  const careful = will(p, t).caution;
  if (d.kind === 'couronne') {
    const men = [t, ...d.with.map((id) => p.tribes[id])], odds = men.reduce((s, v) => s + (v === t ? 1 : 0.8) * host(p, v), 0) / (left(p, T, men) * (1 - 0.35 * Math.min(1, weak(T))));
    if (odds >= 0.45 + 0.4 * careful) rise(p, t, T, d, odds, chronicle, tick, false);
    return;
  }
  const odds = host(p, t) / Math.max(1, host(p, T));
  if (odds < 0.85 + 0.45 * careful) return;
  if (d.vein >= 0 && p.lodes.list[d.vein]?.owner === T.id) t.veins.aim[T.id] = d.vein;
  else d.vein = -1;
  d.war = tick;
  declareWar(p, t, T, c, [d.back ? 'elle a repris sa parole un jour, et l’on ne l’a jamais oublié' : d.vein >= 0 ? `${p.lodes.list[d.vein].name} est du mauvais côté de la frontière` : 'il n’y a pas la place pour deux'], p.tribes.filter((x) => x.population > 0), chronicle, tick, '', d.back ? 'serment' : d.vein >= 0 ? 'gisement' : 'tribut');
}

/** Un autre seigneur entre dans l'affaire ; faux si celui à qui l'on en parle va tout raconter. */
function recruit(p: People, t: Tribe, L: Tribe, d: Design, chronicle: Chronicle, tick: number): boolean {
  const lean = (X: Tribe) => 0.5 * X.strain + 0.5 * ambition(p, leaderOf(p, X)) + 0.35 * (X.relations[t.id] ?? 0) - 0.4 * X.kin - (holdsHostage(L, X) ? 0.3 : 0);
  const X = vassalsOf(p, L).filter((o) => o !== t && !d.with.includes(o.id) && o.population >= 25 && isVillage(o) && leaderOf(p, o) >= 0 && !guardian(p, o)).sort((a, b) => host(p, b) * lean(b) - host(p, a) * lean(a))[0];
  if (!X) return true;
  if (lean(X) < 0.05 && tick - d.since > YEAR) return discovered(p, t, L, d, chronicle, tick), false;
  if (lean(X) < 0.32) return true;
  d.with.push(X.id);
  chronicle.add(tick, anew(p, 'visee-amis', [
    `On chasse beaucoup chez ${the(t)}, cet automne. ${cap(the(X))} est de toutes les parties, et personne ne rapporte de gibier.`,
    `Un pain arrive chez ${the(X)}, de la part de ${the(t)}. Dedans il y a une lettre, et dans la lettre une seule question.`,
    `${cap(the(t))} et ${the(X)} marient deux cousins que personne n’avait jamais vus ensemble. Tous les capitaines sont invités.`,
  ]), t.id);
  return true;
}

/** Quelqu'un a parlé : on s'arrange, ou l'on se lève trop tôt. */
function discovered(p: People, t: Tribe, L: Tribe, d: Design, chronicle: Chronicle, tick: number): void {
  const lord = will(p, L), c = leaderOf(p, t);
  if (lord.generosity + 0.5 * lord.caution > 0.75) {
    t.tribute *= 0.5;
    t.strain *= 0.5;
    remember(t, L, 'pardon', 0.4, 'ils savaient tout, et ils nous ont invités à dîner', tick, 1);
    chronicle.add(tick, anew(p, 'visee-pardon', [
      `Quelqu’un a parlé. ${cap(the(L))} sait tout, et n’envoie pas de ${troops(L)} : un repas, trois jours de discussions, et la moitié du tribut en moins. ${p.names[c]} rentre chez ${the(t)} sans couronne, et de bonne humeur.`,
      `« Je l’ai fait agrandir, elle était un peu petite », dit-on à ${p.names[c]} en lui rendant la couronne trouvée chez ${the(t)}. ${cap(the(L))} rit, tout le monde rit, et l’on parle enfin du tribut.`,
    ]), L.id);
    return drop(t, tick);
  }
  const men = [t, ...d.with.map((id) => p.tribes[id])];
  rise(p, t, L, d, men.reduce((s, v) => s + host(p, v), 0) / left(p, L, men), chronicle, tick, true);
}

/** Le jour dit : plus de tribut, plus de serment. */
function rise(p: People, t: Tribe, L: Tribe, d: Design, odds: number, chronicle: Chronicle, tick: number, hurry: boolean): void {
  const c = leaderOf(p, t), cl = leaderOf(p, L), friends = d.with.map((id) => p.tribes[id]).filter((x) => x.population > 0 && x.overlord === L.id);
  const too = friends.length ? ` ${cap(named(friends))} ${friends.length > 1 ? 'font' : 'fait'} de même.` : '';
  breakWord(t, 0.2);
  for (const v of [t, ...friends]) {
    free(v);
    v.felon = L.id;
    v.felonAt = tick;
    remember(L, v, 'trahison', -0.6, 'ils ont rompu leur serment', tick, 1);
    if (v === t) continue;
    if (!allied(t, v)) (t.allies.push(v.id), v.allies.push(t.id));
  }
  d.war = tick;
  chronicle.add(tick, hurry ? anew(p, 'levee-trop-tot', [
    `Quelqu’un a parlé. Il faut se lever ce soir, prêts ou non : ${the(t)} reprend sa parole à ${the(L)}, et ${p.names[c]} met sa couronne de travers, dans le noir.${too}`,
    `Le messager de ${the(L)} demande si la rumeur est vraie. ${p.names[c]} le regarde un long moment, et répond que oui. ${cap(the(t))} reprend sa parole à ${the(L)}, avec un an d’avance.${too}`,
  ]) : bygone(t)
    ? anew(p, 'levee-moderne', [
      `À midi, ${t.age >= 13 ? 'la radio coupe la musique' : 'le crieur demande le silence'} chez ${the(t)}. ${p.names[c]} lit une page et demie : ${the(t)} reprend sa parole à ${the(L)}, et garde l’impôt.${too}`,
      `On vote debout, à mains levées, et l’on compte deux fois. ${cap(the(t))} reprend sa parole à ${the(L)}. Dans les bureaux, on décroche les portraits et l’on ne sait pas où les mettre.${too}`,
    ])
    : anew(p, 'levee', [
      `Le jour du tribut, ${the(t)} n’envoie rien, sauf un messager. ${p.names[c]} reprend sa parole à ${the(L)}, et porte maintenant sa propre couronne.${too}`,
      `${p.names[c]} retire l’anneau que son roi lui avait donné et le rend par messager. ${cap(the(t))} reprend sa parole à ${the(L)}, et l’on ferme les portes.${too}`,
      `« Il y a eu un roi, il y en a deux. » ${cap(the(t))} reprend sa parole à ${the(L)}, et l’on crie le nom de ${p.names[c]} sur le rempart.${too}`,
    ]), t.id);
  // Trop fort pour être puni : on fait semblant d'être d'accord.
  if (cl < 0 || L.atWar.length > 1 || odds > 1.5 + 0.8 * (1 - will(p, L).caution)) {
    chronicle.add(tick, anew(p, 'levee-admise', [
      `${cap(the(L))} compte ses ${troops(L)}, puis ceux de ${the(t)}, et répond que ce serment commençait à dater.`,
      `On attendait la guerre. ${cap(the(L))} envoie un cadeau à ${the(t)}, un peu trop beau, avec un mot un peu trop court.`,
    ]), L.id);
    return;
  }
  declareWar(p, L, t, cl, [`${p.names[c]} ${him(p, c, 'n’est roi', 'n’est reine')} de rien du tout`], p.tribes.filter((x) => x.population > 0), chronicle, tick, '', 'tribut');
  t.aims[L.id] = 'couronne';
  for (const v of friends) if (!atWar(v, L)) startWar(v, L, tick);
}

// --- La fin ---

function resolve(p: People, t: Tribe, d: Design, chronicle: Chronicle, tick: number): void {
  const T = p.tribes[d.of], c = leaderOf(p, t);
  if (T.population > 0 && atWar(t, T)) return;
  drop(t, tick);
  if (d.kind === 'conquête' || T.population <= 0) return;
  if (t.overlord < 0) {
    t.modern.freed = tick;
    p.prestige[c] += 1.5;
    chronicle.add(tick, anew(p, 'couronne-gagnee', [
      `${cap(the(t))} garde sa couronne, et ${the(T)} n’y peut plus rien. ${p.names[c]} est ${him(p, c, 'couronné', 'couronnée')} dehors, sous la pluie, parce que la salle est trop petite.`,
      `Il y a maintenant deux tables où il n’y en avait qu’une. ${cap(the(t))} garde sa couronne, et ${the(T)} apprend à dire « nos voisins ».`,
      `${cap(the(t))} garde sa couronne. À la frontière avec ${the(T)}, on plante une borne, puis un drapeau, puis quelqu’un pour surveiller le drapeau.`,
    ]), t.id);
  } else if (t.overlord === T.id) {
    chronicle.add(tick, anew(p, 'couronne-perdue', [
      `${p.names[c]} s’agenouille devant tout le monde. ${cap(the(t))} rend sa couronne à ${the(T)}, qui la fait fondre en cuillères et en offre une à chacun de ses seigneurs.`,
      `${cap(the(t))} rend sa couronne à ${the(T)}. On enlève les bras de la chaise. ${p.names[c]} s’y assoit quand même, le soir, quand il n’y a personne.`,
    ]), t.id);
  }
}

// --- Ce que l'on en montre ---

export interface DesignView {
  kind: DesignKind;
  of: number;
  ready: number;
  with: number[];
  since: number;
  /** On s'est levé, et l'on se bat pour cela. */
  war: boolean;
}
export const designView = (t: Tribe): DesignView | null => t.design && { kind: t.design.kind, of: t.design.of, ready: t.design.ready, with: t.design.with, since: t.design.since, war: t.design.war >= 0 };
