import { over, bygone } from '../modern/state';
import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { Invention } from '../mind/invention-ids';
import { KNOWS } from '../mind/learning';
import type { World } from '../world/world';
import { isBound, moveTo } from './bondage';
import { squireOf } from './castles';
import { isVillage } from './cohesion';
import { freeSerfs } from './estates';
import { remember } from './diplomacy';
import { selfRuled } from './hansa';
import { markets, usesCoin } from './money';
import { commune, title, will } from './polity';
import { vassalsOf } from './realm';
import { JOB_NAMES, Job, countJob } from './trades';
import { beginWork, hasWork, worksOf } from './works';

/**
 * Les villes du Moyen Âge : chartes, guildes, foires et lettres de change.
 *
 * Une cité antique est à elle-même. Au Moyen Âge, presque toute la terre est à quelqu'un, et les villes grandissent sur la terre d'un autre.
 *
 * Lois du monde :
 * - ceux qui vendent et fabriquent gagnent de l'argent, et leur seigneur en manque. Ils achètent par écrit le droit de se gouverner :
 *   une **charte**. Parfois ils ne l'achètent pas, ils l'arrachent. Un vainqueur peut toujours la déchirer ;
 * - une ville à charte a son conseil, paie moitié moins, et « l'air de la ville rend libre » : qui s'y cache un an et un jour
 *   n'appartient plus à personne ;
 * - ceux du même métier s'y entendent pour bien faire, pour former des apprentis, et pour rester peu nombreux : ce sont des **guildes** ;
 * - là où plusieurs routes se croisent, les marchands de loin se donnent rendez-vous une fois l'an : c'est une **foire** ;
 * - à force de se revoir, ils n'apportent plus leur argent : un papier signé ici se paie là-bas. On ne vole pas une **lettre de change** ;
 * - une ville libre veut que cela s'entende : elle bâtit une tour et y pend une cloche, le **beffroi**.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** (Une fonction : Job n'est pas encore chargé quand ce fichier se lit.) */
const crafts = () => [Job.Potter, Job.Smith, Job.Weaver, Job.Merchant];
/** Une foire dure deux semaines. */
export const FAIR_DAYS = 14;
/** Jusqu'où l'on marche de nuit pour être libre. */
const FLIGHT = 10;

export function freshCharter() {
  return {
    /** La ville a sa charte, et depuis quand (ou la dernière fois qu'on en a parlé). */
    chartered: false,
    charterAt: -1e9,
    /** Les métiers qui ont leur guilde. */
    guilds: [] as number[],
    /** Jours de foire qui restent, et combien il y en a eu. */
    fair: 0,
    fairs: 0,
    /** Ses marchands s'écrivent au lieu de porter des sacs. */
    credit: false,
    /** Combien de gens y sont venus se cacher et y sont restés. */
    freed: 0,
  };
}

export const hasGuild = (t: Tribe, job: Job) => t.guilds.includes(job);
/** Ce que l'on fait mieux, à faire tous pareil. */
export const guildSkill = (t: Tribe, job: Job) => (hasGuild(t, job) ? 1.25 : 1);
/** La guilde trouve qu'il y a assez de maîtres. */
export const guildFull = (p: People, t: Tribe, job: Job) => hasGuild(t, job) && countJob(p, t, job) >= Math.max(3, t.population / 42);

/** Le maître chez qui cet enfant apprend son métier (-1 : aucun). Un enfant sur trois : les autres restent aux champs. */
export function masterOf(p: People, i: number): number {
  const t = p.tribes[p.tribe[i]];
  if (!t.guilds.length || i % 3 || p.age[i] < 12 || p.age[i] >= 19 || p.job[i] || isBound(p, i) || squireOf(p, i) >= 0) return -1;
  const masters = (p.members[t.id] ?? []).filter((k) => p.alive[k] && t.guilds.includes(p.job[k]));
  // Chez son père ou sa mère, si c'est leur métier.
  return masters.find((k) => k === p.father[i] || k === p.mother[i]) ?? masters[Math.floor(i / 3) % Math.max(1, masters.length)] ?? -1;
}
export function apprenticeWords(p: People, i: number): string {
  const m = masterOf(p, i);
  if (m < 0) return '';
  const [him, her] = JOB_NAMES[p.job[m] as Job];
  return `${p.sex[i] ? 'apprenti' : 'apprentie'} chez ${p.names[m]}, ${p.sex[m] ? him : her}`;
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const craftsfolk = (p: People, t: Tribe) => crafts().reduce((s, j) => s + countJob(p, t, j), 0);

/** À qui cette ville doit-elle demander sa charte ? À son suzerain, ou à celui qui vit dans son château. */
const lordOf = (p: People, t: Tribe): Tribe | null => (t.overlord >= 0 ? (p.tribes[t.overlord].rank !== '' ? p.tribes[t.overlord] : null) : t.rank !== '' ? t : null);

export function dailyCharter(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (t.fair > 0) fairDay(p, t, tick);
    if (t.guilds.length && day % 10 === t.id % 10) teachApprentices(p, t);
    if ((day + t.id * 17) % 30) continue;
    if (!isVillage(t) || t.population < 50) {
      if (t.chartered || t.guilds.length) (t.chartered = false), (t.guilds = []), (t.fair = 0), (t.credit = false);
      continue;
    }
    // Une cité qui n'a pas de maître n'a pas besoin de parchemin : ses métiers s'organisent quand ils veulent.
    if (!t.chartered && selfRuled(t) && t.found.includes('iron') && t.population >= 100) guilds(p, t, rng, chronicle, tick);
    if (!t.chartered) askCharter(p, t, rng, chronicle, tick);
    else {
      if (torn(p, t, rng, chronicle, tick)) continue;
      guilds(p, t, rng, chronicle, tick);
      freedom(p, t, world.width, rng, chronicle, tick);
      if (!hasWork(p, t, 'beffroi') && !worksOf(p, t, 'beffroi').length && t.opus < 0 && t.population >= 100 && tick - t.charterAt > 2 * YEAR && t.silver > 0.3 * t.population && t.grain > 12 * t.population && rng.chance(0.05)) {
        const m = beginWork(p, world, t, 'beffroi', (what) => `${what} de ${t.city || t.name}`, '', chronicle, tick);
        if (m) {
          t.silver -= 0.2 * t.population;
          m.said = `${cap(nameOf(t))} achève ${m.name}, payé${m.name.startsWith('la') ? 'e' : ''} par ses habitants. ${BELLS[m.form] ?? ''}`;
        }
      }
    }
    fairs(p, t, world, rng, chronicle, tick, day);
    letters(p, t, rng, chronicle, tick);
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const BELLS: Record<string, string> = {
  beffroi: 'La cloche du seigneur sonnait pour lui, celle-ci sonne pour eux : l’ouverture des portes, la fin du travail, le feu, l’ennemi.',
  tourtambour: 'Au tambour du soir, on ferme les portes et l’on couvre les feux ; à celui du matin, tout recommence.',
  tourcrieur: 'De là-haut, une voix annonce les nouvelles, l’ouverture du marché, et le feu quand il prend.',
};

/** La ville demande par écrit le droit de se gouverner. */
function askCharter(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.population < 90 || t.market < 0.25 || t.besieged >= 0 || t.atWar.length || !t.found.includes('writing') || craftsfolk(p, t) < 6 || tick - t.charterAt < 6 * YEAR) return;
  const L = lordOf(p, t);
  if (!L || leaderOf(p, L) < 0 || leaderOf(p, t) < 0) return;
  const price = 0.5 * t.population, angry = L === t ? t.grudge : Math.max(t.strain, t.grudge);
  const pays = L !== t && t.silver > price;
  // Un seigneur à court d'argent vend plus facilement ; un seigneur que l'on déteste cède plus vite.
  const need = pays ? 0.03 + (L.atWar.length || L.site === 'château' ? 0.05 : 0) + (L.silver < 0.5 * L.population ? 0.04 : 0) : 0;
  const fear = angry > 0.3 ? 0.08 * angry : 0;
  if (!(need + fear) || !rng.chance(need + fear)) return;
  t.charterAt = tick;
  // Sous la seule colère, certains seigneurs préfèrent refuser.
  if (!pays && will(p, L).generosity < 0.35 && rng.chance(0.5)) {
    t.grudge = Math.min(1, t.grudge + 0.15);
    t.strain = Math.min(1, t.strain + 0.15);
    chronicle.add(tick, `Les gens de métier de ${nameOf(t)} demandent à se gouverner eux-mêmes. ${title(p, L)} fait fermer la porte : « Cette terre est à moi, et vous avec. »`, t.id);
    return;
  }
  if (pays) (t.silver -= price), (L.silver += price);
  t.chartered = true;
  t.grudge *= 0.4;
  t.strain *= 0.4;
  freeSerfs(p, t);
  const first = !p.tribes.some((o) => o !== t && o.chartered);
  const how = pays ? `Contre un coffre d’argent, ${title(p, L).replace(/^./, (c) => c.toLowerCase())} met son sceau au bas d’un parchemin` : `Les gens de métier ferment leurs ateliers et se rassemblent devant sa porte : ${title(p, L).replace(/^./, (c) => c.toLowerCase())} finit par mettre son sceau au bas d’un parchemin`;
  // La ville d'un vassal choisit ses échevins ; celle où vit le seigneur garde son seigneur, qui ne peut plus tout y faire.
  if (L !== t && !vassalsOf(p, t).length && commune(p, t, tick)) {
    if (t.bond === 'fief' || t.bond === 'conquête' || t.bond === 'province') t.bond = 'serment';
    t.lord = t.governor = -1;
    t.tribute *= 0.5;
    t.swornTo = leaderOf(p, L);
    chronicle.add(tick, `${how}. ${cap(nameOf(t))} paiera moitié moins, jugera elle-même ses voleurs et choisira son conseil${first ? '. C’est la première charte : la ville n’est plus tout à fait à lui' : ', et la charte est rangée dans un coffre à trois clés'}.`, t.id);
  } else {
    t.levy *= 0.5;
    chronicle.add(tick, `${how}. À ${nameOf(t).replace(/^la /, 'la ')}, on ne pourra plus prendre un homme, un cheval ou un impôt sans que la ville soit d’accord${first ? ' : c’est la première charte' : ''}.`, t.id);
  }
}

/** Un vainqueur n'a rien signé. */
function torn(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const L = t.overlord >= 0 ? p.tribes[t.overlord] : null;
  if (!L || t.bond !== 'conquête' || t.bondSince < t.charterAt || will(p, L).generosity > 0.45 || !rng.chance(0.04)) return false;
  t.chartered = false;
  t.charterAt = tick;
  t.guilds = [];
  t.grudge = Math.min(1, t.grudge + 0.25);
  t.strain = Math.min(1, t.strain + 0.2);
  chronicle.add(tick, `${title(p, L)} fait apporter la charte de ${nameOf(t)} sur la place et la déchire : ${p.sex[leaderOf(p, L)] === 0 ? 'elle' : 'il'} n’a rien promis à personne. On ramasse les morceaux quand la nuit tombe.`, t.id);
  return true;
}

function guilds(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (over(t, 'guildes')) return;
  t.guilds = t.guilds.filter((j) => countJob(p, t, j) > 0);
  for (const j of crafts()) {
    if (hasGuild(t, j) || countJob(p, t, j) < 3 || !rng.chance(0.06)) continue;
    const first = !p.tribes.some((o) => o.guilds.length);
    t.guilds.push(j);
    const many = JOB_NAMES[j][2];
    chronicle.add(tick, first
      ? `Les ${many} de ${nameOf(t)} jurent de s’entraider : même prix, même qualité, une caisse pour les veuves, et personne n’ouvre boutique sans avoir été sept ans apprenti. C’est la première guilde.`
      : `À leur tour, les ${many} de ${nameOf(t)} fondent leur guilde.`, t.id);
    return;
  }
}

/** Le savoir de chaque métier passe aux enfants placés chez un maître. */
const skillsOf = (job: number): Invention[] => (job === Job.Potter ? ['pottery', 'potwheel'] : job === Job.Smith ? ['copper', 'bronze', 'iron', 'mail'] : job === Job.Weaver ? ['weave'] : ['seal', 'writing']);
function teachApprentices(p: People, t: Tribe): void {
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || i % 3) continue;
    const m = masterOf(p, i);
    if (m < 0) continue;
    for (const s of skillsOf(p.job[m])) {
      const k = p.know[s];
      if (k[m] >= KNOWS && k[i] < k[m]) k[i] = Math.min(k[m], k[i] + 0.02);
    }
  }
}

/** L'air de la ville rend libre : on marche de nuit, et l'on se cache un an et un jour. */
function freedom(p: People, t: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (bygone(t) || t.besieged >= 0 || t.grain < 6 * t.population || !rng.chance(0.25)) return;
  const near = p.tribes.filter((o) => o !== t && o.population > 0 && (o.captives || o.debtors || o.serfs) && !o.chartered && dist(t.campX, t.campY, o.campX, o.campY, W) < FLIGHT);
  if (!near.length) return;
  const from = near[rng.int(near.length)];
  const who = (p.members[from.id] ?? []).filter((i) => p.alive[i] && (isBound(p, i) || p.serf[i]) && p.army[i] < 0 && p.age[i] >= 14 && p.health[i] > 0.5);
  if (!who.length) return;
  const i = who.reduce((a, b) => (p.caution[b] < p.caution[a] ? b : a));
  moveTo(p, i, t);
  p.origin[i] = -1;
  t.freed++;
  remember(from, t, 'refuge', -0.08, 'leur ville cache les nôtres', tick, 0.6);
  if (t.freed === 1) chronicle.add(tick, `${p.names[i]} s’enfuit de nuit de chez la tribu ${from.name} et se cache à ${nameOf(t)}. S’${p.sex[i] ? 'il' : 'elle'} y tient un an et un jour, personne ne pourra plus venir ${p.sex[i] ? 'le' : 'la'} reprendre : l’air de la ville rend libre.`, t.id);
  else if (t.freed % 10 === 0) chronicle.add(tick, bygone(t) ? `${t.freed} personnes ont déjà fui leur seigneur pour ${nameOf(t)}. On leur donne un lit, un papier et une adresse, et personne n’est jamais venu les réclamer.` : `${t.freed} personnes ont maintenant trouvé leur liberté derrière les murs de ${nameOf(t)}.`, t.id);
}

/** Une fois l'an, à la belle saison. */
function fairs(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  if (t.fair > 0 || !(t.chartered || t.rank !== '' || (selfRuled(t) && t.guilds.length)) || t.market < 0.25 || t.atWar.length || t.besieged >= 0) return;
  const south = t.campY > world.height / 2, season = Math.floor((((day + (south ? 180 : 0)) % 360) + 360) / 30) % 12;
  if (season !== 4 + (t.id % 5)) return;
  const links = markets(p, t);
  if (links.length < 3 || !rng.chance(0.8)) return;
  t.fair = FAIR_DAYS;
  t.fairs++;
  if (t.fairs === 1) {
    const first = !p.tribes.some((o) => o !== t && o.fairs);
    const from = links.slice(0, 3).map(([o]) => o.name);
    chronicle.add(tick, `Des marchands des tribus ${from.slice(0, -1).join(', ')} et ${from[from.length - 1]} plantent leurs tentes devant ${nameOf(t)}. Pendant deux semaines, on y trouve de tout, même un ours qui danse${first ? '. C’est la première foire' : ''}. Ils promettent de revenir l’an prochain.`, t.id);
  } else if (t.fairs % 25 === 0) chronicle.add(tick, `La foire de ${nameOf(t)} en est à sa ${t.fairs}e année.`, t.id);
}

function fairDay(p: People, t: Tribe, tick: number): void {
  if (t.atWar.length || t.besieged >= 0) return void (t.fair = 0);
  t.fair--;
  const links = markets(p, t);
  t.silver += 0.012 * t.population;
  t.market = Math.min(1, t.market + 0.01);
  // Des gens de partout dans les rues : on s'ennuie moins, et l'on rapporte des histoires.
  for (const i of p.members[t.id] ?? []) if (p.alive[i]) (p.boredom[i] *= 0.9), (p.loneliness[i] *= 0.9);
  if (t.fair) return;
  for (const [o] of links) {
    o.silver += 0.05 * o.population;
    remember(o, t, 'foire', 0.06, 'leur foire est belle', tick, 0.6);
    remember(t, o, 'foire', 0.04, 'ils viennent à notre foire', tick, 0.6);
  }
}

/** Le papier voyage mieux que l'argent. */
function letters(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const ready = t.fairs >= 3 && t.found.includes('writing') && usesCoin(p, t) && countJob(p, t, Job.Merchant) >= 2;
  if (t.credit) {
    if (!t.found.includes('writing') || !usesCoin(p, t)) t.credit = false;
    return;
  }
  if (!ready || !rng.chance(0.03)) return;
  const other = markets(p, t).map(([o]) => o).find((o) => o.found.includes('writing') && usesCoin(p, o));
  if (!other) return;
  const first = !p.tribes.some((o) => o.credit);
  t.credit = true;
  if (first) chronicle.add(tick, `Un marchand de ${nameOf(t)} ne veut plus porter ses sacs de pièces sur la route. Il écrit sur un papier ce qu’on lui doit, et son associé le paiera chez la tribu ${other.name}. Un voleur n’en ferait rien : c’est la première lettre de change.`, t.id);
}

/** Pour la fiche et l'affichage. */
export interface TownView {
  chartered: boolean;
  /** Noms des métiers qui ont leur guilde. */
  guilds: string[];
  apprentices: number;
  fair: boolean;
  fairs: number;
  credit: boolean;
  refuge: number;
}
export const NO_TOWN: TownView = { chartered: false, guilds: [], apprentices: 0, fair: false, fairs: 0, credit: false, refuge: 0 };
export function townView(p: People, t: Tribe): TownView {
  if (!t.chartered && !t.fairs && !t.guilds.length) return NO_TOWN;
  return {
    chartered: t.chartered, guilds: t.guilds.map((j) => JOB_NAMES[j as Job][2]), fair: t.fair > 0, fairs: t.fairs, credit: t.credit, refuge: t.freed,
    apprentices: t.guilds.length ? (p.members[t.id] ?? []).filter((i) => p.alive[i] && i % 3 === 0 && masterOf(p, i) >= 0).length : 0,
  };
}
