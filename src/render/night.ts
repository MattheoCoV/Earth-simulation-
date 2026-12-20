import { Sun, sunDegrees } from '../climate/sun';
import type { Camera } from './camera';

/** Une source de lumière dans la nuit (feu de camp, branche enflammée, incendie). */
export interface Light {
  x: number;
  y: number;
  /** Rayon en cases, et rayon minimum à l'écran (pour qu'un feu reste visible de loin, comme les villes vues de l'espace). */
  r: number;
  minPx: number;
  strength: number;
}

/** Couleur par laquelle on multiplie l'image, selon la hauteur du soleil (degrés). */
const SKY: [number, number, number, number][] = [
  // [hauteur, r, g, b]
  [-9, 92, 106, 164], // nuit : bleu sombre (un peu de clair de lune)
  [-4, 150, 128, 176], // crépuscule : mauve
  [0, 238, 186, 158], // soleil couchant : rose orangé
  [5, 255, 232, 200], // lumière dorée
  [12, 255, 255, 255], // plein jour : aucune teinte
];

function skyColor(deg: number, out: number[]): void {
  if (deg <= SKY[0][0]) return void out.splice(0, 3, SKY[0][1], SKY[0][2], SKY[0][3]);
  for (let k = 1; k < SKY.length; k++) {
    if (deg <= SKY[k][0]) {
      const a = SKY[k - 1], b = SKY[k];
      const t = (deg - a[0]) / (b[0] - a[0]);
      out[0] = a[1] + (b[1] - a[1]) * t;
      out[1] = a[2] + (b[2] - a[2]) * t;
      out[2] = a[3] + (b[3] - a[3]) * t;
      return;
    }
  }
  out[0] = out[1] = out[2] = 255;
}

/**
 * Le jour et la nuit sur la carte : la limite entre le jour et la nuit avance d'est en ouest,
 * courbée selon la saison, avec l'aube et le crépuscule colorés. La nuit, les feux éclairent
 * autour d'eux.
 *
 * Technique : un petit « masque » de couleurs (une valeur pour 4×4 cases) calculé à chaque image,
 * agrandi en douceur à la taille de l'écran ; on y ajoute la lumière des feux, puis on multiplie
 * l'image de la carte par ce masque (assombrir sans cacher les détails).
 */
export class NightLayer {
  /** Force de l'effet, 0 (rien) .. 1 : passe en douceur de l'un à l'autre quand on change de vitesse. */
  strength = 0;
  private mask: HTMLCanvasElement | null = null;
  private maskData: ImageData | null = null;
  private screen = document.createElement('canvas');
  private sun: Sun | null = null;
  private readonly rgb = [255, 255, 255];
  /** Résolution du calque à l'écran (une demi-résolution suffit : tout y est flou). */
  private static readonly RES = 0.5;

  /** Rapproche la force de l'effet de sa cible ; renvoie vrai tant que la transition n'est pas finie. */
  ease(target: number, dtMs: number): boolean {
    const k = 1 - Math.exp(-dtMs / 250);
    this.strength += (target - this.strength) * k;
    if (Math.abs(target - this.strength) < 0.01) this.strength = target;
    return this.strength !== target;
  }

  /** Calcule les couleurs du ciel pour l'instant `tick` sur toute la planète. */
  update(tick: number, worldW: number, worldH: number): void {
    const MW = Math.max(1, Math.round(worldW / 4)), MH = Math.max(1, Math.round(worldH / 4));
    if (!this.mask || this.mask.width !== MW || this.mask.height !== MH) {
      this.mask = document.createElement('canvas');
      this.mask.width = MW;
      this.mask.height = MH;
      this.maskData = new ImageData(MW, MH);
    }
    if (!this.sun || this.sun.worldW !== worldW || this.sun.worldH !== worldH) this.sun = new Sun(worldW, worldH);
    const sun = this.sun.at(tick);
    const d = this.maskData!.data;
    const s = this.strength;
    const c = this.rgb;
    for (let my = 0; my < MH; my++) {
      const y = ((my + 0.5) / MH) * worldH;
      for (let mx = 0; mx < MW; mx++) {
        skyColor(sunDegrees(sun.height(((mx + 0.5) / MW) * worldW, y)), c);
        const o = (my * MW + mx) * 4;
        d[o] = 255 + (c[0] - 255) * s;
        d[o + 1] = 255 + (c[1] - 255) * s;
        d[o + 2] = 255 + (c[2] - 255) * s;
        d[o + 3] = 255;
      }
    }
    this.mask.getContext('2d')!.putImageData(this.maskData!, 0, 0);
  }

  /** Assombrissement en un point pour l'instant du dernier `update` (0 = plein jour, ~0,6 = nuit). */
  darknessAt(x: number, y: number): number {
    if (!this.sun || this.strength <= 0) return 0;
    skyColor(sunDegrees(this.sun.height(x, y)), this.rgb);
    return (1 - (this.rgb[0] + this.rgb[1] + this.rgb[2]) / 765) * this.strength;
  }

  /** Assombrit l'image déjà dessinée, sauf autour des lumières. */
  draw(ctx: CanvasRenderingContext2D, cam: Camera, worldW: number, worldH: number, lights: Light[]): void {
    if (!this.mask || this.strength <= 0) return;
    const R = NightLayer.RES;
    const w = Math.max(1, Math.round(cam.viewW * R)), h = Math.max(1, Math.round(cam.viewH * R));
    if (this.screen.width !== w || this.screen.height !== h) {
      this.screen.width = w;
      this.screen.height = h;
    }
    const s = this.screen.getContext('2d')!;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = 'source-over';
    s.fillStyle = '#fff';
    s.fillRect(0, 0, w, h);
    s.setTransform(R, 0, 0, R, 0, 0);
    s.imageSmoothingEnabled = true;
    s.imageSmoothingQuality = 'high';
    const z = cam.zoom;
    const left = cam.viewW / 2 - cam.cx * z;
    const top = cam.viewH / 2 - cam.cy * z;
    const span = worldW * z;
    for (let x = left - Math.ceil(left / span) * span; x < cam.viewW; x += span) s.drawImage(this.mask, x, top, span, worldH * z);

    // Les feux éclairent : la lumière éclaircit le masque autour d'eux.
    s.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      let dx = l.x - cam.cx;
      if (dx > worldW / 2) dx -= worldW;
      if (dx < -worldW / 2) dx += worldW;
      const sx = cam.viewW / 2 + dx * z, sy = cam.viewH / 2 + (l.y - cam.cy) * z;
      const r = Math.max(l.minPx, l.r * z);
      if (sx < -r || sy < -r || sx > cam.viewW + r || sy > cam.viewH + r) continue;
      const g = s.createRadialGradient(sx, sy, 0, sx, sy, r);
      const a = Math.min(1, l.strength);
      g.addColorStop(0, `rgba(255,190,120,${0.95 * a})`);
      g.addColorStop(0.35, `rgba(255,150,80,${0.55 * a})`);
      g.addColorStop(1, 'rgba(255,120,60,0)');
      s.fillStyle = g;
      s.fillRect(sx - r, sy - r, r * 2, r * 2);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.screen, 0, 0, cam.viewW, cam.viewH);
    ctx.restore();
  }
}
