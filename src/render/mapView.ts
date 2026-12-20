import type { ClimateView } from '../climate/climate';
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
  setClimate(world: World, c: ClimateView): void {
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

  draw(ctx: CanvasRenderingContext2D, cam: Camera, selected: [number, number] | null): void {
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
}
