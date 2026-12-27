import { bornAloft, maySettle } from '../moon/life';
import { heeded } from './wishes';
import { isCaptive, isHired } from './bondage';
import { pickColor } from './colors';
import { waterways } from '../world/waterways';
import { noAwe } from './beliefs';
import { FireFirst, NEAR, type People, type Tribe, freshTribeState } from '../agents/people';
import type { Rng } from '../core/rng';
import { roomy } from '../core/roomy';
import { DAYS_PER_YEAR } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { describeTraits } from '../mind/personality';
import type { World } from '../world/world';
import type { Climate } from '../climate/climate';
import { FIELD_LAND, tillage } from '../mind/farm';
import { isKin } from './lords';
import { tributeMouths } from './realm';
import { haul } from './mills';
import { shareArms } from './arms';
import { cropBoon } from './exchange';
import { colonySite, foundColony } from './seafaring';
import { farmMouths } from './farms';
import { hamletMouths } from './needs';
import { BAND_SIZE, BIG_VILLAGE, type SplitReason, isVillage, splitReason } from './cohesion';
import { childCulture } from './culture';
import { shareCompanions } from './companions';
import { carrySongs } from './epics';
import { soilLoss } from './forest';
import { childbedRisk } from './lifespan';
import { irrigation, saltLoss } from './water';

/** Durée d'une grossesse, en jours. */
const PREGNANCY_DAYS = 270;
/** Écart minimal entre deux naissances (allaitement), en jours. */
const BIRTH_SPACING_DAYS = DAYS_PER_YEAR * 3.5;
/** Dans un village qui a du grain, on ne porte plus ses petits sur la route et la bouillie les sèvre plus tôt :
 *  les naissances se rapprochent (c'est ce qui a fait bondir la population au Néolithique). */
const VILLAGE_SPACING_DAYS = DAYS_PER_YEAR * 2.4;
const WHY_LEAVE: Record<SplitReason, string> = {
  terres: 'la terre ne nourrissait plus tout le monde',
  entente: 'ils étaient trop nombreux pour s’entendre',
  colère: 'ils ne supportaient plus ceux qui les commandaient',
};
/** Ceux qui quittent un village pour en fonder un autre sont au plus ce nombre (le village reste debout). */
const COLONY_SIZE = 35;

/**
 * Vie de famille, une fois par jour : couples, grossesses, naissances, scissions.
 * Le caractère des enfants est hérité des deux parents, avec des variations :
 * au fil des générations, chaque tribu peut prendre son propre tempérament.
 */
export function updateFamilies(people: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of people.tribes) if (t.population > 0) updateCapacity(t, world, climate);
  for (let i = 0; i < people.count; i++) {
    if (!people.alive[i]) continue;
    // Le partenaire mort : on redevient libre.
    const pa = people.partner[i];
    if (pa >= 0 && !people.alive[pa]) people.partner[i] = -1;

    if (people.partner[i] < 0) tryPairing(people, i, rng, chronicle, tick);

    // Grossesse et naissance.
    if (people.pregnantSince[i] >= 0) {
      if (day - people.pregnantSince[i] >= PREGNANCY_DAYS) giveBirth(people, i, world, rng, chronicle, tick, day);
    } else if (canConceive(people, i, day) && rng.chance((fertility(people.tribes[people.tribe[i]]) * heeded(people, people.tribes[people.tribe[i]], 'grandir', 0.15) * heeded(people, people.tribes[people.tribe[i]], 'apprendre', -0.07)) / 120)) {
      people.pregnantSince[i] = day;
      people.babyFather[i] = people.partner[i];
    }
  }

  for (const tribe of [...people.tribes]) {
    if (tribe.population < BAND_SIZE) continue;
    if (tribe.population >= BIG_VILLAGE && isVillage(tribe) && !(tribe.fireFirsts & FireFirst.BigVillage)) {
      tribe.fireFirsts |= FireFirst.BigVillage;
      chronicle.add(tick, `Plus de ${BIG_VILLAGE} personnes vivent ensemble chez la tribu ${tribe.name}. On ne connaît plus tout le monde par son nom : c'est maintenant un grand village.`, tribe.id);
    }
    const why = splitReason(people, tribe);
    if (why) splitTribe(people, tribe, world, rng, chronicle, tick, day, why);
  }
}

/**
 * Combien de monde la terre autour du camp peut nourrir : le gibier et les plantes dans un rayon de 5 cases,
 * plus le poisson pour qui sait pêcher, le champ, le troupeau. Lissé sur l'année (les saisons passent).
 */
function updateCapacity(t: Tribe, world: World, climate: Climate): void {
  const W = world.width, H = world.height;
  const cx = Math.floor(t.campX), cy = Math.floor(t.campY);
  const fish = t.found.includes('fish') ? (t.found.includes('net') ? 0.5 : 0.25) * (t.found.includes('boat') ? 1.4 : 1) : 0;
  const shoal = t.harbour < 0 ? 0 : t.port >= 0.5 ? 5 : t.found.includes('boat') ? 3 : 1.6;
  let food = 0;
  for (let dy = -5; dy <= 5; dy++) {
    const y = cy + dy;
    if (y < 0 || y >= H) continue;
    for (let dx = -5; dx <= 5; dx++) {
      if (dx * dx + dy * dy > 25) continue;
      const j = y * W + ((cx + dx + W) % W);
      if (world.elevation[j] < 0) {
        // La mer nourrit qui sait pêcher, d'autant plus loin qu'il a des pirogues et un port pour les abriter.
        if (dx * dx + dy * dy <= shoal * shoal) food += fish * (t.port >= 0.5 ? 1.3 : 1);
        continue;
      }
      food += climate.game[j] + climate.plants[j] * (world.plants[j] / 255) + (climate.water[j] >= 80 ? fish : 0);
    }
  }
  let cap = 0.4 * food + 0.6 * t.herd;
  // Un champ nourrit bien plus de monde que la cueillette ; moudre le grain, encore plus.
  if (t.field > 0 || t.grain > 0.5) cap *= t.found.includes('grind') ? 1.9 : 1.6;
  // Un village défriche et cultive autour de lui, d'autant plus qu'il a de quoi ouvrir et enrichir la terre.
  // Une cité fait venir le grain de plus loin, et l'écriture permet de le compter, de le répartir et de prévoir.
  if (isVillage(t)) cap += FIELD_LAND * (world.plants[cy * W + ((cx + W) % W)] / 255) * tillage(t) * (1 + 0.15 * haul(t)) * (t.city ? 1.5 : 1) * (t.found.includes('writing') ? 1.4 : 1);
  // Des champs arrosés : au bord d'une rivière, le désert nourrit mieux que la prairie.
  if (isVillage(t)) cap = cap * saltLoss(t) * soilLoss(t) + 1.5 * FIELD_LAND * irrigation(t, world) * tillage(t) * (t.city ? 1.4 : 1);
  cap += hamletMouths(t) + farmMouths(t, world);
  // Trèfle, engrais, tracteurs : la même terre nourrit le double, puis le quadruple (voir modern/techs.ts).
  cap *= cropBoon(t) * (1 + t.modern.fx.champs);
  // Le tribut nourrit des bouches au loin, et en retire à ceux qui le versent.
  cap = Math.max(5, cap + tributeMouths(t));
  t.capacity = t.capacity > 0 ? t.capacity * 0.995 + cap * 0.005 : cap;
}

/**
 * Moins de naissances quand la tribu est à l'étroit : les mères mal nourries conçoivent moins
 * (c'est ce qui gardait les tribus de chasseurs-cueilleurs à peu près stables).
 */
export function fertility(t: Tribe): number {
  const crowd = t.population / Math.max(1, t.capacity);
  // Dans un village où les maisons manquent, les familles s'entassent et ont moins d'enfants.
  const roofs = isVillage(t) ? 0.55 + 0.45 * Math.min(1, t.shelter / 0.85) : 1;
  // Des enfants qui vivent, une école, un métier : on en a deux au lieu de sept. Et la planète a ses limites (voir modern/life.ts).
  return Math.min(1, Math.max(0.2, 1.4 - crowd)) * roofs * (1 - 0.8 * Math.min(1, t.modern.fx.naissances)) * t.modern.brake;
}

function isAdult(people: People, i: number): boolean {
  return people.age[i] >= 16 && people.age[i] <= 50;
}

/** Deux adultes libres de la même tribu, souvent ensemble, peuvent former un couple. */
function tryPairing(people: People, i: number, rng: Rng, chronicle: Chronicle, tick: number) {
  if (!isAdult(people, i) || people.sex[i] !== 0) return; // on regarde depuis les femmes, pour ne compter chaque couple qu'une fois
  // Les sociables se mettent en couple plus vite.
  if (!rng.chance(0.01 + 0.03 * people.sociability[i])) return;
  let best = -1, bestAffinity = 0.35;
  for (const j of people.members[people.tribe[i]] ?? []) {
    if (!people.alive[j] || people.sex[j] !== 1 || people.partner[j] >= 0 || !isAdult(people, j)) continue;
    // Qui vit dans une ferme rencontre les autres au marché du village.
    const market = people.post[i] >= 0 || people.post[j] >= 0;
    if (!market && (Math.abs(people.x[j] - people.x[i]) > NEAR || Math.abs(people.y[j] - people.y[i]) > NEAR)) continue;
    if (people.mother[i] >= 0 && people.mother[i] === people.mother[j]) continue; // frère et sœur
    if (people.mother[j] === i || people.mother[i] === j || people.father[i] === j) continue;
    // Affinité : âges proches et caractères qui se ressemblent un peu, plus une part de hasard.
    const ageGap = Math.abs(people.age[i] - people.age[j]) / 20;
    const alike =
      1 -
      (Math.abs(people.curiosity[i] - people.curiosity[j]) +
        Math.abs(people.sociability[i] - people.sociability[j]) +
        Math.abs(people.caution[i] - people.caution[j])) /
        3;
    const affinity = 0.5 * alike + 0.3 * rng.next() + 0.2 - ageGap * 0.3;
    if (affinity > bestAffinity) (bestAffinity = affinity), (best = j);
  }
  // Quelqu'un d'une tribu amie, croisé ces derniers jours, peut aussi plaire.
  const f = people.lastForeign[i];
  let foreign = false;
  if (f >= 0 && people.alive[f] && people.sex[f] === 1 && people.partner[f] < 0 && isAdult(people, f) && tick - people.lastForeignTick[i] < 48) {
    const A = people.tribes[people.tribe[i]], B = people.tribes[people.tribe[f]];
    const r = A.relations[B.id] ?? 0;
    const affinity = 0.3 + 0.4 * r + 0.3 * rng.next() - Math.abs(people.age[i] - people.age[f]) / 60;
    if (r > 0.3 && affinity > bestAffinity) (best = f), (foreign = true);
  }
  if (best >= 0) {
    people.partner[i] = best;
    people.partner[best] = i;
    if (foreign) {
      // Elle rejoint la tribu de son compagnon, avec ses jeunes enfants.
      const from = people.tribes[people.tribe[i]], to = people.tribes[people.tribe[best]];
      const moving = [i, ...(people.members[from.id] ?? []).filter((c) => people.alive[c] && people.tribe[c] === from.id && people.age[c] < 12 && people.mother[c] === i)];
      for (const m of moving) {
        people.tribe[m] = to.id;
        people.post[m] = -1;
        from.population--;
        to.population++;
      }
      chronicle.add(tick, `${people.names[i]} quitte la tribu ${from.name} pour vivre avec ${people.names[best]}, de la tribu ${to.name}.`, to.id);
    }
  }
}

function canConceive(people: People, i: number, day: number): boolean {
  const tribe = people.tribes[people.tribe[i]];
  return (
    people.sex[i] === 0 &&
    people.age[i] >= 16 &&
    people.age[i] <= 42 &&
    people.partner[i] >= 0 &&
    maySettle(people, i) &&
    day - people.lastBirth[i] >= (isVillage(tribe) && tribe.grain > tribe.population ? VILLAGE_SPACING_DAYS : BIRTH_SPACING_DAYS) &&
    people.hunger[i] < 0.6 &&
    people.health[i] > 0.6
  );
}

function giveBirth(people: People, mother: number, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number) {
  people.pregnantSince[mother] = -1;
  people.lastBirth[mother] = day;
  const tribe = people.tribes[people.tribe[mother]];
  // Le père est celui de la conception, même s'il est mort pendant la grossesse.
  const father = people.babyFather[mother];
  const k = people.add(tribe, people.x[mother], people.y[mother], 0, rng.int(2), tribe.language.word(rng), rng);
  if (k < 0) return;
  people.mother[k] = mother;
  people.post[k] = people.post[mother];
  // L'enfant d'une serve est attaché à la même terre (voir estates.ts).
  people.serf[k] = people.serf[mother];
  people.father[k] = father;
  people.generation[k] = people.generation[mother] + 1;
  people.hunger[k] = 0;
  people.thirst[k] = 0;
  // Qui naît de deux captifs naît captif ; un parent libre suffit pour être libre.
  if (isCaptive(people, mother) && (father < 0 || isCaptive(people, father))) {
    people.status[k] = people.status[mother];
    people.origin[k] = people.origin[mother];
    people.boundAt[k] = tick;
  }
  // Caractère : moyenne des deux parents (ou la mère seule si le père n'est plus là), plus une variation.
  const inherit = (arr: Float32Array) => {
    const base = father >= 0 ? (arr[mother] + arr[father]) / 2 : arr[mother];
    arr[k] = Math.min(1, Math.max(0, base + (rng.next() - 0.5) * 0.35));
  };
  inherit(people.curiosity);
  inherit(people.caution);
  inherit(people.sociability);
  inherit(people.generosity);
  inherit(people.drive);
  // L'enfant connaît ce que sait sa mère.
  people.knowsWater[k] = people.knowsWater[mother];
  people.waterX[k] = people.waterX[mother];
  people.waterY[k] = people.waterY[mother];
  void world;
  if (rng.chance(childbedRisk(tribe))) people.lostInBirth.add(mother);
  if (bornAloft(people, mother, k, chronicle, tick)) return;
  const parents = father >= 0 ? `${people.names[mother]} et ${people.names[father]}` : people.names[mother];
  chronicle.add(tick, `Naissance de ${people.names[k]} (${tribe.name}), ${people.sex[k] ? 'fils' : 'fille'} de ${parents}.`, tribe.id);
}

/**
 * Une tribu trop grande pour s'entendre, ou à l'étroit sur ses terres, se divise (voir cohesion.ts) : la personne la plus curieuse (hors doyen) part fonder
 * une nouvelle tribu avec sa famille et ceux qui lui ressemblent le plus.
 */
function splitTribe(people: People, tribe: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number, why: SplitReason) {
  // Les captifs ne choisissent pas de partir : ils restent, ou s'échappent (voir bondage.ts). Les soldats payés restent là où est la solde.
  const members = (people.members[tribe.id] ?? []).filter((i) => people.alive[i] && people.army[i] < 0 && !isCaptive(people, i) && !isHired(people, i));
  // Dans la famille d'un roi, il n'y a qu'une place : les frères et les cadets vont en chercher une ailleurs.
  const house = tribe.rule === 'chef' && (tribe.kingdom || tribe.hallKind === 'palais') ? tribe.chief : -1;
  const urge = (i: number) => people.curiosity[i] + (house >= 0 && people.curiosity[i] >= 0.5 && isKin(people, i, house) ? 0.4 : 0);
  let founder = -1;
  for (const i of members) {
    if (!isAdult(people, i) || people.age[i] < 20) continue;
    if (founder < 0 || urge(i) > urge(founder)) founder = i;
  }
  if (founder < 0 || people.curiosity[founder] < 0.5) return;
  // Les membres qui ressemblent le plus au fondateur le suivent (avec leur famille proche).
  const likeness = (i: number) =>
    -Math.abs(people.curiosity[i] - people.curiosity[founder]) - Math.abs(people.caution[i] - people.caution[founder]) + rng.next() * 0.3;
  const followers = new Set<number>([founder]);
  const sorted = members.filter((i) => i !== founder).sort((a, b) => likeness(b) - likeness(a));
  const addWithFamily = (i: number) => {
    followers.add(i);
    const p = people.partner[i];
    if (p >= 0 && people.alive[p]) followers.add(p);
    for (const c of members) if (people.age[c] < 12 && (people.mother[c] === i || people.father[c] === i)) followers.add(c);
  };
  addWithFamily(founder);
  for (const i of sorted) {
    if (followers.size >= Math.min(members.length / 2, COLONY_SIZE)) break;
    if (people.age[i] < 12 && people.mother[i] >= 0 && !followers.has(people.mother[i])) continue; // les petits restent avec leur mère
    addWithFamily(i);
  }

  // Nouveau camp, à quelques jours de marche, sur une bonne terre.
  const W = world.width;
  const water = waterways(world);
  let campX = tribe.campX, campY = tribe.campY, bestScore = -1;
  for (let k = 0; k < 60; k++) {
    const a = rng.next() * Math.PI * 2, r = 3 + rng.next() * 3;
    const x = tribe.campX + Math.cos(a) * r, y = tribe.campY + Math.sin(a) * r;
    if (y < 0 || y >= world.height) continue;
    const j = Math.floor(y) * W + ((Math.floor(x) % W) + W) % W;
    const spot = water.campSpot(j);
    if (!spot) continue;
    // Qui a des pirogues aime vivre au bord de la mer : elle nourrit même quand la terre dort. Sans elles, une côte a surtout moins de terres.
    const shore = tribe.found.includes('fish') && people.sea && people.sea.harbour(spot[0], spot[1]) >= 0 ? (tribe.found.includes('boat') ? 45 : 5) : 0;
    const s = world.plants[j] + world.game[j] + (world.freshwater[j] >= 45 ? 120 : 0) + shore + rng.next() * 30;
    if (s > bestScore) (bestScore = s), ([campX, campY] = spot);
  }
  // Avec des navires, les plus hardis regardent la mer plutôt que la vallée d'à côté.
  const overseas = rng.chance(0.4 + 0.5 * (1 - people.caution[founder])) ? colonySite(people, tribe, world, rng) : null;
  const colony = overseas && overseas.score > bestScore - 60;
  if (colony) (bestScore = overseas.score), (campX = overseas.x), (campY = overseas.y);
  if (bestScore < 0) return;

  const newTribe = branchOff(people, tribe, tribe.language, campX, campY, day, tick, rng, !!colony);
  carrySongs(people, tribe, newTribe);
  shareCompanions(tribe, newTribe, Math.min(0.5, followers.size / Math.max(1, tribe.population)));
  const name = newTribe.name;
  // Les plus fâchés sont partis.
  if (why === 'colère') tribe.grudge *= 0.5;
  shareArms(tribe, newTribe, followers.size / Math.max(1, tribe.population));
  settle(people, tribe, newTribe, [...followers]);
  if (colony) return foundColony(people, tribe, newTribe, founder, followers.size - 1, chronicle, tick);
  const trait = describeTraits(people.traitsOf(founder), people.sex[founder] === 1)[0];
  chronicle.add(
    tick,
    `${people.names[founder]} (${trait}) quitte la tribu ${tribe.name} avec ${followers.size - 1} autres et fonde la tribu ${name} : ${WHY_LEAVE[why]}.`,
    newTribe.id,
  );
}

/** Une tribu née d'une autre : ses savoirs, ses croyances et des liens de parenté. `settled` : elle a ses champs et ses maisons dès la première année. */
function branchOff(people: People, parent: Tribe, language: Tribe['language'], campX: number, campY: number, day: number, tick: number, rng: Rng, settled: boolean): Tribe {
  const id = people.tribes.length;
  // La nouvelle tribu garde la langue de ses ancêtres (les noms se ressemblent encore).
  let name = language.word(rng, 2, 2);
  // Deux tribus du même nom : on ne saurait plus de laquelle on parle.
  for (let k = 0; k < 20 && people.tribes.some((t) => t.name === name); k++) name = language.word(rng, 2, 2);
  const tribe: Tribe = roomy({
    id,
    name,
    color: pickColor(people.tribes),
    language,
    culture: childCulture(id, parent, people.tribes.filter((t) => t.population > 0).map((t) => t.culture)),
    campX,
    campY,
    population: 0,
    lastMoveDay: day,
    fireFirsts: (parent.fireFirsts & (0xf | 256 | 512 | 1024 | 2048 | 8192 | 65536)) | (settled ? FireFirst.Village | FireFirst.HadVillage : 0),
    campFire: 0,
    fireDays: 0,
    shelter: 0,
    homes: 0,
    store: 0,
    storeEaten: 0,
    volunteer: 0,
    field: 0,
    crop: 0,
    tilled: 0,
    reach: 0.4,
    grain: 0,
    harvested: 0,
    fieldSkill: 0,
    herd: 0,
    tended: 0,
    words: { ...parent.words },
    land: 0,
    trades: {},
    allies: [],
    atWar: [],
    lastRaid: -1e9,
    beliefs: parent.beliefs.map((b) => ({ ...b })),
    awe: noAwe(),
    riteTold: parent.riteTold,
    // Une tribu née d'une autre garde des liens de parenté avec elle.
    relations: { [parent.id]: 0.6 },
    fightTold: {},
    ...freshTribeState(),
    // Ce que les parents ont appris de leurs manques sert aussi aux enfants.
    lessons: { ...parent.lessons },
    found: [...parent.found],
    age: parent.age,
    stem: parent.id,
  }, parent);
  tribe.memory[parent.id] = [{ key: 'sang', tick, w: 0.4, why: 'nous sommes du même sang' }];
  parent.memory[id] = [{ key: 'sang', tick, w: 0.4, why: 'nous sommes du même sang' }];
  parent.relations[id] = 0.6;
  people.tribes.push(tribe);
  people.members.push([]);
  return tribe;
}

/** Ces gens partent vivre dans la nouvelle tribu. */
function settle(people: People, from: Tribe, to: Tribe, who: number[]): void {
  for (const i of who) {
    people.tribe[i] = to.id;
    people.job[i] = 0;
    people.post[i] = -1;
    from.population--;
    to.population++;
    people.members[to.id].push(i);
    people.targetX[i] = people.waterX[i] = to.campX;
    people.targetY[i] = people.waterY[i] = to.campY;
  }
  const gone = new Set(who);
  people.members[from.id] = (people.members[from.id] ?? []).filter((i) => !gone.has(i));
}

/** Des gens qui ont traversé un océan s'arrêtent, déchargent, et décident que c'est ici (voir voyages.ts). Ils gardent la langue, et le roi, de ceux d'en face. */
export function foundAcross(people: People, mother: Tribe, who: number[], campX: number, campY: number, rng: Rng, tick: number): Tribe {
  const tribe = branchOff(people, mother, mother.language, campX, campY, Math.floor(tick / 24), tick, rng, true);
  settle(people, mother, tribe, who);
  for (const i of who) {
    people.x[i] = campX;
    people.y[i] = campY;
    people.provisions[i] = 1;
  }
  shareArms(mother, tribe, who.length / Math.max(1, mother.population));
  return tribe;
}

/**
 * Des captifs qui n'ont plus de pays en fondent un, loin de leurs anciens maîtres (voir bondage.ts).
 * Renvoie null s'il n'y a nulle part où s'installer.
 */
export function foundFreeTribe(people: People, leader: number, who: number[], masters: Tribe, world: World, rng: Rng, tick: number): Tribe | null {
  const W = world.width, water = waterways(world);
  let best: [number, number] | null = null, bestScore = 0;
  for (let k = 0; k < 80; k++) {
    const a = rng.next() * Math.PI * 2, r = 5 + rng.next() * 6;
    const x = masters.campX + Math.cos(a) * r, y = masters.campY + Math.sin(a) * r;
    if (y < 0 || y >= world.height) continue;
    const j = Math.floor(y) * W + ((Math.floor(x) % W) + W) % W;
    const spot = water.campSpot(j);
    if (!spot) continue;
    const s = world.plants[j] + world.game[j] + (world.freshwater[j] >= 45 ? 120 : 0) + 10 * r;
    if (s > bestScore) (bestScore = s), (best = spot);
  }
  if (!best) return null;
  // Ils parlent la langue de celui qui les mène, et ne doivent rien à ceux qu'ils quittent.
  const roots = people.origin[leader] >= 0 ? people.tribes[people.origin[leader]] : masters;
  const tribe = branchOff(people, masters, roots.language, best[0], best[1], Math.floor(tick / 24), tick, rng, true);
  settle(people, masters, tribe, who);
  for (const i of who) {
    people.x[i] = tribe.campX;
    people.y[i] = tribe.campY;
    people.provisions[i] = 1;
  }
  tribe.beliefs = roots.beliefs.map((b) => ({ ...b }));
  tribe.words = { ...roots.words };
  // Ils rebâtissent à la façon de leur peuple d'origine, pas à celle de leurs anciens maîtres.
  if (roots !== masters) tribe.culture = childCulture(tribe.id, roots, people.tribes.filter((t) => t.population > 0).map((t) => t.culture));
  delete tribe.relations[masters.id];
  tribe.memory[masters.id] = [{ key: 'chaines', tick, w: -1.2, why: 'ils nous ont tenus captifs' }];
  masters.memory[tribe.id] = [{ key: 'fuite', tick, w: -0.5, why: 'ce sont nos anciens captifs' }];
  tribe.relations[masters.id] = masters.relations[tribe.id] = -0.6;
  return tribe;
}
