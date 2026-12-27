import { dist, type People, type Tribe } from '../agents/people';
import { TICKS_PER_DAY } from '../core/time';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { atWar } from '../society/diplomacy';
import { markets } from '../society/money';
import { sameRealm } from '../society/realm';
import type { World } from '../world/world';
import { waterways } from '../world/waterways';
import type { EdificeId, TechId } from './ids';
import { seaward } from './outport';
import type { Load } from './recipes';
import { buildingsOf, useOf } from './state';
import { have, take } from './yards';

/**
 * Ce qui relie les villes : la voie ferrée, le fil du télégraphe, l'autoroute, la fibre.
 *
 * Lois du monde :
 * - une ligne part d'une ville qui a une gare (ou un central), vers celle avec qui elle commerce le plus et qui n'est pas trop loin ;
 * - il faut des rails, des traverses et des bras pour chaque lieue : une grande ville n'en fait qu'une à la fois ;
 * - elle change tout pour les deux bouts : le charbon voyage, les nouvelles aussi, et une ville sans mine peut avoir une aciérie ;
 * - une guerre la coupe. C'est même la première chose que l'on coupe.
 */
export type LineKind = 'rail' | 'fil' | 'route' | 'fibre';
export interface LineFacts {
  tech: TechId;
  /** Le bâtiment d'où elle part. */
  from: EdificeId[];
  /** Ce qu'il faut par case de longueur, et combien de mois pour la poser. */
  cost: Partial<Record<Load, number>>;
  months: number;
  far: number;
  /** Combien une ville en tient, au plus. */
  most: number;
  name: string;
  first: (a: string, b: string) => string;
  then: (a: string, b: string) => string;
}
export const LINES: Record<LineKind, LineFacts> = {
  rail: {
    tech: 'locomotive', from: ['gare'], cost: { fonte: 9, bois: 10 }, months: 2.2, far: 10, most: 4, name: 'la voie ferrée',
    first: (a, b) => `Le dernier rail est cloué, et l’on enfonce un clou doré pour les journaux. Un train relie ${a} à ${b} : ce qui prenait des jours prend un après-midi. Des gens qui n’ont jamais quitté leur vallée prennent un billet, juste pour voir.`,
    then: (a, b) => `Le train relie maintenant ${a} à ${b}.`,
  },
  fil: {
    tech: 'telegraphe', from: ['telegraphe', 'antenne', 'gare'], cost: { bois: 4, fonte: 1 }, months: 0.8, far: 13, most: 5, name: 'le fil du télégraphe',
    first: (a, b) => `Des poteaux à perte de vue, un fil, et des oiseaux dessus. ${a} et ${b} se parlent maintenant à la vitesse de l’éclair, au prix du mot. On apprend à se passer des adjectifs.`,
    then: (a, b) => `Un fil de télégraphe relie maintenant ${a} à ${b}.`,
  },
  route: {
    tech: 'autoroutes', from: ['supermarche', 'usineauto', 'usineauto2'], cost: { ciment: 22, acier: 4 }, months: 2, far: 9, most: 4, name: 'l’autoroute',
    first: (a, b) => `Quatre voies, pas un croisement : l’autoroute relie ${a} à ${b}. On met deux fois moins de temps, et l’on y va donc deux fois plus souvent.`,
    then: (a, b) => `Une autoroute relie maintenant ${a} à ${b}.`,
  },
  fibre: {
    tech: 'internet', from: ['serveurs'], cost: { plastique: 3 }, months: 0.8, far: 14, most: 6, name: 'la fibre',
    first: (a, b) => `Un cheveu de verre sous la terre, et de la lumière dedans : toute la bibliothèque de ${a} passe à ${b} en une seconde. On y envoie surtout des photos de repas.`,
    then: (a, b) => `La fibre relie maintenant ${a} à ${b}.`,
  },
};
export const LINE_KINDS = Object.keys(LINES) as LineKind[];

export interface Line {
  kind: LineKind;
  /** Les deux tribus : celle qui l'a posée, et l'autre. */
  a: number;
  b: number;
  /** Ce qui en est posé (0..1), et depuis quand elle sert. */
  built: number;
  began: number;
  done: number;
  /** Coupée par la guerre : il faudra la refaire. */
  cut: boolean;
}

const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const links = (l: Line, t: Tribe) => l.a === t.id || l.b === t.id;
export const linesOf = (p: People, t: Tribe) => p.lines.filter((l) => links(l, t));
export const linkedBy = (p: People, a: Tribe, b: Tribe, kind: LineKind) => p.lines.some((l) => l.kind === kind && l.built >= 1 && !l.cut && links(l, a) && links(l, b));

/** La voie passe-t-elle à pied sec ? Un bras de mer arrête les rails, pas une rivière. */
function dry(world: World, A: Tribe, B: Tribe): boolean {
  const waters = waterways(world), W = world.width;
  let dx = B.campX - A.campX;
  dx -= Math.round(dx / W) * W;
  const dy = B.campY - A.campY, n = Math.ceil(Math.hypot(dx, dy) * 4);
  let wet = 0;
  for (let k = 1; k < n; k++) if (waters.inSea((((A.campX + (dx * k) / n) % W) + W) % W, A.campY + (dy * k) / n)) wet++;
  return wet <= 1;
}

/** Une fois par mois et par ville : poser, choisir, couper. */
export function layLines(p: People, world: World, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const mine = p.lines.filter((l) => l.a === t.id);
  for (const l of linesOf(p, t)) {
    const o = p.tribes[l.a === t.id ? l.b : l.a];
    if (o.population <= 0) continue;
    if (!l.cut && l.built >= 1 && atWar(t, o)) {
      l.cut = true;
      if (l.kind === 'rail') chronicle.add(tick, `On fait sauter le premier pont, puis on déboulonne les rails : plus aucun train ne passe entre ${placeOf(t)} et ${placeOf(o)}.`, t.id);
    } else if (l.cut && !atWar(t, o)) (l.cut = false), (l.built = Math.min(l.built, 0.5));
  }
  const yard = mine.find((l) => l.built < 1 && !l.cut);
  if (yard) return lay(p, world, t, yard, chronicle, tick);
  if (t.besieged >= 0 || !rng.chance(0.5)) return;
  const have = buildingsOf(p, t).filter((b) => b.built >= 1 && b.works.run > 0.1).map((b) => b.works.id), W = world.width;
  // D'abord la mer : une ligne de la ville à la même ville va jusqu'à son avant-port.
  if (seaward(t) && useOf(t, 'locomotive') >= 0.15 && have.includes('gare') && !mine.some((l) => l.b === t.id)) return void p.lines.push({ kind: 'rail', a: t.id, b: t.id, built: 0, began: tick, done: 0, cut: false });
  for (const kind of LINE_KINDS) {
    const f = LINES[kind];
    if (useOf(t, f.tech) < 0.15 || !f.from.some((e) => have.includes(e)) || linesOf(p, t).filter((l) => l.kind === kind && l.a !== l.b).length >= f.most) continue;
    let best: Tribe | null = null, top = 0;
    for (const [o, use] of markets(p, t)) {
      const d = dist(t.campX, t.campY, o.campX, o.campY, W);
      if (d > f.far || o.population < 60 || p.lines.some((l) => l.kind === kind && links(l, t) && links(l, o)) || linesOf(p, o).filter((l) => l.kind === kind).length > f.most || !dry(world, t, o)) continue;
      const s = ((0.3 + use) * Math.sqrt(o.population) * (o.modern.open ? 1.5 : 1) * (sameRealm(p, t, o) ? 1.4 : 1)) / (2 + d);
      if (s > top) (top = s), (best = o);
    }
    if (!best) continue;
    p.lines.push({ kind, a: t.id, b: best.id, built: 0, began: tick, done: 0, cut: false });
    return;
  }
}

function lay(p: People, world: World, t: Tribe, l: Line, chronicle: Chronicle, tick: number): void {
  const f = LINES[l.kind], o = p.tribes[l.b], port = o === t ? t.modern.outport : null, len = Math.max(0.5, port ? dist(t.campX, t.campY, port.x, port.y, world.width) : dist(t.campX, t.campY, o.campX, o.campY, world.width));
  // Des rails d'acier durent dix fois plus : dès que l'on en a, on n'en pose plus d'autres.
  const cost = Object.entries(f.cost).map(([s, n]) => [s === 'fonte' && useOf(t, 'acier') > 0.3 ? 'acier' : s, n * len] as [Load, number]);
  let step = Math.min(1 - l.built, (1 + t.modern.fx.batir) / Math.max(1, f.months * len));
  for (const [s, n] of cost) step = Math.min(step, (have(t, s) * 0.6) / n);
  if (step <= 0.0005) return;
  for (const [s, n] of cost) take(t, s, n * step);
  l.built = Math.min(1, l.built + step);
  if (l.built < 0.999) return;
  l.built = 1;
  const again = l.done > 0, first = !p.lines.some((k) => k !== l && k.kind === l.kind && k.done > 0);
  l.done = tick;
  if (port) return void chronicle.add(tick, again ? `On a remis les rails : le train de la marée repart de ${port.name}.` : `Le train relie ${placeOf(t)} à ses quais de ${port.name}. Les caisses ne passent plus que deux heures en route, et le dimanche, ce sont les familles qui montent dans les wagons, avec des seaux et des pelles.`, t.id);
  if (first || l.kind === 'rail') chronicle.add(tick, again ? `On a remis les rails : le train repasse entre ${placeOf(t)} et ${placeOf(o)}.` : first ? f.first(placeOf(t), placeOf(o)) : f.then(placeOf(t), placeOf(o)), t.id);
}

/** Des villes qui ne sont plus là n'ont plus de gare : l'herbe pousse entre les traverses, puis plus rien. */
export function rustLines(p: People): void {
  if (p.lines.some((l) => p.tribes[l.a].population <= 0 || p.tribes[l.b].population <= 0)) p.lines = p.lines.filter((l) => p.tribes[l.a].population > 0 && p.tribes[l.b].population > 0);
}
export const lineAge = (l: Line, tick: number) => (tick - l.done) / (360 * TICKS_PER_DAY);
