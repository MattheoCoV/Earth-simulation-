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

const BADGE: Partial<Record<Status, string>> = { 'en guerre': 'swords', alliée: 'handshake' };
const badgePaths = new Map<string, Path2D>();

/**
 * Les liens entre tribus, de camp à camp : un trait plein vert pour une alliance,
 * des tirets rouge brique pour une guerre. Sur la carte diplomatique, on ajoute les liens plus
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
    const color = STATUS_COLOR[status].join(',');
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

const strengthOf = (s: Status) => (s === 'en guerre' ? 2 : s === 'alliée' ? 1 : 0);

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
