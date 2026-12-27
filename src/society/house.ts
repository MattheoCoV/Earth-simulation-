import { leaderOf } from '../agents/people';
import type { Simulation } from '../core/simulation';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../core/time';

/**
 * La famille que l'on suit : un couple, et tous ceux qui en descendent, aussi longtemps qu'il en reste.
 * Rien ne change pour eux : on regarde, on note ce qui leur arrive, et quand celui que l'on suivait meurt,
 * on passe à un des siens. Ne touche jamais au hasard de la partie.
 */
export interface House {
  /** L'ancêtre, et l'autre parent (-1 s'il est inconnu). */
  root: number;
  other: number;
  since: number;
  /** Celui ou celle que l'on suit en ce moment (-1 quand la famille s'est éteinte). */
  head: number;
  /** Jusqu'où les naissances ont été lues. */
  read: number;
  /** Tous ceux de la famille, morts et vivants, dans l'ordre de leur naissance. */
  kin: number[];
  /** Les vivants, et ce que l'on savait d'eux hier. */
  alive: Known[];
  news: HouseNews[];
}
interface Known {
  id: number;
  partner: number;
  tribe: number;
  lead: boolean;
  army: number;
  fame: string;
}
export interface HouseNews {
  tick: number;
  text: string;
  icon: string;
  /** De qui l'on parle, et combien cela compte (voir ui/moments.ts). */
  who: number;
  weight: number;
}
/** Un nom dans l'arbre. */
export interface HouseNode {
  id: number;
  /** Son parent dans l'arbre : sa place dans la liste, ou -1 pour l'ancêtre. */
  up: number;
  name: string;
  /** Avec qui, si l'on connaît ce nom. */
  mate: string;
  male: boolean;
  alive: boolean;
  age: number;
  born: number;
  tribe: number;
  note: string;
  /** Ses descendants que l'arbre ne montre pas : on ne garde que ceux qui comptent. */
  more: number;
}
export interface HouseView {
  root: number;
  name: string;
  since: number;
  head: number;
  headName: string;
  born: number;
  living: Int32Array;
  generations: number;
  tribes: number;
  tree: HouseNode[];
  news: HouseNews[];
}

const NEWS = 80;
/** Au-delà, un arbre ne se lit plus. */
const SHOWN = 46;

const today = (s: Simulation, i: number): Known => {
  const p = s.people, t = p.tribes[p.tribe[i]];
  return { id: i, partner: p.partner[i], tribe: p.tribe[i], lead: t.ruler === i || (t.ruler < 0 && leaderOf(p, t) === i), army: p.army[i], fame: p.fame[i] ?? '' };
};

/** On choisit quelqu'un : on suivra ses parents, ses frères et sœurs, et tous leurs descendants. */
export function follow(s: Simulation, id: number): void {
  const p = s.people;
  if (id < 0 || id >= p.count || !p.alive[id]) return void (s.house = null);
  const m = p.mother[id], f = p.father[id];
  const [root, other] = f >= 0 ? [f, m] : m >= 0 ? [m, -1] : [id, p.partner[id]];
  const h: House = { root, other, since: s.tick, head: id, read: 0, kin: [], alive: [], news: [] };
  const mark = new Set([root, other].filter((x) => x >= 0));
  for (let i = 0; i < p.count; i++) if (mark.has(i) || mark.has(p.mother[i]) || mark.has(p.father[i])) (mark.add(i), h.kin.push(i));
  h.read = p.count;
  h.alive = h.kin.filter((i) => p.alive[i]).map((i) => today(s, i));
  s.house = h;
}

/** De lui à moi : combien de pas dans l'arbre, en montant puis en redescendant. */
function closeness(p: Simulation['people'], a: number, b: number): number {
  const up = (x: number) => {
    const seen = new Map([[x, 0]]);
    for (const [y, d] of seen) for (const q of [p.mother[y], p.father[y]]) if (q >= 0 && !seen.has(q) && d < 8) seen.set(q, d + 1);
    return seen;
  };
  const A = up(a);
  let best = 99;
  for (const [y, d] of up(b)) if (A.has(y)) best = Math.min(best, d + A.get(y)!);
  return best;
}

/** Ce que l'un est pour l'autre, quand cela a un nom simple. */
function bond(p: Simulation['people'], of: number, to: number): string {
  const male = p.sex[of] === 1;
  if (p.mother[of] === to || p.father[of] === to) return male ? 'son fils' : 'sa fille';
  if (p.mother[to] === of || p.father[to] === of) return male ? 'son père' : 'sa mère';
  if (p.mother[of] >= 0 && (p.mother[of] === p.mother[to] || p.father[of] === p.father[to])) return male ? 'son frère' : 'sa sœur';
  const up = [p.mother[of], p.father[of]].filter((x) => x >= 0);
  if (up.some((x) => p.mother[x] === to || p.father[x] === to)) return male ? 'son petit-fils' : 'sa petite-fille';
  return 'de la même famille';
}

/** Une fois par jour : naissances, unions, départs, honneurs et morts de la famille. */
export function watchHouse(s: Simulation): void {
  const h = s.house;
  if (!h || s.tick % TICKS_PER_DAY !== 9) return;
  const p = s.people, name = (i: number) => p.names[i], f = (i: number) => (p.sex[i] ? '' : 'e');
  const tell = (text: string, icon: string, who: number, weight: number) => h.news.push({ tick: s.tick, text, icon, who, weight });
  const kin = new Set(h.kin);

  for (let i = h.read; i < p.count; i++) {
    if (!kin.has(p.mother[i]) && !kin.has(p.father[i])) continue;
    kin.add(i);
    h.kin.push(i);
    const parents = [p.mother[i], p.father[i]].filter((x) => x >= 0).map(name);
    if (p.alive[i]) h.alive.push(today(s, i));
    tell(`Naissance : ${name(i)}, ${p.sex[i] ? 'fils' : 'fille'} de ${parents.join(' et de ')}.`, 'heart', i, 4);
  }
  h.read = p.count;

  const wed = new Set<number>();
  const dead = h.alive.filter((k) => !p.alive[k.id]);
  h.alive = h.alive.filter((k) => p.alive[k.id]);
  for (const k of h.alive) {
    const i = k.id, now = today(s, i);
    if (now.partner !== k.partner && now.partner >= 0 && !wed.has(i)) {
      wed.add(now.partner);
      tell(`${name(i)} et ${name(now.partner)} vivent désormais ensemble.`, 'heart', i, 4);
    }
    if (now.tribe !== k.tribe) tell(`${name(i)} vit maintenant dans la tribu ${p.tribes[now.tribe].name}.`, 'footprints', i, 4);
    if (now.lead && !k.lead) tell(`${name(i)} est maintenant à la tête de la tribu ${p.tribes[now.tribe].name}.`, 'crown', i, 9);
    if (now.army >= 0 && k.army < 0) tell(`${name(i)} part à la guerre.`, 'swords', i, 6);
    if (now.army < 0 && k.army >= 0) tell(`${name(i)} est rentré${f(i)} de la guerre.`, 'house', i, 5);
    if (now.fame && now.fame !== k.fame) tell(/^(a|protège) /.test(now.fame) ? `${name(i)} ${now.fame}.` : `On connaît maintenant ${name(i)} : ${now.fame}.`, 'lightbulb', i, 6);
    Object.assign(k, now);
  }
  for (const k of dead) {
    const i = k.id, age = Math.floor(p.age[i]), said = p.names[i] + ' (';
    // La chronique a dit de quoi, sauf pour les morts d'une bataille ou de la peste, qu'elle compte ensemble.
    const line = s.chronicle.events.filter((e) => e.tick > s.tick - 3 * TICKS_PER_DAY && e.text.startsWith(said)).map((e) => e.text.match(/ est morte? (.+) (?:à \d+ ans?|avant d’avoir un an)\.$/)?.[1]).find(Boolean);
    const left = h.kin.filter((c) => p.alive[c] && (p.mother[c] === i || p.father[c] === i)).length;
    tell(`${name(i)} est mort${f(i)}${k.army >= 0 ? ' à la guerre' : line ? ` ${line}` : ''} à ${age} an${age > 1 ? 's' : ''}${left ? `, et laisse ${left} enfant${left > 1 ? 's' : ''}` : ''}.`, 'skull', i, age < 5 ? 4 : 6);
  }
  if (h.head >= 0 && !p.alive[h.head]) {
    const gone = h.head;
    // Le plus proche ; à égalité, le plus âgé (un nourrisson a toute la vie pour qu'on le suive).
    const next = h.alive.map((k) => ({ i: k.id, d: closeness(p, gone, k.id) + (p.mother[k.id] === gone || p.father[k.id] === gone ? -0.5 : 0) })).sort((a, b) => a.d - b.d || p.age[b.i] - p.age[a.i])[0];
    h.head = next ? next.i : -1;
    if (next) tell(`${name(gone)} n’est plus. On suit maintenant ${name(next.i)}, ${bond(p, next.i, gone)}.`, 'users', next.i, 7);
    else tell(`La famille s’éteint avec ${name(gone)}. Il en reste ce qu’elle a fait, et ce que l’on raconte.`, 'leaf', gone, 9);
  }
  if (h.news.length > NEWS) h.news = h.news.slice(-NEWS);
}

/** Ce que la page en montre : l'arbre, élagué pour rester lisible, et les nouvelles. */
export function packHouse(s: Simulation): HouseView | null {
  const h = s.house;
  if (!h) return null;
  const p = s.people, kin = new Set(h.kin), top = h.root;
  /** Par qui on entre dans l'arbre : la mère d'abord, si elle est de la famille. */
  const parent = (i: number) => (i === top || i === h.other ? -1 : kin.has(p.mother[i]) && p.mother[i] !== h.other ? p.mother[i] : kin.has(p.father[i]) && p.father[i] !== h.other ? p.father[i] : top);
  const depth = new Map<number, number>([[top, 0]]);
  for (const i of h.kin) if (i !== top && i !== h.other) depth.set(i, (depth.get(parent(i)) ?? 0) + 1);

  const shown = new Set<number>([top]);
  const add = (i: number) => {
    const way: number[] = [];
    for (let x = i; x >= 0 && !shown.has(x); x = parent(x)) way.push(x);
    if (shown.size + way.length <= SHOWN) for (const x of way) shown.add(x);
  };
  const living = h.alive.map((k) => k.id).filter((i) => i !== h.other);
  if (h.head >= 0 && h.head !== h.other) add(h.head);
  const near = (i: number) => (h.head < 0 ? 0 : parent(i) === h.head ? 0 : parent(i) === parent(h.head) ? 1 : 2);
  for (const i of [...living].sort((a, b) => near(a) - near(b) || a - b)) add(i);
  const past = h.kin.filter((i) => !p.alive[i] && i !== h.other);
  for (const i of past.filter((x) => p.fame[x])) add(i);
  for (const i of past.filter((x) => p.age[x] >= 15)) add(i);

  const order = h.kin.filter((i) => shown.has(i)).sort((a, b) => (depth.get(a) ?? 0) - (depth.get(b) ?? 0) || a - b);
  const place = new Map(order.map((i, k) => [i, k]));
  const more = new Map<number, number>();
  for (const i of h.kin) {
    if (shown.has(i) || i === h.other) continue;
    let x = parent(i);
    while (x >= 0 && !shown.has(x)) x = parent(x);
    if (x >= 0) more.set(x, (more.get(x) ?? 0) + 1);
  }
  const mates = new Map<number, number>();
  for (const i of h.kin) {
    const m = p.mother[i], d = p.father[i];
    if (m >= 0 && d >= 0) (mates.set(m, d), mates.set(d, m));
  }
  const tree = order.map((i): HouseNode => {
    const mate = i === top ? h.other : p.partner[i] >= 0 ? p.partner[i] : (mates.get(i) ?? -1), t = p.tribes[p.tribe[i]];
    const born = (p.alive[i] ? s.tick : p.livedAt[i]) - p.age[i] * TICKS_PER_YEAR;
    return {
      id: i, up: i === top ? -1 : (place.get(parent(i)) ?? 0), name: p.names[i], mate: mate >= 0 ? p.names[mate] : '', male: p.sex[i] === 1, alive: p.alive[i] === 1, age: p.age[i], born, tribe: p.tribe[i],
      note: p.alive[i] && (t.ruler === i || t.chief === i) ? 'crown' : p.army[i] >= 0 && p.alive[i] ? 'swords' : p.fame[i] ? 'lightbulb' : '', more: more.get(i) ?? 0,
    };
  });
  const gens = living.map((i) => depth.get(i) ?? 0);
  return {
    root: top, name: p.names[top], since: h.since, head: h.head, headName: h.head >= 0 ? p.names[h.head] : '', born: h.kin.length, living: Int32Array.from(h.alive.map((k) => k.id)),
    generations: gens.length ? Math.max(...gens) + 1 : Math.max(0, ...depth.values()) + 1, tribes: new Set(h.alive.map((k) => k.tribe)).size, tree, news: h.news.slice(-40),
  };
}
