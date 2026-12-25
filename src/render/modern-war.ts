import { hash } from '../core/hash';
import { bursts, mushroom, warFlights, type Flyer } from '../modern/battlefield';
import { SCAR_YEARS } from '../modern/warfare';
import { Gear } from '../society/war';
import { cannonade, type CampThing } from './armies';
import { drawPlane, type Map2D } from './modern-map';

/**
 * La guerre des temps modernes vue de près : les uniformes, le canon à bouclier, le char, le fil de fer ;
 * et ce qui passe au-dessus : avions, fusées, obus, et le nuage que personne ne voudrait voir.
 */
type RGB = [number, number, number];
const css = (c: RGB, a = 1) => `rgba(${c.map((v) => Math.round(v)).join()},${a})`;
const blend = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** L'habit d'un soldat : la couleur du pays d'abord, celle de la boue ensuite. */
export interface Dress {
  sort: 'habit' | 'capote' | 'treillis';
  coat: RGB;
  legs: RGB;
  hat: RGB;
}
export function dressOf(gear: number, color: RGB): Dress | null {
  if (gear & Gear.Habit) return { sort: 'habit', coat: blend(color, [150, 60, 48], 0.12), legs: [226, 220, 204], hat: [40, 36, 38] };
  if (gear & Gear.Capote) return { sort: 'capote', coat: blend(color, [86, 98, 118], 0.6), legs: blend(color, [96, 44, 40], 0.62), hat: blend(color, [60, 66, 84], 0.35) };
  if (gear & Gear.Treillis) return { sort: 'treillis', coat: blend(color, [98, 104, 70], 0.78), legs: [92, 92, 66], hat: [84, 92, 72] };
  return null;
}

/** Le tricorne, puis le képi, puis le casque. */
export function drawHat(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, facing: number, d: Dress, captain: boolean): void {
  ctx.fillStyle = css(d.hat);
  ctx.beginPath();
  if (d.sort === 'habit') {
    ctx.moveTo(x - r * 1.7, y - r * 0.35);
    ctx.quadraticCurveTo(x - r * 0.9, y - r * 1.9, x, y - r * 1.35);
    ctx.quadraticCurveTo(x + r * 0.9, y - r * 1.9, x + r * 1.7, y - r * 0.35);
    ctx.quadraticCurveTo(x, y - r * 0.95, x - r * 1.7, y - r * 0.35);
    ctx.fill();
    ctx.strokeStyle = captain ? 'rgb(222,184,92)' : 'rgb(236,228,208)';
    ctx.lineWidth = Math.max(0.7, r * 0.16);
    ctx.stroke();
  } else if (d.sort === 'capote') {
    ctx.moveTo(x - r * 1.02, y - r * 0.4);
    ctx.lineTo(x - r * 0.82, y - r * 1.55);
    ctx.lineTo(x + r * 0.82, y - r * 1.55);
    ctx.lineTo(x + r * 1.02, y - r * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = captain ? 'rgb(222,184,92)' : 'rgb(150,44,40)';
    ctx.fillRect(x - r * 0.98, y - r * 0.78, r * 1.96, r * 0.28);
    ctx.strokeStyle = 'rgb(28,26,28)';
    ctx.lineWidth = Math.max(1, r * 0.26);
    ctx.beginPath();
    ctx.moveTo(x + facing * r * 0.3, y - r * 0.38);
    ctx.lineTo(x + facing * r * 1.5, y - r * 0.22);
    ctx.stroke();
  } else {
    ctx.ellipse(x, y - r * 0.32, r * 1.22, r * 1.12, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x - r * 1.42, y - r * 0.46, r * 2.84, r * 0.28);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(x - r * 0.35, y - r * 0.85, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Une caisse vue de biais, tournée comme on veut : ses quatre coins au sol, et sa hauteur. */
function slab(ctx: CanvasRenderingContext2D, x: number, y: number, c: number, s: number, a: [number, number], b: [number, number], base: number, top: number, col: RGB, taper = 1): void {
  const at = (u: number, v: number, h: number, k = 1): [number, number] => [x + c * u * k - s * v * k, y + (s * u * k + c * v * k) * 0.72 - h];
  const foot = [at(a[0], b[0], base), at(a[1], b[0], base), at(a[1], b[1], base), at(a[0], b[1], base)], roof = [at(a[0], b[0], top, taper), at(a[1], b[0], top, taper), at(a[1], b[1], top, taper), at(a[0], b[1], top, taper)];
  const face = (pts: [number, number][], k: number) => {
    ctx.fillStyle = css([col[0] * k, col[1] * k, col[2] * k]);
    ctx.beginPath();
    for (const p of pts) ctx.lineTo(...p);
    ctx.fill();
  };
  // Les côtés tournés vers nous seulement.
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    if (foot[k][1] + foot[n][1] > foot[(k + 2) % 4][1] + foot[(k + 3) % 4][1]) face([foot[k], foot[n], roof[n], roof[k]], k % 2 ? 0.62 : 0.78);
  }
  face(roof, 1.08);
}

export function drawWarThing(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: CampThing, color: RGB, time: number): void {
  const c = Math.cos(t.angle), s = Math.sin(t.angle);
  if (t.kind === 'barbelés') {
    const L = 0.034 * z, h = 0.02 * z;
    ctx.strokeStyle = 'rgb(74,60,48)';
    ctx.lineWidth = Math.max(0.8, 0.004 * z);
    ctx.beginPath();
    for (const e of [-1, 1]) ctx.moveTo(x + c * L * e - h * 0.4, y + s * L * e), ctx.lineTo(x + c * L * e + h * 0.4, y + s * L * e - h), ctx.moveTo(x + c * L * e + h * 0.4, y + s * L * e), ctx.lineTo(x + c * L * e - h * 0.4, y + s * L * e - h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(96,92,90,0.9)';
    ctx.lineWidth = Math.max(0.5, 0.002 * z);
    ctx.beginPath();
    for (const up of [0.35, 0.75]) {
      ctx.moveTo(x - c * L, y - s * L - h * up);
      ctx.quadraticCurveTo(x, y - h * (up - 0.22), x + c * L, y + s * L - h * up);
    }
    ctx.stroke();
    return;
  }
  const { flash, smoke, back } = cannonade(time, t.seed);
  if (t.kind === 'obusier') {
    // Deux roues, un bouclier d'acier, un long tube qui recule.
    const H = 0.055 * z, coat: RGB = blend(color, [92, 98, 84], 0.75), at = (u: number, up: number, v = 0): [number, number] => [x + (c * u - s * v) * H, y + (s * u + c * v) * H * 0.72 - up * H];
    const line = (a: [number, number], b: [number, number], w: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1, w * H);
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, H, H * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    line(at(-1.1, 0.04), at(0, 0.28), 0.13, css(coat));
    const wheel = (v: number) => {
      const [wx, wy] = at(0, 0.26, v);
      ctx.strokeStyle = 'rgb(52,48,44)';
      ctx.lineWidth = Math.max(1, H * 0.09);
      ctx.beginPath();
      ctx.ellipse(wx, wy, H * 0.26 * (0.35 + 0.65 * Math.abs(c)), H * 0.27, 0, 0, Math.PI * 2);
      ctx.stroke();
    };
    wheel(s > 0 ? 0.36 : -0.36);
    ctx.fillStyle = css(blend(coat, [0, 0, 0], 0.12));
    ctx.beginPath();
    for (const [v, up] of [[-0.42, 0.2], [0.42, 0.2], [0.36, 0.78], [-0.36, 0.78]] as const) ctx.lineTo(...at(0.12, up, v));
    ctx.fill();
    const k = -0.22 * back;
    line(at(-0.3 + k, 0.4), at(1.2 + k, 0.66), 0.15, 'rgb(70,72,68)');
    line(at(1.12 + k, 0.65), at(1.24 + k, 0.67), 0.2, 'rgb(48,48,46)');
    wheel(s > 0 ? -0.36 : 0.36);
    blast(ctx, ...at(1.45, 0.74), H, flash, smoke, c, s, t.seed);
    ctx.restore();
    return;
  }
  // Un char : deux chenilles, une caisse, une tourelle qui cherche.
  const H = 0.05 * z, coat: RGB = blend(color, [96, 104, 72], 0.78), look = t.angle + 0.25 * Math.sin(time / 2600 + t.seed), tc = Math.cos(look), ts = Math.sin(look);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + H * 0.08, H * 1.25, H * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  const near = c > 0 ? 1 : -1;
  for (const v of [-near, near]) {
    slab(ctx, x, y, c, s, [-1.05 * H, 1.05 * H], v > 0 ? [0.34 * H, 0.66 * H] : [-0.66 * H, -0.34 * H], 0, 0.34 * H, [54, 52, 46]);
    if (v !== near) slab(ctx, x, y, c, s, [-0.95 * H, 0.9 * H], [-0.42 * H, 0.42 * H], 0.16 * H, 0.52 * H, coat, 0.94);
  }
  slab(ctx, x, y - 0.5 * H, tc, ts, [-0.5 * H, 0.42 * H], [-0.34 * H, 0.34 * H], 0, 0.3 * H, blend(coat, [255, 255, 255], 0.06), 0.86);
  const gx = x + tc * H * (1.5 - 0.2 * back), gy = y + ts * H * 1.5 * 0.72 - 0.7 * H;
  ctx.strokeStyle = 'rgb(58,60,50)';
  ctx.lineWidth = Math.max(1.2, H * 0.12);
  ctx.beginPath();
  ctx.moveTo(x + tc * H * 0.35, y + ts * H * 0.25 - 0.66 * H);
  ctx.lineTo(gx, gy);
  ctx.stroke();
  ctx.fillStyle = css(color);
  ctx.beginPath();
  ctx.arc(x - tc * H * 0.05, y - ts * H * 0.04 - 0.84 * H, H * 0.13, 0, Math.PI * 2);
  ctx.fill();
  blast(ctx, gx, gy, H, flash, smoke, tc, ts, t.seed);
  ctx.restore();
}

/** L'éclair et la fumée au bout d'un tube. */
function blast(ctx: CanvasRenderingContext2D, x: number, y: number, H: number, flash: number, smoke: number, c: number, s: number, seed: number): void {
  if (smoke >= 0 && smoke < 0.6)
    for (let k = 0; k < 4; k++) {
      const d = (0.2 + 0.4 * k * Math.sqrt(smoke)) * H;
      ctx.fillStyle = `rgba(214,210,202,${0.5 * (1 - smoke / 0.6)})`;
      ctx.beginPath();
      ctx.arc(x + c * d + (hash(seed, k) - 0.5) * H * 0.3, y + s * d * 0.72 - smoke * H * 0.7, H * (0.12 + 0.5 * Math.sqrt(smoke)), 0, Math.PI * 2);
      ctx.fill();
    }
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,220,130,${flash})`;
    ctx.beginPath();
    ctx.arc(x, y, H * 0.42 * flash, 0, Math.PI * 2);
    ctx.fill();
  }
}

const sx = (s: Map2D, x: number) => s.cam.viewW / 2 + (x - s.cam.cx - Math.round((x - s.cam.cx) / s.worldW) * s.worldW) * s.cam.zoom;
const sy = (s: Map2D, y: number) => s.cam.viewH / 2 + (y - s.cam.cy) * s.cam.zoom;

/** La terre où la bombe est tombée : noire d'abord, puis grise, puis presque rien. */
export function drawScars(ctx: CanvasRenderingContext2D, s: Map2D, tick: number): void {
  for (const b of s.v.blasts) {
    const old = (tick - b.tick) / (360 * 24 * SCAR_YEARS), z = s.cam.zoom;
    if (old < 0 || old > 1) continue;
    const x = sx(s, b.x), y = sy(s, b.y), r = 1.1 * z;
    if (x < -r || y < -r || x > s.cam.viewW + r || y > s.cam.viewH + r) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r), dark = 0.62 * (1 - old) ** 1.5;
    g.addColorStop(0, `rgba(30,26,26,${dark})`);
    g.addColorStop(0.35, `rgba(46,40,36,${0.75 * dark})`);
    g.addColorStop(0.75, `rgba(92,74,52,${0.4 * dark})`);
    g.addColorStop(1, 'rgba(92,74,52,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.84, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Ce qui se passe au-dessus : obus, avions, fusées, drones, et le nuage. */
export function drawWarSky(ctx: CanvasRenderingContext2D, s: Map2D, tick: number): void {
  const { v, cam, time } = s, z = cam.zoom;
  if (z >= 14)
    for (const b of bursts(v, time, tick)) {
      const x = sx(s, b.x), y = sy(s, b.y), r = b.size * z;
      if (x < -r * 3 || y < -r * 3 || x > cam.viewW + r * 3 || y > cam.viewH + r * 3) continue;
      if (b.k < 0.16) {
        const f = 1 - b.k / 0.16;
        ctx.fillStyle = `rgba(255,${Math.round(150 + 80 * f)},90,${0.5 + 0.5 * f})`;
        ctx.beginPath();
        ctx.arc(x, y - r * 0.2, r * (0.35 + 0.5 * (1 - f)), 0, Math.PI * 2);
        ctx.fill();
      }
      // De la terre et de la fumée, qui montent puis s'étalent.
      for (let k = 0; k < 6; k++) {
        const a = hash(k + Math.round(b.x * 99), 7) * 6.283, d = r * (0.1 + 0.75 * Math.sqrt(b.k)) * hash(k, 8);
        ctx.fillStyle = css(k % 2 ? [94, 82, 70] : [128, 118, 106], 0.55 * (1 - b.k) ** 1.2);
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * d, y - r * (0.3 + 1.2 * b.k * (0.5 + 0.5 * hash(k, 9))) + Math.sin(a) * d * 0.4, r * (0.16 + 0.4 * b.k), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  if (z >= 8) for (const f of warFlights(v, s.worldW, time, tick)) drawFlyer(ctx, s, f);
  for (const b of v.blasts) {
    const c = mushroom(tick - b.tick);
    if (!c) continue;
    const x = sx(s, b.x), y = sy(s, b.y), w = c.wide * z, h = c.height * z * 0.8;
    if (x < -2 * w || x > cam.viewW + 2 * w || y < -w || y > cam.viewH + h + 2 * w) continue;
    const hot = Math.max(0, 1 - (tick - b.tick) / 9);
    const ball = (bx: number, by: number, r: number, k: number, alpha: number) => {
      const g = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.35, r * 0.1, bx, by, r);
      const lit = blend([236, 226, 212], [255, 190, 110], hot * k), dim = blend([128, 112, 104], [190, 84, 48], hot * k);
      g.addColorStop(0, css(lit, alpha));
      g.addColorStop(0.75, css(dim, 0.92 * alpha));
      g.addColorStop(1, css(dim, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const turn = time / 9000;
    // Au sol, un anneau de poussière ; une colonne ; le chapeau, qui roule sur lui-même.
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * 6.283;
      ball(x + Math.cos(a) * w * 0.8, y + Math.sin(a) * w * 0.32, w * 0.26, 0.1, 0.55 * c.thick);
    }
    for (let k = 0; k < 9; k++) ball(x + Math.sin(k * 2.1 + turn) * w * 0.05, y - (h * k) / 9, w * (0.2 - 0.05 * Math.sin((k / 9) * 3.14)), 0.8, 0.85 * c.thick);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.283 + turn, up = Math.sin(a * 2 + turn) * 0.08;
      ball(x + Math.cos(a) * w * 0.55, y - h + Math.sin(a) * w * 0.2 - up * w, w * 0.36, 0.7, 0.8 * c.thick);
    }
    ball(x, y - h - w * 0.2, w * 0.58, 1, 0.95 * c.thick);
    if (c.flash > 0) {
      ctx.fillStyle = `rgba(255,252,240,${c.flash ** 0.6})`;
      ctx.beginPath();
      ctx.arc(x, y, z * (0.6 + 6 * (1 - c.flash)), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFlyer(ctx: CanvasRenderingContext2D, s: Map2D, f: Flyer): void {
  if (f.sort === 'avion' || f.sort === 'jet') return drawPlane(ctx, s, f, css(f.paint), css([f.paint[0] * 0.8, f.paint[1] * 0.8, f.paint[2] * 0.8]));
  const z = s.cam.zoom, x = sx(s, f.x), g = sy(s, f.y), y = g - f.alt * 0.81 * z;
  if (x < -40 || x > s.cam.viewW + 40 || y > s.cam.viewH + 40 || g < -80) return;
  if (f.sort === 'drone') {
    const r = Math.max(2.2, 0.035 * z), a = Math.atan2(f.dy, f.dx);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(x, g, r, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgb(48,50,54)';
    ctx.lineWidth = Math.max(1, r * 0.28);
    ctx.beginPath();
    for (const k of [0.785, 2.356]) ctx.moveTo(x - Math.cos(a + k) * r, y - Math.sin(a + k) * r * 0.6), ctx.lineTo(x + Math.cos(a + k) * r, y + Math.sin(a + k) * r * 0.6);
    ctx.stroke();
    ctx.fillStyle = 'rgba(210,214,220,0.55)';
    for (const k of [0.785, 2.356, 3.927, 5.498]) {
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a + k) * r, y + Math.sin(a + k) * r * 0.6, r * 0.5, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  // Une fusée qui redescend, sa traînée derrière elle.
  const L = Math.max(5, 0.1 * z), dx = f.dx * 0.6, dy = f.dy * 0.6 * 0.8 + 0.7, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
  const g2 = ctx.createLinearGradient(x, y, x - ux * L * 7, y - uy * L * 7);
  g2.addColorStop(0, 'rgba(255,226,170,0.9)');
  g2.addColorStop(0.15, 'rgba(236,230,222,0.55)');
  g2.addColorStop(1, 'rgba(236,230,222,0)');
  ctx.strokeStyle = g2;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, L * 0.28);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - ux * L * 7, y - uy * L * 7);
  ctx.stroke();
  ctx.strokeStyle = css(f.paint);
  ctx.beginPath();
  ctx.moveTo(x - ux * L, y - uy * L);
  ctx.lineTo(x, y);
  ctx.stroke();
}
