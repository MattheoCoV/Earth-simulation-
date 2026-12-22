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
      ctx.beginPath();
      path.forEach(([x, y], k) => (k ? ctx.lineTo(x * z + ox, y * z + oy) : ctx.moveTo(x * z + ox, y * z + oy)));
      ctx.strokeStyle = `rgba(176,146,106,${0.25 + 0.6 * state})`;
      ctx.lineWidth = Math.max(1, z * roadWidth(state));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Largeur d'un chemin, en cases. */
export const roadWidth = (state: number) => 0.012 + 0.03 * state;

/** Le tracé d'un chemin, d'une porte à l'autre, en cases. Le même en 2D et en relief. */
export function roadPath(A: TribeView, B: TribeView, W: number): [number, number][] {
  let dx = B.campX - A.campX;
  dx -= Math.round(dx / W) * W;
  const dy = B.campY - A.campY;
  const len = Math.hypot(dx, dy);
  const n = Math.max(2, Math.ceil(len * 12));
  // On s'arrête devant le rempart, pas au milieu du village.
  const edge = Math.min(0.3, 0.45 / Math.max(0.01, len));
  const out: [number, number][] = [];
  for (let k = 0; k <= n; k++) {
    const f = edge + (1 - 2 * edge) * (k / n);
    const sway = Math.sin(Math.PI * (k / n)) * (0.12 * Math.sin(f * len * 2.1 + A.id) + 0.06 * Math.sin(f * len * 5.3 + B.id));
    out.push([A.campX + dx * f - (dy / len) * sway, A.campY + dy * f + (dx / len) * sway]);
  }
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
