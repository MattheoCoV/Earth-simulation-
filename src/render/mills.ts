import type { TribeView } from '../agents/people';
import { drawBeast } from './market';

/**
 * Ce qui tourne : la roue du moulin à eau et la meule menée par un âne.
 * Mêmes places et mêmes mouvements en 2D et en relief (voir render3d/mills3d.ts). `time` : ms d'animation, arrêtées en pause.
 */

/** La roue, par rapport à la maison du moulin et en largeurs de maison : à droite du mur, l'essieu le long de x. */
export const WHEEL = { x: 0.62, y: 0.26, r: 0.36, w: 0.16, paddles: 10 };
/** La meule à âne, dans la cour du grenier, et le rayon du cercle où marche la bête, en cases. */
export const BEAST_MILL: [number, number] = [0.315, 0.11];
export const BEAST_RING = 0.036;
export const BEAST_SIZE = 0.036;
export const MILL_SIZE = 0.1;

/** Angle de la roue : elle ne bouge que si la rivière la pousse. */
export const wheelTurn = (t: TribeView, time: number) => (t.mill.turning ? (time / 1000) * 0.9 : 0.2) + t.id;
/** Où en est l'âne de son tour. La nuit et au repos aussi il tourne : on moud pour tout le village. */
export const beastTurn = (t: TribeView, time: number) => (time / 1000) * 0.55 + t.id * 2;

/** Centre au sol de la roue, en cases par rapport à la maison du moulin. */
export const wheelSpot = (rot: number, size: number): [number, number] => [Math.cos(rot) * WHEEL.x * size, -Math.sin(rot) * WHEEL.x * size];

// Même inclinaison que les images des bâtiments (voir building-sprites.ts).
const UP = Math.cos(0.62), OVER = Math.sin(0.62);

/** La roue à aubes en 2D : pied de la maison en (x, y), `size` pixels pour une largeur de maison. */
export function drawWheel(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number, turn: number): void {
  const c = Math.cos(rot), s = Math.sin(rot), { r, w, paddles } = WHEEL;
  /** Un point de la roue : le long de l'essieu, puis rayon et angle. */
  const at = (u: number, q: number, a: number): [number, number] => {
    const px = WHEEL.x + u, py = WHEEL.y + Math.sin(a) * q, pz = Math.cos(a) * q;
    return [x + (px * c + pz * s) * size, y - (py * UP - (pz * c - px * s) * OVER) * size];
  };
  const rim = (u: number, q: number) => {
    ctx.beginPath();
    for (let k = 0; k <= 20; k++) ctx.lineTo(...at(u, q, (k / 20) * Math.PI * 2));
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  // La jante la plus éloignée d'abord.
  const far = s > 0 ? w / 2 : -w / 2;
  for (const u of [far, -far]) {
    ctx.strokeStyle = u === far ? 'rgb(70,50,32)' : 'rgb(118,86,54)';
    ctx.lineWidth = Math.max(0.7, size * 0.045);
    rim(u, r * 0.86);
    for (let k = 0; k < paddles / 2; k++) {
      const a = turn + (k / paddles) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(...at(u, r * 0.86, a));
      ctx.lineTo(...at(u, r * 0.86, a + Math.PI));
      ctx.stroke();
    }
    if (u !== far) break;
    ctx.fillStyle = 'rgb(142,106,68)';
    for (let k = 0; k < paddles; k++) {
      const a = turn + (k / paddles) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(...at(-w / 2, r * 0.74, a));
      ctx.lineTo(...at(w / 2, r * 0.74, a));
      ctx.lineTo(...at(w / 2, r * 1.06, a));
      ctx.lineTo(...at(-w / 2, r * 1.06, a));
      ctx.fill();
    }
  }
}

/** La meule en sablier et l'âne qui la fait tourner ; `z` pixels par case. */
export function drawBeastMill(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, turn: number): void {
  const R = BEAST_RING * z, bx = x + Math.cos(turn) * R, by = y + Math.sin(turn) * R * 0.62, L = BEAST_SIZE * z;
  // La piste que ses sabots ont creusée.
  ctx.strokeStyle = 'rgba(112,88,58,0.5)';
  ctx.lineWidth = L * 0.32;
  ctx.beginPath();
  ctx.ellipse(x, y, R, R * 0.62, 0, 0, Math.PI * 2);
  ctx.stroke();
  const ass = () => drawBeast(ctx, bx, by, L, -Math.sin(turn), 'ane');
  const behind = Math.sin(turn) < 0;
  if (behind) ass();
  const h = L * 0.95, w = L * 0.36;
  const trapeze = (y0: number, w0: number, y1: number, w1: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w0, y - y0);
    ctx.lineTo(x + w0, y - y0);
    ctx.lineTo(x + w1, y - y1);
    ctx.lineTo(x - w1, y - y1);
    ctx.fill();
  };
  trapeze(0, w * 1.25, h * 0.22, w * 1.2, 'rgb(126,120,110)');
  trapeze(h * 0.22, w, h * 0.6, w * 0.5, 'rgb(92,86,80)');
  trapeze(h * 0.6, w * 0.5, h, w * 0.95, 'rgb(108,101,94)');
  // Le bras, de la meule au collier.
  ctx.strokeStyle = 'rgb(104,74,44)';
  ctx.lineWidth = Math.max(0.7, L * 0.08);
  ctx.beginPath();
  ctx.moveTo(x - (bx - x) * 0.3, y - h * 0.6 - (by - y) * 0.3);
  ctx.lineTo(bx, by - L * 0.45);
  ctx.stroke();
  if (!behind) ass();
}
