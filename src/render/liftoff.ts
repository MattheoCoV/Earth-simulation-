import type { Monument } from '../society/monuments';
import type { MoonView } from '../moon/view';
import { hash } from '../core/hash';

type Project = (x: number, y: number) => [number, number] | null;
type Rgb = [number, number, number];

/** Le départ d'une fusée, et le retour de ceux qui étaient là-haut, à l'écran (le temps du jeu file trop vite pour les montrer en heures). */
const GOES = 15_000, COMES = 13_000, IGNITION = 1700;
/** La même base ne lance pas deux fois à la fois. */
const REST = 14_000;

interface Flight {
  x: number;
  y: number;
  /** Largeur de la base de lancement, en cases. */
  wide: number;
  color: Rgb;
  at: number;
  back: boolean;
  seed: number;
}
const css = (c: Rgb, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a < 0 ? 0 : a})`;

/** Une bouffée de fumée, claire du côté du soleil. */
let soft: HTMLCanvasElement | null = null;
function puff(): HTMLCanvasElement {
  if (soft) return soft;
  soft = document.createElement('canvas');
  soft.width = soft.height = 64;
  const g = soft.getContext('2d')!;
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4, d = k ? 13 : 0, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, r = 17 - (k % 3) * 3, w = 208 + 34 * (0.5 - 0.5 * Math.sin(a)), f = g.createRadialGradient(x - 3, y - 4, 0, x, y, r);
    f.addColorStop(0, `rgba(${w | 0},${(w * 0.985) | 0},${(w * 0.95) | 0},0.85)`);
    f.addColorStop(0.6, `rgba(${(w * 0.95) | 0},${(w * 0.93) | 0},${(w * 0.9) | 0},0.55)`);
    f.addColorStop(1, 'rgba(190,184,176,0)');
    g.fillStyle = f;
    g.fillRect(0, 0, 64, 64);
  }
  return soft;
}

/** Les fusées qui montent vers la Lune, dessinées par-dessus la carte, à plat comme en relief. */
export class Liftoffs {
  private list: Flight[] = [];
  /** Les fusées que l'on connaît déjà, et ce qu'elles faisaient. */
  private known: Map<number, string> | null = null;
  private last = new Map<number, number>();

  get active(): boolean {
    return this.list.length > 0;
  }
  clear(): void {
    this.list = [];
    this.known = null;
    this.last.clear();
  }

  /** Des nouvelles des bases : une fusée vient-elle de partir, ou de rentrer ? */
  look(moon: MoonView | null, monuments: Monument[], colors: (tribe: number) => Rgb, now: number): void {
    const seen = new Map((moon?.rockets ?? []).map((r) => [r.id, r] as const)), was = this.known;
    const before = this.crews;
    this.crews = new Map([...seen].map(([id, r]) => [id, { tribe: r.tribe, who: r.who }]));
    this.known = new Map([...seen].map(([id, r]) => [id, r.leg]));
    if (!was) return;
    for (const [id, r] of seen) if (!was.has(id) && r.leg === 'monte') this.add(r.tribe, monuments, colors, now, false);
    for (const [id, leg] of was) if (leg === 'rentre' && !seen.has(id) && before.get(id)?.who) this.add(before.get(id)!.tribe, monuments, colors, now, true);
  }
  private crews = new Map<number, { tribe: number; who: number }>();

  private add(tribe: number, monuments: Monument[], colors: (tribe: number) => Rgb, now: number, back: boolean): void {
    const pad = monuments.find((m) => m.tribe === tribe && m.works?.id === 'basespatiale' && m.built >= 1);
    if (!pad || now - (this.last.get(tribe) ?? -1e9) < REST) return;
    this.last.set(tribe, now);
    this.list = [...this.list, { x: pad.x, y: pad.y, wide: 0.32, color: colors(tribe), at: now, back, seed: Math.floor(now) % 9973 }].slice(-5);
  }

  draw(ctx: CanvasRenderingContext2D, project: Project, cam: { cx: number; zoom: number; viewW: number; viewH: number }, W: number, now: number): void {
    this.list = this.list.filter((f) => now - f.at < (f.back ? COMES : GOES));
    for (const f of this.list) {
      const at = project(f.x - Math.round((f.x - cam.cx) / W) * W, f.y);
      if (!at || at[0] < -80 || at[0] > cam.viewW + 80 || at[1] < -40 || at[1] > cam.viewH * 1.6) continue;
      const tall = Math.max(9, Math.min(86, f.wide * 0.72 * cam.zoom));
      ctx.save();
      if (f.back) this.comeDown(ctx, f, at, tall, now - f.at);
      else this.goUp(ctx, f, at, tall, now - f.at, cam.viewH);
      ctx.restore();
    }
  }

  private goUp(ctx: CanvasRenderingContext2D, f: Flight, [x, y]: [number, number], tall: number, t: number, viewH: number): void {
    const fly = Math.max(0, t - IGNITION) / 1000, reach = Math.max(viewH * 0.4, y) + tall * 3, up = Math.min(reach, tall * 0.16 * fly + reach * 0.0165 * fly ** 2.05), lean = 0.05 * up * Math.min(1, fly / 7), end = Math.min(1, (GOES - t) / 3500);
    // La fumée : d'abord en rond autour de la fosse, puis une longue colonne que le vent défait.
    const puffs = Math.min(110, 16 + Math.floor((up / Math.max(6, tall)) * 11)), cloud = puff();
    for (let k = 0; k < puffs; k++) {
      const ring = k < 16, q = ring ? 0 : (k - 16) / Math.max(1, puffs - 16), age = ring ? Math.min(1, t / 4500) : Math.min(1, (1 - q) * (fly / 7) + 0.05);
      // Au sol, le nuage est épais au milieu et s'étire en langues basses sur les côtés.
      const side = ring ? (k % 2 ? 1 : -1) * Math.pow(hash(f.seed, k), 1.5) : 0;
      const px = ring ? x + side * tall * 2.1 * age : x + lean * q * q + (hash(f.seed, k) - 0.5) * tall * (0.16 + 0.7 * age) + tall * 0.9 * age * age, py = ring ? y - tall * (0.04 + 0.34 * age * (1 - Math.abs(side)) * hash(f.seed, k + 40)) : y - up * q + (hash(f.seed, k + 40) - 0.5) * tall * 0.3;
      const r = tall * (ring ? 0.16 + 0.62 * age * (1.05 - 0.75 * Math.abs(side)) * (0.6 + 0.5 * hash(f.seed, k + 80)) : 0.13 + 0.42 * age);
      ctx.globalAlpha = (ring ? 0.8 * Math.min(1, t / 700) : 0.75 * (1 - 0.65 * age)) * Math.max(0, end);
      ctx.drawImage(cloud, px - r, py - r, 2 * r, 2 * r);
    }
    ctx.globalAlpha = 1;
    if (up >= reach) return;
    const X = x + lean, Y = y - up;
    ctx.globalCompositeOperation = 'lighter';
    const glow = tall * (0.62 + 0.12 * Math.sin(t / 37)), g = ctx.createRadialGradient(X, Y, 0, X, Y, glow);
    g.addColorStop(0, css([255, 214, 140], 0.75 * Math.min(1, t / 500)));
    g.addColorStop(0.35, css([255, 140, 60], 0.32));
    g.addColorStop(1, css([255, 120, 50], 0));
    ctx.fillStyle = g;
    ctx.fillRect(X - glow, Y - glow, 2 * glow, 2 * glow);
    ctx.globalCompositeOperation = 'source-over';
    this.rocket(ctx, X, Y, tall, f.color, 0.05 * Math.min(1, fly / 5), t, Math.min(1, 0.25 + (2 * up) / tall));
  }

  /** (x, y) : la tuyère. */
  private rocket(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, c: Rgb, lean: number, t: number, burn: number): void {
    const w = h * 0.115;
    ctx.translate(x, y);
    ctx.rotate(lean);
    const f = burn * h * (0.42 + 0.1 * Math.sin(t / 23) + 0.05 * Math.sin(t / 11));
    for (const [k, col] of [[1, 'rgba(255,150,58,0.9)'], [0.62, 'rgba(255,232,170,0.95)']] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-w * 0.72 * k, 0);
      ctx.quadraticCurveTo(0, f * 1.9 * k, w * 0.72 * k, 0);
      ctx.fill();
    }
    // Les ailerons, le corps, sa bande de couleur, et la coiffe.
    ctx.fillStyle = css([c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], 1);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * w * 0.8, -h * 0.24);
      ctx.lineTo(s * w * 1.9, h * 0.02);
      ctx.lineTo(s * w * 0.8, -h * 0.02);
      ctx.fill();
    }
    ctx.fillStyle = '#f1ece0';
    ctx.fillRect(-w, -h * 0.74, 2 * w, h * 0.74);
    ctx.beginPath();
    ctx.moveTo(-w, -h * 0.735);
    ctx.quadraticCurveTo(-w * 0.8, -h * 0.94, 0, -h);
    ctx.quadraticCurveTo(w * 0.8, -h * 0.94, w, -h * 0.735);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,34,30,0.26)';
    ctx.fillRect(w * 0.3, -h * 0.74, w * 0.7, h * 0.74);
    ctx.fillStyle = css(c, 1);
    ctx.fillRect(-w, -h * 0.6, 2 * w, h * 0.1);
  }

  /** Une capsule sous trois parachutes : ceux qui ont passé un an là-haut rentrent chez eux. */
  private comeDown(ctx: CanvasRenderingContext2D, f: Flight, [x, y]: [number, number], tall: number, t: number): void {
    const down = Math.min(1, t / (COMES - 3000)), h = (1 - down) ** 1.15 * Math.max(120, y + tall), sway = Math.sin(t / 900) * tall * 0.22 * (1 - down), X = x + tall * 0.9 + sway + 0.12 * h, Y = y - h, r = tall * 0.3, on = Math.min(1, t / 600, (COMES - t) / 1500);
    ctx.globalAlpha = Math.max(0, on);
    if (down < 1) for (const k of [-1, 1, 0]) {
      const px = X + k * r * 1.35 - sway * 0.2, py = Y - tall * (1.05 + (k ? 0 : 0.18));
      ctx.strokeStyle = 'rgba(245,236,220,0.7)';
      ctx.lineWidth = Math.max(0.6, tall * 0.012);
      ctx.beginPath();
      ctx.moveTo(px - r * 0.9, py);
      ctx.lineTo(X, Y - tall * 0.16);
      ctx.lineTo(px + r * 0.9, py);
      ctx.stroke();
      for (let j = 0; j < 4; j++) {
        ctx.fillStyle = j % 2 ? '#f4ecdb' : css(f.color, 1);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.arc(px, py, r, Math.PI + (j * Math.PI) / 4, Math.PI + ((j + 1) * Math.PI) / 4);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#4a4440';
    ctx.beginPath();
    ctx.moveTo(X - tall * 0.075, Y - tall * 0.18);
    ctx.lineTo(X + tall * 0.075, Y - tall * 0.18);
    ctx.lineTo(X + tall * 0.15, Y);
    ctx.lineTo(X - tall * 0.15, Y);
    ctx.fill();
    ctx.fillStyle = '#e8e0d0';
    ctx.fillRect(X - tall * 0.15, Y - tall * 0.035, tall * 0.3, tall * 0.035);
  }
}
