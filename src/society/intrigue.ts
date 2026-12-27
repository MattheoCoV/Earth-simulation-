import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isFree } from './bondage';
import { isVillage } from './cohesion';
import { remember } from './diplomacy';
import { enjoys } from './goods';
import { shake, title, will } from './polity';
import { honor } from './prestige';
import { isApart, neighbours, teachHome, type Roamer } from './roamers';
import type { World } from '../world/world';
import { hasWork } from './works';
import { toldDeath } from '../events/telling';

/**
 * Ce qui se dit à voix basse.
 *
 * Lois du monde :
 * - deux princes qui se parlent se battent moins, à condition que quelqu'un fasse le chemin. Un **ambassadeur** part avec des cadeaux ;
 *   il est bien reçu, ou humilié, selon l'hôte et ce que l'on se doit déjà ;
 * - ce qu'un voisin sait faire et ne montre pas, on peut aller le voir sans le dire : un **espion** vit des mois chez lui
 *   (vers 552, deux moines rapportent de Chine des œufs de vers à soie dans des cannes creuses) ;
 * - quelqu'un d'ambitieux, un maître que l'on n'aime plus, et quelques amis : un **complot**. Plus on est nombreux, plus on est fort, et plus
 *   on parle. Il finit dans une coupe ou sur une place ;
 * - un prince qui a eu peur ne mange plus rien que quelqu'un d'autre n'ait goûté avant lui : le **goûteur**.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** On ne frappe pas seul. */
const ENOUGH = 3;

export interface Plot {
  /** Qui en a eu l'idée, contre qui, et avec qui. */
  head: number;
  against: number;
  friends: number[];
  since: number;
}

export function freshIntrigue() {
  return {
    plot: null as Plot | null,
    /** Combien il y en a eu, et le dernier. */
    plots: 0,
    plottedAt: -1e9,
    /** Celui ou celle qui goûte avant le prince. */
    taster: -1,
    embassies: 0,
    envoyAt: -1e9,
    /** Secrets rapportés de chez les autres. */
    secrets: 0,
  };
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const him = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function dailyIntrigue(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) {
      t.plot = null;
      continue;
    }
    if ((day + t.id * 19) % 30) continue;
    const j = t.taster;
    if (j >= 0 && (!p.alive[j] || p.tribe[j] !== t.id || p.army[j] >= 0 || t.rule !== 'chef' || j === leaderOf(p, t))) t.taster = -1;
    if (!isVillage(t)) continue;
    send(p, t, world, rng, chronicle, tick);
    whisper(p, t, rng, chronicle, tick);
  }
}

// --- Les envoyés --- (ils marchent comme les voyageurs, voir roamers.ts)

function send(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const L = leaderOf(p, t);
  if (L < 0 || t.roamers.length || t.population < 90 || t.pest || t.besieged >= 0 || (t.rank === '' && !t.city) || !t.found.includes('iron')) return;
  const soul = will(p, t), envoy = tick - t.envoyAt > 5 * YEAR && t.silver > 0.4 * t.population && rng.chance(0.03 * (0.4 + soul.sociability + 0.5 * soul.caution));
  const spy = !envoy && rng.chance(0.012 * (1.5 - soul.generosity));
  if (!envoy && !spy) return;
  const rel = (o: Tribe) => t.relations[o.id] ?? 0;
  const out = neighbours(p, t, world).filter((o) => leaderOf(p, o) >= 0 && (envoy ? rel(o) > -0.6 && rel(o) < 0.35 : rel(o) < 0.25 && o.found.some((s) => !t.found.includes(s))));
  if (!out.length) return;
  // À qui l'on a le plus besoin de parler : le plus grand, le plus fâché. L'espion va chez celui qui en sait le plus.
  const need = (o: Tribe) => (envoy ? o.population * (1 - rel(o)) : o.found.filter((s) => !t.found.includes(s)).length);
  const T = out.reduce((a, b) => (need(b) > need(a) ? b : a));
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= (envoy ? 28 : 20) && p.age[i] < 55 && !p.job[i] && isFree(p, i) && !p.serf[i] && p.army[i] < 0 && i !== L && i !== t.ruler && i !== t.jester && i !== t.taster && p.health[i] > 0.7 && p.sick[i] <= 0 && p.pregnantSince[i] < 0);
  if (folk.length < 8) return;
  const fit = (i: number) => (envoy ? p.sociability[i] + 0.1 * Math.min(4, p.prestige[i]) : p.curiosity[i] + p.caution[i]);
  const who = folk.reduce((a, b) => (fit(b) > fit(a) ? b : a));
  p.post[who] = -1;
  t.roamers.push({ who, kind: envoy ? 'ambassadeur' : 'espion', at: t.id, to: T.id, until: tick, left: tick, trail: [], seen: [t.id], back: false, learned: [] });
  if (envoy) {
    t.envoyAt = tick;
    t.silver -= 0.15 * t.population;
    if (!t.embassies++) chronicle.add(tick, `${title(p, t)} envoie ${p.names[who]} parler en son nom à ${nameOf(T)}, avec trois coffres, un ours apprivoisé et l’ordre de ne se fâcher de rien.`, t.id);
  } else chronicle.add(tick, `${p.names[who]} quitte ${nameOf(t)} un matin, habillé${him(p, who, '', 'e')} en marchand${him(p, who, '', 'e')} d’aiguilles. À ${nameOf(T)}, on sait faire des choses que l’on ne montre à personne.`, t.id);
}

/** Il est arrivé chez l'autre (voir step dans roamers.ts). */
export function received(p: People, t: Tribe, T: Tribe, r: Roamer, rng: Rng, chronicle: Chronicle, tick: number): void {
  const i = r.who;
  if (r.kind === 'espion') {
    const secrets = T.found.filter((s) => !t.found.includes(s));
    if (secrets.length) r.learned.push(secrets[rng.int(secrets.length)]);
    return;
  }
  const host = will(p, T), old = T.relations[t.id] ?? 0, tell = t.embassies === 1 || rng.chance(0.2);
  T.silver += 0.15 * t.population;
  if (0.35 * host.generosity + 0.35 * host.sociability + 0.3 * old + 0.15 * p.sociability[i] + 0.4 * rng.next() > 0.4) {
    remember(T, t, 'ambassade', 0.25, 'ils sont venus nous parler, avec des cadeaux', tick, 0.6);
    remember(t, T, 'ambassade', 0.25, 'ils ont bien reçu les nôtres', tick, 0.6);
    p.prestige[i] += 0.4;
    if (tell) chronicle.add(tick, `À ${nameOf(T)}, ${lower(title(p, T))} fait asseoir ${p.names[i]} à sa droite. On ne parle de rien d’important avant le troisième plat ; au septième, ${old < -0.1 ? 'on ne sait plus très bien pourquoi l’on se détestait' : 'on se promet beaucoup de choses'}.`, t.id);
  } else {
    remember(t, T, 'ambassade', -0.3, 'ils se sont moqués de notre envoyé', tick, 0.8);
    p.health[i] = Math.max(0.3, p.health[i] - 0.1);
    if (tell) chronicle.add(tick, `${title(p, T)} laisse ${p.names[i]} attendre neuf jours dans la cour de ${nameOf(T)}, garde les coffres, et lui rend l’ours. À ${nameOf(t)}, on compte les insultes.`, t.id);
  }
}

/** Un jour de plus chez les autres ; faux si on l'a pris. */
export function lurk(p: People, t: Tribe, T: Tribe, r: Roamer, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  if (r.kind !== 'espion' || T === t || T.population <= 0 || !rng.chance((T.watch ? 0.0016 : 0.0009) * (0.6 + will(p, T).caution) * (1.6 - p.caution[r.who]))) return true;
  const i = r.who, hard = will(p, T).generosity < 0.5;
  remember(T, t, 'espion', -0.3, 'ils nous ont envoyé un espion', tick, 0.8);
  if (hard) {
    toldDeath(p, i, tick);
    remember(t, T, 'espion', -0.15, 'ils ont pendu l’un des nôtres', tick, 0.5);
  } else p.prestige[i] *= 0.5;
  chronicle.add(tick, `${him(p, i, 'Un marchand', 'Une marchande')} d’aiguilles qui dessine les outils des autres : à ${nameOf(T)}, on finit par ouvrir le sac de ${p.names[i]}. ${hard ? `On l${him(p, i, 'e', 'a')} pend le soir même` : 'On lui rend ses aiguilles, pas ses dessins, et on lui montre la route'}.`, T.id);
  if (hard) return false;
  (r.learned = []), (r.back = true), (r.to = t.id);
  return true;
}

/** Il est rentré. */
export function reported(p: People, t: Tribe, r: Roamer, chronicle: Chronicle, tick: number): void {
  if (r.kind !== 'espion' || !r.learned.some((s) => !t.found.includes(s as Tribe['found'][number]))) return;
  teachHome(p, t, r);
  t.secrets++;
  honor(p, r.who, 0.8, 'a rapporté un secret');
  chronicle.add(tick, `${p.names[r.who]} rentre à ${nameOf(t)} avec une canne creuse, et la casse sur son genou devant ${lower(title(p, t))}. ${nameOf(p.tribes[r.seen[1]]).replace(/^la/, 'La')} n’a plus de secret.`, t.id);
}

// --- Les complots ---

function whisper(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const L = leaderOf(p, t), P = t.plot, ok = (i: number) => p.alive[i] && p.tribe[i] === t.id && p.army[i] < 0 && i !== L && !isApart(t, i);
  if (P && (t.rule !== 'chef' || L !== P.against || !ok(P.head) || tick - P.since > 6 * YEAR)) t.plot = null;
  if (L < 0 || t.rule !== 'chef' || t.population < 90 || t.pest || t.besieged >= 0 || (t.rank === '' && !t.city)) return;
  const soul = will(p, t);
  if (!t.plot) {
    if (P || tick - t.plottedAt < 6 * YEAR || !rng.chance(0.012 * (0.3 + t.grudge + t.crisis) * (1.5 - soul.generosity))) return;
    // Quelqu'un que l'on écoute déjà, et qui n'a pas trop de scrupules.
    const near = (p.members[t.id] ?? []).filter((i) => ok(i) && p.age[i] >= 20 && p.age[i] < 60 && isFree(p, i) && !p.serf[i] && i !== t.jester && i !== t.taster).sort((a, b) => p.prestige[b] - p.prestige[a]).slice(0, 10);
    const who = near.filter((i) => p.generosity[i] < 0.5 && p.caution[i] < 0.65).sort((a, b) => p.generosity[a] + p.caution[a] - p.generosity[b] - p.caution[b])[0];
    if (who === undefined) return;
    t.plot = { head: who, against: L, friends: [], since: tick };
    return;
  }
  const plot = t.plot, inn = hasWork(p, t, 'taverne') || enjoys(t, 'bière');
  plot.friends = plot.friends.filter(ok);
  // On parle mieux autour d'une table, et trop.
  if (rng.chance(0.3 + (inn ? 0.15 : 0))) {
    const more = (p.members[t.id] ?? []).filter((i) => ok(i) && i !== plot.head && !plot.friends.includes(i) && p.age[i] >= 18 && p.generosity[i] < 0.6 && isFree(p, i));
    if (more.length) plot.friends.push(more[rng.int(more.length)]);
  }
  const loose = plot.friends.reduce((s, i) => s + p.sociability[i] * (1.2 - p.caution[i]), 0);
  if (rng.chance(Math.min(0.5, 0.035 * loose * (0.6 + soul.caution) + (t.jester >= 0 ? 0.02 : 0)))) return caught(p, t, plot, L, rng, chronicle, tick);
  if (plot.friends.length < ENOUGH || !rng.chance(0.2)) return;
  t.plots++;
  t.plottedAt = tick;
  t.plot = null;
  const j = t.taster;
  if (j >= 0) {
    t.taster = -1;
    p.health[j] = 0;
    p.sick[j] = Math.max(p.sick[j], 1);
    chronicle.add(tick, `${p.names[j]} goûte la soupe, comme tous les soirs, et repose la cuillère. ${title(p, t)} n’a pas touché à la sienne. À ${nameOf(t)}, on ferme les portes de la grande salle, et l’on compte qui manque : ${p.names[plot.head]} n’est pas allé${him(p, plot.head, '', 'e')} loin.`, t.id);
    return punish(p, t, plot, true);
  }
  const old = lower(title(p, t));
  p.health[L] = 0;
  p.sick[L] = Math.max(p.sick[L], 1);
  // Le lendemain, c'est lui que l'on écoute ; un enfant du mort peut encore régner sous sa garde (voir throne.ts).
  for (const i of p.members[t.id] ?? []) if (p.alive[i] && i !== L && i !== plot.head) p.prestige[plot.head] = Math.max(p.prestige[plot.head], p.prestige[i] + 0.3);
  shake(t, 0.35);
  t.grudge = Math.min(1, t.grudge + 0.1 * soul.generosity);
  for (const i of plot.friends) p.prestige[i] += 0.3;
  chronicle.add(tick, `Au milieu du repas, à ${nameOf(t)}, ${old} porte la main à sa gorge. On parle d’une arête de poisson. Il n’y avait pas de poisson. ${p.names[plot.head]} est ${him(p, plot.head, 'le premier', 'la première')} à pleurer.`, t.id);
}

function caught(p: People, t: Tribe, plot: Plot, L: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  t.plots++;
  t.plottedAt = tick;
  t.plot = null;
  const mild = will(p, t).generosity > 0.45 + 0.3 * rng.next(), n = plot.friends.length + 1, H = plot.head;
  chronicle.add(tick, mild
    ? `Une servante de ${nameOf(t)} a tout entendu derrière la tapisserie. ${title(p, t)} fait venir ${p.names[H]}, lui récite le complot mot pour mot, et lui sert à boire. ${him(p, H, 'Il', 'Elle')} n’osera plus jamais lever les yeux.`
    : `Une servante de ${nameOf(t)} a tout entendu derrière la tapisserie. ${n > 2 ? `Ils étaient ${n}, et se croyaient seuls. ` : ''}${title(p, t)} n’en garde qu’${him(p, H, 'un', 'une')} pour l’exemple : ${p.names[H]} monte sur la place, et ne redescend pas.`, t.id);
  if (mild) honor(p, L, 0.5, 'a pardonné à qui voulait sa mort');
  punish(p, t, plot, !mild);
}

function punish(p: People, t: Tribe, plot: Plot, dead: boolean): void {
  const H = plot.head, L = leaderOf(p, t);
  if (dead) (p.health[H] = 0), (p.sick[H] = Math.max(p.sick[H], 1));
  else p.prestige[H] *= 0.25;
  for (const i of plot.friends) p.prestige[i] *= 0.5;
  // Désormais, quelqu'un goûte avant.
  t.taster = (p.members[t.id] ?? []).find((i) => p.alive[i] && p.health[i] > 0 && i !== L && i !== H && i !== t.jester && !p.job[i] && p.age[i] >= 18 && p.age[i] < 45 && p.army[i] < 0 && isFree(p, i) && !isApart(t, i) && !plot.friends.includes(i)) ?? -1;
}

export interface IntrigueView {
  plot: { head: string; against: string; many: number } | null;
  taster: string;
  embassies: number;
  secrets: number;
}
export const NO_INTRIGUE: IntrigueView = { plot: null, taster: '', embassies: 0, secrets: 0 };
export const intrigueView = (p: People, t: Tribe): IntrigueView =>
  !t.plot && t.taster < 0 && !t.embassies && !t.secrets ? NO_INTRIGUE : {
    plot: t.plot ? { head: p.names[t.plot.head], against: p.names[t.plot.against], many: t.plot.friends.length + 1 } : null, taster: t.taster >= 0 ? p.names[t.taster] : '', embassies: t.embassies, secrets: t.secrets,
  };
