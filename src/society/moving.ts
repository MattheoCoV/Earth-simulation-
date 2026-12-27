import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { describeTraits } from '../mind/personality';
import { isFree, moveTo } from './bondage';
import { isVillage } from './cohesion';
import { atWar, avgHunger, remember } from './diplomacy';
import { convert, mainFaith } from './faith';
import { marvelsOf } from '../modern/wonders';
import { wonders } from './goods';
import { hasLaw, wrong } from './laws';
import { head, will } from './polity';
import { roadBetween } from './realm';
import { laneBetween } from './seafaring';
import { borrowWord } from './speech';
import { holds } from './laurels';
import { heeds } from './wishes';

/**
 * Partir vivre ailleurs.
 *
 * Lois du monde :
 * - personne ne quitte les siens pour rien. On part quand on a faim, quand le village a été pillé, quand on ne supporte plus celui qui
 *   commande ; et parfois, sans misère, parce qu'on a vu la grande ville un jour de marché ;
 * - on va là où l'on connaît déjà le chemin, chez des gens qui ne nous veulent pas de mal, et où il reste du pain ;
 * - une ville serrée et sale enterre plus de gens qu'elle n'en voit naître : sans ceux qui arrivent, elle se viderait. À Rome,
 *   aux Ier et IIIe siècles, les dents de plusieurs des morts étudiés montrent une enfance passée ailleurs ;
 * - on part avec ce que l'on sait, ce que l'on croit et les mots que l'on parle : c'est ainsi que tout cela voyage ;
 * - celui qui arrive n'est pas tout de suite d'ici. Il travaille, il paie, et il n'a pas de voix. Ses enfants, nés ici, sont d'ici ;
 * - une ville pleine et inquiète finit par fermer ses portes, et ceux qu'elle a renvoyés s'en souviennent.
 */
const YEAR = DAYS_PER_YEAR * TICKS_PER_DAY;
/** Jusqu'où une famille ose aller (en cases, chemin compris). */
const FAR = 16;
/** Un village ne se vide pas de lui-même en dessous de ce nombre. */
const CORE = 16;
/** Au-delà de cette part d'étrangers, on commence à se plaindre d'eux. */
const MANY_STRANGERS = 0.3;
/** Au bout de tant d'années, on ne sait plus qui est venu d'ailleurs. */
const FORGOTTEN = 25;

export type Push = 'faim' | 'pillage' | 'colère' | 'ville';

export function freshMoving() {
  return {
    /** Gens arrivés et partis depuis un an (cela s'efface peu à peu). */
    arrivals: 0,
    departures: 0,
    /** Ses portes sont fermées jusqu'à ce tick. */
    closedUntil: -1e9,
    /** Départs déjà racontés : vers quelle tribu, et quand. */
    exodusTold: {} as Record<number, number>,
    /** La ville où elle est entrée tout entière (-1 : elle est encore elle-même). Voir modern/boroughs.ts. */
    into: -1,
  };
}
export type MovingState = ReturnType<typeof freshMoving>;

/** Venus d'ailleurs de leur plein gré, et pas encore d'ici. */
export const isStranger = (p: People, i: number) => p.alive[i] === 1 && p.movedAt[i] >= 0 && p.origin[i] >= 0 && isFree(p, i);
const strangers = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => isStranger(p, i));

/** Ce qui pousse les gens dehors, et avec quelle force (0..1). */
export function push(p: People, t: Tribe, tick: number): [Push, number] {
  const sacked = Object.values(t.memory).some((list) => list.some((m) => m.key === 'pille' && tick - m.tick < 90 * TICKS_PER_DAY));
  const causes: [Push, number][] = [
    ['faim', Math.max(0, avgHunger(p, t) - 0.3) * 2 * (t.grain + t.store < 4 * t.population ? 1 : 0.3)],
    ['pillage', sacked ? 0.7 : 0],
    ['colère', Math.max(0, t.grudge - 0.3)],
    ['ville', 0.12],
  ];
  return causes.reduce((a, b) => (b[1] > a[1] ? b : a));
}

/** Une merveille se voit de loin, surtout quand elle tient une lampe au-dessus du port (voir modern/wonders.ts). */
const marvellous = (p: People, o: Tribe) => (p.marvels.length ? marvelsOf(p, o).reduce((s, m) => s + (m.id === 'geante' ? 0.3 : 0.12), 0) : 0);

/** Ce que vaut un village aux yeux de quelqu'un qui cherche où vivre (négatif : on n'ira pas). */
export function pull(p: People, t: Tribe, o: Tribe, why: Push, tick: number, W: number): number {
  const known = t.relations[o.id];
  if (o === t || known === undefined || known < -0.15 || o.population <= 0 || !isVillage(o) || atWar(t, o) || o.besieged >= 0 || o.closedUntil > tick) return -1;
  const road = Math.max(roadBetween(t, o), laneBetween(t, o));
  const far = dist(t.campX, t.campY, o.campX, o.campY, W) * (1 - 0.5 * road);
  const bread = (o.grain + o.store) / Math.max(1, o.population);
  if (far > FAR || bread < 6 || o.plague || avgHunger(p, o) > 0.4) return -1;
  // Pour quitter un village où l'on mange à sa faim, il faut une vraie ville au bout du chemin.
  if (why === 'ville' && !(o.city && o.comfort > t.comfort + 0.1)) return -1;
  const crowd = o.population / Math.max(1, o.capacity);
  return (o.city ? 0.35 : 0) + 0.4 * o.comfort + 0.04 * wonders(o) + marvellous(p, o) + (holds(p, o, 'or') ? 0.15 : 0) + (heeds(p, o, 'grandir') ? 0.12 : 0) + 0.3 * Math.min(1, bread / 20) + 0.3 * known + 0.25 * road + (why === 'pillage' ? 0.3 * o.wall : 0) - far / 25 - 0.8 * Math.max(0, crowd - 0.9);
}

/** Toutes les deux semaines, dans chaque tribu : des familles s'en vont, d'autres deviennent d'ici. */
export function dailyMoving(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number, W: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if ((day + t.id * 5) % 15) continue;
    t.arrivals *= 0.96;
    t.departures *= 0.96;
    settle(p, t, chronicle, tick);
    if (t.population > CORE + 4 && t.besieged < 0) depart(p, t, rng, chronicle, tick, W);
  }
}

function depart(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const [why, force] = push(p, t, tick);
  if (!rng.chance(Math.min(0.8, 0.9 * force))) return;
  const to = p.tribes.map((o) => [pull(p, t, o, why, tick, W), o] as const).reduce((a, b) => (b[0] > a[0] ? b : a));
  if (to[0] <= 0.1) return;
  const o = to[1];
  if (refuses(p, o, t, rng, chronicle, tick)) return;

  const waves = 1 + Math.floor(3 * force * (0.5 + rng.next()));
  let n = 0, lead = -1;
  for (let k = 0; k < waves && t.population > CORE; k++) {
    const i = whoLeaves(p, t, rng);
    if (i < 0) break;
    if (lead < 0) lead = i;
    n += move(p, i, t, o, tick);
  }
  if (!n) return;
  t.departures += n;
  o.arrivals += n;
  remember(t, o, 'accueil', 0.12, 'ils ont accueilli les nôtres', tick, 0.8);
  // On arrive avec ses dieux et ses mots.
  const faith = mainFaith(t);
  if (faith >= 0) convert(o, faith, (0.8 * n) / o.population);
  if (rng.chance(0.15 * n)) borrowWord(t, o, rng);
  tell(p, t, o, why, n, lead, chronicle, tick);
}

/** Qui se décide le premier : ni le chef, ni un soldat en campagne ; plutôt quelqu'un de jeune, de curieux, à qui on ne doit rien. */
function whoLeaves(p: People, t: Tribe, rng: Rng): number {
  let best = -1, most = 0;
  const held = new Set(t.hostages.map((h) => h.who));
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || p.tribe[i] !== t.id || p.age[i] < 16 || p.age[i] > 50 || i === t.chief || held.has(i) || p.army[i] >= 0 || !isFree(p, i) || p.serf[i] || p.sick[i] > 0 || p.health[i] < 0.4) continue;
    const mate = p.partner[i];
    if (mate >= 0 && (mate === t.chief || p.army[mate] >= 0 || p.tribe[mate] !== t.id)) continue;
    const w = (0.4 + p.curiosity[i] + 0.5 * p.drive[i] - 0.6 * p.caution[i] + 0.5 * p.hunger[i] + (p.job[i] ? -0.3 : 0) - 0.4 * Math.min(1, p.prestige[i])) * (0.5 + rng.next());
    if (w > most) (most = w), (best = i);
  }
  return best;
}

/** Toute la maisonnée part ensemble. Renvoie combien ils sont. */
function move(p: People, i: number, from: Tribe, to: Tribe, tick: number): number {
  const mate = p.partner[i] >= 0 && p.alive[p.partner[i]] && p.tribe[p.partner[i]] === from.id && isFree(p, p.partner[i]) ? p.partner[i] : -1;
  const before = from.population, stayed = new Set(p.members[to.id] ?? []);
  moveTo(p, i, to);
  if (mate >= 0) moveTo(p, mate, to);
  for (const k of p.members[to.id]) {
    if (stayed.has(k)) continue;
    // Qui rentre chez les siens n'y est pas un étranger (moveTo a déjà effacé son origine).
    if (p.origin[k] < 0 && !(p.movedAt[k] >= 0)) p.origin[k] = from.id;
    p.movedAt[k] = p.origin[k] >= 0 ? tick : -1;
    p.boundAt[k] = tick;
  }
  return before - from.population;
}

/** Une ville inquiète ferme ses portes : trop d'étrangers, pas assez de pain, ou un chef qui a peur. */
function refuses(p: People, o: Tribe, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const share = strangers(p, o).length / o.population, soul = will(p, o);
  const fear = Math.max(0, share - MANY_STRANGERS) * 2 + 0.6 * o.grudge + Math.max(0, 1 - o.grain / Math.max(1, 12 * o.population)) * 0.5 + 0.25 * (soul.caution - soul.generosity);
  if (!rng.chance(Math.max(0, 0.7 * fear - 0.15))) return false;
  o.closedUntil = tick + 2 * YEAR;
  remember(t, o, 'porte', -0.2, 'ils ont laissé nos familles dehors', tick, 0.6);
  chronicle.add(tick, `${cap(head(p, o))} fait fermer les portes : ${share > MANY_STRANGERS ? `une personne sur ${Math.max(2, Math.round(1 / share))} vient déjà d'ailleurs, et les gens d'ici se plaignent` : 'il n’y a pas assez de pain pour ceux qui arrivent'}. Des familles de la tribu ${t.name} repartent par où elles sont venues.`, o.id);
  return true;
}

const WHY: Record<Push, string[]> = {
  faim: ['Les réserves sont vides', 'On ne mange plus qu’un jour sur deux', 'Les petits pleurent de faim'],
  pillage: ['Il ne reste que des murs noirs', 'On ne rebâtira pas une fois de plus', 'Ils ont trop peur que l’ennemi revienne'],
  colère: ['On n’en peut plus de ceux qui commandent', 'Trop de grain pour quelques-uns, trop peu pour les autres'],
  ville: ['Au marché, on leur a raconté la grande ville', 'Il y a du travail et du monde à la ville'],
};

/** On raconte les vrais départs, et la première fois que quelqu'un prend ce chemin ; pas chaque famille. */
function tell(p: People, t: Tribe, o: Tribe, why: Push, n: number, lead: number, chronicle: Chronicle, tick: number): void {
  const last = t.exodusTold[o.id] ?? -1e9;
  if (tick - last < (n >= 8 ? 1 : 8) * YEAR) return;
  t.exodusTold[o.id] = tick;
  const trait = describeTraits(p.traitsOf(lead), p.sex[lead] === 1)[0];
  const where = o.city ? `à ${o.city}` : `dans le village de la tribu ${o.name}`;
  const who = `${p.names[lead]}${trait ? ` (${trait})` : ''}`;
  chronicle.add(tick, `${WHY[why][lead % WHY[why].length]} : ${who} ${n > 1 ? `et les siens quittent la tribu ${t.name}, ${n} personnes en tout, et s'installent` : `quitte la tribu ${t.name} et s'installe`} ${where}.`, o.id);
}

/** On devient d'ici : au bout de dix ans si la loi le dit, sinon quand plus personne ne se souvient du contraire. */
function settle(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const others = strangers(p, t);
  if (!others.length) return;
  const wait = (hasLaw(t, 'etrangers') ? 10 : FORGOTTEN) * YEAR;
  for (const i of others) if (tick - p.movedAt[i] > wait) p.origin[i] = p.movedAt[i] = -1;
  const share = others.length / t.population;
  // On les fait travailler, et ils n'ont rien à dire : cela finit par peser à tous.
  wrong(t, 'etrangers', 0.02 * Math.min(1, share / 0.25));
  if (share > MANY_STRANGERS && t.grain < 15 * t.population) t.grudge = Math.min(1, t.grudge + 0.01);
  if (share > 0.12 && t.city && others.length >= 15 && !(t.exodusTold[-1] >= 0)) {
    t.exodusTold[-1] = tick;
    const from = origins(p, t).slice(0, 3).map(([id]) => p.tribes[id].name);
    chronicle.add(tick, `À ${t.city}, on entend maintenant plusieurs langues dans la même rue : ${others.length} de ses ${t.population} habitants sont nés ailleurs${from.length > 1 ? `, chez les ${from.slice(0, -1).join(', les ')} et les ${from[from.length - 1]}` : ''}.`, t.id);
  }
}

/** De quelles tribus viennent ceux qui ne sont pas d'ici, les plus nombreux d'abord. */
export function origins(p: People, t: Tribe): [number, number][] {
  const n = new Map<number, number>();
  for (const i of strangers(p, t)) n.set(p.origin[i], (n.get(p.origin[i]) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// --- Pour la fiche de tribu ---

export interface MovingView {
  /** Tribu d'origine et nombre de personnes. */
  from: [number, number][];
  /** Où vivent ceux qui en sont partis. */
  gone: [number, number][];
  closed: boolean;
}
export const NO_MOVING: MovingView = { from: [], gone: [], closed: false };

export function movingView(p: People, t: Tribe, tick: number): MovingView {
  const gone: [number, number][] = [];
  if (Object.keys(t.exodusTold).length || t.departures > 0.05)
    for (const o of p.tribes) {
      if (o === t || o.population <= 0) continue;
      let n = 0;
      for (const i of p.members[o.id] ?? []) if (p.origin[i] === t.id && isStranger(p, i)) n++;
      if (n) gone.push([o.id, n]);
    }
  return { from: origins(p, t), gone: gone.sort((a, b) => b[1] - a[1]), closed: t.closedUntil > tick };
}
