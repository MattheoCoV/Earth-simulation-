import { Action, type PeopleView } from '../agents/people';
import type { Camera } from './camera';

/** En dessous de ce zoom (pixels par case), on montre les tribus ; au-dessus, chaque habitant. */
export const PEOPLE_ZOOM = 10;

/** Position écran d'un point du monde, en tenant compte du raccord est-ouest. */
function screenX(cam: Camera, x: number, worldW: number): number {
  let dx = x - cam.cx;
  if (dx > worldW / 2) dx -= worldW;
  if (dx < -worldW / 2) dx += worldW;
  return cam.viewW / 2 + dx * cam.zoom;
}
const screenY = (cam: Camera, y: number) => cam.viewH / 2 + (y - cam.cy) * cam.zoom;

const rgb = (c: [number, number, number], a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export function drawPeople(ctx: CanvasRenderingContext2D, cam: Camera, v: PeopleView, worldW: number, selectedId: number): void {
  const z = cam.zoom;
  if (z < PEOPLE_ZOOM) {
    // Vue lointaine : un repère par tribu, avec son nom et sa population.
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const t of v.tribes) {
      if (t.population <= 0) continue;
      const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fillStyle = rgb(t.color);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(10,14,28,0.9)';
      ctx.stroke();
      if (t.campFire > 0) drawFlame(ctx, sx + 9, sy - 2, 5, t.campFire);
      const label = `${t.name} · ${t.population}`;
      ctx.lineWidth = 4;
      ctx.strokeText(label, sx, sy - 13);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, sx, sy - 13);
    }
    return;
  }

  // Vue proche : le camp de chaque tribu, puis chaque habitant.
  for (const t of v.tribes) {
    if (t.population <= 0) continue;
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    ctx.beginPath();
    ctx.arc(sx, sy, 0.35 * z, 0, Math.PI * 2);
    ctx.fillStyle = rgb(t.color, 0.12);
    ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rgb(t.color, 0.8);
    ctx.stroke();
    ctx.setLineDash([]);
    // Le champ, juste à côté du camp : vert qui pousse, doré quand c'est mûr.
    if (t.field > 0.01) {
      const size = 0.25 * z * Math.min(1, 0.4 + t.field / Math.max(1, t.population));
      const c = t.crop >= 1 ? 'rgba(214,180,70,0.85)' : `rgba(${Math.round(110 + 60 * t.crop)},${Math.round(150 + 20 * t.crop)},70,0.75)`;
      const fx = sx + 0.4 * z, fy = sy - size / 2;
      ctx.fillStyle = c;
      ctx.fillRect(fx, fy, size, size);
      ctx.strokeStyle = 'rgba(80,60,30,0.7)';
      ctx.lineWidth = 1;
      for (let r = 1; r < 4; r++) {
        ctx.beginPath();
        ctx.moveTo(fx, fy + (r * size) / 4);
        ctx.lineTo(fx + size, fy + (r * size) / 4);
        ctx.stroke();
      }
    }
    // Le feu du camp, au centre.
    if (t.campFire > 0) drawFlame(ctx, sx, sy, Math.max(7, 0.1 * z), t.campFire);
  }
  const r = Math.max(2.5, Math.min(5, z * 0.08));
  for (let k = 0; k < v.id.length; k++) {
    const t = v.tribes[v.tribe[k]];
    const sx = screenX(cam, v.x[k], worldW), sy = screenY(cam, v.y[k]);
    if (sx < -10 || sy < -10 || sx > cam.viewW + 10 || sy > cam.viewH + 10) continue;
    const small = v.age[k] < 12 ? 0.7 : 1;
    ctx.beginPath();
    ctx.arc(sx, sy, r * small, 0, Math.PI * 2);
    ctx.fillStyle = rgb(t.color, v.action[k] === Action.Sleep ? 0.55 : 1);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(10,14,28,0.9)';
    ctx.stroke();
    // Une branche enflammée à la main.
    if (v.torch[k]) drawFlame(ctx, sx + r, sy - r, Math.max(3, r * 0.9), 0.8);
    if (v.id[k] === selectedId) {
      ctx.beginPath();
      ctx.arc(sx, sy, r + 5, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
  }
}

/** Ce qui se trouve sous le doigt : un habitant (indice dans la vue), une tribu, ou rien. */
export function hitTest(
  cam: Camera,
  v: PeopleView,
  worldW: number,
  sx: number,
  sy: number,
): { kind: 'person'; k: number } | { kind: 'tribe'; id: number } | null {
  let best = -1, bestD = 16;
  if (cam.zoom < PEOPLE_ZOOM) {
    for (const t of v.tribes) {
      if (t.population <= 0) continue;
      const d = Math.hypot(screenX(cam, t.campX, worldW) - sx, screenY(cam, t.campY) - sy);
      if (d < bestD + 6) (bestD = d), (best = t.id);
    }
    return best >= 0 ? { kind: 'tribe', id: best } : null;
  }
  for (let k = 0; k < v.id.length; k++) {
    const d = Math.hypot(screenX(cam, v.x[k], worldW) - sx, screenY(cam, v.y[k]) - sy);
    if (d < bestD) (bestD = d), (best = k);
  }
  return best >= 0 ? { kind: 'person', k: best } : null;
}

/** Une petite flamme lumineuse (feu de camp, branche portée). */
function drawFlame(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, strength: number): void {
  const flicker = 0.85 + 0.15 * Math.sin(performance.now() * 0.015 + x);
  const r = size * (1.6 + strength) * flicker;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,230,150,0.95)');
  g.addColorStop(0.35, `rgba(255,140,40,${0.6 + 0.3 * strength})`);
  g.addColorStop(1, 'rgba(220,60,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
