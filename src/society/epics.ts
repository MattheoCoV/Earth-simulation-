import { bygone } from '../modern/state';
import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { KNOWS } from '../mind/learning';
import { isVillage, scribes } from './cohesion';
import { allied, atWar, remember } from './diplomacy';
import { famed, honor } from './prestige';
import { roadBetween } from './realm';
import { understanding } from './speech';

/**
 * Les grandes histoires.
 *
 * Lois du monde :
 * - ce que quelqu'un a fait de grand se raconte. Quand il est mort depuis quelque temps, un poète peut en faire un chant :
 *   ce qui a un rythme se retient, et passe de bouche en bouche bien plus longtemps qu'un simple récit ;
 * - personne ne chante deux fois la même chose. En Yougoslavie, dans les années 1930, on a enregistré des chanteurs qui ne savaient pas
 *   lire : ils recomposaient des milliers de vers à chaque fois. D'année en année, et d'un peuple à l'autre, le héros grandit ;
 * - un chant voyage avec ceux qui commercent, qui se marient, qui vont aux jeux. Il lui faut quelqu'un qui sache chanter, et des gens
 *   qui comprennent les mots. Chez l'ennemi, le même héros devient un brigand ;
 * - des peuples qui chantent les mêmes histoires se sentent un peu parents ;
 * - une cité ne garde que quelques chants, et oublie les autres. Mais celui que l'on écrit ne change plus, et ne se perd plus.
 */

export type Theme = 'guerre' | 'mer' | 'jeux' | 'chasse' | 'sagesse' | 'don';

/** Quelqu'un dont on parlera peut-être encore. */
export interface Hero {
  name: string;
  male: boolean;
  deed: string;
  weight: number;
  died: number;
}

/** Un chant tel qu'un peuple le connaît. */
export interface Sung {
  /** Combien l'histoire a grandi : 0 (ce qui s'est passé) à 3. */
  grown: number;
  /** À quel point on le sait encore, 0..1. */
  strength: number;
  /** Ici, le héros est un brigand. */
  hostile: boolean;
  /** Quand on l'a écrit (-1 : jamais). */
  written: number;
}

export interface Epic {
  title: string;
  hero: Hero;
  theme: Theme;
  /** Le peuple du héros, et le poète. */
  tribe: number;
  poet: string;
  born: number;
  /** Peuple par peuple. */
  sung: Record<number, Sung>;
  /** Le plus grand nombre de peuples qui l'ont chanté en même temps, et ce que la chronique en a déjà dit. */
  most: number;
  told: number;
}

const YEAR = 360 * TICKS_PER_DAY;
/** Ce qu'un peuple garde en tête, ce que le monde entier garde. */
const REPERTOIRE = 3, WORLD = 24;
/** On n'attend pas éternellement un poète. */
const FORGOTTEN = 40 * YEAR;
const TOLD_HOSTILE = 1, TOLD_WRITTEN = 2, TOLD_ORPHAN = 4;

export function freshEpics() {
  return {
    /** Ses morts dont on parle encore, en attendant un poète. */
    heroes: [] as Hero[],
  };
}
export type EpicState = ReturnType<typeof freshEpics>;

/** Ce que vaut un geste pour un poète, et le genre de chant qu'il en tire. */
const DEEDS: [RegExp, Theme, number][] = [
  [/bataille|armée|siège|raid|attaque|a pris (?!des bêtes|le pouvoir)|a soumis/, 'guerre', 0.9],
  [/captifs|loi|sagesse|mis fin à une guerre|grand feu|Terre est ronde|nuit en plein jour/, 'sagesse', 0.9],
  [/de l’autre côté de la mer|traversé la mer|navire|voile|pirogue/, 'mer', 0.9],
  [/aux jeux de/, 'jeux', 0.6],
  [/chass/, 'chasse', 0.3],
  [/^a (uni|donné|achevé|mené les)/, 'don', 0.5],
  [/^a /, 'don', 0.55],
];

const TITLES: Record<Theme, string[]> = {
  guerre: ['la Colère de', 'le Bouclier de', 'la Chanson de'],
  mer: ['le Voyage de', 'le Retour de', 'la Voile de'],
  jeux: ['la Couronne de', 'la Course de'],
  chasse: ['la Chasse de', 'la Bête et l’Arc de'],
  sagesse: ['la Parole de', 'les Sept Conseils de'],
  don: ['le Don de', 'le Songe de'],
};

/** Ce que l'histoire devient, à mesure qu'elle passe d'une bouche à l'autre. */
const GROWTH: Record<Theme, ((il: string) => string)[]> = {
  guerre: [(il) => `${il} se bat maintenant seul contre cent`, () => 'le combat dure neuf jours, et le soleil s’arrête pour le regarder', (il) => `aucune lance ne peut l’entamer : ${il} a une déesse pour mère`],
  mer: [() => 'la mer y est noire et pleine de monstres', (il) => `${il} descend au rivage des morts, et en revient`, () => 'les vents eux-mêmes lui obéissent'],
  jeux: [(il) => `${il} y court plus vite que les chevaux`, () => 'le sable ne garde pas la trace de ses pas', () => 'un dieu lui prête ses sandales'],
  chasse: [() => 'la bête y a la taille d’une colline', () => 'le monstre a maintenant sept têtes', () => 'ses flèches sont devenues des étoiles'],
  sagesse: [() => 'dès les premiers mots, les bêtes se taisent', (il) => `${il} vit trois fois la vie d’un homme`, () => 'une divinité lui dicte chaque phrase'],
  don: [(il) => `${il} l’a d’abord vu en rêve`, () => 'c’est un oiseau qui le lui apprend', (il) => `${il} le vole aux dieux pour le donner aux siens`],
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const quote = (e: Epic) => `« ${e.title} »`;
export const twist = (e: Pick<Epic, 'theme' | 'hero'>, s: Pick<Sung, 'grown'>): string => (s.grown < 1 ? '' : GROWTH[e.theme][Math.min(2, Math.floor(s.grown) - 1)](e.hero.male ? 'il' : 'elle'));
/** Les chants qu'elle sait, du plus vivant au plus effacé. */
export const songsOf = (p: People, t: Tribe) => p.epics.filter((e) => e.sung[t.id]).sort((a, b) => b.sung[t.id].strength - a.sung[t.id].strength);
/** Un chant de guerre à la gloire d'un des siens : on ouvre moins vite ses portes. */
export const stirring = (p: People, t: Tribe) => p.epics.some((e) => e.theme === 'guerre' && e.sung[t.id] && !e.sung[t.id].hostile);
export const sharedSongs = (p: People, A: Tribe, B: Tribe) => p.epics.filter((e) => e.sung[A.id] && e.sung[B.id] && e.sung[A.id].hostile === e.sung[B.id].hostile).length;

/** Quelqu'un vient de mourir : a-t-il fait de quoi être chanté ? */
export function mournHero(p: People, i: number, t: Tribe, tick: number): void {
  const deed = p.fame[i];
  if (!deed || p.age[i] < 14) return;
  const found = DEEDS.find(([r]) => r.test(deed));
  if (!found) return;
  const weight = found[2] + 0.15 * Math.min(3, p.prestige[i]) + (t.ruler === i ? 0.15 : 0);
  if (weight < 0.45) return;
  t.heroes.push({ name: p.names[i], male: p.sex[i] === 1, deed, weight, died: tick });
  t.heroes = t.heroes.sort((a, b) => b.weight - a.weight).slice(0, 4);
}

/** Qui chante le mieux. */
function poetOf(p: People, t: Tribe): number {
  let best = -1, top = 0;
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || p.age[i] < 18 || p.know.music[i] < KNOWS) continue;
    const s = 0.8 * p.know.music[i] + 0.4 * p.sociability[i] + 0.4 * p.curiosity[i];
    if (s > top) (top = s), (best = i);
  }
  return best;
}

/** Une fois par mois. */
export function dailyEpics(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  if (day % 30 !== 19) return;
  const alive = p.tribes.filter((t) => t.population > 0), poets = new Map<number, number>();
  for (const t of alive) poets.set(t.id, t.found.includes('music') ? poetOf(p, t) : -1);
  for (const t of alive) {
    if (t.heroes.length) t.heroes = t.heroes.filter((h) => tick - h.died < FORGOTTEN);
    const poet = poets.get(t.id)!;
    if (poet >= 0) compose(p, t, poet, rng, chronicle, tick);
  }
  for (const e of [...p.epics]) {
    age(p, e, poets, rng, chronicle, tick);
    travel(p, e, alive, poets, rng, chronicle, tick);
  }
  if (day % 360 === 19) kinship(p, alive, tick);
}

/** Un soir, quelqu'un met une vie entière en vers. */
function compose(p: People, t: Tribe, poet: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const hero = t.heroes.find((h) => tick - h.died > 2 * YEAR);
  if (!hero) return;
  const own = p.epics.filter((e) => e.tribe === t.id).length, talent = 0.4 + 0.5 * p.know.music[poet] + 0.3 * p.curiosity[poet];
  if (!rng.chance(0.003 * hero.weight * talent * (isVillage(t) ? 1 : 0.5) * ((1 - clamp01(p.epics.length / WORLD)) / (1 + own)))) return;
  sing(p, t, hero, p.names[poet], rng, chronicle, tick);
  honor(p, poet, 0.5, `a chanté ${p.epics[p.epics.length - 1].title}`);
}

export function sing(p: People, t: Tribe, hero: Hero, poet: string, rng: Rng, chronicle: Chronicle, tick: number): Epic {
  const theme = DEEDS.find(([r]) => r.test(hero.deed))?.[1] ?? 'don', names = TITLES[theme].filter((s) => !p.epics.some((e) => e.title.startsWith(s)));
  const pick = (names.length ? names : TITLES[theme])[rng.int((names.length ? names : TITLES[theme]).length)];
  const vowel = /^[AEIOUÀÂÉÈÊÎÔ]/.test(hero.name);
  const e: Epic = { title: `${vowel ? pick.replace(/de$/, "d'") : `${pick} `}${hero.name}`, hero, theme, tribe: t.id, poet, born: tick, sung: { [t.id]: { grown: 0, strength: 0.7, hostile: false, written: -1 } }, most: 1, told: 0 };
  t.heroes = t.heroes.filter((h) => h !== hero);
  const first = !p.epics.length;
  p.epics.push(e);
  const since = Math.round((tick - hero.died) / YEAR);
  chronicle.add(
    tick,
    `${poet}, de la tribu ${t.name}, chante toute une nuit ${hero.name}, ${famed(hero.deed)}, ${famed(hero.deed).startsWith('qui ') ? 'et ' : ''}que la mort a ${hero.male ? 'pris' : 'prise'} il y a ${since} ans. Au matin, les enfants en savent déjà des morceaux : c'est ${quote(e)}.${first ? ' Une vie entière tient maintenant dans un chant.' : ''}`,
    t.id,
  );
  trim(p, t);
  return e;
}

/** On ne garde en tête que quelques chants : les autres s'effacent (sauf ceux que l'on a écrits). */
function trim(p: People, t: Tribe): void {
  const heard = songsOf(p, t).filter((e) => e.sung[t.id].written < 0);
  for (const e of heard.slice(REPERTOIRE)) e.sung[t.id].strength -= 0.02;
}

/** Un mois passe : on le chante, il grandit, on l'écrit, ou on l'oublie. */
function age(p: People, e: Epic, poets: Map<number, number>, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const key of Object.keys(e.sung)) {
    const id = Number(key), t = p.tribes[id], s = e.sung[id];
    if (!t || t.population <= 0) {
      delete e.sung[id];
      continue;
    }
    const poet = poets.get(id) ?? -1;
    if (s.written >= 0) s.strength = Math.min(1, s.strength + 0.01);
    else {
      s.strength = Math.min(1, s.strength + (poet >= 0 ? 0.008 : -0.012));
      s.grown = Math.min(3, s.grown + 0.0025);
      if (s.strength > 0.5 && tick - e.born > 8 * YEAR && scribes(p, t) && rng.chance(0.012)) write(p, e, t, s, chronicle, tick);
    }
    // Se retrouver dans la même histoire apaise un peu.
    if (!s.hostile) t.grudge = Math.max(0, t.grudge - 0.002);
    if (s.strength <= 0) delete e.sung[id];
    else trim(p, t);
  }
  const left = Object.keys(e.sung).map(Number);
  e.most = Math.max(e.most, left.length);
  if (!left.length) {
    p.epics = p.epics.filter((x) => x !== e);
    chronicle.add(tick, `Plus personne ne sait ${quote(e)} en entier${e.most > 1 ? `, que ${e.most} peuples ont chanté` : ''}. ${e.hero.name} meurt une seconde fois.`, e.tribe);
  } else if (p.tribes[e.tribe].population <= 0 && !(e.told & TOLD_ORPHAN)) {
    e.told |= TOLD_ORPHAN;
    const host = p.tribes[left[0]];
    chronicle.add(tick, `La tribu ${p.tribes[e.tribe].name} n'existe plus. Mais chez la tribu ${host.name}, le soir, on chante encore ${quote(e)}, et son nom avec.`, host.id);
  }
}

function write(p: People, e: Epic, t: Tribe, s: Sung, chronicle: Chronicle, tick: number): void {
  s.written = tick;
  const first = !p.epics.some((x) => x !== e && Object.values(x.sung).some((o) => o.written >= 0));
  if (e.told & TOLD_WRITTEN) return;
  e.told |= TOLD_WRITTEN;
  const how = twist(e, s);
  if (bygone(t)) return void chronicle.add(tick, `Une jeune femme de ${t.city || `la tribu ${t.name}`} pose une machine qui tourne devant un vieux chanteur, et lui demande ${quote(e)}${how ? ` (${how})` : ''}. Il s’arrête deux fois pour tousser. Cette version-là, avec la toux, ne changera plus.`, t.id);
  chronicle.add(tick, `Des scribes de ${t.city || `la tribu ${t.name}`} écrivent ${quote(e)} sous la dictée d'un vieux chanteur${how ? ` (${how})` : ''}. ${first ? 'Jusqu’ici, on ne gravait que des comptes et des lois. ' : ''}Cette version-là ne changera plus.`, t.id);
}

/** Un chant passe chez un voisin. */
function travel(p: People, e: Epic, alive: Tribe[], poets: Map<number, number>, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const key of Object.keys(e.sung)) {
    const A = p.tribes[Number(key)];
    for (const B of alive) {
      if (e.sung[B.id] || (poets.get(B.id) ?? -1) < 0) continue;
      const r = B.relations[A.id];
      if (r === undefined) continue;
      const near = 0.3 + clamp01(r) + roadBetween(A, B) + (allied(A, B) ? 0.5 : 0);
      if (rng.chance(0.0022 * near * e.hero.weight * (0.15 + understanding(A, B)))) adopt(p, e, A, B, chronicle, tick);
    }
  }
}

export function adopt(p: People, e: Epic, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number): void {
  const home = p.tribes[e.tribe], from = e.sung[A.id];
  const hostile = from.hostile || (B !== home && home.population > 0 && (atWar(B, home) || (B.relations[home.id] ?? 0) < -0.3));
  e.sung[B.id] = { grown: Math.min(3, from.grown + 0.5), strength: 0.45, hostile, written: -1 };
  trim(p, B);
  const n = Object.keys(e.sung).length;
  if (hostile) {
    remember(home, B, 'chant', -0.06, `ils font de ${e.hero.name} un brigand`, tick, 0.3);
    if (e.told & TOLD_HOSTILE) return;
    e.told |= TOLD_HOSTILE;
    chronicle.add(tick, `La tribu ${B.name} chante aussi ${quote(e)}, mais autrement : dans sa version, ${e.hero.name} est ${e.hero.male ? 'un brigand' : 'une brigande'}, et l'on rit quand ${e.hero.male ? 'il' : 'elle'} meurt.`, B.id);
  } else if (n > e.most && (n === 3 || n === 6 || n === 10)) {
    const how = twist(e, e.sung[B.id]);
    chronicle.add(tick, `${n} peuples chantent maintenant ${quote(e)}, et aucun ne raconte la même fin.${how ? ` Chez la tribu ${B.name}, ${how}.` : ''}`, e.tribe);
  }
  e.most = Math.max(e.most, n);
}

/** Aux grands jeux, le prix du chant : tout le monde repart avec l'air en tête. Renvoie une phrase, ou rien. */
export function recite(p: People, singer: number, all: Tribe[], rng: Rng, chronicle: Chronicle, tick: number): string {
  const A = p.tribes[p.tribe[singer]], e = songsOf(p, A)[0];
  if (!e) return '';
  let n = 0;
  for (const B of all) {
    if (B === A || e.sung[B.id] || !B.found.includes('music') || !rng.chance(0.35)) continue;
    adopt(p, e, A, B, chronicle, tick);
    n++;
  }
  return n ? `${p.names[singer]} remporte le prix du chant avec ${quote(e)}, et ${n > 1 ? `${n} peuples de plus repartent` : 'un peuple de plus repart'} en le fredonnant.` : '';
}

/** Une fois par an : ceux qui chantent les mêmes histoires se sentent parents. */
function kinship(p: People, alive: Tribe[], tick: number): void {
  for (const A of alive)
    for (const B of alive)
      if (A !== B && A.relations[B.id] !== undefined && sharedSongs(p, A, B)) remember(A, B, 'chant', 0.05, 'nous chantons les mêmes histoires', tick, 0.4);
}

/** Des familles qui s'en vont emportent leurs chants. */
export function carrySongs(p: People, from: Tribe, to: Tribe): void {
  for (const e of p.epics) if (e.sung[from.id]) e.sung[to.id] = { ...e.sung[from.id], written: -1 };
}

// --- Pour la fiche de tribu ---

export interface SongView {
  title: string;
  hero: string;
  deed: string;
  /** Le peuple du héros (son nom), et si c'est elle. */
  from: string;
  own: boolean;
  hostile: boolean;
  twist: string;
  written: boolean;
  /** Combien de peuples le chantent. */
  peoples: number;
}

export function songsView(p: People, t: Tribe): SongView[] {
  return songsOf(p, t)
    .slice(0, 4)
    .map((e) => ({ title: e.title, hero: e.hero.name, deed: famed(e.hero.deed), from: p.tribes[e.tribe].name, own: e.tribe === t.id, hostile: e.sung[t.id].hostile, twist: twist(e, e.sung[t.id]), written: e.sung[t.id].written >= 0, peoples: Object.keys(e.sung).length }));
}
