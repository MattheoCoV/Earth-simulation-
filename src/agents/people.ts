import { seasonalAmplitude, type Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import { TICKS_PER_YEAR } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { Biome } from '../world/biomes';
import { latitude, type World } from '../world/world';
import { Language } from './names';

/** Ce qu'un habitant est en train de faire. */
export enum Action {
  Idle,
  Wander,
  GoDrink,
  Drink,
  GoEat,
  Gather,
  Hunt,
  GoCamp,
  Sleep,
  Shelter,
}

export const ACTION_LABELS: Record<Action, string> = {
  [Action.Idle]: 'se repose',
  [Action.Wander]: 'explore les environs',
  [Action.GoDrink]: "cherche de l'eau",
  [Action.Drink]: 'boit',
  [Action.GoEat]: 'cherche à manger',
  [Action.Gather]: 'cueille',
  [Action.Hunt]: 'chasse',
  [Action.GoCamp]: 'rentre au camp',
  [Action.Sleep]: 'dort',
  [Action.Shelter]: "s'abrite du froid",
};

export enum Cause {
  Hunger,
  Thirst,
  Cold,
  Age,
}

const CAUSE_TEXT: Record<Cause, string> = {
  [Cause.Hunger]: 'de faim',
  [Cause.Thirst]: 'de soif',
  [Cause.Cold]: 'de froid',
  [Cause.Age]: 'de vieillesse',
};

export interface Tribe {
  id: number;
  name: string;
  color: [number, number, number];
  language: Language;
  campX: number;
  campY: number;
  population: number;
  /** Jour du dernier déplacement du camp. */
  lastMoveDay: number;
}

// Rythme des besoins, par heure de jeu.
const HUNGER_PER_HOUR = 1 / 100; // ~4 jours sans manger avant d'être affamé
const THIRST_PER_HOUR = 1 / 36; // ~1,5 jour sans boire
const FATIGUE_PER_HOUR = 1 / 17;
const REST_PER_HOUR = 1 / 7;
/** Vitesse de marche, en cases par heure (une case fait plusieurs dizaines de km). */
const WALK_SPEED = 0.02;
const CAMP_RADIUS = 0.35;

const TRIBE_COLORS: [number, number, number][] = [
  [235, 87, 87],
  [242, 201, 76],
  [86, 204, 242],
  [187, 107, 217],
  [111, 207, 151],
  [242, 153, 74],
];

/**
 * Tous les habitants, stockés « à plat » (une colonne par propriété).
 * Un habitant = un indice. Les morts restent dans les tableaux (alive = 0).
 */
export class People {
  readonly capacity: number;
  count = 0;
  readonly alive: Uint8Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly targetX: Float32Array;
  readonly targetY: Float32Array;
  readonly tribe: Uint16Array;
  /** 0 = femme, 1 = homme. */
  readonly sex: Uint8Array;
  /** Âge en années. */
  readonly age: Float32Array;
  /** Besoins 0 (satisfait) .. 1 (critique). */
  readonly hunger: Float32Array;
  readonly thirst: Float32Array;
  readonly fatigue: Float32Array;
  readonly cold: Float32Array;
  /** Santé 0 (mort) .. 1. */
  readonly health: Float32Array;
  readonly action: Uint8Array;
  readonly names: string[] = [];
  readonly tribes: Tribe[] = [];

  constructor(capacity = 4096) {
    this.capacity = capacity;
    this.alive = new Uint8Array(capacity);
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.targetX = new Float32Array(capacity);
    this.targetY = new Float32Array(capacity);
    this.tribe = new Uint16Array(capacity);
    this.sex = new Uint8Array(capacity);
    this.age = new Float32Array(capacity);
    this.hunger = new Float32Array(capacity);
    this.thirst = new Float32Array(capacity);
    this.fatigue = new Float32Array(capacity);
    this.cold = new Float32Array(capacity);
    this.health = new Float32Array(capacity);
    this.action = new Uint8Array(capacity);
  }

  get population(): number {
    let n = 0;
    for (let i = 0; i < this.count; i++) n += this.alive[i];
    return n;
  }

  add(tribe: Tribe, x: number, y: number, age: number, sex: number, name: string): number {
    if (this.count >= this.capacity) return -1;
    const i = this.count++;
    this.alive[i] = 1;
    this.x[i] = this.targetX[i] = x;
    this.y[i] = this.targetY[i] = y;
    this.tribe[i] = tribe.id;
    this.sex[i] = sex;
    this.age[i] = age;
    this.hunger[i] = 0.2;
    this.thirst[i] = 0.2;
    this.fatigue[i] = 0.2;
    this.cold[i] = 0;
    this.health[i] = 1;
    this.action[i] = Action.Idle;
    this.names[i] = name;
    tribe.population++;
    return i;
  }
}

/**
 * Place plusieurs tribus loin les unes des autres, dans des régions où l'on peut survivre
 * (eau douce, nourriture, climat doux), en cherchant des biomes différents.
 */
export function spawnTribes(people: People, world: World, rng: Rng, chronicle: Chronicle, count = 4): void {
  const W = world.width;
  const candidates: number[] = [];
  for (let i = 0; i < world.elevation.length; i++) {
    const t = world.temperature[i];
    const b = world.biome[i] as Biome;
    if (world.elevation[i] < 0 || world.elevation[i] > 1500) continue;
    if (t < 8 || t > 27) continue;
    // Pas de vrai hiver au départ : sans feu ni vêtements, on n'y survit pas.
    const lat = Math.abs(latitude(Math.floor(i / W), world.height)) / 90;
    if (t - seasonalAmplitude(world, i, lat) < 6) continue;
    if (world.freshwater[i] < 100 || world.plants[i] < 90) continue;
    if (b === Biome.Beach || b === Biome.Mountain) continue;
    candidates.push(i);
  }
  if (!candidates.length) return;

  const chosen: number[] = [candidates[rng.int(candidates.length)]];
  while (chosen.length < count) {
    // On garde, parmi un échantillon, la case la plus éloignée des tribus déjà placées,
    // avec un bonus si son biome n'est pas encore représenté.
    let best = -1, bestScore = -1;
    for (let k = 0; k < 400; k++) {
      const c = candidates[rng.int(candidates.length)];
      let d = Infinity;
      for (const o of chosen) d = Math.min(d, tileDistance(c, o, W));
      const newBiome = chosen.every((o) => world.biome[o] !== world.biome[c]);
      const score = d * (newBiome ? 1.5 : 1);
      if (score > bestScore) (bestScore = score), (best = c);
    }
    chosen.push(best);
  }

  for (const tile of chosen) {
    const id = people.tribes.length;
    const language = new Language(rng);
    const tribe: Tribe = {
      id,
      name: language.word(rng, 2, 2),
      color: TRIBE_COLORS[id % TRIBE_COLORS.length],
      language,
      campX: (tile % W) + 0.5,
      campY: Math.floor(tile / W) + 0.5,
      population: 0,
      lastMoveDay: 0,
    };
    people.tribes.push(tribe);
    const size = 15 + rng.int(8);
    for (let k = 0; k < size; k++) {
      const age = k < 4 ? 2 + rng.next() * 10 : 14 + rng.next() * 28;
      people.add(
        tribe,
        tribe.campX + rng.range(-0.25, 0.25),
        tribe.campY + rng.range(-0.25, 0.25),
        age,
        rng.int(2),
        language.word(rng),
      );
    }
    const biomeName = biomeLabel(world.biome[tile] as Biome);
    chronicle.add(0, `La tribu ${tribe.name} (${size} personnes) vit dans ${biomeName}.`, id);
  }
}

/** Une heure de vie pour tous les habitants. */
export function updatePeople(
  people: People,
  world: World,
  climate: Climate,
  rng: Rng,
  chronicle: Chronicle,
  tick: number,
  hour: number,
): void {
  const W = world.width, H = world.height;
  const night = hour >= 21 || hour < 6;
  // Écart de température entre le jour et la nuit.
  const daily = -5 * Math.cos(((hour - 3) / 24) * Math.PI * 2);

  for (let i = 0; i < people.count; i++) {
    if (!people.alive[i]) continue;
    const tribe = people.tribes[people.tribe[i]];
    const tile = tileAt(world, people.x[i], people.y[i]);
    let act = people.action[i] as Action;

    // --- Corps ---
    people.age[i] += 1 / TICKS_PER_YEAR;
    people.hunger[i] = Math.min(1, people.hunger[i] + HUNGER_PER_HOUR);
    people.thirst[i] = Math.min(1, people.thirst[i] + THIRST_PER_HOUR);
    if (act === Action.Sleep) people.fatigue[i] = Math.max(0, people.fatigue[i] - REST_PER_HOUR);
    else people.fatigue[i] = Math.min(1, people.fatigue[i] + FATIGUE_PER_HOUR);

    // Température ressentie : la forêt protège du vent, dormir serrés au camp réchauffe.
    let felt = climate.temperature[tile] + daily;
    if (world.wood[tile] > 150) felt += 3;
    if (act === Action.Sleep || act === Action.Shelter) felt += nearCamp(people, i, tribe) ? 6 : 2;
    if (climate.snow[tile] > 0.3) felt -= 3;
    people.cold[i] = clamp01((12 - felt) / 30);

    let h = people.health[i];
    if (people.hunger[i] >= 1) h -= 0.003; // ~2 semaines sans manger
    if (people.thirst[i] >= 1) h -= 0.04;
    if (felt < 0) h -= -felt * 0.0012;
    if (people.hunger[i] < 0.7 && people.thirst[i] < 0.7 && felt > 4) h += 0.004;
    people.health[i] = Math.min(1, h);

    // --- Mort ---
    const yearlyRisk = 0.003 + 0.025 * Math.exp((people.age[i] - 35) / 5);
    let cause: Cause | -1 = -1;
    if (people.health[i] <= 0) {
      cause = people.thirst[i] >= 1 ? Cause.Thirst : people.hunger[i] >= 1 ? Cause.Hunger : Cause.Cold;
    } else if (rng.next() < yearlyRisk / TICKS_PER_YEAR) {
      cause = Cause.Age;
    }
    if (cause !== -1) {
      people.alive[i] = 0;
      tribe.population--;
      chronicle.add(
        tick,
        `${people.names[i]} (${tribe.name}) est ${people.sex[i] ? 'mort' : 'morte'} ${CAUSE_TEXT[cause]} à ${Math.floor(people.age[i])} ans.`,
        tribe.id,
      );
      if (tribe.population === 0) chronicle.add(tick, `La tribu ${tribe.name} a disparu.`, tribe.id);
      continue;
    }

    // --- Décision (règles simples ; l'étape 5 les remplacera par de vrais choix) ---
    const arrived = dist(people.x[i], people.y[i], people.targetX[i], people.targetY[i], W) < 0.04;
    const busy = (act === Action.GoDrink || act === Action.GoEat || act === Action.GoCamp || act === Action.Wander) && !arrived;

    if (people.thirst[i] > 0.5 && world.freshwater[tile] >= 60) {
      act = Action.Drink;
    } else if (people.thirst[i] > 0.5 && !(act === Action.GoDrink && !arrived)) {
      act = goTo(people, i, findNear(world, people.x[i], people.y[i], 6, (j) => (world.freshwater[j] >= 60 ? world.freshwater[j] : -1)), Action.GoDrink);
    } else if (people.hunger[i] > 0.45 && (!busy || act === Action.GoEat || people.hunger[i] > 0.75)) {
      const plants = climate.plants[tile] * (world.plants[tile] / 255);
      const game = climate.game[tile];
      // Plus on a faim, moins on est difficile sur ce qu'on trouve.
      const enough = 0.14 * (1.2 - people.hunger[i]);
      if (plants > enough || game > enough) act = plants >= game ? Action.Gather : Action.Hunt;
      else if (busy) {
        // continue vers la nourriture
      } else
        act = goTo(
          people,
          i,
          findNear(world, tribe.campX, tribe.campY, 3, (j) => climate.plants[j] * (world.plants[j] / 255) + climate.game[j]),
          Action.GoEat,
        );
    } else if ((night || people.fatigue[i] > 0.85) && !busy) {
      if (nearCamp(people, i, tribe)) act = Action.Sleep;
      else act = goTo(people, i, [tribe.campX + rng.range(-0.15, 0.15), tribe.campY + rng.range(-0.15, 0.15)], Action.GoCamp);
    } else if (act === Action.Sleep && people.fatigue[i] > 0.1) {
      // continue à dormir
    } else if (people.cold[i] > 0.4 && !busy) {
      if (nearCamp(people, i, tribe)) act = Action.Shelter;
      else act = goTo(people, i, [tribe.campX, tribe.campY], Action.GoCamp);
    } else if (!busy) {
      if (rng.chance(0.3)) {
        const a = rng.next() * Math.PI * 2, r = rng.next() * 0.6;
        act = goTo(people, i, [tribe.campX + Math.cos(a) * r, tribe.campY + Math.sin(a) * r], Action.Wander);
      } else act = Action.Idle;
    }
    people.action[i] = act;

    // --- Action ---
    switch (act) {
      case Action.Drink:
        people.thirst[i] = Math.max(0, people.thirst[i] - 0.6);
        break;
      case Action.Gather: {
        const plants = climate.plants[tile] * (world.plants[tile] / 255);
        if (rng.chance(plants)) {
          people.hunger[i] = Math.max(0, people.hunger[i] - 0.3);
          climate.plants[tile] = Math.max(0.05, climate.plants[tile] - 0.0015);
        }
        break;
      }
      case Action.Hunt:
        if (rng.chance(climate.game[tile] * 0.5)) {
          people.hunger[i] = Math.max(0, people.hunger[i] - 0.7);
          climate.game[tile] = Math.max(0, climate.game[tile] - 0.004);
        }
        break;
      case Action.GoDrink:
      case Action.GoEat:
      case Action.GoCamp:
      case Action.Wander:
        walk(people, i, world, W, H);
        break;
    }
  }

  // Une fois par jour, à midi, chaque tribu décide si elle déplace son camp.
  if (hour === 12) {
    const day = Math.floor(tick / 24);
    for (const tribe of people.tribes) if (tribe.population > 0) maybeMoveCamp(people, tribe, world, climate, chronicle, tick, day);
  }
}

/** Le camp part vers un meilleur endroit quand la nourriture ou l'eau manquent sur place. */
function maybeMoveCamp(people: People, tribe: Tribe, world: World, climate: Climate, chronicle: Chronicle, tick: number, day: number) {
  if (day - tribe.lastMoveDay < 10) return;
  let hunger = 0, n = 0;
  for (let i = 0; i < people.count; i++) {
    if (people.alive[i] && people.tribe[i] === tribe.id) (hunger += people.hunger[i]), n++;
  }
  hunger /= Math.max(1, n);
  const here = tileAt(world, tribe.campX, tribe.campY);
  const score = (j: number) => {
    if (world.elevation[j] < 0) return -1;
    const food = climate.plants[j] * (world.plants[j] / 255) + climate.game[j];
    const water = world.freshwater[j] >= 60 ? 0.4 : 0;
    const warmth = climate.temperature[j] < 5 ? -0.4 : 0;
    return food + water + warmth;
  };
  if (hunger < 0.55 && score(here) > 0.6) return;
  const best = findNear(world, tribe.campX, tribe.campY, 2, score);
  if (!best || tileAt(world, best[0], best[1]) === here || score(tileAt(world, best[0], best[1])) < score(here) + 0.1) return;
  const from = world.biome[here];
  tribe.campX = best[0];
  tribe.campY = best[1];
  tribe.lastMoveDay = day;
  // Seuls les départs vers un autre type de paysage entrent dans la chronique.
  const to = world.biome[tileAt(world, best[0], best[1])];
  if (to !== from) chronicle.add(tick, `La tribu ${tribe.name} part vers ${biomeLabel(to as Biome)}.`, tribe.id);
}

function walk(people: People, i: number, world: World, W: number, H: number) {
  let dx = people.targetX[i] - people.x[i];
  if (dx > W / 2) dx -= W;
  if (dx < -W / 2) dx += W;
  const dy = people.targetY[i] - people.y[i];
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  const speed = Math.min(d, WALK_SPEED * (1 - 0.5 * people.fatigue[i]));
  // On essaie d'aller tout droit ; si la mer barre le chemin, on la contourne (±45°, ±90°).
  const angle = Math.atan2(dy, dx);
  for (const turn of [0, 0.785, -0.785, 1.571, -1.571]) {
    const nx = (((people.x[i] + Math.cos(angle + turn) * speed) % W) + W) % W;
    const ny = Math.min(H - 0.01, Math.max(0, people.y[i] + Math.sin(angle + turn) * speed));
    if (world.elevation[tileAt(world, nx, ny)] >= 0) {
      people.x[i] = nx;
      people.y[i] = ny;
      return;
    }
  }
  // Bloqué : la cible est abandonnée.
  people.targetX[i] = people.x[i];
  people.targetY[i] = people.y[i];
}

function goTo(people: People, i: number, target: [number, number] | null, action: Action): Action {
  if (!target) return Action.Idle;
  people.targetX[i] = target[0];
  people.targetY[i] = target[1];
  return action;
}

/** Meilleure case terrestre dans un rayon (en cases), selon un score ; null si aucune. */
function findNear(world: World, cx: number, cy: number, radius: number, score: (i: number) => number): [number, number] | null {
  const W = world.width, H = world.height;
  const x0 = Math.floor(cx), y0 = Math.floor(cy);
  let best: [number, number] | null = null, bestScore = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    const y = y0 + dy;
    if (y < 0 || y >= H) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const x = (x0 + dx + W) % W;
      const j = y * W + x;
      if (world.elevation[j] < 0) continue;
      // Les cases proches sont préférées.
      const s = score(j) / (1 + 0.15 * Math.hypot(dx, dy));
      if (s > bestScore) (bestScore = s), (best = [x0 + dx + 0.5, y + 0.5]);
    }
  }
  return best;
}

function nearCamp(people: People, i: number, tribe: Tribe): boolean {
  return Math.hypot(people.x[i] - tribe.campX, people.y[i] - tribe.campY) < CAMP_RADIUS;
}

export function tileAt(world: World, x: number, y: number): number {
  const W = world.width;
  const xx = ((Math.floor(x) % W) + W) % W;
  const yy = Math.min(world.height - 1, Math.max(0, Math.floor(y)));
  return yy * W + xx;
}

function dist(x1: number, y1: number, x2: number, y2: number, W: number): number {
  let dx = Math.abs(x1 - x2);
  if (dx > W / 2) dx = W - dx;
  return Math.hypot(dx, y1 - y2);
}

function tileDistance(a: number, b: number, W: number): number {
  return dist(a % W, Math.floor(a / W), b % W, Math.floor(b / W), W);
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function biomeLabel(b: Biome): string {
  const labels: Partial<Record<Biome, string>> = {
    [Biome.Tundra]: 'la toundra',
    [Biome.Taiga]: 'la taïga',
    [Biome.TemperateForest]: 'une forêt tempérée',
    [Biome.Grassland]: 'la prairie',
    [Biome.Shrubland]: 'la garrigue',
    [Biome.Desert]: 'le désert',
    [Biome.Savanna]: 'la savane',
    [Biome.TropicalForest]: 'une forêt tropicale',
    [Biome.Rainforest]: 'la forêt équatoriale',
    [Biome.Mountain]: 'les montagnes',
    [Biome.Beach]: 'la côte',
  };
  return labels[b] ?? 'une nouvelle région';
}

/** Ce que l'affichage reçoit des habitants vivants (plusieurs fois par seconde). */
export interface PeopleView {
  id: Int32Array;
  x: Float32Array;
  y: Float32Array;
  tribe: Uint16Array;
  action: Uint8Array;
  sex: Uint8Array;
  age: Float32Array;
  hunger: Float32Array;
  thirst: Float32Array;
  fatigue: Float32Array;
  cold: Float32Array;
  health: Float32Array;
  names: string[];
  tribes: { id: number; name: string; color: [number, number, number]; campX: number; campY: number; population: number }[];
}

export function packPeople(p: People): PeopleView {
  const n = p.population;
  const v: PeopleView = {
    id: new Int32Array(n),
    x: new Float32Array(n),
    y: new Float32Array(n),
    tribe: new Uint16Array(n),
    action: new Uint8Array(n),
    sex: new Uint8Array(n),
    age: new Float32Array(n),
    hunger: new Float32Array(n),
    thirst: new Float32Array(n),
    fatigue: new Float32Array(n),
    cold: new Float32Array(n),
    health: new Float32Array(n),
    names: [],
    tribes: p.tribes.map(({ id, name, color, campX, campY, population }) => ({ id, name, color, campX, campY, population })),
  };
  let k = 0;
  for (let i = 0; i < p.count; i++) {
    if (!p.alive[i]) continue;
    v.id[k] = i;
    v.x[k] = p.x[i];
    v.y[k] = p.y[i];
    v.tribe[k] = p.tribe[i];
    v.action[k] = p.action[i];
    v.sex[k] = p.sex[i];
    v.age[k] = p.age[i];
    v.hunger[k] = p.hunger[i];
    v.thirst[k] = p.thirst[i];
    v.fatigue[k] = p.fatigue[i];
    v.cold[k] = p.cold[i];
    v.health[k] = p.health[i];
    v.names.push(p.names[i]);
    k++;
  }
  return v;
}
