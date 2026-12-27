import type { Camera } from './camera';

/**
 * Ce qui ne bouge pas, peint une fois et gardé : le terrain, les arbres, les routes, les champs, le sol des villes.
 *
 * Repeindre tout cela à chaque image prenait la moitié du temps d'un téléphone, alors que presque rien n'y change. Deux calques :
 * `under`, puis ce qui passe dessus (caravanes, bateaux), puis `ground`, la cour des villages : l'ordre du dessin ne change pas.
 * Les calques débordent de l'écran : on glisse la carte sans rien repeindre, par pas d'un pixel entier pour qu'elle reste nette.
 */
/** Rend vrai quand il manque encore quelque chose (un paysage qui se prépare) : on repeindra à l'image suivante. */
type Paint = (ctx: CanvasRenderingContext2D, cam: Camera) => boolean;
export interface StillPaint {
  under: Paint;
  /** Absent quand il n'y a rien à y peindre (vu de loin). */
  ground: Paint | null;
}
type Which = keyof StillPaint;
/** Ce que l'on regarde en ce moment. */
export interface StillView {
  cam: Camera;
  worldW: number;
  dpr: number;
  now: number;
  /** Ce qui oblige à repeindre tout de suite (la tribu choisie, par exemple). */
  firm: readonly unknown[];
  /** Ce qui peut attendre un peu (un champ jaunit en des jours). */
  soft: readonly unknown[];
}

const REST = 1500, ZOOM_REST = 220;
/** Ce qui déborde de chaque côté : une part du plus grand côté de l'écran, et jamais plus de tant de pixels (la mémoire). */
const EDGE = 0.13, MOST = 256;
/** En zoomant, on étire l'image déjà faite, au plus de tant. Un zoom très lent se repeint à chaque image : la netteté y clignoterait. */
const STRETCH = 1.3, SLOW_ZOOM = 0.004;

export class Still {
  private readonly sheets: Record<Which, { canvas: HTMLCanvasElement | null; blank: boolean; late: boolean }> = { under: { canvas: null, blank: true, late: false }, ground: { canvas: null, blank: true, late: false } };
  /** La caméra des calques, plus large que celle de l'écran. */
  private cam: Camera | null = null;
  private size: readonly number[] = [];
  private dpr = 0;
  private edge = 0;
  private at = -1e9;
  private firm: readonly unknown[] = [];
  private soft: readonly unknown[] = [];
  private last = { cx: 0, cy: 0, zoom: 0 };
  /** Le premier calque vient d'être refait ; le second le sera à l'image suivante, pour ne pas tout faire d'un coup. */
  private half = false;
  /** Où poser les calques : décalage en pixels, et étirement. */
  private put = { x: 0, y: 0, k: 1 };
  /** Il faut une image de plus : ce que l'on montre est étiré ou date un peu. */
  waiting = false;

  /** Prépare les calques, et rend le centre dont il faut se servir pour tout ce qui va dessus (calé sur un pixel entier du calque). */
  ready(v: StillView, paint: StillPaint): { cx: number; cy: number } {
    const { cam, worldW, dpr, now } = v, scale = cam.zoom * dpr, { last, sheets } = this;
    const moved: [number, number] = [turn(cam.cx - last.cx, worldW) * scale, (cam.cy - last.cy) * scale], rate = last.zoom ? Math.abs(Math.log(cam.zoom / last.zoom)) : 0;
    this.last = { cx: cam.cx, cy: cam.cy, zoom: cam.zoom };
    if (!this.holds(v, rate)) this.repaint(v, moved, rate > 0, paint);
    else if (this.half) this.fill('ground', paint.ground), (this.half = false);
    else if (sheets.under.late || sheets.ground.late) for (const w of ['under', 'ground'] as const) sheets[w].late && this.fill(w, paint[w]);
    else if (now - this.at > REST && !same(this.soft, v.soft)) this.fill('under', paint.under), (this.half = true), (this.at = now), (this.soft = v.soft);
    const L = this.cam!, k = cam.zoom / L.zoom, x = turn(L.cx - cam.cx, worldW) * scale, y = (L.cy - cam.cy) * scale;
    this.waiting = k !== 1 || this.half || sheets.under.late || sheets.ground.late || !same(this.soft, v.soft);
    if (k !== 1) return (this.put = { x, y, k }), { cx: cam.cx, cy: cam.cy };
    this.put = { x: Math.round(x), y: Math.round(y), k };
    // (Au pixel près, sans refaire le calcul quand il n'y a rien à caler : une carte immobile l'est vraiment.)
    return { cx: cam.cx + (x - this.put.x) / scale, cy: cam.cy + (y - this.put.y) / scale };
  }

  /** Les calques gardés conviennent-ils encore à cette vue ? */
  private holds({ cam, worldW, dpr, now, firm }: StillView, rate: number): boolean {
    const L = this.cam;
    if (!L || this.dpr !== dpr || !same(this.size, [cam.viewW, cam.viewH]) || !same(this.firm, firm)) return false;
    const k = cam.zoom / L.zoom, scale = cam.zoom * dpr, x = Math.abs(turn(L.cx - cam.cx, worldW)) * scale, y = Math.abs(L.cy - cam.cy) * scale, room = (side: number) => this.edge * k - 0.5 * (1 - k) * side * dpr;
    if (x > room(cam.viewW) || y > room(cam.viewH)) return false;
    // Dès que le zoom s'arrête, on repeint au net.
    return k === 1 || (k <= STRETCH && rate > SLOW_ZOOM && now - this.at <= ZOOM_REST);
  }

  private repaint({ cam, worldW, dpr, now, firm, soft }: StillView, moved: [number, number], zooming: boolean, paint: StillPaint): void {
    const scale = cam.zoom * dpr;
    // (Un calque plus large que la planète montrerait deux fois le même endroit.)
    this.edge = Math.max(0, Math.floor(Math.min(MOST, EDGE * Math.max(cam.viewW, cam.viewH) * dpr, (worldW * scale - cam.viewW * dpr) / 2)));
    Object.assign(this, { dpr, at: now, firm, soft, half: false, size: [cam.viewW, cam.viewH] });
    const L = (this.cam = Object.assign(Object.create(Object.getPrototypeOf(cam)) as Camera, cam)), more = (2 * this.edge) / dpr;
    (L.viewW = cam.viewW + more), (L.viewH = cam.viewH + more);
    // On prend de l'avance du côté où l'on va.
    const speed = Math.hypot(moved[0], moved[1]), lead = zooming || speed < 1.5 ? 0 : (0.7 * this.edge) / speed;
    L.cx += Math.round(moved[0] * lead) / scale;
    L.cy += Math.round(moved[1] * lead) / scale;
    this.fill('under', paint.under);
    this.fill('ground', paint.ground);
  }

  private fill(which: Which, paint: Paint | null): void {
    const sheet = this.sheets[which], { dpr, edge } = this, w = Math.round(this.size[0] * dpr) + 2 * edge, h = Math.round(this.size[1] * dpr) + 2 * edge;
    sheet.blank = !paint;
    sheet.late = false;
    if (!paint) return;
    const canvas = (sheet.canvas ??= document.createElement('canvas')), ctx = canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (canvas.width !== w || canvas.height !== h) (canvas.width = w), (canvas.height = h);
    else if (which === 'ground') ctx.clearRect(0, 0, w, h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    sheet.late = paint(ctx, this.cam!);
  }

  /** Pose l'un des deux calques sur la vue. */
  draw(ctx: CanvasRenderingContext2D, which: Which): void {
    const { canvas, blank } = this.sheets[which], { x, y, k } = this.put, { edge } = this;
    if (!canvas || blank) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (k === 1) ctx.drawImage(canvas, x - edge, y - edge);
    else ctx.drawImage(canvas, (this.size[0] * this.dpr) / 2 + x - (canvas.width / 2) * k, (this.size[1] * this.dpr) / 2 + y - (canvas.height / 2) * k, canvas.width * k, canvas.height * k);
    ctx.restore();
  }

  /** Une autre planète, une carte à thème ou la vue en relief : on rend la mémoire. */
  drop(): void {
    if (!this.cam) return;
    for (const s of Object.values(this.sheets)) {
      if (s.canvas) s.canvas.width = s.canvas.height = 0;
      (s.canvas = null), (s.blank = true), (s.late = false);
    }
    this.cam = null;
    this.waiting = this.half = false;
  }
}

/** L'écart le plus court autour de la planète. */
const turn = (d: number, W: number) => d - Math.round(d / W) * W;
const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((v, k) => Object.is(v, b[k]));
