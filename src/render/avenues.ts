import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { yardOf } from '../modern/edifices';
import { measure, type Track } from '../modern/tracks';
import { farmRadius } from '../society/homes';
import type { Monument } from '../society/monuments';
import { roadPath } from '../world/roads';
import type { Waterways } from '../world/waterways';
import { roadsFrom } from './ages';
import { FLAT, villagePlan, type Lane } from './village';

/**
 * Les rues d'une ville au-delà du bourg, en cases par rapport à son centre. Partagées par la carte 2D et la vue en relief.
 *
 * Personne ne trace de plan : chaque usine, chaque école, chaque temple cherche le chemin le plus commode jusqu'au bourg, et prend volontiers
 * la rue que d'autres ont déjà ouverte. Plus une rue sert, plus elle est large. Deux voisins qui devraient faire un grand détour ouvrent une
 * traverse. Quand la muraille est tombée, on en fait un boulevard. Les maisons des faubourgs viennent ensuite le long de ces rues.
 */
export interface Avenues {
  key: string;
  /** Change avec le tracé : de quoi savoir vite s'il faut redessiner. */
  serial: number;
  lanes: Lane[];
  /** Où bâtir une maison au bord d'une rue, porte sur la rue ; les plus proches du bourg d'abord. */
  sites: { x: number; y: number; rot: number }[];
  /** Les arbres plantés au bord des trottoirs. */
  trees: [number, number][];
  /** Les cours autour desquelles le sol est foulé : x, y, rayon. */
  yards: [number, number, number][];
  /** Les trajets de tous les jours, d'un bâtiment jusqu'au bourg, en cases du monde : de quoi y faire rouler des voitures. */
  routes: Track[];
}
const NONE: Avenues = { key: '', serial: 0, lanes: [], sites: [], trees: [], yards: [], routes: [] };

let count = 0;

/** Côté d'une petite case, et demi-largeur du pays regardé, en petites cases. */
const G = 0.06, N = 96, S = 2 * N + 1;
const cellX = (c: number) => ((c % S) - N) * G, cellY = (c: number) => (((c / S) | 0) - N) * G;
const cellOf = (x: number, y: number) => {
  const i = Math.round(x / G) + N, j = Math.round(y / G) + N;
  return i < 0 || j < 0 || i >= S || j >= S ? -1 : j * S + i;
};
const STEPS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
/** Traverser la cour d'un autre coûte cher, reprendre une rue déjà ouverte presque rien. */
const YARD_COST = 14, SHARED = 0.45, ROAD = 0.4;

/** De quoi chercher sans rien allouer : la peine de chaque case pour la ville que l'on trace, et le meilleur chemin connu. */
const effort = new Float32Array(S * S), cost = new Float32Array(S * S).fill(Infinity), from = new Int32Array(S * S), wanted = new Uint8Array(S * S);
let touched: number[] = [];

/** Plus courts chemins depuis `starts`, jusqu'à ce que tous les `ends` soient atteints, ou que ce soit trop de peine (file à seaux). Le résultat est dans `cost` et `from`. */
function reachAll(starts: number[], ends: number[], most = Infinity): void {
  for (const c of touched) cost[c] = Infinity;
  touched = [];
  let left = 0;
  for (const c of ends) if (!wanted[c]) (wanted[c] = 1), left++;
  const buckets: number[][] = [starts];
  for (const c of starts) (cost[c] = 0), (from[c] = -1), touched.push(c);
  for (let b = 0; b < buckets.length && left && b < most * 4; b++) {
    const list = buckets[b];
    if (!list) continue;
    for (let q = 0; q < list.length; q++) {
      const c = list[q], here = cost[c];
      if (Math.floor(here * 4) !== b) continue;
      if (wanted[c]) (wanted[c] = 0), left--;
      const i = c % S;
      for (const [dx, dy, l] of STEPS) {
        const n = c + dy * S + dx;
        if (i + dx < 0 || i + dx >= S || n < 0 || n >= S * S) continue;
        const next = here + effort[n] * l;
        if (!(next < cost[n])) continue;
        if (cost[n] === Infinity) touched.push(n);
        cost[n] = next;
        from[n] = c;
        (buckets[Math.floor(next * 4)] ??= []).push(n);
      }
    }
  }
  for (const c of ends) wanted[c] = 0;
}
/** Le chemin trouvé, de `c` jusqu'à son départ (vide : on n'y arrive pas). */
function wayFrom(c: number): number[] {
  const out: number[] = [];
  if (cost[c] < Infinity) for (let k = c; k >= 0; k = from[k]) out.push(k);
  return out;
}

/** La peine à marcher, case par case, une fois pour toutes (NaN : pas encore regardé). */
const lands = new WeakMap<Waterways, Map<string, Float32Array>>();
function landOf(t: TribeView, waters: Waterways): (c: number) => number {
  let all = lands.get(waters);
  if (!all) lands.set(waters, (all = new Map()));
  const key = `${t.campX},${t.campY}`;
  let land = all.get(key);
  if (!land) {
    if (all.size > 40) all.clear();
    all.set(key, (land = new Float32Array(S * S).fill(NaN)));
  }
  const known = land;
  return (c) => {
    if (known[c] === known[c]) return known[c];
    const x = t.campX + cellX(c), y = t.campY + cellY(c), e = 0.12, up = waters.elevationAt(x, y);
    const steep = Math.hypot(waters.elevationAt(x + e, y) - waters.elevationAt(x - e, y), waters.elevationAt(x, y + e) - waters.elevationAt(x, y - e)) / (2 * e);
    return (known[c] = up < 1 || waters.lakeDistance(x, y) < 0.03 ? Infinity : (waters.riverDistance(x, y) < 0.02 ? 7 : 1) + steep / 400);
  };
}

const plans = new WeakMap<Waterways, Map<string, Avenues>>();
/** Un même instantané de la partie sert à beaucoup de dessins : on ne cherche qu'une fois. */
const asked = new WeakMap<TribeView[], Map<number, Avenues>>();
/** Le dernier tracé de chaque ville : on le garde un instant de plus quand plusieurs villes changent à la fois, pour ne pas figer l'image. */
const last = new WeakMap<Waterways, Map<number, Avenues>>();
let rest = 0;

export function avenues(t: TribeView, tribes: TribeView[], monuments: readonly Monument[], waters: Waterways): Avenues {
  if (!t.village || t.population <= 0 || t.id < 0) return NONE;
  let now = asked.get(tribes);
  if (!now) asked.set(tribes, (now = new Map()));
  const old = now.get(t.id);
  if (old) return old;
  let latest = last.get(waters);
  if (!latest) last.set(waters, (latest = new Map()));
  const plan = find(t, tribes, monuments, waters, latest.get(t.id));
  if (!plan) return latest.get(t.id)!;
  now.set(t.id, plan), latest.set(t.id, plan);
  return plan;
}

function find(t: TribeView, tribes: TribeView[], monuments: readonly Monument[], waters: Waterways, old?: Avenues): Avenues | null {
  const W = waters.world.width, near = (x: number, y: number): [number, number] => [x - t.campX - Math.round((x - t.campX) / W) * W, y - t.campY];
  const far = N * G - 0.4, yards: [number, number, number, boolean][] = [];
  for (const m of monuments) {
    const [x, y] = near(m.x, m.y);
    if (Math.abs(x) > far || Math.abs(y) > far || (m.ruin && m.works)) continue;
    yards.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100, yardOf(m), m.tribe === t.id && !m.ruin && m.built > 0.1]);
  }
  if (!yards.some((m) => m[3])) return NONE;
  const R = Math.round(t.reach * 20) / 20, open = t.modern.era >= 11 && t.wall < 0.1;
  const others: [number, number, number][] = [];
  for (const o of tribes) {
    if (o.population <= 0) continue;
    const [x, y] = near(o.campX, o.campY);
    if (o !== t && Math.abs(x) < far && Math.abs(y) < far) others.push([x, y, Math.round(o.reach * 10) / 10 + 0.03]);
  }
  const farms = [...t.farms.map((f): [number, number, number] => [...near(f.x, f.y), farmRadius(f)]), ...t.hamlets.map((h): [number, number, number] => [...near(h.x, h.y), 0.16])];
  const roads = roadsFrom(t, tribes, W).filter(([, use]) => use > 0.15).map(([o]) => o);
  // Les rues d'une ville fermée partent de ses portes.
  const gates = open ? [] : (villagePlan(t, waters).town?.gates ?? []);
  const key = `${gates.map((g) => `${g.x.toFixed(2)},${g.y.toFixed(2)}`).join(';')}/${t.id}/${t.campX},${t.campY}/${R}/${open}/${t.modern.era >= 11}/${yards.map((m) => `${m[0]},${m[1]},${m[3] ? 1 : 0}`).join(';')}/${others.map((o) => `${o[0].toFixed(1)},${o[1].toFixed(1)},${o[2]}`).join(';')}/${farms.map((f) => `${f[0].toFixed(1)},${f[1].toFixed(1)}`).join(';')}/${roads.map((o) => `${o.id}:${o.campX}`).join()}`;
  let known = plans.get(waters);
  if (!known || known.size > 120) plans.set(waters, (known = new Map()));
  let plan = known.get(key);
  if (!plan) {
    const start = performance.now();
    if (old?.lanes.length && start < rest && old.key.includes(`/${t.id}/${t.campX},${t.campY}/`)) return null;
    const paths = roads.map((o) => roadPath(...((t.id < o.id ? [t, o] : [o, t]) as [TribeView, TribeView]), W, waters).map(([x, y]) => near(x, y)));
    known.set(key, (plan = trace(t, key, R, open, gates, yards, others, farms, paths, waters)));
    rest = performance.now() + 12 * (performance.now() - start);
  }
  return plan;
}

function trace(t: TribeView, key: string, R: number, open: boolean, gates: { x: number; y: number }[], yards: [number, number, number, boolean][], others: [number, number, number][], farms: [number, number, number][], roads: [number, number][][], waters: Waterways): Avenues {
  const land = landOf(t, waters), ends = yards.filter((m) => m[3] && Math.hypot(m[0], m[1] / FLAT) >= R + 0.02 && land(cellOf(m[0], m[1])) < Infinity).map(([x, y, r]) => ({ x, y, r, c: cellOf(x, y), way: [] as number[] }));
  // On ne regarde que le pays où il y a quelque chose à desservir.
  const box = ends.reduce((b, e) => [Math.min(b[0], e.x - 0.8), Math.min(b[1], e.y - 0.8), Math.max(b[2], e.x + 0.8), Math.max(b[3], e.y + 0.8)], [-R - 0.7, -R - 0.7, R + 0.7, R + 0.7]);
  effort.fill(Infinity);
  for (let c = 0; c < S * S; c++) {
    const x = cellX(c), y = cellY(c);
    if (x > box[0] && y > box[1] && x < box[2] && y < box[3] && Math.hypot(x, y / FLAT) >= R + 0.03) effort[c] = land(c);
  }
  const disc = (x: number, y: number, r: number, k: number) => {
    const n = Math.ceil(r / G);
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        const c = cellOf(x + i * G, y + j * G);
        if (c >= 0 && Math.hypot(cellX(c) - x, cellY(c) - y) <= r) effort[c] = k < 1 ? Math.min(effort[c], Math.max(k, effort[c] * k)) : effort[c] < Infinity ? Math.max(k, effort[c]) : effort[c];
      }
  };
  for (const path of roads) for (const [x, y] of path) disc(x, y, G / 2, ROAD);
  for (const [x, y, r] of farms) disc(x, y, r, 2.5);
  for (const [x, y, r] of yards) disc(x, y, r, YARD_COST);
  for (const [x, y, r] of others) disc(x, y, r, Infinity);
  const shared = new Set<number>(), share = (c: number) => !shared.has(c) && (shared.add(c), (effort[c] *= SHARED));

  // D'où partent les rues : du boulevard qui a remplacé la muraille, ou de la porte.
  const lanes: Lane[] = [], roots = new Map<number, [number, number]>(), wide = open ? 0.055 : 0.03;
  if (open) {
    let run: Lane = { pts: [], w: [] };
    const done = () => (run.pts.length > 3 && lanes.push(run), (run = { pts: [], w: [] }));
    for (let k = 0; k <= 80; k++) {
      const a = (k / 80) * Math.PI * 2, at = (r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r * FLAT];
      let r = R + 0.075;
      // Le boulevard fait un écart devant une cour qui était là avant lui.
      while (r < R + 0.5 && yards.some(([x, y, q]) => Math.hypot(at(r)[0] - x, at(r)[1] - y) < q * 0.9 + 0.03)) r += 0.03;
      const p = at(r), c = cellOf(...p);
      if (r >= R + 0.5 || c < 0 || land(c) === Infinity || others.some(([x, y, q]) => Math.hypot(p[0] - x, p[1] - y) < q)) {
        done();
        continue;
      }
      run.pts.push(p), run.w.push(wide), roots.set(c, p);
    }
    done();
  }
  for (const g of gates) {
    const k = 1 + 0.09 / Math.max(0.1, Math.hypot(g.x, g.y)), p: [number, number] = [g.x * k, g.y * k], c = cellOf(...p);
    if (c >= 0 && land(c) < Infinity) roots.set(c, p);
  }
  if (!roots.size) roots.set(cellOf(0, (R + 0.08) * FLAT), [0, (R + 0.08) * FLAT]);
  if (!ends.length && !lanes.length) return { ...NONE, key };

  // Deux passes : la seconde fois, on profite des rues que la première a fait paraître.
  const flow = new Map<number, number>();
  for (let pass = 0; pass < 2; pass++) {
    reachAll([...roots.keys()], ends.map((e) => e.c));
    flow.clear();
    for (const e of ends) for (const c of (e.way = wayFrom(e.c))) flow.set(c, (flow.get(c) ?? 0) + 1);
    for (const [c, n] of flow) if (n > 1 || pass) share(c);
  }
  const next = new Map<number, Set<number>>(), join = (a: number, b: number) => ((next.get(a) ?? next.set(a, new Set()).get(a)!).add(b), (next.get(b) ?? next.set(b, new Set()).get(b)!).add(a));
  for (const { way } of ends) for (let k = 1; k < way.length; k++) join(way[k - 1], way[k]);
  // Les traverses, entre voisins qui devraient sinon repasser par le centre.
  ends.forEach((a, i) =>
    ends.forEach((b, j) => {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (j <= i || d > 1.5 || !a.way.length || !b.way.length || ends.some((o) => o !== a && o !== b && Math.hypot(o.x - (a.x + b.x) / 2, o.y - (a.y + b.y) / 2) < d / 2)) return;
      const mine = new Map(a.way.map((c, k) => [c, k])), meet = b.way.findIndex((c) => mine.has(c));
      const [ra, rb] = [a, b].map((e) => roots.get(e.way[e.way.length - 1])!);
      const round = meet >= 0 ? (mine.get(b.way[meet])! + meet) * G : (a.way.length + b.way.length) * G + Math.hypot(ra[0] - rb[0], ra[1] - rb[1]);
      if (round < 1.9 * d + 0.25) return;
      // La cour d'où l'on sort et celle où l'on entre coûtent déjà cher.
      reachAll([a.c], [b.c], YARD_COST * ((a.r + b.r) / G + 2) + (2.2 * d) / G);
      wayFrom(b.c).forEach((c, k, way) => (k && join(way[k - 1], c), share(c), flow.set(c, (flow.get(c) ?? 0) + 1)));
    }),
  );

  // Une rue s'arrête à la grille de la cour, et l'on adoucit tout le réseau d'un coup pour que les rues se rejoignent bien.
  for (const e of ends) for (const c of [...next.keys()]) if (Math.hypot(cellX(c) - e.x, cellY(c) - e.y) < e.r * 0.6) {
    const around = next.get(c)!;
    if (around.size > 2) continue;
    for (const n of around) next.get(n)?.delete(c);
    next.delete(c);
  }
  const pos = new Map<number, [number, number]>([...next.keys()].map((c) => [c, roots.get(c) ?? [cellX(c) + (hash(c, t.id) - 0.5) * 0.02, cellY(c) + (hash(c, t.id + 7) - 0.5) * 0.02]]));
  for (let turn = 0; turn < 4; turn++)
    for (const [c, p] of pos) {
      const around = next.get(c)!;
      if (roots.has(c) || around.size < 2) continue;
      let mx = 0, my = 0;
      for (const n of around) (mx += pos.get(n)![0]), (my += pos.get(n)![1]);
      (p[0] = (p[0] + mx / around.size) / 2), (p[1] = (p[1] + my / around.size) / 2);
    }
  const width = (c: number) => (open ? Math.min(0.08, 0.03 + 0.012 * Math.sqrt(flow.get(c) ?? 1)) : Math.min(0.048, 0.014 + 0.008 * Math.sqrt(flow.get(c) ?? 1)));
  const seen = new Set<number>(), edge = (a: number, b: number) => Math.min(a, b) * S * S + Math.max(a, b);
  const walk = (a: number, b: number) => {
    const run: Lane = { pts: [pos.get(a)!], w: [width(a)] };
    for (;;) {
      seen.add(edge(a, b));
      run.pts.push(pos.get(b)!), run.w.push(width(b));
      const on = next.get(b)!.size === 2 ? [...next.get(b)!].find((c) => c !== a && !seen.has(edge(b, c))) : undefined;
      if (on === undefined) break;
      (a = b), (b = on);
    }
    lanes.push(run);
  };
  for (const [c, around] of next) if (around.size !== 2) for (const n of around) if (!seen.has(edge(c, n))) walk(c, n);
  for (const [c, around] of next) for (const n of around) if (!seen.has(edge(c, n))) walk(c, n);

  const routes = ends.map(({ way }) => measure(way.filter((c) => pos.has(c)).map((c): [number, number] => [pos.get(c)![0] + t.campX, pos.get(c)![1] + t.campY]))).filter((r) => r.len > 0.7);
  return { key, serial: ++count, lanes, ...(t.modern.era >= 11 ? roadside(t, R, lanes, yards, others, farms, roads, land) : { sites: [], trees: [] }), yards: yards.filter((m) => m[3]).map(([x, y, r]) => [x, y, r]), routes: routes.sort((a, b) => b.len - a.len).slice(0, 14) };
}

/** Ce qui pousse le long des rues : des places pour les maisons, et des arbres. */
function roadside(t: TribeView, R: number, lanes: Lane[], yards: [number, number, number, boolean][], others: [number, number, number][], farms: [number, number, number][], roads: [number, number][][], land: (c: number) => number): Pick<Avenues, 'sites' | 'trees'> {
  // Où passent les rues et les routes, pour ne rien poser dessus.
  const tar = new Map<number, [number, number, number][]>(), B = 0.2, slot = (x: number, y: number) => Math.round(x / B) * 4096 + Math.round(y / B);
  const lay = (x: number, y: number, w: number) => (tar.get(slot(x, y)) ?? tar.set(slot(x, y), []).get(slot(x, y))!).push([x, y, w]);
  for (const { pts, w } of lanes) pts.forEach(([x, y], k) => lay(x, y, w[k] / 2));
  for (const path of roads) for (const [x, y] of path) lay(x, y, 0.035);
  const onTar = (x: number, y: number, r: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b, w] of tar.get(slot(x + i * B, y + j * B)) ?? []) if (Math.hypot(a - x, b - y) < w + r) return true;
    return false;
  };
  const free = (x: number, y: number, r: number, yard: number) => {
    const c = cellOf(x, y);
    return c >= 0 && land(c) < 4 && !yards.some(([a, b, q]) => Math.hypot(a - x, b - y) < q * yard + r) && !others.some(([a, b, q]) => Math.hypot(a - x, b - y) < q + r) && !farms.some(([a, b, q]) => Math.hypot(a - x, b - y) < q + r) && !onTar(x, y, r);
  };
  const sites: (Avenues['sites'][number] & { rank: number })[] = [], trees: [number, number][] = [];
  lanes.forEach(({ pts, w }, n) => {
    let house = 0.03, tree = 0.05;
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k], l = Math.hypot(bx - ax, by - ay);
      if (l < 1e-6) continue;
      const ux = (bx - ax) / l, uy = (by - ay) / l, half = w[k] / 2;
      for (; house < l; house += 0.102)
        for (const s of [-1, 1]) {
          const d = half + 0.056 + 0.012 * hash(n * 97 + k, s + 2), x = ax + ux * house - uy * s * d, y = ay + uy * house + ux * s * d;
          if (Math.hypot(x, y / FLAT) < R + 0.05 || !free(x, y, 0.045, 0.92) || sites.some((o) => Math.hypot(o.x - x, o.y - y) < 0.095)) continue;
          sites.push({ x, y, rot: Math.atan2(uy * s, -ux * s) + (hash(n * 31 + k, 5 + s) - 0.5) * 0.12, rank: Math.hypot(x, y) + 0.5 * hash(Math.round(x * 6) * 311 + Math.round(y * 6), t.id) });
        }
      house -= l;
      for (; tree < l; tree += 0.13)
        for (const s of [-1, 1]) {
          const d = half + 0.017, x = ax + ux * tree - uy * s * d, y = ay + uy * tree + ux * s * d;
          if (hash(n * 53 + k, 11 + s) < 0.85 && free(x, y, 0.006, 0.8) && !trees.some((o) => Math.hypot(o[0] - x, o[1] - y) < 0.07)) trees.push([x, y]);
        }
      tree -= l;
    }
  });
  return { sites: sites.sort((a, b) => a.rank - b.rank).slice(0, 260).map(({ x, y, rot }) => ({ x, y, rot })), trees: trees.slice(0, 500) };
}

const lamps = new WeakMap<Avenues, [number, number][]>();
/** Un réverbère de loin en loin, sur le trottoir. */
export function streetLamps(plan: Avenues): [number, number][] {
  let out = lamps.get(plan);
  if (out) return out;
  out = [];
  for (const { pts, w } of plan.lanes)
    for (let k = 1; k < pts.length; k++) {
      const [x, y] = pts[k], dx = x - pts[k - 1][0], dy = y - pts[k - 1][1], l = Math.hypot(dx, dy) || 1, side = k % 2 ? 1 : -1, p: [number, number] = [x - (dy / l) * side * (w[k] / 2 + 0.01), y + (dx / l) * side * (w[k] / 2 + 0.01)];
      if (out.every((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) > 0.27)) out.push(p);
    }
  lamps.set(plan, out);
  return out;
}
