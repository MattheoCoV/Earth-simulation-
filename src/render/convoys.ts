import type { TribeView } from '../agents/people';
import type { ConvoyView } from '../society/daughters';
import type { CampThing } from './armies';
import type { Camera } from './camera';
import { PACK, type Pack } from './market';
import type { Project } from './politics';
import type { Ship } from './ships';

/** Un jour à pied, un jour en mer, en cases par heure de jeu (voir society/daughters.ts). */
const WALK = 0.8 / 14, SAIL = 1.3 / 24;

/** Où est le convoi maintenant (le dernier instantané a un peu d'avance ou de retard sur l'image). */
const nowAt = (c: ConvoyView, lag: number): [number, number] => {
  const d = c.camp ? 0 : Math.max(-3, Math.min(3, lag)) * (c.sea ? SAIL : WALK);
  return [c.x + c.dx * d, c.y + c.dy * d];
};

/** Leurs bœufs et leurs charrettes : en file sur la route, en rond autour du feu la nuit. */
export function convoyPacks(convoys: readonly ConvoyView[], tribes: readonly TribeView[], lag: number): Pack[] {
  const out: Pack[] = [];
  for (const c of convoys) {
    if (c.sea) continue;
    const [x, y] = nowAt(c, lag), n = c.carts.length, color = tribes[c.tribe].color, ran = c.camp ? 0 : Math.max(-3, Math.min(3, lag)) * WALK;
    c.carts.forEach(([ax, ay, dx, dy], k) => {
      if (c.camp) {
        const a = (k / n) * Math.PI * 2 + c.id, r = 0.1 + 0.021 * Math.sqrt(c.folk);
        return void out.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.8, dx: -Math.sin(a), dy: Math.cos(a), color, what: 'charrette', gone: 0 });
      }
      // (Les roues tournent du chemin que l'on a fait.)
      const at = (back: number, what: Pack['what']) => out.push({ x: ax + dx * (ran - back), y: ay + dy * (ran - back), dx, dy, color, what, gone: (ax + dx * ran) * dx + (ay + dy * ran) * dy });
      at(0, 'boeuf');
      at(PACK * 1.1, 'charrette');
    });
  }
  return out;
}

/** Le feu autour duquel ils dorment, avec les braises de chez eux. */
export const convoyFires = (convoys: readonly ConvoyView[]): CampThing[] =>
  convoys.filter((c) => c.camp && !c.sea).map((c) => ({ kind: 'feu', x: c.x, y: c.y, angle: 0, seed: c.id, tribe: c.tribe }));

/** Ceux qui ont pris la mer : un ou deux navires. */
export function convoyShips(convoys: readonly ConvoyView[], tribes: readonly TribeView[], time: number, lag: number): Ship[] {
  const out: Ship[] = [];
  for (const c of convoys) {
    if (!c.sea) continue;
    const t = tribes[c.tribe], [x, y] = nowAt(c, lag), n = c.folk > 30 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const back = -0.4 * k, side = 0.14 * k;
      out.push({ x: x + c.dx * back - c.dy * side, y: y + c.dy * back + c.dx * side, dx: c.dx, dy: c.dy, color: t.color, sail: t.sea.sail ? 'hissée' : '', roll: Math.sin(time * 0.8 + k * 2.1 + c.id), rig: t.sea.caravel ? 'caravelle' : undefined });
    }
  }
  return out;
}

/** De loin : le chemin qu'il reste, une charrette ou une voile, qui les mène, et un piquet là où l'on va. */
export function drawConvoys(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, convoys: readonly ConvoyView[], tribes: readonly TribeView[], W: number, lag: number): void {
  const z = cam.zoom;
  if (z >= 90) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const c of convoys) {
    const [cx, cy] = nowAt(c, lag), off = -Math.round((cx - cam.cx) / W) * W, color = `rgb(${tribes[c.tribe].color.join(',')})`, at = project(cx + off, cy);
    // Ce qu'il reste de chemin.
    ctx.beginPath();
    let pen = !!at;
    if (at) ctx.moveTo(at[0], at[1]);
    for (let k = 0; k < c.way.length; k += 2) {
      const q = project(c.way[k] + off, c.way[k + 1]);
      if (!q) pen = false;
      else if (pen) ctx.lineTo(q[0], q[1]);
      else ctx.moveTo(q[0], q[1]), (pen = true);
    }
    ctx.setLineDash([2, 6]);
    for (const [w, s] of [[4, 'rgba(20,17,13,0.45)'], [2, 'rgba(250,240,214,0.85)']] as const) (ctx.lineWidth = w), (ctx.strokeStyle = s), ctx.stroke();
    ctx.setLineDash([]);
    const end = project(c.way[c.way.length - 2] + off, c.way[c.way.length - 1]);
    if (end && c.goal === 'fonder') stake(ctx, end[0], end[1], color);
    if (!at || at[0] < -60 || at[1] < -40 || at[0] > cam.viewW + 60 || at[1] > cam.viewH + 40) continue;
    const s = c.goal === 'fonder' ? 11 : 8;
    if (z < 40) (c.sea ? sailing : wagon)(ctx, at[0], at[1], s, color, c.dx < 0 ? -1 : 1);
    if (z > 8 && c.goal === 'fonder') {
      const text = `${c.name} et ${c.folk - 1} autres, encore ${c.days} jour${c.days > 1 ? 's' : ''}`, y = at[1] + (z < 40 ? s + 9 : 0.22 * z + 12);
      ctx.font = '600 12px "Familjen Grotesk", system-ui, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(20,17,13,0.7)';
      ctx.strokeText(text, at[0], y);
      ctx.fillStyle = 'rgb(246,238,220)';
      ctx.fillText(text, at[0], y);
    }
  }
  ctx.restore();
}

const INK = 'rgb(38,30,22)', CREAM = 'rgb(248,238,212)';
/** Une charrette bâchée, vue de côté. */
function wagon(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, side: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side, 1);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  ctx.quadraticCurveTo(-s * 1.05, -s * 1.15, 0, -s * 1.1);
  ctx.quadraticCurveTo(s * 1.05, -s * 1.15, s, 0);
  ctx.closePath();
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.rect(-s * 1.1, -s * 0.12, s * 2.2, s * 0.42);
  ctx.fill();
  ctx.stroke();
  for (const w of [-0.6, 0.6]) {
    ctx.beginPath();
    ctx.arc(s * w, s * 0.42, s * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = 'rgb(150,108,66)';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
/** Une coque et une voile carrée. */
function sailing(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, side: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side, 1);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.moveTo(-s * 0.55, -s * 1.3);
  ctx.quadraticCurveTo(s * 0.9, -s * 1.1, s * 0.6, -s * 0.2);
  ctx.lineTo(-s * 0.45, -s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-s, -s * 0.1);
  ctx.lineTo(s * 1.1, -s * 0.1);
  ctx.quadraticCurveTo(s * 0.7, s * 0.5, 0, s * 0.5);
  ctx.quadraticCurveTo(-s * 0.8, s * 0.5, -s, -s * 0.1);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
/** Un piquet et son bout de tissu : ici, un jour. */
function stake(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = 'rgba(20,17,13,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, 6, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 18);
  ctx.lineTo(x + 12, y - 14.5);
  ctx.lineTo(x, y - 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 19);
  ctx.stroke();
}
