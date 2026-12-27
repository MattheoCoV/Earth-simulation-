import { leaderOf, type People, type Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Simulation } from '../core/simulation';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../core/time';
import { AMBITION_IDS, AMBITIONS, type AmbitionId, type AmbitionKind } from './ambitions';
import { ADVICE_IDS, type AdviceId, type Attempt, freshChosen, type Goal, heeds } from './wishes';
import { giveBreath } from './deeds';
import { strength } from './diplomacy';
import { LAURELS } from './laurels';
import { head, will } from './polity';
import { bygone } from '../modern/state';

/**
 * Votre peuple : on en choisit un, et l'on espère avec lui.
 *
 * Lois du monde :
 * - choisir ne donne aucun ordre. Personne ne sait qu'il est choisi, et la planète vivrait pareil sans nous ;
 * - une ambition se propose, se tente, réussit ou passe : réussie, elle donne du souffle, et elle reste écrite ;
 * - on peut souffler une idée à celui qui commande, la nuit. Au matin, il la croit de lui, ou il l'a oubliée : cela dépend de son caractère,
 *   de ce que vit son peuple, et de ce que nos idées ont donné jusqu'ici ;
 * - une idée suivie change vraiment des choses, pendant huit ans, et chacune a son revers.
 */
interface AdviceFacts {
  name: string;
  icon: string;
  /** Ce que cela change, et ce que cela coûte. */
  gives: string;
  /** Il se réveille avec l'idée ; il se réveille sans. `who` : « le chef Oum de Bral ». */
  yes: ((who: string, c: string) => string)[];
  no: string[];
}
export const ADVICES: Record<AdviceId, AdviceFacts> = {
  grandir: {
    name: 'Grandir', icon: 'users', gives: 'Plus d’enfants, et des familles qui viennent de loin. Il faudra les nourrir.',
    yes: [
      (who, c) => `${who} a rêvé d’une table si longue que l’on n’en voyait pas le bout. Le lendemain, on parle à ${c} de berceaux, de maisons à bâtir et de portes à laisser ouvertes.`,
      (who, c) => `${who} se réveille en comptant des enfants. À ${c}, toute famille qui arrive aura un toit avant l’hiver.`,
    ],
    no: ['On a déjà du mal à remplir les bols', 'Il y avait trop d’enfants dans ce rêve : on s’en réveille fatigué'],
  },
  commercer: {
    name: 'Commercer', icon: 'coins', gives: 'Les étals rapportent un cinquième de plus. On néglige un peu les armes.',
    yes: [
      (who, c) => `${who} a rêvé de routes qui se croisaient toutes devant sa porte. À ${c}, on élargit la place du marché, et l’on apprend à dire bonjour dans la langue des voisins.`,
      (who, c) => `« Une épée se vend une fois, le sel se vend tous les ans. » ${who} ne sait pas d’où lui vient cette phrase, et la répète toute la journée. ${c} sort ses balances.`,
    ],
    no: ['Les marchands parlent trop, dit-on', 'Vendre quoi, et à qui ? On s’est rendormi là-dessus'],
  },
  armer: {
    name: 'S’armer', icon: 'shield', gives: 'Des hommes mieux entraînés, un dixième plus forts. Les marchés rapportent moins.',
    yes: [
      (who, c) => `${who} a rêvé d’une colline, et de lances derrière la colline. Dès l’aube, on s’entraîne devant ${c}, sans que personne ose demander contre qui.`,
      (who, c) => `${who} n’a pas dormi. Au matin, il y a une garde de plus à chaque porte de ${c}, et les forges ne s’éteignent plus.`,
    ],
    no: ['Une épée attire la guerre comme le miel les mouches, dit-on', 'C’était un rêve de bataille, et il finissait mal'],
  },
  apprendre: {
    name: 'Apprendre', icon: 'book-open', gives: 'On cherche et l’on invente un septième plus vite. On a moins le temps d’avoir des enfants.',
    yes: [
      (who, c) => `${who} a rêvé d’une question, et ne se rappelle plus la réponse. À ${c}, on interroge les vieux, les voyageurs et les livres, dans cet ordre.`,
      (who, c) => `${who} demande à un enfant de ${c} comment marche une chose toute simple. Personne ne sait. On décide que cela ne peut plus durer.`,
    ],
    no: ['On a toujours fait comme cela, et l’on n’en est pas mort', 'Dans ce rêve, il y avait une bibliothèque, et l’on en cherchait la sortie'],
  },
  apaiser: {
    name: 'Apaiser', icon: 'handshake', gives: 'On n’attaque plus personne, les colères retombent, et la paix se signe plus vite. On se défend un peu moins bien.',
    yes: [
      (who, c) => `${who} a rêvé d’un ennemi, et l’ennemi avait froid. On écrit de ${c} trois lettres que l’on aurait dû écrire depuis longtemps.`,
      (who, c) => `${who} a fait rendre une vache volée, sans donner d’explication. À ${c}, on trouve l’exemple dangereux, puis on le suit.`,
    ],
    no: ['Pardonner, oui, mais après avoir gagné', 'C’était un rêve de paix, et il a laissé de mauvaise humeur'],
  },
};

/** Une idée suivie dure huit ans ; on lui reparle au bout de trois, ou d'un an s'il n'a pas écouté. */
const FOLLOWED = 8, AGAIN = 3, RETRY = 1;
export const ADVICE_COST = 2, REFUSAL_COST = 1;
/** De nouvelles ambitions tous les quatre ans si l'on n'en a choisi aucune. */
const FRESH = 4, KEPT = 30;
const LOOK = 5 * TICKS_PER_DAY;

/** On choisit ce peuple (-1 : aucun). */
export function choose(s: Simulation, id: number): void {
  const t = s.people.tribes[id];
  s.people.chosen = freshChosen();
  if (!t || t.population <= 0) return;
  Object.assign(s.people.chosen, { tribe: id, since: s.tick });
  propose(s);
}

/** Trois ambitions de sortes différentes, qui ont un sens aujourd'hui. Toujours les mêmes pour le même jour : rien n'est tiré au sort dans la partie. */
export function propose(s: Simulation): void {
  const p = s.people, c = p.chosen, t = p.tribes[c.tribe], recent = new Set(c.done.slice(-3).map((d) => d.id));
  const all: { goal: Goal; score: number; kind: AmbitionKind }[] = [];
  AMBITION_IDS.forEach((id, k) => {
    const d = AMBITIONS[id], a = d.offer(p, t, s.world.width, s.tick);
    if (!a) return;
    const goal: Goal = { id, of: -1, from: 0, to: 1, ...a, since: s.tick, until: s.tick + d.years * TICKS_PER_YEAR };
    if (d.value(p, t, goal, s.tick) >= goal.to || d.lost?.(p, t, goal)) return;
    all.push({ goal, kind: d.kind, score: hash(t.id * 131 + k, Math.floor(s.tick / LOOK)) + 0.12 * d.breath - (recent.has(id) ? 0.7 : 0) });
  });
  all.sort((a, b) => b.score - a.score);
  const out: typeof all = [];
  for (const o of all) if (out.length < 3 && !out.some((x) => x.kind === o.kind)) out.push(o);
  for (const o of all) if (out.length < 3 && !out.includes(o)) out.push(o);
  c.offers = out.map((o) => o.goal);
  c.offered = s.tick;
}

/** On retient l'une des ambitions proposées, ou l'on renonce à celle que l'on avait (-1). */
export function aim(s: Simulation, k: number): void {
  const c = s.people.chosen;
  if (c.tribe < 0) return;
  if (k < 0) {
    c.goal = null;
    return propose(s);
  }
  const g = c.offers[k];
  if (!g || c.goal) return;
  c.goal = { ...g, since: s.tick, until: s.tick + AMBITIONS[g.id].years * TICKS_PER_YEAR };
  c.offers = [];
}

/** Ce qui le pousse à écouter, de 0 (sûrement pas) à 1 (avec joie), et pourquoi. */
export function mood(p: People, t: Tribe, id: AdviceId): { v: number; why: string } {
  const w = will(p, t), chief = leaderOf(p, t), curious = chief >= 0 ? p.curiosity[chief] : 0.5;
  const crowd = t.population / Math.max(1, t.capacity), war = t.atWar.length > 0;
  const why: [number, string][] = [];
  if (id === 'grandir') why.push([0.7 * (w.sociability - 0.5), w.sociability > 0.5 ? 'aime les maisons pleines' : 'préfère les tables calmes'], [crowd > 0.95 ? -0.4 : crowd < 0.7 ? 0.25 : 0, crowd > 0.95 ? 'sait que la terre ne nourrit déjà plus tout le monde' : 'voit bien qu’il reste de la place']);
  if (id === 'commercer') why.push([0.6 * (w.sociability - 0.5), w.sociability > 0.5 ? 'aime recevoir' : 'se méfie des étrangers'], [t.market > 0.4 ? 0.25 : t.market > 0 ? 0.05 : -0.3, t.market > 0.4 ? 'a un beau marché, et le sait' : t.market > 0 ? 'a un petit marché' : 'n’a pas de marché où vendre'], [war ? -0.15 : 0, 'a une guerre sur les bras']);
  if (id === 'armer') why.push([0.7 * (0.5 - w.caution), w.caution < 0.5 ? 'a le sang chaud' : 'n’aime pas les armes'], [war ? 0.35 : t.modern.alarm > 0.3 ? 0.2 : 0, war ? 'est en guerre' : 'entend des bruits de bottes']);
  if (id === 'apprendre') why.push([0.9 * (curious - 0.5), curious > 0.5 ? 'pose des questions toute la journée' : 'n’est pas de nature curieuse'], [t.school > 0.5 || t.found.includes('writing') ? 0.12 : 0, 'a des gens qui savent écrire']);
  if (id === 'apaiser') why.push([0.6 * (w.caution + w.generosity - 1), w.caution + w.generosity > 1 ? 'n’aime pas le sang' : 'n’est pas du genre à céder'], [war ? 0.15 : 0, 'voit rentrer trop de blessés'], [t.grudge > 0.35 ? 0.2 : 0, 'entend gronder la rue']);
  const won = p.chosen.done.filter((d) => d.won).length;
  why.push([Math.min(0.2, 0.05 * won), 'a appris à écouter ses rêves']);
  const v = Math.max(0, Math.min(1, 0.52 + why.reduce((n, [k]) => n + k, 0)));
  const side = v >= 0.5 ? 1 : -1, top = why.filter(([k]) => k * side > 0.02).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0];
  return { v, why: top?.[1] ?? 'n’y a jamais pensé' };
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
/** On est « à Tartur », mais « chez la tribu Bral ». */
const homely = (t: Tribe, text: string) => (t.city ? text.replaceAll(`hez ${t.city}`, `§${t.city}`).replaceAll('C§', 'À ').replaceAll('c§', 'à ') : text.replaceAll(`À la tribu ${t.name}`, `Chez la tribu ${t.name}`).replaceAll(`à la tribu ${t.name}`, `chez la tribu ${t.name}`));
/** Une assemblée ne rêve pas : quelqu'un, parmi ceux qui décident, a fait ce rêve. */
function dreamer(p: People, t: Tribe): string {
  const c = leaderOf(p, t), who = head(p, t, false);
  return t.rule === 'chef' || c < 0 ? who.charAt(0).toUpperCase() + who.slice(1) : `${p.names[c]}, ${t.rule === 'conseil' ? 'qui siège au conseil' : bygone(t) ? 'qui compte au gouvernement' : 'que l’on écoute à l’assemblée'},`;
}

/** On lui souffle une idée. Il l'écoute, ou non. Vrai si l'on a pu lui parler. */
export function whisper(s: Simulation, id: AdviceId): boolean {
  const p = s.people, c = p.chosen, t = p.tribes[c.tribe];
  if (!t || t.population <= 0 || s.tick < c.next || s.breath < ADVICE_COST || !ADVICES[id]) return false;
  const d = ADVICES[id], turn = hash(t.id * 17 + ADVICE_IDS.indexOf(id), Math.floor(s.tick / TICKS_PER_DAY));
  if (mood(p, t, id).v < 0.25 + 0.5 * turn) {
    s.breath -= REFUSAL_COST;
    c.next = s.tick + RETRY * TICKS_PER_YEAR;
    c.said = `L’idée n’a pas passé la nuit. ${d.no[Math.floor(turn * 97) % d.no.length]}.`;
    return true;
  }
  s.breath -= ADVICE_COST;
  Object.assign(c, { advice: id, until: s.tick + FOLLOWED * TICKS_PER_YEAR, next: s.tick + AGAIN * TICKS_PER_YEAR, said: '' });
  s.chronicle.add(s.tick, homely(t, d.yes[Math.floor(turn * 97) % d.yes.length](dreamer(p, t), nameOf(t))), t.id);
  return true;
}

/** Tous les cinq jours : où en est-on ? Ne touche jamais au hasard de la partie. */
export function watchChosen(s: Simulation): void {
  const p = s.people, c = p.chosen;
  if (c.tribe < 0 || s.tick % LOOK) return;
  const t = p.tribes[c.tribe];
  if (c.advice && (s.tick >= c.until || t.population <= 0)) c.advice = '';
  if (t.population <= 0) return;
  if (heeds(p, t, 'apaiser')) t.grudge = Math.max(0, t.grudge - 0.004);
  const g = c.goal;
  if (!g) {
    if (s.tick - c.offered >= FRESH * TICKS_PER_YEAR || !c.offers.length || c.offers.some((o) => AMBITIONS[o.id].value(p, t, o, s.tick) >= o.to || AMBITIONS[o.id].lost?.(p, t, o))) propose(s);
    return;
  }
  const d = AMBITIONS[g.id];
  d.tend?.(p, t, g, s.tick);
  const won = d.value(p, t, g, s.tick) >= g.to;
  if (!won && !d.lost?.(p, t, g) && s.tick < g.until) return;
  c.done = [...c.done, { id: g.id, title: d.title(p, t, g), tick: s.tick, won }].slice(-KEPT);
  c.goal = null;
  if (won) {
    giveBreath(s, d.breath);
    s.chronicle.add(s.tick, homely(t, d.tales[Math.floor(hash(t.id, Math.floor(s.tick / LOOK)) * d.tales.length)](nameOf(t), p, t, g)), t.id);
  }
  propose(s);
}

// --- Ce que la page en montre ---

export interface GoalView {
  id: AmbitionId;
  kind: AmbitionKind;
  icon: string;
  title: string;
  about: string;
  breath: number;
  years: number;
  /** Où l'on en est : « 312 sur 400 habitants », et la part du chemin (0..1). Vide si cela arrive d'un coup. */
  line: string;
  part: number;
  until: number;
}
export interface ChosenView {
  tribe: number;
  since: number;
  /** Ce qu'il est devenu : là, éteint, ou entré dans une ville (son numéro). */
  gone: boolean;
  into: number;
  goal: GoalView | null;
  offers: GoalView[];
  done: Attempt[];
  advice: AdviceId | '';
  until: number;
  next: number;
  said: string;
  leader: string;
  /** « il », « elle », ou « on » quand ils sont plusieurs à décider. */
  pronoun: string;
  moods: Record<AdviceId, { v: number; why: string }>;
  /** Sa place parmi les autres : le mot, son rang, et combien ils sont. */
  ranks: { name: string; at: number; of: number }[];
}

const number = (n: number) => n.toLocaleString('fr-FR');
function goalView(p: People, t: Tribe, g: Goal, tick: number): GoalView {
  const d = AMBITIONS[g.id], now = d.value(p, t, g, tick), way = g.to - g.from;
  const counted = g.id === 'trouvailles' ? [now - g.from, way] : [now, g.to];
  return {
    id: g.id, kind: d.kind, icon: d.icon, title: d.title(p, t, g), about: d.about(p, t, g), breath: d.breath, years: d.years,
    line: d.unit && g.id !== 'rattraper' ? `${number(counted[0])} sur ${number(counted[1])} ${d.unit}` : '',
    part: Math.max(0, Math.min(1, counted[0] / Math.max(1, counted[1]))), until: g.until,
  };
}

export function chosenView(s: Simulation): ChosenView | null {
  const p = s.people, c = p.chosen, t = p.tribes[c.tribe];
  if (!t) return null;
  const gone = t.population <= 0, all = p.tribes.filter((o) => o.population > 0);
  const rank = (name: string, f: (o: Tribe) => number) => { const own = f(t); return { name, at: 1 + all.filter((o) => o !== t && f(o) > own).length, of: all.length }; };
  return {
    tribe: t.id, since: c.since, gone, into: t.into,
    goal: c.goal && !gone ? goalView(p, t, c.goal, s.tick) : null,
    offers: gone ? [] : c.offers.map((o) => goalView(p, t, o, s.tick)),
    done: c.done, advice: c.advice, until: c.until, next: c.next, said: c.said,
    leader: gone ? '' : head(p, t, false),
    pronoun: t.rule === 'chef' && !bygone(t) && leaderOf(p, t) >= 0 ? (p.sex[leaderOf(p, t)] ? 'il' : 'elle') : 'on',
    moods: Object.fromEntries(ADVICE_IDS.map((id) => [id, gone ? { v: 0, why: '' } : mood(p, t, id)])) as ChosenView['moods'],
    ranks: gone ? [] : [rank('habitants', (o) => o.population), rank('richesse', (o) => o.silver + 0.01 * o.grain), rank('force', (o) => strength(p, o)), rank('savoir', (o) => LAURELS.livre.score(p, o))],
  };
}
