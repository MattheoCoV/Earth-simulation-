import { leaderOf, type People, type Tribe } from '../agents/people';
import { elide } from '../core/french';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isFree } from './bondage';
import { isVillage } from './cohesion';
import { remember } from './diplomacy';
import { PLANTS, type Plant } from './exchange';
import { mainFaith } from './faith';
import { markets } from './money';
import { title } from './polity';
import { honor } from './prestige';
import { Job } from './trades';
import { hasWork } from './works';

/**
 * Ceux qui paient, et ceux qui peignent.
 *
 * Lois du monde :
 * - quelqu'un de riche qui n'est pas noble veut qu'on se souvienne de lui. Il ne peut pas acheter un ancêtre, mais il peut payer un plafond :
 *   c'est un **mécène**. Là où il y a un mécène, il y a bientôt un atelier, un maître, et des enfants doués qui broient ses couleurs ;
 * - un artiste ne travaille plus pour « ceux d'avant » mais signe son nom. Ce qu'il peint, il l'a sous les yeux : le portrait de celle qui
 *   commande, la bataille de l'an dernier, un fruit arrivé par bateau, une morte de la peste ;
 * - une ville dont on parle attire : ses voisins l'admirent, ses artistes sont invités ailleurs, et ceux qui la prennent repartent avec
 *   ses tableaux avant même son argent ;
 * - au théâtre, toute la ville s'assoit devant sa propre histoire. On y rit des puissants, ce qui évite parfois de les pendre.
 */
const YEAR = 360 * TICKS_PER_DAY;

export type Craft = 'portrait' | 'fresque' | 'statue' | 'bataille' | 'nature' | 'plafond' | 'carte';
export interface Masterpiece {
  title: string;
  craft: Craft;
  /** Qui l'a signé, et où ; `from` : la tribu où l'œuvre est née. */
  by: string;
  from: number;
  at: number;
}
interface Artist {
  who: number;
  master: number;
  /** 0..1 : apprenti, puis maître à 0,6. */
  hand: number;
  works: number;
}

export function freshPatrons() {
  return {
    /** Celle ou celui qui paie (-1 : personne), le nom de sa maison et depuis quand. */
    patron: -1,
    patronSince: 0,
    house: '',
    artists: [] as Artist[],
    masterpieces: [] as Masterpiece[],
    /** Années où l'on y a joué, et la dernière pièce. */
    plays: 0,
    drama: '',
    playsAt: -1e9,
  };
}
export type PatronState = ReturnType<typeof freshPatrons>;

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const at = (t: Tribe) => (t.city ? `à ${t.city}` : `dans la tribu ${t.name}`);
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const she = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);

export const isArtist = (t: Tribe, i: number) => t.artists.some((a) => a.who === i);

/** Une fois par mois. */
export function dailyPatrons(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id * 29) % 30) continue;
    t.artists = t.artists.filter((a) => p.alive[a.who] && p.tribe[a.who] === t.id);
    if (!isVillage(t) || !t.found.includes('perspective')) {
      t.patron = -1;
      continue;
    }
    patron(p, t, rng, chronicle, tick);
    workshop(p, t, rng, chronicle, tick);
    stage(p, t, rng, chronicle, tick);
    // On vient de loin voir ce qu'on a entendu raconter.
    if (!t.masterpieces.length) continue;
    const fame = Math.min(8, t.masterpieces.length);
    t.silver += 0.0015 * fame * t.population * t.market;
    for (const [o] of markets(p, t)) remember(o, t, 'art', 0.01 * fame, `on vient de loin voir ce que l’on peint ${at(t)}`, tick, 0.3);
  }
}

function patron(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const old = t.patron;
  if (old >= 0 && p.alive[old] && p.tribe[old] === t.id) return;
  if (old >= 0) {
    // Son enfant reprend la maison, s'il en a un.
    const heir = (p.members[t.id] ?? []).find((i) => p.alive[i] && p.age[i] >= 16 && (p.mother[i] === old || p.father[i] === old));
    t.patron = heir ?? -1;
    if (heir !== undefined) return;
  }
  if (t.population < 130 || t.silver < 0.6 * t.population || !rng.chance(0.05)) return;
  const L = leaderOf(p, t);
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 25 && p.age[i] < 62 && isFree(p, i) && p.army[i] < 0 && (p.job[i] === Job.Merchant || i === L) && i !== t.jester);
  if (!folk.length) return;
  const who = folk.reduce((a, b) => (score(p, b, L) > score(p, a, L) ? b : a));
  t.patron = who;
  t.patronSince = tick;
  t.house = p.names[who].split(' ')[0];
  if (p.tribes.some((o) => o !== t && o.house)) return;
  chronicle.add(tick, who === L
    ? `${title(p, t)} pourrait faire la guerre. ${she(p, who, 'Il', 'Elle')} préfère qu’on vienne de loin pour regarder ${she(p, who, 'son', 'son')} plafond. ${upper(nameOf(t))} cherche un peintre, bien payé.`
    : `Le grand-père de ${p.names[who]} vendait des peaux. ${she(p, who, 'Lui', 'Elle')} prête de l’argent à ceux qui portent couronne, et s’ennuie. ${she(p, who, 'Il', 'Elle')} paie un peintre à l’année, juste pour voir ce qu’il fera : ${nameOf(t)} a son premier mécène.`, t.id);
}
const score = (p: People, i: number, L: number) => p.generosity[i] + p.curiosity[i] + (i === L ? 0.2 : 0);

function workshop(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.patron < 0) return;
  const room = Math.min(4, 1 + Math.floor(t.population / 250));
  if (t.artists.length < room && t.silver > 0.25 * t.population && rng.chance(0.08)) {
    // Un enfant qui dessine sur les murs.
    const kids = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 11 && p.age[i] < 24 && isFree(p, i) && !p.serf[i] && !p.job[i] && p.curiosity[i] > 0.6 && !isArtist(t, i));
    if (kids.length) {
      const who = kids.reduce((a, b) => (p.curiosity[b] > p.curiosity[a] ? b : a)), master = t.artists.find((a) => a.hand >= 0.6)?.who ?? -1;
      t.artists.push({ who, master, hand: 0.1, works: 0 });
      if (t.artists.length === 1 && !t.masterpieces.length && !p.tribes.some((o) => o !== t && o.artists.length)) chronicle.add(tick, `${p.names[who]}, ${Math.floor(p.age[who])} ans, dessine des moutons au charbon sur le mur de l’étable. Ils ont l’air de respirer. La maison ${t.house} ${she(p, who, 'le', 'la')} prend chez elle, avec des couleurs plein les poches.`, t.id);
    }
  }
  for (const a of t.artists) {
    const i = a.who, taught = a.master >= 0 && p.alive[a.master];
    a.hand = Math.min(1, a.hand + (taught ? 0.014 : 0.009) * (0.5 + p.curiosity[i]));
    p.boredom[i] = 0;
    t.silver = Math.max(0, t.silver - 0.4);
    if (a.hand < 0.5 || !rng.chance(0.03)) continue;
    paint(p, t, a, rng, chronicle, tick);
  }
}

/** Ce que l'on peint quand personne ne commande rien ($ : le nom de la ville). */
const SCENES: [string, string][] = [
  ['Vue de $ un matin', 'chacun y cherche sa maison'],
  ['La marchande de poisson', 'elle a posé pour rien, et trouve qu’on lui a fait un gros nez'],
  ['Le repas des moissonneurs', 'un enfant, dans un coin, vole une galette'],
  ['Enfants jouant sur la glace', 'on en compte quatre-vingts, et un seul qui pleure'],
  ['La femme au collier', 'on vient de loin pour qu’elle nous regarde par-dessus son épaule'],
  ['Les joueurs de dés', 'l’un d’eux triche, et l’on met longtemps à voir lequel'],
  ['Le vieux savant à sa fenêtre', 'une seule bougie éclaire tout le tableau'],
  ['Orage sur $', 'personne n’avait encore peint un éclair'],
  ['Le chat du palais', 'le modèle est parti avant la fin'],
  ['La leçon de musique', 'on entend presque la fausse note'],
  ['La lettre', 'elle la lit près de la fenêtre, et ne nous dira pas ce qu’il y a dedans'],
  ['Le port de $ à marée basse', 'il y a plus de ciel que de bateaux'],
  ['La ronde de nuit', 'ils devaient tous payer la même part, et deux sont dans l’ombre'],
  ['Le printemps', 'toute la ville a prêté une fleur'],
];

/** Ce qu'il a sous les yeux, cette année-là. */
function subject(p: People, t: Tribe, rng: Rng, tick: number): { title: string; craft: Craft; said: string } | null {
  const L = leaderOf(p, t), ways: { title: string; craft: Craft; said: string }[] = [], recent = (x: number, n: number) => x > 0 && tick - x < n * YEAR;
  if (L >= 0) ways.push({ title: `Portrait de ${p.names[L]}`, craft: 'portrait', said: [
    `${she(p, L, 'il', 'elle')} a l’air de penser à autre chose, et l’on cherche à quoi`, 'les mains sont si vraies que l’on attend qu’elles bougent', `${she(p, L, 'il', 'elle')} n’a pas aimé le nez, et le nez est resté`, 'il a fallu onze séances, et le modèle a dormi pendant neuf',
  ][(L + t.masterpieces.length) % 4] });
  if (t.patron >= 0 && t.patron !== L) ways.push({ title: `${p.names[t.patron]} et sa famille`, craft: 'portrait', said: [
    'chacun y est un peu plus beau que dans la rue, sauf le chien', 'le plus jeune regarde ailleurs, et c’est lui que l’on regarde', 'la grand-mère a demandé que l’on enlève dix ans, puis encore cinq', 'on reconnaît tout le monde, même la tante à qui l’on ne parle plus',
  ][(t.patron + t.masterpieces.length) % 4] });
  if (t.atWar.length) ways.push({ title: `La bataille contre la tribu ${p.tribes[t.atWar[0]].name}`, craft: 'bataille', said: 'on y voit surtout les chevaux avoir peur' });
  const crop = (Object.keys(t.crops) as Plant[]).at(-1);
  if (crop) ways.push({ title: `Nature morte : ${PLANTS[crop].name}`, craft: 'nature', said: 'on a envie d’y goûter, et l’on ne sait toujours pas si c’est bon' });
  const land = p.lands.at(-1);
  if (land && t.atlas) ways.push({ title: 'La grande carte du monde', craft: 'carte', said: `${land.name} y est, un peu trop grosse, avec un monstre à côté pour remplir` });
  if (recent(t.scourgeAt, 8) || t.pests) ways.push({ title: 'La danse des morts', craft: 'fresque', said: 'un roi, une marchande et un enfant s’y tiennent par la main, menés par un squelette de bonne humeur' });
  const god = mainFaith(t);
  if (god >= 0 && hasWork(p, t, 'sanctuaire')) ways.push({ title: `Le plafond de ${p.faiths[god].name}`, craft: 'plafond', said: 'quatre ans sur le dos, de la couleur dans les yeux, et tout le monde en sort le cou tordu' });
  const hero = p.epics.find((e) => e.tribe === t.id)?.hero ?? t.heroes[0];
  if (hero) ways.push({ title: `La statue de ${hero.name}`, craft: 'statue', said: 'le marbre a l’air d’avoir retenu son souffle' });
  const place = t.city || t.name, daily: [string, string][] = SCENES.map(([title, said]) => [elide(title.replace('$', place)), said]);
  const free = (w: { title: string }) => !t.masterpieces.some((m) => m.title === w.title);
  // Les petites gens d'abord en passant ; quand il n'y a plus de grand sujet, c'est elles que l'on regarde.
  const fresh = ways.filter(free), from = fresh.length && rng.chance(0.7) ? fresh : daily.map(([title, said]) => ({ title, craft: 'fresque' as Craft, said })).filter(free);
  return from.length ? from[rng.int(from.length)] : null;
}

function paint(p: People, t: Tribe, a: Artist, rng: Rng, chronicle: Chronicle, tick: number): void {
  const who = p.names[a.who], first = !p.tribes.some((o) => o.masterpieces.length), s = first ? { title: `Vue de ${t.city || t.name} un matin`, craft: 'fresque' as Craft, said: '' } : subject(p, t, rng, tick);
  if (!s) return;
  a.works++;
  t.masterpieces.push({ title: s.title, craft: s.craft, by: who, from: t.id, at: tick });
  if (t.masterpieces.length > 14) t.masterpieces.shift();
  honor(p, a.who, 0.5, `a signé « ${s.title} »`);
  t.crisis = Math.max(0, t.crisis - 0.03);
  if (first) chronicle.add(tick, `Une ligne d’horizon, un point, et toutes les rues y courent : devant le mur peint par ${who}, un oiseau a essayé d’entrer dans la ville. L’œuvre s’appelle « ${s.title} », et dans un coin, pour la première fois, quelqu’un a écrit son propre nom.`, t.id);
  else if (a.works === 1 || rng.chance(0.2)) chronicle.add(tick, `${who} finit « ${s.title} », ${at(t)} : ${s.said}.`, t.id);
}

/** Le théâtre joue une fois l'an une pièce nouvelle, et toute l'année les anciennes. */
function stage(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!hasWork(p, t, 'scene')) return;
  for (const i of p.members[t.id] ?? []) p.boredom[i] *= 0.5;
  // On rit des puissants, et l'on rentre se coucher.
  t.grudge *= 0.985;
  if (tick - t.playsAt < YEAR || t.besieged >= 0 || !rng.chance(0.15)) return;
  t.playsAt = tick;
  t.plays++;
  const song = p.epics.filter((e) => e.sung[t.id])[rng.int(Math.max(1, p.epics.filter((e) => e.sung[t.id]).length))], L = leaderOf(p, t);
  const [play, about] = song
    ? [`La Tragédie de ${song.hero.name}`, `Au dernier acte, ${song.hero.male ? 'le héros meurt' : 'l’héroïne meurt'}, se relève, salue, et meurt mieux parce qu’on le demande`]
    : t.patron >= 0 && rng.chance(0.5)
      ? [`Le Bourgeois de ${t.city || t.name}`, `La maison ${t.house} s’est reconnue au premier acte, et a ri très fort pour que personne ne le remarque`]
      : [`Le Songe de ${L >= 0 ? p.names[L] : t.name}`, 'On y tue trois rois avant l’entracte, dans un pays inventé où tout le monde reconnaît le nôtre'];
  t.drama = play;
  if (t.plays > 1 && !rng.chance(0.2)) return;
  chronicle.add(tick, t.plays === 1
    ? `Debout pour une pièce, assis pour deux : au théâtre de ${nameOf(t)}, on donne « ${play} ». ${about}.`
    : `Au théâtre de ${nameOf(t)}, on ne parle plus que de « ${play} ». ${about}.`, t.id);
}

/** Une ville prise : les vainqueurs décrochent les tableaux d'abord. */
export function lootArt(B: Tribe, A: Tribe, chronicle: Chronicle, tick: number): void {
  const n = Math.ceil(B.masterpieces.length / 2);
  if (!n) return;
  const took = B.masterpieces.splice(0, n);
  A.masterpieces.push(...took);
  remember(B, A, 'art', -0.3, 'ils ont décroché nos tableaux', tick, 0.6);
  chronicle.add(tick, `Avant l’argent, avant le grain, les officiers de la tribu ${A.name} font décrocher « ${took[0].title} »${n > 1 ? ` et ${n - 1} autre${n > 2 ? 's' : ''}` : ''}. ${upper(nameOf(B))} garde les clous.`, A.id);
}

export interface PatronView {
  patron: string;
  house: string;
  artists: { name: string; master: boolean }[];
  works: { title: string; craft: Craft; by: string; from: number; at: number }[];
  statues: number;
  play: string;
}
export const NO_PATRONS: PatronView = { patron: '', house: '', artists: [], works: [], statues: 0, play: '' };
export function patronView(p: People, t: Tribe): PatronView {
  if (t.patron < 0 && !t.masterpieces.length && !t.drama) return NO_PATRONS;
  return {
    patron: t.patron >= 0 ? p.names[t.patron] : '',
    house: t.house,
    artists: t.artists.map((a) => ({ name: p.names[a.who], master: a.hand >= 0.6 })),
    works: [...t.masterpieces].reverse(),
    statues: Math.min(3, t.masterpieces.filter((m) => m.craft === 'statue').length),
    play: t.drama,
  };
}
