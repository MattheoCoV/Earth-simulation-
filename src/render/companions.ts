import { Action, type PeopleView, type TribeView } from '../agents/people';
import { localHour } from '../climate/sun';
import { hash } from '../core/hash';
import type { Waterways } from '../world/waterways';
import { villagePlan } from './village';

/**
 * Où sont les chiens et les chats d'un camp (voir society/companions.ts). La même scène sert à la carte et à la vue en relief.
 * Des chiens suivent ceux qui chassent ou gardent les bêtes ; les autres traînent entre les maisons et dorment près du feu.
 * Les chats dorment le jour sous le grenier ou devant une porte, et sortent la nuit.
 */
export interface Pet {
  x: number;
  y: number;
  cat: boolean;
  pose: 'marche' | 'assis' | 'couché';
  /** Où il regarde, en radians (0 : vers l'est, π/2 : vers le sud). */
  look: number;
  coat: [number, number, number];
  /** Pour que tous ne bougent pas les pattes ensemble. */
  phase: number;
}

/** Longueur du corps, en cases. */
export const DOG = 0.022;
export const CAT = 0.0145;
/** À partir de quel grossissement on les voit. */
export const PET_ZOOM = 90;
/** On n'en dessine pas plus dans un même village. */
const MOST_DOGS = 10, MOST_CATS = 6;

const DOG_COATS: [number, number, number][] = [[166, 118, 68], [120, 92, 66], [196, 164, 118], [84, 70, 60], [148, 134, 118]];
const CAT_COATS: [number, number, number][] = [[150, 128, 98], [120, 108, 92], [176, 132, 84]];
const OUTDOORS: ReadonlySet<number> = new Set([Action.Hunt, Action.Tend, Action.Explore, Action.Toil]);

export interface PetScene {
  v: PeopleView;
  /** Positions affichées des gens, et leur déplacement. */
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  waters: Waterways;
  /** Temps d'animation (ms), heure du monde et largeur de la carte. */
  time: number;
  tick: number;
  worldW: number;
}

/** @param near ce point est-il à l'écran ? */
export function pets(scene: PetScene, near: (x: number, y: number) => boolean): Pet[] {
  const { v, x: xs, y: ys, vx, vy, waters, time } = scene;
  const out: Pet[] = [], busy = new Map<TribeView, number>();
  for (let k = 0; k < v.id.length; k++) {
    if (!OUTDOORS.has(v.action[k]) || v.age[k] < 12) continue;
    const t = v.tribes[v.tribe[k]], n = busy.get(t) ?? 0, id = v.id[k];
    if (n >= t.pets.dogs || hash(id, 77) > (3 * t.pets.dogs) / Math.max(1, t.population)) continue;
    busy.set(t, n + 1);
    if (!near(xs[k], ys[k])) continue;
    const speed = Math.hypot(vx[k], vy[k]), moving = speed > 0.002;
    const look = moving ? Math.atan2(vy[k], vx[k]) : hash(id, 78) * 6.28 + Math.sin(time / 5000 + id) * 0.6;
    const side = hash(id, 79) < 0.5 ? 1 : -1, back = moving ? 0.024 + 0.008 * Math.sin(time / 900 + id) : 0.018;
    out.push({
      x: xs[k] - Math.cos(look) * back - Math.sin(look) * 0.012 * side,
      y: ys[k] - Math.sin(look) * back + Math.cos(look) * 0.012 * side,
      cat: false,
      pose: moving ? 'marche' : 'assis',
      look,
      coat: DOG_COATS[Math.floor(hash(id, 80) * DOG_COATS.length)],
      phase: id,
    });
  }
  for (const t of v.tribes) {
    if (!t.population || (!t.pets.dogs && !t.pets.cats) || !near(t.campX, t.campY)) continue;
    const hour = localHour(scene.tick, t.campX, scene.worldW), night = hour < 6 || hour >= 20 ? 1 : 0;
    const plan = villagePlan(t, waters), wide = Math.max(0.12, plan.radius * 0.7);
    const stay = Math.min(MOST_DOGS, t.pets.dogs - Math.min(t.pets.dogs, busy.get(t) ?? 0));
    for (let k = 0; k < stay; k++) {
      const s = t.id * 61 + k, asleep = hash(s, 1) < 0.25 + 0.6 * night;
      // Il fait sa ronde, s'arrête, repart. La nuit, il se couche près du feu.
      const lap = time / (26000 + 14000 * hash(s, 2)) + hash(s, 3) * 9, step = Math.floor(lap), f = lap - step;
      const at = (n: number): [number, number] => {
        const a = hash(s * 7 + n, 4) * 6.28, r = asleep ? 0.045 + 0.03 * hash(s * 7 + n, 5) : 0.05 + (wide - 0.05) * Math.sqrt(hash(s * 7 + n, 5));
        return [Math.cos(a) * r, Math.sin(a) * r * 0.8];
      };
      const [ax, ay] = at(asleep ? 0 : step), [bx, by] = at(asleep ? 0 : step + 1), walk = asleep ? 0 : Math.min(1, f * 2.2);
      const moving = !asleep && walk < 1;
      out.push({
        x: t.campX + ax + (bx - ax) * walk,
        y: t.campY + ay + (by - ay) * walk,
        cat: false,
        pose: asleep ? 'couché' : moving ? 'marche' : 'assis',
        look: Math.atan2(by - ay, bx - ax) || 0,
        coat: DOG_COATS[Math.floor(hash(s, 6) * DOG_COATS.length)],
        phase: s,
      });
    }
    for (let k = 0; k < Math.min(MOST_CATS, t.pets.cats); k++) {
      const s = t.id * 67 + k, home = plan.homes[Math.floor(hash(s, 1) * plan.homes.length)];
      const under = k === 0 || !home, bed: [number, number] = under ? [plan.granary[0] - 0.035, plan.granary[1] + 0.012] : [home.x + Math.sin(home.rot) * 0.055 + 0.012, home.y + Math.cos(home.rot) * 0.055];
      const prowl = night ? time / 9000 + hash(s, 2) * 6 : 0;
      out.push({
        x: t.campX + bed[0] + (prowl ? Math.cos(prowl) * 0.05 : 0),
        y: t.campY + bed[1] + (prowl ? Math.sin(prowl) * 0.03 : 0),
        cat: true,
        pose: prowl ? 'marche' : hash(s, 3) < 0.4 ? 'assis' : 'couché',
        look: prowl ? prowl + Math.PI / 2 : hash(s, 4) * 6.28,
        coat: CAT_COATS[Math.floor(hash(s, 5) * CAT_COATS.length)],
        phase: s,
      });
    }
  }
  return out;
}

/** Le dessin en 2D : une silhouette de profil. */
export function drawPet(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, a: Pet, time: number): void {
  const w = (a.cat ? CAT : DOG) * z;
  if (w < 2) return;
  const d = Math.cos(a.look) < 0 ? -1 : 1, h = w * 0.5, [r, g, b] = a.coat;
  const lying = a.pose === 'couché', sitting = a.pose === 'assis';
  const fur = `rgb(${r},${g},${b})`, dark = `rgb(${Math.round(r * 0.62)},${Math.round(g * 0.62)},${Math.round(b * 0.62)})`;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.55, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(0.7, w * 0.11);
  ctx.beginPath();
  const top = lying ? h * 0.35 : h;
  if (!lying)
    for (const lx of sitting ? [0.28, 0.36] : [-0.34, -0.24, 0.26, 0.36]) {
      const swing = a.pose === 'marche' ? Math.sin(time * 0.012 + a.phase + lx * 20) * w * 0.12 : 0;
      ctx.moveTo(x + d * lx * w, y - top * 0.6);
      ctx.lineTo(x + d * lx * w + swing, y);
    }
  // La queue : en l'air chez l'un, longue et basse chez l'autre.
  const wag = a.cat ? 0 : Math.sin(time * 0.02 + a.phase) * w * 0.05;
  ctx.moveTo(x - d * w * 0.42, y - top * (sitting ? 0.25 : 0.9));
  ctx.quadraticCurveTo(x - d * w * 0.65, y - top * (a.cat ? 0.6 : 1.1), x - d * w * (a.cat ? 0.85 : 0.68) + wag, y - top * (a.cat ? 1.1 : 1.6));
  ctx.stroke();
  ctx.fillStyle = fur;
  ctx.beginPath();
  if (sitting) ctx.ellipse(x - d * w * 0.05, y - h * 0.62, w * 0.24, w * 0.4, d * 0.5, 0, Math.PI * 2);
  else ctx.ellipse(x, y - top * 0.9, w * 0.46, w * (lying ? 0.17 : 0.2), 0, 0, Math.PI * 2);
  ctx.fill();
  const hx = x + d * w * (sitting ? 0.24 : 0.5), hy = y - (lying ? h * 0.5 : sitting ? h * 1.5 : h * 1.35), hr = w * (a.cat ? 0.17 : 0.16);
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  if (!a.cat) ctx.ellipse(hx + d * hr * 1.1, hy + hr * 0.25, hr * 0.8, hr * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Les oreilles : droites chez le chat, tombantes chez le chien.
  ctx.fillStyle = dark;
  ctx.beginPath();
  if (a.cat)
    for (const e of [-0.6, 0.6]) {
      ctx.moveTo(hx + e * hr - hr * 0.4, hy - hr * 0.6);
      ctx.lineTo(hx + e * hr, hy - hr * 1.6);
      ctx.lineTo(hx + e * hr + hr * 0.4, hy - hr * 0.6);
    }
  else ctx.ellipse(hx - d * hr * 0.4, hy - hr * 0.2, hr * 0.35, hr * 0.8, d * 0.4, 0, Math.PI * 2);
  ctx.fill();
}
