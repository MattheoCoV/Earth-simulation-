import { Action, dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import { localHour } from '../climate/sun';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { type World, tileIndex } from '../world/world';
import { atWar, remember } from './diplomacy';
import { mounted } from './castles';
import { title } from './polity';
import { honor } from './prestige';
import { sameRealm } from './realm';
import { Job } from './trades';
import { fighter } from './war';
import { beginWork, worksOf } from './works';
import { bygone } from '../modern/state';

/**
 * L'honneur : tournois et duels.
 *
 * Lois du monde :
 * - des gens que l'on nourrit pour se battre s'ennuient en temps de paix, et ont besoin qu'on les voie. Un seigneur riche les invite dans un
 *   pré, avec des lances sans fer. On y vient de loin, on y gagne un cheval et un nom, et parfois on n'en revient pas ;
 * - une ville vient regarder : on ferme les ateliers, on mange dehors ;
 * - entre seigneurs, une querelle se règle aussi à deux, devant témoins : celui qui tombe avait tort. Cela coûte un homme au lieu de cent.
 */
const YEAR = 360 * TICKS_PER_DAY;
const DAYS = 6;
const REST = 3 * YEAR;
const RIDERS = 4;
const REACH = 14;

export function freshChivalry() {
  return {
    /** Jours de tournoi qui restent, qui joute (d'ici et d'ailleurs), et le dernier. */
    joust: 0,
    jousters: [] as number[],
    joustAt: -1e9,
  };
}

const knightsOf = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.job[i] === Job.Knight && p.army[i] < 0 && p.health[i] > 0.7 && !p.joust[i]);
const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
/** Le pré clos où l'on joute. */
export const listsOf = (p: People, t: Tribe) => worksOf(p, t, 'lices').find((m) => m.built >= 1);

export function dailyChivalry(p: People, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.joust > 0) {
      t.jousters = t.jousters.filter((i) => p.alive[i] && p.army[i] < 0 && p.joust[i]);
      if (t.population <= 0 || t.atWar.length || t.besieged >= 0 || t.jousters.length < 2) end(p, t);
      else if (!--t.joust) crown(p, t, rng, chronicle, tick);
      continue;
    }
    if (t.population <= 0 || (day + t.id * 31) % 30 || t.rank === '' || t.atWar.length || t.besieged >= 0 || bygone(t)) continue;
    duel(p, t, world.width, rng, chronicle, tick);
    announce(p, t, world, climate, rng, chronicle, tick);
  }
}

function announce(p: People, t: Tribe, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): void {
  const own = knightsOf(p, t);
  if (own.length < 2 || tick - t.joustAt < REST || t.grain < 14 * t.population || climate.temperature[tileIndex(world, t.campX, t.campY)] < 10) return;
  const lists = listsOf(p, t);
  if (!lists) {
    // On clôt un pré une fois pour toutes.
    if (!worksOf(p, t, 'lices').length && t.opus < 0 && rng.chance(0.2)) beginWork(p, world, t, 'lices', (what) => `${what} de ${t.city || t.name}`, '', chronicle, tick);
    return;
  }
  const guests = p.tribes.filter((o) => o !== t && o.population > 0 && !o.atWar.length && o.besieged < 0 && (sameRealm(p, o, t) || (o.relations[t.id] ?? -1) > 0) && dist(t.campX, t.campY, o.campX, o.campY, world.width) < REACH && knightsOf(p, o).length);
  const riders = [...own.slice(0, 6), ...guests.flatMap((o) => knightsOf(p, o).slice(0, 3))].slice(0, 14);
  if (riders.length < RIDERS || !rng.chance(0.3)) return;
  t.joust = DAYS;
  t.jousters = riders;
  t.joustAt = tick;
  for (const i of riders) p.joust[i] = 1;
  t.grain -= 0.4 * t.population;
  const from = guests.filter((o) => riders.some((i) => p.tribe[i] === o.id)), first = !p.tribes.some((o) => o !== t && o.joustAt > 0);
  chronicle.add(tick, `${title(p, t)} fait crier partout qu’il y aura tournoi.${from.length ? ` Des chevaliers arrivent ${from.length > 1 ? 'des tribus' : 'de la tribu'} ${from.slice(0, 3).map((o) => o.name).join(', ')}, avec leurs couleurs et leurs meilleur${mounted(t) ? 's chevaux' : 'es armures'}.` : ''} On ferme les ateliers : pendant six jours, ${riders.length} ${mounted(t) ? 'lances sans fer vont se briser' : 'hommes et femmes en fer vont se battre à pied, avec des épées sans tranchant'}${first ? ', et personne n’avait jamais vu cela' : ''}.`, t.id);
}

function end(p: People, t: Tribe): void {
  for (const i of t.jousters) {
    p.joust[i] = 0;
    const home = p.tribes[p.tribe[i]];
    if (home !== t) (p.x[i] = p.targetX[i] = home.campX), (p.y[i] = p.targetY[i] = home.campY);
  }
  t.joust = 0;
  t.jousters = [];
}

/** Le dernier à cheval. */
function crown(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const all = t.jousters, score = new Map(all.map((i) => [i, fighter(p, i) * (0.5 + rng.next())]));
  const best = all.reduce((a, b) => (score.get(b)! > score.get(a)! ? b : a)), worst = all.reduce((a, b) => (score.get(b)! < score.get(a)! ? b : a));
  const home = p.tribes[p.tribe[best]];
  honor(p, best, 0.7, `a gagné le tournoi de ${t.city || `la tribu ${t.name}`}`);
  for (const i of all) honor(p, i, 0.08);
  for (const id of new Set(all.map((i) => p.tribe[i]))) {
    const o = p.tribes[id];
    if (o === t) continue;
    remember(o, t, 'tournoi', 0.12, 'nous avons jouté chez eux', tick, 0.4);
    remember(t, o, 'tournoi', 0.12, 'ils sont venus à notre tournoi', tick, 0.4);
  }
  t.grudge = Math.max(0, t.grudge - 0.05);
  let sad = '';
  if (rng.chance(0.25) && worst !== best) {
    p.health[worst] = rng.chance(0.35) ? 0 : 0.35;
    if (p.health[worst] <= 0) p.woundedAt[worst] = tick;
    sad = p.health[worst] <= 0 ? ` ${p.names[worst]}, ${p.sex[worst] ? 'tombé' : 'tombée'} ${mounted(t) ? 'sous son cheval' : 'sous les coups'}, ne s’est pas ${p.sex[worst] ? 'relevé' : 'relevée'}.` : ` ${p.names[worst]} repart sur un brancard.`;
  }
  chronicle.add(tick, `${p.names[best]}${home === t ? '' : `, de la tribu ${home.name},`} gagne le tournoi de ${nameOf(t)} et repart avec ${mounted(t) ? 'le cheval' : 'l’armure'} du vaincu.${sad}`, t.id);
  end(p, t);
}

/** Une heure de tournoi : deux à la fois, chacun d'un côté de la barrière, au galop ; les autres attendent leur tour. */
export function joustHour(p: People, i: number, world: World, tick: number): void {
  const t = p.tribes.find((o) => o.joust > 0 && o.jousters.includes(i)), m = t && listsOf(p, t);
  if (!t || !m) return void (p.joust[i] = 0);
  // On mange à la table du seigneur.
  p.hunger[i] = Math.min(p.hunger[i], 0.2);
  p.thirst[i] = Math.min(p.thirst[i], 0.2);
  p.boredom[i] = p.loneliness[i] = 0;
  const W = world.width, hour = localHour(tick, m.x, W), day = hour >= 9 && hour < 18;
  p.fatigue[i] = day ? 0.3 : Math.max(0, p.fatigue[i] - 0.1);
  p.action[i] = day ? Action.Work : Action.Sleep;
  p.reason[i] = day ? `joute au tournoi de ${t.city || `la tribu ${t.name}`}` : 'dort sous sa tente, au bord du pré';
  const n = t.jousters.length, k = t.jousters.indexOf(i), bout = Math.floor(tick / 3), pair = (bout * 2) % (n - (n % 2)), side = k === pair ? 1 : k === pair + 1 ? -1 : 0;
  // Dans le repère du pré, en largeurs de pré.
  const u = side ? side * (!mounted(t) ? 0.045 + 0.02 * (tick % 3) : tick % 2 ? 0.62 : -0.62) : -0.6 + (1.2 * ((k * 0.618) % 1)), v = side ? side * 0.075 : k % 2 ? 0.5 : 0.62;
  const c = Math.cos(0.35), s = Math.sin(0.35);
  p.x[i] = p.targetX[i] = (((m.x + (u * c + v * s) * LISTS) % W) + W) % W;
  p.y[i] = p.targetY[i] = m.y + (v * c - u * s) * LISTS;
}
/** Largeur du pré clos, en cases (la même qu'à l'affichage, voir render/civic.ts). */
export const LISTS = 0.44;

/** Où se tenir pour voir : le long de la barrière, du côté sud. */
export function gallery(p: People, t: Tribe, i: number, W: number): [number, number] | null {
  const m = listsOf(p, t);
  if (!m) return null;
  const u = -0.75 + 1.5 * ((i * 0.618) % 1), v = (i % 2 ? 0.74 : -0.62) + 0.14 * ((i * 0.377) % 1), c = Math.cos(0.35), s = Math.sin(0.35);
  return [(((m.x + (u * c + v * s) * LISTS) % W) + W) % W, m.y + (v * c - u * s) * LISTS];
}

/** Deux seigneurs fâchés, deux champions, un pré. */
function duel(p: People, A: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const B of p.tribes) {
    if (B.id <= A.id || B.population <= 0 || B.rank === '' || atWar(A, B) || Math.min(A.relations[B.id] ?? 0, B.relations[A.id] ?? 0) > -0.15) continue;
    if (dist(A.campX, A.campY, B.campX, B.campY, W) > REACH || leaderOf(p, B) < 0) continue;
    const a = knightsOf(p, A).sort((x, y) => fighter(p, y) - fighter(p, x))[0], b = knightsOf(p, B).sort((x, y) => fighter(p, y) - fighter(p, x))[0];
    if (a === undefined || b === undefined || !rng.chance(0.06)) continue;
    const wins = fighter(p, a) * (0.6 + rng.next()) > fighter(p, b) * (0.6 + rng.next()), [w, l, X, Y] = wins ? [a, b, A, B] : [b, a, B, A];
    p.health[l] = rng.chance(0.4) ? 0 : 0.3;
    p.woundedAt[l] = tick;
    p.woundedBy[l] = X.id;
    honor(p, w, 0.8, 'a gagné un duel devant deux seigneurs');
    for (const [P, Q] of [[A, B], [B, A]]) for (const m of P.memory[Q.id] ?? []) if (m.w < 0) m.w *= 0.35;
    A.relations[B.id] = Math.max(-0.05, A.relations[B.id] ?? 0);
    B.relations[A.id] = Math.max(-0.05, B.relations[A.id] ?? 0);
    chronicle.add(tick, `Les tribus ${A.name} et ${B.name} ne s’entendent plus sur rien. Plutôt que d’envoyer cent personnes, chacune envoie son meilleur chevalier dans un pré, à l’aube. ${p.names[w]} l’emporte : c’est la tribu ${Y.name} qui avait tort. ${p.health[l] <= 0 ? `On enterre ${p.names[l]} avec son épée` : `${p.names[l]} vivra`}, et l’on n’en parle plus.`, X.id);
    return;
  }
}
