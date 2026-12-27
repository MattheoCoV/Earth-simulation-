import { gift } from '../society/figures';
import { spur } from '../society/rivals';
import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { note } from '../events/ledger';
import { farmRadius } from '../society/homes';
import { dressOf } from '../society/monuments';
import { netOf, roadBetween } from '../society/realm';
import type { World } from '../world/world';
import { direct } from '../world/network';
import { roadPath } from '../world/roads';
import { waterways } from '../world/waterways';
import { EDIFICES, YARD, yardOf, type District, type Edifice } from './edifices';
import { EDIFICE_IDS, type Craft, type EdificeId, type Pull, type Stuff } from './ids';
import { pullOf } from './needs';
import { seaward } from './outport';
import { RECIPES, type Load } from './recipes';
import { drawn } from './renown';
import { later } from './research';
import { seamsNear } from './seams';
import { buildingsOf, useOf, type Building } from './state';
import { STUFF } from './stuff';
import { crown } from './wonders';

/**
 * Les chantiers des temps modernes.
 *
 * Personne n'a de plan. Une ville bâtit ce qui la presse le plus parmi ce qu'elle sait faire, là où il y a de la place :
 * l'industrie sous le vent, les quais au bord de l'eau, les beaux bâtiments sur l'ancien rempart. Il faut des bras, du bois, de la pierre,
 * puis de la fonte, de l'acier, du ciment. S'il manque quelque chose, le chantier attend, et l'on voit une carcasse au milieu de la ville.
 */

/** Ce qu'elle a en réserve : le tas du village, ou les stocks des temps modernes. */
export function have(t: Tribe, what: Load): number {
  switch (what) {
    case 'fer':
      return t.ores.iron;
    case 'bois':
      return t.wood;
    case 'pierre':
      return t.stone;
    case 'grain':
      // On ne met pas en boîte le pain de demain.
      return Math.max(0, t.grain - 14 * t.population);
    case 'outils':
      return t.tools;
    default:
      return t.modern.stock[what];
  }
}
export function take(t: Tribe, what: Load, n: number): void {
  switch (what) {
    case 'fer':
      t.ores.iron = Math.max(0, t.ores.iron - n);
      break;
    case 'bois':
      t.wood = Math.max(0, t.wood - n);
      t.felling += Math.max(0, n);
      break;
    case 'pierre':
      t.stone = Math.max(0, t.stone - n);
      break;
    case 'grain':
      t.grain = Math.max(0, t.grain - n);
      break;
    case 'outils':
      t.tools = Math.max(0, t.tools - n);
      break;
    default:
      t.modern.stock[what] = Math.max(0, t.modern.stock[what] - n);
  }
  if (n > 0) t.modern.used[what] = (t.modern.used[what] ?? 0) + n;
}
export function put(t: Tribe, what: Load, n: number): void {
  if (what === 'fer') t.ores.iron += n;
  else if (what === 'bois') t.wood += n;
  else if (what === 'pierre') t.stone += n;
  else if (what === 'grain') t.grain += n;
  else if (what === 'outils') t.tools = Math.min(0.6 * t.population, t.tools + n);
  else t.modern.stock[what] += n;
  t.modern.made[what] = (t.modern.made[what] ?? 0) + n;
}

/** Ce que ce bâtiment fabrique. */
export const productsOf = (id: EdificeId): Stuff[] => Object.values(RECIPES).filter((r) => r.at === id).flatMap((r) => Object.keys(r.gives)) as Stuff[];
const PRODUCTS = Object.fromEntries(EDIFICE_IDS.map((e) => [e, productsOf(e)])) as Record<EdificeId, Stuff[]>;
const POWER: ReadonlySet<EdificeId> = new Set(Object.values(RECIPES).filter((r) => r.current).map((r) => r.at));

const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const DAY_HOURS = 11;

/** Combien elle en veut en ce moment, selon sa taille. */
export function room(t: Tribe, id: EdificeId): number {
  const e = EDIFICES[id];
  return t.population < e.from ? 0 : Math.min(e.most ?? 9, Math.max(1, Math.round(t.population / e.per))) + (PRODUCTS[id].length && drawn(t, id) > 0.5 ? 1 : 0);
}

/** Un bâtiment grandit avec sa ville : passé un certain nombre, on n'en ouvre pas un de plus, on agrandit (jusqu'à trois fois). */
export const wideOf = (t: Tribe, id: EdificeId): number => Math.max(1, Math.min(3, t.population / (EDIFICES[id].per * (EDIFICES[id].most ?? 9))));

/** Sait-elle le bâtir, et le pays s'y prête-t-il ? */
export function possible(world: World, t: Tribe, id: EdificeId): boolean {
  const e = EDIFICES[id];
  if (useOf(t, e.tech) < 0.15 || (e.coast && t.harbour < 0)) return false;
  if (e.river && waterways(world).riverDistance(t.campX, t.campY) > 1.8) return false;
  if (e.seam) return seamsHere(world, t).some((s) => e.seam!.includes(s) && (s !== 'uranium' || useOf(t, 'atome') > 0.2) && (s !== 'charbon' || useOf(t, 'manufacture') > 0.1));
  return true;
}
/** Ce que l'on peut extraire ici, le fer compris (voir society/ores.ts). */
export const seamsHere = (world: World, t: Tribe): ('charbon' | 'petrole' | 'uranium' | 'fer')[] => [...new Set(seamsNear(world, t).map((s) => s.seam)), ...(t.lodes.includes('iron') ? (['fer'] as const) : [])];

/** À quel point elle en a besoin (0 : pas maintenant), et ce qu'elle rebâtirait en mieux. */
function wish(world: World, t: Tribe, id: EdificeId, mine: Building[], pulls: Record<Pull, number>): { score: number; old: Building | null } {
  const e = EDIFICES[id], m = t.modern;
  if (!possible(world, t, id)) return { score: 0, old: null };
  const same = mine.filter((b) => b.works.id === id), better = mine.filter((b) => later(b.works.id, id));
  // On ne bâtit plus l'ancien modèle quand on sait faire le nouveau.
  if (e.next && possible(world, t, e.next) && t.population >= EDIFICES[e.next].from) return { score: 0, old: null };
  const old = mine.find((b) => b.built >= 1 && EDIFICES[b.works.id].next === id) ?? null;
  if (same.length + better.length >= room(t, id)) return { score: 0, old: null };
  let score = 0.2 + pullOf(pulls, e.pull);
  // Une chaîne arrêtée appelle le maillon qui manque ; un entrepôt plein n'appelle personne.
  const makes = PRODUCTS[id];
  if (makes.length) {
    const lack = makes.some((s) => m.lack.includes(s)), thin = Math.max(...makes.map((s) => (m.want[s] > 0 ? 1 - m.stock[s] / m.want[s] : 0)));
    // Un atelier du même genre qui attend l'ouvrage, ou la matière : un second n'y changerait rien.
    if (same.some((b) => b.built < 1 || b.works.run < 0.7 || b.works.wear > 0.5)) return { score: 0, old: null };
    score *= lack ? 2.2 : 0.35 + Math.max(0, thin);
  }
  if (POWER.has(id)) score *= m.load > 0 ? 0.3 + 2 * Math.max(0, 1 - m.power / m.load) : useOf(t, 'dynamo') > 0.2 ? 1.5 : 0;
  if (old) score *= 1.3;
  score *= 1 + 0.6 * drawn(t, id);
  // Le premier d'une sorte compte plus que le troisième, et l'on ne bâtit pas pour des gens que l'on n'a pas.
  return { score: (score / (1 + same.length)) * (m.places > m.hands * 1.25 ? 0.25 : 1), old };
}

/** Un terrain pour lui, selon le quartier où il va. */
export function plot(p: People, world: World, t: Tribe, e: Edifice): [number, number] | null {
  const waters = waterways(world), W = world.width, S = 0.86, half = e.wide * YARD, TAU = Math.PI * 2;
  // Les chantiers de la mer se serrent autour des quais, même quand les quais sont loin de la ville.
  const out = e.district === 'port' && seaward(t) ? t.farms.find((f) => f.tile === t.modern.outport.tile) : undefined, cx = out?.x ?? t.campX, cy = out?.y ?? t.campY, R = out ? farmRadius(out) : t.reach;
  const others = p.monuments.filter((m) => dist(m.x, m.y, cx, cy, W) < R + (e.wonder ? 6.5 : 4));
  const towns = p.tribes.filter((o) => o !== t && o.population > 0 && dist(o.campX, o.campY, cx, cy, W) < 8);
  const spring = t.springAt, long = spring ? Math.hypot(spring.x, spring.y) : 0;
  // Les routes, les fermes et le moulin étaient là avant.
  const kept: [number, number, number][] = [...t.farms.filter((f) => f !== out).map((f): [number, number, number] => [f.x, f.y, Math.max(0.24, farmRadius(f))]), ...t.hamlets.map((h): [number, number, number] => [h.x, h.y, 0.24])];
  for (const o of p.borders.list) if (o.fallen < 0 && dist(o.x, o.y, cx, cy, W) < R + 7) kept.push([o.x, o.y, 0.26]);
  if (t.millAt) kept.push([t.campX + t.millAt.x, t.campY + t.millAt.y, 0.14]);
  const net = netOf(p, W);
  for (const o of towns) if (roadBetween(t, o) && direct(net, t.id, o.id)) for (const [x, y] of roadPath(...((t.id < o.id ? [t, o] : [o, t]) as [Tribe, Tribe]), W, waters)) kept.push([x, y, 0.03]);
  // Tant que les remparts en étoile sont là, avec leur fossé, on bâtit au-delà.
  const gap = out ? 0 : t.wall > 0.1 && t.bastions ? 0.36 : t.wall > 0.1 ? 0.12 : 0.05;
  const ok = (x: number, y: number, quay = false) => {
    if (Math.hypot(x - cx - Math.round((x - cx) / W) * W, (y - cy) / S) < R + gap + half * 0.9) return false;
    if (y < 1 || y > world.height - 1) return false;
    if (waters.isWet(x, y, 0.05 + half * 0.8)) return false;
    const w = half * 0.85;
    if (waters.inSea(x, y) || (!quay && [[w, 0], [-w, 0], [0, w], [0, -w]].some(([dx, dy]) => waters.inSea(x + dx, y + dy)))) return false;
    // Devant la porte du sud passe la grande route.
    if (Math.abs(x - t.campX) < 0.05 + half && y > t.campY && y < t.campY + R + 1.4) return false;
    if (spring && t.aqueduct > 0) {
      const dx = x - t.campX, dy = y - t.campY, along = (dx * spring.x + dy * spring.y) / long;
      if (along > 0 && along < long && Math.abs(dy * spring.x - dx * spring.y) / long < 0.12 + half) return false;
    }
    if (others.some((m) => dist(m.x, m.y, x, y, W) < half + yardOf(m) + 0.02)) return false;
    if (kept.some(([kx, ky, r]) => dist(kx, ky, x, y, W) < half + r)) return false;
    return !towns.some((o) => dist(o.campX, o.campY, x, y, W) < o.reach + 0.35 + half);
  };
  const at = (a: number, r: number): [number, number] => [(((cx + Math.cos(a) * r) % W) + W) % W, cy + Math.sin(a) * r * S];
  const sweep = (from: number, to: number, near: number, far: number, quay = false): [number, number] | null => {
    for (let r = near; r <= far; r += 0.16) {
      const n = Math.max(4, Math.round((Math.abs(to - from) * r) / 0.2)), turn = (t.id * 0.37 + r) % 1;
      for (let k = 0; k < n; k++) {
        const [x, y] = at(from + ((to - from) * ((k * 0.618 + turn) % 1)), r);
        if (!ok(x, y, quay)) continue;
        if (quay && ![0, 0.8, 1.6, 2.4, 3.2, 4, 4.8, 5.6].some((b) => waters.inSea(x + Math.cos(b) * (half + 0.12), y + Math.sin(b) * (half + 0.12)))) continue;
        return [x, y];
      }
    }
    return null;
  };
  // Une merveille prend toute la place qu'il lui faut, même s'il faut marcher un peu : on fera la route pour la voir.
  if (e.wonder) {
    const near = R + 0.1 + half, quay = e.district === 'port';
    return (quay ? sweep(0, TAU, near, R + 4.5, true) : null) ?? sweep(0, TAU, near + (e.district === 'campagne' ? 1 : 0), R + 5.5);
  }
  switch (e.district as District) {
    case 'mine': {
      const seams = seamsNear(world, t).filter((s) => e.seam?.includes(s.seam));
      for (const s of seams)
        for (const [dx, dy] of [[0, 0], [0.3, 0.1], [-0.3, -0.1], [0.1, 0.3], [-0.1, -0.3]]) if (ok(s.x + dx, s.y + dy)) return [s.x + dx, s.y + dy];
      // Du fer sous les pieds : on creuse au bord de la ville.
      return e.seam?.includes('fer') && t.lodes.includes('iron') ? sweep(0, TAU, R + 0.5 + half, R + 2.4) : null;
    }
    case 'port':
      return sweep(0, TAU, R + 0.05 + half, R + 2.6, true) ?? sweep(0, TAU, R + 0.2 + half, R + 2.6);
    case 'industrie':
      return sweep(-0.75, 1, R + 0.28 + half, R + 2.6) ?? sweep(0, TAU, R + 0.5 + half, R + 3);
    case 'centre':
      return sweep(0, TAU, R + 0.1 + half, R + 2.2);
    case 'faubourg':
      return sweep(1.6, 5.6, R + 0.22 + half, R + 2.4) ?? sweep(0, TAU, R + 0.22 + half, R + 3);
    case 'campagne':
      return sweep(0, TAU, R + 1.1 + half, R + 3.4);
  }
}
/** Une fois par mois : commencer ce qui manque le plus, s'il reste des bras et de quoi. */
export function startYards(p: People, world: World, t: Tribe, pulls: Record<Pull, number>, rng: Rng, tick: number): void {
  const m = t.modern, mine = buildingsOf(p, t), open = mine.filter((b) => b.built < 1);
  if (t.besieged >= 0 || t.grain < 6 * t.population || open.length >= 1 + Math.floor(t.population / 350)) return;
  let best: EdificeId | '' = '', top = 0.45, from: Building | null = null;
  for (const id of EDIFICE_IDS) {
    if (EDIFICES[id].wonder || open.some((b) => b.works.id === id)) continue;
    const { score, old } = wish(world, t, id, mine, pulls);
    if (!score) continue;
    const s = score * (0.7 + 0.6 * rng.next()) * reachable(t, id);
    if (s > top) (top = s), (best = id), (from = old);
  }
  if (!best) return;
  begin(p, world, t, best, from, tick);
  if (!m.lack.length) return;
}
/** A-t-elle déjà de quoi en monter une partie ? Sinon le chantier resterait une clôture. */
function reachable(t: Tribe, id: EdificeId): number {
  let r = 1;
  for (const [s, n] of Object.entries(EDIFICES[id].cost) as [Load, number][]) if (s !== 'bois' && s !== 'pierre') r = Math.min(r, 0.25 + (1.5 * have(t, s)) / n);
  return r;
}

export function begin(p: People, world: World, t: Tribe, id: EdificeId, old: Building | null, tick: number): Building | null {
  const e = EDIFICES[id], works = { id, men: Object.keys(e.staff).map(() => 0), full: Object.values(e.staff).reduce((a, b) => a + b, 0), hours: 0, run: 0, wear: 0, stop: '' as const };
  const name = `${e.names[0]} de ${placeOf(t)}`;
  if (old) {
    // On rebâtit sur place : une partie des murs sert encore.
    Object.assign(old, { form: id, built: 0.35, began: tick, done: 0, name, works });
    return old;
  }
  // Une friche de la bonne taille, dans le bon quartier : on rase et l'on recommence. Sauf là où un réacteur a brûlé.
  const lot = p.monuments.find((m) => m.tribe === t.id && m.ruin && m.works && m.works.id !== 'nucleaire' && EDIFICES[m.works.id].district === e.district && EDIFICES[m.works.id].wide >= e.wide && !e.coast && !e.river && !e.seam);
  if (lot) return Object.assign(lot, { form: id, built: 0, began: tick, done: 0, name, works, ruin: false, wonder: false, culture: dressOf(id, t.culture) }) as Building;
  const at = plot(p, world, t, e);
  if (!at) return null;
  const b: Building = { kind: 'edifice', form: id, tribe: t.id, x: at[0], y: at[1], built: 0, began: tick, done: 0, name, who: -1, culture: dressOf(id, t.culture), wonder: false, closed: false, ruin: false, works };
  p.monuments.push(b);
  return b;
}

/** Combien de bâtisseurs elle peut mettre sur un chantier. */
export const crewOf = (t: Tribe) => Math.max(4, Math.min(30, Math.round(t.population * 0.02)));

/** Le mois écoulé sur un chantier : des heures, et ce qu'il a fallu poser. */
export function raise(p: People, t: Tribe, b: Building, chronicle: Chronicle, tick: number): void {
  const e = EDIFICES[b.works.id], w = b.works;
  let step = Math.min(1 - b.built, (w.hours * (1 + t.modern.fx.batir) * gift(p, t, 'batisseur', 0.25) * spur(p, t)) / (e.days * DAY_HOURS));
  w.hours = 0;
  w.stop = step > 0 ? '' : 'bras';
  for (const [s, n] of Object.entries(e.cost) as [Load, number][]) {
    const can = have(t, s) / n;
    if (can < step) (step = can), (w.stop = s);
  }
  for (const [s, n] of Object.entries(e.cost) as [Load, number][]) take(t, s, n * step);
  b.built = Math.min(1, b.built + step);
  if (b.built < 0.999) return;
  b.built = 1;
  b.done = tick;
  w.stop = '';
  w.men = Object.keys(e.staff).map(() => 0);
  const first = !p.monuments.some((o) => o !== b && o.works?.id === w.id && o.done > 0), place = placeOf(t);
  if (e.wonder) (first && note(p, 'batiment', w.id, tick, t.id, -1), crown(p, t, b, chronicle, tick));
  else if (first) (note(p, 'batiment', w.id, tick, t.id, -1), chronicle.add(tick, e.first(place), t.id));
  else if (TOLD.has(w.id) && !t.modern.told.includes(w.id)) chronicle.add(tick, `${place[0].toUpperCase()}${place.slice(1)} a maintenant ${e.names[1]}.`, t.id);
  if (!t.modern.told.includes(w.id)) t.modern.told.push(w.id);
}
const TOLD: ReadonlySet<EdificeId> = new Set(['gare', 'usine', 'centrale', 'parlement', 'hopital', 'nucleaire', 'aeroport', 'basespatiale', 'silo', 'reacteur', 'aspirateurs', 'serrehaute']);

/** Une ville détruite, bombardée ou brûlée : chaque bâtiment a cette chance d'y passer. */
export function wreck(p: People, t: Tribe, chance: number, rng: Rng, chronicle: Chronicle, tick: number, how: string): number {
  let lost = 0, name = '';
  for (const b of buildingsOf(p, t)) {
    if (!rng.chance(chance)) {
      b.works.wear = Math.min(1, b.works.wear + chance * rng.next());
      continue;
    }
    b.built = Math.min(b.built, 0.4);
    b.done = 0;
    b.works.wear = 0;
    lost++;
    name ||= EDIFICES[b.works.id].names[0];
  }
  if (lost) chronicle.add(tick, lost === 1 ? `À ${t.city || t.name}, ${name} n’est plus qu’une carcasse ${how}. Il faudra tout reprendre.` : `À ${t.city || t.name}, ${lost} bâtiments, dont ${name}, ne sont plus que des carcasses ${how === 'noircie' ? 'noircies' : how}. Il faudra des années pour tout relever.`, t.id);
  return lost;
}

export const staffNames = (id: EdificeId) => Object.keys(EDIFICES[id].staff) as Craft[];
export { STUFF };
