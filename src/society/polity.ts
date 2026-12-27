import { bygone, useOf } from '../modern/state';
import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { Rank } from './crown';
import { isWise } from './faith';
import { freshMoney } from './money';
import { freshBondage, isCaptive, isFree } from './bondage';
import { isVillage } from './cohesion';
import { avgHunger } from './diplomacy';
import { freshLaws, hasLaw, monthlyLaws, partners } from './laws';
import { famed, honor } from './prestige';
import { Job, countJob } from './trades';
import { metalOf } from './war';
import { election } from '../events/telling';
import { tellOnce } from '../veins/state';

/**
 * Qui gouverne ?
 *
 * Loi du monde : on ne peut pas se passer de l'avis de ceux dont on a besoin.
 * Là où le grain, les bras et les armes viennent de tout le monde, tout le monde finit par vouloir décider ;
 * là où ils viennent d'ailleurs (tribut des vaincus, captifs, soldats que l'on paie), le chef n'a plus à écouter personne.
 * C'est ce que montre la comparaison de trente États anciens (Blanton et Fargher) : l'impôt pris chez soi va avec
 * le partage du pouvoir, la richesse prise dehors avec le pouvoir d'un seul.
 *
 * - « voice » (0..1) mesure ce poids des autres. Il monte avec les armes répandues (la pierre, puis le fer), le commerce, les rites communs ;
 *   il baisse avec le tribut, les captifs, une armée de métier, un palais, une dynastie bien assise.
 * - Rien ne change un jour ordinaire. Il faut une occasion : un chef meurt, une révolte réussit, une crise secoue la cité.
 *   Alors les familles les plus écoutées peuvent garder le pouvoir entre elles (un conseil), et plus tard ceux qui se battent
 *   et cultivent exiger de voter (des citoyens). Les captifs et les gens venus d'ailleurs n'ont pas de voix.
 * - Le chemin inverse existe : quand le pouvoir n'a plus besoin de personne, ou dans le désordre, quelqu'un d'ambitieux le prend seul.
 *
 * À plusieurs, on décide autrement : le caractère qui compte est la moyenne de ceux qui votent (voir will).
 */
export type Rule = 'chef' | 'conseil' | 'citoyens';

/** Le caractère de ceux qui décident. */
export interface Temper {
  caution: number;
  generosity: number;
  sociability: number;
}

const YEAR = 360 * TICKS_PER_DAY;
/** Durée d'une charge : un an pour un magistrat élu par les citoyens, trois ans à la tête d'un conseil. */
const TERM = { conseil: 3 * YEAR, citoyens: YEAR };
/** Les citoyens se réunissent tous les neuf jours, comme à Athènes ; un conseil siège tous les trois jours. */
const ASSEMBLY_DAYS = 9;
const COUNCIL_DAYS = 3;
export const ASSEMBLY_HOURS = [8, 13] as const;

export function freshPolity() {
  return {
    rule: 'chef' as Rule,
    /** Ceux qui siègent au conseil. */
    council: [] as number[],
    voice: 0.2,
    /** Le caractère collectif quand on décide à plusieurs (null : celui du chef). */
    temper: null as Temper | null,
    ruleSince: -1e9,
    electedAt: -1e9,
    /** Ce que la cité vient de traverser (révolte, défaite, famine), 0..1. */
    crisis: 0,
    ...freshLaws(),
    ...freshBondage(),
    ...freshMoney(),
  };
}

/** Le caractère qui pèse dans les décisions de cette tribu. */
export function will(p: People, t: Tribe): Temper {
  const c = leaderOf(p, t);
  const own = t.temper ?? (c < 0 ? { caution: 0.5, generosity: 0.5, sociability: 0.5 } : { caution: p.caution[c], generosity: p.generosity[c], sociability: p.sociability[c] });
  // Une parole de sagesse que l'on a faite sienne retient la main (voir faith.ts).
  return isWise(p, t) ? { ...own, generosity: Math.min(1, own.generosity + 0.2), caution: Math.min(1, own.caution + 0.1) } : own;
}

/** Un coup dur : l'ordre des choses est moins sûr pendant quelques années. */
export function shake(t: Tribe, amount: number): void {
  t.crisis = Math.min(1, t.crisis + amount);
}

/** Comment on appelle la personne qui mène, selon le rang de sa terre. */
const RANK_WORDS: Record<Rank, [string, string]> = {
  '': ['le chef', 'la cheffe'],
  seigneurie: ['le seigneur', 'la dame'],
  comté: ['le comte', 'la comtesse'],
  duché: ['le duc', 'la duchesse'],
  royaume: ['le roi', 'la reine'],
};

/** Au temps des usines et des gazettes : un parlement ou une radio changent ce que l'on dit de la même personne. */
export function modernTitle(rule: Rule, male: boolean, regime: string, rank: Rank): string {
  if (rule === 'conseil') return male ? 'président du conseil' : 'présidente du conseil';
  if (rule === 'citoyens') return male ? 'président' : 'présidente';
  if (regime === 'dictature') return male ? 'maréchal' : 'maréchale';
  if (regime === 'empire') return male ? 'empereur' : 'impératrice';
  return rank === 'royaume' || regime === 'constitution' || regime === 'absolue' ? (male ? 'roi' : 'reine') : male ? 'souverain' : 'souveraine';
}

/** « maréchale », « président », « empereur » : le mot du moment pour cette personne-là, dans une ville moderne. */
const wordNow = (p: People, t: Tribe, c: number) => modernTitle(t.rule, p.sex[c] === 1, t.empire ? 'empire' : useOf(t, 'radio') > 0.2 ? 'dictature' : '', t.rank);
/** « le chef Oum », « la présidente Oum » : une personne, quel que soit le régime. */
export function leaderWords(p: People, t: Tribe, c: number): string {
  if (!bygone(t)) return `${p.sex[c] ? 'le chef' : 'la cheffe'} ${p.names[c]}`;
  const now = wordNow(p, t, c);
  return `${/^[aeiou]/.test(now) ? 'l’' : p.sex[c] ? 'le ' : 'la '}${now} ${p.names[c]}`;
}
/** « son chef », « sa présidente ». */
export function itsLeader(p: People, t: Tribe, c: number): string {
  if (!bygone(t)) return p.sex[c] ? 'son chef' : 'sa cheffe';
  const now = wordNow(p, t, c);
  return `${p.sex[c] || /^[aeiou]/.test(now) ? 'son' : 'sa'} ${now}`;
}

/** « le chef Oum de la tribu Bral », « le conseil de Brolgat », « l'assemblée de Brolgat ». */
export function head(p: People, t: Tribe, place = true): string {
  const c = leaderOf(p, t);
  const of = place ? (t.city ? ` de ${t.city}` : ` de la tribu ${t.name}`) : '';
  if (t.rule === 'conseil') return `le conseil${of}`;
  if (t.rule === 'citoyens') return bygone(t) ? `le gouvernement${of}` : `l'assemblée${of}`;
  // Celui qui gouverne pour un enfant n'est ni roi ni duc (voir throne.ts).
  const now = bygone(t) && c >= 0 ? wordNow(p, t, c) : '';
  if (now) return `${/^[aeiou]/.test(now) ? 'l’' : p.sex[c] ? 'le ' : 'la '}${now} ${p.names[c]}${of}`;
  const words: [string, string] = c >= 0 && t.minor >= 0 && t.regent === c ? ['le régent', 'la régente'] : RANK_WORDS[t.rank];
  return c < 0 ? `${words[0]}${of}` : `${words[p.sex[c] ? 0 : 1]} ${p.names[c]}${of}`;
}
export const title = (p: People, t: Tribe) => {
  const s = head(p, t);
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Le titre de la personne qui mène la tribu, pour sa fiche. */
export const leaderTitle = (rule: Rule, male: boolean, rank: Rank = '') =>
  rule === 'conseil' ? (male ? 'premier du conseil' : 'première du conseil') : rule === 'citoyens' ? (male ? 'magistrat élu' : 'magistrate élue') : rank ? RANK_WORDS[rank][male ? 0 : 1].replace(/^l[ea] /, '') : male ? 'chef de la tribu' : 'cheffe de la tribu';

const adults = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.tribe[i] === t.id && p.age[i] >= 18 && isFree(p, i));

/** Ceux qui ont une voix : adultes, libres, nés ici. */
export const citizens = (p: People, t: Tribe) => adults(p, t).filter((i) => p.origin[i] < 0);

/** Le poids de ceux qui ne gouvernent pas, tel qu'il devrait être aujourd'hui. */
function weight(p: People, t: Tribe): number {
  const men = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 16 && p.age[i] <= 48 && (p.sex[i] === 1 || p.job[i] === Job.Soldier || p.job[i] === Job.Knight) && !isCaptive(p, i));
  const out = p.armies.reduce((s, a) => s + (a.tribe === t.id ? a.armed : 0), 0);
  // Une hache de pierre vaut celle du chef. Le bronze est rare : quelques-uns ont des armes, les autres non. Le fer en redonne à tous.
  const armed = !metalOf(t) ? 0.6 : men.length ? Math.min(1, (t.arms + out) / men.length) : 0;
  // Ce qui nourrit le pouvoir sans passer par les siens.
  const foreign = Math.min(1, (Math.max(0, t.flow) + 30 * t.captives) / (26 * Math.max(1, t.population)));
  const paid = Math.min(1, countJob(p, t, Job.Soldier) / (0.1 * Math.max(1, t.population)));
  let bold = 0;
  for (const i of men) bold += 1 - p.caution[i];
  bold = men.length ? bold / men.length : 0.5;
  return Math.max(0, Math.min(1,
    0.18 + 0.4 * armed + 0.06 * Math.min(4, partners(p, t)) + (t.hallKind === 'temple' && t.hall >= 0.7 ? 0.1 : 0) + 0.03 * t.laws.length + (t.league ? 0.1 : 0) + 0.5 * (bold - 0.5)
    - 0.5 * foreign - 0.25 * paid - (t.hallKind === 'palais' && t.hall >= 0.7 ? 0.12 : 0) - 0.06 * Math.min(3, t.dynasty),
  ));
}

/** Les plus écoutés, ceux des grandes familles : ils siègent au conseil. */
function notables(p: People, t: Tribe): number[] {
  const list = adults(p, t).filter((i) => p.age[i] >= 25 && p.origin[i] < 0);
  const rank = (i: number) => p.prestige[i] + Math.min(p.age[i], 60) / 40;
  return list.sort((a, b) => rank(b) - rank(a)).slice(0, Math.max(5, Math.min(12, Math.round(t.population / 20))));
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;

/**
 * Le chef est mort, ou les siens l'ont renversé. Ceux qui comptent peuvent décider de ne plus en choisir :
 * renvoie vrai si un conseil prend sa place.
 */
export function vacancy(p: People, t: Tribe, chronicle: Chronicle, tick: number, why: string): boolean {
  if (t.rule !== 'chef' || !isVillage(t) || t.population < 70 || t.overlord >= 0) return false;
  if (t.voice + 0.3 * t.crisis < 0.6) return false;
  const list = notables(p, t);
  // Un héritier que tout le monde écoute déjà garde sa place.
  if (list.length < 5 || p.prestige[list[0]] > 3 * (p.prestige[list[2]] + 0.2)) return false;
  setRule(p, t, 'conseil', tick);
  chronicle.add(tick, `${why}, et personne ne prend sa place : les ${t.council.length} personnes les plus écoutées décideront ensemble. ${t.city || `La tribu ${t.name}`} est gouvernée par un conseil.`, t.id);
  return true;
}

/** Quelqu'un prend la place, par la rue ou derrière une armée (voir factions.ts). */
export function seizePower(p: People, t: Tribe, who: number, rule: 'chef' | 'citoyens', tick: number): void {
  const old = t.chief;
  setRule(p, t, rule, tick);
  if (old >= 0 && old !== who) p.prestige[old] *= 0.5;
  // Il faut qu'on l'écoute plus que les autres, au moins au début.
  for (const i of p.members[t.id] ?? []) if (p.alive[i] && i !== who) p.prestige[who] = Math.max(p.prestige[who], p.prestige[i] + 0.4);
  t.chief = t.ruler = who;
  if (rule !== 'chef') temper(p, t);
}

/** Une ville qui a sa charte choisit les siens pour la gouverner (voir charter.ts). Faux s'ils sont trop peu. */
export function commune(p: People, t: Tribe, tick: number): boolean {
  if (t.rule !== 'chef' || notables(p, t).length < 5) return false;
  setRule(p, t, 'conseil', tick);
  return true;
}

function setRule(p: People, t: Tribe, rule: Rule, tick: number): void {
  t.rule = rule;
  t.ruleSince = tick;
  t.electedAt = tick;
  t.dynasty = 0;
  t.council = rule === 'chef' ? [] : notables(p, t);
  t.temper = null;
  if (rule === 'chef') return;
  t.chief = t.ruler = t.council[0];
  temper(p, t);
}

/** À plusieurs, chacun apporte son caractère. */
function temper(p: People, t: Tribe): void {
  const who = t.rule === 'citoyens' ? citizens(p, t) : t.council;
  const mean = (a: Float32Array) => who.reduce((s, i) => s + a[i], 0) / Math.max(1, who.length);
  const c = t.chief, own = t.rule === 'citoyens' ? 0.25 : 0.4;
  const mix = (a: Float32Array) => own * (c >= 0 ? a[c] : 0.5) + (1 - own) * mean(a);
  t.temper = { caution: mix(p.caution), generosity: mix(p.generosity), sociability: mix(p.sociability) };
}

/** Une nouvelle personne à la tête du conseil ou de la cité ; on ne reprend pas celle qui sort. */
function elect(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const pool = t.rule === 'citoyens' ? citizens(p, t).filter((i) => p.age[i] >= 25) : t.council;
  let best = -1, top = -1;
  for (const i of pool) {
    if (i === t.chief || !p.alive[i] || p.army[i] >= 0) continue;
    const s = Math.min(3, p.prestige[i]) + p.sociability[i] + (0.8 + rng.next()) * (t.rule === 'citoyens' ? 1.2 : 0.6);
    if (s > top) (top = s), (best = i);
  }
  t.electedAt = tick;
  if (best < 0) return;
  t.chief = t.ruler = best;
  honor(p, best, 0.15, t.rule !== 'citoyens' ? 'a mené le conseil' : p.sex[best] ? 'a été élu par les citoyens' : 'a été élue par les citoyens');
  // (On vote chaque année : la chronique n'en garde qu'une sur trois ou quatre.)
  if (tellOnce(t, 'scrutin', tick, 3.5)) chronicle.add(tick, t.rule === 'citoyens' ? election(p, nameOf(t), p.names[best], !!p.sex[best]) : `Le conseil de ${nameOf(t)} choisit ${p.names[best]} pour mener ses débats.`, t.id);
}

const ambition = (p: People, i: number) => (p.drive[i] + 1 - p.caution[i] + 1 - p.generosity[i]) / 3;

/** Une fois par jour, après le choix des chefs. */
export function dailyPolity(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (t.rule !== 'chef') {
      if (!isVillage(t) || t.population < 40) {
        setRule(p, t, 'chef', tick);
        chronicle.add(tick, `Trop peu nombreux pour s'assembler, les gens de la tribu ${t.name} suivent de nouveau une seule personne.`, t.id);
      } else if (t.chief < 0 || !p.alive[t.chief] || p.tribe[t.chief] !== t.id || tick - t.electedAt >= TERM[t.rule]) {
        if (!p.armies.some((a) => a.captain === t.chief)) elect(p, t, rng, chronicle, tick);
      }
    }
    if ((day + t.id * 5) % 30) continue;
    if (!isVillage(t)) continue;
    t.crisis = Math.min(1, t.crisis * 0.97 + (avgHunger(p, t) > 0.55 ? 0.06 : 0));
    t.voice += (weight(p, t) - t.voice) * 0.08;
    monthlyLaws(p, t, rng, chronicle, tick);
    if (t.rule === 'chef') continue;
    // Les bancs se remplissent à mesure que les anciens s'en vont.
    t.council = notables(p, t);
    temper(p, t);
    if (tyranny(p, t, rng, chronicle, tick)) continue;
    if (t.rule === 'conseil' && t.population >= 100 && t.voice + 0.35 * t.crisis > 0.68 && tick - t.ruleSince > 4 * YEAR && rng.chance(0.06)) {
      setRule(p, t, 'citoyens', tick);
      const n = citizens(p, t).length;
      chronicle.add(tick, `Ceux qui portent les armes et cultivent la terre n'acceptent plus que quelques familles décident pour eux. ${t.city ? `À ${t.city}` : `Dans la tribu ${t.name}`}, les ${n} adultes libres voteront désormais sur la place : ce sont des citoyens.`, t.id);
    }
  }
}

/** Quelqu'un que tout le monde écoute, qui n'a peur de rien, et un pouvoir que plus personne ne retient. */
function tyranny(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const list = t.council;
  if (list.length < 3) return false;
  const who = list.reduce((a, b) => (p.prestige[b] * (0.4 + ambition(p, b)) > p.prestige[a] * (0.4 + ambition(p, a)) ? b : a));
  const others = list.reduce((s, i) => s + (i === who ? 0 : p.prestige[i]), 0) / (list.length - 1);
  const lead = p.prestige[who] / Math.max(0.3, others);
  const loose = Math.max(0, 0.45 - t.voice) + 0.35 * t.crisis;
  if (lead < 1.5 || ambition(p, who) < 0.5 || !rng.chance(0.09 * loose * (lead - 1) * ambition(p, who))) return false;
  const before = t.rule;
  setRule(p, t, 'chef', tick);
  t.chief = t.ruler = who;
  honor(p, who, 0.8, p.sex[who] ? 'a pris le pouvoir pour lui seul' : 'a pris le pouvoir pour elle seule');
  t.grudge = Math.min(1, t.grudge + 0.1);
  const breaks = hasLaw(t, 'impot') && p.generosity[who] < 0.45;
  if (breaks) t.laws = t.laws.filter((l) => l.kind !== 'impot');
  chronicle.add(
    tick,
    `${p.names[who]}${p.fame[who] ? `, ${famed(p.fame[who])},` : ''} fait occuper la place par des gens en armes et renvoie ${before === 'citoyens' ? 'l’assemblée' : 'le conseil'} : ${nameOf(t)} obéit de nouveau à une seule personne.${breaks ? ' La pierre qui limitait l’impôt est brisée.' : ''}`,
    t.id,
  );
  return true;
}

/** Est-ce l'heure où l'on se réunit, et cette personne en est-elle ? Renvoie pourquoi elle y va, ou ''. */
export function called(p: People, t: Tribe, i: number, day: number, hour: number): string {
  if (t.rule === 'chef' || hour < ASSEMBLY_HOURS[0] || hour >= ASSEMBLY_HOURS[1] || t.besieged >= 0) return '';
  if (t.rule === 'citoyens' && (Math.floor(day) + t.id) % ASSEMBLY_DAYS === 0) {
    return p.age[i] >= 18 && isFree(p, i) && p.origin[i] < 0 ? (i === t.chief ? 'parle devant l’assemblée des citoyens' : 'vote avec les autres citoyens') : '';
  }
  return (Math.floor(day) + t.id) % COUNCIL_DAYS === 1 && t.council.includes(i) ? 'siège au conseil' : '';
}

/** Où l'on se tient : en demi-cercle devant celui qui parle, au bord du foyer commun. */
export function seat(t: Tribe, i: number): [number, number] {
  if (i === t.chief) return [t.campX, t.campY + 0.035];
  const row = t.rule === 'citoyens' ? i % 4 : 0;
  const span = 2.5, at = ((i * 0.6180339887) % 1) * span - span / 2;
  const r = 0.085 + row * 0.028;
  return [t.campX + Math.sin(at) * r, t.campY + 0.035 + Math.cos(at) * r * 0.8];
}

/** Ce que l'affichage montre du gouvernement d'une tribu. */
export interface PolityView {
  rule: Rule;
  /** Combien siègent au conseil ; combien d'adultes ont une voix. */
  seats: number;
  citizens: number;
  laws: { kind: string; tick: number; by: string }[];
  captives: number;
  debtors: number;
}

export const NO_POLITY: PolityView = { rule: 'chef', seats: 0, citizens: 0, laws: [], captives: 0, debtors: 0 };

export function polityView(p: People, t: Tribe): PolityView {
  return { rule: t.rule, seats: t.council.length, citizens: t.rule === 'citoyens' ? citizens(p, t).length : 0, laws: t.laws, captives: t.captives, debtors: t.debtors };
}
