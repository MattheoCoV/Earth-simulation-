import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { KNOWS } from '../mind/learning';
import { isFree, isHired } from '../society/bondage';
import { markets } from '../society/money';
import { isApart } from '../society/roamers';
import { isOutlaw } from '../society/outlaws';
import { Job } from '../society/trades';
import type { World } from '../world/world';
import { uniformOf } from './army';
import { CRAFTS } from './crafts';
import { EDIFICES } from './edifices';
import { STUFF_IDS, type Craft, type Stuff } from './ids';
import { linkedBy } from './lines';
import { RECIPES, RECIPE_IDS, type Load, type Recipe } from './recipes';
import { buildingsOf, craftCode, craftOf, ironclad, shutIn, useOf, type Building } from './state';
import { edge } from './renown';
import { STUFF } from './stuff';
import { lineSpeed } from '../veins/effects';
import { RUNS } from './techs';
import { crewOf, have, put, raise, seamsHere, take, wideOf } from './yards';

/**
 * L'économie des temps modernes : des places, des gens, des matières, des marchés.
 *
 * Tout se règle une fois par mois, avec les heures que les gens ont vraiment passées à l'ouvrage. Le reste suit les tableaux :
 * chaque ligne de recipes.ts prend ce qu'elle trouve, et s'arrête quand il lui manque quelque chose. Personne n'ordonne la pénurie :
 * une mine noyée arrête le fourneau, le fourneau arrête l'usine, et la gare attend ses rails.
 */
const MONTH_HOURS = 11 * 30;

// --- Qui travaille où ---

/** Part des adultes que les champs peuvent laisser partir. */
export const spareHands = (t: Tribe) => Math.min(0.72, 0.07 + t.modern.fx.bras);

/** (Ceux qui vivent dans une ferme ou un hameau ont déjà de quoi faire.) */
const canWork = (p: People, t: Tribe, i: number) => p.alive[i] === 1 && p.age[i] >= 15 && p.age[i] <= 64 && p.army[i] < 0 && isFree(p, i) && !isHired(p, i) && !isOutlaw(t, i) && !isApart(t, i) && i !== t.chief && p.health[i] > 0.35 && p.post[i] < 0;

/** À quel point cette personne convient pour cette place (-1 : elle n'a pas l'instruction qu'il faut). */
function suits(p: People, i: number, c: Craft): number {
  const f = CRAFTS[c], read = p.know.writing[i];
  if (f.school >= 0.3 && read < KNOWS * (f.school >= 0.5 ? 1 : 0.6)) return -1;
  const strong = p.age[i] < 45 ? 0.3 : 0;
  return 1 + (f.school >= 0.3 ? read + p.curiosity[i] : 0.3 * p.drive[i] + strong) + (f.risk && f.risk > 0.005 ? 0.4 * (1 - p.caution[i]) : 0);
}

/** Une fois par mois : ouvrir les places, garder ceux qui y sont, embaucher parmi ceux qui n'ont pas de métier. */
export function employ(p: People, t: Tribe, tick: number): void {
  const m = t.modern, list = buildingsOf(p, t), members = p.members[t.id] ?? [];
  let adults = 0, busy = 0;
  for (const i of members) if (p.alive[i] && p.age[i] >= 15 && p.age[i] <= 64) (adults++, ((p.job[i] !== Job.None && p.job[i] !== Job.Worker) || p.post[i] >= 0) && busy++);
  // Il en faut toujours quelques-uns aux champs, même avec un tracteur, et les vieux métiers gardent les leurs.
  m.hands = Math.max(0, Math.floor(Math.min(adults * spareHands(t), 0.94 * adults - busy)));

  // Ce qui passe d'abord : les chantiers en route, puis ce dont les stocks sont les plus bas.
  const order = list.map((b) => ({ b, rank: b.built < 1 ? 1.4 : rankOf(t, b) })).sort((x, y) => y.rank - x.rank);
  let left = m.hands;
  const seats = new Map<Building, [Craft, number][]>();
  m.places = 0;
  const more = 1 + hiring(t, list, tick);
  for (const { b, rank } of order) {
    const plan: [Craft, number][] = b.built < 1 ? [['batisseur', crewOf(t)]] : (Object.entries(EDIFICES[b.works.id].staff) as [Craft, number][]).map(([c, n]) => [c, Math.round(n * wideOf(t, b.works.id) * (isService(b) ? more : 1))]);
    const full = plan.reduce((s, [, n]) => s + n, 0);
    if (b.built >= 1) b.works.full = full;
    m.places += full;
    // À court de bras, chacun en a un peu ; un entrepôt plein renvoie du monde.
    const open = Math.max(1, Math.ceil(full * Math.min(1, 0.15 + 1.3 * rank))), give = Math.min(left, open);
    b.works.open = open;
    let rest = give;
    seats.set(b, plan.map(([c, n], k) => {
      const w = k === plan.length - 1 ? Math.min(n, rest) : Math.min(rest, Math.max(1, Math.round((n * give) / full)));
      rest -= w;
      return [c, w];
    }));
    left -= give - rest;
  }

  // Ceux qui ont déjà une place la gardent tant qu'elle existe.
  const open = new Map<string, number>(), key = (b: number, c: number) => `${b}:${c}`;
  for (const [b, plan] of seats) for (const [c, n] of plan) if (n > 0) open.set(key(p.monuments.indexOf(b), craftCode(c)), n);
  const idle: number[] = [];
  m.staff = 0;
  for (const b of list) b.works.men.fill(0);
  const settle = (i: number, at: number, code: number) => {
    const b = p.monuments[at] as Building, plan = seats.get(b)!;
    const k = plan.findIndex(([c]) => craftCode(c) === code);
    b.works.men[k] = (b.works.men[k] ?? 0) + 1;
    m.staff++;
    open.set(key(at, code), open.get(key(at, code))! - 1);
    p.job[i] = Job.Worker;
    p.craft[i] = code;
    p.bench[i] = at;
  };
  for (const i of members) {
    if (!p.alive[i]) continue;
    if (p.job[i] === Job.Worker) {
      const k = key(p.bench[i], p.craft[i]);
      if (canWork(p, t, i) && (open.get(k) ?? 0) > 0) {
        settle(i, p.bench[i], p.craft[i]);
        continue;
      }
      p.job[i] = Job.None;
      p.craft[i] = 0;
      p.bench[i] = -1;
    }
    if (p.job[i] === Job.None && canWork(p, t, i)) idle.push(i);
  }
  for (const b of list) b.works.stop = b.works.stop === 'savoir' ? '' : b.works.stop;
  // Les places qui demandent des études d'abord, sinon les savants finissent à la mine.
  const vacant = [...open].filter(([, n]) => n > 0).map(([k, n]) => [...k.split(':').map(Number), n] as [number, number, number]).sort((a, b) => CRAFTS[craftOf(b[1])!].school - CRAFTS[craftOf(a[1])!].school);
  const free = new Set(idle);
  for (const [at, code, n] of vacant) {
    const c = craftOf(code)!;
    if (!free.size) break;
    const best = [...free].map((i) => [suits(p, i, c), i] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, n);
    for (const [, i] of best) (free.delete(i), settle(i, at, code));
    if (best.length < n && CRAFTS[c].school >= 0.3 && free.size > n) (p.monuments[at] as Building).works.stop = 'savoir';
  }
}

/** Un service ne fabrique rien : on y vend, on y soigne, on y écrit, on y répond au téléphone. */
export const isService = (b: Building) => b.built >= 1 && !OF[b.works.id];
/**
 * Quand les machines font le reste, ce sont les services qui embauchent : de quoi doubler ou tripler leurs équipes,
 * si les gens ont de quoi se les offrir. Une crise les vide en premier, et l'on attend devant les grilles.
 */
function hiring(t: Tribe, list: Building[], tick: number): number {
  const m = t.modern, ease = Math.min(1, m.level / 1.2) * useOf(t, 'charpentes') * (m.slump >= 0 && tick - m.slump < 3 * 360 * 24 ? 0.4 : 1);
  if (ease < 0.05) return 0;
  let desks = 0, others = 0;
  for (const b of list) {
    const n = b.built < 1 ? crewOf(t) : Object.values(EDIFICES[b.works.id].staff).reduce((s, k) => s + k, 0) * wideOf(t, b.works.id);
    if (isService(b)) desks += n;
    else others += n * Math.min(1, 0.15 + 1.3 * (b.built < 1 ? 1 : rankOf(t, b)));
  }
  return desks ? Math.max(0, Math.min(4, (m.hands - others - desks) / desks)) * (0.15 + 0.8 * ease) : 0;
}

/** Ce bâtiment est-il utile ce mois-ci ? (0 : ses réserves débordent, 1 : on l'attend) */
function rankOf(t: Tribe, b: Building): number {
  const m = t.modern, id = b.works.id;
  // Un service (école, hôpital, gare) n'a pas de stock : il tourne toujours.
  if (!OF[id]) return 0.9;
  let need = 0;
  for (const r of OF[id] ?? []) {
    if (r.needs && useOf(t, r.needs) < 0.15) continue;
    if (r.current) need = Math.max(need, m.load > 0 ? Math.min(1.3, m.load / Math.max(1, m.power)) : 0.3);
    // Il garde un quart d'avance : c'est là qu'il s'arrête.
    for (const s of Object.keys(r.gives) as Load[]) need = Math.max(need, 1.25 - have(t, s) / Math.max(1, wantOf(t, s)));
  }
  return need;
}
const OF: Partial<Record<string, Recipe[]>> = {};
for (const id of RECIPE_IDS) (OF[RECIPES[id].at] ??= []).push(RECIPES[id]);
export const recipesAt = (id: string): Recipe[] => OF[id] ?? [];

const wantOf = (t: Tribe, s: Load) => (s === 'fer' ? t.population + 40 : s === 'outils' ? 0.5 * t.population : s === 'bois' || s === 'pierre' || s === 'grain' ? 1 : t.modern.want[s]);

/** Une heure de travail, ou toute une journée. */
export function workShift(p: People, i: number, hours: number): boolean {
  const b = p.monuments[p.bench[i]];
  if (!b?.works || b.ruin || b.tribe !== p.tribe[i]) return false;
  b.works.hours += hours * Math.min(1, 0.4 + p.health[i]);
  return true;
}
/** Où est sa place, et ce qu'il y fait. */
export const benchOf = (p: People, i: number) => (p.job[i] === Job.Worker ? p.monuments[p.bench[i]] : undefined);
export function shiftWords(p: People, i: number): string {
  const c = craftOf(p.craft[i]), b = benchOf(p, i);
  return c && b?.works ? `${c === 'batisseur' ? 'bâtit' : CRAFTS[c].does}${c === 'batisseur' ? ` ${EDIFICES[b.works.id].names[0]}` : ''}` : 'travaille';
}

/** L'âge où l'on va à l'école, quand il y en a une. */
export const SCHOOL_AGE = [6, 14] as const;
/** Son école, toujours la même : un enfant sur tant dans chacune. (On ne cherche les écoles qu'une fois par heure et par ville.) */
const schools = new WeakMap<Tribe, { tick: number; list: Building[] }>();
export function schoolFor(p: People, t: Tribe, i: number, tick: number): Building | undefined {
  let s = schools.get(t);
  if (s?.tick !== tick) schools.set(t, (s = { tick, list: buildingsOf(p, t).filter((b) => b.works.id === 'ecole' && b.built >= 1) }));
  return s.list[i % Math.max(1, s.list.length)];
}

/** Là où des enfants travaillent tant qu'aucune loi ne le défend, et à quoi (voir rights.ts). */
export const MILLS: ReadonlyMap<string, string> = new Map([
  ['filature', 'rampe sous les métiers pour nouer les fils'],
  ['mine', 'ouvre et ferme une trappe, dans le noir'],
  ['usine', 'trie des boulons, parce que ses doigts sont petits'],
  ['conserverie', 'lave des boîtes à l’eau froide'],
]);
const mills = new WeakMap<Tribe, { tick: number; list: Building[] }>();
export function millFor(p: People, t: Tribe, i: number, tick: number): Building | undefined {
  let s = mills.get(t);
  if (s?.tick !== tick) mills.set(t, (s = { tick, list: buildingsOf(p, t).filter((b) => MILLS.has(b.works.id) && b.built >= 1) }));
  return s.list[i % Math.max(1, s.list.length)];
}

/** « mécanicienne à l'usine », ou '' s'il n'a pas de métier moderne. */
export function craftWords(p: People, i: number): string {
  const c = p.job[i] === Job.Worker ? craftOf(p.craft[i]) : null, b = c && benchOf(p, i);
  if (!c) return '';
  const at = b?.works && b.built >= 1 ? EDIFICES[b.works.id].names[0].replace(/^le /, 'au ').replace(/^les /, 'aux ').replace(/^(la |l’)/, 'à $1') : '';
  return `${CRAFTS[c].names[p.sex[i] ? 0 : 1]}${at ? ` ${at}` : ''}`;
}

// --- Produire ---

/** Un mois de production dans une ville. */
export function produce(p: People, world: World, t: Tribe, chronicle: Chronicle, tick: number): void {
  const m = t.modern, list = buildingsOf(p, t), under = seamsHere(world, t);
  m.made = {};
  m.used = {};
  shear(t);
  wants(t, list);
  const juice = m.load > 0 ? Math.min(1, m.power / m.load) : 1;
  let power = 0, load = lamps(t), smoke = 0;
  const short = new Map<Load, number>();
  // Le courant d'abord, puis du puits à la boutique : ce qu'un maillon rend ce mois-ci sert au suivant.
  const run = [...list].sort((a, b) => STAGE(a) - STAGE(b));
  for (const b of run) {
    const w = b.works;
    if (b.built < 1) {
      raise(p, t, b, chronicle, tick);
      if (w.stop && w.stop !== 'bras' && w.stop !== 'courant' && w.stop !== 'savoir') short.set(w.stop, (short.get(w.stop) ?? 0) + 1.5);
      continue;
    }
    const e = EDIFICES[w.id], men = w.men.reduce((a, c) => a + c, 0), crafts = Object.keys(e.staff) as Craft[];
    const there = men ? Math.min(1.15, w.hours / (men * MONTH_HOURS)) : 0;
    w.hours = 0;
    // L'usure : sans entretien, il tourne de moins en moins.
    wearOut(t, b);
    const fit = 1 - 0.7 * w.wear;
    const lit = e.power ? 0.4 + 0.6 * juice : 1;
    load += (e.power ?? 0) * (men / Math.max(1, w.full));
    let turned = 0, tried = 0, stop: typeof w.stop = w.stop === 'savoir' ? 'savoir' : '';
    for (const r of recipesAt(w.id)) {
      const k = crafts.indexOf(r.craft), hands = (w.men[k] ?? 0) * there * fit;
      if (!hands || (r.needs && useOf(t, r.needs) < 0.15) || (r.seam && !under.includes(r.seam))) continue;
      const share = shareOf(t, w.id, r, under);
      let n = hands * r.pace * share * edge(t, w.id) * (1 + m.fx.industrie * (r.seam || r.current ? 0.3 : 1)) * (r.seam ? 1 + m.fx.mines : 1) * (r.power ? juice : 1) * lineSpeed(t, r.vein);
      const could = n;
      tried += could;
      if (r.current) n = Math.min(n, Math.max(0, (m.load * 1.15 - power) / r.current));
      else for (const s of Object.keys(r.gives) as Load[]) n = Math.min(n, Math.max(0, (wantOf(t, s) * 1.25 - have(t, s)) / r.gives[s]!));
      for (const [s, q] of Object.entries(r.takes) as [Load, number][]) {
        const can = have(t, s) / q;
        if (can < n) (n = can), (stop = s);
      }
      if (r.power && juice < 0.6 && !stop) stop = 'courant';
      if (stop && stop !== 'savoir' && stop !== 'courant' && n < 0.6 * could) short.set(stop as Load, (short.get(stop as Load) ?? 0) + 1);
      for (const [s, q] of Object.entries(r.takes) as [Load, number][]) take(t, s, q * n);
      for (const [s, q] of Object.entries(r.gives) as [Load, number][]) put(t, s, q * n);
      if (r.current) power += r.current * n;
      load += (r.power ?? 0) * could;
      smoke += (r.smoke ?? 0) * (could ? n / could : 0);
      turned += n;
    }
    // Un service rendu ne demande que des gens (et de la lumière).
    w.run = tried ? (turned / tried) * (men / w.full) * there : (men / Math.max(1, w.full)) * there * fit * lit;
    w.stop = men < 0.6 * (w.open ?? w.full) && stop !== 'savoir' ? 'bras' : stop;
    w.idle = tried && turned < 0.05 * tried ? (w.idle ?? 0) + 1 : 0;
    if (w.idle >= IDLE && list.some((o) => o !== b && !o.ruin && o.works.id === w.id)) shut(p, t, b, chronicle, tick);
    smoke += (e.smoke ?? 0) * 0.3 * w.run;
  }
  m.power = power;
  m.load = load;
  m.lack = [...short].sort((a, b) => b[1] - a[1]).map(([s]) => s).slice(0, 4);
  // La fumée reste d'autant plus que la ville est grande ; des filtres et des moteurs propres la dissipent.
  m.smog += 0.25 * (Math.min(1, (smoke * (1 - Math.min(0.85, m.fx.propre))) / (6 + t.population / 180)) - m.smog);
}

/** Quatre ans sans une commande, et l'on ferme pour de bon. La friche reste là, et l'on rebâtira dessus. */
const IDLE = 48;
function shut(p: People, t: Tribe, b: Building, chronicle: Chronicle, tick: number): void {
  b.ruin = true;
  b.works.run = 0;
  b.works.men.fill(0);
  if (p.tribes.some((o) => o.modern.told.includes('friche'))) return;
  t.modern.told.push('friche');
  const e = EDIFICES[b.works.id], place = t.city || `la tribu ${t.name}`;
  chronicle.add(tick, `Quatre ans sans une commande : ${place} ferme ${e.names[1]} de trop. Les vitres tombent une à une, un bouleau pousse dans la cour, et des enfants y trouvent le plus beau terrain de jeu de la ville.`, t.id);
}

/** Du puits à la boutique : dans quel ordre on fait tourner les ateliers. */
/** (Le courant : d'abord ce qui ne brûle rien, le charbon en dernier.) */
const STAGES: Record<string, number> = { mine: 0, derrick: 0, tri: 1.9, solaire: 1, eoliennes: 1, barrage: 1.1, reacteur: 1.2, nucleaire: 1.3, centrale: 1.4, hautfourneau: 2, acierie: 2, raffinerie: 2, cimenterie: 2, usinechimique: 3, fabpuces: 4, usine: 4 };
const STAGE = (b: Building) => (b.built < 1 ? 9 : (STAGES[b.works.id] ?? 6));

/** Une même équipe se partage entre ce qui manque : plus un stock est bas, plus on s'y met. */
function shareOf(t: Tribe, id: string, r: Recipe, under: string[]): number {
  // Une ligne à qui il manque sa matière ne garde personne : on se met à l'autre façon de faire.
  const starved = (o: Recipe) => (Object.entries(o.takes) as [Load, number][]).some(([s, q]) => have(t, s) < 0.5 * q);
  const lackOf = (o: Recipe) => (o.current ? 1 : Math.max(0.05, ...(Object.keys(o.gives) as Load[]).map((s) => 1.25 - have(t, s) / Math.max(1, wantOf(t, s))))) * (starved(o) ? 0.06 : 1);
  let all = 0;
  for (const o of recipesAt(id)) if (o.craft === r.craft && !(o.needs && useOf(t, o.needs) < 0.15) && !(o.seam && !under.includes(o.seam))) all += lackOf(o);
  return all ? lackOf(r) / all : 0;
}

function wearOut(t: Tribe, b: Building): void {
  const e = EDIFICES[b.works.id], w = b.works;
  // Huit ans sans entretien, et il ferme. Avec un peu de pierre et quelques machines, il ne vieillit presque pas.
  w.wear = Math.min(1, w.wear + 1 / 96);
  const parts = (e.wear ?? 0) / 12;
  if (t.stone < 1.5 || (parts && useOf(t, 'machinesoutils') > 0.3 && t.modern.stock.machines < parts)) return;
  if (w.wear < 0.06) return;
  take(t, 'pierre', 1);
  if (parts && useOf(t, 'machinesoutils') > 0.3) take(t, 'machines', parts);
  w.wear = Math.max(0, w.wear - 0.05);
}

/** La laine des troupeaux et le coton des champs. */
const wool = (t: Tribe) => (0.6 * t.herd + 0.12 * t.tilled) * (1 + 0.8 * t.modern.fx.champs);
function shear(t: Tribe): void {
  put(t, 'fibres', wool(t));
}

/** Le courant des rues et des maisons. */
const lamps = (t: Tribe) => t.population * (0.25 * useOf(t, 'dynamo') + 0.2 * useOf(t, 'menager') + 0.1 * useOf(t, 'television') + 0.25 * useOf(t, 'mobile') + 0.15 * useOf(t, 'batteries'));

/** Ce qu'elle voudrait avoir devant elle : quatre mois de vie, deux mois d'atelier, et de quoi finir ses chantiers. */
function wants(t: Tribe, list: Building[]): void {
  const m = t.modern, n = t.population;
  for (const s of STUFF_IDS) m.want[s] = 0;
  for (const s of STUFF_IDS) {
    const f = STUFF[s];
    if (f.each && f.wants) m.want[s] += 4 * f.each * n * appetite(t, s);
  }
  // De l'acier pour les cales, et de quoi chauffer la flotte (voir navy.ts).
  if (ironclad(t) && t.harbour >= 0) (m.want.acier += 2 + 10 * m.alarm), (m.want[useOf(t, 'moteur') > 0.5 ? 'carburant' : 'charbon'] += 0.4 * (t.galleys + m.navy.subs));
  // Des fusils pour tous ceux que l'on habille, et de quoi tirer quand on se bat.
  if (uniformOf(t)) m.want.armes += n * (t.atWar.length ? 0.05 : 0.015 + 0.025 * t.modern.alarm);
  for (const [id, [s, each]] of Object.entries(RUNS)) m.want[s as Stuff] += 3 * each * n * useOf(t, id as 'usine');
  for (const b of list) {
    const e = EDIFICES[b.works.id];
    if (b.built < 1) {
      for (const [s, q] of Object.entries(e.cost) as [Load, number][]) if (s in m.want) m.want[s as Stuff] += 1.2 * q * (1 - b.built);
      continue;
    }
    const crafts = Object.entries(e.staff) as [Craft, number][], recipes = recipesAt(b.works.id).filter((r) => !r.needs || useOf(t, r.needs) >= 0.15);
    for (const r of recipes) {
      const hands = ((crafts.find(([c]) => c === r.craft)?.[1] ?? 0) * wideOf(t, b.works.id)) / Math.max(1, recipes.filter((o) => o.craft === r.craft).length);
      for (const [s, q] of Object.entries(r.takes) as [Load, number][]) if (s in m.want) m.want[s as Stuff] += 1.5 * q * r.pace * hands;
      // Qui sait faire en garde un peu d'avance pour vendre.
      for (const s of Object.keys(r.gives) as Load[]) if (s in m.want) m.want[s as Stuff] = Math.max(m.want[s as Stuff], r.keep * n * 0.6) + 0.15 * r.keep * n;
    }
    if (e.wear) m.want.machines += e.wear * 0.4;
  }
}
/** L'envie qu'ont les gens de ceci : elle vient avec la nouveauté, et s'en va quand mieux arrive. */
export const appetite = (t: Tribe, s: Stuff) => {
  const f = STUFF[s];
  return f.wants ? useOf(t, f.wants) * (1 - 0.85 * (f.until ? useOf(t, f.until) : 0)) : 0;
};

// --- Vivre avec ---

/** Ce que les gens usent chez eux, et comment ils vivent. */
export function consume(t: Tribe): void {
  const m = t.modern, n = t.population;
  let joy = 0;
  for (const s of STUFF_IDS) {
    const f = STUFF[s];
    if (f.spoils) m.stock[s] *= 1 - f.spoils;
    const eager = appetite(t, s);
    if (!f.each || eager < 0.02) continue;
    const need = f.each * n * eager, got = Math.min(need, m.stock[s]);
    take(t, s, got);
    joy += (f.joy ?? 0) * eager * (got / need);
  }
  const lit = m.load > 0 ? Math.min(1, m.power / m.load) : 0;
  joy += 0.12 * useOf(t, 'dynamo') * lit + m.fx.confort;
  m.level += 0.15 * (joy - m.level);
  // On s'habitue à mieux en deux ans, et l'on n'oublie pas quand cela s'en va.
  m.usual += (m.level > m.usual ? 0.04 : 0.012) * (m.level - m.usual);
}

/** Une fois par mois : acheter ce qui manque à qui en a trop, si le chemin le permet. */
export function dealings(p: People, t: Tribe): void {
  const m = t.modern, W = t.modern.want;
  const all = markets(p, t), links = all.filter(([o]) => o.modern.open);
  // Les villages d'à côté vendent leur laine et leur bois brut, et rachètent du drap : c'est ainsi que l'on devient dépendant.
  for (const [o, use] of all) {
    if (o.modern.open || o.population < 20) continue;
    const q = Math.min(W.fibres - m.stock.fibres, use * wool(o)), pay = q * STUFF.fibres.price;
    if (q > 0.5 && t.silver > pay) (m.stock.fibres += q), (t.silver -= pay), (o.silver += pay), (m.from.fibres = o.id);
    const cloth = Math.min(m.stock.drap - 0.8 * W.drap, 0.06 * o.population * use, o.silver / STUFF.drap.price);
    if (cloth > 0.2) (m.stock.drap -= cloth), (o.silver -= cloth * STUFF.drap.price), (t.silver += cloth * STUFF.drap.price);
  }
  if (!links.length) return;
  for (const s of STUFF_IDS) {
    let miss = W[s] - m.stock[s];
    if (miss <= 0.05 * W[s] || W[s] < 0.01) continue;
    const f = STUFF[s];
    const sellers = links.map(([o, use]) => ({ o, use, extra: o.modern.stock[s] - 0.75 * o.modern.want[s], line: linkedBy(p, t, o, 'rail') || linkedBy(p, t, o, 'route') })).filter((k) => k.extra > 0.01).sort((a, b) => b.extra * b.use - a.extra * a.use);
    for (const { o, use, extra, line } of sellers) {
      // Le lourd reste où il est, sauf s'il y a de l'eau ou des rails.
      const bySea = t.harbour >= 0 && o.harbour >= 0 && !shutIn(t) && !shutIn(o);
      const road = use * (6 + 50 * m.fx.transport) * (line ? 5 : 1) + (bySea ? use * (10 + 90 * m.fx.mer) : 0);
      const room = (road * (f.heavy && !line && !bySea ? 0.25 : 1) * (0.5 + t.population / 600) * 2) / Math.max(1, f.price / 3);
      const price = f.price * (1 + 0.6 * Math.min(1, miss / Math.max(1, W[s])));
      // Sans argent, on troque : moins, et moins bien.
      const pays = t.silver > 0 ? t.silver * 0.25 : 0;
      const q = Math.min(miss, extra, room, pays / price + 0.12 * room);
      if (q < 0.02) continue;
      o.modern.stock[s] -= q;
      m.stock[s] += q;
      const paid = Math.min(pays, q * price);
      t.silver -= paid;
      o.silver += paid;
      m.from[s] = o.id;
      miss -= q;
      if (miss <= 0) break;
    }
  }
}

/** Les accidents du travail : une mine tue plus qu'une boutique (voir yearlyRisk). */
export const workRisk = (p: People, i: number, t: Tribe) => {
  if (p.job[i] !== Job.Worker) return 0;
  const c = craftOf(p.craft[i]);
  return c ? (CRAFTS[c].risk ?? 0) * (1 - 0.6 * useOf(t, 'syndicats')) : 0;
};
export type { Rng };
