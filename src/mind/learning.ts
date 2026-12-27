import { eraSeen } from '../modern/state';
import { Action, CAMP_RADIUS, FireFirst, NEAR, dist, type People, type Tribe } from '../agents/people';
import { atHome } from '../society/country';
import type { Climate } from '../climate/climate';
import type { Fire } from '../climate/fire';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { describeTraits } from './personality';
import { GUILD, INVENTION_IDS } from './invention-ids';
import type { World } from '../world/world';
import { ELDER } from '../society/lifespan';
import { TICKS_PER_DAY } from '../core/time';
import { worthTelling } from '../events/news';
import { coldHearth } from '../events/telling';

/**
 * Ce que chacun sait du feu, appris par l'expérience, l'observation ou les récits.
 * Chaque savoir est une conviction de 0 (rien) à 1 (certain). Rien n'est donné au départ :
 * les habitants découvrent eux-mêmes ce que le feu fait et ce qu'on peut en faire.
 *
 * - warm  : « le feu réchauffe » (on l'apprend en ayant chaud près des flammes ou des braises)
 * - food  : « ce que le feu a touché se mange bien » (bêtes tuées par le feu, nourriture cuite)
 * - burn  : « le feu brûle » (on l'apprend en se brûlant)
 * - carry : « une branche enflammée continue de brûler, on peut l'emporter »
 * - feed  : « le feu mange le bois » (si on lui en donne, il reprend)
 * - make  : « en frottant du bois très fort, on fait naître le feu »
 */
const BASE_SKILLS = ['warm', 'food', 'burn', 'carry', 'feed', 'make', 'knap', 'wear', 'build', 'dry', 'sow', 'herd', 'heal'] as const;
/** Les savoirs du feu et des premiers gestes, puis les petites découvertes de la préhistoire (inventions.ts). */
export const SKILLS = [...BASE_SKILLS, ...INVENTION_IDS] as const;
export type Skill = (typeof SKILLS)[number];

/** Seuil à partir duquel on dit que quelqu'un « sait ». */
export const KNOWS = 0.3;

/** Ce que vaut le feu aux yeux de quelqu'un : utile (chaud, nourriture) moins la peur de se brûler. */
export function fireValue(p: People, i: number): number {
  const v = 0.6 * p.kWarm[i] + 0.5 * p.kFood[i] - 0.4 * p.kBurn[i] * (0.5 + p.caution[i]);
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function skill(p: People, s: Skill): Float32Array {
  switch (s) {
    case 'warm':
      return p.kWarm;
    case 'food':
      return p.kFood;
    case 'burn':
      return p.kBurn;
    case 'carry':
      return p.kCarry;
    case 'feed':
      return p.kFeed;
    case 'make':
      return p.kMake;
    case 'knap':
      return p.kKnap;
    case 'wear':
      return p.kWear;
    case 'build':
      return p.kBuild;
    case 'dry':
      return p.kDry;
    case 'sow':
      return p.kSow;
    case 'herd':
      return p.kHerd;
    case 'heal':
      return p.kHeal;
    default:
      return p.know[s];
  }
}

/** Tous les tableaux de savoirs, dans l'ordre de SKILLS (gardés en mémoire : on les parcourt des milliers de fois par jour). */
let tables: { of: Float32Array; all: Float32Array[]; told: Float32Array[]; inventions: Float32Array[] } | null = null;
export function skillTables(p: People) {
  // Quand la population grandit, les tableaux sont remplacés : on les relit.
  if (tables?.of !== p.kWarm)
    tables = {
      of: p.kWarm,
      all: SKILLS.map((s) => skill(p, s)),
      told: SKILLS.filter((s) => !GUILD.has(s)).map((s) => skill(p, s)),
      inventions: INVENTION_IDS.map((s) => p.know[s]),
    };
  return tables;
}

/** Ce qu'on dit de quelqu'un qui a trouvé seul un savoir que personne dans sa tribu n'avait. */
const DEED: Partial<Record<Skill, string>> = {
  carry: 'a su porter le feu',
  feed: 'a su nourrir le feu',
  make: 'a fait naître le feu',
  knap: 'a taillé la première pierre',
  wear: 'a cousu les premiers vêtements',
  build: 'a bâti le premier abri',
  dry: 'a séché la première viande',
  sow: 'a semé les premières graines',
  herd: 'a apprivoisé les premières bêtes',
};

/** Apprendre par sa propre expérience. Trouver seul ce que personne ne savait vaut du prestige. */
export function learn(p: People, i: number, s: Skill, amount: number): void {
  const k = skill(p, s);
  const before = k[i];
  k[i] = Math.min(1, k[i] + amount);
  if (before < KNOWS && k[i] >= KNOWS && DEED[s]) {
    const alone = !(p.members[p.tribe[i]] ?? []).some((j) => j !== i && p.alive[j] && k[j] >= KNOWS);
    p.prestige[i] += alone ? 0.4 : 0.05;
    if (alone) p.fame[i] = DEED[s]!;
  }
}

/** Ceux qui peuvent voir travailler quelqu'un, dans une ville. */
const QUARTER = 160;

/**
 * Imitation : ceux qui sont tout près voient ce que fait i et peuvent l'apprendre.
 * `lessons` : plusieurs fois le même geste d'un coup.
 * Les sociables observent mieux, les enfants apprennent beaucoup en regardant, et les anciens prennent le temps de montrer.
 */
export function teach(p: People, i: number, s: Skill, rng: Rng, lessons = 1): number {
  const k = skill(p, s);
  const gain = lessons === 1 ? 0.35 : 1 - 0.65 ** lessons;
  const own = k[i];
  let learners = 0;
  // Dans une ville, on ne montre pas son geste à mille personnes : seulement au quartier.
  const all = p.members[p.tribe[i]] ?? [], seen = all.length > 2 * QUARTER ? QUARTER : all.length;
  const from = seen < all.length ? rng.int(all.length) : 0;
  for (let q = 0; q < seen; q++) {
    const j = all[(from + q) % all.length];
    // Les tout-petits regardent, mais ne retiennent pas encore les gestes.
    if (k[j] >= own || j === i || !p.alive[j] || p.age[j] < 4) continue;
    if (Math.abs(p.x[j] - p.x[i]) > NEAR || Math.abs(p.y[j] - p.y[i]) > NEAR) continue;
    const attention = 0.2 + 0.35 * p.sociability[j] + 0.2 * p.curiosity[j] + (p.age[j] < 14 ? 0.3 : 0) + (p.age[i] >= ELDER ? 0.2 : 0);
    if (!rng.chance(attention)) continue;
    k[j] += (own - k[j]) * gain;
    learners++;
  }
  return learners;
}

/** Le soir, autour du camp, on raconte ce qu'on sait du feu (moins efficace que de le voir faire). */
export const QUARTERS = 4;
/** `part` : on ne parle que d'un sujet sur quatre (lequel, de 0 à 3), quatre fois mieux ; -1 : de tout. */
export function tellStories(p: People, i: number, j: number, eloquence = 1, part = -1): void {
  if (p.age[j] < 4) return;
  // Un ancien a tout vu, et on l'écoute jusqu'au bout.
  if (p.age[i] >= ELDER) eloquence *= 1.5;
  const { told } = skillTables(p), gain = 0.08 * (0.5 + p.sociability[i]) * eloquence * (part < 0 ? 1 : QUARTERS);
  for (let n = Math.max(0, part); n < told.length; n += part < 0 ? 1 : QUARTERS) {
    const k = told[n], gap = k[i] - k[j];
    if (gap > 0.1) k[j] += gap * Math.min(0.9, gain);
  }
}

const CUSTOMS = new Set<string>(['burial', 'music', 'ochre', 'jewel', 'count']);
const FADE = INVENTION_IDS.map((s) => (CUSTOMS.has(s) ? 0.00004 : 0.0001));

/** Oubli : ce qu'on ne pratique pas s'efface peu à peu (une fois par jour). */
export function forget(p: People, i: number): void {
  // Environ 3 à 5 % par an, car on n'oublie guère un geste appris jeune : un savoir se perd surtout quand ceux qui le portent meurent sans l'avoir transmis.
  p.kCarry[i] = Math.max(0, p.kCarry[i] - 0.00015);
  p.kFeed[i] = Math.max(0, p.kFeed[i] - 0.00015);
  p.kMake[i] = Math.max(0, p.kMake[i] - 0.00008);
  p.kKnap[i] = Math.max(0, p.kKnap[i] - 0.0001);
  p.kWear[i] = Math.max(0, p.kWear[i] - 0.0001);
  p.kBuild[i] = Math.max(0, p.kBuild[i] - 0.0001);
  p.kDry[i] = Math.max(0, p.kDry[i] - 0.0001);
  p.kSow[i] = Math.max(0, p.kSow[i] - 0.00008);
  p.kHerd[i] = Math.max(0, p.kHerd[i] - 0.00008);
  p.kHeal[i] = Math.max(0, p.kHeal[i] - 0.00008);
  p.kWarm[i] = Math.max(0, p.kWarm[i] - 0.00008);
  p.kFood[i] = Math.max(0, p.kFood[i] - 0.00008);
  p.kBurn[i] = Math.max(0, p.kBurn[i] - 0.0001);
  const known = skillTables(p).inventions;
  for (let s = 0; s < known.length; s++) {
    // Les coutumes (tombes, chants, peintures, parures, calendrier) s'oublient bien moins que les gestes.
    if (known[s][i] > 0) known[s][i] = Math.max(0, known[s][i] - FADE[s]);
  }
}

/** Le feu de camp : il consomme son bois heure après heure, et la pluie le noie. */
export function updateCampFire(tribe: Tribe, climate: Climate, campTile: number): void {
  if (tribe.campFire <= 0) return;
  // Un bon lit de braises couve longtemps : quatre jours environ sans bois.
  tribe.campFire -= 0.01 + climate.rain[campTile] * 0.03 * (1 - 0.8 * tribe.shelter); // un abri protège le feu de la pluie
  if (tribe.campFire <= 0) tribe.campFire = 0;
}

/** Chaleur du feu pour quelqu'un qui est au camp, ou dans sa ferme : on y a porté des braises du village (0..1). */
export function campHeat(p: People, i: number, tribe: Tribe, W: number): number {
  if (tribe.campFire <= 0) return 0;
  return atHome(p, i, tribe, W) ? Math.min(1, 0.4 + tribe.campFire * 0.5) : 0;
}

function who(p: People, i: number): string {
  const trait = describeTraits(p.traitsOf(i), p.sex[i] === 1)[0];
  return trait ? `${p.names[i]} (${trait})` : p.names[i];
}

/** Les gestes autour du feu. Renvoie true si l'action a été traitée. */
export function performFireAction(
  p: People,
  i: number,
  act: Action,
  tribe: Tribe,
  world: World,
  fire: Fire,
  rng: Rng,
  tile: number,
  chronicle: Chronicle,
  tick: number,
  walk: () => void,
): boolean {
  const W = world.width;
  // Du bois mort à ramasser : beaucoup en forêt, un peu partout ailleurs sauf dans les déserts.
  const wood = Math.min(1, world.wood[tile] / 255 + 0.12);
  switch (act) {
    case Action.TakeFire: {
      const hot = fire.ember[tile] > 0.05 || fire.flame[tile] > 0 || fire.heatAt(tile) > 0.3;
      if (!hot) {
        walk();
        return true;
      }
      if (rng.chance(0.35)) {
        // Sans savoir-faire, on se brûle souvent les doigts.
        if (p.kCarry[i] < KNOWS && rng.chance(0.35)) {
          p.health[i] = Math.max(0.05, p.health[i] - 0.05);
          learn(p, i, 'burn', 0.15);
          return true;
        }
        p.torch[i] = 1;
        learn(p, i, 'carry', 0.4);
        teach(p, i, 'carry', rng);
      }
      return true;
    }
    case Action.CarryFire: {
      const atCamp = dist(p.x[i], p.y[i], tribe.campX, tribe.campY, W) < CAMP_RADIUS * 0.6;
      if (!atCamp) {
        // La flamme baisse en route : qui y ajoute une branche sèche la voit reprendre. C'est ainsi qu'on apprend à la nourrir.
        if (p.kFeed[i] < KNOWS && p.torch[i] < 0.6 && rng.chance(0.06 * wood * (0.4 + p.curiosity[i]))) {
          p.torch[i] = 1;
          learn(p, i, 'feed', 0.5);
          teach(p, i, 'feed', rng);
        }
        walk();
        return true;
      }
      // Arrivé au camp : la branche allume le feu de la tribu.
      const had = tribe.campFire > 0;
      tribe.campFire = Math.min(1, Math.max(tribe.campFire, 0.3 + 0.5 * p.torch[i]));
      p.torch[i] = 0;
      learn(p, i, 'carry', 0.2);
      teach(p, i, 'carry', rng);
      if (!had && !(tribe.fireFirsts & FireFirst.Carried)) {
        tribe.fireFirsts |= FireFirst.Carried;
        chronicle.add(tick, `${who(p, i)} rapporte une branche enflammée au camp : la tribu ${tribe.name} a maintenant un feu à elle.`, tribe.id);
      }
      return true;
    }
    case Action.FeedFire: {
      if (tribe.campFire <= 0) return true;
      if (rng.chance(wood * 1.3)) {
        tribe.campFire = Math.min(1, tribe.campFire + 0.3);
        tribe.wood = Math.max(0, tribe.wood - 0.1);
        const first = p.kFeed[i] < KNOWS;
        learn(p, i, 'feed', first ? 0.5 : 0.08);
        teach(p, i, 'feed', rng);
        if (first && !(tribe.fireFirsts & FireFirst.Fed)) {
          tribe.fireFirsts |= FireFirst.Fed;
          chronicle.add(tick, `${who(p, i)} jette du bois dans le feu mourant, qui reprend : la tribu ${tribe.name} apprend à entretenir le feu.`, tribe.id);
        }
      }
      return true;
    }
    case Action.MakeFire: {
      if (tribe.campFire > 0) return true;
      const knows = p.kMake[i] >= KNOWS;
      // Le savoir-faire rend la réussite fréquente ; sans lui, c'est une découverte très rare.
      const chance = knows ? 0.12 * p.kMake[i] * wood : 0.0007 * p.curiosity[i] * wood * (0.5 + p.drive[i]);
      if (rng.chance(chance)) {
        tribe.campFire = 0.5;
        learn(p, i, 'make', knows ? 0.08 : 1);
        teach(p, i, 'make', rng);
        if (!knows && !(tribe.fireFirsts & FireFirst.Made)) {
          tribe.fireFirsts |= FireFirst.Made;
          chronicle.add(tick, `${who(p, i)} frotte deux bois l'un contre l'autre et fait jaillir une flamme ! La tribu ${tribe.name} sait désormais allumer un feu.`, tribe.id);
        }
      }
      return true;
    }
  }
  return false;
}

/**
 * Une fois par jour : la braise portée s'éteint si on ne la ravive pas, on oublie un peu,
 * et la chronique note quand un savoir disparaît d'une tribu.
 */
export function dailyFire(p: People, chronicle: Chronicle, tick: number): void {
  for (const tribe of p.tribes) {
    if (tribe.population <= 0) continue;
    if (tribe.campFire > 0) {
      tribe.fireDays++;
      if (tribe.fireDays === 30 && !(tribe.fireFirsts & FireFirst.Kept)) {
        tribe.fireFirsts |= FireFirst.Kept;
        chronicle.add(tick, `Le feu brûle depuis un mois au camp de la tribu ${tribe.name} : on se relaie pour l'entretenir.`, tribe.id);
      }
    } else {
      // On ne le raconte que si c'est grave : personne ne sait le rallumer. (Si tout le camp vient de brûler, on le sait déjà.)
      if (tribe.fireDays >= 30 && !(tribe.fireFirsts & FireFirst.Made) && !eraSeen(tribe) && tick - tribe.lastBurn > 60 * TICKS_PER_DAY && worthTelling(p, tribe))
        chronicle.add(tick, coldHearth(p, tribe, tribe.fireDays), tribe.id);
      tribe.fireDays = 0;
    }
    const members = p.members[tribe.id] ?? [];
    let feed = 0, make = 0;
    for (const i of members) {
      forget(p, i);
      if (p.kFeed[i] >= KNOWS) feed++;
      if (p.kMake[i] >= KNOWS) make++;
    }
    if (tribe.fireFirsts & FireFirst.Fed && feed === 0 && tribe.campFire <= 0 && !eraSeen(tribe)) {
      tribe.fireFirsts &= ~(FireFirst.Fed | FireFirst.Carried | FireFirst.Kept);
      chronicle.add(tick, `Plus personne dans la tribu ${tribe.name} ne sait entretenir le feu : ce savoir est perdu.`, tribe.id);
    }
    if (tribe.fireFirsts & FireFirst.Made && make === 0 && !eraSeen(tribe)) {
      tribe.fireFirsts &= ~FireFirst.Made;
      chronicle.add(tick, `Le secret pour allumer le feu s'est perdu dans la tribu ${tribe.name}.`, tribe.id);
    }
  }
}

/** Une ligne lisible : ce que sait quelqu'un du feu. */
export function knowledgeLine(p: People, i: number, more: string[] = []): string {
  const parts: string[] = [];
  if (p.kMake[i] >= KNOWS) parts.push('allumer un feu');
  if (p.kFeed[i] >= KNOWS) parts.push('entretenir le feu');
  if (p.kCarry[i] >= KNOWS) parts.push('transporter le feu');
  if (p.kKnap[i] >= KNOWS) parts.push('tailler la pierre');
  if (p.kWear[i] >= KNOWS) parts.push('se vêtir de peaux');
  if (p.kBuild[i] >= KNOWS) parts.push('bâtir un abri');
  if (p.kDry[i] >= KNOWS) parts.push('faire sécher la viande');
  if (p.kSow[i] >= KNOWS) parts.push('semer');
  if (p.kHerd[i] >= KNOWS) parts.push('garder des bêtes');
  if (p.kHeal[i] >= KNOWS) parts.push('soigner avec les plantes');
  parts.push(...more);
  const beliefs: string[] = [];
  if (p.kWarm[i] >= KNOWS) beliefs.push('le feu réchauffe');
  if (p.kFood[i] >= KNOWS) beliefs.push('la viande cuite est bonne');
  if (p.kBurn[i] >= KNOWS) beliefs.push('le feu brûle');
  const out: string[] = [];
  if (parts.length) out.push(`sait ${parts.join(', ')}`);
  if (p.tool[i] > 0.05) out.push('porte un outil en pierre');
  if (p.clothes[i] > 0.05) out.push('vêtu de peaux');
  if (beliefs.length) out.push(`a appris que ${beliefs.join(', ')}`);
  return out.join(' · ');
}
