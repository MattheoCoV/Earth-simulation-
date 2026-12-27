import { noteDeed } from './annals';
import { RATION } from './ration';
import { boost, corpsFought, picked, valour } from './genius';
import { firepower, haste, parkOf, spendShells, steamed, uniformOf, winters, NO_PARK, type Park, type Uniform } from '../modern/army';
import { quayOf, seaward } from '../modern/outport';
import { bygone, openTown, over, shutIn } from '../modern/state';
import { REACH } from '../modern/worldwide';
import { bombard, digs } from '../modern/warfare';
import { wreck } from '../modern/yards';
import { Action, dist, leaderOf, tileAt, type People, type Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import { stout } from './upgrades';
import { wreckShops } from './workshops';
import { localHour } from '../climate/sun';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { learn, KNOWS } from '../mind/learning';
import { Biome } from '../world/biomes';
import { landPath } from '../world/paths';
import { roadThrough } from '../world/network';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { allied, atWar, avgHunger, balance, covet, remember } from './diplomacy';
import { stirring } from './epics';
import { forgeHeat, loaded, powder, steel } from '../veins/effects';
import { tellOnce } from '../veins/state';
import { addKit, boltShare, dropKit, guardOf, kitPower, kitWords, noKit, takeKit, TEAM, shooters, volley, type Kit } from './arms';
import { metalOf, smelt } from './ores';
import { adopt, gain } from './pacts';
import { enslave, firstCaptives, isCaptive, keepWounded, release, takeCaptives } from './bondage';
import { type GoodsState, GOODS, GOOD_LIST, enjoys, plunder, unload } from './goods';
import { ravage, watchRoads } from './country';
import { stoppedAtRiver } from './bridges';
import { opensGate, putBack } from './factions';
import { burnLair, heldAtSea, meetAtSea, navalBattles, sinkShips } from './piracy';
import { itsLeader, shake, will } from './polity';
import { faced, standingAs } from './figures';
import { honor } from './prestige';
import { canRule, conquers, conquestFor, followers, netOf, roadBetween, submit } from './realm';
import { goesBySea, sails, rigOf } from './seafaring';
import { lootArt } from './patrons';
import { banish, holyTruce, takeRelic } from './cloister';
import { hasWork } from './works';
import { STEPS, burnBooks, knowsArt } from './scholars';
import { Job } from './trades';
import { inHunt } from './court';
import { isOutlaw } from './outlaws';
import { sailing } from './daughters';
import { crossing } from '../borders/road';
import { isApart } from './roamers';
import { SERVICE_DUE, holdsOut, keepWorth, mounted, paysToStay, sackCastle, takeKnights } from './castles';
import { cutAqueduct, pipedWater } from './water';
import { anew, troops } from '../events/news';

/**
 * Le fer, les chevaux et les armées.
 *
 * Lois du monde :
 * - une arme de métal sort d'une forge. Le bronze demande de l'étain, qui ne vient que des montagnes ou des routes ;
 *   le minerai de fer se trouve presque partout. Le fer ne rend pas plus fort que le bronze, il arme plus de monde ;
 * - les chevaux vivent dans les prairies. On les y prend, on les échange, on les vole ;
 * - une armée, ce sont des gens qui marchent : elle va au pas, mange ce qu'elle porte et ce qu'elle trouve,
 *   ne part ni l'hiver ni avant la moisson, et laisse des champs et des portes moins gardés derrière elle ;
 * - on se bat en ligne tant que chacun tient ; la peur gagne avec les pertes, et le camp qui rompt a perdu ;
 * - un rempart vaut une armée. Devant lui il faut attendre la faim, ou monter à l'assaut ; mais ceux qui
 *   attendent dehors ont faim aussi, et la fièvre aime les camps.
 *
 * Une bande de chasseurs ne fait pas de campagne : elle fait un raid (voir diplomacy.ts).
 */

export type ArmyState = 'marche' | 'attente' | 'siège' | 'bataille' | 'garnison' | 'retour';

interface Step {
  x: number;
  y: number;
  /** Distance depuis le départ, et si ce bout de chemin (celui qui mène ici) se fait en bateau. */
  at: number;
  sea: boolean;
  /** Ou en avion (on n'y voit pas plus les gens que sur un navire : `sea` est vrai aussi). */
  air?: boolean;
}

export interface Army {
  id: number;
  tribe: number;
  /** Contre qui elle se bat ; la tribu devant laquelle elle marche (pour une armée de secours, celle qu'elle aide). */
  enemy: number;
  target: number;
  aid: boolean;
  /** L'armée qu'elle rejoint (elle-même si elle mène la campagne). */
  lead: number;
  men: number[];
  size: number;
  captain: number;
  armed: number;
  mounted: number;
  /** Lances, arcs, boucliers, chars… qu'elle a emportés (voir arms.ts). */
  kit: Kit;
  path: Step[];
  gone: number;
  x: number;
  y: number;
  /** D'où elle fait face au village (angle vu du camp). */
  side: number;
  state: ArmyState;
  since: number;
  food: number;
  loot: { grain: number; herd: number; horses: number; arms: number; kit: Kit; silver?: number; goods?: GoodsState['goods'] };
  /** Ceux qu'elle ramène de force (voir bondage.ts). */
  captives: number[];
  /** Pas de nouvel assaut avant ce tick. */
  patience: number;
  /** Quand elle a perdu une bataille et pris la fuite (-1 : jamais). */
  routed: number;
  /** On est déjà venu à sa rencontre sur l'eau. */
  metAtSea?: boolean;
  /** Elle est partie en avion. */
  air?: boolean;
  /** Elle cherche un gué jusqu'à cette heure ; les ponts qu'elle a déjà passés (voir bridges.ts). */
  wading?: number;
  passed?: number[];
  /** La tour qui l'a vue la première, celle qui l'arrête, et celles qu'elle a déjà passées (voir borders/road.ts). */
  seen?: number;
  stall?: { post: number; until: number; since: number };
  barred?: number[];
  /** Un vassal venu servir son suzerain : le jour où il est parti de chez lui (voir castles.ts). */
  called?: number;
  /** Le jour où son trébuchet a été monté, devant le rempart. */
  engine?: number;
  /** Combien de canons tirent avec lui, ou à sa place. */
  guns?: number;
}

export interface Battle {
  id: number;
  kind: 'plaine' | 'assaut' | 'secours' | 'mer';
  x: number;
  y: number;
  /** Direction des assaillants vers les défenseurs. */
  dx: number;
  dy: number;
  /** Tribus face à face (celle qui a pris l'initiative, l'autre), et les armées de chaque camp. */
  a: number;
  b: number;
  sideA: number[];
  sideB: number[];
  start: number;
  /** Tick de la fin (-1 : on se bat encore). */
  end: number;
  won: boolean;
  startA: number;
  startB: number;
  deadA: number;
  deadB: number;
  /** La file où chacun se tient, et de combien la ligne a avancé (vers les défenseurs) ou reculé. */
  file: Map<number, number>;
  push: number;
  /** Les armes ramassées sur le terrain, en mots. */
  gathered: string;
}

export function freshWar() {
  return {
    /** Armes de métal et chevaux dressés que possède la tribu (ceux partis avec une armée n'y sont plus). */
    arms: 0,
    horses: 0,
    /** L'armée qui l'assiège (-1 : aucune). */
    besieged: -1,
    /** Ce que la chronique a déjà raconté. */
    warTold: 0,
  };
}

const TOLD_HORSES = 1;
const TOLD_IRON = 2;
const TOLD_BOLT = 4;
const TOLD_CANNON = 8;
const TOLD_SHOT = 16;
const TOLD_TRENCH = 32;
/** Il faut du bois, une douzaine de bras et plus d'une semaine pour monter un trébuchet sur place. */
const ENGINE_DAYS = 9;
const ENGINE_CREW = 10;

/** Une campagne au plus par an ; il faut assez de monde pour que ce soit une armée. */
const CAMPAIGN_REST = 360 * TICKS_PER_DAY;
/** Vers 690, la loi du roi Ine appelle « voleurs » jusqu'à sept hommes, « bande » jusqu'à trente-cinq, et « armée » au-delà. */
const MIN_ARMY = 7;
/** Part des hommes valides que l'on envoie : les autres gardent le village. */
const SHARE = 0.75;
/** Pas d'une colonne (cases par heure de jour), et des navires (jour et nuit). */
const PACE = 0.04;
const PACE_SAIL = 0.1;
/** Une coque qui remonte au vent ne l'attend plus. */
const PACE_CARAVEL = 0.14;
const PACE_PADDLE = 0.06;
const PACE_STEAM = 0.2;
const shipPace = (t: Tribe) => (steamed(t) ? PACE_STEAM : t.found.includes('caravel') ? PACE_CARAVEL : t.found.includes('sail') ? PACE_SAIL : PACE_PADDLE);
const DAWN = 6;
const DUSK = 20;
/** Jours de siège que l'on prévoit. */
const SIEGE_DAYS = 45;
/** Où une armée s'arrête devant un village, où elle plante son camp de siège, où l'on se bat. */
const RALLY = 1;
const SIEGE_CAMP = 0.74;
/** Les assiégeants campent hors de portée du rempart, si grand que soit le village. */
const siegeCamp = (B: Tribe) => Math.max(SIEGE_CAMP, B.reach + 0.34);
const FIELD = 0.56;
/** On se range en ligne quelques heures avant de se battre, sur dix files au plus. */
const FORM = 4;
const FILES = 10;
/** Ce qu'un soldat parcourt au plus en une heure pour rejoindre sa place ; heures pendant lesquelles des vaincus courent. */
const STRIDE = 0.16;
const ROUT = 5;
/** Une bataille reste sur la carte un an. */
const BATTLE_MEMORY = 360 * TICKS_PER_DAY;

// --- Ce qu'il faut pour se battre ---

/** Le meilleur métal que ses forges savent travailler. */
export { metalOf } from './ores';

const EDGE = { '': 0, copper: 0.15, bronze: 0.45, iron: 0.5 };

/** Ce qu'une armée de n personnes gagne à être armée de métal et montée. */
export const equipment = (t: Tribe, n: number, arms = t.arms, horses = t.horses) => (n <= 0 ? 1 : uniformOf(t) ? 1.5 * (1 + 0.2 * Math.min(1, horses / n)) : (1 + EDGE[metalOf(t)] * Math.min(1, arms / n)) * (1 + 0.5 * Math.min(1, horses / n)));

/** Partie loin des siens avec une armée. */
export const away = (p: People, i: number) => p.army[i] >= 0 && p.armies.some((a) => a.id === p.army[i] && a.state !== 'garnison');

/** Ce que vaut une personne au combat, sans ses armes de métal : son âge et ses forces, son audace, son entraînement. */
export function fighter(p: People, i: number): number {
  const trained = p.job[i] === Job.Knight ? 3 : p.job[i] === Job.Soldier ? 2.4 : p.job[i] === Job.Guard ? 2 : 1;
  return trained * (p.sex[i] ? 1 : 0.6) * (1 + 0.5 * Math.min(1, p.tool[i] * 2)) * (0.6 + 0.6 * (1 - p.caution[i]));
}

/** Assez d'armes pour ceux qui se battent ? */
export const needsArms = (t: Tribe) => !uniformOf(t) && t.arms < 0.35 * t.population;

/** Ce qu'une heure de forge donne, en armes. */
const FORGED = 0.012;

/** Une heure de forge : des armes, si l'on a le métal ; sinon l'heure passe à en chercher. Sans étain, un artisan du bronze ne coule presque rien. */
export function forgeArms(t: Tribe): void {
  if (needsArms(t) && smelt(t, FORGED)) t.arms += FORGED * forgeHeat(t);
}

/** Part de prairie autour du camp (0..1) : là où vivent les chevaux sauvages, et de quoi nourrir les siens. */
const meadows = new WeakMap<World, Map<number, number>>();
export function meadow(world: World, x: number, y: number): number {
  let known = meadows.get(world);
  if (!known) meadows.set(world, (known = new Map()));
  const at = tileAt(world, x, y);
  const done = known.get(at);
  if (done !== undefined) return done;
  const W = world.width, cx = at % W, cy = (at / W) | 0;
  let grass = 0, n = 0;
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      if (cy + dy < 0 || cy + dy >= world.height || dx * dx + dy * dy > 10) continue;
      const b = world.biome[(cy + dy) * W + ((cx + dx + W) % W)];
      n++;
      grass += b === Biome.Grassland ? 1 : b === Biome.Shrubland || b === Biome.Tundra ? 0.25 : 0;
    }
  known.set(at, grass / n);
  return grass / n;
}

/** Assez de chevaux pour envoyer des messagers : tout est plus près. */
export const rides = (t: Tribe) => t.horses >= 4;

export const armyOf = (p: People, t: Tribe): Army | undefined => p.armies.find((a) => a.tribe === t.id && a.state !== 'garnison');
const garrisonOf = (p: People, t: Tribe): Army | undefined => p.armies.find((a) => a.tribe === t.id && a.state === 'garnison');

const list = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`);
const homeOf = (t: Tribe) => t.city || `le village de la tribu ${t.name}`;
const ofHome = (t: Tribe) => (t.city ? `de ${t.city}` : `du village de la tribu ${t.name}`);
const fit = (p: People, i: number) => p.alive[i] === 1 && p.health[i] > 0.3;

// --- Une fois par jour : armes, chevaux, départs en campagne ---

export function dailyWar(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  const alive = p.tribes.filter((t) => t.population > 0);
  for (const t of alive) {
    t.arms *= 0.9995;
    dailyHorses(t, world, rng, chronicle, tick);
    if (metalOf(t) === 'iron' && !(t.warTold & TOLD_IRON) && t.arms >= 10 && !bygone(t)) {
      t.warTold |= TOLD_IRON;
      chronicle.add(tick, anew(p, 'fer', [
        `Il y a du minerai de fer au bord de chaque marais : la tribu ${t.name} n'attend plus l'étain de personne pour armer les siens.`,
        `Une épée de bronze coûtait un voyage, deux marchands et leurs mensonges. Celle-ci vient du marais d'à côté : la tribu ${t.name} se bat maintenant avec du fer.`,
        `Le fer est laid, il rouille, et il y en a partout. Chez la tribu ${t.name}, même les cadets ont une lance avec une vraie pointe.`,
      ]), t.id);
    }
  }
  for (const A of alive) if (A.atWar.length) maybeCampaign(p, A, world, climate, rng, chronicle, tick);
  p.battles = p.battles.filter((b) => b.end < 0 || tick - b.end < BATTLE_MEMORY);
}

/** Les chevaux font des petits là où il y a de l'herbe ; sans personne pour les dresser, ils retournent à la prairie. */
function dailyHorses(t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!t.found.includes('horse')) {
    if (t.horses > 0 && (t.horses *= 0.98) < 1) t.horses = 0;
    return;
  }
  const grass = meadow(world, t.campX, t.campY);
  const cap = isVillage(t) ? Math.min(0.5 * t.population, 3 + 45 * grass + 0.06 * t.population) : 0.4 * t.population * grass;
  if (t.horses < 2 && grass > 0.15 && rng.chance(0.01)) t.horses += 2;
  if (t.horses >= 1) t.horses = t.horses < cap ? Math.min(cap, t.horses * 1.0014) : t.horses * 0.997;
  // Là où l'herbe manque, il faut les nourrir au grain.
  if (grass < 0.3) t.grain = Math.max(0, t.grain - 0.03 * t.horses);
  if (t.horses >= 12 && !(t.warTold & TOLD_HORSES)) {
    t.warTold |= TOLD_HORSES;
    chronicle.add(tick, `La tribu ${t.name} a maintenant une douzaine de chevaux dressés : ses messagers font en un jour ce qui en demandait trois.`, t.id);
  }
}

/** Entre villages, une guerre se fait avec une armée. */
export const campaigns = (A: Tribe, B: Tribe) => isVillage(A) && isVillage(B) && A.population >= 35;

/** En guerre, avec des vivres, à la belle saison et la moisson rentrée : un chef qui ose, ou qui envie, lève une armée. */
function maybeCampaign(p: People, A: Tribe, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (tick - A.lastRaid < CAMPAIGN_REST || A.besieged >= 0 || armyOf(p, A) || garrisonOf(p, A)) return;
  const chief = leaderOf(p, A);
  if (chief < 0 || (!winters(A) && (climate.temperature[tileAt(world, A.campX, A.campY)] < 7 || (A.field > 0 && A.crop > 0.6)))) return;
  const bold = 1 - will(p, A).caution, hunger = avgHunger(p, A);
  for (const id of A.atWar) {
    const B = p.tribes[id];
    // On suit son suzerain à la guerre, on ne la mène pas à sa place.
    if (B.population <= 0 || !campaigns(A, B) || (A.overlord >= 0 && atWar(p.tribes[A.overlord], B))) continue;
    // Qui vient de prendre une couronne garde ses gens pour celui qui viendra la reprendre.
    if (A.design?.kind === 'couronne' && A.design.war >= 0 && A.design.of !== id && atWar(A, p.tribes[A.design.of])) continue;
    // La paix de Dieu : hors du cœur de l'été, on reste chez soi (voir cloister.ts).
    if (holyTruce(p, A, B, Math.floor(tick / TICKS_PER_DAY), A.campY > world.height / 2)) continue;
    if (!winters(A) && climate.temperature[tileAt(world, B.campX, B.campY)] < 5) continue;
    let sa = sortie(p, A, SHARE, world.width);
    const friends = supporters(p, A, B);
    for (const [t, share] of friends) sa += sortie(p, t, share, world.width);
    // Un rempart protège les maisons, pas la moisson : on peut venir la brûler et attendre. Mais cela fait hésiter.
    const sb = holding(p, B, world.width);
    const want = (0.3 + hunger + covet(B, A)) * (0.3 + bold) * Math.min(1.5, sa / Math.max(1, sb)) * (1 - 0.4 * B.wall);
    // On compte les fumées du voisin avant de partir : un prudent veut être sûr de gagner, un téméraire tente sa chance.
    if (sa < (0.6 + 0.6 * (1 - bold)) * sb || !rng.chance(0.05 * want)) continue;
    const main = levy(p, world, A, B, SHARE, -1, tick);
    // Trop loin, trop peu de monde ou de grain : on y repensera dans quelques mois.
    if (!main) return void (A.lastRaid = tick - CAMPAIGN_REST + 60 * TICKS_PER_DAY);
    A.lastRaid = tick;
    const joined = friends.filter(([t, share]) => !armyOf(p, t) && levy(p, world, t, B, share, main.id, tick)).map(([t]) => t);
    const c = main.captain, led = c === chief ? itsLeader(p, p.tribes[p.tribe[c]], c) : '';
    const many = main.size + joined.reduce((s, t) => s + armyOf(p, t)!.size, 0);
    chronicle.add(
      tick,
      `${many} personnes en armes marchent contre la tribu ${B.name}. ${p.names[c]}${led ? `, ${led},` : ''} mène celles de la tribu ${A.name}${main.mounted >= 4 ? `, dont ${Math.floor(main.mounted)} à cheval` : ''}${joined.length ? ` ; ${joined.length > 1 ? 'les tribus' : 'la tribu'} ${list(joined.map((t) => t.name))} ${joined.length > 1 ? 'envoient' : 'envoie'} aussi des ${A.age >= 9 ? 'soldats' : 'guerriers'}` : ''}${main.air ? '. Une file d’avions les attend sur la piste, moteurs tournants' : main.path.some((s) => s.sea) ? '. Une flotte prend la mer' : ''}.`,
      A.id,
    );
    return;
  }
}

/** Ceux qui se battent à ses côtés, et la part des leurs qu'ils envoient. */
function supporters(p: People, X: Tribe, enemy: Tribe): [Tribe, number][] {
  const out: [Tribe, number][] = [];
  for (const t of p.tribes) {
    if (t === X || t.population <= 0 || !isVillage(t) || !atWar(t, enemy) || t.besieged >= 0 || armyOf(p, t) || garrisonOf(p, t)) continue;
    if (t.overlord === X.id) t.strain < 0.5 && out.push([t, 0.85 * followers(t)]);
    else if (X.overlord === t.id) out.push([t, 0.45]);
    else if (allied(t, X) || (X.league && t.league === X.league)) out.push([t, 0.35]);
  }
  return out;
}

/** Un chemin assez marqué pour qu'une armée le prenne. */
const MARCHED = 0.3;

/** Des avions pleins de soldats : à partir de quelle distance on les prend (en cases), et combien ils en font en une heure. */
const AIR_FROM = 30;
export const AIR_PACE = 6;
/** Une piste, des appareils et de quoi les remplir : elle peut poser une armée au bout du monde. */
export const airlifts = (t: Tribe): boolean => t.modern.reach >= REACH.avion && t.modern.stock.avions >= 2 && t.modern.stock.carburant >= 6;
/** Un pré sec, à une petite marche de la ville, du côté d'où l'on vient. */
function landing(world: World, A: Tribe, B: Tribe): [number, number] {
  let dx = A.campX - B.campX;
  dx -= Math.round(dx / world.width) * world.width;
  const r = Math.max(RALLY + 0.9, B.reach + 1.3), side = dryShore(world, B, Math.atan2(A.campY - B.campY, dx), r);
  return [B.campX + Math.cos(side) * r, B.campY + Math.sin(side) * r];
}

/** Un rivage sec près d'une ville de la côte, du côté de son port. */
function beach(world: World, B: Tribe): [number, number] {
  const W = world.width, dx = (B.harbour % W) + 0.5 - B.campX, r = Math.max(RALLY + 0.3, B.reach + 0.5);
  const side = dryShore(world, B, Math.atan2(Math.floor(B.harbour / W) + 0.5 - B.campY, dx - Math.round(dx / W) * W), r);
  return [B.campX + Math.cos(side) * r, B.campY + Math.sin(side) * r];
}

/** De la ville à ses quais, quand ils ne sont pas devant ses portes. */
function toQuays(world: World, t: Tribe): [number, number][] {
  const { x, y } = t.modern.outport, path = seaward(t) ? landPath(world, t.campX, t.campY, x, y) : [];
  return path.length ? path : [[t.campX, t.campY], ...(seaward(t) ? ([[x, y]] as [number, number][]) : [])];
}

/** Le chemin d'un village à l'autre, à pied, par la mer ou par les airs, et le temps qu'il demande (en jours). */
export function routeTo(p: People, world: World, A: Tribe, B: Tribe): { path: Step[]; days: number } | null {
  const W = world.width;
  const steps: Step[] = [];
  const push = (pts: [number, number][], sea: boolean) => {
    for (const [px, y] of pts) {
      const last = steps[steps.length - 1];
      let x = px;
      if (last) x += Math.round((last.x - x) / W) * W;
      const at = last ? last.at + Math.hypot(x - last.x, y - last.y) : 0;
      if (!last || at > last.at) steps.push({ x, y, at, sea });
    }
  };
  // S'il y a une route, elle la suit, et passe donc par ses ponts.
  const road = roadBetween(A, B) >= MARCHED ? roadThrough(netOf(p, W), p.tribes, A.id, B.id, W, waterways(world)) : [];
  const near = road.length ? road : landPath(world, A.campX, A.campY, B.campX, B.campY);
  if (sails(A) && !shutIn(A) && p.sea && B.harbour >= 0 && (goesBySea(p, A, B, W) || !near.length)) {
    const lane = p.sea.path(A.harbour, B.harbour, rigOf(p, A, B));
    if (lane.length) {
      const from = quayOf(p, A), to = quayOf(p, B, B.reach);
      push([...toQuays(world, A), [from.x, from.y]], false);
      push(lane, true);
      // On débarque sur une plage, à l'écart des quais : personne n'attend debout dans l'eau.
      push(seaward(B) ? [[to.x, to.y]] : [beach(world, B)], true);
      push(toQuays(world, B).reverse(), false);
    }
  }
  if (!steps.length) push(near, false);
  // Quand le chemin est trop long, ou qu'il n'y en a pas, on passe par-dessus.
  if (airlifts(A) && (steps.length < 2 || steps[steps.length - 1].at > AIR_FROM)) {
    steps.length = 0;
    const [lx, ly] = landing(world, A, B);
    push([[A.campX, A.campY]], false);
    push([[lx, ly]], true);
    steps[steps.length - 1].air = true;
    push([[B.campX, B.campY]], false);
  }
  if (steps.length < 2) return null;
  // On s'arrête en vue du village.
  const end = Math.max(0.05, steps[steps.length - 1].at - RALLY);
  while (steps.length > 2 && steps[steps.length - 2].at >= end) steps.pop();
  const a = steps[steps.length - 2], b = steps[steps.length - 1], k = (end - a.at) / Math.max(1e-6, b.at - a.at);
  if (k > 0) steps[steps.length - 1] = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, at: end, sea: b.sea && k < 0.5, ...(b.air && { air: true }) };
  let days = 0;
  for (let i = 1; i < steps.length; i++) days += (steps[i].at - steps[i - 1].at) / (steps[i].air ? AIR_PACE * 24 : steps[i].sea ? shipPace(A) * 24 : PACE * haste(A) * (DUSK - DAWN));
  return { path: steps, days };
}

/** Ceux qui peuvent partir à la guerre : les hommes valides et ceux dont c'est le métier, s'ils sont au village. Une mère reste auprès d'un tout-petit. */
const ableMen = (p: People, t: Tribe, W: number) => {
  const members = p.members[t.id] ?? [], nursing = new Set<number>();
  for (const i of members) if (p.alive[i] && p.age[i] < 3 && p.mother[i] >= 0) nursing.add(p.mother[i]);
  return members.filter(
    (i) =>
      p.alive[i] && p.army[i] < 0 && !isApart(t, i) && !isCaptive(p, i) && p.health[i] >= 0.6 && p.sick[i] <= 0 && p.age[i] >= 16 && p.age[i] <= 48 && p.pregnantSince[i] < 0 && !nursing.has(i) &&
      (p.sex[i] === 1 || p.job[i] === Job.Guard || p.job[i] === Job.Soldier || p.job[i] === Job.Knight) &&
      p.job[i] !== Job.Scribe && p.job[i] !== Job.Keeper && p.job[i] !== Job.Priest &&
      // Le paysan qu'on appelle quitte sa ferme et rattrape la colonne en route.
      (dist(p.x[i], p.y[i], t.campX, t.campY, W) < 1.5 || p.post[i] >= 0),
  );
};

/** Ce que vaudrait l'armée qu'une tribu peut envoyer. */
function sortie(p: People, t: Tribe, share: number, W: number): number {
  const men = ableMen(p, t, W);
  return share * men.reduce((s, i) => s + fighter(p, i), 0) * equipment(t, men.length * share) * kitPower(loaded(t, t.kit), men.length * share) * firepower(t) * steel(t) * valour(t);
}

/** Ceux qui défendraient le village. En plaine, les hommes sortent ; d'un rempart, tout le monde jette des pierres. */
const defenders = (p: People, B: Tribe, W: number) =>
  (p.members[B.id] ?? []).filter(
    (i) =>
      p.alive[i] && p.army[i] < 0 && !isApart(p.tribes[p.tribe[i]], i) && !isCaptive(p, i) && p.health[i] >= 0.5 && p.age[i] >= 15 && p.age[i] <= 50 && p.pregnantSince[i] < 0 &&
      (p.sex[i] === 1 || p.job[i] === Job.Guard || p.job[i] === Job.Soldier || (B.wall >= 0.3 && p.caution[i] < 0.4)) &&
      dist(p.x[i], p.y[i], B.campX, B.campY, W) < (bygone(B) ? SIREN : 1.2),
  );
/** Les sirènes s'entendent jusqu'aux dernières usines : ceux qui y travaillent rentrent défendre la ville. */
const SIREN = 4;
/** Une grande ville moderne ne se rend pas parce qu'on lui montre plus de monde qu'elle : il faut l'avoir prise. */
const proud = (t: Tribe) => bygone(t) && t.population >= 300;

/** Ce qu'un guetteur compte de forces en face, vassaux et mercenaires présents compris. */
function holding(p: People, B: Tribe, W: number): number {
  const men = defenders(p, B, W);
  return men.reduce((s, i) => s + fighter(p, i), 0) * equipment(B, men.length) * kitPower(loaded(B, B.kit), men.length) * firepower(B) * steel(B) * valour(B);
}

/** Peut-elle mettre assez de monde en route pour une campagne ? Sinon, elle envoie une petite troupe piller. */
export const musters = (p: People, t: Tribe, W: number) => Math.floor(ableMen(p, t, W).length * SHARE) >= MIN_ARMY;

/** Lever une armée : ceux dont c'est le métier d'abord, puis les hommes les plus hardis. Il en reste toujours au village. */
function levy(p: People, world: World, A: Tribe, target: Tribe, share: number, lead: number, tick: number, enemy = target): Army | null {
  const able = ableMen(p, A, world.width);
  const chief = leaderOf(p, A);
  const ready = (i: number) => (p.job[i] === Job.Knight ? 4 : p.job[i] === Job.Soldier ? 2 : p.job[i] === Job.Guard ? 0.6 : 0) - p.caution[i] - (i === chief ? 5 : 0);
  able.sort((a, b) => ready(b) - ready(a));
  const men = able.slice(0, Math.floor(able.length * share));
  if (men.length < (lead < 0 ? MIN_ARMY : 4)) return null;
  // Un chef hardi marche devant ; un prudent confie l'armée à quelqu'un que l'on respecte.
  const leads = chief >= 0 && able.includes(chief) && p.caution[chief] < 0.45;
  if (leads && !men.includes(chief)) men[men.length - 1] = chief;
  // (Quand on a une grande figure de la guerre, on ne se demande pas longtemps à qui confier l'armée.)
  const great = able.find((i) => standingAs(p, i, 'capitaine') > 0);
  if (great !== undefined && !men.includes(great)) men[men.length - 2] = great;
  const captain = great ?? (leads ? chief : men.reduce((a, b) => (p.prestige[b] + fighter(p, b) > p.prestige[a] + fighter(p, a) ? b : a)));
  const route = routeTo(p, world, A, target);
  if (!route) return null;
  const sea = route.path.some((s) => s.sea), air = route.path.some((s) => s.air);
  // Une armée marche avec son ventre : le grain du village dit jusqu'où elle peut aller.
  const need = men.length * RATION * (2 * route.days + SIEGE_DAYS);
  const have = 0.35 * (A.grain + A.store);
  if (have < men.length * RATION * (2 * route.days + 8)) return null;
  const food = Math.min(need, have), fromGrain = Math.min(A.grain, food);
  A.grain -= fromGrain;
  A.store = Math.max(0, A.store - (food - fromGrain));
  A.reserved = Math.min(A.reserved, A.grain);
  const armed = Math.min(men.length, A.arms), kit = takeKit(A, men.length, sea), teams = TEAM * kit.chariots;
  const mounted = sea || uniformOf(A) === 'treillis' ? 0 : Math.max(0, Math.min(men.length - 2 * kit.chariots, Math.floor(A.horses * 0.8 - teams)));
  A.arms -= armed;
  A.horses -= mounted + teams;
  const id = p.nextArmy++;
  const army: Army = {
    id,
    tribe: A.id,
    enemy: enemy.id,
    target: target.id,
    aid: enemy !== target,
    lead: lead < 0 ? id : lead,
    men,
    size: men.length,
    captain,
    armed,
    mounted,
    kit,
    path: route.path,
    gone: 0,
    x: A.campX,
    y: A.campY,
    side: 0,
    state: 'marche',
    since: tick,
    food,
    loot: noLoot(),
    captives: [],
    patience: 0,
    routed: -1,
  };
  if (air) {
    army.air = true;
    A.modern.stock.carburant = Math.max(0, A.modern.stock.carburant - 4 - 0.05 * men.length);
  }
  if (lead >= 0 && A.bond === 'fief' && p.armies.some((a) => a.id === lead && a.tribe === A.overlord)) army.called = tick;
  enlist(p, army);
  return army;
}

const noLoot = (): Army['loot'] => ({ grain: 0, herd: 0, horses: 0, arms: 0, kit: noKit() });

function enlist(p: People, a: Army): void {
  p.armies.push(a);
  for (const i of a.men) {
    p.army[i] = a.id;
    p.torch[i] = 0;
  }
}

/** Ceux qui se battent chez eux : tous les hommes valides, et les femmes les plus hardies. */
function garrison(p: People, B: Tribe, enemy: Tribe, tick: number, W: number): Army | null {
  const old = garrisonOf(p, B);
  if (old) return old;
  const men = defenders(p, B, W);
  if (men.length < 3) return null;
  const chief = leaderOf(p, B);
  const id = p.nextArmy++;
  // Derrière un rempart, les chars restent à l'écurie : ce sont des arcs et des boucliers qu'il faut.
  const armed = Math.min(men.length, B.arms), mounted = uniformOf(B) === 'treillis' ? 0 : Math.min(men.length, B.horses), kit = takeKit(B, men.length, true);
  B.arms -= armed;
  B.horses -= mounted;
  const a: Army = { id, tribe: B.id, enemy: enemy.id, target: B.id, aid: false, lead: id, men, size: men.length, captain: men.find((i) => standingAs(p, i, 'capitaine') > 0) ?? (men.includes(chief) ? chief : men.reduce((x, y) => (p.prestige[y] > p.prestige[x] ? y : x))), armed, mounted, kit, path: [], gone: 0, x: B.campX, y: B.campY, side: 0, state: 'garnison', since: tick, food: 0, loot: noLoot(), captives: [], patience: 0, routed: -1 };
  enlist(p, a);
  return a;
}

/** Chacun rentre chez soi ; les armes, les chevaux et ce qui reste du grain et du butin retrouvent le village. */
function disband(p: People, a: Army): void {
  const t = p.tribes[a.tribe];
  const back = a.men.filter((i) => p.alive[i] && p.army[i] === a.id);
  const kept = a.size ? Math.min(1, back.length / a.size) : 0;
  if (t.population > 0 && back.length) {
    t.arms += a.armed * kept + a.loot.arms;
    addKit(t.kit, a.kit, kept);
    addKit(t.kit, a.loot.kit);
    t.horses += (a.mounted + TEAM * a.kit.chariots) * kept + a.loot.horses;
    t.grain += a.food + a.loot.grain;
    t.herd += a.loot.herd;
    t.silver += a.loot.silver ?? 0;
    if (a.loot.goods) unload(t, a.loot.goods);
  }
  for (const i of back) {
    p.army[i] = -1;
    p.action[i] = 0;
    p.targetX[i] = p.x[i];
    p.targetY[i] = p.y[i];
  }
  // Les captifs arrivent avec elle ; si plus personne ne les garde, ils sont libres de repartir (voir dailyBondage).
  for (const i of a.captives) {
    if (!p.alive[i] || p.army[i] !== a.id) continue;
    p.army[i] = -1;
    p.action[i] = 0;
    if (!back.length) release(p, i);
    p.x[i] = p.targetX[i] = t.campX;
    p.y[i] = p.targetY[i] = t.campY;
  }
  // Les défenseurs qui étaient sortis se battre rentrent chez eux en courant.
  if (a.state === 'garnison') for (const i of back) p.homeward.add(i);
  p.armies = p.armies.filter((o) => o !== a);
}

/** Ceux qui rentrent du champ de bataille, jusqu'à ce qu'ils soient entre leurs maisons. */
function runHome(p: People, W: number): void {
  for (const i of p.homeward) {
    const t = p.tribes[p.tribe[i]];
    let dx = t.campX - p.x[i];
    dx -= Math.round(dx / W) * W;
    const dy = t.campY - p.y[i], far = Math.hypot(dx, dy);
    if (!p.alive[i] || p.army[i] >= 0 || far < 0.3 || far > 1.5) {
      p.homeward.delete(i);
      continue;
    }
    const f = Math.min(1, STRIDE / far);
    p.x[i] = p.targetX[i] = (((p.x[i] + dx * f) % W) + W) % W;
    p.y[i] = p.targetY[i] = p.y[i] + dy * f;
    p.action[i] = Action.Flee;
    p.reason[i] = 'rentre en courant du champ de bataille';
  }
}

// --- Heure par heure : la marche, l'attente, le siège, la bataille ---

export function updateArmies(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  const W = world.width;
  sinkShips(p, chronicle, tick);
  runHome(p, W);
  if (p.armies.length || p.tribes.some((t) => t.refuge))
    watchRoads(p, (id, cells) => p.armies.some((a) => a.target === id && !a.aid && a.state !== 'garnison' && a.state !== 'retour' && (a.state !== 'marche' || remaining(a) < cells)), chronicle, tick);
  if (!p.armies.length) return;
  for (const a of [...p.armies]) {
    a.captives = a.captives.filter((i) => p.alive[i] && p.army[i] === a.id && p.tribe[i] === a.tribe);
    a.men = a.men.filter((i) => p.alive[i] && p.army[i] === a.id && p.tribe[i] === a.tribe);
    if (!a.men.includes(a.captain) && a.men.length) a.captain = a.men.reduce((x, y) => (p.prestige[y] > p.prestige[x] ? y : x));
    if (!a.men.length) {
      disband(p, a);
      if (a.state !== 'garnison') chronicle.add(tick, `De l'armée que la tribu ${p.tribes[a.tribe].name} avait envoyée contre la tribu ${p.tribes[a.enemy].name}, personne ne revient.`, a.tribe);
    }
  }
  for (const a of [...p.armies]) if (p.armies.includes(a)) step(p, a, world, climate, rng, chronicle, tick);
  for (const b of p.battles) if (b.end < 0) fight(p, b, world, rng, chronicle, tick);
  for (const a of p.armies) place(p, a, W, tick);
}

const setState = (a: Army, s: ArmyState, tick: number) => ((a.state = s), (a.since = tick));

/** Demi-tour : le même chemin, dans l'autre sens. */
function turnBack(a: Army, tick: number): void {
  if (a.state === 'retour') return;
  const total = a.path[a.path.length - 1].at;
  const n = a.path.length;
  a.path = a.path.map((s, k) => ({ x: s.x, y: s.y, at: total - s.at, sea: k + 1 < n ? a.path[k + 1].sea : false, ...(a.path[k + 1]?.air && { air: true }) })).reverse();
  a.gone = total - a.gone;
  setState(a, 'retour', tick);
}

const party = (p: People, lead: number) => p.armies.filter((a) => a.lead === lead && a.state !== 'garnison');

/** Toute la campagne rentre. */
export function recall(p: People, lead: number, tick: number): void {
  for (const a of party(p, lead)) turnBack(a, tick);
  for (const t of p.tribes) if (t.besieged === lead) t.besieged = -1;
}

function step(p: People, a: Army, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  const A = p.tribes[a.tribe], E = p.tribes[a.enemy], T = p.tribes[a.target];
  const hour = localHour(tick, a.x, world.width);
  const morning = Math.floor(hour) === 9;
  if (a.state === 'garnison') {
    // On veille tant que l'ennemi est là, puis chacun retourne à ses champs.
    const threat = p.armies.some((o) => o.target === A.id && !o.aid && o.state !== 'garnison' && o.state !== 'retour' && (o.state !== 'marche' || remaining(o) < 3));
    if (!threat && !inBattle(p, a)) disband(p, a);
    return;
  }
  if (a.state === 'bataille') return;
  if (a.state === 'retour') {
    if (advance(a, A, E, hour, world.width)) comeHome(p, a, chronicle, tick);
    return;
  }
  // La paix est faite, l'ennemi n'est plus là, ou les siens ont besoin d'elle : on rentre.
  if (E.population <= 0 || T.population <= 0 || !atWar(A, E)) return void (a.lead === a.id ? recall(p, a.id, tick) : turnBack(a, tick));
  if (a.lead === a.id && A.besieged >= 0) {
    chronicle.add(tick, `L'ennemi est devant ${homeOf(A)} : l'armée de la tribu ${A.name} fait demi-tour pour défendre les siens.`, A.id);
    return recall(p, a.id, tick);
  }
  if (a.state === 'marche') {
    if (stoppedAtSea(p, a, A, T, rng, tick) || (!a.aid && !a.air && stoppedAtRiver(p, a, T, world.width, rng, chronicle, tick))) return;
    if (!a.aid) {
      // Au bout des terres, une tour l'a vue venir : on n'attend pas qu'elle soit là pour appeler à l'aide.
      const news = crossing(p, a, A, T, world.width, rng, chronicle, tick);
      if (news === 'vue') callForHelp(p, T, A, world, chronicle, tick);
      if (news === 'arretee') return;
    }
    if (!a.aid && a.lead === a.id && remaining(a) < 2.2) alarm(p, T, A, world, chronicle, tick, a.seen === undefined);
    if (!advance(a, A, E, hour, world.width)) return;
    setState(a, 'attente', tick);
    let dx = a.x - T.campX;
    dx -= Math.round(dx / world.width) * world.width;
    a.side = Math.atan2(a.y - T.campY, dx);
    if (a.aid) relieve(p, a, T, world, chronicle, tick);
    return;
  }
  if (a.lead !== a.id) {
    const main = p.armies.find((o) => o.id === a.lead);
    if (!main || main.state === 'retour') turnBack(a, tick);
    else if (a.called !== undefined && tick - a.called > SERVICE_DUE) {
      a.called = undefined;
      const L = p.tribes[main.tribe];
      if (!paysToStay(L, A, a.men.length)) {
        chronicle.add(tick, `Quarante jours ont passé. ${p.names[a.captain]} a servi son suzerain comme ${p.sex[a.captain] ? 'il' : 'elle'} l’avait juré, et ramène les gens de la tribu ${A.name} chez eux. La tribu ${L.name} continue sans eux.`, A.id);
        turnBack(a, tick);
      }
    }
    return;
  }
  if (a.state === 'attente') {
    if (a.aid) return void (tick - a.since > 5 * TICKS_PER_DAY && turnBack(a, tick));
    const late = party(p, a.id).some((o) => o.state === 'marche');
    if (morning && (!late || tick - a.since > 12 * TICKS_PER_DAY)) confront(p, a, T, world, rng, chronicle, tick);
    return;
  }
  if (morning) siegeDay(p, a, T, world, climate, rng, chronicle, tick);
}

/** Sur l'eau, devant la côte : l'ennemi vient-il à sa rencontre ? Tant qu'on se bat, elle n'avance plus ; battue, elle rentre. */
function stoppedAtSea(p: People, a: Army, A: Tribe, T: Tribe, rng: Rng, tick: number): boolean {
  if (a.metAtSea) {
    const f = p.seaFights.find((o) => o.army === a.id);
    if (!f || (f.won && tick > f.end)) return false;
    if (tick > f.end) {
      if (a.lead === a.id) recall(p, a.id, tick);
      else turnBack(a, tick);
    }
    return true;
  }
  if (a.aid || a.air) return false;
  const [x, y, sea] = along(a, a.gone);
  if (!sea) return false;
  const shore = a.path.reduce((s, o) => (o.sea ? Math.max(s, o.at) : s), 0);
  if (shore - a.gone > OFFSHORE) return false;
  a.metAtSea = true;
  const [fx, fy] = along(a, Math.min(shore, a.gone + 0.4)), len = Math.hypot(fx - x, fy - y) || 1;
  return !!meetAtSea(p, A, T, { id: a.id, men: a.men, might: might(p, [a]), ships: shipsFor(a.men.length), x: a.x, y: a.y, dx: (fx - x) / len, dy: (fy - y) / len }, rng, tick);
}
/** On va à la rencontre d'une flotte quand elle est en vue. */
const OFFSHORE = 1.6;
/** Une douzaine de personnes par navire. */
const shipsFor = (men: number) => Math.min(8, Math.ceil(men / 12));

const remaining = (a: Army) => (a.path.length ? a.path[a.path.length - 1].at - a.gone : 0);
/** La bataille où cette armée est déjà rangée en ligne. */
const lineOf = (p: People, a: Army, tick: number) => p.battles.find((b) => b.end < 0 && tick >= b.start - FORM && (b.sideA.includes(a.id) || b.sideB.includes(a.id)));
/** Les tribus devant chez qui l'on se bat en ce moment. */
export const underAttack = (p: People, tick: number): Set<number> => new Set(p.battles.filter((b) => b.end < 0 && tick >= b.start - FORM).map((b) => b.b));
const inBattle = (p: People, a: Army) => p.battles.some((b) => b.end < 0 && (b.sideA.includes(a.id) || b.sideB.includes(a.id)));

/** Une heure de route. Renvoie vrai à l'arrivée. */
function advance(a: Army, A: Tribe, E: Tribe, hour: number, W: number): boolean {
  const next = a.path.find((s) => s.at > a.gone) ?? a.path[a.path.length - 1];
  if (next.air) a.gone = Math.min(next.at, a.gone + AIR_PACE);
  else if (next.sea) a.gone += shipPace(A);
  else if (hour >= DAWN && hour < DUSK) a.gone += PACE * haste(A) * (roadBetween(A, E) >= 0.6 ? 1.4 : 1) * (1 + 0.5 * Math.min(1, a.mounted / Math.max(1, a.men.length)));
  const end = a.path[a.path.length - 1].at;
  a.gone = Math.min(end, a.gone);
  const [x, y] = along(a, a.gone);
  a.x = ((x % W) + W) % W;
  a.y = y;
  return a.gone >= end;
}

/** Le point du chemin à cette distance du départ, et si l'on y est en mer. */
function along(a: Army, at: number): [number, number, boolean] {
  const path = a.path;
  if (at <= 0) return [path[0].x, path[0].y, false];
  for (let k = 1; k < path.length; k++) {
    if (path[k].at < at) continue;
    const u = path[k - 1], v = path[k], f = (at - u.at) / Math.max(1e-6, v.at - u.at);
    return [u.x + (v.x - u.x) * f, u.y + (v.y - u.y) * f, v.sea];
  }
  const last = path[path.length - 1];
  return [last.x, last.y, last.sea];
}

/** On voit la poussière de l'armée de loin : chacun prend ce qu'il a pour se battre, et l'on envoie chercher de l'aide. */
function alarm(p: People, B: Tribe, A: Tribe, world: World, chronicle: Chronicle, tick: number, surprise: boolean): void {
  if (garrisonOf(p, B)) return;
  if (!garrison(p, B, A, tick, world.width)) return;
  B.attackedAt = tick;
  if (surprise) callForHelp(p, B, A, world, chronicle, tick);
}
function callForHelp(p: People, B: Tribe, A: Tribe, world: World, chronicle: Chronicle, tick: number): void {
  const coming = supporters(p, B, A).filter(([t, share]) => levy(p, world, t, B, share, -1, tick, A));
  if (coming.length) chronicle.add(tick, `La tribu ${B.name} voit venir l'armée de la tribu ${A.name} et appelle à l'aide : ${coming.length > 1 ? 'les tribus' : 'la tribu'} ${list(coming.map(([t]) => t.name))} se ${coming.length > 1 ? 'mettent' : 'met'} en marche.`, B.id);
}

function comeHome(p: People, a: Army, chronicle: Chronicle, tick: number): void {
  const t = p.tribes[a.tribe];
  const rich = a.loot.grain > 20 || a.loot.herd >= 2 || a.loot.horses >= 2 || a.captives.length > 0;
  if (rich && a.lead === a.id) chronicle.add(tick, `L'armée de la tribu ${t.name} rentre avec ${list([a.loot.grain > 20 ? 'des sacs de grain' : '', a.loot.herd >= 2 ? `${Math.floor(a.loot.herd)} bêtes` : '', a.loot.horses >= 2 ? `${Math.floor(a.loot.horses)} chevaux` : '', a.captives.length ? `${a.captives.length} captif${a.captives.length > 1 ? 's' : ''}` : ''].filter(Boolean))} pris à la tribu ${p.tribes[a.enemy].name}.`, t.id);
  disband(p, a);
}

/** Force d'un camp : chacun vaut ce qu'il vaut, mieux armé ou à cheval, et l'on se bat mieux derrière quelqu'un qu'on respecte. */
function might(p: People, armies: Army[], foes?: Army[]): number {
  // Des lances serrées arrêtent une partie des chevaux et des chars ; de longues piques plantées en terre, presque tous.
  const pikes = foes ? pikesOf(p, foes) : 0;
  let s = 0;
  for (const a of armies) {
    let own = 0, n = 0;
    // Un chevalier arrêté devant les piques n'est plus qu'un homme à pied, lourd et bien armé.
    for (const i of a.men) if (fit(p, i)) (own += fighter(p, i) * (pikes > 1 && p.job[i] === Job.Knight ? 0.6 : 1) * (1 - 0.4 * p.hunger[i])), n++;
    const lead = p.alive[a.captain] ? (1 + 0.05 * Math.min(3, p.prestige[a.captain])) * (1 + 0.16 * standingAs(p, a.captain, 'capitaine')) : 1;
    s += own * equipment(p.tribes[a.tribe], n, a.armed, a.mounted * (1 - 0.5 * pikes)) * kitPower(loaded(p.tribes[a.tribe], a.kit), n, pikes) * firepower(p.tribes[a.tribe]) * steel(p.tribes[a.tribe]) * valour(p.tribes[a.tribe]) * lead;
  }
  return s;
}

const muster = (p: People, armies: Army[]) => armies.reduce((s, a) => s + a.men.filter((i) => fit(p, i)).length, 0);
/** Tout ce que ce camp a d'armes, et la part de ses gens qui tiennent une lance. */
const kitOf = (armies: Army[]) => armies.reduce((k, a) => (addKit(k, a.kit), k), noKit());
const pikesOf = (p: People, armies: Army[]) => Math.min(1, armies.reduce((s, a) => s + a.kit.spears, 0) / Math.max(1, muster(p, armies))) * (armies.some((a) => p.tribes[a.tribe].found.includes('pike')) ? 1.8 : 1);

/** L'armée est là, au complet. Se soumettre, sortir se battre, ou fermer les portes ? */
function confront(p: People, a: Army, B: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const A = p.tribes[a.tribe];
  const host = party(p, a.id).filter((o) => o.state === 'attente');
  const home = garrison(p, B, A, tick, world.width);
  // (Qui a eu le temps de se préparer se bat mieux.)
  const sa = might(p, host), sb = home ? might(p, [home]) * (a.seen === undefined ? 1.1 : 1.22) : 0;
  // Un contre quinze, on ouvre. Un contre dix, il y a toujours quelqu'un pour monter sur la barricade.
  if (!home || sb < (proud(B) ? 0.04 : 0.07) * sa) return capture(p, a, B, sa, sb, 'sans combat', rng, chronicle, tick);
  const dug = digs(B, A), wall = Math.max(B.wall >= 0.3 ? B.wall : 0, keepWorth(B), dug);
  const cb = leaderOf(p, B);
  const careful = will(p, B).caution;
  // Des secours en route donnent du courage à ceux qui attendent derrière leurs murs.
  // Et qui a grandi avec le chant d'un héros de chez soi n'ouvre pas si vite.
  const hope = (p.armies.some((o) => o.aid && o.target === B.id) ? 1.4 : 1) * (stirring(p, B) ? 1.15 : 1) * (proud(B) ? 2.5 : 1);
  const ratio = sa / Math.max(1, sb * (1 + wall) * hope);
  if (canRule(A) && (ratio - 1) * (0.3 + careful) - 0.25 * balance(B, A).grief > 0.45) {
    submit(p, B, A, 'conquête', tick);
    chronicle.add(tick, `Devant l'armée de la tribu ${A.name}, ${cb >= 0 ? p.names[cb] : 'son chef'} fait ouvrir les portes ${ofHome(B)} plutôt que de voir mourir les siens : la tribu ${B.name} se soumet sans combattre.`, A.id);
    return recall(p, a.id, tick);
  }
  const timid = p.caution[a.captain];
  if (sa < 0.55 * sb && rng.chance(0.4 + 0.6 * timid)) {
    chronicle.add(tick, `${p.names[a.captain]} compte les défenseurs ${ofHome(B)}, et préfère rentrer : l'armée de la tribu ${A.name} fait demi-tour.`, A.id);
    return recall(p, a.id, tick);
  }
  if (wall >= 0.5 && sb < 1.15 * sa) {
    besiege(a, B, host, world, tick);
    if (muddy(B, A)) tellMud(p, A, B, chronicle, tick);
    else chronicle.add(tick, `La tribu ${B.name} ferme ses portes. L'armée de la tribu ${A.name} plante ses tentes devant le rempart : le siège ${ofHome(B)} commence.`, A.id);
    return;
  }
  engage(p, 'plaine', A, B, host, [home], a.side, world, tick);
}

/** Le côté le plus proche où l'on a les pieds au sec : on ne plante pas ses tentes dans la mer. */
function dryShore(world: World, B: Tribe, side: number, r: number): number {
  const water = waterways(world);
  let best = side, least = Infinity;
  for (let k = 0; k <= 16; k++)
    for (const s of k ? [1, -1] : [1]) {
      const a = side + s * k * 0.19;
      let wet = 0;
      for (const [d, t] of [[0, 0], [0, 0.22], [0, -0.22], [0.16, 0], [-0.16, 0]]) if (water.inSea(B.campX + Math.cos(a) * (r + d) - Math.sin(a) * t, B.campY + Math.sin(a) * (r + d) + Math.cos(a) * t)) wet++;
      if (!wet) return a;
      if (wet < least) (least = wet), (best = a);
    }
  return best;
}

function besiege(a: Army, B: Tribe, host: Army[], world: World, tick: number): void {
  const W = world.width;
  a.side = dryShore(world, B, a.side, siegeCamp(B));
  B.besieged = a.id;
  for (const o of host) setState(o, 'siège', tick);
  a.patience = tick + 4 * TICKS_PER_DAY;
  host.forEach((o, k) => {
    if (k) o.side = dryShore(world, B, a.side + Math.ceil(k / 2) * (k % 2 ? 0.7 : -0.7), siegeCamp(B));
    o.x = (((B.campX + Math.cos(o.side) * siegeCamp(B)) % W) + W) % W;
    o.y = B.campY + Math.sin(o.side) * siegeCamp(B);
  });
}

/** Un matin de siège : la faim des uns, la faim des autres, la fièvre, et l'envie d'en finir. */
function siegeDay(p: People, a: Army, B: Tribe, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  const A = p.tribes[a.tribe];
  const host = party(p, a.id).filter((o) => o.state === 'siège');
  const home = garrison(p, B, A, tick, world.width);
  const days = (tick - a.since) / TICKS_PER_DAY;
  const men = muster(p, host);
  const tile = tileAt(world, B.campX, B.campY);
  // Les assiégeants vivent sur le pays : ils moissonnent les champs des autres.
  const forage = Math.min(B.field * 0.05, men * RATION * 0.5) + men * RATION * 0.35 * climate.plants[tile];
  B.field = Math.max(0, B.field - 0.05 * B.field);
  const larders = ravage(A, B, world.width, rng, chronicle, tick);
  for (const o of host) o.food += ((forage + larders) * o.men.length) / Math.max(1, men);
  // Béliers et échelles : le rempart s'use.
  const ram = host.some((o) => p.tribes[o.tribe].found.includes('ram'));
  const park = parkOf(A, men), cannons = Math.max(park.guns, Math.floor(host.reduce((s, o) => s + (loaded(A, o.kit).cannons ?? 0), 0))), dugIn = digs(B, A);
  if (!cannons && days >= 1 && powder(A) < 0.7 && host.some((o) => o.kit.cannons >= 1) && tellOnce(A, 'muets', tick, 20))
    chronicle.add(tick, `Devant ${homeOf(B)}, les canons de la tribu ${A.name} sont alignés, propres, et muets : plus de salpêtre, donc plus de poudre. Du haut du mur, les assiégés applaudissent.`, A.id);
  if (park.guns) bombard(p, A, B, park.guns, rng, chronicle, tick);
  if (cannons && !a.guns && days >= 1 && Math.max(B.wall, keepWorth(B), dugIn) >= 0.2) {
    a.guns = cannons;
    a.engine ??= tick;
    if (!(A.warTold & TOLD_CANNON) && !bygone(A)) {
      A.warTold |= TOLD_CANNON;
      const first = !p.tribes.some((o) => o !== A && o.warTold & TOLD_CANNON);
      chronicle.add(tick, `Devant ${homeOf(B)}, la tribu ${A.name} aligne ${cannons} canon${cannons > 1 ? 's' : ''} derrière des paniers de terre. Au premier coup, les oiseaux s’en vont${first ? ', et ceux du rempart comprennent que leurs murs sont devenus vieux en une seconde' : ''}.`, A.id);
    }
  }
  if (!a.engine && !bygone(A) && days >= ENGINE_DAYS && men >= ENGINE_CREW && Math.max(B.wall, keepWorth(B)) >= 0.3 && host.some((o) => p.tribes[o.tribe].found.includes('trebuchet'))) {
    a.engine = tick;
    chronicle.add(tick, `Devant ${homeOf(B)}, les gens de la tribu ${A.name} ont abattu des arbres et monté un trébuchet. Les premières pierres passent par-dessus le rempart.`, A.id);
  }
  const before = B.wall, dug = B.bastions && a.guns ? Math.min(1, days / 48) : 0;
  if (dug > 0.1 && !(A.warTold & TOLD_TRENCH)) {
    A.warTold |= TOLD_TRENCH;
    const first = !p.tribes.some((o) => o !== A && o.warTold & TOLD_TRENCH);
    chronicle.add(tick, `Les boulets s’enfoncent dans la terre des bastions ${ofHome(B)} et rien ne tombe. La tribu ${A.name} range ses échelles et sort les pelles : on creusera la nuit, en zigzag, jusqu’au bord du fossé${first ? '. C’est la première guerre qui se gagne en creusant' : ''}.`, A.id);
  }
  // Une armée qui reste des mois devant une étoile coûte plus que la ville ne vaut.
  if (dug > 0) A.silver = Math.max(0, A.silver - 0.03 * men);
  B.wall = Math.max(0, B.wall - 0.0015 * boost(A, 'mine', 0.3) * (a.guns ? 24 + 5 * Math.min(4, a.guns) : a.engine ? 11 : ram ? 4 : 1) * (B.bastions ? 0.08 + 0.2 * dug : 1) * (a.guns ? 1 : 1 - 0.35 * Math.min(1, B.masonry)) * Math.min(2, men / 25));
  if (a.engine && before >= 0.35 && B.wall < 0.35) chronicle.add(tick, `Après ${Math.round((tick - a.engine) / TICKS_PER_DAY)} jour${tick - a.engine < 2 * TICKS_PER_DAY ? '' : 's'} de ${a.guns ? 'boulets' : 'pierres'}, un pan du rempart ${ofHome(B)} s'écroule.`, A.id);

  const sa = might(p, host), sb = home ? might(p, [home]) * 1.1 : 0;
  if (!home || sb < 0.15 * sa) return capture(p, a, B, sa, sb, 'faute de défenseurs', rng, chronicle, tick);

  // --- Ceux du dedans : plus de grain, plus d'eau. ---
  const back = days > 2 ? opensGate(p, A, B, rng) : null;
  if (back) return capture(p, a, B, sa, sb, `par trahison : au milieu de la nuit, quelqu'un ouvre une porte à ${p.names[back.who]}, qui avait été chassé${p.sex[back.who] ? '' : 'e'} et marche avec l'ennemi`, rng, chronicle, tick);
  const left = (B.grain + B.store) / Math.max(1, B.population);
  if (days > 4 && rng.chance(0.3)) cutAqueduct(A, B, chronicle, tick);
  const dry = !openTown(B) && !B.well && !pipedWater(B) && climate.water[tile] < 45 && days > 6;
  const cb = leaderOf(p, B);
  const despair = (left < 0.6 ? 0.25 : left < 1.5 ? 0.06 : 0) + (dry ? 0.15 : 0) + Math.max(0, avgHunger(p, B) - 0.5) * 0.4;
  if (rng.chance(despair * (0.5 + will(p, B).caution))) return capture(p, a, B, sa, sb, dry && left > 1.5 ? 'par la soif' : 'par la faim', rng, chronicle, tick);

  // --- Ceux du dehors : la fièvre, la faim, le froid, la lassitude. ---
  if (days > 15 && rng.chance(0.006 * Math.min(2, men / 30))) {
    for (const o of host) for (const i of o.men) if (rng.chance(0.4)) p.health[i] -= 0.3 + rng.next() * 0.5;
    chronicle.add(tick, `La fièvre court dans le camp des assiégeants : la tribu ${A.name} lève le siège ${ofHome(B)}.`, A.id);
    return recall(p, a.id, tick);
  }
  const food = host.reduce((s, o) => s + o.food, 0);
  const timid = p.caution[a.captain];
  const frozen = climate.temperature[tile] < -1 && !winters(A);
  if (food < men * RATION * 3 || frozen || days > (dug > 0 ? 330 : 150) * (1.3 - timid)) {
    chronicle.add(tick, `${food < men * RATION * 3 ? 'Il n’y a plus rien à manger dans le camp des assiégeants' : frozen ? 'Le gel prend les assiégeants dans leurs tentes' : muddy(B, A) ? `Après ${Math.round(days)} jours dans la boue, les deux lignes sont là où elles étaient au premier`  : `Après ${Math.round(days)} jours, les assiégeants veulent revoir leurs champs`} : la tribu ${A.name} lève le siège ${ofHome(B)}.`, A.id);
    gain(p, B, A, 0.5);
    remember(A, B, 'repousse', -0.3, muddy(B, A) ? 'leurs tranchées nous ont tenus en échec' : 'leur rempart nous a tenus en échec', tick, 1);
    if (cb >= 0) honor(p, cb, 0.4, 'a tenu bon pendant un siège');
    return recall(p, a.id, tick);
  }

  // --- Monter à l'assaut ? ---
  if (tick < a.patience) return;
  const ratio = sa / Math.max(1, sb * (rampart(B, ram, toolOf(a)) + 1.3 * dugIn));
  const nerve = 1.15 - 0.45 * (1 - timid);
  if (ratio > nerve && rng.chance(0.2 + 0.3 * (1 - timid))) engage(p, 'assaut', A, B, host, [home], a.side, world, tick);
}

/** Ce qui arrête l'ennemi devant une ville : un mur, ou un fossé et du fil de fer. */
const muddy = (B: Tribe, A: Tribe) => digs(B, A) > Math.max(0.3, B.wall);
/** Deux fossés face à face : la guerre s'assied dans la boue. */
function tellMud(p: People, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number): void {
  const first = !p.tribes.some((o) => o.modern.told.includes('tranchees'));
  if (first) A.modern.told.push('tranchees');
  chronicle.add(tick, first
    ? `Une mitrailleuse a suffi. En une nuit, ceux ${ofHome(B)} creusent un fossé, y descendent avec des sacs de sable, et déroulent du fil de fer devant. Au matin, l’armée de la tribu ${A.name} creuse en face. On devait rentrer avant la moisson. On écrit chez soi que tout va bien, qu’il pleut, et qu’il faudrait des chaussettes.`
    : `Plus personne n’avance devant ${homeOf(B)} : l’armée de la tribu ${A.name} s’enterre, celle d’en face aussi, et l’on se regarde à travers les barbelés.`, A.id);
}

/** Ce qu'un rempart ajoute à ceux qui sont derrière ; béliers et échelles en reprennent plus de la moitié. */
const rampart = (B: Tribe, ram: boolean, engine: 0 | 1 | 2 = 0) => 1 + 1.4 * Math.max(B.wall * stout(B), 0.8 * keepWorth(B)) * (engine === 2 ? (B.bastions ? 0.6 : 0.12) : engine ? 0.28 : ram ? 0.4 : 1);
/** De quoi cette armée abat les murs : rien, un trébuchet, des canons. */
const toolOf = (a: Army): 0 | 1 | 2 => (a.guns ? 2 : a.engine ? 1 : 0);

/** Des alliés arrivent : si l'ennemi campe devant les murs, on tombe sur lui pendant que les assiégés sortent. */
function relieve(p: People, r: Army, B: Tribe, world: World, chronicle: Chronicle, tick: number): void {
  const foes = p.armies.filter((o) => o.target === B.id && !o.aid && (o.state === 'siège' || o.state === 'attente') && atWar(p.tribes[o.tribe], p.tribes[r.tribe]) && !inBattle(p, o));
  if (!foes.length) return;
  const home = garrisonOf(p, B);
  const main = foes.find((o) => o.lead === o.id) ?? foes[0];
  chronicle.add(tick, `L'armée de la tribu ${p.tribes[r.tribe].name} arrive au secours ${ofHome(B)} et prend à revers celle de la tribu ${p.tribes[main.tribe].name}.`, r.tribe);
  engage(p, 'secours', p.tribes[main.tribe], B, foes, home ? [home, r] : [r], main.side, world, tick);
}

// --- La bataille ---

function engage(p: People, kind: Battle['kind'], A: Tribe, B: Tribe, sideA: Army[], sideB: Army[], angle: number, world: World, tick: number): void {
  const W = world.width;
  const r = kind === 'assaut' ? B.reach + 0.02 : kind === 'secours' ? siegeCamp(B) + 0.08 : Math.max(FIELD, B.reach + 0.16);
  if (kind === 'plaine' || kind === 'secours') angle = dryShore(world, B, angle, r);
  // On dort au camp, on se range avant l'aube, on se bat au matin.
  const hour = localHour(tick, B.campX, W);
  const start = tick + Math.round(((8 - hour + 24) % 24) || 1);
  const file = new Map<number, number>();
  for (const o of [...sideA, ...sideB]) o.men.filter((i) => fit(p, i)).forEach((i, k) => file.set(i, k % FILES));
  p.battles.push({
    id: p.nextArmy++,
    kind,
    x: (((B.campX + Math.cos(angle) * r) % W) + W) % W,
    y: B.campY + Math.sin(angle) * r,
    dx: -Math.cos(angle),
    dy: -Math.sin(angle),
    a: A.id,
    b: B.id,
    sideA: sideA.map((o) => o.id),
    sideB: sideB.map((o) => o.id),
    start,
    end: -1,
    won: false,
    startA: muster(p, sideA),
    startB: muster(p, sideB),
    deadA: 0,
    deadB: 0,
    file,
    push: 0,
    gathered: '',
  });
  for (const o of [...sideA, ...sideB]) if (o.state !== 'garnison') setState(o, 'bataille', tick);
}

/** Coups portés en une heure, par unité de force : une bataille se décide dans la journée. */
const BLOWS = 0.06;

/** Une heure de bataille : on frappe selon sa force, on reçoit selon celle d'en face, et l'on tient tant qu'on ose. */
function fight(p: People, b: Battle, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (tick < b.start) return;
  const hour = localHour(tick, b.x, world.width);
  if (hour < 7 || hour >= 19) return;
  const A = p.tribes[b.a], B = p.tribes[b.b];
  const sideA = b.sideA.map((id) => p.armies.find((a) => a.id === id)).filter((a): a is Army => !!a);
  const sideB = b.sideB.map((id) => p.armies.find((a) => a.id === id)).filter((a): a is Army => !!a);
  const ram = sideA.some((o) => p.tribes[o.tribe].found.includes('ram'));
  const cover = b.kind === 'assaut' ? rampart(B, ram, Math.max(0, ...sideA.map(toolOf)) as 0 | 1 | 2) + 1.3 * digs(B, A) : 1;
  for (const o of [...sideA, ...sideB]) spendShells(p.tribes[o.tribe], o.men.length);
  const sa = might(p, sideA, sideB), sb = might(p, sideB, sideA) * 1.1;
  const before = { a: sideA[0] ? sideA[0].captain : -1, b: sideB[0] ? sideB[0].captain : -1 };
  if (tick === b.start || b.kind === 'assaut') {
    // Avant le choc, les flèches et les pierres ; du haut d'un rempart, elles tombent tout le jour. Des cavaliers traversent vite.
    const kitA = kitOf(sideA), kitB = kitOf(sideB), nA = muster(p, sideA), nB = muster(p, sideB);
    const ride = (side: Army[], n: number) => 1 - 0.4 * Math.min(1, side.reduce((s, o) => s + o.mounted, 0) / Math.max(1, n));
    const long = b.kind === 'assaut' ? 0.35 : 1;
    b.deadB += strike(p, sideB, A, (long * volley(loaded(A, kitA), kitB, nB, drilled(p, sideA)) * (drilled(p, sideA) ? 1 : ride(sideB, nB))) / cover, rng, tick, boltShare(kitA));
    b.deadA += strike(p, sideA, B, long * volley(loaded(B, kitB), kitA, nA, drilled(p, sideB)) * (drilled(p, sideB) ? 1 : ride(sideA, nA)) * Math.sqrt(cover), rng, tick, boltShare(kitB));
    tellBolts(p, sideB, A, chronicle, tick);
    tellBolts(p, sideA, B, chronicle, tick);
    tellShot(p, kitA, A, sideB, chronicle, tick);
    tellShot(p, kitB, B, sideA, chronicle, tick);
  }
  b.deadB += strike(p, sideB, A, (BLOWS * sa) / cover, rng, tick);
  b.deadA += strike(p, sideA, B, BLOWS * sb * cover, rng, tick);
  // Chacun apprend à se battre, et les plus hardis se font un nom.
  const nerve = (armies: Army[], home: boolean, captain: number) => {
    const c = armies[0]?.captain ?? -1;
    const fell = captain >= 0 && (!p.alive[captain] || p.health[captain] <= 0);
    // Qui a voté la guerre, ou défend une cité qui est la sienne, tient plus longtemps.
    const free = armies[0] && p.tribes[armies[0].tribe].rule === 'citoyens';
    return 0.24 + (c >= 0 ? 0.2 * (1 - p.caution[c]) : 0) + (home ? 0.08 : 0) + (free ? 0.05 : 0) + 0.08 * (fell ? 0 : standingAs(p, c, 'capitaine')) - (fell ? 0.12 : 0);
  };
  const lostA = 1 - muster(p, sideA) / Math.max(1, b.startA), lostB = 1 - muster(p, sideB) / Math.max(1, b.startB);
  const brokenA = lostA >= nerve(sideA, false, before.a), brokenB = lostB >= nerve(sideB, true, before.b);
  // La ligne recule du côté de qui faiblit (devant un rempart, elle ne bouge pas).
  if (b.kind !== 'assaut') b.push = Math.max(-0.1, Math.min(0.1, 0.35 * (lostB - lostA)));
  // On ne se bat pas la nuit : au soir, celui qui a le plus perdu s'en va.
  const spent = hour >= 18;
  if (!brokenA && !brokenB && !spent && sideA.length && sideB.length) return;
  const won = !sideB.length || (sideA.length > 0 && (brokenA === brokenB ? lostA < lostB : brokenB));
  // On frappe surtout dans le dos : les fuyards tombent, plus encore devant des cavaliers.
  const [winners, losers] = won ? [sideA, sideB] : [sideB, sideA];
  const riders = winners.reduce((s, o) => s + o.mounted, 0) / Math.max(1, muster(p, winners));
  const chase = muster(p, losers) * (0.05 + 0.12 * Math.min(1, riders)) * (won && b.kind !== 'secours' ? 0.6 : 1);
  const more = strike(p, losers, won ? A : B, chase, rng, tick);
  if (won) b.deadB += more;
  else b.deadA += more;
  b.end = tick;
  b.won = won;
  for (const o of losers) o.routed = tick;
  b.gathered = gather(p, winners, losers);
  noteDeed(p, A, B, b.kind, won, [b.startA, b.startB], [b.deadA, b.deadB], tick);
  settle(p, b, A, B, sideA, sideB, world, rng, chronicle, tick, before);
}

/** La première bataille où les arquebuses comptent : ce n'est plus la même guerre. */
function tellShot(p: People, kit: Kit, by: Tribe, side: Army[], chronicle: Chronicle, tick: number): void {
  if (by.warTold & TOLD_SHOT || !by.found.includes('matchlock') || kit.arquebuses + kit.muskets < 5 || uniformOf(by)) return;
  by.warTold |= TOLD_SHOT;
  const hit = side.flatMap((a) => a.men).find((i) => p.job[i] === Job.Knight && p.woundedAt[i] === tick), first = !p.tribes.some((o) => o !== by && o.warTold & TOLD_SHOT);
  chronicle.add(tick, first
    ? `Une ligne de fumée, un seul bruit, et la moitié du premier rang est par terre. ${hit !== undefined ? `${p.names[hit]} portait la plus belle armure du pays, et celui qui a tiré vendait des légumes au printemps.` : 'Ceux d’en face n’ont pas vu qui avait tiré.'} Les arquebuses de la tribu ${by.name} viennent de changer la guerre.`
    : `Les arquebusiers de la tribu ${by.name} tirent leur première bataille. On ne s’entend plus, on ne se voit plus, et l’on avance quand même.`, by.id);
}

/** Tirent-ils par rangs, chacun son tour ? Un cheval au galop n'a alors plus le temps d'arriver. */
const drilled = (p: People, side: Army[]) => side.some((o) => p.tribes[o.tribe].found.includes('salvo') && o.kit.arquebuses + o.kit.muskets >= 4);

/** La première fois qu'un inconnu à pied abat un chevalier de loin, tout le monde en parle. */
function tellBolts(p: People, side: Army[], by: Tribe, chronicle: Chronicle, tick: number): void {
  if (by.warTold & TOLD_BOLT || !by.found.includes('crossbow') || by.age >= 10) return;
  const hit = side.flatMap((a) => a.men).find((i) => p.job[i] === Job.Knight && p.woundedAt[i] === tick && p.health[i] <= 0.3);
  if (hit === undefined) return;
  by.warTold |= TOLD_BOLT;
  chronicle.add(tick, `Un trait court part d'un rang de gens à pied et traverse la cotte de ${p.names[hit]}. Il faut quinze ans pour faire un chevalier, et un mois pour faire un arbalétrier : chez les seigneurs, on dit que cette arme est une honte.`, by.id);
}

/** Des coups tombent sur ce camp (`bolt` : la part de carreaux d'arbalète). Renvoie le nombre de morts. */
function strike(p: People, side: Army[], by: Tribe, hits: number, rng: Rng, tick: number, bolt = 0): number {
  const standing = side.flatMap((a) => a.men.filter((i) => fit(p, i)));
  const guard = guardOf(kitOf(side), standing.length, bolt);
  let dead = 0;
  for (let n = Math.floor(hits) + (rng.chance(hits % 1) ? 1 : 0); n > 0 && standing.length; n--) {
    const i = standing[rng.int(standing.length)];
    if (!fit(p, i) || (guard > 0 && rng.chance(guard))) continue;
    p.health[i] = rng.chance(0.16) ? 0 : p.health[i] - (0.3 + rng.next() * 0.5) * (knowsArt(p.tribes[p.tribe[i]], 'corps', 2) ? 0.75 : 1);
    // Sous la cotte de mailles, un chevalier tombe plus souvent assommé que mort.
    if (p.health[i] <= 0 && p.job[i] === Job.Knight && rng.chance(0.7 - 0.5 * bolt)) p.health[i] = 0.12;
    p.woundedAt[i] = tick;
    p.woundedBy[i] = by.id;
    if (p.health[i] <= 0) dead++;
  }
  if (by.modern.open) p.toll += dead;
  return dead;
}

/** Qui s'enfuit jette son bouclier, et les morts ne reprennent pas leurs armes : les vainqueurs ramassent. En mots, ce qu'ils ont pris. */
function gather(p: People, winners: Army[], losers: Army[]): string {
  const to = winners[0];
  if (!to) return '';
  const all = noKit();
  let metal = 0;
  for (const o of losers) {
    const part = Math.min(0.8, 0.2 + 1 - muster(p, [o]) / Math.max(1, o.size));
    addKit(all, dropKit(o.kit, part));
    metal += o.armed * part;
    o.armed *= 1 - part;
  }
  // Un char sans son attelage ne se ramène pas : on garde les chevaux.
  to.loot.horses += TEAM * all.chariots;
  all.chariots = 0;
  addKit(to.loot.kit, all);
  to.loot.arms += metal;
  const words = kitWords(all, metal);
  return uniformOf(p.tribes[to.tribe]) ? words.replace(/mousquet/g, 'fusil') : words;
}

function settle(p: People, b: Battle, A: Tribe, B: Tribe, sideA: Army[], sideB: Army[], world: World, rng: Rng, chronicle: Chronicle, tick: number, was: { a: number; b: number }): void {
  const main = sideA.find((o) => o.lead === o.id) ?? sideA[0];
  const winners = b.won ? sideA : sideB;
  gain(p, A, B, b.won ? 1 : -1);
  ransomed(p, winners, b.won ? sideB : sideA, b.won ? A : B, chronicle, tick);
  const hero = winners[0]?.captain ?? -1;
  if (hero >= 0 && p.health[hero] > 0) honor(p, hero, 0.5, b.won ? 'a gagné une bataille' : 'a repoussé une armée');
  faced(p, b.won ? was.a : was.b, b.won ? was.b : was.a, chronicle, tick);
  // Les premiers rangs aussi se font un nom.
  for (const o of winners) for (const i of o.men) if (fit(p, i)) honor(p, i, 0.03);
  const fallen = (c: number) => (c >= 0 && p.health[c] <= 0 ? ` ${p.names[c]} ${p.sex[c] ? 'est tombé' : 'est tombée'} à la tête des siens.` : '');
  const dead = b.deadA + b.deadB, beaten = b.won ? b.deadB : b.deadA;
  const toll = `${dead ? `${dead} mort${dead > 1 ? 's' : ''}, ${beaten === dead ? 'chez les vaincus' : beaten ? `dont ${beaten} chez les vaincus` : 'chez les vainqueurs'}` : 'Beaucoup de blessés, pas un mort'}.${b.gathered ? ` Les vainqueurs ramassent ${b.gathered}.` : ''}${corpsFought(p, winners, true, b.kind !== 'assaut' ? '' : b.won ? 'dehors' : 'dedans')}`;
  corpsFought(p, b.won ? sideB : sideA, false);
  const names = (armies: Army[]) => list([...new Set(armies.map((o) => p.tribes[o.tribe].name))]);
  const who = (armies: Army[]) => `${new Set(armies.map((o) => o.tribe)).size > 1 ? 'les tribus' : 'la tribu'} ${names(armies)}`;
  const sa = might(p, sideA), sb = might(p, sideB) * 1.1;

  if (b.kind === 'plaine') {
    chronicle.add(tick, `Bataille devant ${homeOf(B)}, ${b.startA} contre ${b.startB} : ${b.won ? `${who(sideA)} ${new Set(sideA.map((o) => o.tribe)).size > 1 ? 'enfoncent' : 'enfonce'} les défenseurs` : `les défenseurs tiennent bon, et l'armée de la tribu ${A.name} s'enfuit`}. ${toll}${fallen(was.a)}${fallen(was.b)}`, b.won ? A.id : B.id);
    if (!main) return;
    if (!b.won) prisoners(p, b, sideA, B, rng, chronicle, tick);
    if (!b.won) return void (remember(B, A, 'attaque', -0.4, 'ils ont attaqué notre village', tick, 1.5), remember(A, B, 'repousse', -0.4, 'ils nous ont battus', tick, 1), recall(p, main.lead, tick));
    // Ce qui reste des défenseurs court se mettre à l'abri du rempart.
    const dug = digs(B, A);
    if ((B.wall >= 0.5 || dug >= 0.5) && sb * (rampart(B, false) + 1.3 * dug) > 0.8 * sa) {
      besiege(main, B, sideA, world, tick);
      if (muddy(B, A)) return tellMud(p, A, B, chronicle, tick);
      return void chronicle.add(tick, `Les survivants ferment les portes derrière eux : le siège ${ofHome(B)} commence.`, A.id);
    }
    return capture(p, main, B, sa, sb, '', rng, chronicle, tick);
  }
  if (b.kind === 'assaut') {
    if (b.won) {
      chronicle.add(tick, `${muddy(B, A) ? 'Un sifflet, à l’aube, et tout le monde sort de terre' : 'L\'assaut est donné'}, ${b.startA} contre ${b.startB} : l'armée de la tribu ${A.name} passe ${muddy(B, A) ? 'les tranchées' : 'le rempart'} ${ofHome(B)}. ${toll}${fallen(was.a)}${fallen(was.b)}`, A.id);
      return main && capture(p, main, B, sa, sb, '', rng, chronicle, tick);
    }
    const again = main && main.food > 0 && sa > 0.8 * sb && p.caution[main.captain] < 0.6;
    chronicle.add(tick, `${muddy(B, A) ? `Un sifflet, à l’aube, et la tribu ${A.name} sort de ses tranchées devant ${homeOf(B)}. On n’atteint pas les barbelés` : `La tribu ${A.name} monte à l'assaut du rempart ${ofHome(B)} et n'arrive pas à passer`}. ${toll}${fallen(was.a)}${fallen(was.b)}${again ? ' Le siège continue.' : ' Le siège est levé.'}`, B.id);
    if (!main) return;
    if (again) {
      besiege(main, B, sideA, world, tick);
      main.patience = tick + 12 * TICKS_PER_DAY;
    } else recall(p, main.lead, tick);
    return;
  }
  // Une armée de secours est tombée sur les assiégeants.
  const helpers = sideB.filter((o) => o.state !== 'garnison');
  for (const h of helpers) {
    const H = p.tribes[h.tribe];
    remember(B, H, 'secours', 0.7, 'ils sont venus nous défendre', tick, 1.2);
    if (B.overlord === H.id) B.strain = Math.max(0, B.strain - 0.2);
    turnBack(h, tick);
  }
  const outcome = b.won
    ? `l'armée de la tribu ${A.name} repousse ceux qui venaient au secours de la tribu ${B.name}`
    : `${who(helpers.length ? helpers : sideB)} et les assiégés mettent en fuite l'armée de la tribu ${A.name}. Le siège est levé`;
  chronicle.add(tick, `Bataille ${muddy(B, A) ? 'devant les tranchées' : 'au pied du rempart'} ${ofHome(B)}, ${b.startA} contre ${b.startB} : ${outcome}. ${toll}${fallen(was.a)}${fallen(was.b)}`, b.won ? A.id : B.id);
  if (!main) return;
  if (b.won) besiege(main, B, sideA, world, tick);
  else recall(p, main.lead, tick);
}

/** Les chevaliers vaincus ne sont ni tués ni mis aux champs : on attend que les leurs paient (voir castles.ts). */
function ransomed(p: People, winners: Army[], losers: Army[], to: Tribe, chronicle: Chronicle, tick: number): void {
  const host = winners.find((a) => a.tribe === to.id);
  const taken = host ? takeKnights(p, losers.flatMap((a) => a.men), to, tick) : [];
  if (!host || !taken.length) return;
  const abroad = host.state !== 'garnison', from = p.tribes[p.tribe[taken[0]]].name;
  for (const a of losers) a.men = a.men.filter((i) => !taken.includes(i));
  for (const i of taken) enslave(p, i, to, abroad ? host.id : -1, tick);
  if (abroad) host.captives.push(...taken);
  else for (const i of taken) (p.x[i] = p.targetX[i] = to.campX), (p.y[i] = p.targetY[i] = to.campY);
  chronicle.add(tick, `${list(taken.map((i) => p.names[i]))} ${taken.length > 1 ? 'sont tombés' : p.sex[taken[0]] ? 'est tombé' : 'est tombée'} de cheval au milieu des ennemis. Personne ne ${taken.length > 1 ? 'les' : p.sex[taken[0]] ? 'le' : 'la'} tue : la tribu ${to.name} fait savoir à la tribu ${from} ce que coûte ${taken.length > 1 ? 'leur' : 'sa'} liberté.`, to.id);
}

/** L'armée qui fuit laisse ses blessés : ceux qu'elle attaquait les gardent. */
function prisoners(p: People, b: Battle, side: Army[], B: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const fallen = side.flatMap((a) => a.men.filter((i) => p.alive[i] && p.health[i] > 0 && !fit(p, i) && rng.chance(0.5)));
  const kept = keepWounded(p, fallen, B, tick);
  if (kept) chronicle.add(tick, `La tribu ${B.name} relève ${kept} blessé${kept > 1 ? 's' : ''} que la tribu ${p.tribes[b.a].name} a laissé${kept > 1 ? 's' : ''} sur le terrain, et ${kept > 1 ? 'les garde captifs' : 'le garde captif'}.`, B.id);
}

/** Ceux que l'armée ramène avec elle, pour la chronique. */
const led = (A: Tribe, n: number) =>
  n ? ` Elle emmène ${n > 1 ? `${n} personnes, qui ne sont plus libres` : 'une personne, qui n’est plus libre'}${firstCaptives(A) ? ' : ce sont ses premiers captifs, et ils cultiveront ses champs' : ''}.` : '';

/** Ce que coûte la défaite à ceux qui gardent leurs champs. */
export const price = (B: Tribe) => (B.bond === 'alliance' ? `des soldats pour ses prochaines guerres : la tribu ${B.name} devient son alliée, de gré ou de force` : `une part de chaque récolte : la tribu ${B.name} devient sa vassale`);

/** Le village est pris : on le soumet si l'on sait gouverner, sinon on le vide. */
function capture(p: People, a: Army, B: Tribe, sa: number, sb: number, how: string, rng: Rng, chronicle: Chronicle, tick: number): void {
  const A = p.tribes[a.tribe];
  const host = party(p, a.id);
  const home = garrisonOf(p, B);
  if (home) disband(p, home);
  const chief = leaderOf(p, A);
  gain(p, A, B, 1.5);
  if (chief >= 0) honor(p, chief, 0.3, B.city ? `a pris ${B.city}` : 'a pris un village ennemi');
  const fell = how ? `${B.city || `Le village de la tribu ${B.name}`} tombe ${how}. ` : '';
  const joined = adopt(p, A, B, 14, tick);
  if (joined) {
    noteDeed(p, A, B, 'prise', true, [0, 0], [0, 0], tick);
    chronicle.add(tick, `${fell}De la tribu ${B.name}, il ne restait que ${joined} personnes : trop peu pour refaire un village. La tribu ${A.name} les emmène et leur donne une place chez elle.`, A.id);
    return recall(p, a.id, tick);
  }
  // Pris d'assaut, le village tombe avant le château ; par la faim, les deux ouvrent ensemble.
  const starved = how.startsWith('par') || how === 'sans combat';
  const held = !starved && holdsOut(B, host.some((o) => p.tribes[o.tribe].found.includes('ram')), rng, toolOf(a));
  if (!held && conquers(p, A, B, sa, sb, rng)) {
    // Qui a résisté paie aussi de sa personne ; ceux qui se sont soumis sans combattre n'ont pas connu cela.
    // (Une cité qui en fait des alliés les laisse libres.)
    const captives = A.rule !== 'chef' || bygone(A) || over(A, 'captifs') ? [] : takeCaptives(p, A, B, a.men.length / 2, a.id, rng, tick);
    a.captives.push(...captives);
    noteDeed(p, A, B, 'prise', true, [0, 0], [0, 0], tick);
    const L = conquestFor(p, A, B);
    submit(p, B, L, 'conquête', tick);
    if (L !== A) remember(L, A, 'aide', 0.4, `ils ont pris ${homeOf(B)} pour nous`, tick, 1.2);
    burnBooks(B, A, 0.15);
    if (captives.length) remember(B, A, 'chaines', -0.4, 'ils ont emmené des nôtres', tick, 1);
    chronicle.add(tick, `${fell}La tribu ${A.name} prend ${homeOf(B)}${L !== A ? `, et en remet les clefs à la tribu ${L.name}, dont c’était la guerre` : ''}. ${bygone(A) && bygone(B) ? `On y change les drapeaux et les noms de rues, puis on demande ${price(B)}.` : `Au lieu de le vider, elle lui laisse ses champs contre ${price(B)}.`}${led(A, captives.length)}`, A.id);
    burnLair(p, A, B, chronicle, tick);
    putBack(p, A, B, chronicle, tick);
    return recall(p, a.id, tick);
  }
  noteDeed(p, A, B, 'sac', true, [0, 0], [0, 0], tick);
  // Le butin : ce que des bras, des chevaux et des navires peuvent rapporter.
  const hands = host.reduce((s, o) => s + o.men.length + 2 * o.mounted, 0);
  const carry = hands * 12 * (a.path.some((s) => s.sea) ? 2.5 : 1);
  const taken = Math.min(0.6 * (B.grain + B.store), carry), part = taken / Math.max(1e-6, B.grain + B.store);
  B.grain *= 1 - part;
  B.store *= 1 - part;
  B.reserved = Math.min(B.reserved, B.grain);
  const herd = Math.floor(B.herd * 0.5), horses = Math.floor(B.horses * 0.7);
  B.herd -= herd;
  B.horses -= horses;
  // Et les armes du village : on ne laisse pas à un ennemi de quoi se venger.
  const arms = 0.5 * B.arms, kit = dropKit(B.kit, 0.5);
  B.arms -= arms;
  a.loot.arms += arms;
  addKit(a.loot.kit, kit);
  // L'argent et les belles choses tiennent peu de place : on fouille les maisons.
  // Ce qui est écrit sur un papier ne s'emporte pas (voir charter.ts).
  const silver = (B.credit ? 0.25 : 0.6) * B.silver;
  B.silver -= silver;
  a.loot.silver = (a.loot.silver ?? 0) + silver;
  const fine = GOOD_LIST.filter((g) => GOODS[g].price > 2 && enjoys(B, g));
  a.loot.goods = plunder(B, 0.6);
  const books = burnBooks(B, A, 0.6);
  takeRelic(p, B, A, chronicle, tick);
  lootArt(B, A, chronicle, tick);
  if (hasWork(p, B, 'monastere') || hasWork(p, B, 'sanctuaire')) banish(p, A, `a laissé ses ${troops(A)} forcer le sanctuaire de ${B.city || `la tribu ${B.name}`}`, chronicle, tick, 0.5, rng);
  B.wall *= 0.6;
  B.granary *= 0.6;
  wreckShops(B, 0.4, 'pillage', rng, chronicle, tick);
  wreck(p, B, 0.3, rng, chronicle, tick, 'après le passage de l’ennemi');
  for (const o of host) {
    const share = o.men.length / Math.max(1, host.reduce((s, x) => s + x.men.length, 0));
    o.loot = { ...o.loot, grain: o.loot.grain + taken * share, herd: o.loot.herd + herd * share, horses: o.loot.horses + horses * share };
  }
  // Et des gens, pour qui a de quoi les nourrir et les garder.
  const captives = bygone(A) || over(A, 'captifs') ? [] : takeCaptives(p, A, B, a.men.length, a.id, rng, tick);
  a.captives.push(...captives);
  shake(B, 0.5);
  remember(B, A, 'pille', -0.8, 'ils ont pillé notre village', tick, 2);
  if (captives.length) remember(B, A, 'chaines', -0.6, 'ils ont emmené des nôtres', tick, 1.5);
  const parts = [taken > 5 ? 'le grain' : '', herd ? `${herd} bête${herd > 1 ? 's' : ''}` : '', horses ? `${horses} ${horses > 1 ? 'chevaux' : 'cheval'}` : '', arms >= 2 ? `${Math.floor(arms)} armes de métal` : '', silver > 20 ? 'l’argent' : '', ...fine.slice(0, 2).map((g) => GOODS[g].the)].filter(Boolean);
  chronicle.add(tick, `${fell}La tribu ${A.name} pille ${homeOf(B)}${parts.length ? ` et emporte ${list(parts)}` : ''}. ${B.wall > 0.2 ? 'Elle abat un pan du rempart et brûle le grenier' : 'Elle brûle le grenier'}${books >= STEPS[0] ? bygone(B) ? ', et la bibliothèque flambe toute la nuit' : ', et des années de tablettes finissent en morceaux' : ''}.${led(A, captives.length)}`, A.id);
  if (held) {
    const lord = leaderOf(p, B);
    if (lord >= 0) honor(p, lord, 0.4, 'a tenu son château');
    chronicle.add(tick, `Mais ${lord >= 0 ? p.names[lord] : 'son seigneur'} s’est enfermé${lord >= 0 && !p.sex[lord] ? 'e' : ''} dans son château avec les siens, et personne n’a pu y entrer : la tribu ${B.name} n’obéira pas à la tribu ${A.name}.`, B.id);
  } else {
    const burnt = sackCastle(p, B);
    if (burnt) chronicle.add(tick, burnt.trim(), B.id);
    A.wonOver = B.id;
  }
  burnLair(p, A, B, chronicle, tick);
  recall(p, a.id, tick);
}

// --- Où se tient chacun, et ce qu'il fait ---

const noise = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/** Les premiers de la liste sont à cheval, les suivants sur des chars, les autres à pied. */
const horsed = (a: Army) => {
  const riders = Math.min(a.men.length, Math.floor(a.mounted));
  return { riders, cars: Math.min(a.men.length - riders, Math.floor(a.kit.chariots)) };
};

/** À quelle distance de la tête de la colonne marche le k-ième : un cheval prend de la place, un attelage encore plus. */
function behind(k: number, riders: number, cars: number): number {
  const pairs = (n: number) => Math.ceil(n / 2);
  if (k < riders) return Math.floor(k / 2) * 0.05;
  if (k < riders + cars) return pairs(riders) * 0.05 + Math.floor((k - riders) / 2) * 0.1;
  return pairs(riders) * 0.05 + pairs(cars) * 0.1 + Math.floor((k - riders - cars) / 2) * 0.028;
}

function place(p: People, a: Army, W: number, tick: number): void {
  const { riders, cars } = horsed(a), ahorse = riders + cars;
  const b = lineOf(p, a, tick);
  const T = p.tribes[a.target];
  const hour = localHour(tick, a.x, W);
  const night = hour < DAWN - 1 || hour >= DUSK + 1;
  const fleeing = a.routed >= 0 && tick - a.routed < ROUT;
  const pace = fleeing ? 1.4 * STRIDE : STRIDE;
  /** Chacun rejoint sa place à pied : personne ne saute d'un endroit à l'autre, ni ne glisse en dormant. */
  const put = (i: number, x: number, y: number, act: Action, afloat = false) => {
    let dx = x - p.x[i];
    dx -= Math.round(dx / W) * W;
    const dy = y - p.y[i], far = Math.hypot(dx, dy);
    const f = afloat || far <= pace ? 1 : pace / far;
    p.x[i] = p.targetX[i] = (((p.x[i] + dx * f) % W) + W) % W;
    p.y[i] = p.targetY[i] = p.y[i] + dy * f;
    const resting = act === Action.Sleep || act === Action.Fallen;
    p.action[i] = fleeing && far > 0.01 ? Action.Flee : resting && far > 0.01 ? Action.March : act;
  };
  if (b) {
    const first = b.sideA.includes(a.id);
    const order = first ? b.sideA : b.sideB;
    // Plusieurs armées du même côté se rangent les unes à côté des autres.
    const slot = order.indexOf(a.id), wide = (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * 0.4;
    const s = first ? -1 : 1;
    const engaged = tick >= b.start;
    // Qui tombe reste où il est tombé ; dans sa file, celui de derrière prend sa place.
    const files: number[][] = Array.from({ length: Math.max(1, Math.min(FILES, a.men.length - ahorse)) }, () => []);
    a.men.forEach((i, k) => {
      if (!fit(p, i) || p.action[i] === Action.Fallen) p.action[i] = Action.Fallen;
      else if (k >= ahorse) files[(b.file.get(i) ?? i) % files.length].push(i);
      else {
        // Chevaux et chars se tiennent aux deux ailes, là où ils ont la place de tourner.
        const n = Math.floor(k / 2), col = n % 3, row = Math.floor(n / 3), room = k < riders ? 0.05 : 0.09;
        const side = wide + (k % 2 ? 1 : -1) * (files.length * 0.017 + 0.06 + col * room);
        const deep = b.push + s * ((engaged ? 0.03 : 0.1) + row * 0.1);
        put(i, b.x + b.dx * deep - b.dy * side, b.y + b.dy * deep + b.dx * side, engaged && !row ? Action.Fight : Action.Defend);
      }
    });
    // Une file vide laisserait un trou dans la ligne : le dernier de la plus longue vient le boucher.
    files.forEach((men, col) => {
      const long = files.reduce((x, y) => (y.length > x.length ? y : x));
      if (men.length || long.length < 2) return;
      const i = long.pop()!;
      b.file.set(i, col);
      men.push(i);
    });
    files.forEach((men, col) =>
      men.forEach((i, row) => {
        const side = wide + (col - (files.length - 1) / 2) * 0.034 + (noise(i) - 0.5) * 0.012;
        const deep = b.push + s * ((engaged ? 0.021 : 0.07) + row * 0.036 + (noise(i * 1.7) - 0.5) * 0.01);
        // Les deux premiers rangs frappent, les autres poussent derrière et attendent leur tour.
        put(i, b.x + b.dx * deep - b.dy * side, b.y + b.dy * deep + b.dx * side, engaged && row < 2 ? Action.Fight : Action.Defend);
      }),
    );
    return;
  }
  if (a.state === 'marche' || a.state === 'retour') {
    const halt = night && !along(a, a.gone)[2];
    // Les captifs suivent, en file, derrière ceux qui les ont pris.
    a.captives.forEach((i, k) => {
      const [x, y, sea] = along(a, a.gone - behind(a.men.length + 1, riders, cars) - 0.03 - k * 0.022);
      put(i, x, y, halt ? Action.Sleep : Action.March, sea);
    });
    a.men.forEach((i, k) => {
      // Deux par deux, le long du chemin ; la nuit, on dort au bord.
      const at = a.gone - behind(k, riders, cars);
      const [x, y, sea] = along(a, at);
      // La queue de la colonne attend son tour de partir, sans s'entasser au même point.
      if (at < 0) return put(i, x + (noise(i) - 0.5) * 0.3, y + (noise(i * 2.3) - 0.5) * 0.24, halt ? Action.Sleep : Action.March);
      const side = sea ? 0 : (k % 2 ? 1 : -1) * (halt ? 0.03 + 0.03 * noise(i) : k < riders ? 0.024 : k < ahorse ? 0.045 : 0.017);
      put(i, x + side, y + side * 0.6, halt ? Action.Sleep : Action.March, sea);
    });
    return;
  }
  /** Au camp : les blessés sont couchés, les autres dorment la nuit et veillent le jour. */
  const rest = (i: number, day: Action) => (!fit(p, i) ? Action.Fallen : night ? Action.Sleep : day);
  if (a.state === 'garnison') {
    a.men.forEach((i, k) => {
      const on = fit(p, i) && (night ? k % 4 === 0 : k % 2 === 0);
      const ang = (k / a.men.length) * Math.PI * 2 + 0.3;
      if (on) put(i, a.x + Math.cos(ang) * (T.reach - 0.02), a.y + Math.sin(ang) * (T.reach - 0.02) * 0.86, Action.Defend);
      else put(i, a.x + (noise(i) - 0.5) * 0.4, a.y + (noise(i * 2.3) - 0.5) * 0.3, rest(i, Action.Defend));
    });
    return;
  }
  // Devant le village : les tentes, et des postes de garde tout autour.
  // La veille d'une bataille, on reste encore au camp.
  const siege = a.state === 'siège' || (a.state === 'bataille' && T.besieged === a.lead);
  a.men.forEach((i, k) => {
    if (siege && !night && k % 3 === 0 && fit(p, i)) {
      const ang = a.side + ((k / a.men.length) * 2 - 1) * 2.2;
      put(i, T.campX + Math.cos(ang) * (T.reach + 0.12), T.campY + Math.sin(ang) * (T.reach + 0.08), Action.Besiege);
    } else put(i, a.x + (noise(i) - 0.5) * 0.38, a.y + (noise(i * 2.3) - 0.5) * 0.3, rest(i, siege ? Action.Besiege : Action.Defend));
  });
}

/** L'heure d'un soldat : il mange avec les siens, boit en route, et reste à son poste. */
export function soldierHour(p: People, i: number, t: Tribe, hours: number, climate: Climate, tile: number, rng: Rng): void {
  const a = p.armies.find((o) => o.id === p.army[i]);
  if (!a) return void (p.army[i] = -1);
  p.thirst[i] = Math.min(p.thirst[i], 0.25);
  p.loneliness[i] = p.boredom[i] = 0;
  if (p.hunger[i] < 0.45) return;
  const want = 0.4;
  if (a.state === 'garnison') {
    const fromStore = Math.min(t.store, want), fromGrain = Math.min(t.grain, want - fromStore);
    t.store -= fromStore;
    t.grain -= fromGrain;
    p.hunger[i] = Math.max(0, p.hunger[i] - 1.5 * (fromStore + fromGrain));
  } else if (a.food >= want) {
    a.food -= want;
    p.hunger[i] = Math.max(0, p.hunger[i] - 1.5 * want);
  } else if (rng.chance(0.12 * hours * climate.plants[tile])) p.hunger[i] = Math.max(0, p.hunger[i] - 0.4);
}

/** Ce qu'il fait, en mots, pour sa fiche. */
export function soldierReason(p: People, i: number, tick: number): string {
  const a = p.armies.find((o) => o.id === p.army[i]);
  if (!a) return '';
  if (isCaptive(p, i)) return `est emmené${p.sex[i] ? '' : 'e'} de force par l’armée de la tribu ${p.tribes[a.tribe].name}`;
  const E = p.tribes[a.enemy].name, n = a.men.length - 1, T = p.tribes[a.target];
  const crowd = i === a.captain ? `à la tête de ${n} autres` : `avec ${n} autres`;
  if (p.health[i] <= 0.3) return 'est à terre, blessé au combat';
  if (p.action[i] === Action.Flee) return `fuit devant la tribu ${E}`;
  if (inBattle(p, a) && !p.battles.some((b) => b.end < 0 && tick >= b.start && (b.sideA.includes(a.id) || b.sideB.includes(a.id)))) return `se prépare à se battre contre la tribu ${E}, ${crowd}`;
  if (a.state === 'bataille' || inBattle(p, a)) return `se bat contre la tribu ${E}, ${crowd}`;
  if (a.state === 'garnison') return `défend ${homeOf(T)} contre la tribu ${E}`;
  if (a.state === 'retour') return `rentre de la guerre contre la tribu ${E}, ${crowd}`;
  if (a.state === 'siège') return `assiège ${homeOf(T)}, ${crowd}`;
  return a.aid ? `va au secours de la tribu ${T.name}, ${crowd}` : `marche contre la tribu ${E}, ${crowd}`;
}

/** Celui qui prend ou reçoit des chevaux apprend à les tenir. */
export function learnHorses(p: People, t: Tribe): void {
  if (t.found.includes('horse')) return;
  const best = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 14 && p.kHerd[i] >= KNOWS).sort((a, b) => p.curiosity[b] - p.curiosity[a])[0];
  if (best !== undefined) learn(p, best, 'horse', 0.6);
}

// --- Ce que l'affichage montre ---

export interface ArmyView {
  id: number;
  tribe: number;
  enemy: number;
  target: number;
  aid: boolean;
  state: ArmyState;
  x: number;
  y: number;
  men: number;
  mounted: number;
  captain: string;
  /** Vivres, en jours ; jours depuis le début de ce qu'elle fait. */
  food: number;
  days: number;
  /** Quand elle est en mer : ses navires (x, y, cap x, cap y, et ainsi de suite), et s'ils ont une voile. */
  fleet: number[];
  /** Dans les airs : où en est le premier avion à cette heure, vers où il vole, ce qu'il lui reste à voler, et combien le suivent. */
  air?: { x: number; y: number; dx: number; dy: number; left: number; tick: number; planes: number } | null;
  sail: boolean;
  /** Elle a des béliers pour battre la porte. */
  ram: boolean;
  /** Un trébuchet tire sur le rempart. */
  engine: boolean;
  /** Ses canons en place devant un rempart. */
  guns: number;
  /** Au temps des usines : l'habit, ce qui roule et vole avec elle, si ses navires fument, et si l'on s'est enterré en face. */
  dress: Uniform;
  park: Park;
  steam: boolean;
  dug: boolean;
  /** Ce qu'il lui reste à parcourir, pour le tracer (x, y, x, y…). */
  ahead: number[];
}

export interface BattleView {
  id: number;
  kind: Battle['kind'];
  x: number;
  y: number;
  a: number;
  b: number;
  start: number;
  end: number;
  won: boolean;
  men: [number, number];
  dead: [number, number];
}

function flown(a: Army, tick: number): ArmyView['air'] {
  const k = a.path.findIndex((s) => s.at >= a.gone && s.air), u = a.path[k - 1], v = a.path[k];
  if (!u || !v) return null;
  const len = Math.max(1e-6, v.at - u.at), [x, y] = along(a, a.gone);
  return { x, y, dx: (v.x - u.x) / len, dy: (v.y - u.y) / len, left: v.at - a.gone, tick, planes: Math.min(7, Math.ceil(a.men.length / 24)) };
}

export function armyViews(p: People, tick: number): ArmyView[] {
  return p.armies.map((a) => {
    const moving = a.state === 'marche' || a.state === 'retour';
    const aboard = moving && along(a, a.gone)[2];
    const fleet: number[] = [], air = aboard && a.air ? flown(a, tick) : null;
    // L'un derrière l'autre. Pendant une bataille en mer, c'est elle que l'on dessine.
    for (let s = 0; aboard && !air && !heldAtSea(p, a.id, tick) && s < shipsFor(a.men.length); s++) {
      const at = Math.max(0, a.gone - s * 0.16);
      const [x, y] = along(a, at), [fx, fy] = along(a, at + 0.05), [bx, by] = along(a, Math.max(0, at - 0.05));
      const len = Math.hypot(fx - bx, fy - by) || 1;
      fleet.push(x, y, (fx - bx) / len, (fy - by) / len);
    }
    return {
      id: a.id,
      tribe: a.tribe,
      enemy: a.enemy,
      target: a.target,
      aid: a.aid,
      state: a.state === 'garnison' && inBattle(p, a) ? 'bataille' : a.state,
      x: a.x,
      y: a.y,
      men: a.men.length,
      mounted: Math.floor(a.mounted),
      captain: p.names[a.captain] ?? '',
      food: Math.floor(a.food / Math.max(0.01, a.men.length * RATION)),
      days: Math.floor((tick - a.since) / TICKS_PER_DAY),
      fleet,
      air,
      sail: p.tribes[a.tribe].found.includes('sail'),
      ram: p.tribes[a.tribe].found.includes('ram') && p.tribes[a.tribe].age < 10,
      engine: !!a.engine,
      guns: a.guns ?? 0,
      dress: uniformOf(p.tribes[a.tribe]),
      park: a.state === 'garnison' && !inBattle(p, a) ? NO_PARK : parkOf(p.tribes[a.tribe], a.men.length),
      steam: steamed(p.tribes[a.tribe]),
      dug: (a.state === 'siège' || a.state === 'bataille') && digs(p.tribes[a.target], p.tribes[a.tribe]) > 0,
      ahead: moving ? a.path.filter((s) => s.at > a.gone).flatMap((s) => [s.x, s.y]) : [],
    };
  });
}

/** Les batailles sur terre et en mer (pour celles-ci, on compte des navires, et les noyés). */
export const battleViews = (p: People, tick: number): BattleView[] => p.battles.map((b): BattleView => ({ id: b.id, kind: b.kind, x: b.x, y: b.y, a: b.a, b: b.b, start: b.start, end: b.end, won: b.won, men: [b.startA, b.startB], dead: [b.deadA, b.deadB] })).concat(
  navalBattles(p, tick).map(({ id, start, end, fight: f }): BattleView => {
    const lost = (side: number) => f.sunk.filter((s) => s.side === side && s.at <= tick);
    return { id, kind: 'mer', x: f.x, y: f.y, a: f.a, b: f.b, start, end, won: f.won, men: [f.shipsA, f.shipsB], dead: [lost(0).length, lost(1).length] };
  }),
);

/** Tout ce qui se regarde au ralenti. */
export const fightsToWatch = (p: People, tick: number): readonly { id: number; start: number; end: number }[] => (p.seaFights.length ? [...p.battles, ...navalBattles(p, tick)] : p.battles);

/** Ce que porte un soldat, en bits. Du 9e au 16e : la direction où il regarde (voir facingOf). */
export const Gear = { Armed: 1, Mounted: 2, Aboard: 4, Helmet: 8, Captain: 16, Shield: 32, Bow: 64, Chariot: 128, Knight: 1 << 16, Mail: 1 << 17, Crossbow: 1 << 18, Pike: 1 << 19, Gun: 1 << 20, Musket: 1 << 21, Pistol: 1 << 22, Morion: 1 << 23, Habit: 1 << 24, Capote: 1 << 25, Treillis: 1 << 26, Indoors: 1 << 27, Elite: 1 << 28 } as const;
const DRESS: Record<Uniform, number> = { '': 0, habit: Gear.Habit, capote: Gear.Capote, treillis: Gear.Treillis };

/** La direction où il regarde (angle sur la carte), ou null s'il regarde où il marche. */
export const facingOf = (gear: number): number | null => ((gear >> 8) & 255 ? (((gear >> 8) & 255) - 1) * (Math.PI / 127) : null);

/** Un soldat de la troupe, sur la place d'armes. */
function paraded(t: Tribe): number {
  const dress = DRESS[uniformOf(t)], metal = metalOf(t);
  return Gear.Armed | Gear.Elite | (dress ? dress | Gear.Gun | Gear.Musket : (metal && metal !== 'copper' ? Gear.Helmet : 0) | Gear.Shield);
}

export function gearOf(p: People, tick: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const a of p.armies) {
    const metal = metalOf(p.tribes[a.tribe]), T = p.tribes[a.target];
    const moving = a.state === 'marche' || a.state === 'retour';
    const aboard = moving && along(a, a.gone)[2];
    const b = lineOf(p, a, tick);
    const s = b?.sideA.includes(a.id) ? 1 : -1;
    const dress = DRESS[uniformOf(p.tribes[a.tribe])], { riders, cars } = horsed(a), fires = Math.floor(shooters(a.kit)), muskets = Math.floor(a.kit.muskets), pistols = Math.floor(a.kit.pistols), modern = p.tribes[a.tribe].found.includes('matchlock'), bolts = fires + Math.floor(a.kit.crossbows), archers = bolts + Math.floor(a.kit.bows + a.kit.slings), pikes = p.tribes[a.tribe].found.includes('pike');
    const best = picked(p.tribes[a.tribe], a.men.length);
    a.men.forEach((i, k) => {
      // Les cavaliers et les chars devant, les archers derrière : ils ont les deux mains prises.
      const rides = k < riders, car = !rides && k < riders + cars, bow = !rides && !car && i !== a.captain && k >= a.men.length - archers;
      let g = Gear.Armed | (rides ? Gear.Mounted : car ? Gear.Chariot : 0) | (bow ? Gear.Bow : k < a.kit.shields ? Gear.Shield : 0) | (aboard ? Gear.Aboard : 0) | (k < a.armed && metal && metal !== 'copper' ? Gear.Helmet : 0) | (i === a.captain ? Gear.Captain : 0) | (p.job[i] === Job.Knight ? Gear.Knight | Gear.Helmet | (car || bow ? 0 : Gear.Shield) : 0);
      if (k < a.kit.mail) g |= Gear.Mail;
      if (bow && k >= a.men.length - fires) g |= Gear.Gun;
      else if (bow && k >= a.men.length - bolts) g |= Gear.Crossbow;
      if (g & Gear.Gun && k >= a.men.length - muskets) g |= Gear.Musket;
      if (rides && k < pistols) g = (g | Gear.Pistol) & ~Gear.Shield;
      // Le grand bouclier et le heaume restent au château : une calotte à bords relevés suffit.
      if (modern) g = (g & Gear.Helmet ? g | Gear.Morion : g) & ~Gear.Shield;
      if (pikes && !rides && !car && !bow) g = (g | Gear.Pike) & ~Gear.Shield;
      // Au temps des régiments, tout le monde porte la même chose : l'habit, et le fusil.
      if (dress) g = Gear.Armed | dress | (aboard ? Gear.Aboard : 0) | (i === a.captain ? Gear.Captain : 0) | (rides ? Gear.Mounted | Gear.Pistol : Gear.Gun | Gear.Musket);
      if (k < best) g |= Gear.Elite;
      if (!moving) {
        // Face à l'ennemi, vers le village assiégé, ou vers le dehors du rempart.
        const out = a.state === 'garnison' ? -1 : 1;
        const angle = b ? Math.atan2(b.dy * s, b.dx * s) : Math.atan2((T.campY - p.y[i]) * out, (T.campX - p.x[i]) * out);
        g |= (1 + Math.round((((angle + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * 254)) << 8;
      }
      out.set(i, g);
    });
  }
  // Ceux qui sont en mer : on voit le navire, pas eux.
  for (const t of p.tribes) for (const e of t.expeditions) if (e.state === 'mer') for (const i of e.crew) out.set(i, Gear.Aboard);
  for (const t of p.tribes) for (const c of t.convoys) if (sailing(c, tick)) for (const i of c.folk) out.set(i, Gear.Aboard);
  for (const t of p.tribes) for (const i of t.modern.aloft) out.set(i, Gear.Aboard);
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    // En temps de paix, un chevalier s'exerce autour du village, et la troupe dont on est fier fait briller ses armes.
    let proud = t.genius.corps >= 0 ? picked(t, 60) : 0;
    for (const i of p.members[t.id] ?? []) {
      if (p.job[i] === Job.Knight && p.alive[i] && p.army[i] < 0 && p.action[i] === Action.Work && (t.rank || p.joust[i])) out.set(i, Gear.Armed | (mounted(t) ? Gear.Mounted : 0) | Gear.Knight | Gear.Helmet | Gear.Shield);
      else if (proud > 0 && p.job[i] === Job.Soldier && p.alive[i] && p.army[i] < 0 && p.action[i] === Action.Work) proud--, out.set(i, paraded(t));
      else if (isOutlaw(t, i)) out.set(i, Gear.Armed | Gear.Bow);
      // À la chasse, on laisse le heaume et le bouclier à la maison.
      else if (inHunt(t, i) && p.action[i] === Action.Hunt) out.set(i, Gear.Armed | (mounted(t) ? Gear.Mounted : 0));
    }
  }
  return out;
}
