import type { ClimateView } from '../climate/climate';
import type { FireView } from '../climate/fire';
import type { World } from '../world/world';
import type { RgbaImage } from './terrain';
import type { Camera } from './camera';

/** Dessine la carte (image du terrain) selon la caméra, avec raccord est-ouest. */
export class MapView {
  private image: HTMLCanvasElement | null = null;
  private overlay: HTMLCanvasElement | null = null;
  private overlayData: ImageData | null = null;
  private scale = 1;
  private worldW = 1;

  setTerrain(terrain: RgbaImage, terrainScale: number, worldW: number): void {
    const c = document.createElement('canvas');
    c.width = terrain.width;
    c.height = terrain.height;
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(terrain.data), terrain.width, terrain.height), 0, 0);
    this.image = c;
    this.scale = terrainScale;
    this.worldW = worldW;
  }

  /**
   * Calque des saisons, une case = un pixel, posé par-dessus le terrain :
   * neige, banquise, végétation jaunie par le froid ou la sécheresse.
   */
  setClimate(world: World, c: ClimateView, burnt?: Uint8Array): void {
    const { width: W, height: H } = world;
    if (!this.overlay || this.overlay.width !== W || this.overlay.height !== H) {
      this.overlay = document.createElement('canvas');
      this.overlay.width = W;
      this.overlay.height = H;
      this.overlayData = new ImageData(W, H);
    }
    const d = this.overlayData!.data;
    for (let i = 0; i < W * H; i++) {
      const o = i * 4;
      let r = 0, g = 0, b = 0, a = 0;
      if (world.elevation[i] < 0) {
        const ice = c.seaIce[i] / 255;
        if (ice > 0.02) (r = 232), (g = 238), (b = 244), (a = ice * 0.9);
      } else {
        const snow = c.snow[i] / 255;
        const lush = world.plants[i] / 255; // végétation possible ici
        const p = c.plants[i] / 255; // végétation actuelle
        if (lush > 0.15 && p < 0.55) {
          // Herbe et feuillage jaunis / bruns.
          (r = 150), (g = 120), (b = 70), (a = Math.min(0.55, (0.55 - p) * 1.1) * Math.min(1, lush * 1.5));
        }
        // Brûlis : sol noirci, qui reverdit peu à peu.
        const ash = burnt ? burnt[i] / 255 : 0;
        if (ash > 0.05) {
          const k = Math.min(0.7, ash * 0.75);
          r = r * (1 - k) + 38 * k;
          g = g * (1 - k) + 32 * k;
          b = b * (1 - k) + 28 * k;
          a = a + (1 - a) * k;
        }
        if (snow > 0.02) {
          const s = Math.min(1, snow * 1.2) * 0.9;
          r = r * (1 - s) + 240 * s;
          g = g * (1 - s) + 243 * s;
          b = b * (1 - s) + 247 * s;
          a = a + (1 - a) * s;
        }
      }
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = a * 255;
    }
    this.overlay.getContext('2d')!.putImageData(this.overlayData!, 0, 0);
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera, selected: [number, number] | null, fire: FireView | null = null, time = 0): void {
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, cam.viewW, cam.viewH);
    if (!this.image) return;

    const z = cam.zoom;
    const left = cam.viewW / 2 - cam.cx * z;
    const top = cam.viewH / 2 - cam.cy * z;
    const span = this.worldW * z;
    const drawW = this.image.width * (z / this.scale);
    const drawH = this.image.height * (z / this.scale);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Copies à gauche et à droite pour que la planète « fasse le tour ».
    let start = left - Math.ceil(left / span) * span;
    for (let x = start; x < cam.viewW; x += span) {
      ctx.drawImage(this.image, x, top, drawW, drawH);
      if (this.overlay) ctx.drawImage(this.overlay, x, top, drawW, drawH);
    }

    if (this.glow.size || (fire && fire.tiles.length)) this.drawFire(ctx, fire, left, top, span, z, time);

    if (selected) {
      const [tx, ty] = selected;
      start = left + tx * z;
      start -= Math.ceil(start / span) * span;
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      for (let x = start; x < cam.viewW; x += span) {
        const s = Math.max(z, 6);
        ctx.strokeRect(x + z / 2 - s / 2, top + ty * z + z / 2 - s / 2, s, s);
      }
    }
  }

  /**
   * Flammes vues récemment : un feu dure quelques jours de jeu, soit une fraction de seconde en accéléré.
   * On garde donc sa lueur à l'écran un moment, en l'estompant, pour qu'on ait le temps de le voir.
   */
  private readonly glow = new Map<number, { t: number; f: number }>();

  /** À appeler à chaque nouvel état reçu de la simulation. */
  setFire(fire: FireView, now: number): void {
    for (let k = 0; k < fire.tiles.length; k++) {
      if (fire.flame[k] > 0) this.glow.set(fire.tiles[k], { t: now, f: fire.flame[k] / 255 });
    }
  }

  /** Reste-t-il des lueurs à faire disparaître (il faut alors continuer d'animer) ? */
  get glowing(): boolean {
    return this.glow.size > 0;
  }

  /** Flammes (lueur orange qui vacille) et braises (rouge sombre). */
  private drawFire(ctx: CanvasRenderingContext2D, fire: FireView | null, left: number, top: number, span: number, z: number, time: number): void {
    const W = this.worldW;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const size = Math.max(z, 3);
    const H = ctx.canvas.height, CW = ctx.canvas.width;
    const at = (i: number, draw: (x: number, y: number) => void) => {
      const tx = i % W, ty = (i / W) | 0;
      let sx = left + (tx + 0.5) * z;
      sx -= Math.floor(sx / span) * span;
      const sy = top + (ty + 0.5) * z;
      if (sy < -40 || sy > H + 40) return;
      for (let x = sx; x < CW + 40; x += span) if (x > -40) draw(x, sy);
    };
    // Braises encore chaudes.
    if (fire) {
      for (let k = 0; k < fire.tiles.length; k++) {
        const e = fire.ember[k] / 255;
        if (fire.flame[k] > 0 || e <= 0.05) continue;
        // Braises : une lueur rouge diffuse, plus marquée au centre de la case.
        const r = Math.max(2, size * 0.5);
        at(fire.tiles[k], (x, y) => {
          const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, `rgba(210,60,20,${0.55 * e})`);
          grad.addColorStop(1, 'rgba(120,20,0,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(x - r, y - r, r * 2, r * 2);
        });
      }
    }
    // Flammes (actuelles ou vues il y a moins de 1,5 s).
    const FADE = 1500;
    for (const [i, g] of this.glow) {
      const age = time - g.t;
      if (age > FADE) {
        this.glow.delete(i);
        continue;
      }
      const fade = age < 100 ? 1 : 1 - (age - 100) / (FADE - 100);
      const f = g.f * fade;
      const flicker = 0.75 + 0.25 * Math.sin(time * 0.012 + i * 1.7);
      const r = Math.max(6, size * (0.6 + 0.5 * g.f) * (z < 6 ? 1.6 : 1));
      at(i, (x, y) => {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(255,220,120,${0.95 * flicker * fade})`);
        grad.addColorStop(0.4, `rgba(255,120,30,${0.7 * flicker * f})`);
        grad.addColorStop(1, 'rgba(200,40,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      });
    }
    ctx.restore();
  }
}
