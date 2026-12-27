import { Action, dist, leaderOf, type People, type Tribe } from '../agents/people';
import { localHour } from '../climate/sun';
import type { Climate } from '../climate/climate';
import { hash } from '../core/hash';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { knights, mounted } from './castles';
import { isVillage } from './cohesion';
import { avgHunger, remember } from './diplomacy';
import { title } from './polity';
import { honor } from './prestige';
import { vassalsOf } from './realm';
import { Job } from './trades';
import { bygone } from '../modern/state';
import { anew } from '../events/news';
import { toldDeath } from '../events/telling';

/**
 * La cour et la rue : ce qui remplit une année du Moyen Âge entre deux guerres.
 *
 * Lois du monde :
 * - sous un casque fermé, on ne reconnaît plus personne. On peint donc un signe sur son bouclier, et ses enfants le gardent : le **blason**.
 *   Une couleur, et par-dessus un métal clair, pour être vu de loin. Le vassal reprend souvent le signe de son seigneur, avec une marque en plus ;
 * - qui se bat à cheval s'entraîne en chassant. Le seigneur se réserve une forêt : lui et ses chevaliers y courent le cerf, et le paysan
 *   qui y prend un lapin pour ses enfants est un voleur. Le gibier y revient, la colère aussi ;
 * - une ville de bois a peur du feu et de la nuit. Une cloche dit de couvrir les braises, et chacun prend son tour de **guet**, une lanterne à la main ;
 * - une fois l'an, à la fin de l'hiver, on fait roi le plus pauvre et tout le monde se moque de tout le monde : le **carnaval**.
 *   La colère s'y use. Quand il y en a trop, elle garde le masque et prend un bâton.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** Une chasse dure deux jours ; on n'y retourne pas avant un an. */
const HUNT_DAYS = 2;
const HUNT_REST = YEAR;
/** La forêt gardée est à moins de tant de cases. */
const RIDE = 3;
/** Un habitant sur tant monte la garde, chacun son tour. */
const TURN = 23;
/** La fin de l'hiver, à quelques jours près selon la ville. */
const CARNIVAL = 346;

/** Ce que l'on peint sur un bouclier. */
export const CHARGES = ['tour', 'navire', 'fer', 'taureau', 'loup', 'arbre', 'soleil', 'poisson', 'gerbe', 'lune', 'etoile', 'serpent'] as const;
export type Charge = (typeof CHARGES)[number];
export const FIELDS = ['rouge', 'bleu', 'vert', 'noir', 'pourpre'] as const;
export type Field = (typeof FIELDS)[number];
export interface Crest {
  charge: Charge;
  field: Field;
  metal: 'or' | 'argent';
  /** Ce que le vassal ajoute au signe de son seigneur. */
  mark: '' | 'bordure' | 'barre' | 'chef';
  /** Le seigneur dont on a repris le signe (-1 : personne). */
  from: number;
}
const CHARGE_TEXT: Record<Charge, string> = {
  tour: 'une tour', navire: 'un navire', fer: 'un fer à cheval', taureau: 'une tête de taureau', loup: 'une tête de loup', arbre: 'un arbre',
  soleil: 'un soleil', poisson: 'un poisson', gerbe: 'une gerbe de blé', lune: 'un croissant de lune', etoile: 'une étoile', serpent: 'un serpent',
};
const MARK_TEXT: Record<Crest['mark'], string> = { '': '', bordure: ', avec une bordure', barre: ', barré d’un trait', chef: ', avec une bande en haut' };
/** Un blason, en mots. */
export const crestWords = (c: Crest) => `${CHARGE_TEXT[c.charge]} ${c.metal === 'or' ? 'd’or' : 'd’argent'} sur fond ${c.field}${MARK_TEXT[c.mark]}`;

export function freshCourt() {
  return {
    /** Le signe de sa maison (null : aucun). */
    crest: null as Crest | null,
    /** Jours de chasse qui restent, qui chasse, et la dernière. */
    hunting: 0,
    hunters: [] as number[],
    huntAt: -1e9,
    /** La forêt que le seigneur se réserve : une case de la carte (-1 : aucune). */
    chase: -1,
    /** Le guet et le couvre-feu. */
    watch: false,
    /** Le dernier carnaval, et qui en fut le roi. */
    carnivalAt: -1e9,
    fool: -1,
    carnivals: 0,
  };
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;

export function dailyCourt(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) {
      t.hunting = 0;
      continue;
    }
    if (t.hunting > 0) {
      t.hunters = t.hunters.filter((i) => p.alive[i] && p.army[i] < 0 && p.tribe[i] === t.id);
      if (t.atWar.length || t.besieged >= 0 || !t.hunters.length) home(p, t);
      else if (!--t.hunting) feast(p, t, rng, chronicle, tick);
    }
    if (!isVillage(t)) continue;
    if (day % 360 === CARNIVAL + (t.id % 9)) carnival(p, t, rng, chronicle, tick, day);
    if ((day + t.id * 23) % 30 || bygone(t)) continue;
    if (!t.crest && t.rank !== '') blazon(p, t, rng, chronicle, tick);
    guard(p, t, rng, chronicle, tick);
    forest(p, t, world, climate, rng, chronicle, tick);
  }
}

// --- Le blason ---

function blazon(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!knights(p, t) || !t.found.includes('iron') || !rng.chance(0.2)) return;
  const lord = t.overlord >= 0 ? p.tribes[t.overlord]?.crest : null, first = !p.tribes.some((o) => o.crest);
  const taken = (c: Crest) => p.tribes.some((o) => o !== t && o.population > 0 && o.crest && o.crest.charge === c.charge && o.crest.field === c.field && o.crest.mark === c.mark);
  if (lord && !lord.mark && rng.chance(0.5)) {
    const mark = (['bordure', 'barre', 'chef'] as const).find((m) => !taken({ ...lord, mark: m }));
    if (mark) t.crest = { ...lord, mark, from: t.overlord };
  }
  if (!t.crest) {
    // On peint ce dont on est fier.
    const pride: Record<Charge, number> = {
      tour: t.keep ? 2 + t.keep : 0, navire: t.port >= 0.5 ? 4 : 0, fer: t.horses >= 6 ? 4 : 0, taureau: t.herd > 0.12 * t.population ? 2 : 0.3, loup: t.dogs > 0 ? 1.6 : 0.4,
      arbre: t.nearWood > 0.6 ? 2 : 0.5, soleil: 1, poisson: t.found.includes('fish') ? 1.4 : 0.2, gerbe: t.grain > 40 * t.population ? 2 : 0.5, lune: 1, etoile: 1, serpent: 0.8,
    };
    let best: Crest | null = null, top = -1;
    for (const charge of CHARGES) {
      const c: Crest = { charge, field: FIELDS[rng.int(FIELDS.length)], metal: rng.chance(0.55) ? 'or' : 'argent', mark: '', from: -1 };
      const s = pride[charge] * (0.4 + rng.next()) * (taken(c) ? 0 : 1) * (p.tribes.some((o) => o !== t && o.crest?.charge === charge) ? 0.4 : 1);
      if (s > top) (top = s), (best = c);
    }
    t.crest = best;
  }
  if (!t.crest) return;
  const what = crestWords(t.crest);
  chronicle.add(tick, first
    ? `Sous leurs casques, les chevaliers de ${nameOf(t)} se ressemblent tous, et l’un d’eux a failli être tué par un ami. ${title(p, t)} fait peindre ${what} sur tous les boucliers. Ses enfants garderont ce signe.`
    : t.crest.from >= 0
      ? `${title(p, t)} porte maintenant les armes de son seigneur, avec une marque en plus : ${what}.`
      : `${title(p, t)} choisit son signe : ${what}.`, t.id);
}

// --- La chasse ---

function forest(p: People, t: Tribe, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  const W = world.width, lordly = t.rank !== '' && t.keep > 0;
  if (!lordly) {
    if (t.chase >= 0 && rng.chance(0.1)) t.chase = -1;
    return;
  }
  if (t.chase < 0) {
    if (!rng.chance(0.08) || knights(p, t) < 1) return;
    let best = -1, top = 0;
    const cx = Math.floor(t.campX), cy = Math.floor(t.campY);
    for (let dy = -RIDE; dy <= RIDE; dy++) for (let dx = -RIDE; dx <= RIDE; dx++) {
      const y = cy + dy, d = Math.hypot(dx, dy);
      if (y < 0 || y >= world.height || d < 1 || d > RIDE) continue;
      const j = y * W + ((cx + dx + W) % W), s = (world.wood[j] / 255) * (0.4 + climate.game[j]) * (1.3 - 0.2 * d);
      if (world.wood[j] < 90 || p.tribes.some((o) => o !== t && o.population > 0 && (o.chase === j || dist(o.campX, o.campY, cx + dx, y, W) < 1.2))) continue;
      if (s > top) (top = s), (best = j);
    }
    if (best < 0) return;
    const first = !p.tribes.some((o) => o.chase >= 0);
    t.chase = best;
    t.grudge = Math.min(1, t.grudge + 0.05);
    if (first) chronicle.add(tick, `${title(p, t)} garde pour soi la forêt voisine. Personne d’autre n’y chasse, n’y coupe, n’y mène ses porcs. Les cerfs y sont chez eux, et les paysans n’y sont plus.`, t.id);
    return;
  }
  // Personne n'y chasse : le gibier revient. Mais quand on a faim, on y va la nuit.
  climate.game[t.chase] = Math.min(1, climate.game[t.chase] + 0.05);
  const hunger = avgHunger(p, t);
  if (hunger > 0.4 && rng.chance(0.25 * hunger)) {
    t.grudge = Math.min(1, t.grudge + 0.06);
    const thief = (p.members[t.id] ?? []).find((i) => p.alive[i] && p.age[i] >= 16 && !p.job[i] && p.hunger[i] > 0.5);
    if (thief !== undefined && rng.chance(0.3)) {
      p.health[thief] = Math.max(0.2, p.health[thief] - 0.3);
      chronicle.add(tick, `${p.names[thief]} avait pris un lièvre dans la forêt du seigneur, pour ses enfants. On ${p.sex[thief] ? 'le' : 'la'} bat devant la porte de ${nameOf(t)}, et personne ne trouve cela juste.`, t.id);
    }
  }
  if (t.hunting || t.joust || t.atWar.length || t.besieged >= 0 || t.pest || tick - t.huntAt < HUNT_REST || !rng.chance(0.2)) return;
  const chief = leaderOf(p, t), party = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.army[i] < 0 && !p.joust[i] && p.health[i] > 0.6 && (i === chief ? p.age[i] < 60 : p.job[i] === Job.Knight)).slice(0, 8);
  if (party.length < 2) return;
  t.hunting = HUNT_DAYS + 1;
  t.hunters = party;
  const told = t.huntAt > 0;
  t.huntAt = tick;
  if (!told) chronicle.add(tick, `Les cors sonnent avant l’aube. ${title(p, t)} part courir le cerf avec ses chevaliers${mounted(t) ? '' : ', à pied derrière les chiens'} : c’est ainsi que l’on apprend la guerre quand il n’y en a pas.`, t.id);
}

export const inHunt = (t: Tribe, i: number) => t.hunting > 0 && t.hunting <= HUNT_DAYS && t.hunters.includes(i);

/** Une heure de chasse : une file de cavaliers derrière une bête qui tourne sous les arbres. */
export function huntHour(p: People, i: number, t: Tribe, W: number, tick: number, hours: number): void {
  const k = t.hunters.indexOf(i), hour = localHour(tick, t.campX, W), day = hour >= 6 && hour < 19;
  p.hunger[i] = Math.min(p.hunger[i], 0.3);
  p.thirst[i] = Math.min(p.thirst[i], 0.3);
  p.boredom[i] = p.loneliness[i] = 0;
  p.fatigue[i] = day ? 0.3 : Math.max(0, p.fatigue[i] - 0.1 * hours);
  p.action[i] = day ? Action.Hunt : Action.Sleep;
  p.reason[i] = day ? 'court le cerf dans la forêt du seigneur' : 'dort sous les arbres, au milieu des chiens';
  const a = tick * 0.42 - k * 0.24, r = 0.26 + 0.07 * Math.sin(tick * 0.31 + t.id), cx = (t.chase % W) + 0.5, cy = Math.floor(t.chase / W) + 0.5;
  const gx = cx + (day ? Math.cos(a) * r : 0.08 * Math.cos(k * 2.4)), gy = cy + (day ? Math.sin(a) * r * 0.8 : 0.06 * Math.sin(k * 2.4));
  let dx = gx - p.x[i];
  dx -= Math.round(dx / W) * W;
  const dy = gy - p.y[i], d = Math.hypot(dx, dy), f = Math.min(1, (0.6 * hours) / Math.max(1e-6, d));
  p.x[i] = (((p.x[i] + dx * f) % W) + W) % W;
  p.y[i] += dy * f;
  p.targetX[i] = p.x[i];
  p.targetY[i] = p.y[i];
}

const home = (_p: People, t: Tribe) => ((t.hunting = 0), (t.hunters = []));

function feast(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const chief = leaderOf(p, t), all = t.hunters;
  t.store += 1.5 * all.length;
  for (const i of all) honor(p, i, 0.05);
  // On invite ses vassaux à table : c'est là que l'on se parle.
  for (const v of vassalsOf(p, t)) remember(v, t, 'chasse', 0.06, 'nous avons chassé dans leur forêt', tick, 0.4);
  if (rng.chance(0.04)) {
    const i = all[rng.int(all.length)];
    toldDeath(p, i, tick);
    chronicle.add(tick, `${p.names[i]} ne rentre pas de la chasse. Une flèche partie trop tôt, dit-on : un malheur, ou autre chose, et il n’y avait personne pour voir.${i === chief ? ` ${nameOf(t)[0].toUpperCase() + nameOf(t).slice(1)} n’a plus de seigneur.` : ''}`, t.id);
  }
  home(p, t);
}

// --- Le guet ---

function guard(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.watch) {
    if (t.population < 70) t.watch = false;
    return;
  }
  const burnt = tick - t.lastBlaze < 30 * YEAR;
  if (!t.city || t.population < 110 || t.wall < 0.5 || !t.found.includes('iron') || !rng.chance(burnt ? 0.12 : 0.03)) return;
  const first = !p.tribes.some((o) => o.watch);
  t.watch = true;
  chronicle.add(tick, first
    ? `Le soir, une cloche sonne à ${t.city} : il faut couvrir les braises, fermer sa porte et ne plus sortir sans lumière. Des habitants, chacun son tour, marchent dans le noir avec une lanterne et crient l’heure.${burnt ? ' On n’a pas oublié le dernier incendie.' : ''}`
    : bygone(t) ? `${t.city} a maintenant sa police : un képi à chaque carrefour, une cellule, et un registre où l’on écrit tout, même les chats perdus.`
    : anew(p, 'guet', [
      `${t.city} a maintenant son guet : la nuit, des lanternes font le tour des rues.`,
      `« Dormez, bonnes gens, tout va bien. » On le crie toutes les heures sous les fenêtres de ${t.city}, et cela réveille tout le monde. La ville a maintenant son guet.`,
      `Une lanterne, un chien, un bâton, et un tour de rôle que chacun essaie de vendre à son voisin : ${t.city} a maintenant son guet.`,
    ]), t.id);
}

export const WATCHING = 'fait le guet, une lanterne à la main';
/** Est-ce son tour, cette nuit ? */
export const onWatch = (p: People, t: Tribe, i: number, tick: number, W: number): boolean => {
  if (!t.watch || p.age[i] < 17 || p.age[i] > 55 || p.army[i] >= 0 || p.pest[i] > 0 || p.sick[i] > 0) return false;
  const hour = localHour(tick, t.campX, W);
  if (hour >= 5 && hour < 21) return false;
  // Une nuit commence à midi, pour ne pas changer de guetteur à minuit.
  return (i * 7 + Math.floor((tick + 12) / 24)) % TURN === 0;
};
/** Sa ronde, entre les maisons et le long du mur. */
export function patrol(t: Tribe, i: number, tick: number, W: number): [number, number] {
  const lap = i % 2 ? 1 : -1, a = lap * tick * 0.5 + hash(i, 91) * 6.28, r = t.reach * (i % 3 ? 0.82 : 0.45);
  return [(((t.campX + Math.cos(a) * r) % W) + W) % W, t.campY + Math.sin(a) * r * 0.86];
}

// --- Le carnaval ---

function carnival(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  if (!t.city || t.population < 110 || !(t.rank !== '' || t.chartered || t.guilds.length) || t.besieged >= 0 || t.plague || t.pest || t.grain < 8 * t.population || !rng.chance(0.8)) return;
  const poor = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 16 && p.age[i] < 60 && !p.job[i] && i !== t.chief && p.army[i] < 0);
  if (poor.length < 5) return;
  // On choisit celui que personne n'écoute.
  const king = poor.reduce((a, b) => (p.prestige[b] + 0.05 * p.age[b] * 0.01 < p.prestige[a] + 0.05 * p.age[a] * 0.01 ? b : a)), first = !p.tribes.some((o) => o.carnivals > 0);
  const boil = t.grudge > 0.55 && rng.chance(0.4);
  t.fool = king;
  t.carnivalAt = tick;
  t.carnivals++;
  t.feastDay = day;
  t.grain -= 0.3 * t.population;
  if (boil) {
    t.grudge = Math.min(1, t.grudge + 0.1);
    const chief = leaderOf(p, t);
    if (chief >= 0) p.prestige[chief] *= 0.85;
    chronicle.add(tick, `Au carnaval de ${t.city}, ${p.names[king]} est ${p.sex[king] ? 'couronné roi' : 'couronnée reine'} des fous et distribue le grain des riches, pour rire. À la nuit, plus personne ne rit, mais tout le monde a gardé son masque. Au matin, on compte les portes enfoncées.`, t.id);
    return;
  }
  t.grudge *= 0.6;
  for (const i of p.members[t.id] ?? []) p.boredom[i] = 0;
  if (first || t.carnivals === 1)
    chronicle.add(tick, first
      ? `L’hiver finit, et ${t.city} met le monde à l’envers. ${p.names[king]}, qui n’a pas deux chemises, est ${p.sex[king] ? 'roi' : 'reine'} jusqu’à ce soir : on se masque, on se moque du seigneur et des prêtres, et demain chacun reprendra sa place.`
      : `${t.city} a maintenant son carnaval. Cette année, ${p.names[king]} porte la couronne de paille.`, t.id);
}

// --- Pour l'affichage ---

export interface CourtView {
  crest: Crest | null;
  hunting: boolean;
  chase: number;
  watch: boolean;
  /** Le roi des fous de l'année ('' : aucun). */
  fool: string;
  carnivals: number;
}
export const NO_COURT: CourtView = { crest: null, hunting: false, chase: -1, watch: false, fool: '', carnivals: 0 };
export const courtView = (p: People, t: Tribe): CourtView =>
  !t.crest && t.chase < 0 && !t.watch && !t.carnivals ? NO_COURT : { crest: t.crest, hunting: t.hunting > 0, chase: t.chase, watch: t.watch, fool: t.fool >= 0 ? p.names[t.fool] : '', carnivals: t.carnivals };
