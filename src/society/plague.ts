import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { witness } from './beliefs';
import { castleOf, sackCastle } from './castles';
import { cloisterOf, feudal } from './cloister';
import { hasWork } from './works';
import { bygone, knows, useOf } from '../modern/state';
import { isVillage } from './cohesion';
import { avgHunger, remember } from './diplomacy';
import { freeSerfs, manor } from './estates';
import { faithName, mainFaith } from './faith';
import { countryAt, dressOf, ground, lookOf } from './monuments';
import { markets } from './money';
import { title, will } from './polity';
import { knowsArt } from './scholars';
import { Job, countJob } from './trades';
import { toldDeath } from '../events/telling';

/**
 * La grande peste, la faim, et ce qui vient après.
 *
 * Lois du monde :
 * - la fièvre ordinaire (voir disease.ts) reste au village. Celle-ci vit dans les puces des rats, qui voyagent dans les sacs de grain :
 *   elle ne naît que dans un monde de villes et de marchands, et suit leurs routes, leurs navires, leurs foires et leurs armées ;
 * - qui la prend en meurt une fois sur deux, en quelques jours, seigneur ou mendiant. Qui en guérit ne la reprend plus ;
 *   elle revient donc dix ou vingt ans plus tard, chercher les enfants ;
 * - on ne sait pas d'où elle vient. On accuse ceux qui l'ont apportée, on marche pieds nus en se frappant le dos,
 *   et ceux qui ont déjà vu passer la mort ferment leurs portes quarante jours : la **quarantaine** marche ;
 * - après elle, la terre est la même et les bras manquent. Un serf peut dire non : son seigneur le libère, ou fait une loi pour l'en empêcher.
 *   Une loi pareille, une famine ou trop d'impôts, et les fourches montent au château.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** Une ville marchande la voit naître une fois en tant d'années. */
const EVERY = 260;
/** Il faut au moins tant de peuples reliés par les routes et la mer. */
const LINKED = 5;
/** Une ville frappée ne l'est plus avant tant d'années. */
const RESPITE = 11;
/** Quarante jours, à la porte ou sur son navire. */
export const QUARANTINE = 40;
/** Une génération pour que les bras cessent de manquer. */
const SCARCE_YEARS = 25;
/** Trente-trois jours et demi de procession. */
const PENANCE = 33;

export function freshPlague() {
  return {
    /** Jours depuis que la peste est ici (0 : elle n'y est pas). */
    pest: 0,
    pestFolk: 0,
    pestDead: 0,
    pestSafe: -1e9,
    /** Combien de fois elle est venue. */
    pests: 0,
    /** Jours où les portes restent encore fermées. */
    shut: 0,
    /** Elle l'a déjà fait : la chronique ne le redit pas. */
    gated: false,
    /** Jours de procession qui restent. */
    penance: 0,
    /** Les bras manquent, 0..1. */
    scarce: 0,
    /** Une loi interdit aux paysans de demander plus. */
    statute: false,
    /** Depuis quand on y meurt de faim (-1 : non), et combien en sont morts avant. */
    famine: -1,
    famineDead: 0,
    revoltAt: -1e9,
  };
}

/**
 * La brique, la tuile et le grenier fermé chassent les rats avant que l'on sache pourquoi : après les Lumières, l'Europe n'a plus connu
 * de grande peste. Marseille, en 1720, en perdait encore une personne sur deux ; Glasgow, en 1900, seize en tout.
 */
const WALLS = [1, 0.8, 0.58, 0.42, 0.34];
const rooms = (t: Tribe) => (bygone(t) ? WALLS[Math.min(4, t.age - 10)] : 1);
/** Ce que l'on sait du mal sert tout de suite, même avant que chaque médecin y croie. */
const germs = (t: Tribe) => (known(t) ? Math.max(0.6, useOf(t, 'microbes')) : 0);
/** Des égouts, un microscope, puis un comprimé : ce qu'il reste de la peste (1 : tout, 0 : une page de manuel). */
const spreads = (t: Tribe) => rooms(t) * (1 - 0.35 * useOf(t, 'egouts')) * (1 - 0.6 * germs(t)) * (1 - 0.95 * useOf(t, 'antibiotiques'));
const kills = (t: Tribe) => (1 - 0.35 * germs(t)) * (1 - 0.92 * useOf(t, 'antibiotiques'));
/** On sait d'où elle vient : plus de processions, plus d'air mauvais. */
const known = (t: Tribe) => knows(t, 'microbes');

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export const hasPest = (p: People, i: number) => p.pest[i] > 0;
/** Ceux qui marchent pieds nus à travers le village pour que cela s'arrête. */
export const isPenitent = (p: People, t: Tribe, i: number) => t.penance > 0 && i % 7 === 3 && p.age[i] >= 16 && p.pest[i] <= 0 && p.army[i] < 0 && p.job[i] !== Job.Monk;
/** Leur chemin : en file, autour des maisons. */
export function procession(t: Tribe, i: number, tick: number, W: number): [number, number] {
  const a = tick * 0.35 - (i % 91) * 0.016, r = 0.32 + 0.03 * ((i * 0.618) % 1);
  return [(((t.campX + Math.cos(a) * r) % W) + W) % W, t.campY + Math.sin(a) * r];
}

function strike(p: People, t: Tribe, from: Tribe | null, how: string, rng: Rng, chronicle: Chronicle, tick: number): void {
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.pest[i] === 0 && p.army[i] < 0);
  if (folk.length < 4) return;
  t.pest = 1;
  t.pestFolk = t.population;
  t.pestDead = 0;
  t.pests++;
  for (let k = 0; k < 3; k++) p.pest[folk[rng.int(folk.length)]] = 1;
  const first = !p.tribes.some((o) => o !== t && o.pests) && t.pests === 1;
  if (known(t)) {
    // Dans le sang d'un docker, puis dans les puces : cette fois, on a un coupable.
    chronicle.add(tick, `Un docker tombe ${t.city ? `à ${t.city}` : `chez la tribu ${t.name}`}, le cou gonflé. Au laboratoire, on trouve la peste dans une goutte de son sang, puis dans les puces des rats du port. On ferme trois rues, on brûle des paillasses, et l’on paie les rats à la pièce.`, t.id);
    return;
  }
  if (first) chronicle.add(tick, `On trouve des rats morts dans les greniers de ${nameOf(t)}. Trois jours plus tard, des gens tombent, le cou gonflé et la peau tachée de noir. Personne n’a jamais vu cette maladie : c’est la peste.`, t.id);
  else if (from) {
    chronicle.add(tick, `La peste entre ${t.city ? `à ${t.city}` : `dans la tribu ${t.name}`}${how || `, venue de chez la tribu ${from.name} avec les sacs des marchands`}.`, t.id);
    remember(t, from, 'peste', -0.18, 'ils nous ont apporté la mort', tick, 0.8);
  } else chronicle.add(tick, `La peste revient ${t.city ? `à ${t.city}` : `dans la tribu ${t.name}`}.${t.pests > 1 ? ' Cette fois, elle prend surtout les enfants : les anciens l’ont déjà eue.' : ''}`, t.id);
}

export function dailyPlague(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  let raging = false;
  for (const t of p.tribes) {
    if (t.population <= 0) {
      t.pest = 0;
      continue;
    }
    if (t.penance) t.penance--;
    if (t.pest) (raging = true), rage(p, t, world, rng, chronicle, tick);
    if ((day + t.id * 19) % 30) continue;
    if (!t.pest) born(p, t, rng, chronicle, tick);
    hunger(p, t, chronicle, tick);
    hands(p, t, rng, chronicle, tick);
    revolt(p, t, rng, chronicle, tick);
  }
  if (raging) {
    travel(p, world.width, rng, chronicle, tick);
    gates(p, world.width, chronicle, tick, day);
  } else for (const t of p.tribes) if (t.shut) t.shut--;
}

/** Des rats, des sacs de grain et beaucoup de routes. */
function born(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.population < 110 || !isVillage(t) || tick < t.pestSafe || t.market < 0.25) return;
  const near = markets(p, t);
  if (near.length < 3) return;
  const web = new Set(near.flatMap(([o]) => [o.id, ...markets(p, o).map(([q]) => q.id)]));
  if (web.size < LINKED) return;
  const odds = (Math.min(2, t.population / 160) * (0.5 + t.mice + 0.5 * t.filth) * (t.fair ? 2 : 1) * spreads(t)) / EVERY / 12;
  if (rng.chance(odds)) strike(p, t, null, '', rng, chronicle, tick);
}

/** Une journée de peste. */
function rage(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i]);
  let ill = 0;
  for (const i of folk) if (p.pest[i] > 0) ill++;
  t.pest++;
  const rats = Math.max(0, 1 - t.pest / 70), care = (cloisterOf(p, t) ? 0.92 : 1) * (hasWork(p, t, 'hospice') ? 0.93 : 1), art = knowsArt(t, 'corps', 3) ? 0.9 : 1;
  const catching = (0.005 * rats + 0.34 * (0.75 + 0.35 * t.mice + 0.25 * t.filth) * (ill / Math.max(1, folk.length))) * spreads(t);
  let still = 0;
  for (const i of folk) {
    if (p.pest[i] > 0) {
      p.pest[i]++;
      if (p.pest[i] > 3 && rng.chance(0.4)) {
        // Un sur deux, à peu près. La faim n'aide pas, et l'âge non plus.
        if (rng.chance(Math.min(0.85, (0.46 + 0.25 * p.hunger[i] + (p.age[i] > 50 || p.age[i] < 5 ? 0.12 : 0)) * care * art * kills(t)))) {
          p.health[i] = 0;
          t.pestDead++;
        } else p.pest[i] = -1;
      } else still++;
      // Ceux qui soignent en meurent plus que les autres.
    } else if (p.pest[i] === 0 && p.army[i] < 0 && rng.chance(catching * (p.job[i] === Job.Monk || p.job[i] === Job.Priest ? 1.7 : 1))) (p.pest[i] = 1), still++;
  }
  if (t.pest === 14 && t.pestDead >= 4 && !known(t)) dread(p, t, rng, chronicle, tick);
  if (t.pest === 30 && t.pestDead >= 10) bury(p, t, world, chronicle, tick);
  if (still || t.pest < 12) return;
  // C'est fini.
  const share = t.pestDead / Math.max(1, t.pestFolk);
  t.pest = 0;
  t.pestSafe = tick + RESPITE * YEAR;
  t.scarce = Math.min(1, t.scarce + 1.8 * share);
  if (t.pestDead >= 3) witness(t, 'ancetres', 2);
  const part = share > 0.42 ? 'près d’une personne sur deux' : share > 0.28 ? 'une personne sur trois' : share > 0.2 ? 'une personne sur quatre' : share > 0.1 ? 'une personne sur huit' : '';
  chronicle.add(tick, `La peste quitte ${nameOf(t)}. ${t.pestDead ? `Elle a emporté ${t.pestDead} ${t.pestDead > 1 ? 'personnes' : 'personne'}${part ? `, ${part}` : ''}.` : 'Elle n’a tué personne.'}${share > 0.2 ? ' Il y a des champs sans personne, et des maisons dont la porte bat au vent.' : ''}`, t.id);
  if (share > 0.2 && t.pests === 1 && !p.tribes.some((o) => o !== t && o.pests && !o.pest && o.pestDead > 0.2 * o.pestFolk))
    chronicle.add(tick, `Sur un mur de ${nameOf(t)}, quelqu’un peint des morts qui dansent. Ils tiennent par la main un roi, un prêtre, un marchand et un enfant, et tous vont du même pas.`, t.id);
}

/** Personne ne comprend. */
function dread(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const f = mainFaith(t);
  if (f >= 0 && feudal(p, t) && rng.chance(0.7)) {
    t.penance = PENANCE;
    chronicle.add(tick, `À ${nameOf(t)}, des gens en robe claire marchent pieds nus autour des maisons et se frappent le dos avec des cordes : ${low(faithName(p.faiths[f]))} dit que les fautes se paient. Ils marcheront trente-trois jours. La peste marche avec eux.`, t.id);
    return;
  }
  // Un guérisseur cherche, et trouve autre chose.
  if (knowsArt(t, 'corps', 2)) chronicle.add(tick, `Les savants de ${nameOf(t)} parlent d’un air mauvais. On brûle des herbes à chaque porte, et l’on ne touche plus aux morts qu’avec des crochets.`, t.id);
  else chronicle.add(tick, `À ${nameOf(t)}, on n’ose plus se serrer la main. Des familles partent la nuit dormir dans les bois.`, t.id);
}

/** Il n'y a plus assez de bras pour creuser une tombe à chacun. */
function bury(p: People, t: Tribe, world: World, chronicle: Chronicle, tick: number): void {
  const at = ground(p, world, t, false);
  if (!at) return;
  const c = countryAt(world, t.campX, t.campY), form = c === 'jungle' || c === 'steppe' || c === 'roche' ? 'cendres' : 'fosse';
  p.monuments.push({ kind: 'fosse', form, tribe: t.id, x: at[0], y: at[1], built: 1, began: tick, done: tick, name: `${lookOf(form)[0]} de ${t.city || t.name}`, who: -1, culture: dressOf(form, t.culture), wonder: false, closed: false, ruin: false, said: '' });
  chronicle.add(tick, form === 'fosse'
    ? `Il n’y a plus assez de bras pour creuser une tombe à chacun : devant ${nameOf(t)}, on couche les morts côte à côte dans une longue fosse, avec de la chaux.`
    : `Il n’y a plus assez de bras pour honorer chacun : devant ${nameOf(t)}, un seul bûcher brûle jour et nuit, et l’on garde toutes les cendres ensemble.`, t.id);
}

/** Elle suit les marchands, les navires, les foires et les armées. */
function travel(p: People, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const hit: [Tribe, Tribe, string][] = [];
  for (const A of p.tribes) {
    if (!A.pest || A.pest < 4 || A.population <= 0) continue;
    for (const [B, use] of markets(p, A)) if (!B.pest && tick >= B.pestSafe && rng.chance(0.05 * use * (A.fair || B.fair ? 3 : 1))) hit.push([A, B, '']);
    for (const B of p.tribes) {
      if (B === A || B.population < 12 || B.pest || tick < B.pestSafe || B.relations[A.id] === undefined) continue;
      const d = dist(A.campX, A.campY, B.campX, B.campY, W);
      if (d < 7 && rng.chance(0.0045 * (1 - d / 7) * (A.shut ? 0.3 : 1) * (B.shut ? 0.2 : 1))) hit.push([A, B, `, avec quelqu’un qui fuyait la tribu ${A.name}`]);
    }
  }
  // Une armée campe des semaines dans la même boue.
  for (const a of p.armies) {
    if (a.state !== 'siège') continue;
    const A = p.tribes[a.tribe], B = p.tribes[a.target];
    if (A.pest && !B.pest && tick >= B.pestSafe && rng.chance(0.12)) hit.push([A, B, a.engine ? ` par-dessus le rempart : les soldats de la tribu ${A.name}, malades, ont chargé leurs morts dans le trébuchet` : `, avec les soldats qui campent devant ses portes`]);
    else if (B.pest && !A.pest && tick >= A.pestSafe && rng.chance(0.08)) hit.push([B, A, `, rapportée du siège de ${nameOf(B)}`]);
  }
  for (const [A, B, how] of hit) if (!B.pest) strike(p, B, A, how, rng, chronicle, tick);
}

/** Qui l'a déjà vue passer ferme ses portes. */
function gates(p: People, W: number, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    if (t.shut) t.shut--;
    if ((day + t.id) % 5 || t.shut > 5 || !isVillage(t) || t.population < 40) continue;
    const wise = t.pests > 0 || knowsArt(t, 'corps', 3);
    if (!wise || (leaderOf(p, t) >= 0 && will(p, t).caution < 0.35)) continue;
    const threat = p.tribes.some((o) => o !== t && o.pest && o.population > 0 && t.relations[o.id] !== undefined && dist(t.campX, t.campY, o.campX, o.campY, W) < 14);
    if (!threat && !t.pest) continue;
    const again = t.shut > 0, first = !p.tribes.some((o) => o.gated);
    t.shut = QUARANTINE;
    if (again || t.gated) continue;
    t.gated = true;
    chronicle.add(tick, `${title(p, t)} fait fermer les portes ${t.city ? `de ${t.city}` : 'du village'}. ${t.port >= 0.7 ? 'Les navires attendront au large' : 'Les marchands attendront dehors'} pendant quarante jours, et personne n’entrera avant${first ? ' : c’est la première quarantaine' : ''}.`, t.id);
  }
}

/** La faim, quand elle dure. */
function hunger(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  if (!isVillage(t) || t.population < 40) return void (t.famine = -1);
  const h = avgHunger(p, t);
  if (t.famine < 0) {
    if (h < 0.5 || t.grain > 2 * t.population) return;
    t.famine = tick;
    t.famineDead = t.deaths;
    const rain = t.hardship.some((k) => k.kind === 'pluie');
    chronicle.add(tick, `C’est la famine ${t.city ? `à ${t.city}` : `dans la tribu ${t.name}`}. ${rain ? 'Le grain a pourri debout sous la pluie. ' : ''}On mange le grain gardé pour les semailles, puis on fait de la farine avec des glands et de l’écorce.`, t.id);
  } else if (h < 0.3) {
    const n = t.deaths - t.famineDead;
    t.famine = -1;
    chronicle.add(tick, `La famine s’éloigne de ${nameOf(t)}${n > 0 ? `, après ${n} mort${n > 1 ? 's' : ''}` : ''}. On n’y jettera plus une miette.`, t.id);
  } else t.grudge = Math.min(1, t.grudge + 0.05);
}

/** Quand les bras manquent, ils valent plus cher. */
function hands(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!t.scarce) return;
  t.scarce = Math.max(0, t.scarce - 1 / SCARCE_YEARS / 12);
  if (t.scarce < 0.2) return void (t.statute = false);
  if (!manor(t) || t.serfs < 4) return;
  const lord = will(p, t);
  if (!t.statute && lord.generosity < 0.45 && rng.chance(0.06)) {
    t.statute = true;
    t.grudge = Math.min(1, t.grudge + 0.2);
    chronicle.add(tick, `Les paysans demandent le double pour rentrer la moisson, et l’on n’a personne d’autre. ${title(p, t)} fait écrire une loi : chacun travaillera au prix d’avant la peste, et qui refusera aura les pieds dans les fers.`, t.id);
  } else if (!t.statute && rng.chance(0.015 + 0.14 * lord.generosity)) {
    const n = freeSerfs(p, t);
    t.grudge *= 0.4;
    chronicle.add(tick, `Il y a plus de terre que de bras. ${title(p, t)} n’a pas le choix : pour garder ses ${n} serfs, ${p.sex[leaderOf(p, t)] === 0 ? 'elle' : 'il'} leur rend la liberté et leur loue la terre. Jamais les paysans n’avaient mangé autant de viande.`, t.id);
  }
}

/** Les fourches montent au château. */
function revolt(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!manor(t) || t.serfs < 6 || tick - t.revoltAt < 8 * YEAR || t.besieged >= 0 || leaderOf(p, t) < 0) return;
  const anger = (t.statute ? 0.35 : 0) + (t.famine >= 0 ? 0.3 : 0) + Math.max(0, t.grudge - 0.3);
  if (anger <= 0.15 || !rng.chance(0.06 * anger)) return;
  t.revoltAt = tick;
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 16 && p.army[i] < 0), serfs = folk.filter((i) => p.serf[i]);
  if (serfs.length < 4) return;
  const lead = serfs.reduce((a, b) => (p.caution[b] < p.caution[a] ? b : a)), m = p.sex[lead] === 1, chief = leaderOf(p, t);
  const men = serfs.length * (0.6 + 0.8 * anger), guard = 5 * folk.filter((i) => p.job[i] === Job.Knight).length + 2.5 * (countJob(p, t, Job.Guard) + countJob(p, t, Job.Soldier)) + (castleOf(p, t) ? 5 * t.keep : 0) + 2;
  const said = `« Quand la première femme semait et que le premier homme bêchait, où était le seigneur ? » ${p.names[lead]}, ${m ? 'un serf' : 'une serve'} ${t.city ? `de ${t.city}` : `de la tribu ${t.name}`}, le demande tout haut, et ${serfs.length} serfs prennent leurs faux et leurs fourches.`;
  if (men * (0.5 + rng.next()) > guard * (0.5 + rng.next())) {
    const burnt = sackCastle(p, t), n = freeSerfs(p, t), dies = rng.chance(will(p, t).caution < 0.5 ? 0.35 : 0.1);
    t.statute = false;
    t.grudge = 0.05;
    t.levy = 0;
    p.fame[lead] ||= 'a mené les serfs au château';
    p.prestige[lead] += 1;
    if (dies) toldDeath(p, chief, tick);
    chronicle.add(tick, `${said} Le château tombe.${burnt} On jette au feu les registres où leurs noms étaient écrits : ${n} personnes sont libres.${dies ? ` ${p.names[chief]} n’a pas couru assez vite.` : ''}`, t.id);
    return;
  }
  // La plupart du temps, cela finit mal.
  const dead = [lead, ...serfs.filter((i) => i !== lead).slice(0, Math.min(5, Math.floor(serfs.length / 8)))];
  for (const i of dead) toldDeath(p, i, tick);
  t.grudge = 0.25;
  t.scarce = Math.min(1, t.scarce + 0.02 * dead.length);
  chronicle.add(tick, `${said} Les chevaliers sortent au galop. À midi, c’est fini : ${dead.length} ${dead.length > 1 ? 'morts' : 'mort'}, dont ${p.names[lead]}. Mais ${t.statute ? 'personne n’ose plus lire la loi à voix haute' : 'le seigneur dort mal'}, et la question reste.`, t.id);
}

/** Pour la fiche et l'affichage. */
export interface PlagueView {
  /** Malades de la peste, morts depuis qu'elle est là. */
  ill: number;
  dead: number;
  shut: number;
  penance: boolean;
  famine: boolean;
  scarce: number;
  statute: boolean;
}
export const NO_PLAGUE: PlagueView = { ill: 0, dead: 0, shut: 0, penance: false, famine: false, scarce: 0, statute: false };
export function plagueView(p: People, t: Tribe): PlagueView {
  if (!t.pest && !t.shut && !t.penance && t.famine < 0 && !t.scarce) return NO_PLAGUE;
  let ill = 0;
  if (t.pest) for (const i of p.members[t.id] ?? []) if (p.alive[i] && p.pest[i] > 0) ill++;
  return { ill, dead: t.pest ? t.pestDead : 0, shut: t.shut, penance: t.penance > 0, famine: t.famine >= 0, scarce: t.scarce, statute: t.statute };
}
