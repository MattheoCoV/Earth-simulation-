import type { TribeView } from '../agents/people';
import { iconPath } from '../ui/icons';
import type { Camera } from './camera';
import type { Project } from './politics';

/** Au-dessus de ce zoom, on regarde les gens : les flèches s'effacent. */
const NEAR = 130;
const badges = new Map<string, Path2D>();

export interface Plan { from: TribeView; to: TribeView; ready: number; war: boolean; crown: boolean }
/** Ce qui se voit depuis la carte : une ville qui se prépare depuis un moment, ou qui s'est levée. */
export const plansOf = (tribes: TribeView[]): Plan[] =>
  tribes.flatMap((t) => (t.design && t.population > 0 && tribes[t.design.of]?.population > 0 && (t.design.war || t.design.ready > 0.15) ? [{ from: t, to: tribes[t.design.of], ready: t.design.ready, war: t.design.war, crown: t.design.kind === 'couronne' }] : []));

/**
 * Les visées sur la carte : une grande flèche de la couleur de celle qui regarde, vers celle qu'elle regarde.
 * À peine un trait au début ; pleine le jour où l'on s'est levé.
 */
export function drawDesigns(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, tribes: TribeView[], W: number): void {
  const z = cam.zoom, fade = Math.max(0, Math.min(1, (NEAR - z) / 30));
  if (!fade) return;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const { from, to, ready, war, crown } of plansOf(tribes)) {
    const ax = from.campX - Math.round((from.campX - cam.cx) / W) * W, dx = to.campX - from.campX, pa = project(ax, from.campY), pb = project(ax + dx - Math.round(dx / W) * W, to.campY);
    if (!pa || !pb) continue;
    const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), gap = Math.min(len / 4, Math.max(12, z * 1.3));
    if (len < 46) continue;
    const ux = (pb[0] - pa[0]) / len, uy = (pb[1] - pa[1]) / len, bend = Math.min(60, len * 0.2);
    // Une courbe, pour laisser voir la route et les autres liens. `at(k)` : le point et sa normale, de 0 à 1.
    const P = [pa[0] + ux * gap, pa[1] + uy * gap], Q = [pb[0] - ux * gap, pb[1] - uy * gap], M = [(P[0] + Q[0]) / 2 + uy * bend, (P[1] + Q[1]) / 2 - ux * bend];
    const at = (k: number) => {
      const a = (1 - k) ** 2, b = 2 * k * (1 - k), c = k * k, vx = 2 * (1 - k) * (M[0] - P[0]) + 2 * k * (Q[0] - M[0]), vy = 2 * (1 - k) * (M[1] - P[1]) + 2 * k * (Q[1] - M[1]), l = Math.hypot(vx, vy) || 1;
      return [a * P[0] + b * M[0] + c * Q[0], a * P[1] + b * M[1] + c * Q[1], -vy / l, vx / l];
    };
    const end = war ? 1 : 0.35 + 0.6 * ready, thick = Math.min(13, 4.5 + len / 38) * (war ? 1 : 0.85), neck = Math.max(0.1, end - (2.6 * thick) / len), left: [number, number][] = [], right: [number, number][] = [];
    for (let k = 0; k <= 12; k++) {
      const [x, y, nx, ny] = at((neck * k) / 12), h = thick * (0.25 + 0.4 * (k / 12));
      left.push([x + nx * h, y + ny * h]);
      right.unshift([x - nx * h, y - ny * h]);
    }
    const [nx0, ny0, nx, ny] = at(neck), [tx, ty] = at(end), h = thick * 1.35;
    ctx.beginPath();
    for (const [x, y] of [...left, [nx0 + nx * h, ny0 + ny * h], [tx, ty], [nx0 - nx * h, ny0 - ny * h], ...right] as [number, number][]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = `rgba(${from.color.join()},${fade * (war ? 0.92 : 0.3 + 0.4 * ready)})`;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = `rgba(20,17,13,${fade * (war ? 0.85 : 0.6)})`;
    ctx.stroke();
    if (len < 90) continue;
    const [mx, my] = at(end * 0.45), name = crown ? 'crown' : 'swords';
    if (!badges.has(name)) badges.set(name, iconPath(name));
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.arc(mx, my, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#1b1712';
    ctx.fill();
    ctx.strokeStyle = `rgb(${from.color.join()})`;
    ctx.stroke();
    ctx.save();
    ctx.translate(mx - 7, my - 7);
    ctx.scale(14 / 24, 14 / 24);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#f1e6d2';
    ctx.stroke(badges.get(name)!);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
