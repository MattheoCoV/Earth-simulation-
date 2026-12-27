import type { People, Tribe } from '../agents/people';
import { elide } from '../core/french';
import { hash } from '../core/hash';
import { TICKS_PER_YEAR } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew, chain, worthTelling } from '../events/news';
import { callingName, CALLINGS, type CallingId, KNOWN, LEGEND, NAMED, oneOf, wayOf, type Words } from './callings';
import { remember } from './diplomacy';

/**
 * Les grandes figures : celles et ceux qui, par ce qu'ils font, changent la vie des leurs.
 *
 * Lois du monde :
 * - personne n'est choisi. Tout ce que la planète raconte déjà de quelqu'un (une bataille, une découverte, un toit qui tient) s'ajoute, année après année ;
 * - on devient d'abord une figure chez soi, puis partout, puis une légende. On n'a qu'une grande affaire dans la vie : celle où l'on a le plus fait ;
 * - une figure sert à quelque chose. Tant qu'elle vit, les siens font mieux ce qu'elle fait ; après sa mort, cela dure encore un peu, surtout si elle a eu un élève ;
 * - elle peut partir. Alors c'est une autre ville qui en profite ;
 * - rien ici n'est tiré au sort dans la partie : la même vie donne la même figure.
 */
export interface FigureDeed {
  what: string;
  /** -1 : on ne sait plus quand (une planète d'avant ce livre). */
  tick: number;
  n: number;
}
export interface Figure {
  id: number;
  who: number;
  name: string;
  male: boolean;
  tribe: number;
  calling: CallingId;
  /** 0 : quelqu'un dont on commence à parler ; 1 : une figure chez les siens ; 2 : partout ; 3 : une légende. */
  rank: 0 | 1 | 2 | 3;
  score: number;
  marks: Partial<Record<CallingId, number>>;
  since: number;
  /** -1 : en vie. */
  died: number;
  /** L'âge à sa mort. */
  age: number;
  deeds: FigureDeed[];
  /** Ce qui porte son nom. */
  named: string;
  master: number;
  pupil: number;
  /** Jusqu'à quand les siens font encore comme elle. */
  echo: number;
}
export const freshFigures = () => ({ next: 1, now: 0, since: -1, list: [] as Figure[], gifts: {} as Record<number, Partial<Record<CallingId, number>>>, duels: {} as Record<string, number> });
export type Figures = ReturnType<typeof freshFigures>;

/** Ce qu'il faut avoir fait pour chaque rang ; combien de figures une ville peut avoir ; ce que l'on garde. */
const NEED = [0, 1.5, 4.5, 8], WAIT = [0, 0, 1, 3], ROOM = 5, FOLK = 220, HOPES = 70, DEAD = 60, PAGES = 10;
/** Ce que vaut une figure pour les siens, selon son rang ; ce qui en reste après sa mort. */
const WORTH = [0, 0.5, 0.75, 1], ECHO = 0.4;
const YEAR = TICKS_PER_YEAR;

/** La figure qu'est cette personne, ou celle qu'elle pourrait devenir. */
export const figureOf = (p: People, who: number): Figure | undefined => p.figures.list.find((f) => f.who === who && f.died < 0);
/** Tout ce que `k` ajoute au mieux quand on a une légende de cette sorte (« 1,16 » pour un sixième), moins pour une figure de moindre renom, 1 sans personne. */
export const gift = (p: People, t: Tribe, id: CallingId, k: number): number => 1 + k * (p.figures.gifts[t.id]?.[id] ?? 0);
/** Ce que cette personne-là vaut dans ce métier-là, de 0 à 1 (0 : on n'en parle pas encore). */
export const standingAs = (p: People, who: number, id: CallingId): number => {
  const f = who >= 0 ? figureOf(p, who) : undefined;
  return f && f.calling === id ? WORTH[f.rank] : 0;
};
/** À quel point on commence à parler d'elle pour cela (0 : jamais) : c'est vers elle que l'on se tourne. */
export const promise = (p: People, who: number, id: CallingId): number => Math.min(2, figureOf(p, who)?.marks[id] ?? 0);

/** Où en est la plus connue d'un peuple, de 0 à 100 : à 100, on la connaît partout. */
export const renownOf = (p: People, t: Tribe): number =>
  p.figures.list.reduce((top, f) => (f.tribe !== t.id || f.died >= 0 ? top : Math.max(top, f.rank >= 2 ? 100 : Math.min(99, Math.floor((100 * f.score) / NEED[2])))), 0);

/** Quelqu'un vient de faire une chose dont on se souviendra. */
export function feat(p: People, i: number, amount: number, deed: string): void {
  const way = wayOf(deed), F = p.figures;
  if (!way || (way.calling === 'chasseur' && p.tribes[p.tribe[i]].age >= 7)) return;
  const w = Math.min(2.2, (0.35 + 0.6 * amount) * way.k), known = figureOf(p, i);
  if (!known && w < 0.25) return;
  deed = elide(deed);
  const f = known ?? begin(p, i, way.calling);
  f.score += w;
  f.marks[way.calling] = (f.marks[way.calling] ?? 0) + w;
  const same = f.deeds.find((d) => d.what === deed);
  if (same) same.n++, (same.tick = F.now);
  else f.deeds.push({ what: deed, tick: F.now, n: 1 });
  // On garde toujours la première page.
  if (f.deeds.length > PAGES) f.deeds.splice(1, 1);
}

function begin(p: People, i: number, calling: CallingId): Figure {
  const f: Figure = {
    id: p.figures.next++, who: i, name: p.names[i], male: p.sex[i] === 1, tribe: p.tribe[i], calling, rank: 0, score: 0, marks: {}, since: -1, died: -1, age: 0, deeds: [], named: '', master: -1, pupil: -1, echo: -1,
  };
  p.figures.list.push(f);
  return f;
}

const wordsOf = (p: People, f: Figure): Words => {
  const m = f.male;
  return { n: f.name, c: `la tribu ${p.tribes[f.tribe].name}`, il: m ? 'il' : 'elle', Il: m ? 'Il' : 'Elle', lui: m ? 'lui' : 'elle', un: m ? 'un' : 'une', e: m ? '' : 'e' };
};
const TIMES = ['', '', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
/** « a gagné une bataille, deux fois » ; « est un grand chasseur ». */
export const deedWords = (d: FigureDeed, male: boolean): string =>
  /^(a|protège) |^est (?!un)/.test(d.what) ? `${d.what}${d.n > 1 && /^a /.test(d.what) ? `, ${TIMES[d.n] ?? d.n} fois` : ''}` : `est ${/^grande? /.test(d.what) ? (male ? 'un ' : 'une ') : ''}${d.what}`;
/** Ce qui se dit d'un seul souffle : « a signé « La lettre » et « Les joueurs de dés » ». */
const VERBS = ['a trouvé le gisement ', 'a trouvé ', 'a signé ', 'a gagné ', 'a soumis ', 'a pris '];
/** Les trois dernières choses que l'on raconte d'elle, en un membre de phrase. */
export function recap(f: Pick<Figure, 'deeds' | 'male'>): string {
  const last = f.deeds.slice(-3);
  if (last.length === 1) return deedWords(last[0], f.male);
  const out: { verb: string; items: string[] }[] = [];
  for (const d of last) {
    const verb = VERBS.find((v) => d.what.startsWith(v)) ?? '', same = verb && out.find((o) => o.verb === verb);
    if (same) same.items.push(d.what.slice(verb.length));
    else out.push({ verb, items: [verb ? d.what.slice(verb.length) : deedWords({ ...d, n: 1 }, f.male)] });
  }
  return chain(out.map((o) => (o.items.length > 1 ? o.verb.replace('le gisement ', 'les gisements ') : o.verb) + chain(o.items, 'et')), 'et');
}
const about = (f: Figure) => ({ who: f.who, sign: CALLINGS[f.calling].icon });
const callingWords = (p: People, f: Figure): string => oneOf(f.calling, f.male, p.tribes[f.tribe].age);

/** Une ville n'a pas dix grandes figures, et jamais deux pour la même affaire. */
function room(p: People, tribe: number, calling: CallingId): boolean {
  const t = p.tribes[tribe], own = p.figures.list.filter((o) => o.rank > 0 && o.died < 0 && o.tribe === t.id);
  return own.length < Math.min(ROOM, 1 + Math.floor(t.population / FOLK)) && !own.some((o) => o.calling === calling);
}
/** Ce qu'elle a le plus fait. */
const main = (f: Figure): CallingId => (Object.entries(f.marks) as [CallingId, number][]).reduce((a, b) => (b[1] > a[1] ? b : a), [f.calling, 0] as [CallingId, number])[0];

function name(p: People, f: Figure): string {
  if (f.named) return '';
  const list = NAMED.find(([age]) => p.tribes[f.tribe].age >= age)![1], taken = p.figures.list.map((o) => o.named);
  const free = list.filter((n) => !taken.includes(n)), from = free.length ? free : list;
  f.named = from[Math.floor(hash(f.who, 71) * from.length)];
  return ` On a donné son nom à ${f.named}.`;
}

function rise(p: People, f: Figure, chronicle: Chronicle, tick: number): void {
  const w = wordsOf(p, f), t = p.tribes[f.tribe];
  if (f.rank === 0) {
    f.calling = main(f);
    f.rank = 1;
    f.since = tick;
    if (!worthTelling(p, t)) return;
    const d = CALLINGS[f.calling], late = t.age >= 11 && d.modern, master = f.master >= 0 ? p.names[f.master] : '';
    chronicle.add(tick, `${f.name}, de ${w.c}, ${recap(f)}. ${anew(p, `figure-${f.calling}${late ? '-late' : ''}`, (late || d.born).map((s) => s(w)))}${master ? ` C’est l’élève de ${master}.` : ''}`, t.id, about(f));
    return;
  }
  f.rank++;
  const legend = f.rank === 3;
  chronicle.add(tick, `${anew(p, legend ? 'figure-legende' : 'figure-partout', (legend ? LEGEND : KNOWN).map((s) => s(w)))}${legend ? name(p, f) : ''}`, t.id, about(f));
}

function pass(p: People, f: Figure, chronicle: Chronicle, tick: number): void {
  f.died = tick;
  f.age = p.age[f.who];
  if (!f.rank) return;
  const w = wordsOf(p, f), t = p.tribes[f.tribe], heir = f.pupil >= 0 && p.alive[f.pupil] === 1;
  f.echo = tick + (heir ? 12 : 5) * YEAR;
  if (t.population <= 0) return;
  const years = Math.floor(f.age), named = f.rank >= 2 ? name(p, f) : '';
  if (f.rank < 2 && !worthTelling(p, t)) return;
  chronicle.add(tick, `${f.name}, ${callingName(f.calling, f.male, t.age)} de ${w.c}, ${years >= 60 ? 's’éteint' : 'meurt'} à ${years} ans. ${anew(p, `adieu-${f.calling}`, CALLINGS[f.calling].dies.map((s) => s(w)))}${named}`, t.id, about(f));
}

/** Elle vit ailleurs, à présent. */
function follow(p: People, f: Figure, chronicle: Chronicle, tick: number): void {
  const A = p.tribes[f.tribe], B = p.tribes[p.tribe[f.who]];
  f.tribe = B.id;
  // (Quand tout un peuple en rejoint un autre, ou que l'on est emmené de force, ce n'est pas elle qui part.)
  if (!f.rank || A.population <= 0 || p.status[f.who] || p.exiles.some((e) => e.who === f.who) || /exil/.test(f.deeds.at(-1)?.what ?? '') || !worthTelling(p, A, B)) return;
  const a = `la tribu ${A.name}`, b = `la tribu ${B.name}`, one = callingWords(p, f), le = f.male ? 'le' : 'la';
  chronicle.add(tick, anew(p, 'figure-part', [
    `${f.name} s’installe chez ${b}. Chez ${a}, on dit que ce n’est pas une grande perte, et on le dit un peu trop souvent.`,
    `Chez ${b}, on gagne ${one}. Chez ${a}, on ${le} perd : ${f.name} a changé de toit, et emporte son nom avec ${f.male ? 'lui' : 'elle'}.`,
    `${f.name} tourne au coin du chemin avec une charrette et beaucoup d’avenir. Désormais, il faudra aller chez ${b} pour ${le} voir, et non plus chez ${a}.`,
  ]), B.id, about(f));
}

const KEEN: Record<CallingId, (p: People, i: number) => number> = {
  capitaine: (p, i) => p.drive[i] - p.caution[i], champion: (p, i) => p.drive[i] - p.caution[i], chasseur: (p, i) => p.drive[i] - p.caution[i],
  savant: (p, i) => p.curiosity[i], voyageur: (p, i) => p.curiosity[i] - p.caution[i], artiste: (p, i) => p.curiosity[i], prospecteur: (p, i) => p.curiosity[i],
  batisseur: (p, i) => p.drive[i], guerisseur: (p, i) => p.generosity[i], juste: (p, i) => p.generosity[i], guide: (p, i) => p.sociability[i],
};
/** À partir d'un certain âge, on aimerait que quelqu'un continue. */
function teach(p: People, f: Figure, chronicle: Chronicle, tick: number, month: number): void {
  const e = f.pupil;
  if (e >= 0 && p.alive[e]) {
    // Ce que l'on apprend d'une figure compte comme si l'on avait déjà commencé.
    const g = figureOf(p, e) ?? begin(p, e, f.calling), had = g.marks[f.calling] ?? 0;
    g.master = f.who;
    if (had < 0.9) (g.marks[f.calling] = had + 0.02), (g.score += 0.02);
    return;
  }
  if (p.age[f.who] < 35 || hash(f.who, month) > 0.1) return;
  const young = (p.members[f.tribe] ?? []).filter((i) => p.alive[i] && p.age[i] >= 13 && p.age[i] < 25 && !p.status[i] && p.army[i] < 0 && !figureOf(p, i)?.rank && (figureOf(p, i)?.master ?? -1) < 0);
  if (!young.length) return;
  const keen = KEEN[f.calling], kin = (i: number) => (p.mother[i] === f.who || p.father[i] === f.who ? 0.25 : 0);
  f.pupil = young.reduce((a, b) => (keen(p, b) + kin(b) > keen(p, a) + kin(a) ? b : a));
  if ((f.rank < 2 && hash(f.who, 5) > 0.4) || !worthTelling(p, p.tribes[f.tribe])) return;
  const w = wordsOf(p, f), s = p.names[f.pupil], age = Math.floor(p.age[f.pupil]);
  chronicle.add(tick, anew(p, 'figure-eleve', [
    `${f.name} prend ${s} avec ${w.lui} : ${age} ans, et une façon de regarder qui lui rappelle quelqu’un.`,
    `Depuis un mois, ${s} porte les affaires de ${f.name} et pose trop de questions. ${f.name} fait semblant de s’en plaindre.`,
    `${f.name} cherchait à qui tout dire avant de l’oublier. Ce sera ${s}, ${age} ans.`,
  ]), f.tribe, about(f));
}

/** Ce qu'elles changent autour d'elles, mois après mois (le reste est là où l'on se bat, cherche, bâtit, chasse, soigne et creuse : voir `gift`). */
function spread(p: People, tick: number): void {
  for (const t of p.tribes) {
    const g = p.figures.gifts[t.id];
    if (!g || t.population <= 0) continue;
    const calm = 0.03 * (g.artiste ?? 0) + 0.02 * (g.guide ?? 0) + 0.03 * (g.juste ?? 0);
    if (calm) t.grudge *= 1 - calm;
    if (g.guide) for (const v of p.tribes) if (v.overlord === t.id && v.population > 0) v.strain = Math.max(0, v.strain - 0.012 * g.guide);
    if (g.champion) for (const i of p.members[t.id] ?? []) p.boredom[i] *= 1 - 0.3 * g.champion;
    for (const o of p.tribes) {
      if (o === t || o.population <= 0 || o.relations[t.id] === undefined) continue;
      if (g.artiste) remember(o, t, 'artiste', 0.02 * g.artiste, 'ils ont quelqu’un que l’on vient écouter et regarder de loin', tick, 0.4);
      if (g.champion) remember(o, t, 'champion', 0.012 * g.champion, 'on aime leur champion, même ici', tick, 0.3);
      // Ce que l'on se reproche s'use des deux côtés.
      if (g.juste && !t.atWar.includes(o.id)) {
        if (o.relations[t.id] < 0) o.relations[t.id] = Math.min(0, o.relations[t.id] + 0.012 * g.juste);
        if ((t.relations[o.id] ?? 0) < 0) t.relations[o.id] = Math.min(0, t.relations[o.id] + 0.012 * g.juste);
      }
    }
  }
}

/** Une planète d'avant ce livre a déjà ses gens connus : les plus respectés, pour ce que l'on dit d'eux. */
function awaken(p: People, tick: number): void {
  const F = p.figures;
  F.since = tick;
  for (const f of F.list) for (const d of f.deeds) d.tick ||= tick;
  if (tick < 5 * YEAR) return;
  const known = [...p.fame.keys()].filter((i) => p.fame[i] && p.alive[i] && p.age[i] >= 18 && p.prestige[i] >= 2 && !(p.tribes[p.tribe[i]].age >= 7 && /chasseu/.test(p.fame[i])) && wayOf(p.fame[i]) && !figureOf(p, i));
  const kinds = new Map<CallingId, number>();
  for (const i of known.sort((a, b) => p.prestige[b] - p.prestige[a] || a - b).slice(0, 60)) {
    // (Trois meneurs, pas dix : il y a d'autres façons d'être connu. Les autres devront refaire leurs preuves.)
    const calling = wayOf(p.fame[i])!.calling, n = kinds.get(calling) ?? 0, big = n < 3 && F.list.filter((o) => o.rank).length < 9 && p.tribes[p.tribe[i]].population >= 40 && room(p, p.tribe[i], calling);
    const f = begin(p, i, calling);
    if (big) kinds.set(calling, n + 1), (f.rank = 1), (f.since = tick);
    f.score = f.marks[calling] = big ? Math.min(3, 1.5 + 0.15 * p.prestige[i]) : 0.8;
    f.deeds.push({ what: p.fame[i], tick: -1, n: 1 });
  }
}

/** Chaque matin : qui l'on perd, qui part, de qui l'on se met à parler. */
export function dailyFigures(p: People, chronicle: Chronicle, tick: number, day: number): void {
  const F = p.figures;
  F.now = tick;
  if (F.since < 0) awaken(p, tick);
  for (const f of F.list) {
    if (f.died >= 0) continue;
    f.name = p.names[f.who];
    if (!p.alive[f.who]) pass(p, f, chronicle, tick);
    else {
      if (p.tribe[f.who] !== f.tribe) follow(p, f, chronicle, tick);
      const next = f.rank + 1;
      if (next > 3 || f.score < NEED[next] || p.age[f.who] < 14 || (f.rank && tick - f.since < WAIT[next] * YEAR)) continue;
      if (f.rank || room(p, f.tribe, main(f))) rise(p, f, chronicle, tick);
    }
  }
  if (day % 30 === 11) {
    const month = Math.floor(day / 30);
    for (const f of [...F.list]) if (f.died < 0) {
      if (f.rank) teach(p, f, chronicle, tick, month);
      // On oublie vite quelqu'un dont on parlait à peine.
      else if (f.master < 0) (f.score *= 0.996), Object.keys(f.marks).forEach((k) => (f.marks[k as CallingId]! *= 0.996));
    }
    prune(F);
    spread(p, tick);
  }
  F.gifts = {};
  for (const f of F.list) {
    if (!f.rank || (f.died >= 0 && f.echo <= tick)) continue;
    const g = (F.gifts[f.tribe] ??= {});
    g[f.calling] = Math.max(g[f.calling] ?? 0, WORTH[f.rank] * (f.died < 0 ? 1 : ECHO));
  }
}

/** Le livre ne garde pas tout : les noms dont on ne parle plus, puis les morts les moins connus. */
function prune(F: Figures): void {
  const keep = (list: Figure[], n: number) => new Set(list.sort((a, b) => b.rank - a.rank || b.score - a.score).slice(0, n));
  const hopes = keep(F.list.filter((f) => !f.rank && f.died < 0 && (f.score >= 0.2 || f.master >= 0)), HOPES), dead = keep(F.list.filter((f) => f.rank && f.died >= 0), DEAD);
  F.list = F.list.filter((f) => (f.rank && f.died < 0) || hopes.has(f) || dead.has(f));
}

/** Deux capitaines viennent de se battre. S'ils se retrouvent, on commence à le raconter. */
export function faced(p: People, winner: number, loser: number, chronicle: Chronicle, tick: number): void {
  if (winner < 0 || loser < 0) return;
  const F = p.figures, key = `${Math.min(winner, loser)}-${Math.max(winner, loser)}`, n = (F.duels[key] = (F.duels[key] ?? 0) + 1), W = p.names[winner], L = p.names[loser];
  if (p.health[winner] <= 0) return;
  if (p.health[loser] <= 0 && standingAs(p, loser, 'capitaine')) {
    delete F.duels[key];
    return chronicle.add(tick, anew(p, 'figure-tombe', [
      `${W} fait rendre le corps de ${L} avec son arme et ses bottes. Se battre contre quelqu’un, c’est aussi le connaître.`,
      `Ce soir-là, ${W} ne fête rien. « J’aurais préféré gagner contre ${L} encore une fois ou deux. »`,
    ]), p.tribe[winner], { who: loser, sign: 'swords' });
  }
  if (n < 2) return;
  const nth = ['', '', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième'][n] ?? `${n}e`;
  chronicle.add(tick, anew(p, 'figure-duel', [
    `C’est la ${nth} fois que ${W} et ${L} se trouvent face à face. Aujourd’hui, c’est ${W}. On raconte qu’avant de commencer, ils se sont salués.`,
    `${L} avait tout prévu, sauf ${W}. À la ${nth} rencontre, on commence à se connaître mieux que des voisins.`,
    `${nth.charAt(0).toUpperCase()}${nth.slice(1)} bataille entre ${W} et ${L}. Des deux côtés, on parie sur la prochaine.`,
  ]), p.tribe[winner], { who: winner, sign: 'swords' });
}

/** Ce que l'affichage reçoit d'une figure. */
export interface FigureView {
  id: number;
  who: number;
  name: string;
  male: boolean;
  age: number;
  tribe: number;
  calling: CallingId;
  rank: number;
  since: number;
  died: number;
  deeds: FigureDeed[];
  named: string;
  master: string;
  /** Son élève, et qui c'est s'il vit encore (-1 sinon). */
  pupil: string;
  pupilId: number;
}
export const figuresView = (p: People): FigureView[] =>
  p.figures.list.filter((f) => f.rank > 0).map((f) => ({
    id: f.id, who: f.who, name: f.name, male: f.male, age: f.died < 0 ? p.age[f.who] : f.age, tribe: f.tribe, calling: f.calling, rank: f.rank, since: f.since, died: f.died, deeds: f.deeds, named: f.named,
    master: f.master >= 0 ? p.names[f.master] : '', pupil: f.pupil >= 0 ? p.names[f.pupil] : '', pupilId: f.pupil >= 0 && p.alive[f.pupil] ? f.pupil : -1,
  }));

