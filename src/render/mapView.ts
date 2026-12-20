import type { ClimateView } from '../climate/climate';
import type { FireView } from '../climate/fire';
import type { World } from '../world/world';
import type { RgbaImage } from './terrain';
import type { Camera } from './camera';
import type { Light } from './night';

/** Dessine la carte (image du terrain) selon la caméra, avec raccord est-ouest. */
export class MapView {
  private image: HTMLCanvasElement | null = null;
  private overlay: HTMLCanvasElement | null = null;
  private overlayData: ImageData | null = null;
  private territory: HTMLCanvasElement | null = null;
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

  /** Recopie une image couvrant toute la planète (terrain, calque du climat), avec ses copies à l'est et à l'ouest. */
  private blit(ctx: CanvasRenderingContext2D, cam: Camera, img: HTMLCanvasElement, scale: number): void {
    const z = cam.zoom;
    const left = cam.viewW / 2 - cam.cx * z;
    const top = cam.viewH / 2 - cam.cy * z;
    const span = this.worldW * z;
    const drawW = img.width * (z / scale);
    const drawH = img.height * (z / scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Copies à gauche et à droite pour que la planète « fasse le tour ».
    for (let x = left - Math.ceil(left / span) * span; x < cam.viewW; x += span) ctx.drawImage(img, x, top, drawW, drawH);
  }

  /** Le fond : terrain vu du ciel. */
  drawTerrain(ctx: CanvasRenderingContext2D, cam: Camera): void {
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, cam.viewW, cam.viewH);
    if (this.image) this.blit(ctx, cam, this.image, this.scale);
  }

  /** Les saisons par-dessus (neige, herbe jaunie, brûlis), y compris sur les arbres. */
  drawOverlay(ctx: CanvasRenderingContext2D, cam: Camera): void {
    if (this.overlay) this.blit(ctx, cam, this.overlay, 1);
  }

  /**
   * Les territoires : une teinte légère de la couleur de la tribu, plus marquée sur les bords.
   * Visibles seulement de loin (de près, on voit le paysage).
   */
  setTerritory(world: World, owner: Int16Array, tribes: { id: number; color: [number, number, number] }[]): void {
    const { width: W, height: H } = world;
    if (!this.territory || this.territory.width !== W || this.territory.height !== H) {
      this.territory = document.createElement('canvas');
      this.territory.width = W;
      this.territory.height = H;
    }
    const img = new ImageData(W, H);
    const d = img.data;
    const colors = new Map(tribes.map((t) => [t.id, t.color]));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const o = owner[i];
        const c = o >= 0 ? colors.get(o) : undefined;
        if (!c) continue;
        const edge =
          owner[y * W + ((x + 1) % W)] !== o || owner[y * W + ((x + W - 1) % W)] !== o || (y > 0 && owner[i - W] !== o) || (y < H - 1 && owner[i + W] !== o);
        const k = i * 4;
        d[k] = c[0];
        d[k + 1] = c[1];
        d[k + 2] = c[2];
        d[k + 3] = edge ? 170 : 70;
      }
    }
    this.territory.getContext('2d')!.putImageData(img, 0, 0);
  }

  drawTerritory(ctx: CanvasRenderingContext2D, cam: Camera): void {
    if (!this.territory || cam.zoom > 40) return;
    // On l'efface en douceur en approchant.
    ctx.globalAlpha = cam.zoom < 20 ? 1 : (40 - cam.zoom) / 20;
    this.blit(ctx, cam, this.territory, 1);
    ctx.globalAlpha = 1;
  }

  /** Le cadre de la case touchée. */
  drawSelection(ctx: CanvasRenderingContext2D, cam: Camera, selected: [number, number] | null): void {
    if (!selected) return;
    const z = cam.zoom;
    const left = cam.viewW / 2 - cam.cx * z;
    const top = cam.viewH / 2 - cam.cy * z;
    const span = this.worldW * z;
    const [tx, ty] = selected;
    let start = left + tx * z;
    start -= Math.ceil(start / span) * span;
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    for (let x = start; x < cam.viewW; x += span) {
      const s = Math.max(z, 6);
      ctx.strokeRect(x + z / 2 - s / 2, top + ty * z + z / 2 - s / 2, s, s);
    }
  }

  /** Flammes et braises des incendies (lueurs, par-dessus la nuit). */
  drawFires(ctx: CanvasRenderingContext2D, cam: Camera, fire: FireView | null, time: number): void {
    if (!this.glow.size && !(fire && fire.tiles.length)) return;
    const z = cam.zoom;
    this.drawFire(ctx, fire, cam.viewW / 2 - cam.cx * z, cam.viewH / 2 - cam.cy * z, this.worldW * z, z, time);
  }

  /** Lumières des incendies pour la nuit. */
  fireLights(cam: Camera, out: Light[]): void {
    const W = this.worldW;
    const x0 = cam.cx - cam.viewW / 2 / cam.zoom - 2, x1 = cam.cx + cam.viewW / 2 / cam.zoom + 2;
    const y0 = cam.cy - cam.viewH / 2 / cam.zoom - 2, y1 = cam.cy + cam.viewH / 2 / cam.zoom + 2;
    let n = 0;
    for (const [i, g] of this.glow) {
      const tx = (i % W) + 0.5, ty = Math.floor(i / W) + 0.5;
      if (ty < y0 || ty > y1) continue;
      let dx = tx - cam.cx;
      if (dx > W / 2) dx -= W;
      if (dx < -W / 2) dx += W;
      if (cam.cx + dx < x0 || cam.cx + dx > x1) continue;
      out.push({ x: tx, y: ty, r: 0.9, minPx: 5, strength: 0.5 + 0.5 * g.f });
      if (++n > 500) return;
    }
  }

  /** Fumée des incendies, vue de près. */
  drawFireSmoke(ctx: CanvasRenderingContext2D, cam: Camera, time: number): void {
    const z = cam.zoom;
    if (z < 40 || !this.glow.size) return;
    const W = this.worldW;
    for (const [i, g] of this.glow) {
      const age = time - g.t;
      const fade = age < 100 ? 1 : Math.max(0, 1 - (age - 100) / 1400);
      let dx = (i % W) + 0.5 - cam.cx;
      if (dx > W / 2) dx -= W;
      if (dx < -W / 2) dx += W;
      const sx = cam.viewW / 2 + dx * z, sy = cam.viewH / 2 + (Math.floor(i / W) + 0.5 - cam.cy) * z;
      if (sx < -z || sy < -z || sx > cam.viewW + z || sy > cam.viewH + z * 2) continue;
      for (let k = 0; k < 6; k++) {
        const p = (time / 4000 + k / 6 + (i % 7) / 7) % 1;
        const r = (0.08 + 0.35 * p) * z;
        ctx.fillStyle = `rgba(70,66,64,${0.22 * (1 - p) * fade * (0.5 + 0.5 * g.f)})`;
        ctx.beginPath();
        ctx.arc(sx + (p * 0.5 + Math.sin(k * 2.3 + i) * 0.2) * z, sy - p * 0.9 * z, r, 0, Math.PI * 2);
        ctx.fill();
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
      // De près, la lueur s'adoucit et on voit des flammes une à une.
      const close = z >= 40 ? Math.min(1, (z - 40) / 60) : 0;
      at(i, (x, y) => {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(255,220,120,${0.95 * flicker * fade * (1 - 0.6 * close)})`);
        grad.addColorStop(0.4, `rgba(255,120,30,${0.7 * flicker * f * (1 - 0.5 * close)})`);
        grad.addColorStop(1, 'rgba(200,40,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        if (close > 0) this.tongues(ctx, x, y, z, i, f * close, time);
      });
    }
    ctx.restore();
  }

  /** Des langues de feu éparpillées sur la case qui brûle (vue de près). */
  private tongues(ctx: CanvasRenderingContext2D, cx: number, cy: number, z: number, i: number, f: number, time: number): void {
    const n = Math.round(6 + 18 * f);
    for (let k = 0; k < n; k++) {
      const hx = hash01(i * 131 + k * 7), hy = hash01(i * 71 + k * 13 + 5);
      const x = cx + (hx - 0.5) * z * 0.95, y = cy + (hy - 0.5) * z * 0.95;
      const flick = 0.7 + 0.3 * Math.sin(time * 0.02 + k * 1.9 + i);
      const h = (0.03 + 0.05 * hash01(i + k * 977)) * z * flick * (0.5 + f), w = h * 0.38;
      const sway = Math.sin(time * 0.011 + k + i) * w * 0.5;
      for (const [col, sc] of [['rgba(255,100,20,0.75)', 1], ['rgba(255,220,120,0.85)', 0.55]] as const) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x - w * sc, y);
        ctx.quadraticCurveTo(x - w * sc, y - h * sc * 0.6, x + sway, y - h * sc);
        ctx.quadraticCurveTo(x + w * sc, y - h * sc * 0.6, x + w * sc, y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

/** Hasard reproductible (0..1) à partir d'un entier. */
function hash01(n: number): number {
  let h = Math.imul(n ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
