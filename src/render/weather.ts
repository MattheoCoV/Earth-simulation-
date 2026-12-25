import type { ClimateView } from '../climate/climate';
import type { World } from '../world/world';
import type { Camera } from './camera';

/** L'averse qui tombe au centre de l'écran, 0..1 (rien si l'on est trop haut pour la voir), et si c'est de la neige. */
export function showerAt(cam: Camera, world: World, climate: ClimateView | null, gameTick: number): { force: number; snow: boolean } {
  const W = world.width, x = ((Math.floor(cam.cx) % W) + W) % W, y = Math.max(0, Math.min(world.height - 1, Math.floor(cam.cy))), i = y * W + x;
  if (!climate || cam.zoom <= 22 || world.elevation[i] < 0) return { force: 0, snow: false };
  const rain = climate.rain[i] / 255, snow = climate.temperature[i] - 64 < 1;
  // Les averses vont et viennent : plus la semaine est humide, plus elles durent.
  const hour = gameTick + i * 7.3;
  const phase = 0.5 + 0.25 * Math.sin(hour * 0.21) + 0.25 * Math.sin(hour * 0.057 + 1.3);
  return { force: rain > 0.2 && phase < rain * 0.9 ? Math.min(1, (rain - 0.1) * 1.4) * Math.min(1, (cam.zoom - 22) / 38) : 0, snow };
}

/**
 * La météo vue de près : des averses (traits de pluie penchés par le vent) ou de la neige qui tombe,
 * au-dessus de l'endroit regardé. Plus la semaine est pluvieuse, plus il pleut d'heures dans la journée.
 * Rien n'est stocké : la place de chaque goutte se calcule à partir de son numéro et du temps.
 */
export class WeatherLayer {
  /** Vrai tant qu'il pleut ou neige à l'écran (il faut alors redessiner). */
  active = false;
  /** Force de l'averse en cours, 0..1 (adoucie pour ne pas apparaître d'un coup). */
  private level = 0;
  private snowy = false;

  draw(ctx: CanvasRenderingContext2D, cam: Camera, world: World, climate: ClimateView | null, gameTick: number, now: number, dt: number): void {
    const shower = showerAt(cam, world, climate, gameTick), target = shower.force;
    if (target > 0) this.snowy = shower.snow;
    // On entre et on sort de l'averse en une seconde environ.
    this.level += (target - this.level) * Math.min(1, dt / 900);
    this.active = this.level > 0.02 || target > 0;
    if (this.level <= 0.02) return;

    const w = cam.viewW, h = cam.viewH;
    const t = now / 1000;
    const hash = (n: number) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    ctx.save();
    if (this.snowy) {
      const n = Math.round(260 * this.level);
      ctx.fillStyle = 'rgba(245, 248, 255, 0.85)';
      for (let k = 0; k < n; k++) {
        const size = 1.2 + 2.2 * hash(k + 3);
        const fall = 22 + 30 * hash(k + 7);
        const sway = Math.sin(t * (0.6 + hash(k + 11)) + k) * 14;
        const px = (((hash(k) * w + sway + t * 10) % w) + w) % w;
        const py = (hash(k + 1) * h + t * fall) % h;
        ctx.globalAlpha = 0.5 + 0.5 * hash(k + 5);
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Un voile gris : le ciel s'assombrit sous l'averse.
      ctx.fillStyle = `rgba(40, 48, 58, ${0.18 * this.level})`;
      ctx.fillRect(0, 0, w, h);
      const n = Math.round(420 * this.level);
      const wind = 0.28;
      ctx.strokeStyle = 'rgba(200, 215, 230, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k < n; k++) {
        const speed = 650 + 350 * hash(k + 2);
        const len = 10 + 12 * hash(k + 4);
        const py = (hash(k + 1) * (h + 60) + t * speed) % (h + 60) - 30;
        const px = (((hash(k) * (w + 80) + py * wind) % (w + 80)) + (w + 80)) % (w + 80) - 40;
        ctx.moveTo(px, py);
        ctx.lineTo(px + len * wind, py + len);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
