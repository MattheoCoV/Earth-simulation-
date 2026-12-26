import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { FieldPlan } from './fields';

/**
 * Les canaux qui vont de la rivière aux champs, et l'aqueduc qui descend d'une source.
 * Le même tracé pour la carte et la vue en relief, en cases depuis le camp. Rien n'est tiré au sort dans la partie.
 */
export interface Ditch {
  path: [number, number][];
  /** Largeur au départ et à l'arrivée, en cases. */
  w0: number;
  w1: number;
}

/** Largeur d'un canal : le plus gros, et ce qui reste au bout. */
const WIDE = 0.03, THIN = 0.007;

const cache = new WeakMap<FieldPlan, { key: string; ditches: Ditch[] }>();

/** Un chemin d'un point à l'autre, un peu tordu, qui contourne le village. */
function bend(ax: number, ay: number, bx: number, by: number, clear: number, seed: number): [number, number][] {
  const len = Math.hypot(bx - ax, by - ay), n = Math.max(3, Math.ceil(len / 0.07));
  const nx = -(by - ay) / (len || 1), ny = (bx - ax) / (len || 1);
  const sway = (hash(seed, 11) - 0.5) * 0.16 * Math.min(1, len), wave = (hash(seed, 12) - 0.5) * 0.05 * Math.min(1, len);
  const out: [number, number][] = [];
  for (let k = 0; k <= n; k++) {
    const f = k / n, off = sway * Math.sin(Math.PI * f) + wave * Math.sin(Math.PI * 3 * f);
    let x = ax + (bx - ax) * f + nx * off, y = ay + (by - ay) * f + ny * off;
    const d = Math.hypot(x, y / 0.92);
    if (d < clear && d > 1e-6) (x *= clear / d), (y *= clear / d);
    out.push([x, y]);
  }
  return out;
}

/** La rivière entre par un canal, qui se divise jusqu'à chaque parcelle, comme les branches d'un arbre. */
export function ditches(t: TribeView, plan: FieldPlan): Ditch[] {
  const [fx, fy] = t.water.from, share = Math.ceil(t.water.canal * 10) / 10;
  if (t.water.canal < 0.05 || (!fx && !fy) || !plan.plots.length) return [];
  const key = `${fx.toFixed(2)},${fy.toFixed(2)},${share}`, old = cache.get(plan);
  if (old?.key === key) return old.ditches;

  const clear = t.reach + 0.06;
  // Le bord de chaque parcelle le plus proche de l'eau : c'est là qu'on ouvre la rigole.
  const goals = plan.plots.map((p) => {
    let x = 0, y = 0, best = Infinity;
    for (let k = 0; k < p.verts.length; k += 2) {
      const d = Math.hypot(p.verts[k] - fx, p.verts[k + 1] - fy);
      if (d < best) (best = d), (x = p.verts[k]), (y = p.verts[k + 1]);
    }
    return { x, y, d: best };
  }).sort((a, b) => a.d - b.d);
  const open = goals.slice(0, Math.max(1, Math.round(goals.length * share)));

  interface Node { x: number; y: number; up: number; load: number }
  const nodes: Node[] = [{ x: fx, y: fy, up: -1, load: 0 }];
  const runs: number[][] = [];
  open.forEach((g, k) => {
    let from = 0, best = Infinity;
    nodes.forEach((n, i) => {
      const d = Math.hypot(n.x - g.x, n.y - g.y);
      if (d < best) (best = d), (from = i);
    });
    if (best < 0.05) return;
    const run = [from];
    for (const [x, y] of bend(nodes[from].x, nodes[from].y, g.x, g.y, clear, t.id * 97 + k).slice(1)) {
      nodes.push({ x, y, up: run[run.length - 1], load: 0 });
      run.push(nodes.length - 1);
    }
    runs.push(run);
    // Tout ce qui est en amont porte l'eau de cette parcelle en plus.
    for (let i = run[run.length - 1]; i >= 0; i = nodes[i].up) nodes[i].load++;
  });
  const most = Math.max(1, nodes[0].load), width = (load: number) => THIN + (WIDE - THIN) * Math.sqrt(load / most) * Math.min(1, 0.4 + most / 20);
  const out = runs.map((run) => ({ path: run.map((i): [number, number] => [nodes[i].x, nodes[i].y]), w0: width(nodes[run[1] ?? run[0]].load), w1: width(1) * 0.8 }));
  cache.set(plan, { key, ditches: out });
  return out;
}

/**
 * L'eau ne descend que si la pente est douce : la rigole suit les collines au lieu d'aller tout droit,
 * et passe à côté des fermes. Près de la ville, plus rien à contourner : elle arrive presque droit.
 */
function slope(t: TribeView, x: number, y: number): [number, number][] {
  const len = Math.hypot(x, y), end = (t.reach * 0.7) / len, bx = x * end, by = y * end * 0.92;
  const run = Math.hypot(bx - x, by - y) || 1, ux = (bx - x) / run, uy = (by - y) / run, seed = t.id * 131 + 7;
  const wind = [1, 2, 3, 5].map((n) => ({ n, a: ((hash(seed, n) - 0.5) * 0.3 * Math.min(run, 5)) / (n + 0.4) }));
  const off = (f: number) => wind.reduce((s, w) => s + w.a * Math.sin(Math.PI * w.n * f), 0) * Math.min(1, (1 - f) * 2.2);
  // Ce qui est sur le chemin : on le contourne du côté le plus court.
  const around = [...t.farms, ...t.hamlets].flatMap((o) => {
    const dx = o.x - t.campX - x, dy = o.y - t.campY - y, along = dx * ux + dy * uy, side = dy * ux - dx * uy - off(along / run);
    return along > 0 && along < run && Math.abs(side) < 0.4 ? [{ along, push: (side > 0 ? -1 : 1) * (0.4 - Math.abs(side)) }] : [];
  });
  const n = Math.max(3, Math.ceil(run / 0.06)), out: [number, number][] = [];
  for (let k = 0; k <= n; k++) {
    const f = k / n, at = f * run;
    let s = off(f);
    for (const o of around) s += o.push * Math.exp(-(((at - o.along) / 0.42) ** 2)) * Math.min(1, at / 0.3, (run - at) / 0.3);
    out.push([x + ux * at - uy * s, y + uy * at + ux * s]);
  }
  return out;
}

/** À quelle distance du rempart commencent les arches, en cases : plus loin, l'eau court dans une rigole couverte, au ras du sol. */
export const ARCHES = 0.9;

/** L'aqueduc, de la source au rempart ; pendant le chantier, on part de la source. */
export function aqueductPath(t: TribeView): [number, number][] {
  const [x, y] = t.water.spring, built = t.water.aqueduct;
  if (built < 0.03 || (!x && !y)) return [];
  const path = slope(t, x, y);
  return path.slice(0, Math.max(2, Math.ceil(path.length * Math.min(1, built / 0.7))));
}

/** L'eau qui court, ou la vase d'un canal à sec. */
export const ditchColor = (t: TribeView): [number, number, number] => (t.water.flowing ? [74, 132, 158] : [138, 116, 84]);

/** Le sel remonté dans la terre : les champs pâlissent. */
export function salted([r, g, b]: [number, number, number], salt: number): [number, number, number] {
  const k = Math.max(0, Math.min(0.75, (salt - 0.15) * 0.95));
  return [r + (226 - r) * k, g + (220 - g) * k, b + (206 - b) * k];
}

const MIN_ZOOM = 26;

/** Les canaux d'un village, sous ses champs. */
export function drawDitches(ctx: CanvasRenderingContext2D, t: TribeView, plan: FieldPlan, sx: number, sy: number, z: number): void {
  if (z < MIN_ZOOM) return;
  const list = ditches(t, plan);
  if (!list.length) return;
  const [r, g, b] = ditchColor(t);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const pass of [0, 1])
    for (const d of list) {
      // La terre rejetée sur les bords, puis l'eau.
      ctx.strokeStyle = pass ? `rgb(${r},${g},${b})` : 'rgba(104,84,54,0.75)';
      const last = d.path.length - 1;
      for (let k = 0; k < last; k += 4) {
        const w = (d.w0 + ((d.w1 - d.w0) * k) / last) * z;
        ctx.lineWidth = Math.max(pass ? 0.9 : 1.7, pass ? w : w * 1.7);
        ctx.beginPath();
        for (let j = k; j <= Math.min(last, k + 4); j++) (j > k ? ctx.lineTo(sx + d.path[j][0] * z, sy + d.path[j][1] * z) : ctx.moveTo(sx + d.path[j][0] * z, sy + d.path[j][1] * z));
        ctx.stroke();
      }
    }
  ctx.restore();
}

/** L'aqueduc vu d'en haut : au loin, une rigole couverte et ses regards ; près de la ville, un ruban de pierre, l'ombre de ses arches, et l'eau au milieu. */
export function drawAqueduct(ctx: CanvasRenderingContext2D, t: TribeView, sx: number, sy: number, z: number): void {
  if (z < 14) return;
  const whole = aqueductPath(t);
  if (!whole.length) return;
  const w = Math.max(1.4, 0.034 * z);
  // Où la rigole sort de terre et monte sur ses arches.
  const rise = whole.findIndex(([x, y]) => Math.hypot(x, y) < t.reach + ARCHES), first = rise < 0 ? whole.length : rise;
  let path = whole.slice(0, first + 1);
  const trace = (dx: number, dy: number) => {
    ctx.beginPath();
    path.forEach(([x, y], k) => (k ? ctx.lineTo(sx + x * z + dx, sy + y * z + dy) : ctx.moveTo(sx + x * z + dx, sy + y * z + dy)));
    ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(122,106,78,0.8)';
  ctx.lineWidth = Math.max(1, w * 0.5);
  trace(0, 0);
  if (z > 60) {
    ctx.fillStyle = 'rgb(176,162,132)';
    for (let k = 4; k < path.length - 1; k += 5) {
      ctx.beginPath();
      ctx.arc(sx + path[k][0] * z, sy + path[k][1] * z, w * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  path = whole.slice(first);
  if (path.length < 2) return ctx.restore();
  // L'ombre portée, coupée par la lumière qui passe sous les arches.
  ctx.strokeStyle = 'rgba(30,26,18,0.34)';
  ctx.lineWidth = w * 1.1;
  if (z > 60) ctx.setLineDash([0.02 * z, 0.045 * z]);
  trace(w * 0.5, w * 0.7);
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgb(108,96,78)';
  ctx.lineWidth = w;
  trace(0, 0);
  ctx.strokeStyle = 'rgb(196,182,154)';
  ctx.lineWidth = w * 0.76;
  trace(0, 0);
  if (z > 60) {
    ctx.strokeStyle = t.water.aqueduct >= 0.7 ? 'rgb(96,152,176)' : 'rgb(150,136,110)';
    ctx.lineWidth = w * 0.3;
    trace(0, 0);
  }
  ctx.restore();
}
