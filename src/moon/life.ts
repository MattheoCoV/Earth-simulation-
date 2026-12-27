import { Action, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle, ChronicleEvent } from '../events/chronicle';
import { anew } from '../events/news';
import { KNOWS } from '../mind/learning';
import { rivalry } from '../modern/concert';
import type { Craft, Pull, Stuff } from '../modern/ids';
import { buildingsOf, craftOf, inSlump, useOf } from '../modern/state';
import { between } from '../society/rivals';
import { isOutlaw } from '../society/outlaws';
import { honor } from '../society/prestige';
import { de, GROUNDS, siteAway, sitesOf, where, type Site } from './ground';
import { ABED, FLYING, LAUNCH, MODULES, MODULE_IDS, ROLES, SPARE, type ModuleId, type RoleId } from './modules';
import { moonScenes, togetherness } from './scenes';
import { TRIP, baseOf, basesOf, beds, count, handOf, isAloft, land, lift, note, nowhere, openBases, owns, posts, siteOf, spell, yieldOf, type Base, type Rocket } from './state';

/**
 * Une Lune habitée.
 *
 * Lois du monde :
 * - tout ce qui manque là-haut a été oublié en bas : on ne part que si la ville a de quoi remplir une fusée ;
 * - une base bâtit d'abord ce dont elle manque, et ensuite ce dont sa ville rêve : deux bases ne se ressemblent donc jamais ;
 * - ceux d'en bas peuvent se détester. Là-haut, on respire tous la même chose, et la porte la plus proche est celle d'un étranger.
 */
const DAY = 24, YEAR = 360 * DAY;
/** Entre deux départs de la même base de lancement. */
const REST = 48 * DAY;
const the = (t: Tribe) => `la tribu ${t.name}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const him = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);
/** Une nouvelle de la Lune : la carte montre le visage de la personne, et mène à sa base. */
export const above = (who: number, base: number, sign = 'moon', weight = 8): ChronicleEvent['about'] => ({ who, sign, weight, base });

const padOf = (p: People, t: Tribe) => buildingsOf(p, t).find((b) => b.works.id === 'basespatiale' && b.built >= 1 && b.works.run > 0.3);
const affords = (t: Tribe, cost: Partial<Record<Stuff, number>>) => (Object.entries(cost) as [Stuff, number][]).every(([s, n]) => t.modern.stock[s] >= n);
function pay(t: Tribe, cost: Partial<Record<Stuff, number>>): void {
  for (const [s, n] of Object.entries(cost) as [Stuff, number][]) t.modern.stock[s] = Math.max(0, t.modern.stock[s] - n);
}
/** Ce que coûte un module d'ici : l'atelier de la base en fait la moitié avec de la poussière. */
export function priceOf(b: Base, id: ModuleId): Partial<Record<Stuff, number>> {
  const k = count(b, 'atelier') ? 0.5 : 1;
  return Object.fromEntries(Object.entries(MODULES[id].cost).map(([s, n]) => [s, Math.ceil(n * k)]));
}

/** Une fois par mois, dans une ville qui sait vivre là-haut : faut-il partir, et pour quoi faire ? */
export function reachMoon(p: People, t: Tribe, pulls: Record<Pull, number>, rng: Rng, tick: number): void {
  if (useOf(t, 'baselune') < 0.3) return;
  const mine = basesOf(p, t), pad = padOf(p, t);
  if (!pad || t.besieged >= 0 || p.moon.rockets.some((r) => r.tribe === t.id) || tick - t.modern.launched < REST) return;
  const fee = 0.12 * t.population, broke = t.silver < fee || !affords(t, LAUNCH);
  // Une crise, une guerre : on continue de nourrir ceux qui sont là-haut, mais on n'y envoie plus rien d'autre.
  const lean = inSlump(t, tick) || t.atWar.length > 0;
  let base: Base | undefined, cargo: ModuleId | '' = '', crates = 0, who: number[] = [], site = -1;
  const hungry = mine.filter((b) => short(b)).sort((a, b) => reserve(a) - reserve(b))[0];
  if (hungry && !broke) (base = hungry), (crates = 1);
  else if (broke) {
    // Plus de quoi remplir une fusée, et plus rien dans les réserves : il reste juste de quoi les faire rentrer (voir turn).
    return;
  } else if (!lean) {
    base = [...mine].sort((a, b) => a.crew.length - b.crew.length)[0];
    if (!base || (mine.length === 1 && t.population > 1100 && owns(base, 'coupole') && rng.chance(0.02))) {
      if (!base && !rng.chance(0.03 + 0.05 * pulls.curiosite + 0.04 * pulls.pouvoir + (openBases(p).length ? 0.02 : 0))) return;
      const spot = choose(p, t, pulls, rng);
      if (!spot) return;
      base = undefined;
      site = spot.id;
      who = volunteers(p, t, ['chef', 'ingenieur', 'pilote'], tick);
      if (who.length < 3) return;
    }
  }
  if (base && site < 0) {
    if (!lean) {
      const idea = wanted(p, base, pulls, rng);
      if (idea && affords(t, sum(priceOf(base, idea), LAUNCH))) cargo = idea;
    }
    const tired = base.crew.filter((h) => !h.stay && h.role !== 'enfant' && tick - h.since > 1.1 * YEAR);
    // On remplace ceux qui rentrent, et l'on envoie de nouveaux bras tant qu'il y a des lits et du travail.
    const jobs = posts(base), free = Math.max(0, beds(base) - base.crew.length + tired.length), lack = Math.max(0, jobs.length - base.crew.filter((h) => h.role !== 'enfant' && h.role !== 'ancien').length + tired.length);
    const roles = missing(base, tired.map((h) => h.who)).slice(0, Math.min(4, free, lean ? tired.length : lack));
    who = volunteers(p, t, roles, tick);
    // Une coupole, un pommier : on part maintenant en famille.
    if (!lean && count(base, 'coupole') && !tired.length && free >= 4 && rng.chance(0.3)) who = household(p, t, Math.min(5, free)) ?? who;
    if (!crates && !cargo && !who.length && !tired.length) return;
    // Sans urgence, on attend une bonne fenêtre, et que la ville ait fini d'en discuter.
    if (!crates && !rng.chance(0.55)) return;
  }
  if (!base && site < 0) return;
  pay(t, LAUNCH);
  if (cargo) pay(t, priceOf(base!, cargo));
  t.silver -= fee;
  t.modern.stock.conserves = Math.max(0, t.modern.stock.conserves - 20);
  t.modern.launched = tick;
  if (!p.moon.seed) p.moon.seed = 1 + rng.int(2 ** 30);
  const r: Rocket = { id: p.moon.next++, tribe: t.id, base: base?.id ?? -1, site: base?.site ?? site, leg: 'monte', who, cargo, crates: crates ? 40 : 14, left: tick, lands: tick + TRIP };
  p.moon.rockets.push(r);
  for (const i of who) lift(p, t, i);
}
const sum = (a: Partial<Record<Stuff, number>>, b: Partial<Record<Stuff, number>>) => {
  const out = { ...a };
  for (const [s, n] of Object.entries(b) as [Stuff, number][]) out[s] = (out[s] ?? 0) + n;
  return out;
};

const reserve = (b: Base) => Math.min(b.water, b.food) / Math.max(1, b.crew.length);
/** Moins de trois mois devant soi, et l'on ne produit pas assez. */
const short = (b: Base) => reserve(b) < 3;

/** Où se poser : ce qu'il y a dans le sol, ce qui manque en bas, et qui l'on aurait pour voisin. */
function choose(p: People, t: Tribe, pulls: Record<Pull, number>, rng: Rng): Site | null {
  if (!p.moon.seed) p.moon.seed = 1 + rng.int(2 ** 30);
  const taken = new Set([...p.moon.bases.map((b) => b.site), ...p.moon.rockets.map((r) => r.site)]);
  const likes = { glace: 1.15, mer: 0.7 + 0.5 * Math.max(pulls.lumiere, pulls.air), plateau: 0.7 + 0.6 * pulls.mines, crete: 0.95, tunnel: 0.85 };
  let best: Site | null = null, top = -1;
  for (const s of sitesOf(p.moon.seed)) {
    if (taken.has(s.id)) continue;
    let v = likes[s.ground] * (0.75 + 0.5 * rng.next());
    for (const b of openBases(p)) {
      // On aime bien savoir ses amis à une journée de rover, et sa rivale sous les yeux.
      const o = p.tribes[b.tribe], near = Math.max(0, 0.7 - siteAway(s, siteOf(p, b)));
      v += near * Math.max(0.3 * (t.relations[o.id] ?? 0), 0.5 * Math.max(between(p, t, o)?.heat ?? 0, rivalry(p, t, o)?.heat ?? 0));
    }
    if (v > top) (top = v), (best = s);
  }
  return best;
}

/** Ce qu'il faudrait bâtir maintenant : d'abord ce qui manque, ensuite ce dont la ville rêve. */
export function wanted(p: People, b: Base, pulls: Record<Pull, number>, rng: Rng): ModuleId | '' {
  if (b.parts.some((x) => x.built < 1)) return '';
  const n = Math.max(3, b.crew.length), kids = b.crew.filter((h) => h.role === 'enfant').length, ground = siteOf(p, b).ground;
  const eats = 8 * count(b, 'serre'), drinks = 10 * yieldOf(p, b, 'eau') * count(b, 'glace');
  const s: Record<ModuleId, number> = {
    sas: 0,
    panneaux: b.load > 0.85 * b.power ? 3 : 0,
    glace: drinks < n + 2 * count(b, 'serre') ? 2.4 : 0,
    serre: eats < n ? 2 : 0,
    chambres: b.crew.length >= beds(b) - 1 ? 1.7 : 0,
    labo: 0.9 + 0.7 * pulls.curiosite,
    mine: 0.8 + 0.6 * pulls.mines,
    moisson: 0.7 + 0.6 * Math.max(pulls.lumiere, pulls.air),
    atelier: 1.1,
    pile: 1.2,
    catapulte: 0.9 + 0.3 * pulls.commerce,
    oreille: 0.5 + 0.8 * pulls.curiosite,
    coupole: 1.3,
    ecole: kids >= 3 ? 2.5 : 0,
  };
  let best: ModuleId | '' = '', top = 0.3;
  for (const id of MODULE_IDS) {
    const m = MODULES[id], have = owns(b, id);
    if (have >= m.most || m.needs?.some((q) => !count(b, q))) continue;
    // Une deuxième mine attend que l'on ait le reste.
    const v = s[id] * (m.best === ground ? 1.5 : 1) * (have && id !== 'panneaux' && id !== 'chambres' && id !== 'serre' && id !== 'glace' ? 0.35 : 1) * (0.85 + 0.3 * rng.next());
    if (v > top) (top = v), (best = id);
  }
  return best;
}

/** Les rôles qui n'ont personne, sans compter ceux qui rentrent. */
function missing(b: Base, leaving: number[]): RoleId[] {
  const need = posts(b);
  for (const h of b.crew) {
    if (leaving.includes(h.who)) continue;
    const k = need.indexOf(h.role);
    if (k >= 0) need.splice(k, 1);
  }
  return need;
}

const SUITED: Partial<Record<RoleId, Craft[]>> = {
  chef: ['astronaute', 'officier', 'ingenieur'], pilote: ['astronaute', 'aviateur'], ingenieur: ['ingenieur', 'technicien', 'electricien', 'mecanicien'], jardinier: ['agronome'],
  geologue: ['mineur', 'foreur'], medecin: ['medecin'], savant: ['physicien', 'informaticien', 'academicien', 'ingenieur'], maitre: ['instituteur'],
};
const fit = (p: People, t: Tribe, i: number) =>
  p.alive[i] === 1 && p.army[i] < 0 && i !== t.chief && i !== t.ruler && p.health[i] > 0.7 && p.sick[i] <= 0 && p.pregnantSince[i] < 0 && !isAloft(t, i) && !t.posted.includes(i) && !t.expeditions.some((e) => e.crew.includes(i))
  && !t.convoys.some((c) => c.folk.includes(i)) && !t.roamers.some((r) => r.who === i) && !isOutlaw(t, i) && p.post[i] < 0;

/** Trois ans en bas avant de repartir. */
const HOME = 3 * YEAR;
/** Qui part : ceux dont c'est le métier, puis ceux qui n'ont jamais su rester en place. */
function volunteers(p: People, t: Tribe, roles: RoleId[], tick: number): number[] {
  if (!roles.length) return [];
  const folk = (p.members[t.id] ?? []).filter((i) => fit(p, t, i) && tick - (p.moon.back[i] ?? -1e9) > HOME && p.age[i] >= 23 && p.age[i] < 52 && p.know.writing[i] >= KNOWS), out: number[] = [];
  const nursing = new Set((p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] < 6).map((i) => p.mother[i]));
  for (const role of roles) {
    let best = -1, top = -9;
    for (const i of folk) {
      if (out.includes(i) || nursing.has(i)) continue;
      const craft = craftOf(p.craft[i]), rank = craft ? (SUITED[role]?.indexOf(craft) ?? -1) : -1;
      const v = p.curiosity[i] - 0.4 * p.caution[i] + 0.3 * p.drive[i] + (rank >= 0 ? 1.2 - 0.25 * rank : 0) + ((i * 31 + tick) % 17) / 60;
      if (v > top) (top = v), (best = i);
    }
    if (best < 0) break;
    out.push(best);
  }
  return out;
}
/** Un couple et ses enfants, que l'aventure tente plus qu'elle ne les inquiète. */
function household(p: People, t: Tribe, most: number): number[] | null {
  let best: number[] | null = null, top = 0.5;
  for (const i of p.members[t.id] ?? []) {
    const w = p.partner[i];
    if (p.sex[i] !== 0 || w < 0 || p.tribe[w] !== t.id || !fit(p, t, i) || !fit(p, t, w) || p.age[i] < 22 || p.age[i] > 40 || p.age[w] > 48) continue;
    const kids = (p.members[t.id] ?? []).filter((c) => p.alive[c] && p.age[c] < 15 && (p.mother[c] === i || p.father[c] === w));
    if (kids.length + 2 > most || kids.some((c) => p.age[c] < 1 || !fit(p, t, c))) continue;
    const v = (p.curiosity[i] + p.curiosity[w]) / 2 - 0.4 * p.caution[i] + 0.1 * kids.length;
    if (v > top) (top = v), (best = [i, w, ...kids]);
  }
  return best;
}

/** Tous les jours : les fusées avancent, et chaque base a son mois, chacune son tour. */
export function dailyMoon(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const m = p.moon;
  if (m.rockets.length) m.rockets = m.rockets.filter((r) => fly(p, r, rng, chronicle, tick));
  for (const b of m.bases) {
    if (b.closed >= 0) continue;
    roll(p, b, chronicle, tick);
    if (b.closed < 0 && (day + b.id * 11) % 30 === 0) turn(p, b, rng, chronicle, tick);
  }
  if (day % 30 === 17 && m.bases.length) togetherness(p, rng, chronicle, tick);
}

/** L'appel : qui est encore là, et à qui est cette base ? */
function roll(p: People, b: Base, chronicle: Chronicle, tick: number): void {
  if (!b.crew.length) return;
  const dead = b.crew.filter((h) => !p.alive[h.who]);
  if (dead.length) {
    b.crew = b.crew.filter((h) => p.alive[h.who]);
    for (const h of dead) bury(p, b, h.who, chronicle, tick);
  }
  let t = p.tribes[b.tribe];
  // Leur ville s'est fondue dans une autre : la base aussi, et personne là-haut ne l'a senti passer.
  if (b.crew.length && b.crew.every((h) => p.tribe[h.who] !== b.tribe)) {
    b.tribe = p.tribe[b.crew[0].who];
    t = p.tribes[b.tribe];
    for (const h of b.crew) if (p.tribe[h.who] === t.id) lift(p, t, h.who);
  }
  const gone = b.crew.filter((h) => p.tribe[h.who] !== b.tribe);
  if (gone.length) b.crew = b.crew.filter((h) => p.tribe[h.who] === b.tribe);
  // On ne gouverne pas une ville depuis la Lune, pas encore.
  const L = b.crew.find((h) => h.who === t.chief || h.who === t.ruler);
  if (L) {
    b.crew = b.crew.filter((h) => h !== L);
    land(p, t, L.who);
    const w = p.names[L.who], e = him(p, L.who, '', 'e');
    chronicle.add(tick, `On compte les voix deux fois, parce que c’est embarrassant : ${w} est choisi${e} pour mener ${the(t)}, et se trouve sur la Lune. ${him(p, L.who, 'Il', 'Elle')} l’apprend avec une seconde de retard, dit « ah », et demande trois jours pour rentrer.`, t.id, above(L.who, b.id));
  }
}
function bury(p: People, b: Base, i: number, chronicle: Chronicle, tick: number): void {
  const t = p.tribes[b.tribe], w = p.names[i];
  t.modern.aloft = t.modern.aloft.filter((k) => k !== i);
  b.lost++;
  note(b, 'mort', tick, `${w} repose près de la base`);
  if (p.moon.told.tombe) return;
  p.moon.told.tombe = tick;
  chronicle.add(tick, `On ne savait pas où. On a choisi une butte d’où l’on voit la Terre. ${w} repose près de « ${b.name} », la base de ${the(t)}, sous des pierres que rien ne déplacera jamais. Tout autour, il y a encore ses pas, et l’on fait attention à ne pas marcher dessus.`, t.id, above(b.crew[0]?.who ?? i, b.id));
}

const NAMES = ['Première Lampe', 'Le Perchoir', 'Bonsoir', 'La Veilleuse', 'Les Tomates', 'Sans-Vent', 'Le Balcon', 'Minuit', 'Grand-Calme', 'Le Gué', 'Petite-Ourse', 'La Bouilloire', 'Longue-Vue', 'Belle-Étoile', 'Le Grenier', 'La Marelle', 'Au-Revoir', 'Bottes-Grises'];

/** Où en est cette fusée ? (Faux quand elle est rentrée.) */
function fly(p: People, r: Rocket, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  if (tick < r.lands) return true;
  const m = p.moon, t = p.tribes[r.tribe];
  if (r.leg === 'monte') {
    let b = m.bases.find((x) => x.id === r.base);
    r.who = r.who.filter((i) => p.alive[i] && p.tribe[i] === t.id);
    if (!b) b = settle(p, r, rng, chronicle, tick);
    else if (b.closed >= 0) reopen(p, b, r, chronicle, tick);
    b.food += r.crates;
    b.water += r.crates;
    if (r.cargo) b.parts.push({ id: r.cargo, built: 0, at: tick });
    const lacking = missing(b, b.crew.filter((h) => tired(h.since, tick) && !h.stay).map((h) => h.who));
    for (const i of r.who) if (!b.crew.some((h) => h.who === i)) {
      const kid = p.age[i] < 16, role: RoleId = kid ? 'enfant' : (lacking.shift() ?? 'ingenieur');
      // Qui vient avec ses enfants ne vient pas pour un an.
      const family = kid || r.who.some((c) => p.age[c] < 15 && (p.mother[c] === i || p.father[c] === i));
      b.crew.push({ who: i, role, since: tick, stay: family });
    }
    r.base = b.id;
    r.leg = 'pose';
    r.lands = tick + TRIP;
    return true;
  }
  if (r.leg === 'pose') {
    const b = m.bases.find((x) => x.id === r.base);
    // Ceux dont c'est le tour rentrent, à condition que quelqu'un garde la maison.
    const back = b ? b.crew.filter((h) => !h.stay && h.role !== 'enfant' && tired(h.since, tick)) : [];
    r.who = b ? back.slice(0, Math.max(0, b.crew.length - 2)).map((h) => h.who) : [];
    if (b) {
      b.crew = b.crew.filter((h) => !r.who.includes(h.who));
      if (!count(b, 'catapulte')) {
        const iron = Math.min(20, b.metal), gas = Math.min(8, b.gas);
        ship(t, b, iron, gas);
      }
    }
    r.leg = 'rentre';
    r.cargo = '';
    r.left = tick;
    r.lands = tick + TRIP;
    return true;
  }
  for (const i of r.who) {
    if (p.tribe[i] !== t.id) continue;
    land(p, t, i);
    if (!p.alive[i]) continue;
    p.moon.back[i] = tick;
    honor(p, i, 0.3, 'a vécu un an sur la Lune');
  }
  for (const i in p.moon.back) if (tick - p.moon.back[i] > HOME) delete p.moon.back[i];
  return false;
}
const tired = (since: number, tick: number) => tick - since > 1.1 * YEAR;
/** Ce qui descend : du métal pour les fonderies, du gaz pour les centrales. */
function ship(t: Tribe, b: Base, iron: number, gas: number): void {
  b.metal -= iron;
  b.gas -= gas;
  t.modern.stock.acier += iron;
  t.modern.stock.puces += 0.12 * iron;
  b.sent.metal += iron / 6;
  b.sent.gas += gas / 6;
}

function settle(p: People, r: Rocket, rng: Rng, chronicle: Chronicle, tick: number): Base {
  const m = p.moon, t = p.tribes[r.tribe], site = sitesOf(m.seed)[r.site], used = new Set(m.bases.map((b) => b.name)), others = openBases(p);
  const free = NAMES.filter((n) => !used.has(n)), pool = GROUNDS[site.ground].names.filter((n) => !Object.values(m.names).includes(n));
  m.names[site.id] ??= pool.length ? pool[rng.int(pool.length)] : `le cratère ${p.names[r.who[0]] ?? t.name}`;
  const b: Base = {
    id: m.next++, tribe: t.id, site: site.id, name: free[rng.int(free.length)] ?? `Lampe ${m.bases.length + 1}`, since: tick, parts: [{ id: 'sas', built: 1, at: tick }], crew: [],
    water: 0, food: 0, power: 6, load: 3, metal: 0, gas: 0, sent: { metal: 0, gas: 0 }, dark: 0, told: tick, past: [], born: 0, lost: 0, closed: -1,
  };
  m.bases.push(b);
  m.last = tick;
  const i = r.who[0], w = p.names[i], place = m.names[site.id], spot = where(site.ground, place);
  note(b, 'pose', tick, `${w} et ${r.who.length - 1} autres se posent ${spot}`);
  if (i !== undefined) honor(p, i, others.length ? 0.6 : 1.4, others.length ? 'a ouvert une maison sur la Lune' : 'a ouvert la première porte sur la Lune');
  const near = others.map((o) => [siteAway(site, siteOf(p, o)), o] as const).sort((x, y) => x[0] - y[0])[0], O = near && p.tribes[near[1].tribe];
  const sour = O && O !== t && near[0] < 0.55 && ((t.relations[O.id] ?? 0) < -0.05 || (between(p, t, O)?.heat ?? 0) > 0.35 || (rivalry(p, t, O)?.heat ?? 0) > 0.35);
  if (!m.bases.some((x) => x !== b))
    chronicle.add(tick, `Trois jours de voyage, puis un nuage de poussière qui retombe tout droit, faute de vent. ${w} pose une caisse, une lampe et une bouilloire. On n’est plus en visite : ${the(t)} a une maison sur la Lune, au bord ${de(place)}. On l’appelle « ${b.name} », parce qu’il fallait bien écrire quelque chose sur la porte.`, t.id, above(i, b.id, 'moon', 12));
  else if (sour)
    chronicle.add(tick, anew(p, 'lune-face', [
      `${cap(the(t))} se pose ${spot}, en face de « ${near[1].name} », la base de ${the(O)}. « Pure coïncidence », dit ${w}, qui a fait quatre cent mille kilomètres pour être là. En face, on éteint les lumières, et l’on regarde.`,
      `Il y avait toute la Lune. ${cap(the(t))} a choisi ${place}, juste sous les hublots de ${the(O)}. ${w} fait un signe de la main. On lui répond, au bout d’une heure, avec un projecteur.`,
    ]), t.id, above(i, b.id));
  else
    chronicle.add(tick, anew(p, 'lune-pose', [
      `Une lumière de plus sur la Lune : « ${b.name} », la base de ${the(t)}, ${spot}. Sur Terre, des enfants la cherchent aux jumelles, et la trouvent.`,
      `${w} descend l’échelle, vérifie que l’air ne siffle pas, et écrit « ${b.name} » au marqueur sur la porte. ${cap(the(t))} a sa maison sur la Lune, elle aussi, ${spot}.`,
      `Le premier message de « ${b.name} » arrive chez ${the(t)} : « Tout va bien. On a oublié le sel. » La base est posée ${spot}, et la prochaine fusée est dans un mois.`,
    ]), t.id, above(i, b.id));
  return b;
}
function reopen(p: People, b: Base, r: Rocket, chronicle: Chronicle, tick: number): void {
  const t = p.tribes[r.tribe], was = p.tribes[b.tribe], w = p.names[r.who[0]], years = Math.max(1, Math.round((tick - b.closed) / YEAR));
  b.closed = -1;
  b.tribe = t.id;
  note(b, 'rouvre', tick, `${w} rallume la lampe`);
  if (r.who[0] === undefined) return;
  chronicle.add(tick, t === was
    ? `${w} pousse la porte de « ${b.name} », fermée depuis ${years > 1 ? `${years} ans` : 'un an'}. Rien n’a bougé, pas même la poussière. Il y a une tasse sur la table. ${cap(the(t))} a retrouvé sa maison sur la Lune.`
    : `La porte de « ${b.name} » n’était pas fermée à clé. ${w}, de ${the(t)}, y trouve une bouilloire, une lampe, et un mot de ${the(was)} : « Servez-vous. »`, t.id, above(r.who[0], b.id));
}

/** Le mois d'une base : du courant, de l'eau, du pain, et ce que l'on en fait. */
function turn(p: People, b: Base, rng: Rng, chronicle: Chronicle, tick: number): void {
  const t = p.tribes[b.tribe], n = b.crew.length;
  if (!n) return close(p, b, chronicle, tick, true);
  const adults = b.crew.filter((h) => h.role !== 'enfant').length, needs = posts(b).length;
  const hands = Math.min(1, adults / Math.max(1, needs)), out = tick < b.dark;
  b.power = 0;
  b.load = n;
  for (const x of b.parts) {
    if (x.built < 1) continue;
    const w = MODULES[x.id].power;
    if (w < 0) b.power -= w * (x.id === 'panneaux' ? yieldOf(p, b, 'soleil') : 1);
    else b.load += w;
  }
  const run = out ? 0.15 : Math.min(1, b.power / Math.max(1, b.load)) * (0.4 + 0.6 * hands);
  // Boire, manger.
  const greens = count(b, 'serre');
  b.water = Math.max(0, Math.min(200, b.water + 10 * yieldOf(p, b, 'eau') * count(b, 'glace') * run - n - 2 * greens * run));
  b.food = Math.max(0, Math.min(200, b.food + 8 * greens * run * (b.water > 0 ? 1 : 0.2) - n));
  // Creuser, tamiser.
  b.metal = Math.min(120, b.metal + 7 * yieldOf(p, b, 'metal') * count(b, 'mine') * run);
  b.gas = Math.min(40, b.gas + 2.4 * yieldOf(p, b, 'gaz') * count(b, 'moisson') * run);
  b.sent.metal *= 0.86;
  b.sent.gas *= 0.86;
  if (count(b, 'catapulte') && run > 0.5) ship(t, b, Math.min(24, b.metal), Math.min(8, b.gas));
  // Le chantier en cours : ceux qui ne sont ni au jardin ni au lit s'y mettent tous.
  const site = b.parts.find((x) => x.built < 1);
  if (site) {
    site.built = Math.min(1, site.built + (adults * 9 * (0.4 + 0.6 * run)) / MODULES[site.id].days);
    if (site.built >= 1) finished(p, b, site.id, rng, chronicle, tick);
  }
  for (const h of b.crew) grow(p, b, h, tick);
  // Plus rien dans les réserves : on n'attend pas la dernière boîte.
  if (b.water <= 0 || b.food <= 0) return starve(p, b, chronicle, tick);
  moonScenes(p, b, rng, chronicle, tick);
}

/** On grandit, on vieillit, on change d'idée sur la date du retour. */
function grow(p: People, b: Base, h: Base['crew'][number], tick: number): void {
  const i = h.who;
  if (h.role === 'enfant' && p.age[i] >= 16) h.role = missing(b, [])[0] ?? 'ingenieur';
  else if (h.role !== 'ancien' && h.role !== 'enfant' && p.age[i] >= 64 && h.stay) h.role = 'ancien';
  // Là où il y a un pommier et quelqu'un que l'on aime, on ne demande plus quand on rentre.
  if (!h.stay && count(b, 'coupole') && tick - h.since > YEAR && (p.partner[i] >= 0 ? b.crew.some((o) => o.who === p.partner[i]) : p.curiosity[i] > 0.65)) h.stay = true;
}

/** Une ville qui ne peut plus rien envoyer rappelle les siens ; mais la porte d'à côté est parfois ouverte. */
function starve(p: People, b: Base, chronicle: Chronicle, tick: number): void {
  const t = p.tribes[b.tribe], host = openBases(p).filter((o) => o !== b && o.food > 2 * (o.crew.length + b.crew.length) && o.water > 2 * (o.crew.length + b.crew.length)).sort((x, y) => siteAway(siteOf(p, b), siteOf(p, x)) - siteAway(siteOf(p, b), siteOf(p, y)))[0];
  if (host && host.tribe !== b.tribe) {
    const O = p.tribes[host.tribe], give = Math.min(40, 0.4 * Math.min(host.food, host.water)), w = p.names[host.crew[0]?.who ?? b.crew[0].who];
    host.food -= give;
    host.water -= give;
    b.food += give;
    b.water += give;
    helped(p, b, host, tick);
    note(b, 'secours', tick, `« ${host.name} » partage ses réserves`);
    chronicle.add(tick, anew(p, 'lune-pain', [
      `Il restait une boîte à « ${b.name} », et l’on regardait l’étiquette à tour de rôle. ${w}, de ${the(O)}, arrive en rover avec quarante caisses, de l’eau et du sel. ${cap(the(t))} demande combien elle doit. « Une recette », répond-on.`,
      `La fusée de ${the(t)} ne vient pas. À « ${b.name} », on a compté les biscuits, puis on les a recomptés plus petits. Quelqu’un frappe à la porte : c’est ${w}, de ${the(O)}, avec la moitié de sa serre dans une remorque.`,
    ]), t.id, above(b.crew[0].who, b.id, 'handshake', 9));
    return;
  }
  close(p, b, chronicle, tick, false);
}
/** Un coup de main là-haut pèse plus lourd que dix ans de discours en bas. */
export function helped(p: People, b: Base, by: Base, tick: number): void {
  const A = p.tribes[b.tribe], B = p.tribes[by.tribe];
  p.moon.told.secours = tick;
  if (A === B) return;
  for (const [X, Y] of [[A, B], [B, A]]) X.relations[Y.id] = Math.min(1, (X.relations[Y.id] ?? 0) + 0.25);
  for (const r of [between(p, A, B), rivalry(p, A, B)]) if (r) r.heat = Math.max(0, r.heat - 0.2);
}

function close(p: People, b: Base, chronicle: Chronicle, tick: number, empty: boolean): void {
  const t = p.tribes[b.tribe];
  for (const h of b.crew) land(p, t, h.who);
  const one = b.crew[0]?.who ?? -1;
  b.crew = [];
  b.closed = tick;
  b.sent = { metal: 0, gas: 0 };
  note(b, 'ferme', tick, empty ? 'Plus personne' : 'On ferme les vannes, et l’on rentre');
  if (!empty && one >= 0) chronicle.add(tick, anew(p, 'lune-ferme', [
    `${cap(the(t))} n’a plus de quoi remplir les fusées. On ferme les vannes l’une après l’autre, on laisse une lampe allumée, et tout le monde rentre. « ${b.name} » attend dans le noir, exactement comme on l’a laissée.`,
    `Le dernier geste a été de laver les tasses. Faute de vivres, ${the(t)} rappelle les siens, et « ${b.name} » ferme sa porte. Sans vent ni pluie, elle sera encore neuve dans mille ans.`,
  ]), t.id, above(one, b.id));
}

/** Ce qu'un module change le jour où il marche ; la première fois sur la Lune, tout le monde en parle. */
function finished(p: People, b: Base, id: ModuleId, rng: Rng, chronicle: Chronicle, tick: number): void {
  const t = p.tribes[b.tribe], m = MODULES[id], hand = b.crew.find((h) => m.staff.includes(h.role)) ?? b.crew[rng.int(b.crew.length)], w = p.names[hand.who];
  if (id !== 'panneaux') note(b, 'bati', tick, cap(m.names[count(b, id) > 1 ? 1 : 0]) + ' marche');
  const tale = FIRSTS[id];
  if (!tale || p.moon.told[id]) return;
  p.moon.told[id] = tick;
  chronicle.add(tick, tale({ w, b: `« ${b.name} »`, c: the(t), il: him(p, hand.who, 'il', 'elle'), Il: him(p, hand.who, 'Il', 'Elle'), n: b.crew.length }), t.id, above(hand.who, b.id, 'moon', id === 'coupole' || id === 'serre' ? 10 : 8));
  if (FAME[id]) honor(p, hand.who, 0.8, FAME[id]);
}
const FAME: Partial<Record<ModuleId, string>> = {
  glace: 'a trouvé de l’eau sur la Lune', serre: 'a cueilli la première tomate de la Lune', oreille: 'a tendu l’oreille depuis la Lune', coupole: 'a planté un arbre sur la Lune', catapulte: 'a lancé une caisse depuis la Lune',
};
interface Say {
  w: string;
  b: string;
  c: string;
  il: string;
  Il: string;
  n: number;
}
const FIRSTS: Partial<Record<ModuleId, (s: Say) => string>> = {
  glace: (s) => `Au fond d’un trou où le soleil n’est jamais entré, ${s.w} casse un morceau de nuit : c’est de la glace. On la fait fondre, on la filtre, on la goûte à la cuillère. Elle a un goût de pierre, et quatre milliards d’années. À ${s.b}, la base de ${s.c}, on ne fait plus venir l’eau de la Terre.`,
  serre: (s) => `La première tomate de la Lune ne pèse presque rien. À ${s.b}, on la coupe en ${spell(s.n)}, sans parler, avec le couteau du commandant. ${s.w} garde les graines, et ne dit pas où. ${cap(s.c)} reçoit la photo d’une assiette vide.`,
  labo: (s) => `${s.w} pose sur la table de ${s.b} un caillou plus vieux que tous les pays. Dessous, au microscope, il y a le jour où la Lune est née : un choc, du feu, puis plus rien pendant très longtemps. ${cap(s.c)} refait imprimer ses livres d’école.`,
  mine: (s) => `On creuse à ${s.b}. Cela ne fait aucun bruit, et ${s.w} dit que c’est le plus étrange : la pelle mord, la pierre casse, et l’on n’entend que soi respirer. Le premier lingot fondu sur la Lune part chez ${s.c}, où il sert de presse-papiers.`,
  moisson: (s) => `Une machine large comme une rue avance au pas dans la poussière et laisse derrière elle un champ labouré où rien ne poussera. ${s.w} la suit à pied. Elle tamise un gaz venu du soleil, si rare en bas qu’on le compte en grammes. Une caisse de ${s.b}, et ${s.c} s’éclaire tout un mois.`,
  atelier: (s) => `On cuit la poussière grise, et il en sort des briques noires. Le premier mur né sur la Lune est à ${s.b}, et il est de travers. ${s.w} propose de le refaire. On vote : on le garde.`,
  pile: (s) => `Quatorze jours de nuit, et pour la première fois personne ne compte les batteries. À ${s.b}, le petit réacteur ronronne sous trois mètres de poussière. ${s.w} a poussé tous les lits contre le mur tiède.`,
  catapulte: (s) => `Dix kilomètres de rails qui ne mènent nulle part. Au bout, ${s.b} lance ses caisses dans le vide, sans une goutte de carburant. Quatre jours plus tard, la première descend sous trois parachutes chez ${s.c}. ${s.w} y avait glissé une lettre, et une chaussette à repriser.`,
  oreille: (s) => `Derrière les collines, là où les radios de la Terre se taisent enfin, ${s.b} tend une grande oreille d’acier vers le reste du ciel. Premier enregistrement : rien, pendant onze jours. ${s.w} dit que c’est le plus beau silence que l’on ait jamais mesuré.`,
  coupole: (s) => `On a gonflé une bulle grande comme une place de village, et mis de la vraie terre dedans. ${cap(s.b)} a maintenant un banc, un pommier dans un tonneau, et un endroit d’où l’on voit la planète entière au-dessus des branches. Le soir même, ${s.w} défait sa valise.`,
  ecole: (s) => `Des élèves qui n’ont jamais vu la mer, et une récréation où l’on saute à quatre mètres : la première école de la Lune ouvre à ${s.b}. La leçon du jour parle de la pluie. ${s.w} sort un arrosoir, et l’on applaudit.`,
};

/** Là-haut, on n'a d'enfants que sous une coupole, et à deux. (Vrai pour tous ceux qui sont restés en bas, sauf si l'autre est parti.) */
export function maySettle(p: People, i: number): boolean {
  const t = p.tribes[p.tribe[i]], w = p.partner[i];
  if (!t.modern.aloft.length) return true;
  const up = isAloft(t, i);
  if (up !== isAloft(p.tribes[p.tribe[w]], w)) return false;
  const b = up ? baseOf(p, i) : undefined;
  return !up || (!!b && count(b, 'coupole') > 0 && b === baseOf(p, w) && b.crew.length < beds(b));
}

/** Un enfant dont la mère est là-haut. (Vrai si la chronique l'a raconté à sa façon.) */
export function bornAloft(p: People, mother: number, kid: number, chronicle: Chronicle, tick: number): boolean {
  const t = p.tribes[p.tribe[mother]];
  if (!isAloft(t, mother)) return false;
  const b = baseOf(p, mother);
  if (!b) return false;
  lift(p, t, kid);
  b.crew.push({ who: kid, role: 'enfant', since: tick, stay: true });
  const h = handOf(b, mother);
  if (h) h.stay = true;
  const f = b.crew.find((o) => o.who === p.father[kid]);
  if (f) f.stay = true;
  b.born++;
  const w = p.names[kid], e = him(p, kid, '', 'e');
  note(b, 'ne', tick, `Naissance de ${w}`);
  if (p.moon.told.enfant) return true;
  p.moon.told.enfant = tick;
  honor(p, kid, 1.2, him(p, kid, 'est le premier enfant né sur la Lune', 'est la première enfant née sur la Lune'));
  chronicle.add(tick, `${w} est né${e} cette nuit à « ${b.name} », la base de ${the(t)}, et ne pèse pas plus lourd qu’une pomme. C’est la première personne au monde qui n’est pas née sur la Terre. ${p.names[mother]} lui montre la planète bleue, au-dessus de la porte, et ${him(p, kid, 'il', 'elle')} tend la main pour l’attraper.`, t.id, above(kid, b.id, 'heart', 12));
  return true;
}

/** Ce que la Lune change en bas, chaque mois (voir effects, dans modern/life.ts). */
export function moonGifts(p: People, t: Tribe): void {
  const fx = t.modern.fx;
  for (const b of basesOf(p, t)) {
    const on = b.crew.length ? Math.min(1, b.power / Math.max(1, b.load)) : 0;
    fx.savoir += on * (0.08 * count(b, 'labo') + 0.12 * count(b, 'oreille'));
    // Le gaz du soleil : du courant sans fumée. (Une caisse par mois éclaire un millier de gens.)
    const lit = Math.min(1, (b.sent.gas * 700) / Math.max(200, t.population));
    fx.propre += 0.22 * lit;
    fx.industrie += 0.1 * lit;
    fx.tresor += 0.12 * lit + 0.06 * Math.min(1, b.sent.metal / 8);
    fx.nouvelles += 0.02;
  }
  if (p.moon.town && basesOf(p, t).length) (fx.savoir += 0.06), (fx.ordre += 0.04);
}

// --- Leurs heures ---

const hash = (a: number, b: number) => {
  let h = Math.imul(a ^ Math.imul(b + 7, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  return ((Math.imul(h, 0xc2b2ae35) >>> 8) & 0xffff) / 0x10000;
};
export function moonHour(p: People, i: number, W: number, tick: number, hours: number): void {
  const b = baseOf(p, i), hour = (tick + (i % 3) * 8) % 24, asleep = hour < 8;
  const thin = b && b.food < b.crew.length ? 0.55 : 0.3;
  p.hunger[i] = Math.min(p.hunger[i], thin);
  p.thirst[i] = Math.min(p.thirst[i], 0.3);
  p.cold[i] = b && tick < b.dark ? 0.45 : Math.min(p.cold[i], 0.2);
  p.boredom[i] = p.loneliness[i] = 0;
  p.fatigue[i] = asleep ? Math.max(0, p.fatigue[i] - 0.1 * hours) : 0.3;
  [p.x[i], p.y[i]] = nowhere(W, b?.id ?? 0);
  p.targetX[i] = p.x[i];
  p.targetY[i] = p.y[i];
  // (Dans la fusée, il n'est encore à personne.)
  if (!b) {
    p.action[i] = asleep ? Action.Sleep : Action.Explore;
    p.reason[i] = asleep ? him(p, i, ABED[0], ABED[1]) : FLYING[Math.floor(3 * hash(i, Math.floor(tick / 6)))];
    return;
  }
  const h = handOf(b, i)!, set = ROLES[h.role].doing, k = hash(i, Math.floor(tick / 5)), site = b.parts.find((x) => x.built < 1);
  p.action[i] = asleep ? Action.Sleep : hour < 18 ? Action.Work : Action.Socialize;
  p.reason[i] = asleep ? him(p, i, ABED[0], ABED[1])
    : tick < b.dark ? 'souffle dans ses mains, et regarde l’aiguille des batteries'
    : hour >= 18 ? SPARE[Math.floor(SPARE.length * k)]
    : site && h.role !== 'enfant' && k < 0.45 ? `monte ${MODULES[site.id].names[0]}, en combinaison`
    : set[Math.floor(set.length * k)];
}
/** « jardinière à « Bonsoir », sur la Lune ». */
export function moonJob(p: People, i: number): string {
  const b = baseOf(p, i), h = b && handOf(b, i);
  return h ? `${ROLES[h.role].names[p.sex[i] ? 0 : 1]} à « ${b.name} », sur la Lune` : 'en route pour la Lune';
}
