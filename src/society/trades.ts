import { OLD_JOBS, jobNames, keeps } from '../modern/oldjobs';
import { bygone, openTown } from '../modern/state';
import type { World } from '../world/world';
import { performHaul, potterCost, siteCost, smithCost, supply } from './materials';
import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { KNOWS, learn, teach } from '../mind/learning';
import { honor } from './prestige';
import { BAND_SIZE, isVillage } from './cohesion';
import { gnawed } from './companions';
import { makes } from './goods';
import { isOutlaw } from './outlaws';
import { isApart } from './roamers';
import { wantsScholars } from './scholars';
import { isCaptive, isFree, isHired } from './bondage';
import { LEVY_CAP, hasLaw, wrong } from './laws';
import { head, shake, title, vacancy, will } from './polity';
import { freedArms, leaveMill, raiseMill, wantsMill } from './mills';
import { building, raiseMonument } from './monuments';
import { guildFull, guildSkill } from './charter';
import { cloisterHour, monkPlaces } from './cloister';
import { raiseWork, workWaits, yardWaits } from './works';
import { betterWaits, raiseBetter } from './upgrades';
import { bornToIt, castleWaits, knightPlaces, mounted, raiseCastle, rideOut } from './castles';
import { forgeArms, metalOf, needsArms } from './war';
import { raiseShop, shopWaits, shopWork } from './workshops';
import { pipedWater, raiseWaterwork, wantsAqueduct, wantsCanal, wantsDrains } from './water';

/**
 * Greniers et métiers.
 * Loi du monde : le grain se garde et se compte. Un surplus peut nourrir des gens qui ne cultivent pas,
 * et ce qu'ils font (pots, outils, veille, rites, garde) rend le village plus solide.
 * Personne ne décide « il nous faut un potier » : il y a des places tant que le grenier peut les nourrir,
 * et chaque place va à ce dont le village a besoin, puis à la personne la plus douée pour cela.
 * Le chef, selon son caractère, partage le grain ou en prélève une part. Un prélèvement nourrit plus de
 * métiers, mais si les autres ont faim devant un grenier plein, la colère monte et le chef peut tout perdre.
 */
export enum Job {
  None,
  Keeper,
  Potter,
  Smith,
  Priest,
  Guard,
  Scribe,
  Sailor,
  Soldier,
  Merchant,
  Weaver,
  Scholar,
  Knight,
  Monk,
  /** Employé dans un bâtiment des temps modernes : son vrai métier est dans la colonne `craft` (voir modern/crafts.ts). */
  Worker,
}

export const JOBS = [Job.Keeper, Job.Potter, Job.Smith, Job.Priest, Job.Guard, Job.Scribe, Job.Sailor, Job.Soldier, Job.Merchant, Job.Weaver, Job.Scholar, Job.Knight, Job.Monk];

/** Nom du métier : au masculin, au féminin, au pluriel. */
export const JOB_NAMES: Record<Job, [string, string, string]> = {
  [Job.None]: ['', '', ''],
  [Job.Keeper]: ['gardien du grenier', 'gardienne du grenier', 'gardiens du grenier'],
  [Job.Potter]: ['potier', 'potière', 'potiers'],
  [Job.Smith]: ['artisan des outils', 'artisane des outils', 'artisans des outils'],
  [Job.Priest]: ['prêtre', 'prêtresse', 'prêtres'],
  [Job.Guard]: ['garde', 'garde', 'gardes'],
  [Job.Scribe]: ['scribe', 'scribe', 'scribes'],
  [Job.Sailor]: ['marin', 'marin', 'marins'],
  [Job.Soldier]: ['soldat', 'soldate', 'soldats'],
  [Job.Merchant]: ['marchand', 'marchande', 'marchands'],
  [Job.Weaver]: ['tisserand', 'tisserande', 'tisserands'],
  [Job.Scholar]: ['savant', 'savante', 'savants'],
  [Job.Knight]: ['chevalier', 'chevalière', 'chevaliers'],
  [Job.Monk]: ['moine', 'moniale', 'moines'],
  [Job.Worker]: ['ouvrier', 'ouvrière', 'ouvriers'],
};

/** Pourquoi il ou elle travaille (affiché dans sa fiche). */
export const JOB_REASONS: Record<Job, string> = {
  [Job.None]: '',
  [Job.Keeper]: 'trie le grain et veille sur le grenier',
  [Job.Potter]: 'façonne des jarres, nourri par le grenier',
  [Job.Smith]: 'fait des outils pour tout le village, nourri par le grenier',
  [Job.Priest]: 'prépare les rites, nourri par le grenier',
  [Job.Guard]: 'monte la garde, nourri par le grenier',
  [Job.Scribe]: 'compte le grain et les bêtes sur des tablettes d’argile',
  [Job.Sailor]: 'sort les bateaux, nourri par le grenier',
  [Job.Soldier]: 's’exerce au combat, nourri par le grenier',
  [Job.Merchant]: 'pèse, compte et marchande devant la porte du village',
  [Job.Weaver]: 'croise les fils sur son métier, nourri par le grenier',
  [Job.Scholar]: 'lit, observe et note, nourri par le grenier',
  [Job.Knight]: 's’exerce à cheval, la lance sous le bras',
  [Job.Monk]: 'vit au monastère : bêche, prie et recopie des livres',
  [Job.Worker]: 'travaille',
};

/** Ce que l'on bâtit en ce moment avec les bras libres. */
export type Site = '' | 'grenier' | 'temple' | 'palais' | 'rempart' | 'port' | 'monument' | 'moulin' | 'canal' | 'égouts' | 'aqueduc' | 'château' | 'ouvrage' | 'faubourg' | 'mieux' | 'atelier';

/** Un chantier en mots : ce que fait celui qui y travaille, et son nom dans la fiche de tribu. */
export const SITE_TEXT: Record<Exclude<Site, ''>, [string, string]> = {
  grenier: ['bâtit le grenier du village', 'Un grenier, bâti'],
  temple: ['bâtit le temple', 'Un temple, bâti'],
  palais: ['bâtit la grande maison du chef', 'La grande maison du chef, bâtie'],
  rempart: ['élève le rempart', 'Un rempart, élevé'],
  monument: ['taille et tire des pierres pour le monument', 'Un monument, bâti'],
  moulin: ['bâtit le moulin au bord de la rivière', 'Un moulin à eau, bâti'],
  port: ['bâtit les pontons du port', 'Un port, bâti'],
  canal: ['creuse et cure les canaux des champs', 'Des canaux, creusés'],
  égouts: ['pose les briques des égouts', 'Des égouts, posés'],
  château: ['porte la terre et les pierres du château', 'Un château, bâti'],
  ouvrage: ['travaille au grand chantier, hors les murs', 'Un ouvrage, bâti'],
  faubourg: ['bâtit au faubourg, hors les murs', 'Un bâtiment du faubourg, élevé'],
  mieux: ['refait en mieux ce qui est vieux', 'Du neuf, bâti'],
  atelier: ['bâtit un atelier pour les gens de métier', 'Un atelier, bâti'],
  aqueduc: ['bâtit les arches de l’aqueduc', 'Un aqueduc, bâti'],
};

/** Une cité : tant de monde au même endroit, avec sa grande maison et des gens de métier ; elle cesse de l'être si elle se vide. */
export const CITY_SIZE = 130;
const CITY_LOST = 90;

/** Les savoirs qu'un maître transmet à un apprenti. */
const GUILD_SKILLS = ['seal', 'writing'] as const;
/** Part des gens qu'un maître finit par former, au plus : dans l'Antiquité, à peu près une personne sur dix savait lire. */
const GUILD_SHARE = 0.06;

/** Grain qu'une personne peut garder dans de simples paniers sans perte de plus, puis avec un grenier plein. */
const LOOSE_PER_PERSON = 10;
const GRANARY_PER_PERSON = 50;
const GRAIN_PER_JAR = 3;

export function freshTrades() {
  return {
    /** Le grenier et le temple (ou palais), de 0 (rien) à 1 (achevé). */
    granary: 0,
    hall: 0,
    hallKind: '' as '' | 'temple' | 'palais',
    site: '' as Site,
    /** Rempart (0..1), nom de la cité ('' : ce n'en est pas une), dernière attaque subie. */
    wall: 0,
    city: '',
    attackedAt: -1e9,
    /** Un puits creusé au milieu du village : on y boit même quand les ruisseaux sont à sec. */
    well: false,
    /** Jarres et outils faits par les artisans. */
    jars: 0,
    tools: 0,
    /** Part de chaque récolte que le chef prélève, grain prélevé encore là, colère des autres (0..1). */
    levy: 0,
    reserved: 0,
    grudge: 0,
    /** Pas de nouveau prélèvement avant ce tick (on se souvient d'une révolte). */
    levyBan: -1e9,
    /** Métiers déjà racontés dans la chronique (un bit par métier), et achèvements racontés. */
    told: 0,
  };
}

// Les premiers bits de `told` sont ceux des métiers.
/** Les seize premiers bits : le premier de chaque métier. */
export const JOBS_TOLD = (1 << 16) - 1;
export const TOLD_GRANARY = 1 << 16;
export const TOLD_HALL = 1 << 17;
const TOLD_LEVY = 1 << 18;
const TOLD_WALL = 1 << 19;
export const TOLD_PORT = 1 << 20;

/** Ceux que le grain prélevé nourrit : les métiers et le chef. */
export const isFed = (p: People, t: Tribe, i: number) => p.job[i] !== Job.None || t.chief === i;

/** Le grain auquel cette personne a droit. */
export const grainFor = (p: People, t: Tribe, i: number) => (isFed(p, t, i) ? t.grain : Math.max(0, t.grain - t.reserved));

export function countJob(p: People, t: Tribe, job: Job): number {
  let n = 0;
  for (const i of p.members[t.id] ?? []) if (p.alive[i] && p.job[i] === job) n++;
  return n;
}

/** Combien de gens le surplus peut nourrir sans qu'ils cultivent. */
export function jobSlots(t: Tribe): number {
  if (!isVillage(t) || t.population < BAND_SIZE) return 0;
  const each = t.grain / t.population;
  if (each < 8) return 0;
  // Les champs que cultivent des captifs libèrent d'autres bras, une meule qui tourne aussi ; un marché fait vivre des gens qui ne cultivent pas.
  return Math.floor(t.population * (0.12 * Math.min(1, each / 25) + 0.35 * t.levy + 0.05 * t.market + freedArms(t) * Math.min(1, each / 25)) + 0.35 * t.captives);
}

/** Le grain qu'elle peut garder à l'abri : paniers, grenier et jarres. */
export const grainRoom = (t: Tribe) => (LOOSE_PER_PERSON + GRANARY_PER_PERSON * t.granary + 30 * t.barn) * t.population + GRAIN_PER_JAR * t.jars;

/** Part du grain perdue chaque jour : à l'abri il se garde, en trop dans des paniers il moisit et les rongeurs s'y mettent. */
export function grainLoss(p: People, t: Tribe): number {
  if (t.grain <= 0) return 0;
  const safe = grainRoom(t);
  // Un gardien surveille, des sceaux disent qui a pris quoi.
  const kept = (countJob(p, t, Job.Keeper) ? 0.0012 : 0.002) * (t.found.includes('seal') ? 0.7 : 1);
  const exposed = Math.max(0, 1 - safe / t.grain);
  return (kept + 0.006 * exposed) * gnawed(t) * (1 - 0.7 * Math.min(1, t.modern.fx.garde));
}

/** Une récolte rentre : le chef en met une part de côté, et bien plus quand ce sont des captifs ou des serviteurs qui moissonnent. */
export function takeLevy(t: Tribe, food: number, free = true): void {
  if (t.levy > 0) t.reserved += food * (free ? t.levy : Math.max(t.levy, 0.6));
}

/** Une heure de travail à son métier. */
export function performWork(p: People, i: number, t: Tribe, world: World, rng: Rng, tick = 0): void {
  honor(p, i, 0.00015);
  switch (p.job[i] as Job) {
    case Job.Potter:
      // Assez de jarres pour tous : au lieu d'user de l'argile, on refait le tas.
      if (t.jars >= 5 * t.population - 1) {
        performHaul(t, world);
        break;
      }
      if (!supply(t, world, potterCost)) break;
      t.jars = Math.min(5 * t.population, t.jars + (p.know.potwheel[i] >= KNOWS ? 0.12 * shopWork(t, 'potier') : 0.06) * guildSkill(t, Job.Potter));
      learn(p, i, 'pottery', 0.001);
      if (rng.chance(0.05)) teach(p, i, p.know.potwheel[i] >= KNOWS && rng.chance(0.5) ? 'potwheel' : 'pottery', rng);
      break;
    case Job.Smith: {
      // Sans forge, plus de métal : on taille des outils de pierre, plus lentement (voir workshops.ts).
      const forge = shopWork(t, 'forge') > 0;
      const metal = !forge ? 'polish' : p.know.iron[i] >= KNOWS ? 'iron' : p.know.bronze[i] >= KNOWS ? 'bronze' : p.know.copper[i] >= KNOWS ? 'copper' : 'polish';
      if (t.tools >= 0.5 * t.population - 1 && (metal === 'polish' || !needsArms(t))) {
        performHaul(t, world);
        break;
      }
      if (!supply(t, world, smithCost(metal !== 'polish'))) break;
      t.tools = Math.min(0.5 * t.population, t.tools + (forge ? 0.03 : 0.012) * guildSkill(t, Job.Smith) * (1 + 0.4 * t.hammers));
      if (metal !== 'polish') forgeArms(t);
      learn(p, i, metal, 0.001);
      if (rng.chance(0.05)) teach(p, i, metal, rng);
      break;
    }
    case Job.Priest:
      for (const b of t.beliefs) b.strength = Math.min(1, b.strength + 0.00004);
      break;
    case Job.Scribe:
      learn(p, i, 'writing', 0.002);
      break;
    case Job.Soldier:
      honor(p, i, 0.0001);
      break;
    case Job.Monk:
      cloisterHour(p, i, t, world.width, tick);
      break;
    case Job.Knight:
      honor(p, i, 0.0002);
      rideOut(p, i, t, world.width, tick);
      break;
    case Job.Sailor:
      // Au large, un filet nourrit deux ou trois personnes.
      if (t.found.includes('fish')) t.store += 0.05;
      learn(p, i, 'boat', 0.002);
      if (rng.chance(0.05)) teach(p, i, 'boat', rng);
      break;
  }
  // Un savoir de métier se transmet à un apprenti, choisi parmi les jeunes les plus curieux.
  for (const s of GUILD_SKILLS) {
    const k = p.know[s];
    if (k[i] < KNOWS || !rng.chance(0.004)) continue;
    let best = -1, known = 0;
    for (const j of p.members[t.id] ?? []) {
      if (p.alive[j] && k[j] >= KNOWS) known++;
      if (!p.alive[j] || p.age[j] < 12 || p.age[j] > 35 || k[j] >= 0.6) continue;
      if (best < 0 || p.curiosity[j] + k[j] > p.curiosity[best] + k[best]) best = j;
    }
    // Un maître ne forme pas tout le village : juste assez de gens pour que le métier ne se perde pas.
    if (best >= 0 && (k[best] >= KNOWS || known < Math.max(4, GUILD_SHARE * t.population))) k[best] = Math.min(k[i], k[best] + 0.35);
  }
}

/** Bâtir le grenier, le temple ou le palais avec le bois et la terre des environs. */
export function performRaise(p: People, i: number, t: Tribe, world: World, chronicle: Chronicle, tick: number): void {
  if (!supply(t, world, siteCost(world, t))) return;
  learn(p, i, 'build', 0.005);
  if (t.site === 'grenier') {
    t.granary = Math.min(1, t.granary + 0.001);
    if (t.granary >= 1 && !(t.told & TOLD_GRANARY)) {
      t.told |= TOLD_GRANARY;
      chronicle.add(tick, `La tribu ${t.name} achève son grenier : le grain y dort au sec, loin des rongeurs.`, t.id);
    }
    if (t.granary >= 1) t.site = '';
  } else if (t.site === 'monument') {
    raiseMonument(p, t, chronicle, tick);
  } else if (t.site === 'château') {
    raiseCastle(p, t, chronicle, tick);
  } else if (t.site === 'ouvrage') {
    raiseWork(p, t, chronicle, tick);
  } else if (t.site === 'faubourg') {
    raiseWork(p, t, chronicle, tick, 'yard');
  } else if (t.site === 'mieux') {
    raiseBetter(p, t, chronicle, tick);
  } else if (t.site === 'atelier') {
    raiseShop(p, t, chronicle, tick);
  } else if (t.site === 'moulin') {
    raiseMill(p, t, chronicle, tick);
  } else if (t.site === 'canal' || t.site === 'égouts' || t.site === 'aqueduc') {
    raiseWaterwork(t, chronicle, tick);
  } else if (t.site === 'port') {
    t.port = Math.min(1, t.port + 0.0005);
    if (t.port >= 1) {
      t.site = '';
      if (!(t.told & TOLD_PORT)) {
        t.told |= TOLD_PORT;
        chronicle.add(tick, `La tribu ${t.name} achève des pontons et tire ses pirogues à l'abri des vagues : elle a un port.`, t.id);
      }
    }
  } else if (t.site === 'rempart') {
    t.wall = Math.min(1, t.wall + 0.00012);
    if (t.wall >= 1) {
      t.site = '';
      if (!(t.told & TOLD_WALL)) {
        t.told |= TOLD_WALL;
        chronicle.add(tick, `La tribu ${t.name} ferme son rempart : il faut maintenant passer la porte pour entrer.`, t.id);
      }
    }
  } else if (t.site) {
    t.hallKind = t.site;
    t.hall = Math.min(1, t.hall + 0.00015);
    if (t.hall >= 1 && !(t.told & TOLD_HALL)) {
      t.told |= TOLD_HALL;
      chronicle.add(
        tick,
        t.hallKind === 'temple'
          ? `La tribu ${t.name} achève un temple pour ${t.beliefs[0]?.name ?? 'ses ancêtres'} : c'est la plus grande maison qu'elle ait jamais bâtie.`
          : `La tribu ${t.name} achève la grande maison de son chef, où l'on garde le grain prélevé : c'est son premier palais.`,
        t.id,
      );
    }
    if (t.hall >= 1) t.site = '';
  }
}

/** Ce qu'il faut bâtir maintenant, quand les huttes tiennent debout. */
function nextSite(p: People, t: Tribe, tick: number): Site {
  if (!isVillage(t)) return '';
  const each = t.grain / t.population;
  if (t.granary < (t.site === 'grenier' ? 1 : 0.7) && each > 6) return 'grenier';
  // Les canaux avant tout le reste : sans eux, pas de grain l'an prochain.
  if (wantsCanal(t)) return 'canal';
  // Puis de quoi travailler : un forgeron sans forge ne sert à rien.
  if (shopWaits(t)) return 'atelier';
  if (each > 6 && wantsMill(t)) return 'moulin';
  // Des pirogues, la mer devant soi et de quoi nourrir des marins : autant avoir un port.
  if (t.harbour >= 0 && t.population >= 35 && each > 6 && t.found.includes('boat') && t.port < (t.site === 'port' || !(t.told & TOLD_PORT) ? 1 : 0.7)) return 'port';
  const faith = t.beliefs.reduce((m, b) => Math.max(m, b.strength), 0);
  // Le seigneur d'abord : c'est lui qui commande les journées de travail.
  if (castleWaits(p, t)) return 'château';
  if (workWaits(p, t) && tick - t.attackedAt > 24 * 360) return 'ouvrage';
  // Un rempart : tout de suite si l'on est attaqué, sinon quand il y a beaucoup à défendre.
  const danger = t.atWar.length > 0 || tick - t.attackedAt < 24 * 360 * 20;
  const wallTo = t.site === 'rempart' || !(t.told & TOLD_WALL) ? 1 : 0.7;
  const wantsWall = !openTown(t) && t.population >= (danger ? 70 : 110) && each > 6 && t.wall < wallTo;
  if (wantsWall && (danger || t.hall >= 0.7)) return 'rempart';
  if (t.hall >= 0.7 && each > 8) {
    if (wantsDrains(t)) return 'égouts';
    if (wantsAqueduct(t)) return 'aqueduc';
  }
  if (t.hall >= 0.7 || t.city) {
    // Une ville a toujours deux ou trois chantiers : on va de l'un à l'autre, un mois ici, un mois là.
    const turn = Math.floor(tick / (24 * 30) + t.id) % 3;
    if (yardWaits(p, t) && (turn === 0 || !betterWaits(t))) return 'faubourg';
    if (betterWaits(t) && (turn !== 2 || !(workWaits(p, t, true) || building(t)))) return 'mieux';
  }
  if (t.hall >= 0.7 && workWaits(p, t, true)) return 'ouvrage';
  if (t.hall >= 0.7 && building(t)) return 'monument';
  // Tant que la grande maison n'a jamais été finie, on y revient ; ensuite on ne fait que la réparer.
  if (t.population < 60 || each < 10 || t.hall >= (t.site || !(t.told & TOLD_HALL) ? 1 : 0.7)) return '';
  if (t.hallKind) return t.hallKind;
  if (t.levy > 0) return 'palais';
  return faith > 0.4 && countJob(p, t, Job.Priest) ? 'temple' : '';
}

/** De quoi le village a-t-il le plus besoin ? (0 = inutile) */
function need(p: People, t: Tribe, job: Job, tick: number): number {
  const have = countJob(p, t, job);
  const kept = keeps(t, job), share = (each: number) => Math.max(0, 1 - have / Math.max(1, (kept * t.population) / each));
  const faith = t.beliefs.reduce((m, b) => Math.max(m, b.strength), 0);
  if (guildFull(p, t, job)) return 0;
  switch (job) {
    case Job.Keeper:
      return have ? 0 : 1.2;
    case Job.Potter:
      return t.found.includes('pottery') ? 0.9 * share(30) : 0;
    case Job.Smith:
      return ['polish', 'copper', 'bronze', 'iron'].some((s) => t.found.includes(s as 'polish')) ? 0.8 * share(30) : 0;
    case Job.Priest:
      return faith > 0.3 ? (0.4 + 0.5 * faith) * share(50) : 0;
    case Job.Guard:
      return (t.atWar.length ? 1.1 : t.levy > 0 ? 0.5 + t.levy : 0) * share(15);
    case Job.Scribe:
      return t.found.includes('writing') ? 1 * share(40) : 0;
    case Job.Sailor:
      return t.port >= 0.5 ? 0.85 * share(25) : 0;
    case Job.Soldier:
      // Une armée de métier coûte cher : il faut un chef qui prélève, du métal à leur donner, et des gens à tenir ou à craindre.
      if (t.standing && metalOf(t)) return 1.2 * share(9);
      return t.levy > 0 && metalOf(t) && (t.kingdom || t.empire || t.atWar.length || tick - t.attackedAt < 24 * 360 * 10) ? (t.atWar.length ? 1.15 : 0.7 + t.levy) * share(t.kingdom || t.empire ? 10 : 16) : 0;
    case Job.Knight: {
      const room = knightPlaces(t);
      return have < room ? 1.05 - (0.4 * have) / room : 0;
    }
    case Job.Monk: {
      const room = monkPlaces(p, t);
      return have < room ? 0.95 - (0.4 * have) / room : 0;
    }
    case Job.Merchant:
      return t.market > 0.12 ? (0.5 + 0.5 * t.market) * share(40) : 0;
    case Job.Weaver:
      return makes(t, 'étoffe') ? 0.75 * share(35) : 0;
    case Job.Scholar:
      return wantsScholars(t) ? 0.7 * share(70) : 0;
    default:
      return 0;
  }
}

/** À quel point cette personne est faite pour ce métier. */
function gift(p: People, i: number, job: Job): number {
  switch (job) {
    case Job.Keeper:
      return p.caution[i] + 0.5 * p.drive[i];
    case Job.Potter:
      return p.know.pottery[i] >= KNOWS ? p.know.pottery[i] + p.know.potwheel[i] + 0.5 * p.drive[i] : -1;
    case Job.Smith: {
      const k = Math.max(p.know.polish[i], p.know.copper[i] * 1.5, p.know.bronze[i] * 2, p.know.iron[i] * 2.2);
      return k >= KNOWS ? k + 0.5 * p.drive[i] : -1;
    }
    case Job.Priest:
      return p.sociability[i] + Math.min(p.age[i], 60) / 60 + 0.2 * p.prestige[i];
    case Job.Guard:
    case Job.Soldier:
      return p.age[i] <= 45 ? 1 - p.caution[i] + 0.5 * p.drive[i] + 0.3 * p.health[i] : -1;
    case Job.Knight:
      return p.age[i] <= 38 ? 1 - p.caution[i] + 0.5 * p.drive[i] + 0.3 * p.health[i] + 0.2 * p.prestige[i] + (bornToIt(p, i) ? 0.8 : 0) - (p.sex[i] ? 0 : 0.5) : -1;
    case Job.Monk:
      // Des calmes, des curieux, des solitaires ; ceux qui n'ont pas de famille à nourrir.
      return p.partner[i] >= 0 && p.alive[p.partner[i]] ? -1 : 0.4 + p.caution[i] + 0.5 * p.curiosity[i] + 0.5 * p.generosity[i] - 0.6 * p.sociability[i];
    case Job.Scribe:
      return p.know.writing[i] >= KNOWS ? p.know.writing[i] + 0.5 * p.caution[i] : -1;
    case Job.Sailor:
      return p.age[i] <= 50 ? 1 - p.caution[i] + 0.5 * p.curiosity[i] + p.know.boat[i] + p.know.sail[i] : -1;
    case Job.Merchant:
      return p.sociability[i] + 0.6 * p.curiosity[i] + 0.4 * p.drive[i] - 0.3 * p.generosity[i];
    case Job.Weaver:
      return p.know.weave[i] >= KNOWS ? p.know.weave[i] + 0.4 * p.drive[i] + 0.3 * p.caution[i] : -1;
    case Job.Scholar:
      return p.know.writing[i] >= KNOWS && p.curiosity[i] > 0.45 ? 1.5 * p.curiosity[i] + p.know.writing[i] + 0.3 * p.drive[i] : -1;
    default:
      return -1;
  }
}

const FIRST: Record<Job, (n: string, t: Tribe, male: boolean) => string> = {
  [Job.None]: () => '',
  [Job.Keeper]: (n, t) => `${n} ne va plus chasser ni cueillir : la tribu ${t.name} lui confie la garde de son grain.`,
  [Job.Potter]: (n, t, m) => `${n} ne fait plus que des pots, et la tribu ${t.name} ${m ? 'le' : 'la'} nourrit : c'est ${m ? 'son premier potier' : 'sa première potière'}.`,
  [Job.Smith]: (n, t, m) => `${n} fabrique les outils de tous et vit du grain commun : la tribu ${t.name} a ${m ? 'son premier artisan' : 'sa première artisane'}.`,
  [Job.Priest]: (n, t, m) => `${n} se consacre aux rites de la tribu ${t.name}, qui ${m ? 'le' : 'la'} nourrit : c'est ${m ? 'son premier prêtre' : 'sa première prêtresse'}.`,
  [Job.Guard]: (n, t) => `La tribu ${t.name} nourrit désormais des gens pour la garder : ${n} prend la première veille.`,
  [Job.Scribe]: (n, t) => `${n} ne fait plus qu'écrire : dans la tribu ${t.name}, chaque mesure de grain qui entre ou sort est notée.`,
  [Job.Sailor]: (n, t, m) => `${n} passe désormais ses journées sur l'eau, et la tribu ${t.name} ${m ? 'le' : 'la'} nourrit : c'est son premier marin.`,
  [Job.Soldier]: (n, t, m) => `${n} n'aura plus d'autre métier que la guerre : la tribu ${t.name} ${m ? 'le' : 'la'} nourrit et ${m ? 'le' : 'la'} fait s'exercer, en temps de paix aussi.`,
  [Job.Merchant]: (n, t) => `${n} ne cultive ni ne fabrique rien : acheter ici ce qui manque ailleurs suffit à vivre. La tribu ${t.name} découvre le métier de marchand.`,
  [Job.Weaver]: (n, t, m) => `Du matin au soir, ${n} croise des fils sur un cadre de bois, et la tribu ${t.name} ${m ? 'le' : 'la'} nourrit : c'est ${m ? 'son premier tisserand' : 'sa première tisserande'}.`,
  [Job.Knight]: (n, t, m) => `${n} reçoit ${mounted(t) ? 'un cheval, une épée et une terre pour les nourrir' : 'une épée, une armure de fer et une terre pour vivre'}, et jure de venir chaque fois qu’on l’appellera : la tribu ${t.name} a ${m ? 'son premier chevalier' : 'sa première chevalière'}.${mounted(t) ? '' : ' Il n’y a pas de chevaux ici : on se battra à pied.'}`,
  [Job.Worker]: () => '',
  [Job.Monk]: (n, t, m) => `${n} se rase la tête, donne ce qu’${m ? 'il' : 'elle'} a, et entre au monastère de ${t.city || `la tribu ${t.name}`} pour ne plus en sortir.`,
  [Job.Scholar]: (n, t, m) => `${n} pose des questions auxquelles personne ne sait répondre. Au lieu de s'en agacer, ${t.city || `la tribu ${t.name}`} ${m ? 'le' : 'la'} nourrit pour qu'${m ? 'il' : 'elle'} cherche : c'est ${m ? 'son premier savant' : 'sa première savante'}.`,
};

/** Une fois par jour : places ouvertes ou fermées, prélèvement, colère, bâtiments qui vieillissent. */
export function dailyTrades(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const members = p.members[t.id] ?? [];
    if (!isVillage(t)) {
      if (t.levy || t.granary || t.hall || t.site || t.well || t.wall || t.city || t.port) abandonTrades(p, t);
      continue;
    }
    t.granary = Math.max(0, t.granary - 0.0003);
    t.hall = Math.max(0, t.hall - 0.0002);
    t.wall = Math.max(0, t.wall - 0.0001 * (1 - 0.8 * t.masonry));
    if (t.hall <= 0) t.hallKind = '';
    t.jars *= 0.998;
    t.site = nextSite(p, t, tick);
    dailyCity(p, t, members, rng, chronicle, tick);

    // Les outils des artisans vont à ceux dont l'outil est usé.
    for (const i of members) {
      if (t.tools < 1) break;
      if (p.age[i] >= 12 && p.tool[i] < 0.25) (p.tool[i] = 1), t.tools--;
    }

    if (day % 10 === t.id % 10) fillJobs(p, t, members, chronicle, tick);
    levyAndGrudge(p, t, members, rng, chronicle, tick, day);
    t.reserved = Math.min(t.reserved, t.grain);
  }
}

/** Une cité naît, ou cesse d'en être une. */
function dailyCity(p: People, t: Tribe, members: number[], rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.city) {
    if (t.population >= CITY_LOST) return;
    chronicle.add(tick, `${t.city} se vide : il reste ${t.population} personnes entre ses murs, ce n'est plus une cité.`, t.id);
    t.city = '';
    return;
  }
  if (t.population < CITY_SIZE || t.hall < 0.7 || t.granary < 0.5) return;
  if (members.filter((i) => p.job[i]).length < 8) return;
  // Deux villes du même nom, et plus personne ne sait de laquelle on parle.
  let name = t.language.word(rng, 2, 3);
  for (let k = 0; k < 20 && p.tribes.some((o) => o.city === name); k++) name = t.language.word(rng, 2, 3);
  // (On le dit avant de la nommer : ensuite, la chronique ne parle plus de la tribu, mais de la ville. Voir events/nations.ts.)
  chronicle.add(tick, `Plus de ${CITY_SIZE} personnes, des métiers, un grenier et ${t.hallKind === 'temple' ? 'un temple' : 'un palais'} : le village de la tribu ${t.name} est devenu une cité. On l'appelle ${name}.`, t.id);
  t.city = name;
}

function fillJobs(p: People, t: Tribe, members: number[], chronicle: Chronicle, tick: number): void {
  // On quitte son métier trop vieux ou trop faible pour le faire.
  for (const i of members) if (p.job[i] && p.job[i] !== Job.Worker && (p.health[i] < 0.3 || p.age[i] > 70 || !(isFree(p, i) || isHired(p, i)))) p.job[i] = Job.None;
  // (Les soldats payés vivent de leur solde, pas du grenier : ils ne prennent la place de personne. Les ouvriers des temps modernes non plus : voir modern/industry.ts.)
  const workers = members.filter((i) => p.alive[i] && p.job[i] && p.job[i] !== Job.Worker && !isHired(p, i));
  const slots = jobSlots(t);
  // Les usines font la même chose, et l'on ferme boutique : un artisan de trop à la fois, le plus jeune, qui peut encore apprendre autre chose.
  if (bygone(t) && Math.floor(tick / 240) % 2 === 0) {
    const extra = OLD_CRAFTS.filter((j) => countJob(p, t, j) > 1.15 * keeps(t, j) * (t.population / (j === Job.Weaver ? 35 : j === Job.Priest ? 50 : j === Job.Scribe ? 40 : 30)) + 1);
    if (extra.length) return closeShop(p, t, extra[Math.floor(tick / 480) % extra.length], members, chronicle, tick);
  }
  // Le grain manque : le métier le moins utile retourne aux champs (un à la fois, avec un peu de marge).
  if (workers.length > slots + 1) {
    const least = workers.reduce((a, b) => (usefulness(t, p.job[b]) < usefulness(t, p.job[a]) ? b : a));
    p.job[least] = Job.None;
    return;
  }
  if (workers.length >= slots) return;
  const wanted = JOBS.map((job) => [need(p, t, job, tick), job] as const).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]);
  for (const [, job] of wanted) {
    let best = -1, bestGift = 0;
    for (const i of members) {
      // Qui sait écrire peut laisser son ancien métier ; pour les autres, on prend des bras libres.
      if (!p.alive[i] || !isFree(p, i) || p.army[i] >= 0 || isOutlaw(t, i) || isApart(t, i) || i === t.jester || i === t.taster || (job === Job.Scribe ? p.job[i] === job : p.job[i]) || (p.serf[i] && (job === Job.Knight || job === Job.Merchant || job === Job.Scribe || job === Job.Scholar)) || i === t.chief || p.age[i] < 16 || p.age[i] > 60 || p.health[i] < 0.5) continue;
      const g = gift(p, i, job);
      if (g > bestGift) (bestGift = g), (best = i);
    }
    if (best < 0) continue;
    p.job[best] = job;
    if (!(t.told & (1 << job))) {
      t.told |= 1 << job;
      chronicle.add(tick, FIRST[job](p.names[best], t, p.sex[best] === 1), t.id);
    }
    return;
  }
}

const OLD_CRAFTS = [Job.Potter, Job.Smith, Job.Weaver, Job.Scribe, Job.Priest];
function closeShop(p: People, t: Tribe, job: Job, members: number[], chronicle: Chronicle, tick: number): void {
  const who = members.filter((i) => p.alive[i] && p.job[i] === job).reduce((a, b) => (a < 0 || p.age[b] < p.age[a] ? b : a), -1);
  if (who < 0) return;
  p.job[who] = Job.None;
  t.grudge = Math.min(1, t.grudge + 0.15 / Math.max(60, t.population));
  const told = `boutique-${job}`, last = OLD_JOBS[job]?.last;
  if (!last || !t.city || p.tribes.some((o) => o.modern.told.includes(told))) return;
  t.modern.told.push(told);
  chronicle.add(tick, last(p.names[who], p.sex[who] ? 'il' : 'elle', t.city), t.id);
}

/** Dans la disette, on garde en dernier le gardien du grain, puis les gardes si l'on est en guerre. */
const usefulness = (t: Tribe, job: number) => (job === Job.Keeper ? 5 : job === Job.Knight ? 4 : job === Job.Guard || job === Job.Soldier ? (t.atWar.length ? 4 : 0.5) : job === Job.Scribe ? 4.5 : job === Job.Smith ? 3 : job === Job.Sailor ? 2.5 : job === Job.Potter ? 2 : 1);

function levyAndGrudge(p: People, t: Tribe, members: number[], rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const chief = t.chief;
  if (chief < 0 || !p.alive[chief]) return;
  let hunger = 0, n = 0;
  for (const i of members) if (p.job[i] === Job.None && i !== chief && !isCaptive(p, i)) (hunger += p.hunger[i]), n++;
  hunger /= Math.max(1, n);

  // Chaque saison, le chef choisit : partager, ou prélever une part de la récolte.
  if (day % 90 === t.id % 90) {
    const greed = 1 - will(p, t).generosity;
    const before = t.levy;
    // On ne prélève que ce qu'on peut garder sous clé : il faut un grenier.
    const can = t.population >= 50 && t.granary > 0.5 && tick > t.levyBan;
    // Un conseil et des citoyens prélèvent aussi, moins, et pour tous : des murs, des navires, du grain pour les mauvais jours.
    const share = t.rule === 'citoyens' ? 0.1 : greed > 0.5 ? Math.min(0.3, 0.05 + 0.5 * (greed - 0.5)) : t.rule === 'conseil' ? 0.08 : 0;
    t.levy = can ? Math.min(share, hasLaw(t, 'impot') ? LEVY_CAP : 1) * (1 - 0.5 * t.scarce) * (t.pledged ? 0.7 : 1) : 0; // quand les bras manquent, on ne prend plus ce que l'on veut
    if (!before && t.levy > 0) {
      const again = t.told & TOLD_LEVY;
      t.told |= TOLD_LEVY;
      if (bygone(t)) chronicle.add(tick, `${title(p, t)} ${again ? 'rétablit' : 'crée'} l’impôt : une part de chaque salaire et de chaque récolte, sur un formulaire en trois exemplaires.`, t.id);
      else chronicle.add(tick, `${t.rule === 'chef' ? `${p.names[chief]}, à la tête de la tribu ${t.name}, garde désormais pour ${p.sex[chief] ? 'lui' : 'elle'} et les siens une part de chaque récolte` : `${title(p, t)} met désormais de côté une part de chaque récolte pour les dépenses de tous`}${again ? " : l'impôt revient" : " : c'est le premier impôt"}.`, t.id);
    } else if (before && !t.levy) {
      t.reserved = 0;
      chronicle.add(tick, bygone(t) ? `À ${t.city || t.name}, on supprime l’impôt. On défile, on embrasse des inconnus, et personne ne demande qui paiera les écoles.` : `La tribu ${t.name} ne prélève plus rien sur les récoltes : le grain est de nouveau à tous.`, t.id);
    }
  }

  // Avoir faim devant un grenier plein met en colère ; un prélèvement lourd aussi, plus lentement.
  const hoarding = t.reserved > 0.5 * t.population;
  t.grudge = clamp01(t.grudge + (t.rule === 'chef' ? 0.0016 : t.rule === 'conseil' ? 0.0012 : 0.0004) * (hasLaw(t, 'impot') ? 0.5 : 1) * t.levy + (hoarding && hunger > 0.25 ? 0.05 * (hunger - 0.25) : 0) - 0.001 * Math.max(t.grudge, 0.2));
  if (t.grudge < 0.35 || !t.levy) return;

  // Un chef prudent sent la colère et ouvre le grenier à temps.
  if (rng.chance(0.003 * will(p, t).caution)) {
    t.reserved = 0;
    t.levy *= 0.5;
    t.grudge *= 0.5;
    chronicle.add(tick, `Devant la colère des siens, ${head(p, t)} ouvre le grenier et prélève moins de grain.`, t.id);
    return;
  }
  // Sinon les affamés se révoltent, d'autant moins volontiers qu'il y a des gardes.
  // Un château sert aussi à cela : on ne force pas la porte de celui qui dort en haut de sa butte.
  const guards = countJob(p, t, Job.Guard) + countJob(p, t, Job.Soldier) + 2 * countJob(p, t, Job.Knight) + 3 * t.keep;
  if (!rng.chance((0.02 * (t.grudge - 0.35)) / (1 + 0.5 * guards))) return;
  t.levy = t.reserved = 0;
  t.grudge = 0.05;
  t.levyBan = tick + 24 * 360 * 10;
  p.prestige[chief] *= 0.1;
  for (const i of members) if (p.job[i] === Job.Guard || (p.job[i] === Job.Soldier && p.army[i] < 0)) (p.job[i] = Job.None), (p.health[i] = Math.max(0.1, p.health[i] - 0.3));
  chronicle.add(tick, `La tribu ${t.name} se révolte contre ${t.rule === 'conseil' ? 'son conseil' : p.names[chief]} : on force le grenier et on partage le grain prélevé.`, t.id);
  wrong(t, 'impot', 0.6);
  shake(t, 0.6);
  vacancy(p, t, chronicle, tick, `${p.names[chief]} n'est plus ${p.sex[chief] ? 'écouté' : 'écoutée'}`);
}

/**
 * L'eau manque au village : ceux qui savent bâtir creusent un puits plutôt que d'abandonner leurs champs,
 * si la terre n'est pas trop sèche. Renvoie vrai si le puits donne de l'eau.
 */
export function digWell(p: People, t: Tribe, moisture: number, chronicle: Chronicle, tick: number): boolean {
  if (t.well || pipedWater(t)) return true;
  if (!isVillage(t) || moisture < 0.2) return false;
  const diggers = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 14 && p.kBuild[i] >= KNOWS);
  if (diggers.length < 4) return false;
  t.well = true;
  const lead = diggers.reduce((a, b) => (p.drive[b] > p.drive[a] ? b : a));
  honor(p, lead, 0.3, 'a creusé le puits du village');
  chronicle.add(tick, `Les ruisseaux sont à sec. Plutôt que d'abandonner ses champs, la tribu ${t.name} creuse avec ${p.names[lead]} un puits au milieu du village.`, t.id);
  return true;
}

/** On reprend la route : ce qui est bâti reste sur place, et chacun redevient chasseur ou cueilleur. */
export function abandonTrades(p: People, t: Tribe): void {
  const told = t.told, ban = t.levyBan, tools = t.tools;
  Object.assign(t, freshTrades(), { told: told & ~(TOLD_GRANARY | TOLD_HALL | TOLD_WALL | TOLD_PORT), levyBan: ban, tools, port: 0, ships: 0 });
  leaveMill(t);
  for (const i of p.members[t.id] ?? []) p.job[i] = Job.None;
}

/** Les métiers du village, en mots : « 2 potiers, 1 garde ». */
export function jobsLine(p: People, t: Tribe): string {
  return JOBS.map((job) => {
    const who = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.job[i] === job);
    if (!who.length) return '';
    const [m, f, many] = jobNames(job, t.age) ?? JOB_NAMES[job];
    return `${who.length} ${who.length > 1 ? many : p.sex[who[0]] ? m : f}`;
  })
    .filter(Boolean)
    .join(', ');
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
