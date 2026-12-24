import type { Camera } from './camera';

/** Où l'on veut regarder. */
export interface Aim {
  cx: number;
  cy: number;
  zoom: number;
}

const RHO = 1.3;

/**
 * Un vol de la caméra vers un autre endroit : elle prend de la hauteur, traverse, et redescend,
 * pour qu'on comprenne toujours où l'on est (trajet de van Wijk et Nuij, 2003).
 */
export class Flight {
  private from: Aim | null = null;
  private to: Aim | null = null;
  private start = 0;
  private ms = 1;
  private path: (t: number) => [number, number] = () => [0, 1];

  get active(): boolean {
    return this.to !== null;
  }

  stop(): void {
    this.to = null;
  }

  /** @param pace 1 : vite, pour répondre à un clic ; plus grand : lentement, pour le cinéma. */
  go(cam: Camera, aim: Aim, worldW: number, now: number, pace = 1): void {
    const zoom = Math.max(cam.minZoom, Math.min(cam.maxZoom, aim.zoom));
    let dx = aim.cx - cam.cx;
    dx -= Math.round(dx / worldW) * worldW;
    this.from = { cx: cam.cx, cy: cam.cy, zoom: cam.zoom };
    this.to = { cx: cam.cx + dx, cy: aim.cy, zoom };
    this.start = now;
    // Largeurs de la vue au départ et à l'arrivée, et distance à parcourir, en cases.
    const w0 = cam.viewW / cam.zoom, w1 = cam.viewW / zoom, u1 = Math.hypot(dx, aim.cy - cam.cy);
    let length: number;
    if (u1 < w0 * 1e-3 + 1e-6) {
      const k = w1 < w0 ? -1 : 1;
      length = Math.abs(Math.log(w1 / w0)) / RHO;
      this.path = (t) => [t, w0 * Math.exp(k * RHO * t * length)];
    } else {
      const r2 = RHO * RHO;
      const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * u1 * u1) / (2 * w0 * r2 * u1);
      const b1 = (w1 * w1 - w0 * w0 - r2 * r2 * u1 * u1) / (2 * w1 * r2 * u1);
      const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
      length = (r1 - r0) / RHO;
      this.path = (t) => {
        const s = r0 + RHO * t * length;
        return [(w0 / (r2 * u1)) * (Math.cosh(r0) * Math.tanh(s) - Math.sinh(r0)), (w0 * Math.cosh(r0)) / Math.cosh(s)];
      };
    }
    this.ms = Math.max(250, Math.min(1700, 250 + length * 260)) * pace;
    // Qui préfère moins de mouvement arrive tout de suite.
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) this.ms = 1;
  }

  /** Avance la caméra ; vrai tant que le vol dure. */
  step(cam: Camera, now: number): boolean {
    const { from, to } = this;
    if (!from || !to) return false;
    const raw = Math.max(0, Math.min(1, (now - this.start) / this.ms));
    const t = raw < 0.5 ? 2 * raw * raw : 1 - (2 - 2 * raw) ** 2 / 2;
    const [u, w] = this.path(t);
    const end = raw >= 1;
    cam.zoom = end ? to.zoom : cam.viewW / w;
    cam.cx = end ? to.cx : from.cx + (to.cx - from.cx) * u;
    cam.cy = end ? to.cy : from.cy + (to.cy - from.cy) * u;
    cam.panBy(0, 0);
    if (end) this.to = null;
    return true;
  }
}
