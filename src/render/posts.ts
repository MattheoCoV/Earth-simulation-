import type { PeopleView, TribeView } from '../agents/people';
import { RANKS } from '../borders/ranks';
import type { PostView } from '../borders/view';
import { hash } from '../core/hash';
import type { Waterways } from '../world/waterways';
import type { Kind } from './buildings';
import type { Camera } from './camera';
import { settle, type Box } from './labels';
import type { Project } from './politics';
import type { PostForm } from './post-shapes';

/**
 * Les tours des frontières : ce que l'on y a bâti (le même dessin à plat et en relief), et leur signe sur la carte.
 * Vue de loin, une tour est un petit écusson aux couleurs de sa ville ; quand son feu brûle, on ne voit plus que lui.
 */
export const FORM_OF: PostForm[] = ['posteguet', 'postetour', 'posteredoute', 'postefort', 'posteradar'];
/** Largeur d'une maison dans le dessin, et rayon de la terre battue, en cases. */
export const POST_SIZE = [0.15, 0.19, 0.24, 0.26, 0.25];
export const POST_YARD = [0.13, 0.17, 0.27, 0.27, 0.26];
export const DISH_SIZE = 1.35;

/** La porte regarde chez soi : ce qui vient d'ailleurs ne doit pas la trouver. */
export function postTurn(o: Pick<PostView, 'x' | 'y' | 'rank'>, t: Pick<TribeView, 'campX' | 'campY'>, W: number): number {
  const dx = t.campX - o.x - Math.round((t.campX - o.x) / W) * W;
  return Math.atan2(dx, t.campY - o.y);
}
/** L'antenne fait un tour en neuf secondes. */
export const dishTurn = (o: Pick<PostView, 'id' | 'awake'>, time: number) => (o.awake ? time / 1430 + o.id : o.id * 1.7);

const known = new Map<string, { kind: Kind; x: number; y: number; size: number; rot: number }[]>();
/** Ce qu'il y a autour : l'abri de ceux qui dorment pendant que les autres veillent. Rien dans l'eau. */
export function postHuts(o: Pick<PostView, 'id' | 'x' | 'y' | 'rank' | 'ruin' | 'built'>, turn: number, waters: Waterways): { kind: Kind; x: number; y: number; size: number; rot: number }[] {
  if (o.ruin >= 0 || o.built < 0.3 || o.rank > 1) return [];
  const key = `${o.id},${o.x.toFixed(2)},${o.y.toFixed(2)},${o.rank},${turn.toFixed(1)}`, had = known.get(key);
  if (had) return had;
  const out: { kind: Kind; x: number; y: number; size: number; rot: number }[] = [];
  for (const a of [1.25, -1.25, 1.9, -1.9, 0.75]) {
    const r = o.rank ? 0.19 : 0.155, x = Math.sin(turn + a) * r, y = Math.cos(turn + a) * r;
    if (waters.afloat(o.x + x, o.y + y, 0.05)) continue;
    out.push({ kind: o.rank ? 'village' : 'camp', x, y, size: o.rank ? 0.085 : 0.075, rot: turn + (hash(o.id, 6) - 0.5) });
    if (out.length > o.rank) break;
  }
  if (known.size > 200) known.clear();
  known.set(key, out);
  return out;
}

/** Là où l'on ne laboure pas : au pied des tours, et autour des mines. */
export const bareGround = (v: Pick<PeopleView, 'posts' | 'lodes'>): { x: number; y: number; r: number }[] => [...v.posts.map((o) => ({ x: o.x, y: o.y, r: POST_YARD[o.rank] + 0.04 })), ...v.lodes.veins.filter((o) => o.owner >= 0).map((o) => ({ x: o.x, y: o.y, r: 0.3 }))];

/** La terre battue, sous la tour (vue à plat). */
export function drawYard(ctx: CanvasRenderingContext2D, o: PostView, x: number, y: number, z: number): void {
  const r = POST_YARD[o.rank] * z;
  ctx.fillStyle = o.ruin >= 0 ? `rgba(126,122,84,${Math.max(0.12, 0.5 - o.ruin * 0.02)})` : 'rgba(160,134,96,0.7)';
  ctx.beginPath();
  for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2, q = r * (0.86 + 0.2 * hash(o.id, 20 + k)); ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.78); }
  ctx.fill();
}
/** Les pierres tombées, quand plus personne ne les remet. */
export const rubble = (o: Pick<PostView, 'id' | 'rank'>): [number, number, number][] =>
  Array.from({ length: o.rank === 0 ? 3 : 9 }, (_, k) => { const a = hash(o.id, 60 + k) * Math.PI * 2, r = POST_SIZE[o.rank] * (0.45 + 0.35 * hash(o.id, 80 + k)); return [Math.cos(a) * r, Math.sin(a) * r * 0.8, 0.008 + 0.012 * hash(o.id, 99 + k)]; });

/** La fumée du feu d'alarme, toute droite : c'est fait pour être vu de loin. */
export function drawSignal(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, time: number, k: number): void {
  for (let n = 0; n < 9; n++) {
    const u = ((time / 5200 + n / 9) % 1 + 1) % 1, r = (0.022 + 0.07 * u) * z, g = Math.round(70 + 90 * u);
    ctx.fillStyle = `rgba(${g},${g},${g - 4},${0.5 * (1 - u) * k})`;
    ctx.beginPath();
    ctx.arc(x + (0.05 * u + 0.02 * Math.sin(time / 900 + n * 2)) * z, y - 0.62 * u * z, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- Les signes, par-dessus la carte ---

const FROM = 13, CLOSE = 105;
const wrapTo = (x: number, cx: number, W: number) => x - Math.round((x - cx) / W) * W;
/** Une tour et ses trois créneaux, dans un carré de 16 centré sur 0. */
const SIGN = 'M-4 6-3-1H-4.500V-5.500H-2.500V-3.800H-1V-5.500H1V-3.800H2.500V-5.500H4.500V-1H3L4 6H1.200V2.600Q0 1.2-1.2 2.600V6z';
/** Une antenne, une fois que les murs ne servent plus à rien. */
const DISH = 'M-5-3Q-4.5 3 2.5 3.500L-.500 0 3-3.5 2-4.5-1.5-1zM-1 3 -3 6.500H4L1.5 3.300z';
let paths: Path2D[] | null = null;
const signPath = (rank: number) => (paths ??= [new Path2D(SIGN), new Path2D(DISH)])[rank === 4 ? 1 : 0];
const dark = ([r, g, b]: number[]) => 0.3 * r + 0.59 * g + 0.11 * b < 135;

/** Le même signe, pour les fiches. */
export const postSign = (rank: number, color: number[], size = 20): string =>
  `<svg class="vein-sign" width="${size}" height="${size}" viewBox="-10 -10 20 20" aria-hidden="true"><path d="M-8-8.500H8V1Q8 6.5 0 9.5-8 6.5-8 1z" fill="rgb(${color.join(',')})" stroke="rgba(20,17,13,.7)"/><path d="${rank === 4 ? DISH : SIGN}" fill="${dark(color) ? '#f4ead6' : '#1d1914'}" transform="translate(0 -1) scale(.82)"/></svg>`;

const signSize = (zoom: number, themed: boolean) => (themed ? Math.max(6, Math.min(9, 4.5 + zoom * 0.2)) : Math.max(6, Math.min(9.5, 5 + zoom * 0.06)));
/** Dans le paysage, le bâtiment suffit quand on est tout près ; une ruine ne se montre pas de loin. */
const shown = (o: PostView, zoom: number, themed: boolean) => o.ruin < 0 && (themed ? zoom >= 6 : zoom >= FROM && (zoom < CLOSE || o.lit > 0));

export function drawPosts(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, W: number, v: PeopleView, time: number, themed: boolean, focus = -1, taken: Box[] = []): void {
  const z = cam.zoom, r = signSize(z, themed);
  if (z < 6) return;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const o of v.posts) {
    if (!shown(o, z, themed)) continue;
    const q = project(wrapTo(o.x, cam.cx, W), o.y), t = v.tribes[o.tribe];
    if (!q || !t || q[0] < -30 || q[1] < -30 || q[0] > cam.viewW + 30 || q[1] > cam.viewH + 30) continue;
    const [x, y] = q, cy = y - (themed || z < 50 ? 0 : 0.34 * z), mine = focus < 0 || focus === o.tribe;
    ctx.globalAlpha = (mine ? 1 : 0.4) * (o.awake || o.built < 1 ? 1 : 0.6);
    // Ce que l'on voit de là-haut, quand on regarde une seule tribu.
    if (themed && focus === o.tribe && z >= 9) {
      ctx.setLineDash([4, 5]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = `rgba(${t.color.join(',')},0.75)`;
      ctx.beginPath();
      ctx.arc(x, y, RANKS[o.rank].sight * z, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (o.lit > 0) {
      const beat = 0.5 + 0.5 * Math.sin(time / 170 + o.id), g = ctx.createRadialGradient(x, cy - r, 0, x, cy - r, r * (3.2 + beat));
      g.addColorStop(0, 'rgba(255,214,120,0.95)');
      g.addColorStop(0.35, 'rgba(255,130,40,0.6)');
      g.addColorStop(1, 'rgba(220,60,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 4.2 * r, cy - 5.2 * r, 8.4 * r, 8.4 * r);
    }
    ctx.save();
    ctx.translate(x, cy);
    ctx.scale(r / 8, r / 8);
    ctx.fillStyle = `rgb(${t.color.join(',')})`;
    ctx.strokeStyle = o.lit > 0 ? '#ffb347' : 'rgba(20,17,13,0.9)';
    ctx.lineWidth = o.lit > 0 ? 2.6 : 2;
    ctx.beginPath();
    ctx.moveTo(-8, -8.5);
    ctx.lineTo(8, -8.5);
    ctx.lineTo(8, 1);
    ctx.quadraticCurveTo(8, 6.5, 0, 9.5);
    ctx.quadraticCurveTo(-8, 6.5, -8, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = dark(t.color) ? '#f4ead6' : '#1d1914';
    ctx.scale(0.82, 0.82);
    ctx.translate(0, -1.2);
    ctx.fill(signPath(o.rank));
    ctx.restore();
    if (!themed && z < 34 && o.lit <= 0) continue;
    if (themed && z < 16) continue;
    ctx.font = "600 11px 'Familjen Grotesk', system-ui, sans-serif";
    const text = o.name.charAt(0).toUpperCase() + o.name.slice(1), w = ctx.measureText(text).width + 6;
    if (!settle(taken, x - w / 2, cy + r + 4, w, 14)) continue;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20,17,13,0.85)';
    ctx.strokeText(text, x, cy + r + 4);
    ctx.fillStyle = '#f0e4cc';
    ctx.fillText(text, x, cy + r + 4);
  }
  ctx.restore();
}

/** La tour que l'on touche (son signe, ou elle-même quand on est près), ou -1. */
export function postAt(project: Project, cam: Camera, W: number, v: PeopleView, themed: boolean, sx: number, sy: number): number {
  let best = -1, near = 1e9;
  for (const o of v.posts) {
    const q = project(wrapTo(o.x, cam.cx, W), o.y), close = !themed && cam.zoom >= 50;
    if (!q || (!close && !shown(o, cam.zoom, themed))) continue;
    const up = close ? 0.12 * cam.zoom : 0, reach = close ? Math.max(18, 0.15 * cam.zoom) : 18, d = Math.min(Math.hypot(q[0] - sx, q[1] - up - sy), shown(o, cam.zoom, themed) && close ? Math.hypot(q[0] - sx, q[1] - 0.34 * cam.zoom - sy) : 1e9);
    if (d < Math.min(near, reach)) (near = d), (best = o.id);
  }
  return best;
}
