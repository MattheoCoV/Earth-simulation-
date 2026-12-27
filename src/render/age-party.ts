import { hash } from '../core/hash';

type Project = (x: number, y: number) => [number, number] | null;
type Rgb = [number, number, number];

/** Combien de temps dure la fête à l'écran (le temps du jeu file trop vite pour compter en jours). */
const LASTS = 15_000;

interface Party {
  x: number;
  y: number;
  /** Rayon de la ville, en cases : la fête est à sa mesure. */
  reach: number;
  age: number;
  color: Rgb;
  seed: number;
  at: number;
}

const GOLD: Rgb = [246, 196, 98], WHITE: Rgb = [255, 244, 222], EMBER: Rgb = [255, 146, 62];
const css = (c: Rgb, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a < 0 ? 0 : a})`;
const pale = (c: Rgb, k: number): Rgb => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];

/**
 * La fête du jour où un peuple change d'âge, avec les moyens de cet âge : un grand feu et ses braises, des lanternes que l'on lâche,
 * des fusées depuis que l'on sait faire de la poudre, puis des essaims de lumières. Dessinée par-dessus la carte, à plat comme en relief.
 */
export class AgeParties {
  private list: Party[] = [];

  add(p: Omit<Party, 'at' | 'seed'>, now: number): void {
    // (La même ville recommence sa fête : elle ne la fait pas deux fois à la fois.)
    const seed = Math.floor(p.x * 97 + p.y * 13 + p.age);
    this.list = [...this.list.filter((o) => o.seed !== seed), { ...p, at: now, seed }].slice(-6);
  }

  get active(): boolean {
    return this.list.length > 0;
  }

  clear(): void {
    this.list = [];
  }

  draw(ctx: CanvasRenderingContext2D, project: Project, cam: { cx: number; zoom: number; viewW: number; viewH: number }, W: number, now: number): void {
    this.list = this.list.filter((p) => now - p.at < LASTS);
    for (const p of this.list) {
      const at = project(p.x - Math.round((p.x - cam.cx) / W) * W, p.y);
      if (!at) continue;
      const t = Math.max(0, now - p.at), size = Math.max(26, Math.min(330, Math.max(0.8, p.reach) * cam.zoom));
      // Trop loin de ce que l'on regarde.
      if (at[0] < -size * 2 || at[0] > cam.viewW + size * 2 || at[1] < -size || at[1] > cam.viewH + size * 3) continue;
      // Rien ne monte au-dessus de l'écran : de près, la ville le remplit presque tout entier.
      const up = at[1] > 0 && at[1] < cam.viewH ? Math.min(size, Math.max(size * 0.35, (at[1] - 96) / 1.42)) : size;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Une onde claire, tout de suite : quelque chose vient de changer ici.
      if (t < 1600) {
        const k = t / 1600, r = size * 1.5 * (1 - (1 - k) ** 3);
        ctx.strokeStyle = css(pale(p.color, 0.35), 0.8 * (1 - k));
        ctx.lineWidth = 1 + 5 * (1 - k);
        ctx.beginPath();
        ctx.ellipse(at[0], at[1], r, r * 0.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (p.age < 7) this.embers(ctx, p, at, size, up, t);
      else if (p.age < 9) this.lanterns(ctx, p, at, size, up, t);
      else this.rockets(ctx, p, at, size, up, t);
      if (p.age >= 15) this.swarm(ctx, p, at, size, up, t);
      ctx.restore();
    }
  }

  /** Tout s'allume et s'éteint doucement. */
  private fade = (t: number) => Math.min(1, t / 700, (LASTS - t) / 2500);

  private dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: Rgb, a: number): void {
    if (a <= 0.01) return;
    ctx.fillStyle = css(c, a);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  private glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: Rgb, a: number): void {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(c, a));
    g.addColorStop(1, css(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** Un grand feu, et des braises qui montent plus haut que les arbres. */
  private embers(ctx: CanvasRenderingContext2D, p: Party, [x, y]: [number, number], size: number, up: number, t: number): void {
    const on = this.fade(t);
    this.glow(ctx, x, y - size * 0.06, size * 0.62, EMBER, on * (0.34 + 0.07 * Math.sin(t / 130) + 0.05 * Math.sin(t / 47)));
    for (let k = 0; k < 54; k++) {
      const life = 2600 + 1700 * hash(p.seed, k), u = ((t + life * hash(p.seed, k + 90)) % life) / life, side = hash(p.seed, k + 200) - 0.5;
      const sway = Math.sin(t / 420 + k * 1.7) * 0.05 * u;
      this.dot(ctx, x + size * (side * (0.16 + 0.5 * u) + sway), y - up * (0.04 + 1.05 * u), Math.max(0.7, size * 0.0085 * (1.3 - u)), k % 4 ? EMBER : GOLD, on * (1 - u) * 0.95);
    }
  }

  /** Des lanternes de papier, que toute la ville lâche en même temps. */
  private lanterns(ctx: CanvasRenderingContext2D, p: Party, [x, y]: [number, number], size: number, up: number, t: number): void {
    const warm: Rgb[] = [GOLD, EMBER, pale(p.color, 0.45)];
    for (let k = 0; k < 46; k++) {
      const start = 4200 * hash(p.seed, k + 40), u = (t - start) / (LASTS - start);
      if (u <= 0) continue;
      const a = hash(p.seed, k) * Math.PI * 2, far = Math.sqrt(hash(p.seed, k + 70)) * 0.85, c = warm[k % 3];
      const lx = x + size * (Math.cos(a) * far + 0.12 * Math.sin(t / 1300 + k) * u + 0.25 * u), ly = y + size * Math.sin(a) * far * 0.6 - up * 1.35 * u ** 0.85, r = Math.max(1.3, size * 0.017);
      const lit = Math.min(1, u * 9) * Math.min(1, (1 - u) * 3) * (0.86 + 0.14 * Math.sin(t / 160 + k * 2));
      this.glow(ctx, lx, ly, r * 4.2, c, 0.4 * lit);
      ctx.fillStyle = css(pale(c, 0.35), 0.95 * lit);
      ctx.fillRect(lx - r * 0.7, ly - r, r * 1.4, r * 1.9);
    }
  }

  /** Des fusées : elles montent, s'ouvrent, et retombent en étincelles. Plus l'âge avance, plus il y en a. */
  private rockets(ctx: CanvasRenderingContext2D, p: Party, [x, y]: [number, number], size: number, up: number, t: number): void {
    const count = Math.min(26, 11 + (p.age - 9) * 2), paints: Rgb[] = [GOLD, pale(p.color, 0.3), WHITE, [255, 120, 96], [134, 206, 236]], hues = p.age < 11 ? 3 : 5;
    for (let k = 0; k < count; k++) {
      const start = (LASTS - 3600) * (k / count) + 500 * hash(p.seed, k), u = t - start;
      if (u < 0 || u > 3000) continue;
      const bx = x + size * (hash(p.seed, k + 11) - 0.5) * 1.5, foot = y + size * 0.3 * (hash(p.seed, k + 12) - 0.5), top = y - up * (0.62 + 0.55 * hash(p.seed, k + 13)), c = paints[Math.floor(hash(p.seed, k + 14) * hues)];
      if (u < 800) {
        const v = 1 - (1 - u / 800) ** 2, hy = foot + (top - foot) * v;
        ctx.strokeStyle = css(GOLD, 0.6 * (1 - v * 0.6));
        ctx.lineWidth = Math.max(1, size * 0.008);
        ctx.beginPath();
        ctx.moveTo(bx, hy + size * 0.12 * (1 - v) + 3);
        ctx.lineTo(bx, hy);
        ctx.stroke();
        continue;
      }
      const v = (u - 800) / 2200, open = 1 - (1 - Math.min(1, v * 1.25)) ** 3, r = size * (0.2 + 0.19 * hash(p.seed, k + 15)), rays = 26, fall = size * 0.24 * v * v;
      if (v < 0.16) this.glow(ctx, bx, top, r * 1.7, pale(c, 0.5), 0.5 * (1 - v / 0.16));
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + hash(p.seed, k * 31), ring = i % 2 ? 1 : 0.62 + 0.1 * hash(k, i), blink = v > 0.55 && hash(i, Math.floor(u / 70)) > 0.6 ? 0.3 : 1;
        const ex = bx + Math.cos(a) * r * ring * open, ey = top + Math.sin(a) * r * ring * open + fall;
        this.dot(ctx, ex, ey, Math.max(0.8, size * 0.008 * (1 - v * 0.5)), c, blink * (1 - v) ** 1.2);
        if (v < 0.6) this.dot(ctx, bx + Math.cos(a) * r * ring * open * 0.86, top + Math.sin(a) * r * ring * open * 0.86 + fall * 0.7, Math.max(0.6, size * 0.005), c, 0.45 * (1 - v / 0.6));
      }
    }
  }

  /** Depuis l'âge numérique : des centaines de lumières qui volent ensemble et dessinent un anneau, une étoile, une fleur. */
  private swarm(ctx: CanvasRenderingContext2D, p: Party, [x, y]: [number, number], size: number, up: number, t: number): void {
    const n = 96, on = this.fade(t), cy = y - up * 0.98, r = Math.min(size, up * 1.05) * 0.42, turn = t / 5200;
    const forms = [() => 1, (a: number) => 0.55 + 0.45 * Math.abs(((a * 5) / (Math.PI * 2) + 100) % 1 - 0.5) * 2, (a: number) => 0.45 + 0.55 * Math.abs(Math.cos(a * 3))];
    const step = (t / 3600) % forms.length, now = Math.floor(step), k = Math.min(1, Math.max(0, (step - now - 0.6) / 0.4)), ease = k * k * (3 - 2 * k);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, d = forms[now](a) * (1 - ease) + forms[(now + 1) % forms.length](a) * ease;
      const px = x + Math.cos(a + turn) * d * r, py = cy + Math.sin(a + turn) * d * r * 0.92;
      this.dot(ctx, px, py, Math.max(0.9, size * 0.0075), i % 3 ? [156, 218, 255] : pale(p.color, 0.45), on * 0.92);
    }
  }
}
