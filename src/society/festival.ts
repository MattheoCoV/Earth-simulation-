import { bygone } from '../modern/state';
import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isFree } from './bondage';
import { isVillage } from './cohesion';
import { atWar, endWar, remember } from './diplomacy';
import { recite } from './epics';
import { followers, mainFaith, sameFaith } from './faith';
import { markets } from './money';
import { title, will } from './polity';
import { honor } from './prestige';
import { roadBetween } from './realm';

/**
 * Fêtes des moissons et grands jeux.
 *
 * Lois du monde :
 * - une fois le grain rentré, on mange et l'on boit ensemble. Une fête coûte du grain et rapporte autre chose : on se parle, on se marie, on
 *   oublie ce que l'on se reprochait. Les voisins que l'on invite s'en souviennent ;
 * - celui qui donne plus que les autres en tire du respect. Un chef peut vider son grenier en une soirée et y gagner ;
 * - des jeunes gens de plusieurs villages au même endroit finissent toujours par se mesurer. Quand cela plaît, on recommence à date fixe,
 *   près d'un sanctuaire ou d'une grande maison : à Olympie, tous les quatre ans, pendant plus de mille ans ;
 * - pour que chacun puisse venir, on promet de laisser passer les voyageurs. La trêve n'arrête pas toutes les guerres, mais des ennemis se
 *   parlent, et parfois cela suffit ;
 * - une victoire vaut plus que de l'argent : le vainqueur est nourri chez lui jusqu'à sa mort, et sa cité en parle plus longtemps encore.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** Une fête dure deux jours ; de quoi la faire, par personne. */
const FEAST_DAYS = 2;
const PLENTY = 10;
/** On danse de la fin de l'après-midi jusque tard. */
const FEAST_HOURS = [16, 23] as const;
/** Les jeux : tous les quatre ans, avec au moins tant de villages. */
export const GAMES_YEARS = 4;
const ENOUGH = 3;

export type Event = 'course' | 'lutte' | 'lance' | 'cheval' | 'char' | 'chant';
const EVENTS: Record<Event, [won: string, deed: string]> = {
  course: ['la course', 'a gagné la course'],
  lutte: ['la lutte', 'a gagné à la lutte'],
  lance: ['le lancer', 'a lancé plus loin que tous'],
  cheval: ['la course de chevaux', 'a gagné la course de chevaux'],
  char: ['la course de chars', 'a gagné la course de chars'],
  chant: ['le chant', 'a chanté mieux que tous'],
};

export interface Games {
  /** Le village où ils se tiennent, et leur nom. */
  home: number;
  name: string;
  /** En l'honneur de quel dieu ou de quelle parole (-1 : pour le plaisir). */
  faith: number;
  born: number;
  /** Combien de fois ils se sont tenus, la dernière fois, et combien de villages y sont venus. */
  held: number;
  last: number;
  entrants: number[];
  winners: { who: number; tribe: number; event: Event }[];
  /** Combien de victoires pour chaque tribu, depuis le début, et pour chaque personne. */
  wins: Record<number, number>;
  crowns: Record<number, number>;
  /** Plus personne n'y va. */
  ended: boolean;
}

export function freshFestival() {
  return {
    /** Le champ vient d'être vidé : on peut penser à la fête. */
    reaped: false,
    /** Le jour où commence la dernière fête (-1 : jamais). */
    feastDay: -1,
    feastTold: false,
    /** La dernière fois qu'un chef a donné bien plus qu'il n'était besoin. */
    lavishAt: -1e9,
  };
}
export type FestivalState = ReturnType<typeof freshFestival>;

/** Fait-on la fête en ce moment ? */
export const feasting = (t: Tribe, day: number, hour: number) => t.feastDay >= 0 && day >= t.feastDay && day < t.feastDay + FEAST_DAYS && hour >= FEAST_HOURS[0] && hour < FEAST_HOURS[1];

/** Chacun sa place dans la ronde, autour du grand feu, et l'on tourne. */
export function dancer(t: Tribe, i: number, hour: number): [number, number] {
  const ring = i % 3, turn = (ring % 2 ? 1 : -1) * hour * 0.9;
  const at = i * 2.399963 + turn, r = 0.05 + 0.03 * ring + 0.008 * Math.sin(i * 7.1);
  return [t.campX + Math.cos(at) * r, t.campY + Math.sin(at) * r * 0.8];
}

export function dailyFestival(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number, W: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || !t.reaped) continue;
    t.reaped = false;
    if (isVillage(t) && !t.plague && t.besieged < 0 && t.grain > PLENTY * t.population && (t.feastDay < 0 || day - t.feastDay > 200)) feast(p, t, rng, chronicle, tick, day, W);
  }
  if (day % 30 === 7) found(p, rng, chronicle, tick, W);
  for (const g of p.games) if (!g.ended && tick - g.last >= GAMES_YEARS * YEAR) hold(p, g, rng, chronicle, tick, W);
}

function feast(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number, day: number, W: number): void {
  t.feastDay = day + 1;
  const soul = will(p, t), each = t.grain / t.population, chief = leaderOf(p, t);
  const guests = p.tribes.filter((o) => o !== t && o.population > 0 && isVillage(o) && !atWar(t, o) && (t.relations[o.id] ?? -1) > 0.1 && (roadBetween(t, o) > 0.25 || dist(t.campX, t.campY, o.campX, o.campY, W) < 5));
  // Donner sans compter : il faut un chef généreux, ou un chef qui veut qu'on parle de lui.
  const lavish = each > 30 && guests.length >= 2 && tick - t.lavishAt > 15 * YEAR && rng.chance(0.3 * soul.generosity);
  const eaten = (lavish ? 5 : 1) * t.population + (lavish ? 2 : 0.3) * guests.reduce((s, o) => s + 0.3 * o.population, 0);
  t.grain = Math.max(0, t.grain - Math.min(0.25 * t.grain, eaten));
  t.reserved = Math.min(t.reserved, t.grain);
  for (const drink of ['bière', 'vin'] as const) if (t.goods[drink]) t.goods[drink]!.have *= 0.7;
  const drunk = !!(t.goods.bière || t.goods.vin);
  for (const i of p.members[t.id] ?? []) (p.loneliness[i] *= 0.3), (p.boredom[i] *= 0.3);
  t.grudge *= lavish ? 0.55 : drunk ? 0.85 : 0.9;
  if (chief >= 0) honor(p, chief, lavish ? 0.8 : 0.05, lavish ? 'a donné une fête dont on parle encore' : undefined);
  for (const o of guests) {
    remember(o, t, 'fete', lavish ? 0.25 : 0.05, lavish ? 'ils nous ont tout donné, ce soir-là' : 'ils nous ont invités à leur fête', tick, 0.6);
    remember(t, o, 'fete', 0.04, 'ils ont dansé avec nous', tick, 0.4);
  }
  const who = title(p, t), first = !p.tribes.some((o) => o.feastTold);
  if (lavish) {
    t.lavishAt = tick;
    const all = `${guests.length} tribus`;
    chronicle.add(
      tick,
      bygone(t) ? [
        `Jour férié, feu d’artifice et repas gratuit sur la place : ${who.replace(/^L/, 'l')} invite ${all}, et la ville paiera pendant deux ans. Personne n’oubliera qui a tant donné.`,
        `${who} donne sa fortune à l’hôpital et aux écoles, et garde un manteau. Les gens de ${all}, venus pour la fête, rentrent chez eux un peu honteux de ne rien pouvoir rendre d’aussi beau.`,
      ][(t.id + Math.floor(day / 360)) % 2] : [
        `${who} fait ouvrir le grenier pour la fête des moissons : ${all} invitées, ${drunk ? 'des jarres pleines, ' : ''}des bêtes entières sur le feu, et chacun repart avec un sac de grain. L'hiver sera plus maigre, mais personne n'oubliera qui a tant donné.`,
        `À la fête des moissons, ${who.replace(/^L/, 'l')} distribue tout ce qui lui reste, jusqu'à son manteau. Les gens de ${all} rentrent chez eux les bras chargés, un peu honteux de ne rien pouvoir rendre d'aussi beau.`,
        `Trois jours de danse, ${all} autour du même feu : ${who.replace(/^L/, 'l')} veut que l'on parle de cette fête longtemps, et l'on en parlera.`,
      ][(t.id + Math.floor(day / 360)) % 3],
      t.id,
    );
  } else if (!t.feastTold)
    chronicle.add(tick, first ? `Le grain est rentré. La tribu ${t.name} allume un grand feu et danse deux nuits${drunk ? ', et l’on boit' : ''}. Personne n'avait encore fêté la moisson.` : `Pour la première fois, la tribu ${t.name} fête la fin de sa moisson${drunk ? ', et l’on boit jusqu’au matin' : ' par deux nuits de danse'}.`, t.id);
  t.feastTold = true;
}

// --- Les jeux ---

/** Qui viendrait courir ici : ceux que l'on connaît, qui ne nous en veulent pas trop, et qui peuvent faire la route. */
export function entrants(p: People, home: Tribe, W: number): Tribe[] {
  return p.tribes.filter((o) => {
    if (o === home) return true;
    if (o.population < 15 || !isVillage(o) || o.besieged >= 0 || o.plague) return false;
    const known = home.relations[o.id];
    if (known === undefined || (known < -0.2 && !sameFaith(home, o))) return false;
    return roadBetween(home, o) > 0.2 || dist(home.campX, home.campY, o.campX, o.campY, W) < (sameFaith(home, o) ? 14 : 8);
  });
}

function found(p: People, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const villages = p.tribes.filter((t) => t.population > 0 && isVillage(t)), alive = p.games.filter((g) => !g.ended).length;
  if (alive >= villages.length / 8) return;
  for (const t of villages) {
    if (t.hall < 0.9 || t.population < 60 || t.atWar.length || t.besieged >= 0 || t.grain < 15 * t.population || p.games.some((g) => g.home === t.id && !g.ended)) continue;
    const shrine = p.faiths.find((f) => f.shrine === t.id);
    if (!rng.chance(shrine ? 0.05 : 0.008 * (1 + markets(p, t).length))) continue;
    if (entrants(p, t, W).length < ENOUGH) continue;
    const faith = shrine ? shrine.id : mainFaith(t);
    const g: Games = { home: t.id, name: t.city || t.name, faith, born: tick, held: 0, last: -1e9, entrants: [], winners: [], wins: {}, crowns: {}, ended: false };
    p.games.push(g);
    hold(p, g, rng, chronicle, tick, W);
    return;
  }
}

/** Ce que chacun vaut dans une épreuve, ce jour-là. */
function form(p: People, t: Tribe, i: number, e: Event, rng: Rng): number {
  const prime = (age: number) => Math.max(0, 1 - Math.abs(p.age[i] - age) / 22), luck = 0.5 * rng.next();
  switch (e) {
    case 'course':
      return p.health[i] * prime(22) + 0.4 * p.drive[i] - 0.4 * p.hunger[i] + luck;
    case 'lutte':
      return p.health[i] * prime(29) + 0.5 * p.drive[i] + 0.2 * (1 - p.caution[i]) - 0.3 * p.hunger[i] + luck;
    case 'lance':
      return 0.6 * p.health[i] * prime(27) + 0.7 * p.know.spear[i] + luck;
    case 'cheval':
      return 0.4 * prime(20) + 0.7 * p.know.horse[i] + 0.3 * (1 - p.caution[i]) + Math.min(0.4, t.horses / 50) + luck;
    case 'char':
      return 0.4 * (1 - p.caution[i]) + 0.4 * p.know.horse[i] + Math.min(0.6, t.kit.chariots / 6) + luck;
    case 'chant':
      return 0.8 * p.know.music[i] + 0.4 * p.sociability[i] + 0.4 * p.curiosity[i] + luck;
  }
}
const enters = (t: Tribe, e: Event) => (e === 'cheval' ? t.horses >= 2 : e === 'char' ? t.kit.chariots >= 1 : e === 'lance' ? t.found.includes('spear') : e === 'chant' ? t.found.includes('music') : true);

function hold(p: People, g: Games, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const home = p.tribes[g.home], here = home.city || `la tribu ${home.name}`;
  if (home.population < 30 || !isVillage(home) || home.besieged >= 0 || home.plague) {
    // On les remet d'un an ; au bout de deux fois quatre ans sans jeux, c'est fini.
    if (g.held && tick - g.last > 2 * GAMES_YEARS * YEAR) {
      g.ended = true;
      chronicle.add(tick, `Personne n'est venu aux jeux de ${g.name}, et personne ne les attendait plus. ${g.held > 1 ? `Ils se sont tenus ${g.held} fois.` : ''}`.trim(), g.home);
    }
    return;
  }
  const all = entrants(p, home, W);
  if (all.length < ENOUGH) {
    if (tick - g.last > 3 * GAMES_YEARS * YEAR) g.ended = true;
    return;
  }
  g.last = tick;
  g.held++;
  g.entrants = all.map((t) => t.id);
  g.winners = [];
  for (const e of Object.keys(EVENTS) as Event[]) {
    const teams = all.filter((t) => enters(t, e));
    if (teams.length < 2) continue;
    let best = -1, top = -1;
    for (const t of teams)
      for (const i of p.members[t.id] ?? []) {
        if (!p.alive[i] || p.age[i] < 16 || p.age[i] > (e === 'chant' ? 60 : 42) || !isFree(p, i) || p.army[i] >= 0 || p.health[i] < 0.5) continue;
        const s = form(p, t, i, e, rng);
        if (s > top) (top = s), (best = i);
      }
    if (best < 0) continue;
    const of = p.tribe[best];
    g.winners.push({ who: best, tribe: of, event: e });
    g.wins[of] = (g.wins[of] ?? 0) + 1;
    g.crowns[best] = (g.crowns[best] ?? 0) + 1;
    honor(p, best, 0.5 + 0.2 * Math.min(3, g.crowns[best]), `${EVENTS[e][1]} aux jeux de ${g.name}`);
    p.tribes[of].grudge *= 0.85;
  }
  // On vient de loin, on mange, on achète, on se parle.
  for (const t of all) {
    if (t === home) continue;
    const spent = Math.min(0.05 * t.silver, 0.3 * t.population);
    t.silver -= spent;
    home.silver += spent;
    for (const o of all) {
      if (o === t) continue;
      if (t.relations[o.id] === undefined) t.relations[o.id] = o.relations[t.id] = 0.05;
      remember(t, o, 'jeux', 0.06, 'nous courons aux mêmes jeux', tick, 0.4);
      for (const m of t.memory[o.id] ?? []) if (m.w < 0) m.w *= 0.9;
    }
  }
  const peace = truce(p, all, rng, tick), bard = g.winners.find((w) => w.event === 'chant');
  tell(p, g, home, here, all, peace, bard ? recite(p, bard.who, all, rng, chronicle, tick) : '', chronicle, tick);
}

/** Des ennemis dorment sous la même tente. Il arrive qu'ils se parlent. */
function truce(p: People, all: Tribe[], rng: Rng, tick: number): [Tribe, Tribe] | null {
  for (const A of all)
    for (const B of all) {
      if (A.id >= B.id || !atWar(A, B) || !rng.chance(0.2 + 0.3 * Math.min(will(p, A).generosity, will(p, B).generosity))) continue;
      endWar(A, B, tick);
      return [A, B];
    }
  return null;
}

const COUNT = ['', '', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
const NTH = ['', 'Premiers', 'Deuxièmes', 'Troisièmes', 'Quatrièmes', 'Cinquièmes', 'Sixièmes', 'Septièmes', 'Huitièmes', 'Neuvièmes', 'Dixièmes'];

/** On retient le vainqueur de la course, comme en Grèce où il donnait son nom à l'année, puis ce qui sort de l'ordinaire. */
function tell(p: People, g: Games, home: Tribe, here: string, all: Tribe[], peace: [Tribe, Tribe] | null, song: string, chronicle: Chronicle, tick: number): void {
  const honour = g.faith >= 0 && followers(p, p.faiths[g.faith]).length ? ` en l'honneur ${p.faiths[g.faith].form === 'dieu' ? `du dieu ${p.faiths[g.faith].name}` : `de ${p.faiths[g.faith].name}`}` : '';
  const race = g.winners.find((w) => w.event === 'course'), what: string[] = [];
  if (race) what.push(`${p.names[race.who]}, de la tribu ${p.tribes[race.tribe].name}, gagne la course${g.crowns[race.who] > 1 ? ' une fois de plus' : ''}.`);
  const star = g.winners.filter((w) => w !== race && g.crowns[w.who] > 1).sort((a, b) => g.crowns[b.who] - g.crowns[a.who])[0];
  if (star) what.push(`On vient surtout voir ${p.names[star.who]}, de la tribu ${p.tribes[star.tribe].name} : cela lui fait ${COUNT[g.crowns[star.who]] ?? g.crowns[star.who]} victoires ici.`);
  // Une tribu qui rafle tout.
  const by = new Map<number, number>();
  for (const w of g.winners) by.set(w.tribe, (by.get(w.tribe) ?? 0) + 1);
  const [top, n] = [...by].sort((a, b) => b[1] - a[1])[0] ?? [-1, 0];
  if (!star && n >= 3) what.push(`${top === race?.tribe ? 'Les siens repartent' : `La tribu ${p.tribes[top].name} repart`} avec ${COUNT[n] ?? n} couronnes sur ${COUNT[g.winners.length] ?? g.winners.length}.`);
  if (song) what.push(song);
  if (peace) what.push(`Le soir, des gens des tribus ${peace[0].name} et ${peace[1].name}, en guerre, se retrouvent autour du même feu. Ils rentrent chez eux avec la paix.`);
  const how = COUNT[all.length] ?? String(all.length);
  chronicle.add(
    tick,
    g.held === 1
      ? `Des jeunes gens de ${how} villages se mesurent près de ${here}${honour}. Cela plaît tant que l'on promet de recommencer tous les quatre ans, et de laisser passer quiconque s'y rend, même un ennemi. ${what.join(' ')}`
      : `${NTH[g.held] ?? `${g.held}es`} jeux de ${g.name}, ${how} villages. ${what.join(' ')}`,
    home.id,
  );
}

// --- Pour la fiche de tribu ---

export interface FestivalView {
  /** Les jeux qui se tiennent ici. */
  games: { name: string; held: number; last: number; villages: number; winners: { name: string; who: number; tribe: number; event: string }[] } | null;
  /** Victoires de ses gens, tous jeux confondus. */
  wins: number;
}
export const NO_FESTIVAL: FestivalView = { games: null, wins: 0 };

export function festivalView(p: People, t: Tribe): FestivalView {
  const g = p.games.find((x) => x.home === t.id && !x.ended);
  return {
    games: g ? { name: g.name, held: g.held, last: g.last, villages: g.entrants.length, winners: g.winners.map((w) => ({ name: p.names[w.who], who: w.who, tribe: w.tribe, event: EVENTS[w.event][0] })) } : null,
    wins: p.games.reduce((s, x) => s + (x.wins[t.id] ?? 0), 0),
  };
}
