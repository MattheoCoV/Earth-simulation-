import { over } from '../modern/state';
import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isVillage } from './cohesion';
import { strength } from './diplomacy';
import { foundFreeTribe } from './family';
import type { World } from '../world/world';
import { hasLaw, wrong } from './laws';
import { shake, will } from './polity';
import { honor } from './prestige';
import { Job, countJob } from './trades';
import { fighter } from './war';

/**
 * Captifs et dettes : ceux qui n'ont plus leur liberté.
 *
 * Toutes les sociétés antiques que l'on connaît ont eu des esclaves. Le jeu ne l'embellit pas : il en suit les causes et les suites.
 * Lois du monde :
 * - un village qui a un grenier peut nourrir et garder des vaincus : au lieu de rentrer seulement avec du grain, son armée ramène des gens.
 *   Ils travaillent aux champs, mangent après les autres, ne portent pas d'armes et n'ont pas voix au conseil ;
 * - un captif ne pense qu'à rentrer. Il s'échappe d'autant plus qu'on le garde mal, que les siens vivent encore et qu'il a faim ;
 *   avec les années il a une famille ici, et son maître finit parfois par le libérer ;
 * - trop de captifs pour trop peu de gardes : ils se soulèvent. S'ils gagnent, ils rentrent chez eux, ou fondent leur propre tribu ;
 * - dans un village où le chef garde du grain à lui, qui a faim lui en emprunte. Qui ne peut pas rendre finit par devenir son serviteur.
 *   C'est cette colère-là, bien plus que la guerre, qui a fait écrire les premières lois sur les dettes (voir laws.ts).
 */
export enum Status {
  Free,
  Captive,
  Debtor,
  /** Un soldat étranger que l'on paie : il n'est pas d'ici, mais il est libre (voir money.ts). */
  Hired,
}

const YEAR = 360 * TICKS_PER_DAY;
/** Ce qu'un vainqueur peut emmener, par soldat encore debout, et la part du village vaincu au plus. */
const PER_SOLDIER = 0.5;
const TAKEN_SHARE = 0.25;
/** On ne garde pas plus de captifs que cela, par habitant. */
const HOLD_SHARE = 0.3;
/** Une dette de grain que l'on ne rendra plus (environ cinq semaines de repas), et ce que coûte un emprunt. */
const RUIN = 8;
const INTEREST = 1.3;
/** Au bout de sept ans, quand la loi le dit, un captif est libre. */
const SERVICE = 7 * YEAR;

/** À l'affichage seulement : un moine se voit de loin, comme un captif (voir render/civic.ts). */
export const MONK_LOOK = 9;
/** Ceux qui marchent pieds nus pendant la peste (voir plague.ts). */
export const PENITENT_LOOK = 10;

export function freshBondage() {
  return {
    /** Captifs et serviteurs pour dettes en ce moment. */
    captives: 0,
    debtors: 0,
    /** Combien ils étaient la dernière fois que la chronique en a parlé. */
    debtTold: 0,
    /** Premières fois racontées. */
    bondTold: 0,
  };
}
const MANY = 4;
const TOLD_CAPTIVES = 1;
const TOLD_DEBT = 2;

export const isCaptive = (p: People, i: number) => p.status[i] === Status.Captive;
export const isHired = (p: People, i: number) => p.status[i] === Status.Hired;
/** Captif ou serviteur pour dette : il travaille d'abord pour les autres. */
export const isBound = (p: People, i: number) => isCaptive(p, i) || p.status[i] === Status.Debtor;
/** Une personne d'ici, libre. */
export const isFree = (p: People, i: number) => p.status[i] === Status.Free;

/** Un grenier pour les nourrir, assez de monde pour les garder. */
const canHold = (t: Tribe) => isVillage(t) && t.granary >= 0.5 && t.population >= 35;

const living = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.tribe[i] === t.id);
const captivesOf = (p: People, t: Tribe) => living(p, t).filter((i) => isCaptive(p, i));

/** Il ou elle redevient libre, là où il ou elle est. */
export function release(p: People, i: number): void {
  p.status[i] = Status.Free;
  p.debt[i] = 0;
}

/** Quelqu'un change de tribu, avec ses petits. Ils ont fait la route quand on les revoit. */
export function moveTo(p: People, i: number, to: Tribe, kids = true): void {
  const from = p.tribes[p.tribe[i]];
  const group = [i, ...(kids ? living(p, from).filter((k) => k !== i && p.age[k] < 12 && (p.mother[k] === i || p.father[k] === i)) : [])];
  for (const k of group) {
    p.tribe[k] = to.id;
    p.job[k] = 0;
    p.post[k] = -1;
    from.population--;
    to.population++;
    p.members[from.id] = (p.members[from.id] ?? []).filter((x) => x !== k);
    (p.members[to.id] ??= []).push(k);
    p.army[k] = -1;
    p.serf[k] = 0;
    p.x[k] = p.targetX[k] = p.waterX[k] = to.campX;
    p.y[k] = p.targetY[k] = p.waterY[k] = to.campY;
    p.provisions[k] = Math.max(p.provisions[k], 0.4);
    if (p.origin[k] === to.id) p.origin[k] = -1;
    release(p, k);
  }
  if (from.chief === i) from.chief = -1;
}

/** Le vaincu qu'on emmène : il est désormais compté chez son vainqueur, et marche derrière l'armée qui rentre (army). */
export function enslave(p: People, i: number, A: Tribe, army: number, tick: number): void {
  const B = p.tribes[p.tribe[i]];
  const origin = p.origin[i] >= 0 && (isCaptive(p, i) || isHired(p, i)) ? p.origin[i] : B.id;
  p.members[B.id] = (p.members[B.id] ?? []).filter((x) => x !== i);
  (p.members[A.id] ??= []).push(i);
  B.population--;
  A.population++;
  if (B.chief === i) B.chief = -1;
  p.tribe[i] = A.id;
  p.origin[i] = origin;
  p.movedAt[i] = -1;
  p.status[i] = Status.Captive;
  p.boundAt[i] = tick;
  p.debt[i] = 0;
  p.job[i] = 0;
  p.post[i] = -1;
  p.army[i] = army;
  // On soigne ceux qu'on emmène, juste assez pour qu'ils marchent.
  p.health[i] = Math.max(p.health[i], 0.35);
}

/** Un village vient d'être pillé : combien de ses gens les vainqueurs emmènent-ils ? Renvoie ceux qui partent. */
export function takeCaptives(p: People, A: Tribe, B: Tribe, soldiers: number, army: number, rng: Rng, tick: number): number[] {
  // Ceux des siens que l'ennemi gardait rentrent d'abord.
  for (const i of captivesOf(p, B)) if (p.origin[i] === A.id) moveTo(p, i, A);
  if (!canHold(A)) return [];
  const mercy = will(p, A).generosity;
  const room = HOLD_SHARE * A.population - captivesOf(p, A).length;
  const want = Math.floor(Math.min(PER_SOLDIER * soldiers, TAKEN_SHARE * B.population, room) * Math.max(0, 1.3 - 1.2 * mercy));
  if (want < 1) return [];
  const pool = living(p, B).filter((i) => p.army[i] < 0 && p.age[i] >= 8 && p.age[i] <= 45 && p.health[i] > 0.15 && i !== B.chief);
  const taken: number[] = [];
  while (taken.length < want && pool.length) taken.push(...pool.splice(rng.int(pool.length), 1));
  // Les tout-petits suivent leur mère.
  for (const k of living(p, B)) if (p.age[k] < 8 && taken.includes(p.mother[k])) taken.push(k);
  for (const i of taken) enslave(p, i, A, army, tick);
  return taken;
}

/** Des assaillants restés à terre devant le village qu'ils attaquaient : on les garde, si l'on peut les nourrir. */
export function keepWounded(p: People, fallen: number[], B: Tribe, tick: number): number {
  if (!canHold(B)) return 0;
  const room = Math.floor(HOLD_SHARE * B.population) - captivesOf(p, B).length;
  const kept = fallen.filter((i) => p.alive[i] && p.health[i] > 0).slice(0, Math.max(0, room));
  for (const i of kept) enslave(p, i, B, -1, tick);
  return kept.length;
}

/** La paix : chacun rend à l'autre ceux qu'il lui avait pris. Renvoie leur nombre. */
export function exchangeCaptives(p: People, A: Tribe, B: Tribe): number {
  let n = 0;
  for (const [X, Y] of [[A, B], [B, A]])
    for (const i of captivesOf(p, X)) if (p.origin[i] === Y.id && p.army[i] < 0) moveTo(p, i, Y), n++;
  return n;
}

/** Une fois par jour : on emprunte, on rend, on s'échappe, on est libéré, ou l'on se soulève. */
export function dailyBondage(p: People, rng: Rng, chronicle: Chronicle, tick: number, world: World): void {
  const W = world.width;
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (isVillage(t)) debts(p, t, rng, chronicle, tick);
    const captives = captivesOf(p, t);
    t.captives = captives.length;
    if (!captives.length) continue;
    // Sans village ni grenier, on ne garde personne : ils s'en vont, ou deviennent des gens comme les autres.
    if (!isVillage(t)) {
      for (const i of captives) if (p.tribe[i] === t.id) leave(p, i, t, W) || release(p, i);
      t.captives = 0;
      continue;
    }
    if (uprising(p, t, captives, rng, chronicle, tick, world)) continue;
    const watch = countJob(p, t, Job.Guard) + countJob(p, t, Job.Soldier);
    const law = hasLaw(t, 'captifs'), mercy = will(p, t).generosity;
    for (const i of captives) {
      if (p.army[i] >= 0 || p.tribe[i] !== t.id || p.age[i] < 12) continue;
      const served = tick - p.boundAt[i];
      const wed = p.partner[i] >= 0 && isFree(p, p.partner[i]);
      if ((law && served > SERVICE) || p.age[i] > 60 || (served > 3 * YEAR && rng.chance(((0.02 + 0.08 * mercy) * (wed ? 4 : 1)) / 360))) {
        for (const k of captives) if (p.age[k] < 16 && (p.mother[k] === i || p.father[k] === i)) release(p, k);
        release(p, i);
        chronicle.add(tick, `La tribu ${t.name} rend sa liberté à ${p.names[i]}, ${p.sex[i] ? 'captif' : 'captive'} depuis ${Math.max(1, Math.round(served / YEAR))} an${served > 1.5 * YEAR ? 's' : ''}${law && served > SERVICE ? ' : la loi le veut' : ''}.`, t.id);
        continue;
      }
      if (p.health[i] < 0.5) continue;
      const alive = p.origin[i] >= 0 && p.tribes[p.origin[i]].population > 0;
      const flight = (0.0006 * (1.5 - p.caution[i]) * (0.6 + 1.5 * p.hunger[i]) * (alive ? 1.5 : 0.3) * (law ? 0.4 : 1) * (wed ? 0.2 : 1)) / (1 + served / (5 * YEAR)) / (1 + (4 * watch) / captives.length);
      if (!rng.chance(flight)) continue;
      const to = leave(p, i, t, W);
      if (!to) continue;
      wrong(t, 'captifs', 0.05);
      chronicle.add(tick, `${p.names[i]} s'échappe de nuit de chez la tribu ${t.name} et ${alive ? `retrouve les siens, dans la tribu ${to.name}` : `trouve refuge dans la tribu ${to.name}`}.`, to.id);
    }
  }
}

/** Partir : chez les siens s'ils vivent encore, sinon chez un voisin qui n'aime pas ses maîtres. Renvoie la tribu qui l'accueille. */
function leave(p: People, i: number, t: Tribe, W: number): Tribe | null {
  let to: Tribe | null = p.origin[i] >= 0 && p.tribes[p.origin[i]].population > 0 ? p.tribes[p.origin[i]] : null;
  if (!to) {
    let best = 12;
    for (const o of p.tribes) {
      if (o === t || o.population <= 0 || (o.relations[t.id] ?? 0) > 0.3) continue;
      const d = dist(t.campX, t.campY, o.campX, o.campY, W);
      if (d < best) (best = d), (to = o);
    }
  }
  if (to) moveTo(p, i, to);
  return to;
}

/** Trop de captifs, trop peu de gardes, la faim ou l'armée au loin : un soir, ils se lèvent ensemble. */
function uprising(p: People, t: Tribe, captives: number[], rng: Rng, chronicle: Chronicle, tick: number, world: World): boolean {
  const rebels = captives.filter((i) => p.army[i] < 0 && p.age[i] >= 14 && p.health[i] > 0.4);
  const adults = living(p, t).filter((i) => p.age[i] >= 14).length;
  const share = rebels.length / Math.max(1, adults);
  if (rebels.length < 8 || share < 0.18) return false;
  const watch = countJob(p, t, Job.Guard) + countJob(p, t, Job.Soldier);
  const hunger = rebels.reduce((s, i) => s + p.hunger[i], 0) / rebels.length;
  const alone = t.besieged >= 0 || p.armies.some((a) => a.tribe === t.id && a.state !== 'garnison') ? 3 : 1;
  if (!rng.chance((0.0008 * (share / 0.2) * (0.5 + 1.5 * hunger) * alone * (hasLaw(t, 'captifs') ? 0.4 : 1)) / (1 + watch / 4))) return false;

  const lead = rebels.reduce((a, b) => (p.drive[b] - p.caution[b] + 0.3 * p.prestige[b] > p.drive[a] - p.caution[a] + 0.3 * p.prestige[a] ? b : a));
  const force = rebels.reduce((s, i) => s + fighter(p, i), 0) * (0.7 + 0.8 * rng.next());
  const guard = 0.45 * strength(p, t);
  const hurt = (list: number[], share: number, by: number) => {
    let dead = 0;
    for (const i of list) {
      if (!rng.chance(share)) continue;
      p.health[i] = rng.chance(0.4) ? 0 : Math.max(0.05, p.health[i] - 0.5);
      p.woundedAt[i] = tick;
      p.woundedBy[i] = by;
      if (p.health[i] <= 0) dead++;
    }
    return dead;
  };
  const masters = living(p, t).filter((i) => !isCaptive(p, i) && p.age[i] >= 16 && p.age[i] <= 50 && p.army[i] < 0);
  if (force < guard) {
    const dead = hurt(rebels, 0.4, t.id) + hurt(masters, 0.03, t.id);
    wrong(t, 'captifs', 0.6);
    shake(t, 0.15);
    chronicle.add(tick, `Les captifs de la tribu ${t.name} se soulèvent derrière ${p.names[lead]}. Les gardes reprennent le dessus${dead ? ` : ${dead} mort${dead > 1 ? 's' : ''}` : ''}.`, t.id);
    return true;
  }
  const dead = hurt(masters, 0.08, p.origin[lead] >= 0 ? p.origin[lead] : t.id);
  wrong(t, 'captifs', 1);
  shake(t, 0.4);
  honor(p, lead, 1.5, 'a mené les captifs vers la liberté');
  const free = captives.filter((i) => p.army[i] < 0 && p.health[i] > 0 && p.tribe[i] === t.id);
  const grain = Math.min(t.grain * 0.15, 4 * free.length);
  t.grain -= grain;
  t.reserved = Math.min(t.reserved, t.grain);
  const homeless = free.filter((i) => p.origin[i] < 0 || p.tribes[p.origin[i]].population <= 0);
  const settle = homeless.length >= 10 ? foundFreeTribe(p, homeless.includes(lead) ? lead : homeless[0], homeless, t, world, rng, tick) : null;
  if (settle) {
    settle.grain = grain;
    for (const i of homeless) release(p, i), (p.origin[i] = -1);
  }
  for (const i of free) if (p.tribe[i] === t.id && isCaptive(p, i)) leave(p, i, t, world.width);
  const toll = dead ? ` ${dead} personne${dead > 1 ? 's' : ''} y ${dead > 1 ? 'laissent' : 'laisse'} la vie.` : '';
  chronicle.add(
    tick,
    `Les captifs de la tribu ${t.name} se soulèvent derrière ${p.names[lead]}, forcent les portes et s'en vont.${toll} ${settle ? `Sans pays où rentrer, ils fondent le leur : la tribu ${settle.name}, celle des gens libérés.` : 'Chacun reprend la route de chez lui.'}`,
    settle ? settle.id : t.id,
  );
  return true;
}

/** Emprunter au chef quand on a faim, rendre après la moisson, et perdre sa liberté quand on ne peut plus. */
function debts(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const all = living(p, t);
  const common = t.grain - t.reserved;
  const gift = will(p, t).generosity > 0.65 || t.rule === 'citoyens';
  const lends = t.reserved > 0.2 * t.population && common < 0.6 * t.population;
  const pays = common > 4 * t.population;
  const law = hasLaw(t, 'dette');
  t.debtors = 0;
  let ruined = 0;
  for (const i of all) {
    if (p.army[i] >= 0) continue;
    if (lends && p.job[i] === Job.None && i !== t.chief && p.hunger[i] > 0.5 && p.age[i] >= 12) {
      const loan = Math.min(0.4, t.reserved);
      t.grain -= loan;
      t.reserved -= loan;
      p.hunger[i] = Math.max(0, p.hunger[i] - 1.5 * loan);
      if (!gift && !isCaptive(p, i)) p.debt[i] += loan * INTEREST;
    }
    if (p.debt[i] <= 0) continue;
    // Le serviteur travaille pour rendre ; les autres versent un peu de leur part quand la récolte est bonne.
    const back = Math.min(p.debt[i], p.status[i] === Status.Debtor ? 0.01 : pays ? 0.02 : 0);
    p.debt[i] -= back;
    t.reserved = Math.min(t.grain, t.reserved + back);
    if (p.status[i] === Status.Debtor) {
      if (p.debt[i] < 0.05) release(p, i), t.debtTold < MANY && chronicle.add(tick, `${p.names[i]} a fini de rendre le grain emprunté, et n'est plus ${p.sex[i] ? 'serviteur' : 'servante'} dans la tribu ${t.name}.`, t.id);
      else t.debtors++;
    } else if (p.debt[i] > RUIN && !law && !over(t, 'captifs') && isFree(p, i) && p.age[i] >= 14 && i !== t.chief && rng.chance(0.03)) {
      p.status[i] = Status.Debtor;
      p.boundAt[i] = tick;
      p.job[i] = 0;
      t.debtors++;
      ruined++;
      if (!(t.bondTold & TOLD_DEBT)) {
        t.bondTold |= TOLD_DEBT;
        chronicle.add(tick, `${p.names[i]} ne peut plus rendre le grain emprunté au grenier du chef : ${p.sex[i] ? 'le voilà son serviteur' : 'la voilà sa servante'} jusqu'à la dernière mesure. C'est la première fois que quelqu'un perd sa liberté pour une dette dans la tribu ${t.name}.`, t.id);
      } else if (t.debtors < MANY) chronicle.add(tick, `${p.names[i]}, de la tribu ${t.name}, perd sa liberté pour une dette de grain.`, t.id);
    }
  }
  // Quand ils sont nombreux, on ne les nomme plus un par un : on compte.
  if (t.debtors < 0.4 * t.debtTold) t.debtTold = 0;
  if (t.debtors >= Math.max(MANY, 1.6 * t.debtTold)) {
    t.debtTold = t.debtors;
    chronicle.add(tick, `${t.debtors} personnes de la tribu ${t.name} servent maintenant pour une dette de grain : la colère monte contre ceux qui tiennent le grenier.`, t.id);
  }
  if (!t.debtors) return;
  // Voir les siens réduits à servir met en colère plus que l'impôt lui-même.
  const share = t.debtors / Math.max(1, t.population);
  t.grudge = Math.min(1, t.grudge + 0.02 * share + 0.01 * ruined);
  wrong(t, 'dette', 0.03 * share + 0.05 * ruined);
}

/** La loi efface les dettes. Renvoie combien de personnes retrouvent leur liberté. */
export function forgiveDebts(p: People, t: Tribe): number {
  let n = 0;
  for (const i of living(p, t)) {
    p.debt[i] = 0;
    if (p.status[i] === Status.Debtor) (p.status[i] = Status.Free), n++;
  }
  t.debtors = 0;
  return n;
}

/** La première fois qu'une armée ramène des captifs, la chronique le dit autrement. */
export function firstCaptives(t: Tribe): boolean {
  if (t.bondTold & TOLD_CAPTIVES) return false;
  t.bondTold |= TOLD_CAPTIVES;
  return true;
}

/** « captive, prise à la tribu Oum il y a 3 ans » : pour la fiche d'une personne. */
export function statusLine(p: People, i: number, tick: number): string {
  const male = p.sex[i] === 1;
  const since = Math.floor((tick - p.boundAt[i]) / YEAR);
  const ago = since < 1 ? 'depuis peu' : `depuis ${since} an${since > 1 ? 's' : ''}`;
  if (isCaptive(p, i)) {
    const from = p.origin[i] >= 0 ? p.tribes[p.origin[i]].name : '';
    return `${male ? 'captif' : 'captive'} ${ago}${from ? `, ${p.mother[i] >= 0 && p.age[i] <= since + 1 ? 'né' + (male ? '' : 'e') + ' de parents pris' : male ? 'pris' : 'prise'} à la tribu ${from}` : ''}`;
  }
  if (p.status[i] === Status.Debtor) return `${male ? 'serviteur' : 'servante'} pour une dette de grain, ${ago}`;
  if (p.pest[i] > 0) return `a la peste depuis ${p.pest[i]} jour${p.pest[i] > 1 ? 's' : ''}`;
  if (p.serf[i]) return `${male ? 'serf' : 'serve'}, ${male ? 'attaché' : 'attachée'} à la terre du seigneur : ${male ? 'il' : 'elle'} a sa maison et son champ, mais ne peut pas partir`;
  if (isHired(p, i)) return `${male ? 'soldat payé, venu' : 'soldate payée, venue'} de la tribu ${p.tribes[p.origin[i]].name} ${ago}`;
  if (p.origin[i] >= 0 && p.movedAt[i] >= 0) return `${male ? 'venu' : 'venue'} vivre ici de la tribu ${p.tribes[p.origin[i]].name}, ${ago}`;
  if (p.origin[i] >= 0) return `${male ? 'ancien captif, né' : 'ancienne captive, née'} dans la tribu ${p.tribes[p.origin[i]].name}`;
  return p.debt[i] > 1 ? `doit ${Math.round(p.debt[i])} mesures de grain au grenier du chef` : '';
}
