import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { BeliefKind } from './beliefs';
import { Status, isCaptive, isFree, release } from './bondage';
import { isVillage } from './cohesion';
import { atWar, avgHunger, remember } from './diplomacy';
import { markets } from './money';
import { shake, title, will } from './polity';
import { honor } from './prestige';
import { understanding } from './speech';
import { Job, countJob } from './trades';

/**
 * Des esprits du camp aux religions.
 *
 * Lois du monde :
 * - quand un esprit a une maison et des prêtres qui ne font que le servir, il devient le **dieu d'une cité**. Il suit ses marchands,
 *   ses colons et ses armées, et ceux qui obéissent à la cité finissent par le prier aussi ;
 * - un dieu que prient plusieurs peuples a un **sanctuaire**, où l'on vient de loin une fois par an. Pendant la fête, on pose les armes ;
 * - dans un pays qui sait écrire et qui souffre (la faim, la guerre, les captifs, la colère), quelqu'un finit par demander non pas
 *   « quel dieu nous protège ? » mais « comment faut-il vivre ? ». Cette **parole** n'appartient à aucune cité : elle se transmet d'une
 *   personne à l'autre, le long des routes, d'abord chez les plus malheureux, sans s'arrêter aux langues ni aux frontières.
 *   C'est ce qui s'est passé en Grèce, en Inde, en Perse, en Chine et en Judée à quelques siècles d'écart ;
 * - ceux qui gouvernent peuvent la faire leur, et gouverner autrement, ou la persécuter. Persécutée, elle part chez les voisins.
 */
export interface Faith {
  id: number;
  /** Le dieu d'une cité, ou la parole d'un sage. */
  form: 'dieu' | 'parole';
  /** Nom du dieu, ou de la personne qui a parlé. */
  name: string;
  /** L'esprit d'où vient ce dieu. */
  spirit: BeliefKind | '';
  /** Là où tout a commencé, et là où l'on vient en pèlerinage (-1 : nulle part encore). */
  from: number;
  shrine: number;
  born: number;
  /** Déjà raconté : la première fête où l'on a posé les armes, et la religion partagée par des peuples qui ne se comprennent pas. */
  truce: boolean;
  wide: boolean;
  /** Depuis quand on ne se bat plus toute l'année entre gens de cette foi (voir cloister.ts). */
  peace?: number;
  /** La foi dont celle-ci est l'autre moitié (voir reform.ts). */
  branch?: number;
}

const YEAR = 360 * TICKS_PER_DAY;
/** Part des gens qu'il faut pour que ce soit la religion du village. */
const MAIN = 0.35;
/** Un sanctuaire : au moins tant de villages qui prient le même dieu. */
const SHARED = 3;
/** On n'écoute pas un sage à chaque génération. */
const SILENCE = 40 * YEAR;

export function freshFaith() {
  return {
    /** Part des gens qui suivent chaque religion (0..1). */
    flock: {} as Record<number, number>,
    /** La religion de ceux qui gouvernent (-1 : chacun la sienne), et quand ils ont pris parti pour ou contre une parole. */
    creed: -1,
    judged: {} as Record<number, number>,
  };
}

/** La religion la plus suivie de cette tribu (-1 : aucune ne l'est assez). */
export function mainFaith(t: Tribe): number {
  let best = -1, top = MAIN;
  for (const k in t.flock) if (t.flock[k] >= top) (top = t.flock[k]), (best = Number(k));
  return best;
}
export const followers = (p: People, f: Faith) => p.tribes.filter((t) => t.population > 0 && mainFaith(t) === f.id);
/** Deux tribus qui prient le même dieu, ou suivent la même parole. */
export const sameFaith = (A: Tribe, B: Tribe) => mainFaith(A) >= 0 && mainFaith(A) === mainFaith(B);
/** Ceux qui gouvernent ont fait leur une parole de sagesse : ils jugent moins durement. */
export const isWise = (p: People, t: Tribe) => t.creed >= 0 && p.faiths[t.creed].form === 'parole';

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const at = (t: Tribe) => (t.city ? `à ${t.city}` : `dans la tribu ${t.name}`);
/** « Brolnou, le dieu de Brolgat », « la parole de Tolwan ». */
export const faithName = (f: Faith) => (f.form === 'dieu' ? `le dieu ${f.name}` : `la parole de ${f.name}`);
/** « prie le dieu Brolnou », « suit la parole de Tolwan ». */
export const follows = (f: Faith) => `${f.form === 'dieu' ? 'prie' : 'suit'} ${faithName(f)}`;

/** Une part de plus pour cette religion ; les autres reculent d'autant. */
export function convert(t: Tribe, id: number, amount: number): void {
  const had = t.flock[id] ?? 0, now = Math.min(1, had + amount);
  t.flock[id] = now;
  let rest = 0;
  for (const k in t.flock) if (Number(k) !== id) rest += t.flock[k];
  const room = 1 - now;
  if (rest > room) for (const k in t.flock) if (Number(k) !== id) t.flock[k] *= room / rest;
  for (const k in t.flock) if (t.flock[k] < 0.01 && Number(k) !== id) delete t.flock[k];
}

/** Ce qui fait chercher une autre façon de vivre (0..1). */
export function trouble(p: People, t: Tribe): number {
  const bound = (t.captives + t.debtors) / Math.max(1, t.population);
  return Math.min(1, 0.6 * t.grudge + 1.2 * bound + 0.5 * avgHunger(p, t) + (t.atWar.length ? 0.2 : 0) + 0.3 * t.crisis);
}

export function dailyFaith(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id * 17) % 30) continue;
    if (!isVillage(t)) {
      t.creed = -1;
      continue;
    }
    cityGod(p, t, rng, chronicle, tick);
    sage(p, t, rng, chronicle, tick);
    spread(p, t, chronicle, tick);
    rulers(p, t, rng, chronicle, tick);
  }
  for (const f of p.faiths) if ((day + f.id * 31) % 360 === 0) feast(p, f, chronicle, tick);
}

function found(p: People, t: Tribe, form: Faith['form'], name: string, spirit: Faith['spirit'], tick: number): Faith {
  const f: Faith = { id: p.faiths.length, form, name, spirit, from: t.id, shrine: -1, born: tick, truce: false, wide: false };
  p.faiths.push(f);
  return f;
}

/** L'esprit le plus prié reçoit une maison, des prêtres et une cité à garder. */
function cityGod(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (mainFaith(t) >= 0 || t.population < 70 || t.hall < 0.9 || t.beliefs.length === 0 || !countJob(p, t, Job.Priest) || !rng.chance(0.06)) return;
  const b = t.beliefs.reduce((x, y) => (y.strength > x.strength ? y : x));
  if (b.strength < 0.35) return;
  // Un village parent prie peut-être déjà ce même esprit : c'est le même dieu.
  const known = p.faiths.find((f) => f.form === 'dieu' && f.name === b.name);
  const f = known ?? found(p, t, 'dieu', b.name, b.kind, tick);
  convert(t, f.id, 0.5);
  t.creed = f.id;
  if (known) return;
  const was = { feu: "l'esprit du feu", nourriture: "l'esprit qui nourrit", ancetres: 'le nom donné aux ancêtres' }[b.kind];
  chronicle.add(tick, `${b.name} n'est plus seulement ${was} : ses prêtres le lavent, l'habillent et le nourrissent chaque jour ${t.hallKind === 'temple' ? 'dans son temple' : 'près de la grande maison'}. C'est désormais le dieu de ${nameOf(t)}, et la cité lui appartient.`.replace('la cité', t.city ? 'la cité' : 'le village'), t.id);
}

/** Quelqu'un que l'on écoute cherche comment il faut vivre. */
function sage(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!t.found.includes('writing') || t.population < 80 || p.faiths.some((f) => f.form === 'parole' && f.branch === undefined && (tick - f.born < SILENCE || (t.flock[f.id] ?? 0) > 0.1))) return;
  const pain = trouble(p, t);
  if (pain < 0.15 || !rng.chance(0.05 * pain)) return;
  let who = -1, best = 1.9;
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || p.age[i] < 28 || p.age[i] > 65 || i === t.chief || p.army[i] >= 0 || p.status[i] === Status.Hired) continue;
    const s = p.curiosity[i] + p.generosity[i] + 0.7 * p.sociability[i];
    if (s > best) (best = s), (who = i);
  }
  if (who < 0) return;
  const f = found(p, t, 'parole', p.names[who], '', tick);
  convert(t, f.id, 0.08);
  honor(p, who, 2, p.sex[who] ? 'maître de sagesse' : 'maîtresse de sagesse');
  const m = p.sex[who] === 1, il = m ? 'il' : 'elle';
  const why = t.captives + t.debtors > 0.08 * t.population ? `que nul n'est né pour en servir un autre` : t.atWar.length ? `que la vengeance n'éteint jamais la vengeance` : avgHunger(p, t) > 0.35 ? `que celui qui a deux pains en doit un` : `que le juste vaut mieux que le puissant`;
  const life = isFree(p, who) ? `${p.names[who]} a quitté sa maison et marché longtemps` : `${p.names[who]}, qui n'est pas libre,`;
  chronicle.add(tick, `${life}${isFree(p, who) ? '. De retour ' + at(t) + ', ' + il : ''} ne parle d'aucun dieu de cité : ${il} dit ${why}, et que cela vaut pour tous les peuples. Quelques-uns ${m ? 'le' : 'la'} suivent, et notent ses paroles.`, t.id);
}

/** De proche en proche : par le commerce, par la colonie et sa mère, par l'obéissance. */
function spread(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const before = mainFaith(t);
  const pain = trouble(p, t);
  const links = new Map<Tribe, number>(markets(p, t));
  // Un chemin usé suffit : pas besoin de marché pour raconter ce que l'on a entendu.
  for (const id in t.roads) {
    const o = p.tribes[Number(id)];
    if (o?.population > 0 && isVillage(o) && !atWar(t, o)) links.set(o, Math.max(0.6 * t.roads[id], links.get(o) ?? 0));
  }
  for (const o of p.tribes) if (o.population > 0 && isVillage(o) && (t.overlord === o.id || o.overlord === t.id || t.metropolis === o.id || o.metropolis === t.id)) links.set(o, Math.max(0.5, links.get(o) ?? 0));
  const gain = new Map<Faith, number>();
  const add = (f: Faith, x: number) => gain.set(f, (gain.get(f) ?? 0) + x);
  for (const [o, use] of links)
    for (const k in o.flock) {
      const f = p.faiths[Number(k)], share = o.flock[k];
      if (share < 0.05) continue;
      // Un dieu de cité vient avec le pouvoir ou la parenté ; une parole vient avec les marchands, et parle surtout à qui souffre.
      if (f.form === 'dieu') add(f, 0.004 * use * share + (o.creed === f.id && t.overlord === o.id ? 0.012 * share : 0) + (o.creed === f.id && t.metropolis === o.id ? 0.01 * share : 0));
      else add(f, 0.02 * use * share * (0.4 + 1.6 * pain));
    }
  for (const k in t.flock) {
    const f = p.faiths[Number(k)], s = t.flock[k];
    add(f, s * (1 - s) * (f.form === 'parole' ? 0.012 + 0.03 * pain : 0.008) + (t.creed === f.id ? 0.006 : 0) + (f.form === 'dieu' ? 0.004 * Math.min(3, countJob(p, t, Job.Priest)) * s : 0));
  }
  for (const [f, x] of gain) convert(t, f.id, x * (1 - (t.flock[f.id] ?? 0)));
  // Ceux qui partagent une foi se font un peu plus confiance.
  for (const [o] of links) if (sameFaith(t, o)) remember(t, o, 'foi', 0.02, `ils ${p.faiths[mainFaith(t)].form === 'dieu' ? 'prient le même dieu' : 'suivent la même parole'} que nous`, tick, 0.4);

  const now = mainFaith(t);
  if (now < 0 || now === before) return;
  const f = p.faiths[now], from = p.tribes[f.from];
  if (f.form === 'dieu' && t.creed < 0) t.creed = now;
  if (from === t || followers(p, f).length > 5) return; // au-delà, on ne compte plus les villages gagnés
  chronicle.add(tick, f.form === 'dieu' ? `La tribu ${t.name} prie désormais ${f.name}, le dieu de ${nameOf(from)}.` : `La parole de ${f.name} est arrivée ${at(t)} avec les marchands : plus d'une personne sur trois la suit.`, t.id);
}

/** Ceux qui gouvernent prennent parti : la faire sienne, ou la faire taire. */
function rulers(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.creed >= 0 && (t.flock[t.creed] ?? 0) < 0.12) t.creed = -1;
  for (const k in t.flock) {
    const f = p.faiths[Number(k)], share = t.flock[k];
    if (f.form !== 'parole' || t.creed === f.id || share < 0.2 || tick - (t.judged[f.id] ?? -1e9) < 12 * YEAR || !rng.chance(0.06)) continue;
    t.judged[f.id] = tick;
    const soul = will(p, t), wide = followers(p, f).length;
    // On s'y rallie par bonté, par lassitude de la guerre, ou parce que tout le monde y est déjà.
    const pull = 0.9 * soul.generosity + 0.8 * share + 0.25 * t.crisis + 0.05 * Math.min(5, wide) + (t.empire ? 0.15 : 0);
    if (pull + 0.3 * rng.next() > 1) {
      t.creed = f.id;
      const freed = (p.members[t.id] ?? []).filter((i) => p.alive[i] && isCaptive(p, i) && p.army[i] < 0);
      for (const i of freed) release(p, i);
      t.captives = 0;
      t.grudge *= 0.6;
      // (L'autre moitié d'une foi gagne village après village : on ne raconte que les premiers.)
      if (f.branch === undefined || wide < 3 || t.empire) chronicle.add(tick, `${title(p, t)} fait sienne la parole de ${f.name}${t.empire ? ", et la fait graver aux frontières de l'empire" : ''}. On jugera avec mesure${freed.length > 1 ? `, et ${freed.length} captifs sont libres` : ''}.`, t.id);
    } else if (soul.generosity < 0.5 && share < 0.55) {
      const lost = 0.55 * share;
      t.flock[f.id] = share - lost;
      t.grudge = Math.min(1, t.grudge + 0.15);
      shake(t, 0.1);
      // Ceux qui s'enfuient emportent la parole avec eux.
      const near = markets(p, t).map(([o]) => o);
      for (const o of near) convert(o, f.id, (0.4 * lost * t.population) / Math.max(o.population, 20) / near.length);
      if (f.branch === undefined || t.population >= 120) chronicle.add(tick, `${title(p, t)} interdit que l'on répète la parole de ${f.name} : ${t.creed >= 0 && p.faiths[t.creed].form === 'dieu' ? `elle offense ${p.faiths[t.creed].name}` : 'elle apprend à désobéir'}.${near.length ? ` Ceux qui la suivent s'enfuient, et la racontent chez les voisins.` : ' On ne la dit plus que la nuit, à voix basse.'}`, t.id);
    }
  }
}

/** Une fois par an : on vient de loin au sanctuaire, on apporte des offrandes, et l'on pose les armes. */
function feast(p: People, f: Faith, chronicle: Chronicle, tick: number): void {
  const all = followers(p, f);
  if (f.shrine >= 0 && !(p.tribes[f.shrine].population > 0 && isVillage(p.tribes[f.shrine]))) f.shrine = -1;
  if (all.length < SHARED) return;
  if (f.shrine < 0) {
    // Là où tout a commencé, si l'on y prie encore ; sinon le plus beau lieu.
    const home = all.find((t) => t.id === f.from) ?? all.reduce((a, b) => (b.hall + b.population / 200 > a.hall + a.population / 200 ? b : a));
    f.shrine = home.id;
    chronicle.add(tick, `${all.length} villages ${f.form === 'dieu' ? 'prient' : 'suivent'} ${faithName(f)}. Une fois par an, leurs gens font la route jusqu'à ${nameOf(home)} : c'est un sanctuaire.`, home.id);
  }
  const home = p.tribes[f.shrine];
  for (const t of all) {
    if (t === home) continue;
    // Un grand sanctuaire et ses reliques font marcher plus de monde (voir cloister.ts).
    const gift = (home.relic ? 0.05 : 0.03) * t.silver;
    t.silver -= gift;
    home.silver += gift;
    if (atWar(t, home)) continue;
    remember(t, home, 'fete', 0.12, 'nous allons ensemble au sanctuaire', tick, 0.4);
    remember(home, t, 'fete', 0.12, 'ils viennent à notre sanctuaire', tick, 0.4);
  }
  // La trêve : on se voit autrement qu'une arme à la main, et la rancune baisse un peu.
  for (const A of all)
    for (const B of all) {
      if (A.id >= B.id || !atWar(A, B)) continue;
      for (const [X, Y] of [[A, B], [B, A]]) for (const m of X.memory[Y.id] ?? []) if (m.w < 0) m.w *= 0.8;
      if (f.truce) continue;
      f.truce = true;
      chronicle.add(tick, `Les tribus ${A.name} et ${B.name} sont en guerre, mais c'est la fête ${f.form === 'dieu' ? `de ${f.name}` : `où l'on se rappelle ${f.name}`}. Leurs gens posent les armes le temps d'aller au sanctuaire, et s'y retrouvent côte à côte.`, A.id);
    }
  if (f.wide || all.length < 4 || !all.some((A) => all.some((B) => understanding(A, B) < 0.4))) return;
  f.wide = true;
  chronicle.add(tick, `Des peuples qui ne se comprennent pas ${f.form === 'dieu' ? 'prient le même dieu' : 'suivent la même parole'} : ${faithName(f)} n'appartient plus à personne. C'est une religion.`, home.id);
}

/** Ce que l'affichage montre de la foi d'une tribu : ses religions, la plus suivie d'abord. */
export interface FaithView {
  id: number;
  name: string;
  form: Faith['form'];
  share: number;
  /** Religion de ceux qui gouvernent ; sanctuaire ici ; tribu où elle est née ; villages qui la suivent. */
  creed: boolean;
  shrine: boolean;
  from: number;
  users: number;
}

export function faithView(p: People, t: Tribe): FaithView[] {
  return Object.entries(t.flock)
    .filter(([, s]) => s >= 0.05)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, share]) => {
      const f = p.faiths[Number(k)];
      return { id: f.id, name: f.name, form: f.form, share, creed: t.creed === f.id, shrine: f.shrine === t.id, from: f.from, users: followers(p, f).length };
    });
}
