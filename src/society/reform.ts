import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isVillage } from './cohesion';
import { remember } from './diplomacy';
import { convert, faithName, mainFaith, trouble, type Faith } from './faith';
import { markets } from './money';
import { shake, title, will } from './polity';
import { honor } from './prestige';
import { knowsArt } from './scholars';
import { Job } from './trades';
import { hasWork } from './works';
import { bygone } from '../modern/state';

/**
 * Regarder soi-même, lire soi-même.
 *
 * Lois du monde :
 * - quelqu'un tourne une **longue-vue** vers la nuit et voit des lunes tourner autour d'une autre lumière. Si tout ne tourne pas autour de
 *   nous, alors peut-être que c'est nous qui tournons. Ceux qui gardent les livres sacrés n'aiment pas cette phrase ;
 * - une ville qui imprime ne peut plus décider seule de ce que l'on lit. Là où les prêtres sont riches et les gens en colère, une page clouée
 *   sur une porte fait en un mois le tour du pays : la même foi se **coupe en deux** ;
 * - deux moitiés d'une même foi se haïssent plus que deux fois étrangères. On se bat dans les rues, puis entre villes. Quand tout le monde
 *   est épuisé, quelqu'un signe enfin que chacun priera comme il veut : c'est l'**édit**. Ailleurs, la moitié la plus faible prend la mer.
 */
const YEAR = 360 * TICKS_PER_DAY;

export function freshReform() {
  return {
    /** 1 : on dit ici que la Terre tourne ; 2 : c'est interdit. Et qui l'a dit. */
    sun: 0 as 0 | 1 | 2,
    sunBy: '',
    sunAt: -1e9,
    /** Quand l'édit de tolérance a été signé (0 : jamais). */
    edict: 0,
    /** Jours de troubles entre les deux moitiés de la ville, et morts. */
    strife: 0,
    strifeDead: 0,
    strifeAt: -1e9,
    /** Ceux que l'on persécute rêvent d'un autre rivage (0..1). */
    exiles: 0,
  };
}
export type ReformState = ReturnType<typeof freshReform>;

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const at = (t: Tribe) => (t.city ? `à ${t.city}` : `dans la tribu ${t.name}`);
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const she = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);

/** Deux moitiés d'une même foi. */
export const sundered = (p: People, a: number, b: number) => a >= 0 && b >= 0 && a !== b && (p.faiths[a].branch === b || p.faiths[b].branch === a || (p.faiths[a].branch !== undefined && p.faiths[a].branch === p.faiths[b].branch));

/** Les deux moitiés qui vivent dans cette ville, la plus nombreuse d'abord. */
export function halves(p: People, t: Tribe): [Faith, Faith] | null {
  const list = Object.keys(t.flock).map(Number).filter((k) => t.flock[k] > 0.12).sort((a, b) => t.flock[b] - t.flock[a]);
  for (const a of list) for (const b of list) if (a !== b && t.flock[a] >= t.flock[b] && sundered(p, a, b)) return [p.faiths[a], p.faiths[b]];
  return null;
}

/** Une fois par mois ; les jours de troubles, tous les jours. */
export function dailyReform(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (t.strife > 0) riot(p, t, rng, chronicle, tick);
    if ((day + t.id * 31) % 30 || !isVillage(t)) continue;
    t.exiles *= 0.97;
    if (!bygone(t)) sky(p, t, rng, chronicle, tick);
    pamphlet(p, t, rng, chronicle, tick);
    split(p, t, rng, tick);
  }
}

// --- Le ciel ---

function sky(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.sun === 1) return;
  const minds = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.job[i] === Job.Scholar);
  if (t.sun === 2) {
    // Une génération plus tard, on le réimprime sans faire de bruit.
    if (tick - t.sunAt < 30 * YEAR || !minds.length || !rng.chance(0.02)) return;
    t.sun = 1;
    chronicle.add(tick, `${upper(at(t))}, le livre de ${t.sunBy} n’est plus interdit. Personne ne l’annonce : il est seulement de nouveau sur l’étagère.`, t.id);
    return;
  }
  // Ailleurs, on l'a lu.
  const told = markets(p, t).find(([o]) => o.sun === 1)?.[0];
  if (told && t.school > 0.3 && rng.chance(0.012 * (hasWork(p, told, 'imprimerie') ? 2 : 1))) {
    t.sun = 1;
    t.sunBy = told.sunBy;
    return;
  }
  if (!t.found.includes('spyglass') || !knowsArt(t, 'ciel', 2) || !minds.length || !rng.chance(hasWork(p, t, 'observatoire') ? 0.05 : 0.02)) return;
  const who = minds.reduce((a, b) => (p.curiosity[b] > p.curiosity[a] ? b : a)), name = p.names[who], first = !p.tribes.some((o) => o.sun);
  t.sun = 1;
  t.sunBy = name;
  t.sunAt = tick;
  honor(p, who, 2.5, 'a dit que la Terre tourne');
  t.arts.ciel = Math.min(1, (t.arts.ciel ?? 0) + 0.15);
  chronicle.add(tick, first
    ? `Quatre petites lumières changent de côté chaque nuit autour de la même étoile. ${name} les dessine, nuit après nuit, l’œil collé à un tube de cuivre. Elles tournent, mais pas autour de nous. ${she(p, who, 'Il', 'Elle')} finit par écrire la phrase que personne ne veut lire : ce n’est pas le ciel qui tourne, c’est la Terre, avec nous dessus.`
    : `À son tour, ${name} compte les lunes d’une autre lumière, ${at(t)}, et met le soleil au milieu.`, t.id);
  // Le procès : ceux qui gardent les textes sont puissants, ou ils ne le sont pas.
  const priests = (p.members[t.id] ?? []).filter((i) => p.alive[i] && (p.job[i] === Job.Priest || p.job[i] === Job.Monk)).length, soul = will(p, t);
  if (priests < 2 || mainFaith(t) < 0 || soul.caution + 0.08 * priests - soul.generosity * 0.6 + 0.3 * rng.next() < 0.6) return;
  const proud = p.drive[who] - p.caution[who] > 0.15;
  t.sun = 2;
  t.grudge = Math.min(1, t.grudge + 0.05);
  if (proud) {
    // Pas de bûcher ici : l'exil, et le livre qui part dans un autre manteau.
    const away = markets(p, t).map(([o]) => o).find((o) => o.population > 60);
    chronicle.add(tick, `Trois juges, une robe rouge, une longue liste. On demande à ${name} de dire que la Terre ne bouge pas. ${she(p, who, 'Il', 'Elle')} refuse, deux fois. On brûle le livre, et l’on ferme sa porte à clé, de l’extérieur.${away ? ` Un exemplaire est déjà à ${nameOf(away)}, cousu dans un manteau.` : ''}`, t.id);
    if (away) (away.sun = 1), (away.sunBy = name), (away.sunAt = tick);
  } else if (!first && p.tribes.some((o) => o !== t && o.sun === 2)) chronicle.add(tick, `Comme d’autres avant ${she(p, who, 'lui', 'elle')}, ${name} doit dire à genoux, devant trois juges, que la Terre ne bouge pas.`, t.id);
  else chronicle.add(tick, `À genoux, devant trois juges, ${name} lit d’une voix égale que la Terre ne bouge pas, et qu’${she(p, who, 'il', 'elle')} s’est ${she(p, who, 'trompé', 'trompée')}. En se relevant, ${she(p, who, 'il', 'elle')} regarde le sol et dit quelque chose tout bas. Ceux du premier rang jurent avoir entendu : « Et pourtant, elle tourne. »`, t.id);
}

// --- La foi ---

/** Une page clouée sur une porte. */
function pamphlet(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const k = mainFaith(t);
  if (k < 0 || !t.found.includes('press') || t.population < 130 || t.school < 0.3) return;
  const f = p.faiths[k];
  // Une foi ne se coupe pas deux fois en une vie, et ne se coupe que si l'on est nombreux à la partager.
  if (p.faiths.some((o) => o.branch !== undefined && (tick - o.born < 40 * YEAR || o.branch === k))) return;
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i]), priests = folk.filter((i) => p.job[i] === Job.Priest || p.job[i] === Job.Monk);
  const anger = trouble(p, t) + 0.04 * priests.length + (hasWork(p, t, 'sanctuaire') ? 0.15 : 0) + (hasWork(p, t, 'imprimerie') ? 0.15 : 0);
  if (priests.length < 2 || anger < 0.3 || !rng.chance(0.03 * anger)) return;
  const who = [...priests, ...folk.filter((i) => p.job[i] === Job.Scholar)].filter((i) => p.age[i] >= 22 && p.age[i] < 60).sort((a, b) => p.drive[b] + p.curiosity[b] - p.caution[b] - (p.drive[a] + p.curiosity[a] - p.caution[a]))[0];
  if (who === undefined) return;
  const n: Faith = { id: p.faiths.length, form: 'parole', name: p.names[who], spirit: '', from: t.id, shrine: -1, born: tick, truce: false, wide: false, branch: k };
  p.faiths.push(n);
  convert(t, n.id, 0.2);
  honor(p, who, 2, 'a cloué une page sur une porte');
  chronicle.add(tick, `Les prêtres de ${f.name} vendent des pardons pour finir leur toit. ${p.names[who]}, qui ${p.job[who] === Job.Scholar ? 'lit plus que d’autres' : 'est des leurs'}, cloue une page sur la porte : on n’achète pas le ciel, et chacun peut lire tout seul. Autrefois, la pluie l’aurait effacée. Mais ${nameOf(t)} a une presse : en quinze jours, la page est partout.`, t.id);
}

/** Une ville coupée en deux ne le reste pas : elle s'épuise, elle choisit, ou elle apprend à vivre avec. */
function split(p: People, t: Tribe, rng: Rng, tick: number): void {
  // Ce qui s'imprime voyage, et ne demande la permission à personne.
  for (const f of p.faiths) {
    if (f.branch === undefined || tick - f.born > 60 * YEAR) continue;
    for (const [o, use] of markets(p, t)) {
      const share = o.flock[f.id] ?? 0;
      if (share > 0.08 && (t.flock[f.branch] ?? 0) > 0.2) convert(t, f.id, 0.018 * use * share * (o.found.includes('press') ? 1.6 : 1) * (t.found.includes('press') ? 1.4 : 1));
    }
  }
  // Voisins de l'autre moitié : la haine de famille.
  const mine = mainFaith(t);
  if (!t.edict)
    for (const key in t.relations) {
      const o = p.tribes[Number(key)];
      if (o.population > 0 && !o.edict && sundered(p, mine, mainFaith(o))) remember(t, o, 'heresie', -0.05, 'ils ont coupé notre foi en deux', tick, 0.7);
    }
  const h = halves(p, t);
  if (!h || t.edict || t.strife > 0 || t.population < 90) return;
  const [big, small] = h, even = t.flock[small.id] / Math.max(0.01, t.flock[big.id]);
  t.grudge = Math.min(1, t.grudge + 0.02 * even);
  if (t.flock[small.id] < 0.2 || tick - t.strifeAt < 6 * YEAR || !rng.chance(0.03 * even)) return;
  t.strife = 6 + rng.int(8);
  t.strifeAt = tick;
  t.strifeDead = 0;
}

function riot(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const h = halves(p, t);
  for (const i of p.members[t.id] ?? []) if (p.alive[i] && p.age[i] >= 15 && p.army[i] < 0 && rng.chance(0.0016)) p.lostFar.add(i), t.strifeDead++;
  if (--t.strife > 0) return;
  shake(t, 0.2);
  if (!h) return;
  const [big, small] = h, soul = will(p, t), again = p.tribes.reduce((s, o) => s + (o.strifeAt > 0 ? 1 : 0), 0), dead = t.strifeDead;
  const count = dead > 1 ? `${dead} morts` : dead ? 'un mort' : 'des portes enfoncées et beaucoup de sang, mais pas de mort';
  if (soul.generosity + 0.12 * again + 0.4 * t.flock[small.id] + 0.2 * rng.next() > 0.95) {
    t.edict = tick;
    t.grudge *= 0.5;
    const first = !p.tribes.some((o) => o !== t && o.edict);
    for (const o of p.tribes) if (o.memory[t.id]) o.memory[t.id] = o.memory[t.id].filter((m) => m.key !== 'heresie');
    chronicle.add(tick, `Une nuit, ${at(t)}, ceux qui suivent ${faithName(big)} et ceux qui suivent ${faithName(small)} se sont battus dans les rues : ${count}. ${title(p, t)} fait lire un texte sur la place : ici, chacun priera comme il l’entend, et les cimetières seront les mêmes.${first ? ' On n’avait jamais vu cela : une ville, deux façons de prier. C’est le premier édit de tolérance.' : ''}`, t.id);
    return;
  }
  // La moitié la plus faible se tait, ou s'en va.
  const lost = 0.6 * t.flock[small.id];
  convert(t, big.id, lost);
  t.creed = big.id;
  t.exiles = 1;
  const near = markets(p, t).map(([o]) => o).slice(0, 4);
  for (const o of near) convert(o, small.id, (0.3 * lost * t.population) / Math.max(30, o.population) / near.length);
  chronicle.add(tick, `Une nuit, ${at(t)}, les cloches ont sonné sans raison, et l’on a marqué des portes à la craie : ${count}. Au matin, ceux qui suivent ${faithName(small)} cousent leur argent dans leurs manteaux. ${t.found.includes('caravel') ? 'Au port, quelqu’un parle d’une terre où personne ne demande comment on prie.' : 'La route est pleine de charrettes.'}`, t.id);
}

export interface ReformView {
  sun: 0 | 1 | 2;
  sunBy: string;
  edict: number;
  strife: boolean;
  halves: [string, string] | null;
}
export const NO_REFORM: ReformView = { sun: 0, sunBy: '', edict: 0, strife: false, halves: null };
export function reformView(p: People, t: Tribe): ReformView {
  const h = p.faiths.some((f) => f.branch !== undefined) ? halves(p, t) : null;
  return !t.sun && !t.edict && !h ? NO_REFORM : { sun: t.sun, sunBy: t.sunBy, edict: t.edict, strife: t.strife > 0, halves: h && [upper(faithName(h[0])), upper(faithName(h[1]))] };
}
