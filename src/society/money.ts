import { boost } from './genius';
import { bygone, shutIn } from '../modern/state';
import { dist, tileAt, type People, type Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew } from '../events/news';
import type { World } from '../world/world';
import { Status, isFree, isHired, moveTo } from './bondage';
import { REACH, worldLink } from '../modern/worldwide';
import { isVillage } from './cohesion';
import { atWar, avgHunger, remember } from './diplomacy';
import { hasLaw } from './laws';
import { title, will } from './polity';
import { roadBetween } from './realm';
import { laneBetween } from './seafaring';
import { haul } from './mills';
import { Job, countJob } from './trades';
import { metalOf } from './war';
import { crowned } from './laurels';
import { heeded } from './wishes';

/**
 * L'argent, les marchés et la monnaie.
 *
 * Loi du monde : ce que tout le monde accepte finit par servir à tout payer.
 * - L'argent sort de quelques montagnes. Ailleurs, on l'obtient en vendant ce que l'on fabrique : il va vers les villages d'artisans
 *   et de marchands, et s'use un peu (bijoux, trésors enfouis).
 * - On le pèse d'abord. Une cité qui fait beaucoup de petits paiements (soldats, métiers, impôts) finit par le découper en
 *   morceaux égaux et par y frapper sa marque : on compte au lieu de peser.
 * - Une pièce ne vaut que par la confiance. Les voisins qui commercent l'adoptent ; un pouvoir à court d'argent y met du cuivre,
 *   les marchands s'en aperçoivent, et plus personne n'en veut.
 * - Avec un trésor, on achète du grain quand la récolte manque, et des soldats quand on n'en a pas assez.
 *   Des soldats que l'on ne paie plus se paient eux-mêmes.
 */

/** Ce que porte une pièce. */
export interface Mark {
  /** « frappées d'un cheval ». */
  sees: string;
  /** « la pièce au cheval ». */
  name: string;
}

export const MARKS: Record<string, Mark> = {
  cheval: { sees: 'd’un cheval', name: 'la pièce au cheval' },
  voile: { sees: 'd’une voile', name: 'la pièce à la voile' },
  poisson: { sees: 'd’un poisson', name: 'la pièce au poisson' },
  belier: { sees: 'd’un bélier', name: 'la pièce au bélier' },
  epi: { sees: 'd’un épi', name: 'la pièce à l’épi' },
  temple: { sees: 'd’un temple', name: 'la pièce au temple' },
  tour: { sees: 'd’une tour', name: 'la pièce à la tour' },
  lance: { sees: 'd’une lance', name: 'la pièce à la lance' },
  etoile: { sees: 'd’une étoile', name: 'la pièce à l’étoile' },
};

const YEAR = 360 * TICKS_PER_DAY;
/** Un lien plus faible que cela ne fait pas un marché. */
const LINK = 0.25;
/** La solde d'un jour, en mesures d'argent (une mesure d'argent achète une mesure de grain, une année ordinaire). */
const WAGE = 0.25;
/** Des soldats sans solde patientent un peu plus d'un mois. */
const PATIENCE = 40;
/** On renvoie les soldats payés après deux mois de paix. */
const IDLE = 60;
/** En dessous, une monnaie n'est plus acceptée. */
const DOUBT = 0.35;

const TOLD_SILVER = 1;
const TOLD_ADOPT = 2;

export function freshMoney() {
  return {
    /** Le trésor, en mesures d'argent. */
    silver: 0,
    /** Animation du marché (0..1). */
    market: 0,
    /** La tribu dont on utilise les pièces (-1 : on pèse, ou l'on troque). */
    coin: -1,
    /** Sa propre pièce : sa marque ('' : elle n'en a jamais frappé), son titre en argent et la confiance qu'on lui fait (0..1). */
    mark: '',
    purity: 1,
    trust: 0,
    mintedAt: -1e9,
    /** Soldats étrangers à sa solde, jours sans solde, jours sans guerre. */
    hired: 0,
    unpaid: 0,
    idle: 0,
    boughtAt: -1e9,
    moneyTold: 0,
  };
}

/** Une montagne sur quelques-unes cache de l'argent, à portée de marche du village. */
export function silverAt(world: World, t: Pick<Tribe, 'campX' | 'campY'>): boolean {
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const x = Math.floor(t.campX) + dx, y = Math.floor(t.campY) + dy;
      if (y < 0 || y >= world.height) continue;
      const i = tileAt(world, ((x % world.width) + world.width) % world.width, y);
      if (world.elevation[i] > 700 && world.stone[i] > 110 && hash(i, 77) < 0.08) return true;
    }
  return false;
}

/** Les villages avec qui l'on commerce vraiment, et la force de chaque lien (0..1). */
export function markets(p: People, t: Tribe): [Tribe, number][] {
  const out: [Tribe, number][] = [];
  // Une ville en quarantaine n'a plus de marché avec personne.
  if (t.shut) return out;
  for (const o of p.tribes) {
    if (o === t || o.shut || o.population <= 0 || !isVillage(o) || atWar(t, o)) continue;
    // Un port fermé par une flotte ennemie : il reste la route, et ce que des avions peuvent porter.
    const use = shutIn(t) || shutIn(o) ? Math.max(roadBetween(t, o), t.modern.reach >= REACH.avion && o.modern.reach >= REACH.avion ? 0.3 * worldLink(t, o) : 0) : Math.max(roadBetween(t, o), laneBetween(t, o), worldLink(t, o));
    if (use >= LINK) out.push([o, use]);
  }
  return out;
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
export const usesCoin = (p: People, t: Tribe) => t.coin >= 0 && p.tribes[t.coin].trust > DOUBT;
export const sameCoin = (p: People, A: Tribe, B: Tribe) => A.coin >= 0 && A.coin === B.coin && usesCoin(p, A);
/** Villages qui utilisent la pièce de cette tribu, elle comprise. */
export const coinUsers = (p: People, t: Tribe) => p.tribes.filter((o) => o.population > 0 && o.coin === t.id);

/** Une fois par jour, la solde ; une fois par mois, le marché, l'atelier des pièces et la confiance. */
export function dailyMoney(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (t.hired) payroll(p, t, chronicle, tick);
    if ((day + t.id * 11) % 30) continue;
    if (!isVillage(t)) {
      t.market = 0;
      t.coin = -1;
      continue;
    }
    if (!metalOf(t)) continue;
    const links = markets(p, t);
    trade(p, t, links, world, chronicle, tick);
    buyGrain(p, t, links, chronicle, tick);
    coinage(p, t, links, rng, chronicle, tick);
    hire(p, t, world.width, rng, chronicle, tick);
  }
}

/** Ce qu'un village a à vendre. */
const wares = (p: People, t: Tribe) => 0.5 * countJob(p, t, Job.Potter) + countJob(p, t, Job.Smith) + 0.6 * countJob(p, t, Job.Merchant) + 0.4 * countJob(p, t, Job.Sailor);

function trade(p: People, t: Tribe, links: [Tribe, number][], world: World, chronicle: Chronicle, tick: number): void {
  const smiths = countJob(p, t, Job.Smith), merchants = countJob(p, t, Job.Merchant);
  // La mine, ou quelques paillettes dans le lit des ruisseaux.
  t.silver += smiths * (silverAt(world, t) ? 3.5 : 0.25);
  const mine = wares(p, t);
  for (const [o, use] of links) {
    if (o.id < t.id || !metalOf(o)) continue;
    const flow = 2.5 * use * (mine - wares(p, o)) * (sameCoin(p, t, o) ? 1.5 : 1);
    const [buyer, seller] = flow > 0 ? [o, t] : [t, o];
    const paid = Math.min(Math.abs(flow), 0.08 * buyer.silver);
    buyer.silver -= paid;
    seller.silver += paid;
  }
  const lively = Math.min(1, links.reduce((s, [, use]) => s + 0.3 * use, 0) * (usesCoin(p, t) ? 1.4 : 1) * Math.min(1, t.population / 100) + (links.length ? 0.08 * merchants : 0));
  t.market += (lively - t.market) * 0.1;
  // Chaque étal paie sa place.
  t.silver = (t.silver + 0.04 * t.population * t.market * boost(t, 'marche', 0.5) * crowned(p, t, 'or', 0.15) * heeded(p, t, 'commercer', 0.2) * heeded(p, t, 'armer', -0.1)) * (t.credit ? 0.9985 : 0.997);
  if (!(t.moneyTold & TOLD_SILVER) && t.found.includes('seal') && t.silver > t.population) {
    t.moneyTold |= TOLD_SILVER;
    // Raconté une seule fois par planète : ensuite, l'habitude se répand sans bruit.
    if (!p.tribes.some((o) => o !== t && o.moneyTold & TOLD_SILVER)) chronicle.add(tick, `Dans la tribu ${t.name}, un petit morceau d'argent posé sur la balance paie une jarre, un mouton ou une journée de travail. Ce n'est plus du troc : c'est un prix.`, t.id);
  }
}

/** La récolte manque : qui a de l'argent fait venir le grain des autres. */
function buyGrain(p: People, t: Tribe, links: [Tribe, number][], chronicle: Chronicle, tick: number): void {
  const hunger = avgHunger(p, t);
  if ((t.grain > 4 * t.population && hunger < 0.3) || t.silver < 0.2 * t.population) return;
  let seller: Tribe | null = null;
  // Une lettre de change se paie chez l'associé d'un associé : on achète plus loin (voir charter.ts).
  const sources = t.credit ? new Set(links.flatMap(([o]) => [o, ...markets(p, o).map(([q]) => q)]).filter((o) => o !== t && !atWar(t, o))) : links.map(([o]) => o);
  for (const o of sources) if (o.grain > 12 * o.population && (!seller || o.grain > seller.grain)) seller = o;
  if (!seller) return;
  const price = (1 + hunger) * (1 + t.dear);
  // À dos d'âne, un long voyage mange une partie du grain ; une charrette en porte bien plus d'un coup.
  const carts = haul(seller);
  const lot = Math.min(0.2 * seller.grain, (6 + 3 * carts) * t.population, t.silver / price);
  seller.grain -= lot;
  seller.reserved = Math.min(seller.reserved, seller.grain);
  seller.silver += lot * price;
  t.silver -= lot * price;
  t.grain += lot * (sameCoin(p, t, seller) ? 0.97 : 0.88 + 0.05 * carts);
  remember(t, seller, 'troc', 0.08, 'leur grain nous a nourris', tick, 0.8);
  if (tick - t.boughtAt > 5 * YEAR) chronicle.add(tick, `La récolte manque : ${nameOf(t)} achète avec son argent le grain de la tribu ${seller.name}, au lieu de le prendre ou de le mendier.`, t.id);
  t.boughtAt = tick;
}

/** La marque dit ce dont la cité est fière ; deux cités n'ont pas la même. */
function chooseMark(p: People, t: Tribe, rng: Rng): string {
  const fits: Record<string, boolean> = {
    cheval: t.horses >= 6,
    voile: t.ships >= 1 && t.found.includes('sail'),
    poisson: t.harbour >= 0,
    belier: t.herd >= 20,
    epi: t.grain > 25 * t.population,
    temple: t.hallKind === 'temple' && t.hall >= 0.7,
    tour: t.wall >= 0.7,
    lance: t.arms > 0.2 * t.population,
    etoile: true,
  };
  const taken = new Set(p.tribes.map((o) => o.mark));
  const free = Object.keys(fits).filter((k) => fits[k] && !taken.has(k));
  const proud = free.filter((k) => k !== 'etoile');
  return proud.length ? proud[rng.int(proud.length)] : 'etoile';
}

function coinage(p: People, t: Tribe, links: [Tribe, number][], rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.coin >= 0 && t.coin !== t.id && !usesCoin(p, t)) t.coin = -1;
  if (t.mark) reputation(p, t, rng, chronicle, tick);

  // Frapper sa pièce : il faut de quoi la faire, et beaucoup de petites sommes à payer.
  const paid = (p.members[t.id] ?? []).filter((i) => p.job[i]).length;
  const able = t.city && t.coin !== t.id && t.overlord < 0 && t.found.includes('seal') && metalOf(t) !== 'copper' && (t.market > 0.1 || countJob(p, t, Job.Soldier) >= 4) && paid >= 8 && t.silver > 2 * t.population && tick - t.mintedAt > 10 * YEAR;
  if (able && rng.chance((t.coin >= 0 ? 0.01 : 0.04) * (hasLaw(t, 'mesures') ? 2 : 1))) {
    const first = !p.tribes.some((o) => o.mark), again = !!t.mark;
    t.mark ||= chooseMark(p, t, rng);
    t.coin = t.id;
    t.purity = 1;
    t.trust = 0.5;
    t.mintedAt = tick;
    t.silver -= 0.5 * t.population;
    chronicle.add(
      tick,
      again
        ? `${title(p, t)} fait refondre les mauvaises pièces : ${MARKS[t.mark].name} contient de nouveau son poids d'argent.`
        : `${t.city} découpe son argent en petits disques du même poids, frappés ${MARKS[t.mark].sees}. On ne pèse plus, on compte${first ? " : ce sont les premières pièces de monnaie" : ''}.`,
      t.id,
    );
    return;
  }

  // Les marchands apportent la pièce des autres, et l'on s'y fait.
  if (t.coin >= 0) return;
  for (const [o, use] of links) {
    if (!usesCoin(p, o) || !rng.chance(0.06 * use * p.tribes[o.coin].trust * (t.overlord === o.coin ? 2 : 1))) continue;
    const from = p.tribes[o.coin];
    t.coin = o.coin;
    const n = coinUsers(p, from).length;
    if (!(t.moneyTold & TOLD_ADOPT) && from !== t) {
      t.moneyTold |= TOLD_ADOPT;
      chronicle.add(tick, anew(p, 'monnaie-reçue', [
        `Les marchands de la tribu ${t.name} acceptent ${MARKS[from.mark].name} de ${nameOf(from)} : elle circule maintenant dans ${n} villages.`,
        `Chez la tribu ${t.name}, on ne pèse plus l’argent, on regarde le dessin : ${MARKS[from.mark].name} de ${nameOf(from)} suffit. ${n} villages la prennent les yeux fermés.`,
        `Une vieille de la tribu ${t.name} mord ${MARKS[from.mark].name} de ${nameOf(from)}, réfléchit, et rend la monnaie. C’est le ${n}e village où elle passe de main en main.`,
      ]), t.id);
    }
    return;
  }
}

/** La confiance suit le titre des pièces, avec un peu de retard : c'est ce retard qui tente ceux qui gouvernent. */
function reputation(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  t.trust += (t.purity * t.purity * (t.city ? 1 : 0.2) - t.trust) * 0.05;
  if (t.coin !== t.id) return;
  if (t.trust < DOUBT) {
    t.coin = -1;
    t.mintedAt = tick;
    chronicle.add(tick, `Plus personne ne veut de ${MARKS[t.mark].name} : à ${t.city || `la tribu ${t.name}`}, on ressort les balances.`, t.id);
    return;
  }
  const need = t.silver < 0.5 * t.population && (t.atWar.length > 0 || t.hired > 0 || countJob(p, t, Job.Soldier) > 3);
  if (!need || t.purity < 0.4 || !rng.chance(0.12 * (1.2 - will(p, t).generosity))) return;
  const before = t.purity;
  t.purity -= 0.2;
  t.silver += 0.8 * t.population;
  t.grudge = Math.min(1, t.grudge + 0.08);
  if (before > 0.99) chronicle.add(tick, bygone(t) ? `À court d’argent, ${title(p, t).replace(/^./, (c) => c.toLowerCase())} fait tourner la planche à billets. Il y en a pour tout le monde, et le pain coûte deux pièces le matin, trois le soir.` : `À court d'argent, ${title(p, t).replace(/^./, (c) => c.toLowerCase())} fait mettre du cuivre dans les pièces. Elles brillent autant, mais les marchands commencent à les mordre.`, t.id);
}

// --- Les soldats que l'on paie ---

/** En guerre, avec un trésor : des jeunes d'un pays pauvre viennent se battre pour de l'argent. */
function hire(p: People, t: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!t.atWar.length || t.hired || t.besieged >= 0 || !t.city) return;
  const afford = Math.floor(Math.min(t.silver / (WAGE * 120), 0.15 * t.population));
  if (afford < 4 || !rng.chance(0.4)) return;
  let from: Tribe | null = null, best = 0;
  for (const o of p.tribes) {
    if (o === t || o.population < 30 || o.atWar.length || o.besieged >= 0 || (t.relations[o.id] ?? -1) < -0.1 || o.silver / o.population > 0.5 * (t.silver / t.population)) continue;
    const far = dist(t.campX, t.campY, o.campX, o.campY, W);
    // On part plus volontiers d'un pays où la terre manque.
    const s = Math.min(1.5, o.population / Math.max(1, o.capacity)) / (1 + far / 8);
    if (far < 25 && s > best) (best = s), (from = o);
  }
  if (!from) return;
  const src = from;
  const list = (p.members[src.id] ?? [])
    .filter((i) => p.alive[i] && isFree(p, i) && p.army[i] < 0 && !p.job[i] && i !== src.chief && p.sex[i] === 1 && p.age[i] >= 17 && p.age[i] <= 35 && p.health[i] > 0.6 && p.caution[i] < 0.65)
    .sort((a, b) => p.caution[a] - p.caution[b])
    .slice(0, Math.min(afford, 14, Math.floor(0.15 * src.population)));
  if (list.length < 4) return;
  for (const i of list) {
    moveTo(p, i, t, false);
    p.origin[i] = src.id;
    p.status[i] = Status.Hired;
    p.boundAt[i] = tick;
    p.job[i] = Job.Soldier;
  }
  t.hired = list.length;
  t.unpaid = t.idle = 0;
  chronicle.add(tick, `${list.length} jeunes gens de la tribu ${src.name}, où la vie est plus dure, viennent se battre pour ${nameOf(t)} contre une solde en ${usesCoin(p, t) ? 'pièces' : 'argent pesé'}.`, t.id);
}

const hiredBy = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i] && isHired(p, i));

function payroll(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const men = hiredBy(p, t);
  t.hired = men.length;
  if (!men.length) return;
  const due = WAGE * men.length;
  if (t.silver >= due) {
    t.silver -= due;
    t.unpaid = Math.max(0, t.unpaid - 1);
  } else t.unpaid++;
  t.idle = t.atWar.length || t.besieged >= 0 ? 0 : t.idle + 1;
  const angry = t.unpaid >= PATIENCE;
  if (!angry && t.idle < IDLE && isVillage(t)) return;
  // On ne quitte pas une armée en campagne.
  if (men.some((i) => p.army[i] >= 0)) return;
  let taken = 0;
  if (angry) {
    taken = Math.min(0.25 * t.grain, 12 * men.length);
    t.grain -= taken;
    t.reserved = Math.min(t.reserved, t.grain);
    t.grudge = Math.min(1, t.grudge + 0.1);
  }
  const homes = new Map<Tribe, number>();
  for (const i of men) {
    const home = p.origin[i] >= 0 ? p.tribes[p.origin[i]] : null;
    if (!home || home.population <= 0) {
      // Plus de pays où rentrer : on reste.
      p.status[i] = Status.Free;
      continue;
    }
    const paid = angry ? 0 : (WAGE * (tick - p.boundAt[i])) / TICKS_PER_DAY / 2;
    moveTo(p, i, home, false);
    homes.set(home, (homes.get(home) ?? 0) + 1);
    home.silver += Math.min(60, paid);
    home.grain += taken / men.length;
  }
  t.hired = t.unpaid = t.idle = 0;
  for (const [home, n] of homes) {
    if (angry) {
      remember(t, home, 'mutins', -0.4, 'leurs soldats ont pillé notre grenier', tick, 0.8);
      chronicle.add(tick, `Sans solde depuis plus d'un mois, les ${n} soldats venus de la tribu ${home.name} se paient dans le grenier de ${nameOf(t)}, puis rentrent chez eux.`, t.id);
    } else {
      // Ils rapportent les pièces chez eux.
      if (home.coin < 0 && usesCoin(p, t) && isVillage(home)) home.coin = t.coin;
      chronicle.add(tick, `La guerre finie, les ${n} soldats de la tribu ${home.name} que payait ${nameOf(t)} rentrent chez eux avec leurs économies.`, home.id);
    }
  }
}

/** Ce que l'affichage montre de la richesse d'une tribu. */
export interface MoneyView {
  silver: number;
  market: number;
  /** On y paie en argent pesé. */
  weighed: boolean;
  /** Tribu dont on utilise les pièces (-1 : aucune), leur marque, leur titre et le nombre de villages où elles circulent. */
  coin: number;
  mark: string;
  purity: number;
  users: number;
  hired: number;
  merchants: number;
}

export const NO_MONEY: MoneyView = { silver: 0, market: 0, weighed: false, coin: -1, mark: '', purity: 1, users: 0, hired: 0, merchants: 0 };

export function moneyView(p: People, t: Tribe): MoneyView {
  const from = t.coin >= 0 ? p.tribes[t.coin] : null;
  return {
    silver: Math.floor(t.silver),
    market: t.market,
    weighed: (t.moneyTold & TOLD_SILVER) !== 0,
    coin: t.coin,
    mark: from ? from.mark : '',
    purity: from ? from.purity : 1,
    users: from ? coinUsers(p, from).length : 0,
    hired: t.hired,
    merchants: countJob(p, t, Job.Merchant),
  };
}
