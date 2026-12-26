import { Gear } from '../society/war';

/**
 * La troupe que l'on reconnaît de loin (voir society/genius.ts) : une cape et un panache à la couleur du peuple,
 * puis un plumet au temps des régiments, une écharpe dans la boue, et un béret quand tout le monde est vert.
 */
type RGB = [number, number, number];
const css = (c: RGB) => `rgb(${c.join(',')})`;
const deep = (c: RGB, k: number): RGB => c.map((v) => Math.round(v * k)) as RGB;

/** La cape, derrière le corps : elle flotte quand on court ou quand on se bat. */
export function drawCape(ctx: CanvasRenderingContext2D, sx: number, sy: number, hipY: number, H: number, facing: number, color: RGB, gear: number, moving: boolean, time: number, id: number): void {
  if (gear & (Gear.Habit | Gear.Capote | Gear.Treillis)) return;
  const back = -facing, fly = (moving ? 0.34 : 0.16) + Math.sin(time * 0.006 + id) * (moving ? 0.07 : 0.025), low = hipY + H * (moving ? 0.1 : 0.24);
  ctx.beginPath();
  ctx.moveTo(sx + facing * H * 0.06, sy - H * 0.02);
  ctx.quadraticCurveTo(sx + back * H * 0.26, sy + H * 0.1, sx + back * H * (0.16 + fly), low);
  ctx.lineTo(sx + back * H * 0.02, low + H * 0.05);
  ctx.closePath();
  ctx.fillStyle = css(deep(color, 0.8));
  ctx.strokeStyle = 'rgba(20,14,10,0.7)';
  ctx.lineWidth = 1;
  ctx.fill();
  ctx.stroke();
}

/** Ce qu'ils portent sur la tête, par-dessus le reste. (x, y) : le milieu de la tête, r : son rayon. */
export function drawPanache(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, facing: number, color: RGB, gear: number, time: number, id: number): void {
  const sway = Math.sin(time * 0.005 + id) * r * 0.15;
  ctx.lineCap = 'round';
  if (gear & Gear.Treillis) {
    // Le béret, tiré sur l'oreille.
    ctx.fillStyle = css(color);
    ctx.strokeStyle = 'rgba(20,14,10,0.6)';
    ctx.lineWidth = Math.max(0.6, r * 0.14);
    ctx.beginPath();
    ctx.ellipse(x - facing * r * 0.3, y - r * 0.8, r * 1.4, r * 0.62, -facing * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }
  if (gear & Gear.Capote) {
    // Dans la boue, une écharpe à la couleur des siens.
    ctx.strokeStyle = css(color);
    ctx.lineWidth = Math.max(1, r * 0.55);
    ctx.beginPath();
    ctx.moveTo(x + facing * r * 0.8, y + r * 1.05);
    ctx.lineTo(x - facing * r * 0.8, y + r * 1.15);
    ctx.lineTo(x - facing * r * 1.9, y + r * 1.9 + sway);
    ctx.stroke();
    return;
  }
  const tall = gear & Gear.Habit;
  const [tx, ty] = tall ? [x - facing * r * 0.1 + sway, y - r * 3.4] : [x - facing * r * 2 + sway, y - r * 1.7];
  for (const [c, w] of [['rgba(20,14,10,0.6)', 0.95], [css(color), 0.68]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = Math.max(1.2, r * w);
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.3);
    if (tall) ctx.lineTo(tx, ty);
    else ctx.quadraticCurveTo(x - facing * r * 0.7, y - r * 3.1, tx, ty);
    ctx.stroke();
  }
  // Le bout, blanc : c'est à cela qu'on les compte de loin.
  ctx.fillStyle = 'rgb(246,240,224)';
  ctx.beginPath();
  ctx.arc(tx, ty, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
}
