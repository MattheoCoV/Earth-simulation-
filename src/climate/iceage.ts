import { warmth } from '../modern/life';
import type { Simulation } from '../core/simulation';
import { hash } from '../core/hash';
import { DAYS_PER_YEAR } from '../core/time';
import { latitude, type World } from '../world/world';
import { seasonalAmplitude } from './climate';

/**
 * Un âge de glace : pendant une quarantaine d'années, toute la planète se refroidit, puis se réchauffe.
 * Comme sur Terre, les pôles perdent bien plus de degrés que l'équateur : la neige du nord ne fond plus l'été,
 * la banquise descend. Les pays chauds restent un refuge, mais il y pleut un tiers de moins : la forêt recule.
 *
 * C'est une loi du monde, comme les mauvaises années (anomaly.ts) : ce que chaque peuple en fait dépend de lui.
 * Il en vient parfois un tout seul, jamais avant l'an 140 ; on peut aussi l'appeler (society/powers.ts).
 */
export interface IceAge {
  /** Premier jour, et combien d'années de froid entre la descente et le dégel. */
  start: number;
  hold: number;
  /** Ce que perdent les pays tempérés au plus froid, en degrés. */
  depth: number;
  /** Ce que la chronique en a déjà raconté. */
  told: number;
  over: boolean;
  /** Les peuples vivants au début, et ceux qui ont vu geler la mer. */
  folk: number[];
  seen: number[];
}

/** Les années où le froid s'installe, celles où il reste, et celles du dégel. */
const FALL = 10, HOLD = 18, THAW = 10;
const DEPTH = 8;

/** Combien le froid pèse à cette latitude : un peu à l'équateur, beaucoup aux pôles. */
export const coldWeight = (lat: number) => 0.55 + Math.abs(lat) / 90;
/** L'air froid porte moins d'eau : dans les pays chauds, un âge de glace est d'abord un âge sec. */
/** (Et une planète qui chauffe est plus sèche aussi, là où il faisait déjà chaud.) */
export const dryness = (chill: number) => 1 - 0.04 * Math.abs(chill);

const ramp = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
/** Les degrés perdus ce jour-là, sous nos latitudes. */
export function chillAt(ice: IceAge | null, day: number): number {
  if (!ice || ice.over) return 0;
  const y = (day - ice.start) / DAYS_PER_YEAR;
  return ice.depth * Math.min(ramp(y / FALL), 1 - ramp((y - FALL - ice.hold) / THAW));
}
const lasts = (ice: IceAge) => FALL + ice.hold + THAW;

/** À quel point un endroit est pris par la glace en toute saison, 0..1 : la neige qui ne fond plus, la banquise qui reste. */
export function iceShade(world: World, i: number, chill: number): number {
  const lat = latitude(Math.floor(i / world.width), world.height);
  const mean = world.temperature[i] - chill * coldWeight(lat);
  // Sur terre, c'est l'été qui décide ; en mer, la moyenne de l'année.
  const warm = world.elevation[i] < 0 ? mean + 1 : mean + seasonalAmplitude(world, i, Math.abs(lat) / 90) - 4;
  return Math.max(0, Math.min(1, -warm / 5));
}

/** Combien d'années séparent deux âges de glace possibles, et la chance que l'un d'eux arrive. */
const CYCLE = 140, CHANCE = 0.35;
/** Le jour où il en viendrait un tout seul : c'est la planète qui en décide, une fois pour toutes. */
export function comesAlone(seed: number, day: number): boolean {
  const year = Math.floor(day / DAYS_PER_YEAR), turn = Math.floor(year / CYCLE);
  if (!turn || day % DAYS_PER_YEAR >= 7) return false;
  return hash(seed, 406 + turn * 10) < CHANCE && year === turn * CYCLE + Math.floor(hash(seed, 407 + turn * 10) * (CYCLE - FALL - HOLD - THAW));
}

export function startIce(s: Simulation, day: number): void {
  s.ice = { start: day, hold: HOLD, depth: DEPTH, told: 0, over: false, folk: s.people.tribes.filter((t) => t.population > 0).map((t) => t.id), seen: [] };
  s.climate.chillSeas(DEPTH);
}

/** Le dégel vient plus tôt que prévu ; faux s'il a déjà commencé. */
export function hastenThaw(ice: IceAge, day: number): boolean {
  const y = (day - ice.start) / DAYS_PER_YEAR;
  if (y >= FALL + ice.hold) return false;
  if (y >= FALL) ice.hold = y - FALL;
  else {
    // Le froid s'installait encore : il s'arrête là où il en est, et repart.
    ice.depth = chillAt(ice, day);
    ice.start = day - FALL * DAYS_PER_YEAR;
    ice.hold = 0;
  }
  ice.told = Math.max(ice.told, 2);
  return true;
}

/** Ce que l'on remarque, degré après degré. */
const HEAT: [number, string][] = [
  [0.5, 'Un savant compare les carnets de son grand-père aux siens : les hirondelles reviennent huit jours plus tôt. Il écrit que la fumée des usines garde la chaleur comme une vitre. On lui demande si c’est une mauvaise nouvelle.'],
  [1, 'La planète a gagné un degré. Le glacier que l’on montrait aux enfants a reculé d’une heure de marche, et l’on vendange en été.'],
  [1.8, 'Près de deux degrés de plus. Des champs que l’on semait depuis mille ans craquent en juin, la mer entre dans les caves des ports, et ceux qui n’ont jamais eu d’usine sont les premiers à partir.'],
  [2.8, 'Trois degrés, bientôt. On ne dit plus « un été chaud » : on dit « un été ».'],
];
function tellHeat(s: Simulation): void {
  const next = HEAT[s.people.heatTold];
  if (!next || warmth(s.people) < next[0]) return;
  s.people.heatTold++;
  s.chronicle.add(s.tick, next[1], -1);
}

const plural = (n: number, one: string, more: string) => (n > 1 ? `${n} ${more}` : one);

/** Une fois par semaine, avant le climat : combien fait-il froid, et qu'en raconte-t-on ? */
export function weeklyIce(s: Simulation, day: number): void {
  if ((!s.ice || s.ice.over) && comesAlone(s.seed, day)) startIce(s, day);
  const ice = s.ice;
  // La fumée des usines fait le contraire d'un âge de glace (voir modern/life.ts) : moins de chill que rien, c'est une planète qui chauffe.
  s.climate.chill = chillAt(ice, day) - warmth(s.people);
  tellHeat(s);
  if (!ice || ice.over) return;
  const y = (day - ice.start) / DAYS_PER_YEAR, tell = (text: string, tribe = -1) => s.chronicle.add(s.tick, text, tribe);
  const alive = s.people.tribes.filter((t) => t.population > 0);
  if (ice.told < 1 && y >= 1.5) {
    ice.told = 1;
    tell('Deux étés de suite, la neige du nord n’a pas fondu. Les oies sont parties plus tôt, et elles ne sont pas toutes revenues : un âge de glace commence.');
  } else if (ice.told < 2 && y >= FALL) {
    ice.told = 2;
    tell('C’est le cœur de l’âge de glace. Les forêts du nord ne sont plus que de l’herbe rase et du vent, et la mer porte des gens debout.');
  } else if (ice.told < 3 && y >= FALL + ice.hold + 1.5) {
    ice.told = 3;
    tell('Une nuit, un bruit de tonnerre vient du nord, sans un nuage : la glace craque. L’âge de glace touche à sa fin.');
  } else if (y >= lasts(ice)) {
    ice.over = true;
    s.climate.chill = -warmth(s.people);
    const kept = alive.filter((t) => ice.folk.includes(t.id)).length, lost = ice.folk.length - kept;
    tell(`L’âge de glace est fini, après ${Math.round(y)} ans. ${kept ? `${plural(kept, 'Un peuple l’a traversé', 'peuples l’ont traversé')}` : 'Aucun de ceux qui l’ont vu venir n’est encore là'}${lost && kept ? `, ${plural(lost, 'un autre n’en a pas vu la fin', 'autres n’en ont pas vu la fin')}` : ''}.`);
  }
  // La mer gèle devant ceux qui vivent à son bord.
  if (s.climate.chill < 2 || ice.seen.length >= 4) return;
  const { width: W, height: H, elevation } = s.world;
  for (const t of alive) {
    if (ice.seen.includes(t.id)) continue;
    let sea = 0, frozen = 0;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const yy = Math.floor(t.campY) + dy, i = yy * W + ((Math.floor(t.campX) + dx + W) % W);
        if (yy < 0 || yy >= H || elevation[i] >= 0) continue;
        sea++;
        if (s.climate.seaIce[i] > 0.6) frozen++;
      }
    if (sea < 3 || frozen < sea * 0.7) continue;
    ice.seen.push(t.id);
    tell(`La mer a gelé devant la tribu ${t.name}. Les enfants marchent dessus, et les vieux leur crient de revenir.`, t.id);
    break;
  }
}
