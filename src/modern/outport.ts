import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { farmRadius } from '../society/homes';
import { holdLand } from '../society/territory';
import type { World } from '../world/world';
import { waterways } from '../world/waterways';
import { TOLD_PORT } from '../society/trades';
import { at as within } from './concert';
import { bygone, freshModern, type Modern } from './state';
import { have, take } from './yards';
import { anew } from '../events/news';

/**
 * L'avant-port.
 *
 * Loi du monde : une ville née loin de la mer n'est pas condamnée à la regarder sur une carte. Quand elle a des ingénieurs, elle achète
 * une plage, y bâtit des quais et des maisons, et y mène une route puis des rails (le Pirée pour Athènes, le Havre pour Paris).
 * Ce n'est pas une idée moderne : il suffit d'une grande cité, de barques et de patience. Sans ingénieurs, on y met trois fois plus de temps.
 * Elle y gagne tout ce que la mer apporte, et tout ce qu'un ennemi peut y venir chercher.
 */
export interface Outport {
  /** La case de mer où mouillent ses navires (-1 : pas d'avant-port), et la case de terre du petit port, qui est aussi un de ses villages. */
  cell: number;
  tile: number;
  x: number;
  y: number;
  name: string;
  /** Les quais (0..1) : les navires y viennent quand ils sont finis. */
  built: number;
  since: number;
}

/** Jusqu'où l'on va chercher la mer, en cases, et combien de monde il faut pour y penser. */
/** (Avant les ingénieurs, il faut une bien plus grande ville, sortie de l'âge du fer.) */
const OLD_FROM = 420, OLD_AGE = 7;
const FARTHEST = 8, FROM = 220, HOMES = 4, MOST_HOMES = 22;
/** Dix mois de travaux, au mieux. */
const MONTHS = 10, OLD_MONTHS = 30, COST = { pierre: 60, bois: 40 } as const;

const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
/** Ses navires partent-ils d'un avant-port, et non de la ville même ? */
export const seaward = (t: { harbour: number; modern: Pick<Modern, 'outport'> }) => t.modern.outport.built >= 1 && t.harbour === t.modern.outport.cell;
/** Ce que coûte le trajet de la ville à ses quais, ressenti en cases : un jour de charrette, ou une heure de train. */
export const inland = (p: People, t: Tribe, W: number) => (seaward(t) ? dist(t.campX, t.campY, t.modern.outport.x, t.modern.outport.y, W) * (railed(p, t) ? 0.25 : 0.7) : 0);
const railed = (p: People, t: Tribe) => p.lines.some((l) => l.kind === 'rail' && l.a === t.id && l.b === t.id && l.built >= 1);
const villageOf = (t: Tribe) => t.farms.find((f) => f.tile === t.modern.outport.tile);

/** D'où part son ponton : de la ville, ou de l'avant-port. */
export function quayOf(p: People, t: Tribe, reach = 0): { x: number; y: number; dx: number; dy: number } {
  const o = t.modern.outport, f = seaward(t) ? villageOf(t) : undefined;
  return f ? p.sea!.quay(o.x, o.y, t.harbour, farmRadius(f)) : p.sea!.quay(t.campX, t.campY, t.harbour, reach);
}

/** Une fois par mois. */
export function seekCoast(p: People, world: World, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const o = t.modern.outport;
  if (o.cell >= 0) return tend(p, world, t, rng, chronicle, tick);
  if (!p.sea || t.harbour >= 0 || (bygone(t) ? t.population < FROM : !t.city || t.age < OLD_AGE || t.population < OLD_FROM) || t.atWar.length || t.besieged >= 0 || t.grain < 6 * t.population || !t.found.includes('boat') || !rng.chance(0.25)) return;
  const at = shore(p, world, t);
  if (!at) return;
  const [x, y, tile, cell] = at, old = t.farms.find((f) => f.tile === tile);
  const name = old?.name || newName(p, t, rng);
  if (old) old.name = name;
  else t.farms.push({ tile, x, y, homes: HOMES, hands: 0, people: 0, name });
  if (p.land) holdLand(p.land, world, t.id, tile, true);
  Object.assign(o, { cell, tile, x, y, name, built: 0, since: tick });
  chronicle.add(tick, bygone(t) ? anew(p, 'avant-port', [
    `Un ingénieur de ${placeOf(t)} plante un piquet sur une plage où personne n’allait, sauf les mouettes. « Ici. » La ville n’a pas la mer : elle ira la chercher. Le chantier s’appelle ${name}.`,
    `${name} n’est encore qu’une cabane, trois tentes et une pile de pierres au bord de l’eau. ${capital(placeOf(t))} y bâtit son port, et les pêcheurs du coin viennent expliquer où passent les courants. On ne les écoute qu’au deuxième hiver.`,
    `${capital(within(t))}, on a fait le compte de ce que coûte le port des autres. On bâtira donc le sien, à ${name}, au bout d’une route qui n’existe pas encore.`,
  ]) : anew(p, 'vieux-port', [
    `On demande aux anciens de ${placeOf(t)} où finit la rivière. Personne n’est allé voir. Deux jeunes gens reviennent avec du sel dans les cheveux : à ${name}, il y a une plage, et plus rien derrière. La ville y plante des pieux pour ses futurs quais.`,
    `${capital(placeOf(t))} achète trop cher le poisson, le sel et tout ce qui vient d’ailleurs. Des tailleurs de pierre partent pour la côte avec leurs familles et leurs chèvres. L’endroit s’appelle ${name}, et ce sera son port.`,
    `Un songe, dit-on, ou une dispute avec un marchand : ${placeOf(t)} veut des navires à elle. Il faut d’abord un endroit où les attacher. On choisit ${name}, parce que les mouettes ont l’air d’y manger à leur faim.`,
  ]), t.id);
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function newName(p: People, t: Tribe, rng: Rng): string {
  const used = (n: string) => p.tribes.some((o) => o.city === n || o.name === n || o.farms.some((f) => f.name === n));
  let name = t.language.word(rng, 2, 3);
  for (let k = 0; k < 20 && used(name); k++) name = t.language.word(rng, 2, 3);
  return name;
}

/** La meilleure plage : proche, à pied sec, à elle ou à personne, et sur une mer où il y a quelqu'un à aller voir. */
function shore(p: People, world: World, t: Tribe): [number, number, number, number] | null {
  const W = world.width, sea = p.sea!, water = waterways(world), cx = Math.floor(t.campX), cy = Math.floor(t.campY);
  const others = p.tribes.filter((o) => o !== t && o.population > 0 && dist(o.campX, o.campY, t.campX, t.campY, W) < FARTHEST + 4), ports = p.tribes.filter((o) => o !== t && o.population > 0 && o.harbour >= 0);
  let best: [number, number, number, number] | null = null, top = -Infinity;
  for (let dy = -FARTHEST; dy <= FARTHEST; dy++) {
    const ty = cy + dy;
    if (ty < 0 || ty >= world.height) continue;
    for (let dx = -FARTHEST; dx <= FARTHEST; dx++) {
      const tile = ty * W + ((cx + dx + W) % W);
      if (Math.hypot(dx, dy) > FARTHEST || world.elevation[tile] < 0) continue;
      const holder = p.land ? p.land.holder(tile) : -1;
      // Une vassale ne refuse pas une plage à celle qui la protège.
      if (holder >= 0 && holder !== t.id && p.tribes[holder].population > 0 && p.tribes[holder].overlord !== t.id) continue;
      const mine = t.farms.find((f) => f.tile === tile), spot = mine ? ([mine.x, mine.y] as [number, number]) : water.campSpot(tile);
      if (!spot) continue;
      const [x, y] = spot, cell = sea.harbour(x, y), far = dist(x, y, t.campX, t.campY, W);
      if (cell < 0 || far < t.reach + 1 || !ports.some((o) => sea.sameSea(cell, o.harbour))) continue;
      if (!mine && t.farms.some((f) => dist(x, y, f.x, f.y, W) < 1.3)) continue;
      if (others.some((o) => dist(x, y, o.campX, o.campY, W) < o.reach + 1.6 || o.farms.some((f) => dist(x, y, f.x, f.y, W) < 1.6))) continue;
      if (t.hamlets.some((h) => dist(x, y, h.x, h.y, W) < 0.8) || !dry(world, t, x, y)) continue;
      const s = -far - dist(x, y, (cell % W) + 0.5, Math.floor(cell / W) + 0.5, W) - Math.max(0, world.elevation[tile] - 200) / 300 + (mine ? 1 : 0);
      if (s > top) (top = s), (best = [x, y, tile, cell]);
    }
  }
  return best;
}
function dry(world: World, t: Tribe, x: number, y: number): boolean {
  const water = waterways(world), dx = x - t.campX - Math.round((x - t.campX) / world.width) * world.width, dy = y - t.campY, n = Math.ceil(Math.hypot(dx, dy) * 4);
  let wet = 0;
  for (let k = 1; k < n; k++) if (water.inSea(t.campX + (dx * k) / n, t.campY + (dy * k) / n)) wet++;
  return wet <= 1;
}

function tend(p: People, world: World, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const o = t.modern.outport, f = villageOf(t);
  if (!f) {
    // Rasé, ou pris : la ville n'a plus que ses rivières.
    chronicle.add(tick, o.built >= 1 ? `${o.name} n’est plus à ${placeOf(t)}. On garde au mur la carte des marées, et personne n’ose la décrocher.` : `Le chantier de ${o.name} s’arrête : il n’y a plus personne pour tenir la plage.`, t.id);
    p.lines = p.lines.filter((l) => l.a !== t.id || l.b !== t.id);
    Object.assign(o, freshModern().modern.outport);
    return;
  }
  if (p.land) holdLand(p.land, world, t.id, o.tile);
  if (f.homes < Math.min(MOST_HOMES, 6 + t.population / 60) && t.homes - f.homes > 20 && rng.chance(o.built >= 1 ? 0.6 : 0.3)) f.homes++;
  if (o.built >= 1 || t.besieged >= 0) return;
  let step = Math.min(1 - o.built, bygone(t) ? (1 + t.modern.fx.batir) / MONTHS : 1 / OLD_MONTHS);
  for (const s of ['pierre', 'bois'] as const) step = Math.min(step, (0.7 * have(t, s)) / COST[s]);
  if (step < 0.002) return;
  for (const s of ['pierre', 'bois'] as const) take(t, s, COST[s] * step);
  o.built = o.built + step > 0.998 ? 1 : o.built + step;
  if (o.built < 1) return;
  t.harbour = o.cell;
  t.port = Math.max(t.port, 0.8);
  t.ships = Math.max(t.ships, 1);
  t.told |= TOLD_PORT;
  chronicle.add(tick, bygone(t) ? anew(p, 'avant-port-fini', [
    `Le premier navire accoste à ${o.name}, et l’eau monte juste à la hauteur prévue : l’ingénieur s’assoit par terre et pleure. ${capital(placeOf(t))} a un port, à une journée de ses portes.`,
    `${capital(placeOf(t))} a la mer. Elle est loin, elle s’appelle ${o.name}, et les écoliers y vont tous en voyage au printemps. Un sur trois se baigne tout habillé.`,
    `On ouvre les quais de ${o.name}. Le poisson arrive frais ${within(t)} pour la première fois, et la moitié des clients demandent s’il n’a pas un drôle de goût.`,
  ]) : anew(p, 'vieux-port-fini', [
    `La première barque touche les quais de ${o.name}. On lui jette du grain, on lui crie des vœux, et elle repart avec trois jarres et un passager qui n’avait rien demandé. ${capital(placeOf(t))} a la mer, au bout d’une longue route.`,
    `Deux ans et demi de pieux, de pierres et de marées. Les quais de ${o.name} tiennent, et les charrettes de ${placeOf(t)} rentrent le soir en sentant le poisson. On s’y fera.`,
    `${capital(within(t))}, on dit maintenant « descendre à ${o.name} » comme si l’on y était toujours allé. Le port est petit, mais de là, dit un vieux pêcheur, on peut aller partout où l’on n’est pas attendu.`,
  ]), t.id);
}
