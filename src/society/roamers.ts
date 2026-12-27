import { Action, dist, leaderOf, type People, type Tribe } from '../agents/people';
import { localHour } from '../climate/sun';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { KNOWS, skill, type Skill } from '../mind/learning';
import type { World } from '../world/world';
import { isFree } from './bondage';
import { lurk, received, reported } from './intrigue';
import { atWar, remember } from './diplomacy';
import { isVillage } from './cohesion';
import { adopt, songsOf } from './epics';
import { markets } from './money';
import { title, will } from './polity';
import { honor } from './prestige';
import { Job } from './trades';
import { convoyHour, inConvoy } from './daughters';
import { aboardHour, isAboard } from './voyages';
import { moonHour } from '../moon/life';
import { isAloft } from '../moon/state';
import { hasWork, worksOf } from './works';
import { bygone, over } from '../modern/state';

/**
 * Ceux que l'on voit passer, et ceux que l'on ne laisse plus entrer.
 *
 * Lois du monde :
 * - quelqu'un de curieux suit un jour les marchands, et ne s'arrête plus : un **grand voyageur** (Ibn Battûta partit à 21 ans et revint
 *   vingt-quatre ans plus tard). Il va vraiment de ville en ville, à pied, et rapporte chez lui ce que d'autres savent faire ;
 * - un seigneur aime entendre chanter ce qu'il a fait. Un **troubadour** va de cour en cour : les chants voyagent, et avec eux
 *   l'idée que le voisin est quelqu'un de bien ;
 * - une ville à guildes joue ses histoires sacrées sur des chariots, un métier par scène : les **mystères** ;
 * - un savant et un four : l'**alchimiste** cherche de l'or avec celui du prince. Il n'en trouve jamais, et trouve parfois autre chose ;
 * - une maladie lente, venue par les routes, marque la peau : la **lèpre**. On met ces malades dehors, une cloche à la main, puis, si l'on a
 *   du cœur et de quoi bâtir, dans une maison à eux.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** Ce que l'on marche en une heure, en cases, sans se presser. */
const PACE = 0.045;
const TOWNS = 6;

export interface Roamer {
  who: number;
  kind: 'voyageur' | 'poete' | 'ambassadeur' | 'espion';
  /** Où il est (tribu), et où il va (-1 : il s'est arrêté). */
  at: number;
  to: number;
  until: number;
  left: number;
  /** Les villes traversées, dans l'ordre ; au retour, on les remonte une à une. */
  trail: number[];
  seen: number[];
  back: boolean;
  /** Ce qu'il a vu faire ailleurs, et que l'on ignore chez lui. */
  learned: string[];
}

export function freshRoamers() {
  return {
    roamers: [] as Roamer[],
    /** Un livre de voyage, et qui l'a fait. */
    travels: 0,
    traveller: '',
    /** Jours de mystères qui restent, et la dernière fois qu'on en a joué. */
    play: 0,
    playAt: -1e9,
    /** L'alchimiste du prince (-1 : personne). */
    alchemist: -1,
    alchemyAt: -1e9,
    /** Ce que ses fours ont donné sans qu'on le cherche : de l'eau-de-vie, qui lave aussi les plaies (voir cure, scholars.ts). */
    spirits: false,
    lepers: [] as number[],
    leperTold: false,
  };
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const him = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const isRoamer = (t: Tribe, i: number) => t.roamers.some((r) => r.who === i);
export const isLeper = (t: Tribe, i: number) => t.lepers.includes(i);
/** Celles et ceux que l'on ne compte ni au travail, ni à l'armée ; et parmi eux, tous sauf les gardes des frontières. */
export const isApart = (t: Tribe, i: number) => (t.posted.length > 0 && t.posted.includes(i)) || isAway(t, i);
export const isAway = (t: Tribe, i: number) => (t.expeditions.length > 0 && isAboard(t, i)) || (t.convoys.length > 0 && inConvoy(t, i)) || (t.roamers.length > 0 && isRoamer(t, i)) || (t.lepers.length > 0 && isLeper(t, i)) || isAloft(t, i);

export function dailyRoamers(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const W = world.width;
  for (const t of p.tribes) {
    if (t.population <= 0) {
      if (t.roamers.length || t.lepers.length) (t.roamers = []), (t.lepers = []);
      continue;
    }
    if (t.roamers.length) t.roamers = t.roamers.filter((r) => step(p, t, r, world, rng, chronicle, tick));
    if (t.play > 0 && (--t.play <= 0 || t.besieged >= 0 || t.pest)) t.play = 0;
    if (t.lepers.length) t.lepers = t.lepers.filter((i) => p.alive[i] && p.tribe[i] === t.id && p.army[i] < 0);
    if (!isVillage(t)) {
      t.alchemist = -1;
      continue;
    }
    // Au début de l'été, quand les soirs sont longs.
    if (day % 360 === 150 + (t.id % 11) && !bygone(t)) mysteries(p, t, rng, chronicle, tick);
    if ((day + t.id * 17) % 30) continue;
    if (bygone(t)) {
      t.alchemist = -1;
      continue;
    }
    leave(p, t, world, W, rng, chronicle, tick);
    alchemy(p, t, rng, chronicle, tick);
    leprosy(p, t, rng, chronicle, tick);
  }
}

// --- Les grands voyageurs et les troubadours ---

/** Peut-on y aller à pied, tout droit ou presque ? */
function dry(world: World, A: Tribe, B: Tribe): boolean {
  const W = world.width;
  let dx = B.campX - A.campX;
  dx -= Math.round(dx / W) * W;
  const dy = B.campY - A.campY, n = Math.ceil(Math.hypot(dx, dy) * 3);
  for (let k = 0; k <= n; k++) if (world.elevation[Math.floor(A.campY + (dy * k) / n) * W + Math.floor((((A.campX + (dx * k) / n) % W) + W) % W)] < 0) return false;
  return true;
}
export const neighbours = (p: People, t: Tribe, world: World) => roads(p, t, world);
/** Ceux qui n'ont qu'une ville à voir (voir intrigue.ts). */
const errand = (r: Roamer) => r.kind === 'ambassadeur' || r.kind === 'espion';
const roads = (p: People, t: Tribe, world: World) => markets(p, t).filter(([o]) => !o.pest && o.besieged < 0 && dry(world, t, o)).map(([o]) => o);

function leave(p: People, t: Tribe, world: World, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.roamers.length || t.population < 90 || t.pest || t.besieged >= 0 || !t.found.includes('iron')) return;
  const poet = t.rank !== '' && t.keep > 0 && t.found.includes('music') && songsOf(p, t).length > 0 && rng.chance(0.02);
  const far = !poet && t.market >= 0.3 && t.found.includes('writing') && rng.chance(0.012);
  if (!poet && !far) return;
  const out = roads(p, t, world);
  if (!out.length) return;
  const heart = (i: number) => p.curiosity[i] + (poet ? p.sociability[i] : 0.5 * (1 - p.caution[i])) - 0.01 * p.age[i];
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 18 && p.age[i] < 36 && !p.job[i] && isFree(p, i) && !p.serf[i] && p.army[i] < 0 && i !== t.chief && i !== t.ruler && p.health[i] > 0.7 && p.sick[i] <= 0 && p.pregnantSince[i] < 0 && !t.outlaws.includes(i) && !isApart(t, i) && !p.joust[i]);
  if (folk.length < 8) return;
  const who = folk.reduce((a, b) => (heart(b) > heart(a) ? b : a)), first = out.reduce((a, b) => (dist(b.campX, b.campY, t.campX, t.campY, W) < dist(a.campX, a.campY, t.campX, t.campY, W) ? b : a));
  p.post[who] = -1;
  t.roamers.push({ who, kind: poet ? 'poete' : 'voyageur', at: t.id, to: first.id, until: tick, left: tick, trail: [], seen: [t.id], back: false, learned: [] });
  chronicle.add(tick, poet
    ? `${p.names[who]} fait rimer les batailles des autres. ${title(p, t)} lui donne un manteau et un luth, et ${him(p, who, 'le voilà troubadour : il', 'la voilà troubadour : elle')} ira de cour en cour, là où l’on paie une chanson d’un repas.`
    : `${p.names[who]} accompagne des marchands jusqu’à ${nameOf(first)}, pour voir. « Je reviens avant l’hiver », dit-${him(p, who, 'il', 'elle')} aux siens, à ${nameOf(t)}.`, t.id);
}

/** En a-t-on assez vu ? */
const full = (p: People, r: Roamer, tick: number) => (errand(r) && r.seen.length > 1) || r.seen.length > TOWNS || tick - r.left > (r.kind === 'poete' ? 5 : 12) * YEAR || p.age[r.who] > 58;

/** Une journée de sa route ; faux quand elle est finie. */
function step(p: People, t: Tribe, r: Roamer, world: World, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const i = r.who, W = world.width;
  if (!p.alive[i] || p.tribe[i] !== t.id || p.army[i] >= 0) return false;
  if (r.to < 0 && errand(r) && !lurk(p, t, p.tribes[r.at], r, rng, chronicle, tick)) return false;
  if (r.to >= 0) {
    const T = p.tribes[r.to];
    // La ville n'est plus là, ou l'on s'y bat : on fait demi-tour.
    if (T.population <= 0 || (T !== t && atWar(t, T))) {
      (r.to = r.at), (r.back = true);
      if (p.tribes[r.at].population <= 0) r.to = t.id;
      return true;
    }
    if (dist(p.x[i], p.y[i], T.campX, T.campY, W) > 0.4) return true;
    r.at = r.to;
    r.to = -1;
    r.until = tick + (r.kind === 'ambassadeur' ? 10 + rng.int(20) : r.kind === 'espion' ? 200 + rng.int(300) : r.kind === 'poete' ? 15 + rng.int(75) : 40 + rng.int(200)) * TICKS_PER_DAY;
    // Chez soi : on repart par une autre porte tant qu'il reste des villes à voir, sinon c'est fini.
    if (T === t && (r.back || full(p, r, tick) || !roads(p, t, world).some((o) => !r.seen.includes(o.id) && !atWar(t, o)))) return comeHome(p, t, r, chronicle, tick, rng);
    if (!r.seen.includes(T.id)) {
      r.seen.push(T.id);
      arrive(p, t, T, r, rng, chronicle, tick);
    }
    return true;
  }
  if (tick < r.until) return true;
  const here = p.tribes[r.at], enough = full(p, r, tick);
  const next = r.back || enough || here.population <= 0 ? [] : roads(p, here, world).filter((o) => !r.seen.includes(o.id) && !atWar(t, o));
  if (next.length) {
    r.trail.push(r.at);
    r.to = next[rng.int(next.length)].id;
  } else {
    // Un cul-de-sac : on revient sur ses pas, et l'on prend peut-être une autre route au carrefour.
    r.back ||= enough;
    let last = r.trail.pop();
    while (last !== undefined && p.tribes[last].population <= 0) last = r.trail.pop();
    r.to = last ?? t.id;
  }
  return true;
}

function arrive(p: People, t: Tribe, T: Tribe, r: Roamer, rng: Rng, chronicle: Chronicle, tick: number): void {
  const i = r.who;
  if (errand(r)) return received(p, t, T, r, rng, chronicle, tick);
  if (r.kind === 'poete') {
    // Ce que l'on chante dans une cour se fredonne le lendemain dans la rue.
    const song = songsOf(p, t).find((e) => !e.sung[T.id]);
    if (song) adopt(p, song, t, T, chronicle, tick);
    remember(T, t, 'troubadour', 0.12, 'leur troubadour a chanté chez nous', tick, 0.4);
    T.grudge = Math.max(0, T.grudge - 0.04);
    p.prestige[i] += 0.15;
    if (t.chief >= 0) p.prestige[t.chief] += 0.05;
    if (r.seen.length === 4) chronicle.add(tick, `${p.names[i]} chante ce soir dans la grande salle de ${nameOf(T)}. C’est sa troisième cour : on y sait maintenant que ${lower(title(p, t))} est brave, généreu${him(p, Math.max(0, t.chief), 'x', 'se')}, et ne quitte jamais un ami. À ${nameOf(t)}, on en apprend de belles.`, t.id);
    return;
  }
  remember(T, t, 'voyageur', 0.06, 'un des leurs a vécu chez nous', tick, 0.3);
  remember(t, T, 'voyageur', 0.06, 'on nous a raconté leur ville', tick, 0.3);
  for (const s of T.found) if (r.learned.length < 4 && !t.found.includes(s) && !r.learned.includes(s) && rng.chance(0.35)) r.learned.push(s);
  if (r.seen.length === 5) chronicle.add(tick, `Quatre villes, trois langues, une fièvre et deux voleurs plus tard, ${p.names[i]} arrive chez la tribu ${T.name}. On ${him(p, i, 'le', 'la')} croyait mor${him(p, i, 't', 'te')} depuis longtemps à ${nameOf(t)}.`, t.id);
}

function comeHome(p: People, t: Tribe, r: Roamer, chronicle: Chronicle, tick: number, rng: Rng): boolean {
  const i = r.who, n = r.seen.length - 1, years = Math.max(1, Math.round((tick - r.left) / YEAR)), long = years > 1 ? `${years} ans` : 'un an';
  if (n < 1) return false;
  if (errand(r)) {
    reported(p, t, r, chronicle, tick);
    return false;
  }
  if (r.kind === 'poete') {
    honor(p, i, 0.3 + 0.15 * n, 'a chanté dans toutes les cours');
    if (n >= 3) chronicle.add(tick, `${p.names[i]} rentre à ${nameOf(t)} avec un manteau neuf, après avoir chanté dans ${n} cours. ${him(p, i, 'Il', 'Elle')} sait maintenant tout des autres seigneurs, et le garde pour ${him(p, i, 'lui', 'elle')}, contre un bon dîner.`, t.id);
    return false;
  }
  const got = r.learned.filter((s) => !t.found.includes(s as Tribe['found'][number])), pupils = teachHome(p, t, r);
  if (n < 3) return false;
  const first = !p.tribes.some((o) => o.travels > 0);
  t.travels++;
  t.traveller = p.names[i];
  honor(p, i, 1 + 0.2 * n, 'a vu plus de villes que personne');
  if (t.school > 0.2) t.arts.terre = Math.min(1, (t.arts.terre ?? 0) + 0.06);
  for (const j of pupils) p.curiosity[j] = Math.min(1, p.curiosity[j] + 0.1);
  chronicle.add(tick, `${p.names[i]} rentre à ${nameOf(t)} après ${long} et ${n} villes. Son chien ne ${him(p, i, 'le', 'la')} reconnaît pas. ${him(p, i, 'Il', 'Elle')} dicte tout à un scribe, et l’on n’en croit que la moitié${got.length ? ` ; mais ce qu’${him(p, i, 'il', 'elle')} montre de ses mains, on est bien obligé d’y croire` : ''}${first ? '. C’est le premier livre de voyage' : rng.chance(0.5) ? '. Des enfants jouent déjà à partir' : ''}.`, t.id);
  return false;
}

/** Un savoir vu de ses yeux, et montré à deux ou trois autres. */
export function teachHome(p: People, t: Tribe, r: Roamer): number[] {
  const i = r.who, pupils = (p.members[t.id] ?? []).filter((j) => j !== i && p.alive[j] && p.age[j] >= 14 && p.age[j] < 40 && p.curiosity[j] > 0.5).slice(0, 3);
  for (const s of r.learned) {
    if (t.found.includes(s as Tribe['found'][number])) continue;
    const k = skill(p, s as Skill);
    k[i] = Math.max(k[i], 0.8);
    for (const j of pupils) k[j] = Math.max(k[j], KNOWS + 0.1);
  }
  return pupils;
}

// --- Les mystères ---

function mysteries(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.guilds.length < 2 || t.population < 120 || t.pest || t.besieged >= 0 || t.atWar.length || t.grain < 12 * t.population || !Object.values(t.flock).some((f) => f > 0.3)) return;
  const first = !p.tribes.some((o) => o.playAt > 0), mine = t.playAt < 0;
  if (mine && !rng.chance(0.4)) return;
  t.play = 4;
  t.playAt = tick;
  t.grudge *= 0.9;
  for (const i of p.members[t.id] ?? []) if (p.army[i] < 0) (p.boredom[i] = 0), (p.loneliness[i] *= 0.4);
  for (const [o] of markets(p, t)) remember(o, t, 'mystères', 0.04, 'on va chez eux voir les mystères', tick, 0.3);
  if (mine) chronicle.add(tick, first
    ? `Chaque guilde de ${nameOf(t)} a son chariot, et chaque chariot sa scène. Les boulangers font la moisson du premier jour, les tisserands le voile de la nuit, et les forgerons, qui ont de la fumée, se disputent l’enfer. On joue du matin au soir pendant quatre jours : ce sont les mystères.`
    : `À ${nameOf(t)} aussi, les guildes jouent maintenant les mystères sur des chariots. Le diable est applaudi plus longtemps que les dieux.`, t.id);
}

/** Les chariots, devant la porte, par rapport au centre ; et la foule autour, en demi-cercle. */
export const stageOf = (t: { reach: number }): [number, number] => [0, t.reach * 0.86 + 0.36];
export function crowdAt(t: Tribe, i: number, W: number): [number, number] {
  const [x, y] = stageOf(t), a = Math.PI * (0.05 + 0.9 * ((i * 0.618) % 1)), r = 0.12 + 0.1 * ((i * 0.377) % 1);
  return [(((t.campX + x + Math.cos(a) * r * 1.4) % W) + W) % W, t.campY + y + 0.02 + Math.sin(a) * r];
}

// --- L'alchimiste ---

function alchemy(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const i = t.alchemist, L = leaderOf(p, t);
  if (i < 0) {
    if (L < 0 || t.school < 0.4 || t.population < 120 || t.silver < 0.8 * t.population || t.rule !== 'chef' || tick - t.alchemyAt < 12 * YEAR || t.pest || !t.found.includes('iron') || !rng.chance(0.015)) return;
    const who = (p.members[t.id] ?? []).filter((j) => p.alive[j] && j !== L && p.age[j] >= 25 && p.army[j] < 0 && (p.job[j] === Job.Scholar || p.job[j] === Job.Scribe || p.job[j] === Job.Monk)).sort((a, b) => p.curiosity[b] - p.curiosity[a])[0];
    if (who === undefined) return;
    t.alchemist = who;
    t.alchemyAt = tick;
    const first = !p.tribes.some((o) => o !== t && o.alchemyAt > 0);
    chronicle.add(tick, `${p.names[who]} a lu quelque part que le plomb n’est que de l’or qui n’a pas fini de mûrir. ${title(p, t)} lui donne une tour, un four et des pièces, et attend${first ? '. C’est le premier alchimiste : on voit chez ' + him(p, who, 'lui', 'elle') + ' des fumées de toutes les couleurs' : ''}.`, t.id);
    return;
  }
  if (!p.alive[i] || p.tribe[i] !== t.id || p.army[i] >= 0) return void (t.alchemist = -1);
  const spent = Math.min(t.silver, 0.03 * t.population);
  t.silver -= spent;
  p.know.writing[i] = Math.min(1, p.know.writing[i] + 0.01);
  if (!t.spirits && rng.chance(0.012)) {
    t.spirits = true;
    honor(p, i, 0.6, 'a tiré le feu du vin');
    chronicle.add(tick, `Toujours pas d’or chez ${p.names[i]}. Mais à force de faire bouillir du vin et d’en rattraper la vapeur, ${him(p, i, 'il', 'elle')} obtient une eau claire qui brûle : sur la langue, sur les plaies, et même toute seule. ${t.city || `La tribu ${t.name}`} l’appelle l’eau-de-vie, et en redemande.`, t.id);
  } else if (!t.found.includes('powder') && t.found.includes('bronze') && t.age >= 8 && t.population >= 150 && rng.chance(0.004)) {
    // Ainsi naquit la poudre : des gens qui cherchaient à vivre toujours.
    skill(p, 'powder')[i] = 0.7;
    p.health[i] = Math.min(p.health[i], 0.6);
    honor(p, i, 0.8, 'a fait parler la poudre');
    chronicle.add(tick, `${p.names[i]} cherchait de quoi vivre toujours. Du soufre, du salpêtre, du charbon : la porte part dans le jardin, et le toit chez le voisin. ${t.city || `La tribu ${t.name}`} connaît la poudre, et personne n’a gagné un jour de vie.`, t.id);
  } else if (rng.chance(0.006)) {
    p.health[i] -= 0.45;
    chronicle.add(tick, `Un bruit terrible, à ${nameOf(t)}, puis une odeur d’œuf pourri. On sort ${p.names[i]} de sa tour, sans sourcils. ${him(p, i, 'Il', 'Elle')} jure que c’était presque ça.`, t.id);
  } else if (L >= 0 && tick - t.alchemyAt > 4 * YEAR && rng.chance(0.03 * (1.6 - will(p, t).generosity))) {
    t.alchemist = -1;
    const hard = will(p, t).generosity < 0.4;
    if (hard) p.prestige[i] *= 0.3;
    chronicle.add(tick, hard
      ? `Quatre ans, un coffre entier, et pas une paillette. ${title(p, t)} fait habiller ${p.names[i]} de papier doré et ${him(p, i, 'le', 'la')} promène à l’envers sur un âne, dans toutes les rues de ${nameOf(t)}.`
      : `${title(p, t)} ne croit plus à l’or de ${p.names[i]}, mais garde ses remèdes : ${him(p, i, 'il', 'elle')} soignera les gens de ${nameOf(t)}, et l’on ne parlera plus de plomb.`, t.id);
  }
}
// --- La lèpre ---

function leprosy(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const home = hasWork(p, t, 'leproserie');
  // On en vit dix ans, vingt avec des soins.
  for (const i of t.lepers) if (rng.chance(home ? 0.004 : 0.009)) (p.sick[i] = Math.max(p.sick[i], 1)), (p.health[i] = 0);
  if (t.population < 110 || over(t, 'lepre') || !t.found.includes('iron') || t.lepers.length >= Math.max(2, 0.02 * t.population)) return;
  // Lente et rare : elle vient d'une ville qui l'a déjà, ou, la toute première fois, d'on ne sait où.
  const near = markets(p, t).some(([o]) => o.lepers.length > 0), world = p.tribes.some((o) => o.leperTold);
  if (!rng.chance((near ? 0.03 : t.lepers.length ? 0.02 : world ? 0.003 : 0.0015) * Math.min(2, t.population / 200) * (home ? 0.6 : 1))) return;
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 16 && p.age[i] < 60 && i !== t.chief && i !== t.ruler && p.army[i] < 0 && !isApart(t, i) && !t.outlaws.includes(i) && !p.joust[i] && p.pregnantSince[i] < 0);
  if (!folk.length) return;
  const i = folk[rng.int(folk.length)], told = t.leperTold;
  t.lepers.push(i);
  t.leperTold = true;
  p.job[i] = Job.None;
  p.post[i] = -1;
  if (!told) chronicle.add(tick, `Des taches claires, et des doigts qui ne sentent plus le feu : ${p.names[i]} a la lèpre. À ${nameOf(t)}, on lit sur ${him(p, i, 'lui', 'elle')} les paroles des morts, on lui donne une cloche, et on ${him(p, i, 'le', 'la')} conduit hors de la porte.`, t.id);
}

// --- Leurs heures ---

const care = (p: People, i: number, hours: number, asleep: boolean) => {
  p.hunger[i] = Math.min(p.hunger[i], 0.35);
  p.thirst[i] = Math.min(p.thirst[i], 0.3);
  p.cold[i] = Math.min(p.cold[i], 0.4);
  p.boredom[i] = p.loneliness[i] = 0;
  p.fatigue[i] = asleep ? Math.max(0, p.fatigue[i] - 0.1 * hours) : 0.3;
};
function walk(p: People, i: number, gx: number, gy: number, far: number, W: number): number {
  let dx = gx - p.x[i];
  dx -= Math.round(dx / W) * W;
  const dy = gy - p.y[i], d = Math.hypot(dx, dy), f = Math.min(1, far / Math.max(1e-6, d));
  p.x[i] = (((p.x[i] + dx * f) % W) + W) % W;
  p.y[i] += dy * f;
  p.targetX[i] = p.x[i];
  p.targetY[i] = p.y[i];
  return d;
}

export function apartHour(p: People, i: number, t: Tribe, W: number, tick: number, hours: number): void {
  if (t.expeditions.length && isAboard(t, i)) return aboardHour(p, i, t, W, tick);
  if (t.convoys.length && inConvoy(t, i)) return convoyHour(p, i, t, W, tick);
  if (isAloft(t, i)) return moonHour(p, i, W, tick, hours);
  const r = t.roamers.find((o) => o.who === i), hour = localHour(tick, p.x[i], W), day = hour >= 6 && hour < 20;
  care(p, i, hours, !day);
  if (!r) {
    // Une cloche, une écuelle, et la distance.
    const m = worksOf(p, t, 'leproserie').find((o) => o.built >= 1), k = t.lepers.indexOf(i), a = k * 2.4 + 0.6 + (day ? Math.sin(tick * 0.21 + k) * 0.5 : 0);
    const x = m ? m.x : t.campX - 0.42, y = m ? m.y : t.campY + t.reach * 0.86 + 0.24;
    walk(p, i, x + Math.cos(a) * 0.1, y + 0.03 + Math.sin(a) * 0.075, 0.1 * hours, W);
    p.action[i] = day ? Action.Idle : Action.Sleep;
    p.reason[i] = !day ? (m ? 'dort à la maladrerie' : 'dort sous un auvent, hors de la porte') : m ? 'cultive le jardin de la maladrerie, avec les autres malades' : 'fait sonner sa cloche pour qu’on s’écarte, et tend une écuelle';
    return;
  }
  const at = p.tribes[r.at];
  if (r.to >= 0) {
    const T = p.tribes[r.to];
    if (day) walk(p, i, T.campX, T.campY, PACE * hours, W);
    p.action[i] = day ? Action.Explore : Action.Sleep;
    p.reason[i] = !day ? 'dort au bord de la route, la tête sur son sac' : r.back && T === t ? `rentre enfin à ${nameOf(t)}` : r.kind === 'ambassadeur' ? `marche vers ${nameOf(T)}, avec des coffres et un ours` : r.kind === 'espion' ? `marche vers ${nameOf(T)}, en vendant des aiguilles` : r.kind === 'poete' ? `marche vers ${nameOf(T)}, un luth sur le dos, en cherchant une rime` : `marche vers ${nameOf(T)}, pour voir ce qu’il y a après`;
    return;
  }
  const a = i * 2.4 + Math.floor(tick / 6) * 0.7;
  walk(p, i, at.campX + Math.cos(a) * 0.14, at.campY + Math.sin(a) * 0.11, 0.1 * hours, W);
  p.action[i] = day || (r.kind === 'poete' && hour < 23) ? Action.Socialize : Action.Sleep;
  p.reason[i] = p.action[i] === Action.Sleep ? `dort chez des inconnus, à ${nameOf(at)}` : r.kind === 'ambassadeur' ? `parle au nom des siens, à ${nameOf(at)}` : r.kind === 'espion' ? `vend des aiguilles à ${nameOf(at)}, et regarde travailler les autres` : r.kind === 'poete' ? `chante pour la cour de ${nameOf(at)}` : `regarde tout, à ${nameOf(at)}, et pose trop de questions`;
}

// --- Pour l'affichage ---

export interface RoamView {
  /** Qui est sur les routes, et où. */
  away: { name: string; kind: Roamer['kind']; where: string; towns: number }[];
  travels: number;
  traveller: string;
  play: boolean;
  alchemist: string;
  spirits: boolean;
  lepers: number;
}
export const NO_ROAM: RoamView = { away: [], travels: 0, traveller: '', play: false, alchemist: '', spirits: false, lepers: 0 };
export const roamView = (p: People, t: Tribe): RoamView =>
  !t.roamers.length && !t.travels && !t.play && t.alchemist < 0 && !t.spirits && !t.lepers.length ? NO_ROAM : {
    away: t.roamers.map((r) => ({ name: p.names[r.who], kind: r.kind, where: r.to >= 0 ? `en route vers ${nameOf(p.tribes[r.to])}` : `à ${nameOf(p.tribes[r.at])}`, towns: r.seen.length - 1 })),
    travels: t.travels, traveller: t.traveller, play: t.play > 0, alchemist: t.alchemist >= 0 ? p.names[t.alchemist] : '', spirits: t.spirits, lepers: t.lepers.length,
  };
