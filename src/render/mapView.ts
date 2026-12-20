import type { RgbaImage } from './terrain';
import type { Camera } from './camera';

/** Dessine la carte (image du terrain) selon la caméra, avec raccord est-ouest. */
export class MapView {
  private image: HTMLCanvasElement | null = null;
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
    for (let x = start; x < cam.viewW; x += span) ctx.drawImage(this.image, x, top, drawW, drawH);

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
