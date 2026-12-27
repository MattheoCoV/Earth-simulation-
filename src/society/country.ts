import { CAMP_RADIUS, dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { isBound } from './bondage';
import { isVillage } from './cohesion';
import { remember } from './diplomacy';
import { PER_HOME, addHomes } from './homes';
import { FARM_HOMES, type Farm } from './farms';
import type { Hamlet } from './needs';
import { Job } from './trades';
import { troops } from '../events/news';
import { openTown } from '../modern/state';

/**
 * La campagne : qui vit dans les fermes et les hameaux, loin du village.
 *
 * Lois du monde :
 * - des familles entières y emménagent. Elles y dorment, y mangent, y sèment et y élèvent leurs enfants ;
 * - une ferme ou une mine ne rapporte que si des gens y travaillent (Farm.hands, Hamlet.hands) ;
 * - quelques fois par an, on fait la route jusqu'au village, pour le marché et pour revoir les siens ;
 * - quand une armée approche, tout le monde court derrière le rempart. En 431 av. J.-C., les paysans d'Attique
 *   entrèrent ainsi dans Athènes avec femmes, enfants et jusqu'aux boiseries de leurs maisons, pendant que les
 *   Spartiates brûlaient leurs terres sous leurs yeux (Thucydide, II, 14 et 18 à 23).
 */

/** Où vit quelqu'un (People.post) : la case de sa ferme ou de son hameau, sinon le village. */
export const AT_VILLAGE = -1;
/** Il a quitté sa ferme et n'est pas encore arrivé. */
const COMING_BACK = -2;

export function freshCountry() {
  return {
    /** L'ennemi approche : personne ne reste dans les fermes. */
    refuge: false,
    /** La chronique a raconté son premier petit village (voir farms.ts). */
    villageTold: false,
  };
}

/** Au plus cette part de la tribu vit loin du village. */
const AWAY = 0.5;
/** Un hameau : deux familles, à peu près. */
const HAMLET_PEOPLE = 9;
/** Combien d'adultes il faut pour en tirer tout ce qu'il peut donner, par maison de ferme et par hameau. */
const HANDS_PER_HOME = 1.6, HANDS_PER_HAMLET = 4;
/** Tous les tant de jours, on va au village ; et combien de jours on y passe, l'aller compris. */
const VISIT_EVERY = 120, VISIT_DAYS = 9;
/** Une armée à moins de tant de cases : on ne dort plus dans une ferme. */
const DANGER = 6;
/** À cet âge, on ne porte plus les gerbes ; la ville et ses fumées fatiguent, et le jardin manque. */
const OLD = 60;
/** Rations qu'une armée trouve dans une maison de paysans. */
const LARDER = 45;

export type Place = Farm | Hamlet;

const placeAt = (t: Tribe, tile: number): Place | null => t.farms.find((f) => f.tile === tile) ?? t.hamlets.find((h) => h.tile === tile) ?? null;

/** La ferme ou le hameau où il vit en ce moment ; null : au village (il en est, il y est en visite, ou il s'y réfugie). */
export function countryHome(p: People, i: number, t: Tribe, day: number): Place | null {
  if (p.post[i] < 0 || t.refuge || visiting(p, i, day)) return null;
  return placeAt(t, p.post[i]);
}

/** En visite au village, ou en chemin pour y aller. */
export function visiting(p: People, i: number, day: number): boolean {
  return p.post[i] >= 0 && p.age[i] >= 14 && (Math.floor(day) + i * 37) % VISIT_EVERY < VISIT_DAYS;
}

/** Il est entre ses maisons : au village, ou dans la ferme où il vit. */
export function atHome(p: People, i: number, t: Tribe, W: number, radius = CAMP_RADIUS): boolean {
  if (dist(p.x[i], p.y[i], t.campX, t.campY, W) < radius) return true;
  const place = p.post[i] >= 0 ? placeAt(t, p.post[i]) : null;
  return !!place && dist(p.x[i], p.y[i], place.x, place.y, W) < radius;
}

/** Sa mère est-elle trop loin pour qu'un tout-petit la suive : à la guerre, en voyage, partie vivre ailleurs, ou à la mine toute la semaine ? On le garde alors à la maison. */
const APART = 1.2;
export function motherAway(p: People, i: number, W: number): boolean {
  const m = p.mother[i];
  if (p.army[m] >= 0 || p.tribe[m] !== p.tribe[i] || dist(p.x[i], p.y[i], p.x[m], p.y[m], W) > APART) return true;
  const t = p.tribes[p.tribe[i]];
  return p.job[m] === Job.Worker && !atHome(p, m, t, W, Math.max(CAMP_RADIUS, t.reach));
}

/** Pourquoi il est en route. */
export function roadReason(p: People, i: number, t: Tribe, home: Place | null, day: number): string {
  if (t.refuge) return 'l’ennemi approche, court se mettre à l’abri au village';
  if (home) return 'need' in home ? 'rejoint son hameau' : 'rejoint sa ferme';
  return visiting(p, i, day) ? 'va au village, pour le marché et pour revoir les siens' : 'revient vivre au village';
}

/** Ce qu'on fait toute la journée dans un hameau. */
export function hamletWork(h: Hamlet): string {
  if (h.ore === 'salt') return 'fait bouillir l’eau salée pour en tirer le sel';
  if (h.ore) return 'casse la roche au fond de la mine';
  if (h.need === 'eau') return 'remplit des jarres pour le village';
  if (h.need === 'toit' || h.need === 'bois') return 'abat des arbres pour le village';
  if (h.need === 'vêtements') return 'gratte et assouplit des peaux';
  if (h.need === 'outils') return 'détache des blocs de bonne pierre';
  return 'fume de la viande et du poisson pour le village';
}

/** Et dans une ferme, selon la saison et le caractère de chacun. */
export function farmWork(t: Tribe, i: number, cold: boolean): string {
  if (t.modern.cattle > 12 && i % 5 === 0) return cold ? 'porte du foin aux bêtes, dans l’étable' : 'trait les vaches et mène le lait à la ville';
  if (cold) return i % 3 ? 'répare les outils et les clôtures pour le printemps' : 'bat le grain dans la cour';
  if (t.crop > 0 && t.herd >= 4 && i % 4 === 0) return 'garde les bêtes loin des jeunes pousses';
  if (t.crop > 0) return i % 3 ? 'désherbe le champ' : 'chasse les oiseaux du champ';
  return 'retourne la terre';
}

/** Toutes les heures : une armée ennemie est-elle assez proche pour que l'on quitte les fermes ? */
export function watchRoads(p: People, near: (tribe: number, cells: number) => boolean, chronicle: Chronicle, tick: number): void {
  for (const t of p.tribes) {
    const danger = t.population > 0 && (t.besieged >= 0 || near(t.id, DANGER));
    if (danger && !t.refuge && t.farms.length >= 2) {
      const fleeing = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.post[i] >= 0 && p.army[i] < 0).length;
      if (fleeing >= 8) chronicle.add(tick, `Une armée approche : ${fleeing} paysans de la tribu ${t.name} quittent leurs fermes avec leurs enfants et leurs bêtes, et courent ${t.wall >= 0.3 ? 'derrière le rempart' : t.city ? `à ${t.city}` : 'au village'}.`, t.id);
    }
    t.refuge = danger;
  }
}

/** Tous les dix jours : qui part vivre dans les fermes et les hameaux, qui en revient, et ce qu'on y fait. */
export function settleCountry(p: People, t: Tribe, W: number, rng: Rng): void {
  const members = (p.members[t.id] ?? []).filter((i) => p.alive[i]);
  const rolls = new Map<number, { place: Place; want: number; people: number; hands: number }>();
  if (isVillage(t)) for (const place of [...t.hamlets, ...t.farms]) rolls.set(place.tile, { place, want: 'need' in place ? HAMLET_PEOPLE : place.homes * PER_HOME, people: 0, hands: 0 });

  // Les enfants vivent avec leur mère, sinon leur père ; un couple vit ensemble.
  for (const i of members) {
    const mate = p.partner[i];
    if (p.age[i] >= 14 && mate >= 0 && p.alive[mate] && p.tribe[mate] === t.id && p.post[i] >= 0 && p.post[mate] < 0) {
      if (free(p, t, mate)) p.post[mate] = p.post[i];
      else p.post[i] = COMING_BACK;
    }
  }
  for (const i of members) {
    if (p.age[i] < 14) {
      const with_ = [p.mother[i], p.father[i]].find((o) => o >= 0 && p.alive[o] && p.tribe[o] === t.id);
      if (with_ !== undefined) p.post[i] = p.post[with_];
    }
    const roll = rolls.get(p.post[i]);
    if (!roll || (p.age[i] >= 14 && !free(p, t, i))) {
      // Sa ferme n'existe plus, ou on l'attend au village : il rentre.
      if (p.post[i] !== AT_VILLAGE) p.post[i] = dist(p.x[i], p.y[i], t.campX, t.campY, W) < 1 ? AT_VILLAGE : COMING_BACK;
      continue;
    }
    roll.people++;
    if (p.age[i] >= 14 && p.army[i] < 0 && !t.refuge && dist(p.x[i], p.y[i], roll.place.x, roll.place.y, W) < 1) roll.hands++;
  }

  let away = 0;
  for (const r of rolls.values()) {
    away += r.people;
    if ('homes' in r.place) r.place.people = r.people;
    const full = 'need' in r.place ? HANDS_PER_HAMLET : (HANDS_PER_HOME * r.place.homes) / (1 + 2 * t.modern.fx.bras);
    r.place.hands += (Math.min(1, r.hands / full) - r.place.hands) * 0.5;
  }
  if (t.refuge) return;

  // Une famille par endroit et par dizaine de jours, là où il manque le plus de monde.
  for (const r of [...rolls.values()].sort((a, b) => a.people / a.want - b.people / b.want)) {
    if (r.people > r.want + 4) {
      const one = members.find((i) => p.post[i] === r.place.tile && p.age[i] >= 16 && p.age[i] < 30);
      if (one !== undefined) for (const i of household(p, t, one)) p.post[i] = COMING_BACK;
      continue;
    }
    if (r.people >= r.want - 1) continue;
    const family = findFamily(p, t, members, rng);
    if (!family || away + family.length > AWAY * t.population) break;
    for (const i of family) p.post[i] = r.place.tile;
    away += family.length;
  }
}

/**
 * Rien ne le retient au village : ni métier, ni charge, ni maître. Autrefois on restait près des siens pour vieillir ; quand la ville
 * embauche tous les jeunes, ce sont les vieux qui tiennent les villages.
 */
const free = (p: People, t: Tribe, i: number) => !p.job[i] && !isBound(p, i) && i !== t.ruler && i !== t.chief && (p.age[i] < OLD || openTown(t));

/** Quelqu'un, la personne avec qui il vit, et leurs enfants. */
function household(p: People, t: Tribe, i: number): number[] {
  const mate = p.partner[i] >= 0 && p.alive[p.partner[i]] && p.tribe[p.partner[i]] === t.id ? p.partner[i] : -1;
  const parents = mate >= 0 ? [i, mate] : [i];
  return [...parents, ...(p.members[t.id] ?? []).filter((k) => p.alive[k] && p.age[k] < 14 && (parents.includes(p.mother[k]) || (parents.includes(p.father[k]) && !p.alive[p.mother[k]])))];
}

/** Une jeune famille du village prête à partir : un couple si possible, sinon quelqu'un de seul. Dans une ville d'usines, deux fois sur trois ce sont des anciens. */
function findFamily(p: People, t: Tribe, members: number[], rng: Rng): number[] | null {
  const start = rng.int(Math.max(1, members.length));
  const [from, to] = openTown(t) && rng.chance(0.67) ? [OLD - 4, 78] : [16, 40];
  let alone = -1;
  for (let k = 0; k < members.length; k++) {
    const i = members[(start + k) % members.length];
    if (p.post[i] !== AT_VILLAGE || p.army[i] >= 0 || p.age[i] < from || p.age[i] > to || p.sick[i] > 0 || !free(p, t, i)) continue;
    const mate = p.partner[i];
    if (mate >= 0 && p.alive[mate]) {
      if (p.tribe[mate] === t.id && p.army[mate] < 0 && free(p, t, mate)) return household(p, t, i);
    } else if (alone < 0) alone = i;
  }
  return alone >= 0 ? household(p, t, alone) : null;
}

/** Les assiégeants se répandent dans la campagne : ils vident les greniers des fermes et y mettent le feu. Renvoie les rations prises. */
export function ravage(A: Tribe, B: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): number {
  if (!B.farms.length || !rng.chance(0.3)) return 0;
  const near = B.farms.reduce((x, y) => (dist(y.x, y.y, B.campX, B.campY, W) < dist(x.x, x.y, B.campX, B.campY, W) ? y : x));
  // Une ferme isolée disparaît d'un coup ; d'un village, il reste des murs et des gens.
  const burnt = Math.min(near.homes, FARM_HOMES);
  near.homes -= burnt;
  if (!near.homes) B.farms = B.farms.filter((f) => f !== near);
  addHomes(B, -burnt);
  const told = (B.memory[A.id] ?? []).some((m) => m.key === 'ravage' && tick - m.tick < 120 * 24);
  remember(B, A, 'ravage', -0.35, 'ils ont brûlé nos fermes', tick, 1.2);
  if (!told) chronicle.add(tick, `Les ${troops(A)} de la tribu ${A.name} vident les greniers des fermes de la tribu ${B.name} et y mettent le feu. ${B.wall >= 0.3 ? 'Du haut du rempart, les paysans regardent monter la fumée.' : 'Du village, les paysans regardent monter la fumée.'}`, B.id);
  return burnt * LARDER;
}
