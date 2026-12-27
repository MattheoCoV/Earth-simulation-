import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Rolling } from '../modern/tracks';
import { FLAT, STATUES, hasSquare, type VillagePlan } from './village';

/**
 * Le cœur d'une ville moderne : des pavés là où l'on marchait dans l'herbe, des jardins dans les coins où personne n'a bâti,
 * des arbres le long des rues, et des voitures garées. Partagé par la carte 2D et la vue en relief ; rien de cela n'entre dans la partie.
 */
export interface Park {
  x: number;
  y: number;
  /** Demi-largeur, en cases (aplati du nord au sud comme la ville). */
  r: number;
  pond: boolean;
  /** Par où passent les allées. */
  turns: number[];
}
export interface Gardens {
  key: string;
  /** Ce qui est pavé : des ronds (x, y, rayon) autour des maisons et le long des rues, qui se rejoignent. */
  floor: [number, number, number][];
  parks: Park[];
  /** x, y, taille. Dans une ville renouvelée, ils sont avec le reste (voir townscape.ts) : `planted`. */
  trees: [number, number, number][];
  planted: [number, number, number][];
  /** Places de stationnement : x, y, direction de la rue, tirage. */
  bays: [number, number, number, number, number][];
}
const NONE: Gardens = { key: '', floor: [], parks: [], trees: [], planted: [], bays: [] };

/** Ce qu'il faut de vide pour un jardin, et le plus grand que l'on fasse. */
const LEAST = 0.05, MOST = 0.13;
/** Combien de jardins, de l'âge des Lumières à celui des étoiles, dans une ville de mille habitants. */
const WANTED = [2, 2, 3, 5, 7, 10];
const known = new WeakMap<VillagePlan, Map<number, Gardens>>();
let made = 0;

/** Les jardins, les arbres et les places de stationnement de cette ville (rien avant les Lumières). */
export function gardens(t: TribeView, plan: VillagePlan): Gardens {
  if (!hasSquare(t) || plan.homes.length < 12) return NONE;
  const want = Math.round(WANTED[Math.min(WANTED.length - 1, t.modern.era - 11)] * Math.min(1.6, 0.3 + t.population / 1400));
  let all = known.get(plan);
  if (!all) known.set(plan, (all = new Map()));
  let g = all.get(want);
  if (!g) all.set(want, (g = lay(t.id, plan, want)));
  return g;
}

function lay(id: number, plan: VillagePlan, want: number): Gardens {
  const R = plan.radius, segs: [number, number, number, number, number][] = [];
  for (const { pts, w } of plan.lanes) for (let k = 1; k < pts.length; k++) if (w[k] >= 0.013 || w[k - 1] >= 0.013) segs.push([...pts[k - 1], ...pts[k], Math.max(w[k], w[k - 1]) / 2]);
  const solid: [number, number, number][] = [...plan.homes.map((h): [number, number, number] => [h.x, h.y, 0.054 * h.size]), [...plan.hall, 0.085], [...plan.granary, 0.06], ...STATUES.map(([x, y]): [number, number, number] => [x, y, 0.03]), [0, 0, 0.13]];
  if (plan.town) {
    const { square, yard, shops, port } = plan.town;
    solid.push([square.x, square.y, square.r + 0.01], [yard.x, yard.y, yard.r + 0.01]);
    for (const h of Object.values(shops)) if (h) solid.push([h.x, h.y, 0.075]);
    if (port) solid.push([...port.shore, 0.12]);
  }
  /** La place libre autour d'un point. */
  const room = (x: number, y: number, roads: boolean) => {
    let d = R * 0.94 - Math.hypot(x, y / FLAT);
    for (const [a, b, r] of solid) if (d > 0) d = Math.min(d, Math.hypot(a - x, b - y) - r);
    if (roads) for (const s of segs) if (d > 0) d = Math.min(d, toSegment(x, y, s) - s[4] - 0.004);
    return d;
  };
  const spots: Park[] = [];
  for (let k = 0; k < 700; k++) {
    const far = R * 0.9 * Math.sqrt((k + 0.5) / 700), a = k * 2.39996 + id, x = Math.cos(a) * far, y = Math.sin(a) * far * FLAT, r = Math.min(MOST, room(x, y, true));
    if (r >= LEAST && plan.dry(x, y, r)) spots.push({ x, y, r, pond: false, turns: [] });
  }
  const parks: Park[] = [];
  for (const p of spots.sort((a, b) => b.r - a.r || a.x - b.x)) {
    if (parks.length >= want) break;
    if (parks.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > o.r + p.r + 0.12)) {
      const pond = p.r > 0.075 && hash(Math.round(p.x * 100), id) < 0.6, a = hash(Math.round(p.x * 100), 3) * Math.PI;
      parks.push({ ...p, pond, turns: pond ? [a] : [a, a + 1.4] });
    }
  }
  const trees: Gardens['trees'] = [], bays: Gardens['bays'] = [], apart = (x: number, y: number, d: number) => trees.every((o) => Math.hypot(o[0] - x, o[1] - y) > d);
  for (const [n, p] of parks.entries())
    for (let k = 0, m = Math.round(4 + 60 * p.r); k < m; k++) {
      const a = (k / m) * Math.PI * 2 + 0.5 * hash(n * 31 + k, id), d = p.r * (0.62 + 0.24 * hash(n * 57 + k, id + 1)), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * FLAT;
      if (apart(x, y, 0.03)) trees.push([x, y, 0.8 + 0.5 * hash(n * 91 + k, id)]);
    }
  // Des arbres en rang le long des vraies rues, et de quoi se garer entre deux.
  plan.lanes.forEach(({ pts, w }, n) => {
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k], l = Math.hypot(bx - ax, by - ay), half = (w[k] + w[k - 1]) / 4;
      if (half < 0.0095 || l < 0.02) continue;
      const ux = (bx - ax) / l, uy = (by - ay) / l;
      for (let at = 0.02, j = 0; at < l; at += 0.045, j++)
        for (const s of [-1, 1]) {
          const tree = (j + (s > 0 ? 1 : 0)) % 2 === 0, d = half + (tree ? 0.013 : 0.004), x = ax + ux * at - uy * s * d, y = ay + uy * at + ux * s * d, u = hash(n * 131 + k * 17 + j, id + s);
          if (Math.hypot(x, y) < 0.13 || room(x, y, false) < (tree ? 0.012 : 0.008)) continue;
          if (tree) trees.length < 190 && u < 0.7 && apart(x, y, 0.045) && trees.push([x, y, 0.6 + 0.3 * u]);
          else if (bays.length < 90) bays.push([x, y, ux * s, uy * s, u]);
        }
    }
  });
  // Le centre est pavé d'un bout à l'autre ; au bord, les pavés s'arrêtent où s'arrêtent les maisons.
  const floor: Gardens['floor'] = [[0, 0, 0.24], [...plan.hall, 0.14], [...plan.granary, 0.12], ...plan.homes.map((h, k): [number, number, number] => [h.x, h.y, 0.105 + 0.035 * hash(k, id)])];
  for (const { pts, w } of plan.lanes) for (let k = 0; k < pts.length; k++) if (w[k] >= 0.018) floor.push([...pts[k], w[k] / 2 + 0.05]);
  return { key: `${++made}`, floor: floor.filter(([x, y]) => plan.dry(x, y, 0.03)), parks, trees: plan.town ? [] : trees, planted: plan.town ? trees.slice(0, 130) : [], bays };
}

function toSegment(px: number, py: number, [ax, ay, bx, by]: [number, number, number, number, number]): number {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

/** Les voitures garées en ce moment : d'autant plus que les gens en ont. */
export function parkedCars(t: TribeView, plan: VillagePlan): Rolling[] {
  const g = gardens(t, plan), many = Math.round(16 * t.modern.cars), key = `${t.campX},${t.campY},${many}`;
  if (!g.bays.length) return [];
  let p = parked.get(g);
  if (p?.key !== key) parked.set(g, (p = { key, list: g.bays.filter((b) => b[4] < 0.047 * many).map(([x, y, dx, dy, u]) => ({ kind: 'auto', x: t.campX + x, y: t.campY + y, dx, dy, d: 0, tone: (u * 97) % 1, still: true })) }));
  return p!.list;
}
const parked = new WeakMap<Gardens, { key: string; list: Rolling[] }>();

// --- Sur la carte à plat ---

interface Drawn {
  floor: Path2D;
  rim: Path2D;
  hedge: Path2D;
  lawn: Path2D;
  paths: Path2D;
  ponds: Path2D;
  trees: [Path2D, Path2D, Path2D];
}
const drawn = new WeakMap<Gardens, Drawn>();
function shapesOf(g: Gardens): Drawn {
  let d = drawn.get(g);
  if (d) return d;
  const oval = (p: Path2D, x: number, y: number, r: number, flat = FLAT) => (p.moveTo(x + r, y), p.ellipse(x, y, r, r * flat, 0, 0, Math.PI * 2));
  d = { floor: new Path2D(), rim: new Path2D(), hedge: new Path2D(), lawn: new Path2D(), paths: new Path2D(), ponds: new Path2D(), trees: [new Path2D(), new Path2D(), new Path2D()] };
  for (const [x, y, r] of g.floor) oval(d.floor, x, y, r, 0.94), oval(d.rim, x, y, r + 0.035, 0.94);
  for (const { x, y, r, pond, turns } of g.parks) {
    oval(d.hedge, x, y, r), oval(d.lawn, x, y, r - 0.005);
    for (const b of turns) d.paths.moveTo(x - Math.cos(b) * r, y - Math.sin(b) * r * FLAT), d.paths.quadraticCurveTo(x + 0.02, y - 0.012, x + Math.cos(b) * r, y + Math.sin(b) * r * FLAT);
    if (pond) oval(d.ponds, x + 0.18 * r, y + 0.1 * r, 0.36 * r, 0.7);
  }
  for (const [x, y, size] of g.trees) {
    const r = 0.017 * size;
    oval(d.trees[0], x + 0.008, y + 0.005, r * 1.05, 0.7), oval(d.trees[1], x, y - r * 0.7, r, 1), oval(d.trees[2], x - r * 0.25, y - r * 1.05, r * 0.6, 1);
  }
  drawn.set(g, d);
  return d;
}
function on(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, draw: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(z, z);
  draw();
  ctx.restore();
}
/** Les jardins, sous les rues. */
export function drawParks(ctx: CanvasRenderingContext2D, g: Gardens, x: number, y: number, z: number): void {
  if (!g.parks.length) return;
  const d = shapesOf(g);
  on(ctx, x, y, z, () => {
    for (const [c, p] of [['rgb(70,92,44)', d.hedge], ['rgb(104,136,66)', d.lawn]] as [string, Path2D][]) (ctx.fillStyle = c), ctx.fill(p);
    ctx.strokeStyle = 'rgb(186,172,140)';
    ctx.lineWidth = 0.008;
    ctx.stroke(d.paths);
    ctx.fillStyle = 'rgb(86,130,150)';
    ctx.fill(d.ponds);
  });
}
/** Les arbres du centre, sur les rues. */
export function drawTownTrees(ctx: CanvasRenderingContext2D, g: Gardens, x: number, y: number, z: number): void {
  if (!g.trees.length) return;
  const d = shapesOf(g);
  on(ctx, x, y, z, () => ['rgba(20,26,12,0.3)', 'rgb(66,98,46)', 'rgb(98,132,64)'].forEach((c, k) => ((ctx.fillStyle = c), ctx.fill(d.trees[k]))));
}

/** Les joints entre les pavés, vus de près : une rangée décalée sur deux. */
let joints: CanvasPattern | null = null;
const TILE = 64, WIDE = 0.12;
/** Les pavés du centre, d'autant plus francs que la ville est grande. */
export function drawFloor(ctx: CanvasRenderingContext2D, g: Gardens, x: number, y: number, z: number, [r, v, b]: [number, number, number], strength: number): void {
  if (!g.floor.length || strength <= 0) return;
  const d = shapesOf(g), near = strength * Math.max(0, Math.min(1, (z - 110) / 120));
  if (near > 0.03 && !joints) {
    const c = document.createElement('canvas'), p = c.getContext('2d')!;
    c.width = c.height = TILE;
    p.strokeStyle = 'rgba(60,54,44,0.34)';
    p.beginPath();
    for (let row = 0; row < 8; row++) {
      p.moveTo(0, row * 8 + 0.5), p.lineTo(TILE, row * 8 + 0.5);
      for (let k = 0; k < 4; k++) p.moveTo(k * 16 + (row % 2) * 8 + 0.5, row * 8), p.lineTo(k * 16 + (row % 2) * 8 + 0.5, row * 8 + 8);
    }
    p.stroke();
    joints = ctx.createPattern(c, 'repeat');
    joints?.setTransform(new DOMMatrix().scale(WIDE / TILE));
  }
  on(ctx, x, y, z, () => {
    ctx.fillStyle = `rgba(${r},${v},${b},${0.45 * strength})`;
    ctx.fill(d.rim);
    ctx.fillStyle = `rgba(${r},${v},${b},${0.96 * strength})`;
    ctx.fill(d.floor);
    if (near <= 0.03 || !joints) return;
    ctx.globalAlpha = near;
    ctx.fillStyle = joints;
    ctx.fill(d.floor);
  });
}
