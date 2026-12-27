import type { Waterways } from './waterways';

/** Ce qu'il faut savoir d'un village pour tracer un chemin jusqu'à sa porte. */
export interface RoadEnd {
  id: number;
  campX: number;
  campY: number;
  reach: number;
}

/** De la porte d'un village (au sud) jusqu'au départ vers `toward`, en longeant le rempart du côté le plus court. */
function leave(t: RoadEnd, toward: number, len: number): [number, number][] {
  const r = Math.min(t.reach + 0.06, len * 0.4);
  const at = (a: number): [number, number] => [t.campX + Math.cos(a) * r, t.campY + Math.sin(a) * r * 0.9];
  let turn = toward - Math.PI / 2;
  turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
  const n = Math.ceil(Math.abs(turn) / 0.2), out: [number, number][] = [[t.campX, t.campY + Math.min(t.reach * 0.86, r * 0.8)]];
  for (let k = 0; k <= n; k++) out.push(at(Math.PI / 2 + (turn * k) / Math.max(1, n)));
  return out;
}

type Path = [number, number][];
const known = new WeakMap<Waterways, Map<string, Path>>();
const KEPT = 600;

/**
 * Le tracé d'un chemin, d'une porte à l'autre, en cases. Le même en 2D, en relief et pour les armées ; à ne pas modifier, il est gardé en mémoire.
 * Il longe les rivières sans marcher dedans, et les passe tout droit, là où un pont peut tenir.
 */
export function roadPath(A: RoadEnd, B: RoadEnd, W: number, water: Waterways): Path {
  let paths = known.get(water);
  if (!paths) known.set(water, (paths = new Map()));
  const key = `${A.id} ${A.campX} ${A.campY} ${A.reach} ${B.id} ${B.campX} ${B.campY} ${B.reach}`;
  let path = paths.get(key);
  if (path) return path;
  if (paths.size >= KEPT) for (const old of [...paths.keys()].slice(0, KEPT / 2)) paths.delete(old);
  // Un détour peut mener au bord d'un autre bras : on regarde deux fois.
  path = dodge(dodge(trail(A, B, W), water), water);
  paths.set(key, path);
  return path;
}

/** Le chemin le plus simple : presque tout droit, en ondulant un peu. */
function trail(A: RoadEnd, B: RoadEnd, W: number): Path {
  let dx = B.campX - A.campX;
  dx -= Math.round(dx / W) * W;
  const dy = B.campY - A.campY;
  const len = Math.max(0.01, Math.hypot(dx, dy));
  const n = Math.max(2, Math.ceil(len * 12));
  const toward = Math.atan2(dy, dx);
  const start = leave(A, toward, len), end = leave({ id: B.id, campX: A.campX + dx, campY: B.campY, reach: B.reach }, toward + Math.PI, len).reverse();
  const [ax, ay] = start[start.length - 1], [bx, by] = end[0];
  const out = start;
  for (let k = 1; k < n; k++) {
    const f = k / n;
    const sway = Math.sin(Math.PI * f) * (0.12 * Math.sin(f * len * 2.1 + A.id) + 0.06 * Math.sin(f * len * 5.3 + B.id));
    out.push([ax + (bx - ax) * f - (dy / len) * sway, ay + (by - ay) * f + (dx / len) * sway]);
  }
  out.push(...end);
  return out;
}

/** Là où un chemin passe une rivière : le milieu du passage, la direction du chemin, et la largeur d'eau à franchir. */
export interface Crossing {
  x: number;
  y: number;
  dx: number;
  dy: number;
  span: number;
}

/** Plus fin que la plus petite rivière. */
const STEP = 0.01;
/** Au-delà, on fait le tour, ou l'on prend une barque. */
const WIDEST = 0.45;
/** Un chemin qui suit l'eau reste à cette distance de la berge ; il commence à tourner vers un pont à cette autre. */
const BRINK = 0.035;
const CURVE = 0.16;

/** De quel côté s'éloigne-t-on le plus vite de l'eau ? */
function ashore(water: Waterways, x: number, y: number): [number, number] {
  const e = 0.004, gx = water.riverDistance(x + e, y) - water.riverDistance(x - e, y), gy = water.riverDistance(x, y + e) - water.riverDistance(x, y - e), n = Math.hypot(gx, gy);
  return n > 0 && Number.isFinite(n) ? [gx / n, gy / n] : [0, 0];
}

/** La berge atteinte en marchant droit devant soi, ou null si l'eau est trop large. */
function bank(water: Waterways, x: number, y: number, nx: number, ny: number, margin: number): [number, number] | null {
  for (let d = 0; d <= WIDEST; d += STEP / 2) if (water.riverDistance(x + nx * d, y + ny * d) >= margin) return [x + nx * d, y + ny * d];
  return null;
}

/** De `a` à `b`, en arrivant par `c` : le virage avant un pont. */
const bend = (a: [number, number], c: [number, number], b: [number, number]): Path =>
  [0.25, 0.5, 0.75].map((f) => [(1 - f) ** 2 * a[0] + 2 * f * (1 - f) * c[0] + f * f * b[0], (1 - f) ** 2 * a[1] + 2 * f * (1 - f) * c[1] + f * f * b[1]]);

/** Le même chemin, qui reste sur sa rive quand il ne fait que frôler l'eau, et qui la passe de face quand il va de l'autre côté. */
export function dodge(path: Path, water: Waterways): Path {
  // Des points assez serrés pour voir la plus petite rivière, seulement près de l'eau.
  const fine: Path = [path[0]], own = [true], wet = [water.riverDistance(...path[0]) < 0];
  for (let k = 1; k < path.length; k++) {
    const [ax, ay] = path[k - 1], [bx, by] = path[k], n = water.riverDistance((ax + bx) / 2, (ay + by) / 2) > 0.12 ? 1 : Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / STEP));
    for (let s = 1; s <= n; s++) {
      const q: [number, number] = [ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n];
      fine.push(q);
      own.push(s === n);
      wet.push(water.riverDistance(...q) < 0);
    }
  }
  if (!wet.includes(true)) return path;
  const out: Path = [];
  const off = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (let k = 0; k < fine.length; k++) {
    if (!wet[k]) {
      if (own[k]) out.push(fine[k]);
      continue;
    }
    let end = k;
    while (end < fine.length && wet[end]) end++;
    // Parti ou arrivé dans l'eau : on ne sait pas de quelle rive il s'agit.
    const stuck = () => {
      for (; k < end; k++) if (own[k]) out.push(fine[k]);
      k--;
    };
    if (!k || end >= fine.length) {
      stuck();
      continue;
    }
    const from = ashore(water, ...fine[k - 1]), to = ashore(water, ...fine[end]);
    if (from[0] * to[0] + from[1] * to[1] > 0) {
      const l = Math.hypot(from[0] + to[0], from[1] + to[1]), dry: Path = [];
      for (let j = k; j < end; j++) {
        const q = bank(water, fine[j][0], fine[j][1], (from[0] + to[0]) / l, (from[1] + to[1]) / l, BRINK);
        if (q && (j - k) % 4 === 0) dry.push(q);
      }
      out.push(...dry);
      k = end - 1;
      continue;
    }
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]), nx = (to[0] - from[0]) / l, ny = (to[1] - from[1]) / l, mid = fine[(k + end) >> 1];
    const P = bank(water, mid[0], mid[1], -nx, -ny, 0.004), Q = bank(water, mid[0], mid[1], nx, ny, 0.004);
    if (!P || !Q) {
      stuck();
      continue;
    }
    // On quitte l'ancien tracé un peu avant, et on le reprend un peu après.
    while (out.length > 1 && off(out[out.length - 1], P) < CURVE) out.pop();
    while (end < fine.length - 1 && !wet[end + 1] && off(fine[end], Q) < CURVE) end++;
    out.push(...bend(out[out.length - 1], [P[0] - nx * CURVE * 0.6, P[1] - ny * CURVE * 0.6], P), P, Q, ...bend(Q, [Q[0] + nx * CURVE * 0.6, Q[1] + ny * CURVE * 0.6], fine[end]));
    k = end - 1;
  }
  return out;
}

/** Toutes les rivières qu'un chemin passe, dans l'ordre. */
export function crossings(path: [number, number][], water: Waterways): Crossing[] {
  const out: Crossing[] = [];
  let from: [number, number] | null = null;
  for (let k = 1; k < path.length; k++) {
    const [ax, ay] = path[k - 1], [bx, by] = path[k], n = Math.ceil(Math.hypot(bx - ax, by - ay) / STEP);
    // Loin de toute rivière, pas besoin de regarder de près.
    if (!from && water.riverDistance((ax + bx) / 2, (ay + by) / 2) > 0.12) continue;
    for (let s = 1; s <= n; s++) {
      const x = ax + ((bx - ax) * s) / n, y = ay + ((by - ay) * s) / n;
      const wet = water.riverDistance(x, y) < 0;
      if (wet && !from) from = [x, y];
      else if (!wet && from) {
        const dx = x - from[0], dy = y - from[1], span = Math.hypot(dx, dy);
        if (span > 0 && span <= WIDEST) out.push({ x: (x + from[0]) / 2, y: (y + from[1]) / 2, dx: dx / span, dy: dy / span, span });
        from = null;
      }
    }
  }
  return out;
}
