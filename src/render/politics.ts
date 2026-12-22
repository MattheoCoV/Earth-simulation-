import type { TribeView } from '../agents/people';
import type { Camera } from './camera';
import { iconPath } from '../ui/icons';
import { STATUS_COLOR, tiePairs, type MapMode, type Status } from './mapModes';

/** Une catastrophe en cours, telle que l'affichage la reçoit. */
export interface AnomalyView {
  kind: 'secheresse' | 'froid';
  x: number;
  y: number;
  radius: number;
  /** Force au centre en ce moment, 0..1. */
  s: number;
}

/** Abscisse à l'écran la plus proche du centre de la vue (la planète fait le tour). */
function screenX(cam: Camera, wx: number, W: number): number {
  let dx = wx - cam.cx;
  dx -= Math.round(dx / W) * W;
  return cam.viewW / 2 + dx * cam.zoom;
}

/** Où tombe un point de la planète à l'écran (null : hors de vue, derrière la caméra). */
export type Project = (x: number, y: number) => [number, number] | null;

/** La projection de la carte 2D, sans repli est-ouest (voir drawTies). */
export const flat = (cam: Camera): Project => (x, y) => [cam.viewW / 2 + (x - cam.cx) * cam.zoom, cam.viewH / 2 + (y - cam.cy) * cam.zoom];

const BADGE: Partial<Record<Status, string>> = { 'en guerre': 'swords', alliée: 'handshake', liguée: 'handshake' };
const badgePaths = new Map<string, Path2D>();

/**
 * Les liens entre tribus, de camp à camp : un trait plein vert pour une alliance,
 * des tirets rouge brique pour une guerre, une flèche dorée d'une vassale vers sa suzeraine. Sur la carte diplomatique, on ajoute les liens plus
 * faibles, une icône au milieu du trait, et seuls restent ceux de la tribu choisie (focus).
 */
export function drawTies(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, tribes: TribeView[], W: number, mode: MapMode = 'normal', focus = -1): void {
  const z = cam.zoom;
  const diplomacy = mode === 'diplomatie';
  const alpha = z > 60 ? 0.35 : 0.9;
  const badges: [number, number, Status][] = [];
  ctx.save();
  ctx.lineCap = 'round';
  // Les liens forts par-dessus les faibles.
  const pairs = tiePairs(tribes, diplomacy, focus).sort((p, q) => strengthOf(p.status) - strengthOf(q.status));
  for (const { a: A, b: B, status } of pairs) {
    let ax = A.campX - cam.cx;
    ax = cam.cx + ax - Math.round(ax / W) * W;
    let dx = B.campX - A.campX;
    dx -= Math.round(dx / W) * W;
    const pa = project(ax, A.campY), pb = project(ax + dx, B.campY);
    if (!pa || !pb) continue;
    // On s'arrête un peu avant les camps pour ne pas les cacher.
    const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    const gap = Math.min(len / 3, Math.max(10, z * 1.2));
    if (len < 2 * gap + 4) continue;
    const ux = (pb[0] - pa[0]) / len, uy = (pb[1] - pa[1]) / len;
    const strong = strengthOf(status) > 0;
    const w = strong ? (diplomacy ? 3 : 2) : 1.5;
    const al = strong ? alpha : alpha * (focus >= 0 ? 0.9 : 0.55);
    const color = STATUS_COLOR[status === 'vassale' ? 'suzeraine' : status].join(',');
    ctx.setLineDash(status === 'en guerre' ? [7, 6] : status === 'méfiante' ? [2, 6] : []);
    ctx.lineWidth = w + 2;
    ctx.strokeStyle = `rgba(20,17,13,${al * 0.5})`;
    ctx.beginPath();
    ctx.moveTo(pa[0] + ux * gap, pa[1] + uy * gap);
    ctx.lineTo(pb[0] - ux * gap, pb[1] - uy * gap);
    ctx.stroke();
    ctx.lineWidth = w;
    ctx.strokeStyle = `rgba(${color},${al})`;
    ctx.stroke();
    if (status === 'vassale' || status === 'suzeraine') {
      // Une flèche vers celle qui reçoit le tribut.
      const [ex, ey, vx, vy] = status === 'suzeraine' ? [pb[0] - ux * gap, pb[1] - uy * gap, ux, uy] : [pa[0] + ux * gap, pa[1] + uy * gap, -ux, -uy];
      const r = w * 2.6;
      ctx.fillStyle = `rgba(${color},${al})`;
      ctx.beginPath();
      ctx.moveTo(ex + vx * r, ey + vy * r);
      ctx.lineTo(ex - vx * r - vy * r, ey - vy * r + vx * r);
      ctx.lineTo(ex - vx * r + vy * r, ey - vy * r - vx * r);
      ctx.fill();
    }
    if (diplomacy && BADGE[status] && len > 70) badges.push([(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, status]);
  }
  ctx.setLineDash([]);
  for (const [x, y, status] of badges) {
    const name = BADGE[status]!;
    if (!badgePaths.has(name)) badgePaths.set(name, iconPath(name));
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#1b1712';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = `rgb(${STATUS_COLOR[status].join(',')})`;
    ctx.stroke();
    ctx.save();
    ctx.translate(x - 7, y - 7);
    ctx.scale(14 / 24, 14 / 24);
    ctx.lineWidth = 2.2;
    ctx.stroke(badgePaths.get(name)!);
    ctx.restore();
  }
  ctx.restore();
}

/** Les chemins entre villages : une ligne de terre battue qui ondule un peu, plus large quand c'est une route. */
export function drawRoads(ctx: CanvasRenderingContext2D, cam: Camera, tribes: TribeView[], W: number): void {
  const z = cam.zoom;
  if (z < 6) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const A of tribes) {
    if (!A.population) continue;
    for (const [id, state] of A.realm.roads) {
      const B = tribes[id];
      if (!B?.population) continue;
      const path = roadPath(A, B, W);
      const ox = screenX(cam, A.campX, W) - A.campX * z, oy = cam.viewH / 2 - cam.cy * z;
      const wide = roadWidths(A, B, state, path.length);
      // Un ruban, dont la largeur change en route.
      ctx.fillStyle = `rgba(176,146,106,${0.25 + 0.6 * state})`;
      ctx.beginPath();
      const sides = path.map(([x, y], k) => {
        const [ax, ay] = path[Math.max(0, k - 1)], [bx, by] = path[Math.min(path.length - 1, k + 1)];
        const l = Math.hypot(bx - ax, by - ay) || 1, h = Math.max(0.5, (z * wide[k]) / 2);
        return [x * z + ox, y * z + oy, (-(by - ay) / l) * h, ((bx - ax) / l) * h];
      });
      sides.forEach(([x, y, nx, ny], k) => (k ? ctx.lineTo(x + nx, y + ny) : ctx.moveTo(x + nx, y + ny)));
      for (let k = sides.length - 1; k >= 0; k--) ctx.lineTo(sides[k][0] - sides[k][2], sides[k][1] - sides[k][3]);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Largeur d'un chemin en chacun de ses points, en cases : un sentier entre deux hameaux, une grande route entre deux cités.
 * Il est plus large aux abords de chaque village, d'autant plus qu'il y a du monde, et se resserre en pleine nature.
 */
export function roadWidths(A: TribeView, B: TribeView, state: number, n: number): number[] {
  const base = 0.01 + 0.026 * state;
  const crowd = (t: TribeView) => Math.min(2.2, 0.5 + Math.sqrt(t.population) / 11);
  const a = crowd(A), b = crowd(B), middle = Math.min(a, b) * 0.75;
  return Array.from({ length: n }, (_, k) => {
    const f = k / Math.max(1, n - 1), near = Math.abs(2 * f - 1) ** 3;
    return base * (middle + ((f < 0.5 ? a : b) - middle) * near) * (1 + 0.16 * Math.sin(k * 0.9 + A.id) * Math.sin(k * 0.37 + B.id));
  });
}

/** De la porte d'un village (au sud) jusqu'au départ vers `toward`, en longeant le rempart du côté le plus court. */
function leave(t: TribeView, toward: number, len: number): [number, number][] {
  const r = Math.min(t.reach + 0.06, len * 0.4);
  const at = (a: number): [number, number] => [t.campX + Math.cos(a) * r, t.campY + Math.sin(a) * r * 0.9];
  let turn = toward - Math.PI / 2;
  turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
  const n = Math.ceil(Math.abs(turn) / 0.2), out: [number, number][] = [[t.campX, t.campY + Math.min(t.reach * 0.86, r * 0.8)]];
  for (let k = 0; k <= n; k++) out.push(at(Math.PI / 2 + (turn * k) / Math.max(1, n)));
  return out;
}

/** Le tracé d'un chemin, d'une porte à l'autre, en cases. Le même en 2D et en relief. */
export function roadPath(A: TribeView, B: TribeView, W: number): [number, number][] {
  let dx = B.campX - A.campX;
  dx -= Math.round(dx / W) * W;
  const dy = B.campY - A.campY;
  const len = Math.max(0.01, Math.hypot(dx, dy));
  const n = Math.max(2, Math.ceil(len * 12));
  const toward = Math.atan2(dy, dx);
  const start = leave(A, toward, len), end = leave({ ...B, campX: A.campX + dx }, toward + Math.PI, len).reverse();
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
const strengthOf = (s: Status) => (s === 'en guerre' ? 3 : s === 'vassale' || s === 'suzeraine' ? 2 : s === 'alliée' || s === 'liguée' ? 1 : 0);

/**
 * Les régions frappées par une sécheresse (ocre) ou un grand froid (bleu pâle) : un voile doux
 * et un nom, visibles quand on regarde de loin.
 */
export function drawAnomalies(ctx: CanvasRenderingContext2D, cam: Camera, list: AnomalyView[], W: number): void {
  const z = cam.zoom;
  if (z > 40 || !list.length) return;
  const fade = z < 20 ? 1 : (40 - z) / 20;
  ctx.save();
  for (const a of list) {
    if (a.s < 0.1) continue;
    const x = screenX(cam, a.x + 0.5, W);
    const y = cam.viewH / 2 + (a.y + 0.5 - cam.cy) * z;
    const r = a.radius * z;
    if (x + r < 0 || x - r > cam.viewW || y + r < 0 || y - r > cam.viewH) continue;
    const c = a.kind === 'secheresse' ? '214,160,80' : '190,215,240';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c},${0.5 * a.s * fade})`);
    g.addColorStop(0.7, `rgba(${c},${0.3 * a.s * fade})`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (r > 50) {
      ctx.font = '600 13px "Familjen Grotesk", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = a.kind === 'secheresse' ? 'Sécheresse' : 'Grand froid';
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(20,17,13,${0.6 * fade})`;
      ctx.strokeText(label, x, y);
      ctx.fillStyle = `rgba(${c},${0.95 * fade})`;
      ctx.fillText(label, x, y);
    }
  }
  ctx.restore();
}
