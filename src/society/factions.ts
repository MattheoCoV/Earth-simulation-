import { bygone, useOf } from '../modern/state';
import { FireFirst, dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isCaptive, isFree, moveTo, release } from './bondage';
import { light } from './cityfire';
import { isVillage } from './cohesion';
import { allied, atWar, avgHunger, remember } from './diplomacy';
import { seizePower, will } from './polity';
import { honor } from './prestige';
import { Job } from './trades';

/**
 * Deux camps dans la ville.
 *
 * Lois du monde :
 * - celui qui gouverne n'est pas le seul que l'on écoute. Quand on a faim, quand une guerre est perdue ou que trop de grain va aux mêmes,
 *   ceux qui se plaignent se rangent derrière quelqu'un ;
 * - un chef qui sait partager fait la paix avec son rival. Un chef dur le chasse, avec les siens. Des citoyens votent : à Athènes, une fois
 *   par an, on pouvait écrire un nom sur un tesson, et celui qui sortait partait dix ans, sans perdre ses biens ;
 * - sinon, on se bat dans la rue. À Corcyre, en 427 avant notre ère, les deux camps promettent la liberté aux esclaves pour les avoir
 *   avec eux, des maisons brûlent autour du marché, et chacun appelle une puissance étrangère ;
 * - un banni ne disparaît pas. Il vit chez un voisin, souvent chez l'ennemi, et il connaît les portes. Hippias, chassé d'Athènes en 510,
 *   guide les Perses jusqu'à Marathon vingt ans plus tard ;
 * - quand celui qui l'a chassé n'est plus là, on le laisse souvent rentrer.
 */
export interface Riot {
  since: number;
  until: number;
  /** Ceux qui se battent, pour celui qui gouverne et pour son rival. */
  loyal: number[];
  rebels: number[];
  dead: number;
  /** Captifs à qui l'on a promis la liberté, et par quel camp. */
  freed: number;
  freedBy: 'chef' | 'rival';
  /** Une tribu voisine soutient le rival (-1 : aucune). */
  backer: number;
  ruler: number;
  rival: number;
}

export interface Exile {
  who: number;
  /** Sa cité, celle où il s'est réfugié, qui l'a chassé, et combien sont partis avec lui. */
  from: number;
  at: number;
  by: number;
  tick: number;
  followers: number;
  /** Banni par un vote : il peut rentrer au bout de dix ans. */
  vote: boolean;
}

export function freshFactions() {
  return {
    /** Celui derrière qui se rangent les mécontents (-1 : personne), et leur part (0..1). */
    rival: -1,
    faction: 0,
    riot: null as Riot | null,
    riotAt: -1e9,
    factionTold: 0,
  };
}
export type FactionState = ReturnType<typeof freshFactions>;

const YEAR = 360 * TICKS_PER_DAY;
/** Il faut du monde pour qu'il y ait deux camps. */
const CROWD = 90;
/** À partir de là, tout le monde a choisi. */
export const SPLIT = 0.32;
const VOTE = 0.22;
const TERM = 10 * YEAR;
/** Un banni ne va pas au bout du monde. */
const FAR = 18;
const TOLD_SPLIT = 1;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const living = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.tribe[i] === t.id);
const ambition = (p: People, i: number) => (p.drive[i] + 1 - p.caution[i] + 1 - p.generosity[i]) / 3;
const inCity = (t: Tribe) => (t.city ? `À ${t.city}` : `Dans la tribu ${t.name}`);
const kin = (p: People, a: number, b: number) => p.partner[a] === b || p.mother[a] === b || p.father[a] === b || p.mother[b] === a || p.father[b] === a;

/** Une fois par jour : les combats de rue ; une fois par mois, les camps, les bannis et leur retour. */
export function dailyFactions(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number, W: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) {
      t.riot = null;
      continue;
    }
    if (t.riot) street(p, t, t.riot, rng, chronicle, tick, W);
    else if ((day + t.id * 13) % 30 === 0) camps(p, t, rng, chronicle, tick, W);
  }
  if (day % 30 === 11 && p.exiles.length) homesick(p, rng, chronicle, tick);
}

// --- Les deux camps ---

function challenger(p: People, t: Tribe, ruler: number): number {
  let best = -1, most = 0;
  for (const i of living(p, t)) {
    if (i === ruler || p.age[i] < 24 || p.age[i] > 58 || !isFree(p, i) || p.origin[i] >= 0 || p.army[i] >= 0 || kin(p, i, ruler)) continue;
    const s = (0.3 + p.prestige[i]) * (0.3 + ambition(p, i)) * (i === t.rival ? 1.3 : 1);
    if (s > most) (most = s), (best = i);
  }
  return best;
}

function camps(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const ruler = leaderOf(p, t);
  if (ruler < 0 || !isVillage(t) || t.population < CROWD || t.besieged >= 0) {
    t.faction *= 0.9;
    return;
  }
  t.rival = challenger(p, t, ruler);
  if (t.rival < 0) return void (t.faction = 0);
  const r = t.rival;
  // Une dynastie, des lois et des votes calment les choses ; la colère, les malheurs et un nom connu les enveniment.
  // Dans une petite ville, tout le monde est cousin ; dans une grande, chacun a ses clients, et ceux qui doivent du grain écoutent qui promet d'effacer les dettes.
  const size = clamp01(Math.log2(t.population / CROWD) / 3.5), equal = clamp01(p.prestige[r] / Math.max(0.4, p.prestige[ruler]) - 0.55);
  const heat = 0.05 + 0.55 * t.grudge + 0.4 * t.crisis + 0.25 * Math.max(0, avgHunger(p, t) - 0.3) + 0.3 * equal + 0.5 * (ambition(p, r) - 0.5) + 0.14 * size + 1.2 * Math.min(0.15, t.debtors / t.population);
  const calm = 0.012 * t.laws.length + (t.rule === 'citoyens' ? 0.05 : t.rule === 'conseil' ? 0.03 : 0) + (t.atWar.length ? 0.1 : 0) + 0.1 * will(p, t).generosity;
  t.faction += (clamp01(heat - calm) - t.faction) * 0.12;
  if (t.faction < 0.15) t.factionTold &= ~TOLD_SPLIT;
  // Là où les citoyens votent, on n'attend pas la colère : chaque année ou presque, on se demande si quelqu'un devient trop puissant.
  if (t.faction < (t.rule === 'citoyens' ? VOTE : SPLIT)) return;
  if (!(t.factionTold & TOLD_SPLIT)) {
    t.factionTold |= TOLD_SPLIT;
    chronicle.add(tick, `${inCity(t)}, on ne se salue plus d'une rue à l'autre. Les uns suivent ${p.names[ruler]}, les autres ne jurent que par ${p.names[r]}${t.grudge > 0.4 ? ', qui parle de partager le grain' : t.crisis > 0.3 ? ', qui dit que rien de tout cela ne serait arrivé avec un autre' : ''}.`, t.id);
    return;
  }
  if (tick - t.riotAt < 3 * YEAR || !rng.chance(0.1 + 0.4 * Math.max(0, t.faction - SPLIT))) return;
  const soul = will(p, t);
  if (t.rule === 'citoyens') return vote(p, t, ruler, r, chronicle, tick, W);
  if (rng.chance(clamp01(0.7 * soul.generosity + 0.35 * soul.sociability - 0.25 - t.faction * 0.3))) return embrace(p, t, ruler, r, chronicle, tick);
  // Un rival hardi, avec du monde derrière lui, n'attend pas qu'on vienne le chercher.
  if (rng.chance(clamp01(1.6 * (t.faction - 0.3) + 0.5 * (0.5 - p.caution[r])))) return revolt(p, t, ruler, r, rng, chronicle, tick, W);
  const host = refuge(p, t, tick, W);
  if (!host) return;
  const n = banish(p, t, r, host, ruler, tick, Math.round(t.faction * 0.12 * t.population), rng, false);
  t.faction *= 0.45;
  t.riotAt = tick;
  t.grudge = clamp01(t.grudge + 0.05);
  const male = p.sex[r] === 1;
  chronicle.add(tick, `${p.names[ruler]} fait chasser ${p.names[r]} ${cityFrom(t)} : on ${male ? 'le' : 'la'} raccompagne à la porte avec ce qu'${male ? 'il' : 'elle'} peut porter${n > 1 ? `, et ${n - 1} des siens ${male ? 'le' : 'la'} suivent` : ''}. ${host.city || `La tribu ${host.name}`}${atWar(t, host) ? ', l’ennemie,' : ''} leur ouvre la sienne.`, t.id);
}

const cityFrom = (t: Tribe) => (t.city ? `de ${t.city}` : `du village`);

/** On se réconcilie : une place à la table, et un peu plus de grain pour tout le monde. */
function embrace(p: People, t: Tribe, ruler: number, r: number, chronicle: Chronicle, tick: number): void {
  t.faction *= 0.3;
  t.grudge *= 0.7;
  t.riotAt = tick;
  t.factionTold &= ~TOLD_SPLIT;
  honor(p, ruler, 0.2, p.sex[ruler] ? 'a tendu la main à son rival' : 'a tendu la main à qui voulait sa place');
  p.job[r] ||= t.found.includes('writing') ? Job.Scribe : Job.Keeper;
  chronicle.add(tick, `${p.names[ruler]} va trouver ${p.names[r]} chez ${p.sex[r] ? 'lui' : 'elle'}, sans gardes, et lui confie ${p.job[r] === Job.Scribe ? 'les comptes de la cité' : 'les clés du grenier'}. Le soir, les deux camps mangent ${bygone(t) ? 'à la même table' : 'au même feu'} ${t.city ? `à ${t.city}` : `dans la tribu ${t.name}`}.`, t.id);
}

/** Les citoyens votent : l'un des deux s'en va dix ans. */
function vote(p: People, t: Tribe, ruler: number, r: number, chronicle: Chronicle, tick: number, W: number): void {
  const host = refuge(p, t, tick, W);
  if (!host) return;
  const out = t.faction > 0.5 ? ruler : r, stays = out === r ? ruler : r;
  const voters = living(p, t).filter((i) => p.age[i] >= 18 && isFree(p, i) && p.origin[i] < 0).length;
  banish(p, t, out, host, stays, tick, 0, null, true);
  if (out === ruler) t.chief = t.ruler = stays;
  t.faction *= 0.35;
  t.riotAt = tick;
  if (bygone(t)) return void chronicle.add(tick, `${inCity(t)}, ${voters} citoyens glissent un nom dans une enveloppe, et ${p.names[out]} perd. ${p.sex[out] ? 'Il' : 'Elle'} parle de complot, fait ses valises, et part écrire ses mémoires ${host.city ? `à ${host.city}` : `chez la tribu ${host.name}`}.`, t.id);
  chronicle.add(tick, `${inCity(t)}, chacun des ${voters} citoyens écrit un nom sur un tesson : celui de ${p.names[out]} sort le plus souvent. ${p.sex[out] ? 'Il' : 'Elle'} doit partir dix ans, garde ses biens, et trouve un toit ${host.city ? `à ${host.city}` : `dans la tribu ${host.name}`}.`, t.id);
}

/** Où va un banni : là où l'on n'aime pas ceux qui l'ont chassé, si possible. */
function refuge(p: People, t: Tribe, tick: number, W: number): Tribe | null {
  let best: Tribe | null = null, top = 0.1;
  for (const o of p.tribes) {
    if (o === t || o.population <= 0 || !isVillage(o) || t.relations[o.id] === undefined || o.besieged >= 0 || o.closedUntil > tick) continue;
    const far = dist(t.campX, t.campY, o.campX, o.campY, W);
    if (far > FAR) continue;
    const s = 1 - (t.relations[o.id] ?? 0) + (atWar(t, o) ? 0.6 : 0) - (allied(t, o) ? 0.6 : 0) + (o.city ? 0.3 : 0) - far / 14 - (o.overlord === t.id ? 1 : 0);
    if (s > top) (top = s), (best = o);
  }
  return best;
}

/** Il part, avec sa famille et ceux qui le suivent. Renvoie combien ils sont. */
function banish(p: People, t: Tribe, who: number, host: Tribe, by: number, tick: number, most: number, rng: Rng | null, voted: boolean): number {
  const before = t.population, old = new Set(p.members[host.id] ?? []);
  const go = (i: number) => {
    const mate = p.partner[i];
    moveTo(p, i, host);
    if (mate >= 0 && p.alive[mate] && p.tribe[mate] === t.id && isFree(p, mate) && p.army[mate] < 0) moveTo(p, mate, host);
  };
  go(who);
  if (rng) {
    const pool = living(p, t).filter((i) => p.age[i] >= 16 && isFree(p, i) && p.army[i] < 0 && i !== t.chief && i !== by && !kin(p, i, by) && p.origin[i] < 0);
    while (pool.length && before - t.population < most) {
      const [i] = pool.splice(rng.int(pool.length), 1);
      if (p.tribe[i] === t.id) go(i);
    }
  }
  for (const i of p.members[host.id]) if (!old.has(i)) (p.origin[i] = t.id), (p.movedAt[i] = p.boundAt[i] = tick);
  const n = before - t.population;
  p.exiles.push({ who, from: t.id, at: host.id, by, tick, followers: n - 1, vote: voted });
  if (!voted) remember(t, host, 'banni', -0.12, 'ils abritent ceux que nous avons chassés', tick, 0.4);
  if (t.rival === who) t.rival = -1;
  return n;
}

// --- La rue ---

function revolt(p: People, t: Tribe, ruler: number, r: number, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const able = living(p, t).filter((i) => i !== ruler && i !== r && p.age[i] >= 16 && p.age[i] <= 52 && p.army[i] < 0 && p.health[i] > 0.5 && !isCaptive(p, i) && (p.sex[i] === 1 || p.caution[i] < 0.35));
  const loyal: number[] = [ruler], rebels: number[] = [r];
  for (const i of able) {
    // Les soldats que l'on paie et la famille tiennent pour celui qui gouverne ; ceux qui ont faim, pour l'autre.
    const lean = t.faction + 0.25 * (p.hunger[i] - 0.4) - (p.job[i] === Job.Soldier || p.job[i] === Job.Guard ? 0.3 : 0) - (kin(p, i, ruler) ? 1 : 0) + (kin(p, i, r) ? 1 : 0);
    const pick = rng.next();
    if (pick < lean * 0.8) rebels.push(i);
    else if (pick > 0.55 + 0.25 * t.faction) loyal.push(i);
  }
  if (rebels.length < 5 || loyal.length < 3) return;
  // On promet la liberté aux captifs, comme à Corcyre : le camp le moins nombreux y pense le premier.
  const slaves = living(p, t).filter((i) => isCaptive(p, i) && p.age[i] >= 15 && p.age[i] <= 50), weak = rebels.length <= loyal.length ? rebels : loyal;
  let freed = 0;
  if (slaves.length >= 3) for (const i of slaves) if (rng.chance(0.7)) release(p, i), weak.push(i), freed++;
  const enemy = p.tribes.find((o) => o.population > 0 && o !== t && (atWar(t, o) || (t.relations[o.id] ?? 0) < -0.45) && dist(o.campX, o.campY, t.campX, t.campY, W) < 12);
  t.riot = { since: tick, until: tick + (2 + rng.int(3)) * TICKS_PER_DAY, loyal, rebels, dead: 0, freed, freedBy: weak === rebels ? 'rival' : 'chef', backer: enemy ? enemy.id : -1, ruler, rival: r };
  t.riotAt = tick;
  chronicle.add(
    tick,
    `${inCity(t)}, on se bat dans la rue. ${p.names[r]} et ${rebels.length - 1} autres barrent ${bygone(t) ? `les rues avec des pavés, des lits et ${useOf(t, 'automobile') > 0.3 ? 'deux autobus' : 'des omnibus renversés'}` : 'la place avec des charrettes'} ; ${p.names[ruler]} tient ${bygone(t) ? (useOf(t, 'radio') > 0.3 ? 'la radio et la caserne' : 'la caserne et la poste') : t.hallKind === 'palais' && t.hall > 0.5 ? 'le palais' : t.granary > 0.5 ? 'le grenier' : 'la porte'} avec ${loyal.length - 1} fidèles.${freed ? ` ${weak === rebels ? p.names[r] : p.names[ruler]} promet la liberté aux captifs : ${freed} le rejoignent.` : ''}${enemy ? ` La tribu ${enemy.name} fait passer des armes ${p.sex[r] ? 'au rival' : 'à la rivale'}.` : ''}`,
    t.id,
  );
}

const standing = (p: People, t: Tribe, list: number[]) => list.filter((i) => p.alive[i] && p.tribe[i] === t.id && p.health[i] > 0.3);

/** Une journée de combats de rue. */
function street(p: People, t: Tribe, riot: Riot, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const loyal = standing(p, t, riot.loyal), rebels = standing(p, t, riot.rebels);
  const might = (list: number[], extra: number) => list.reduce((s, i) => s + (p.job[i] === Job.Soldier || p.job[i] === Job.Guard ? 1.8 : 1) * (1.1 - 0.5 * p.caution[i]), 0) * extra;
  const a = might(loyal, 1.15), b = might(rebels, riot.backer >= 0 ? 1.25 : 1);
  const hit = (list: number[], n: number) => {
    const left = [...list];
    for (let k = Math.floor(n) + (rng.chance(n % 1) ? 1 : 0); k > 0 && left.length; k--) {
      const [i] = left.splice(rng.int(left.length), 1);
      p.health[i] = rng.chance(0.3) ? 0 : p.health[i] - 0.35 - 0.3 * rng.next();
      p.woundedAt[i] = tick;
      p.woundedBy[i] = t.id;
      if (p.health[i] <= 0) riot.dead++;
    }
  };
  hit(rebels, 0.05 * a);
  hit(loyal, 0.05 * b);
  if (!t.blaze && t.fireFirsts & FireFirst.Village && rng.chance(0.3)) light(t, 0.3, tick);
  const over = tick >= riot.until || loyal.length < 0.45 * riot.loyal.length || rebels.length < 0.45 * riot.rebels.length || t.besieged >= 0;
  if (over) settle(p, t, riot, standing(p, t, riot.loyal), standing(p, t, riot.rebels), a, b, rng, chronicle, tick, W);
}

function settle(p: People, t: Tribe, riot: Riot, loyal: number[], rebels: number[], a: number, b: number, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  t.riot = null;
  t.faction = 0.1;
  t.factionTold &= ~TOLD_SPLIT;
  t.crisis = clamp01(t.crisis + 0.3);
  const { ruler, rival } = riot, up = (i: number) => p.alive[i] === 1 && p.health[i] > 0 && p.tribe[i] === t.id;
  const won = up(rival) && (!up(ruler) || b * (0.7 + 0.6 * rng.next()) > a);
  const toll = riot.dead ? `${riot.dead} mort${riot.dead > 1 ? 's' : ''}` : 'aucun mort', days = Math.max(1, Math.round((tick - riot.since) / TICKS_PER_DAY));
  const host = refuge(p, t, tick, W), head = won ? ruler : rival, side = won ? loyal : rebels;
  let fate = '';
  if (!up(head)) fate = `${p.names[head]} est tombé${p.sex[head] ? '' : 'e'} dans la mêlée`;
  else if (host) {
    const n = banish(p, t, head, host, won ? rival : ruler, tick, 2 + Math.round(0.35 * side.length), rng, false);
    fate = `${p.names[head]} s'enfuit la nuit avec ${n === 2 ? 'un seul' : n - 1} des siens et trouve refuge ${host.city ? `à ${host.city}` : `dans la tribu ${host.name}`}`;
  } else {
    p.prestige[head] *= 0.4;
    fate = `${p.names[head]} jure devant tous de ne plus rien demander`;
  }
  if (won) {
    // Porté par la foule, on ne gouverne pas toujours seul : ceux qui se sont battus veulent leur part.
    const many = t.population >= 100 && t.voice > 0.5 && (p.generosity[rival] > 0.5 || riot.freedBy === 'rival');
    seizePower(p, t, rival, many ? 'citoyens' : 'chef', tick);
    honor(p, rival, 0.8, p.sex[ruler] ? 'a renversé celui qui gouvernait' : 'a renversé celle qui gouvernait');
    t.grudge *= 0.4;
    chronicle.add(tick, `Après ${days} jour${days > 1 ? 's' : ''} de combats dans les rues ${cityFrom(t)} et ${toll}, ${p.names[rival]} l'emporte. ${fate}. ${many ? 'Ceux qui se sont battus ne veulent plus obéir à une seule personne : désormais, on votera' : `${p.sex[rival] ? 'Il' : 'Elle'} s'assoit à sa place`}.`, t.id);
  } else {
    t.grudge = clamp01(t.grudge * 0.8 + 0.05);
    if (up(ruler)) honor(p, ruler, 0.4, 'a tenu bon contre une révolte');
    chronicle.add(tick, `Après ${days} jour${days > 1 ? 's' : ''} de combats dans les rues ${cityFrom(t)} et ${toll}, ${up(ruler) ? `${p.names[ruler]} garde sa place` : 'les révoltés posent leurs armes'}. ${fate}.`, t.id);
  }
}

// --- Les bannis ---

/** Le mal du pays : on rentre quand celui qui vous a chassé n'est plus là, ou quand les dix ans sont passés. */
function homesick(p: People, rng: Rng, chronicle: Chronicle, tick: number): void {
  p.exiles = p.exiles.filter((e) => {
    const t = p.tribes[e.from], host = p.tribes[e.at];
    if (!p.alive[e.who] || p.tribe[e.who] !== e.at || t.population <= 0 || !isVillage(t)) return false;
    const served = e.vote && tick - e.tick > TERM, gone = !p.alive[e.by] || leaderOf(p, t) !== e.by;
    if (!atWar(t, host) && t.besieged < 0 && host.besieged < 0 && (served || (gone && rng.chance(0.03 + 0.1 * will(p, t).generosity)))) {
      const back = comeBack(p, e, t, host);
      honor(p, e.who, 0.2, p.sex[e.who] ? 'a connu l’exil et en est revenu' : 'a connu l’exil et en est revenue');
      chronicle.add(tick, `${served ? 'Les dix ans sont passés' : `${p.names[e.by]} ne gouverne plus ${t.city || `la tribu ${t.name}`}`} : ${p.names[e.who]} rentre d'exil${back > 1 ? ` avec ${back === 2 ? 'un seul' : back - 1} des siens` : ''} et retrouve sa maison${tick - e.tick > 3 * YEAR ? (p.sex[e.who] ? '. Des enfants qu’il n’a jamais vus lui demandent qui il est' : '. Des enfants qu’elle n’a jamais vus lui demandent qui elle est') : ''}.`, t.id);
      return false;
    }
    // Il parle, tous les soirs, de ce qu'on lui a pris : ses hôtes finissent par y penser.
    if (!e.vote && p.prestige[e.who] > 0.4 && !allied(host, t)) remember(host, t, 'banni', -0.02 * (1.2 - p.caution[e.who]), `${p.names[e.who]}, qu'ils ont chassé${p.sex[e.who] ? '' : 'e'}, demande justice`, tick, 0.5);
    return true;
  });
}

/** Ceux qui étaient partis avec lui et vivent encore là-bas reviennent. */
function comeBack(p: People, e: Exile, t: Tribe, host: Tribe): number {
  const n = host.population;
  const home = (i: number) => {
    if (p.alive[i] && p.tribe[i] === host.id && p.army[i] < 0) moveTo(p, i, t);
  };
  home(e.who);
  for (const i of [...(p.members[host.id] ?? [])]) if (p.origin[i] === t.id && p.age[i] >= 16 && Math.abs(p.movedAt[i] - e.tick) < TICKS_PER_DAY) home(i);
  return n - host.population;
}

/** L'exilé de B qui vit chez A, s'il y en a un que l'on écoute encore. */
export const exileOf = (p: People, A: Tribe, B: Tribe): Exile | undefined => p.exiles.find((e) => e.at === A.id && e.from === B.id && p.alive[e.who] && p.tribe[e.who] === A.id);

/** Une nuit de siège : quelqu'un, dedans, ouvre-t-il la porte à l'exilé qui attend dehors ? */
export const opensGate = (p: People, A: Tribe, B: Tribe, rng: Rng): Exile | null => {
  const e = exileOf(p, A, B);
  return e && rng.chance(0.012 + 0.04 * B.faction + 0.03 * B.grudge + 0.01 * Math.min(2, p.prestige[e.who])) ? e : null;
};

/** La ville est prise : le vainqueur y remet l'exilé, qui lui doit tout. Renvoie son numéro, ou -1. */
export function putBack(p: People, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number): number {
  const e = exileOf(p, A, B);
  if (!e || B.population < 15) return -1;
  const old = leaderOf(p, B);
  comeBack(p, e, B, A);
  if (p.tribe[e.who] !== B.id) moveTo(p, e.who, B, false);
  p.exiles = p.exiles.filter((o) => o !== e);
  if (old >= 0) p.prestige[old] *= 0.5;
  seizePower(p, B, e.who, 'chef', tick);
  p.prestige[e.who] += 1.5;
  // Ramené par des soldats étrangers : on lui obéit, on ne l'aime pas.
  B.grudge = clamp01(B.grudge + 0.15);
  remember(B, A, 'retour', B.overlord === A.id ? 0.35 : 0.2, `ils ont ramené ${p.names[e.who]}`, tick, 0.6);
  chronicle.add(tick, `${p.names[e.who]}, chassé${p.sex[e.who] ? '' : 'e'} ${cityFrom(B)} il y a ${Math.max(1, Math.round((tick - e.tick) / YEAR))} an${tick - e.tick > 1.5 * YEAR ? 's' : ''}, y rentre derrière les soldats de la tribu ${A.name} et reprend sa place. On ferme les volets sur son passage.`, B.id);
  return e.who;
}

// --- Dans la rue, et sur la fiche ---

/** Est-il de ceux qui se battent ? Renvoie ce qu'il fait, ou ''. */
export function brawls(p: People, t: Tribe, i: number, hour: number): string {
  const r = t.riot;
  if (!r || hour < 7 || hour > 20 || p.health[i] < 0.35) return '';
  if (r.rebels.includes(i)) return i === r.rival ? 'mène les siens dans la rue' : `se bat dans la rue pour ${p.names[r.rival]}`;
  return r.loyal.includes(i) ? (i === r.ruler ? 'se bat pour garder sa place' : `se bat dans la rue pour ${p.names[r.ruler]}`) : '';
}

/** Trois endroits de la place que l'on a barrés, à l'entrée d'une rue : leur direction depuis le feu, et à quelle distance. */
export const streets = (t: Pick<Tribe, 'id'>): { ang: number; out: number }[] => [0, 1, 2].map((g) => ({ ang: t.id * 1.7 + g * 2.2, out: 0.1 + 0.017 * g }));

/** Où il se tient : les deux camps se font face dans une rue, de chaque côté d'une barricade. */
export function barricade(t: Tribe, i: number): [number, number] {
  const r = t.riot!, side = r.rebels.includes(i) ? 1 : -1, list = side > 0 ? r.rebels : r.loyal, k = Math.max(0, list.indexOf(i));
  // Quelques groupes, dans des rues différentes : on ne se range pas en ligne.
  const { ang, out } = streets(t)[k % 3];
  const row = Math.floor(k / 3), wide = ((row * 0.6180339887) % 1) * 0.15 - 0.075, deep = side * (0.034 + 0.013 * (row % 6) + 0.005 * ((k * 0.37) % 1));
  const ox = Math.cos(ang) * out, oy = Math.sin(ang) * out * 0.9;
  return [t.campX + ox + Math.cos(ang) * deep - Math.sin(ang) * wide, t.campY + oy + Math.sin(ang) * deep + Math.cos(ang) * wide];
}

export interface FactionView {
  /** Celui qui veut la place (vide : personne), son numéro et la part de ceux qui le suivent. */
  rival: string;
  rivalId: number;
  share: number;
  riot: [number, number] | null;
  /** Ceux que cette tribu a chassés, et où ils vivent ; ceux qu'elle abrite, et d'où ils viennent. */
  gone: { id: number; name: string; at: number }[];
  hosts: { id: number; name: string; from: number }[];
}
export const NO_FACTION: FactionView = { rival: '', rivalId: -1, share: 0, riot: null, gone: [], hosts: [] };

export function factionView(p: People, t: Tribe): FactionView {
  const shown = t.faction >= 0.22 && t.rival >= 0 && p.alive[t.rival] === 1;
  if (!shown && !t.riot && !p.exiles.length) return NO_FACTION;
  const alive = p.exiles.filter((e) => p.alive[e.who]);
  return {
    rival: shown ? p.names[t.rival] : '',
    rivalId: shown ? t.rival : -1,
    share: t.faction,
    riot: t.riot ? [standing(p, t, t.riot.loyal).length, standing(p, t, t.riot.rebels).length] : null,
    gone: alive.filter((e) => e.from === t.id).map((e) => ({ id: e.who, name: p.names[e.who], at: e.at })),
    hosts: alive.filter((e) => e.at === t.id).map((e) => ({ id: e.who, name: p.names[e.who], from: e.from })),
  };
}
