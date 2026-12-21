/**
 * Caméra de la carte : centre (en cases) et zoom (pixels écran par case).
 * La carte se raccorde à l'est et à l'ouest ; verticalement, on reste dans les limites.
 */
export class Camera {
  cx = 0;
  cy = 0;
  zoom = 2;
  viewW = 1;
  viewH = 1;

  constructor(
    private readonly worldW: number,
    private readonly worldH: number,
  ) {
    this.cx = worldW / 2;
    this.cy = worldH / 2;
  }

  get minZoom(): number {
    // Au plus loin, on voit toute la hauteur de la planète.
    return Math.min(this.viewH / this.worldH, this.viewW / (this.worldW * 0.5));
  }
  /** Au plus près : un camp remplit l’écran d’un téléphone (la vue 3D permet de s'approcher davantage). */
  maxZoom = 480;

  setViewport(w: number, h: number): void {
    this.viewW = w;
    this.viewH = h;
    this.zoom = clamp(this.zoom, this.minZoom, this.maxZoom);
    this.clamp();
  }

  /** Vue de départ : toute la hauteur de la planète. */
  fit(): void {
    this.zoom = Math.max(this.minZoom, this.viewH / this.worldH);
    this.cx = this.worldW / 2;
    this.cy = this.worldH / 2;
    this.clamp();
  }

  screenToWorld(sx: number, sy: number): [number, number] {
    return [(sx - this.viewW / 2) / this.zoom + this.cx, (sy - this.viewH / 2) / this.zoom + this.cy];
  }

  panBy(dxScreen: number, dyScreen: number): void {
    this.cx -= dxScreen / this.zoom;
    this.cy -= dyScreen / this.zoom;
    this.clamp();
  }

  /** Zoome d'un facteur en gardant fixe le point (sx, sy) de l'écran. */
  zoomAt(factor: number, sx: number, sy: number): void {
    const [wx, wy] = this.screenToWorld(sx, sy);
    this.zoom = clamp(this.zoom * factor, this.minZoom, this.maxZoom);
    this.cx = wx - (sx - this.viewW / 2) / this.zoom;
    this.cy = wy - (sy - this.viewH / 2) / this.zoom;
    this.clamp();
  }

  private clamp(): void {
    this.cx = ((this.cx % this.worldW) + this.worldW) % this.worldW;
    const halfH = this.viewH / 2 / this.zoom;
    if (halfH * 2 >= this.worldH) this.cy = this.worldH / 2;
    else this.cy = clamp(this.cy, halfH, this.worldH - halfH);
  }
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
