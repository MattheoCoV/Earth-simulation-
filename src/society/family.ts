import { noAwe } from './beliefs';
import { NEAR, type People, type Tribe, freshTribeState } from '../agents/people';
import type { Rng } from '../core/rng';
import { DAYS_PER_YEAR } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { describeTraits } from '../mind/personality';
import type { World } from '../world/world';

/** Durée d'une grossesse, en jours. */
const PREGNANCY_DAYS = 270;
/** Écart minimal entre deux naissances (allaitement), en jours. */
const BIRTH_SPACING_DAYS = DAYS_PER_YEAR * 2.5;
/** Au-delà de cette taille, une tribu finit par se diviser. */
const SPLIT_SIZE = 40;

const TRIBE_COLORS: [number, number, number][] = [
  [235, 87, 87],
  [242, 201, 76],
  [86, 204, 242],
  [187, 107, 217],
  [111, 207, 151],
  [242, 153, 74],
  [240, 120, 180],
  [160, 200, 90],
  [120, 140, 240],
  [220, 180, 140],
];

/**
 * Vie de famille, une fois par jour : couples, grossesses, naissances, scissions.
 * Le caractère des enfants est hérité des deux parents, avec des variations :
 * au fil des générations, chaque tribu peut prendre son propre tempérament.
 */
export function updateFamilies(people: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (let i = 0; i < people.count; i++) {
    if (!people.alive[i]) continue;
    // Le partenaire mort : on redevient libre.
    const pa = people.partner[i];
    if (pa >= 0 && !people.alive[pa]) people.partner[i] = -1;

    if (people.partner[i] < 0) tryPairing(people, i, rng, chronicle, tick);

    // Grossesse et naissance.
    if (people.pregnantSince[i] >= 0) {
      if (day - people.pregnantSince[i] >= PREGNANCY_DAYS) giveBirth(people, i, world, rng, chronicle, tick, day);
    } else if (canConceive(people, i, day) && rng.chance(1 / 120)) {
      people.pregnantSince[i] = day;
      people.babyFather[i] = people.partner[i];
    }
  }

  for (const tribe of [...people.tribes]) {
    if (tribe.population >= SPLIT_SIZE) splitTribe(people, tribe, world, rng, chronicle, tick, day);
  }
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
    if (Math.abs(people.x[j] - people.x[i]) > NEAR || Math.abs(people.y[j] - people.y[i]) > NEAR) continue;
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
      const moving = [i, ...(people.members[from.id] ?? []).filter((c) => people.age[c] < 12 && people.mother[c] === i)];
      for (const m of moving) {
        people.tribe[m] = to.id;
        from.population--;
        to.population++;
      }
      chronicle.add(tick, `${people.names[i]} quitte la tribu ${from.name} pour vivre avec ${people.names[best]}, de la tribu ${to.name}.`, to.id);
    }
  }
}

function canConceive(people: People, i: number, day: number): boolean {
  return (
    people.sex[i] === 0 &&
    people.age[i] >= 16 &&
    people.age[i] <= 42 &&
    people.partner[i] >= 0 &&
    day - people.lastBirth[i] >= BIRTH_SPACING_DAYS &&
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
  people.father[k] = father;
  people.generation[k] = people.generation[mother] + 1;
  people.hunger[k] = 0;
  people.thirst[k] = 0;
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
  const parents = father >= 0 ? `${people.names[mother]} et ${people.names[father]}` : people.names[mother];
  chronicle.add(tick, `Naissance de ${people.names[k]} (${tribe.name}), ${people.sex[k] ? 'fils' : 'fille'} de ${parents}.`, tribe.id);
}

/**
 * Une tribu trop grande se divise : la personne la plus curieuse (hors doyen) part fonder
 * une nouvelle tribu avec sa famille et ceux qui lui ressemblent le plus.
 */
function splitTribe(people: People, tribe: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number) {
  const members = (people.members[tribe.id] ?? []).filter((i) => people.alive[i]);
  let founder = -1;
  for (const i of members) {
    if (!isAdult(people, i) || people.age[i] < 20) continue;
    if (founder < 0 || people.curiosity[i] > people.curiosity[founder]) founder = i;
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
    if (followers.size >= members.length / 2) break;
    if (people.age[i] < 12 && people.mother[i] >= 0 && !followers.has(people.mother[i])) continue; // les petits restent avec leur mère
    addWithFamily(i);
  }

  // Nouveau camp, à quelques jours de marche, sur une bonne terre.
  const W = world.width;
  let campX = tribe.campX, campY = tribe.campY, bestScore = -1;
  for (let k = 0; k < 60; k++) {
    const a = rng.next() * Math.PI * 2, r = 3 + rng.next() * 3;
    const x = tribe.campX + Math.cos(a) * r, y = tribe.campY + Math.sin(a) * r;
    if (y < 0 || y >= world.height) continue;
    const j = Math.floor(y) * W + ((Math.floor(x) % W) + W) % W;
    if (world.elevation[j] < 0) continue;
    const s = world.plants[j] + world.game[j] + (world.freshwater[j] >= 45 ? 120 : 0) + rng.next() * 30;
    if (s > bestScore) (bestScore = s), (campX = Math.floor(x) + 0.5), (campY = Math.floor(y) + 0.5);
  }
  if (bestScore < 0) return;

  const id = people.tribes.length;
  // La nouvelle tribu garde la langue de ses ancêtres (les noms se ressemblent encore).
  const name = tribe.language.word(rng, 2, 2);
  const newTribe: Tribe = {
    id,
    name,
    color: TRIBE_COLORS[id % TRIBE_COLORS.length],
    language: tribe.language,
    campX,
    campY,
    population: 0,
    lastMoveDay: day,
    fireFirsts: tribe.fireFirsts & (0xf | 256 | 512 | 1024 | 2048 | 8192 | 65536),
    campFire: 0,
    fireDays: 0,
    shelter: 0,
    store: 0,
    storeEaten: 0,
    volunteer: 0,
    field: 0,
    crop: 0,
    grain: 0,
    harvested: 0,
    fieldSkill: 0,
    herd: 0,
    tended: 0,
    words: { ...tribe.words },
    land: 0,
    trades: {},
    allies: [],
    atWar: [],
    lastRaid: -1e9,
    beliefs: tribe.beliefs.map((b) => ({ ...b })),
    awe: noAwe(),
    riteTold: tribe.riteTold,
    // Une tribu née d'une autre garde des liens de parenté avec elle.
    relations: { [tribe.id]: 0.6 },
    fightTold: {},
    ...freshTribeState(),
    found: [...tribe.found],
    age: tribe.age,
  };
  newTribe.memory[tribe.id] = [{ key: 'sang', tick, w: 0.4, why: 'nous sommes du même sang' }];
  tribe.memory[id] = [{ key: 'sang', tick, w: 0.4, why: 'nous sommes du même sang' }];
  tribe.relations[id] = 0.6;
  people.tribes.push(newTribe);
  people.members.push([]);
  for (const i of followers) {
    people.tribe[i] = id;
    tribe.population--;
    newTribe.population++;
    people.members[id].push(i);
    people.targetX[i] = campX;
    people.targetY[i] = campY;
    people.waterX[i] = campX;
    people.waterY[i] = campY;
  }
  people.members[tribe.id] = members.filter((i) => !followers.has(i));
  const trait = describeTraits(people.traitsOf(founder), people.sex[founder] === 1)[0];
  chronicle.add(
    tick,
    `${people.names[founder]} (${trait}) quitte la tribu ${tribe.name} avec ${followers.size - 1} autres et fonde la tribu ${name}.`,
    id,
  );
}
