import type { TribeView } from '../agents/people';
import type { Rgb } from '../render/mapModes';
import { territoryOutlines } from '../render/territoryLayer';

/** Ce que la petite carte montre à cet instant. */
export interface MiniScene {
  W: number;
  H: number;
  /** Le terrain et les saisons, vus du ciel. */
  terrain: HTMLCanvasElement | null;
  seasons: HTMLCanvasElement | null;
  /** À qui est chaque case (-1 : personne), et la couleur de chacun sur la carte choisie. */
  land: Int16Array | null;
  colors: Map<number, Rgb>;
  tribes: TribeView[];
  armies: Iterable<{ x: number; y: number; view: { tribe: number } }>;
  /** Le peuple que l'on a choisi (-1 : aucun). */
  own: number;
  /** Les quatre coins de l'écran, posés sur la planète. */
  frame: [number, number][];
}

/** Un appel : quelque chose arrive là. */
interface Ping {
  x: number;
  y: number;
  bad: boolean;
  at: number;
}
const PING_MS = 2600;

/**
 * Où tombent les quatre coins de l'écran sur la planète ? `project` donne l'écran pour un point de la planète ; autour de ce que l'on
 * regarde, à plat, en relief ou carte tournée, c'est une affaire de règle de trois : on la mesure, puis on la retourne.
 */
export function cornersOf(project: (x: number, y: number) => [number, number] | null, cx: number, cy: number, zoom: number, w: number, h: number): [number, number][] {
  // (Un grand pas, des deux côtés : en relief, une colline juste là fausserait la mesure.)
  const step = (0.3 * Math.min(w, h)) / zoom, a0 = project(cx - step, cy), a = project(cx + step, cy), b0 = project(cx, cy - step), b = project(cx, cy + step);
  if (!a0 || !a || !b0 || !b) return [];
  const o = [w / 2, h / 2], ax = (a[0] - a0[0]) / (2 * step), ay = (a[1] - a0[1]) / (2 * step), bx = (b[0] - b0[0]) / (2 * step), by = (b[1] - b0[1]) / (2 * step), det = ax * by - ay * bx;
  if (Math.abs(det) < 1e-6) return [];
  return ([[0, 0], [w, 0], [w, h], [0, h]] as const).map(([sx, sy]) => {
    const dx = sx - o[0], dy = sy - o[1];
    return [cx + (dx * by - dy * bx) / det, cy + (dy * ax - dx * ay) / det];
  });
}

/** Le morceau de planète montré : son centre et sa largeur, en cases (il est deux fois moins haut). */
export interface Patch {
  cx: number;
  cy: number;
  span: number;
}
/** De près, on montre toujours au moins cela : les voisins, leurs frontières, et une armée avant qu'elle arrive. */
const NEAREST = 52;
/** On montre cinq fois ce que l'on voit déjà, jusqu'à la planète entière. */
export function patchOf(frame: [number, number][], cx: number, cy: number, W: number, H: number): Patch {
  const wide = frame.length < 4 ? 0 : Math.max(...frame.map((p) => p[0])) - Math.min(...frame.map((p) => p[0]));
  const span = Math.max(NEAREST, Math.min(W, wide * 5)), half = (span * H) / W / 2;
  return { cx, cy: Math.max(half, Math.min(H - half, cy)), span };
}

/** Voit-on déjà presque toute la planète ? Alors la petite carte ne sert à rien. (Deux seuils, pour qu'elle ne clignote pas entre les deux.) */
export function seesAll(frame: [number, number][], W: number, H: number, was: boolean): boolean {
  if (frame.length < 4) return false;
  const span = (k: 0 | 1) => Math.max(...frame.map((p) => p[k])) - Math.min(...frame.map((p) => p[k]));
  return span(0) >= W * (was ? 0.5 : 0.6) || span(1) >= H * (was ? 0.8 : 0.95);
}

const FONT = "'Familjen Grotesk', system-ui, sans-serif";
const DARK = 'rgba(20,17,13,0.88)', PAPER = '#f6ecd8', GOLD = '#efb94f', RED = '#e8573a';

/** La petite carte, dans le coin : à qui est la terre autour de ce que l'on regarde, où sont les villes et les armées. On y touche pour y aller. */
export class MiniMap {
  /** Il faut aller là. `drag` : le doigt glisse encore. */
  onGo: ((x: number, y: number, drag: boolean) => void) | null = null;
  private readonly ctx: CanvasRenderingContext2D;
  private lands: { path: Path2D; tribe: number }[] = [];
  private lastLand: Int16Array | null = null;
  private landAt = -1e9;
  private pings: Ping[] = [];
  private far = false;
  private at: Patch | null = null;
  private world: [number, number] = [1, 1];
  private held = false;
  private gliding = false;
  private drawnAt = -1e9;
  on = true;

  constructor(private readonly el: HTMLCanvasElement) {
    this.ctx = el.getContext('2d')!;
    const go = (e: PointerEvent, drag: boolean) => {
      const r = el.getBoundingClientRect(), p = this.at, [W, H] = this.world;
      if (!p) return;
      const x = p.cx + ((e.clientX - r.left) / r.width - 0.5) * p.span, y = p.cy + ((e.clientY - r.top) / r.height - 0.5) * ((p.span * H) / W);
      this.onGo?.(((x % W) + W) % W, Math.max(0, Math.min(H, y)), drag);
    };
    el.addEventListener('pointerdown', (e) => {
      this.held = true;
      el.setPointerCapture(e.pointerId);
      go(e, false);
    });
    el.addEventListener('pointermove', (e) => this.held && go(e, true));
    for (const end of ['pointerup', 'pointercancel']) el.addEventListener(end, () => (this.held = false));
  }

  /** Quelque chose arrive là : un cercle s'ouvre. */
  ping(x: number, y: number, bad: boolean, now: number): void {
    this.pings = [...this.pings.filter((p) => now - p.at < PING_MS && Math.hypot(p.x - x, p.y - y) > 1), { x, y, bad, at: now }].slice(-8);
  }

  /** Un appel est en cours : il faut encore dessiner, même si rien d'autre ne bouge. */
  get busy(): boolean {
    return !this.el.hidden && (this.gliding || this.pings.length > 0);
  }

  /** Une autre planète. */
  clear(): void {
    this.pings = [];
    this.lands = [];
    this.lastLand = null;
    this.at = null;
  }

  /** Les frontières, refaites quand les terres ont changé, au plus une fois toutes les deux secondes. */
  private survey(s: MiniScene, now: number): void {
    if (!s.land || s.land === this.lastLand || now - this.landAt < 2000) return;
    this.lastLand = s.land;
    this.landAt = now;
    this.lands = territoryOutlines(s.land, s.W, s.H).map((o) => {
      const path = new Path2D();
      for (const l of o.loops) {
        for (let k = 0; k < l.length; k += 2) k ? path.lineTo(l[k], l[k + 1]) : path.moveTo(l[0], l[1]);
        path.closePath();
      }
      return { path, tribe: o.tribe };
    });
  }

  draw(s: MiniScene, cx: number, cy: number, now: number, moved: boolean): void {
    const { W, H } = s;
    this.world = [W, H];
    const far = seesAll(s.frame, W, H, this.far), hide = !this.on || far;
    this.far = far;
    if (this.el.hidden !== hide) this.el.hidden = hide;
    this.pings = this.pings.filter((p) => now - p.at < PING_MS);
    // Sans mouvement, six images par seconde suffisent.
    if (hide || (!moved && !this.gliding && !this.pings.length && now - this.drawnAt < 160)) return;
    const cssW = this.el.clientWidth, cssH = this.el.clientHeight;
    if (!cssW) return;
    this.drawnAt = now;
    // (Tant que le doigt la tient, la petite carte ne bouge pas : sinon elle fuirait sous lui.)
    const p = this.held && this.at ? this.at : this.glide(patchOf(s.frame, cx, cy, W, H), W);
    this.survey(s, now);
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), w = Math.round(cssW * dpr), h = Math.round(cssH * dpr), g = this.ctx, k = w / p.span;
    if (this.el.width !== w || this.el.height !== h) (this.el.width = w), (this.el.height = h);
    const left = p.cx - p.span / 2, top = p.cy - h / k / 2;
    /** Sur la petite carte, du côté de la planète où l'on regarde. */
    const X = (x: number) => (x - Math.round((x - p.cx) / W) * W - left) * k, Y = (y: number) => (y - top) * k;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.fillStyle = '#101a2a';
    g.fillRect(0, 0, w, h);
    const copies = [-W, 0, W].filter((d) => left < d + W && left + p.span > d);
    for (const d of copies) for (const img of [s.terrain, s.seasons]) if (img) g.drawImage(img, (d - left) * k, -top * k, W * k, H * k);
    // Un peu de nuit par-dessus : les couleurs des peuples ressortent.
    g.fillStyle = 'rgba(20,17,13,0.28)';
    g.fillRect(0, 0, w, h);
    g.lineJoin = 'round';
    for (const d of copies) {
      g.setTransform(k, 0, 0, k, (d - left) * k, -top * k);
      for (const l of this.lands) {
        const c = s.colors.get(l.tribe);
        if (!c) continue;
        g.fillStyle = `rgba(${c.join(',')},${l.tribe === s.own ? 0.5 : 0.3})`;
        g.fill(l.path);
        g.strokeStyle = `rgba(${c.join(',')},0.95)`;
        g.lineWidth = ((l.tribe === s.own ? 1.8 : 1.1) * dpr) / k;
        g.stroke(l.path);
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.towns(s, X, Y, w, h, dpr);
    // Les armées en marche : de petits losanges rouges.
    for (const a of s.armies) {
      const x = X(a.x), y = Y(a.y), r = 3 * dpr;
      g.beginPath();
      g.moveTo(x, y - r), g.lineTo(x + r, y), g.lineTo(x, y + r), g.lineTo(x - r, y);
      g.closePath();
      g.fillStyle = RED;
      g.strokeStyle = DARK;
      g.lineWidth = dpr;
      g.fill(), g.stroke();
    }
    for (const q of this.pings) this.call(q, X(q.x), Y(q.y), w, h, dpr, Math.max(0, now - q.at) / PING_MS);
    // Ce que l'on regarde.
    if (s.frame.length === 4)
      for (const [width, color] of [[3, 'rgba(20,17,13,0.6)'], [1.4, PAPER]] as const) {
        g.beginPath();
        s.frame.forEach(([x, y], n) => (n ? g.lineTo((x - left - Math.round((cx - p.cx) / W) * W) * k, Y(y)) : g.moveTo((x - left - Math.round((cx - p.cx) / W) * W) * k, Y(y))));
        g.closePath();
        g.lineWidth = width * dpr;
        g.strokeStyle = color;
        g.stroke();
      }
  }

  /** La petite carte rejoint ce que l'on regarde sans sauter. */
  private glide(to: Patch, W: number): Patch {
    const p = this.at, dx = p ? to.cx - p.cx - Math.round((to.cx - p.cx) / W) * W : 0;
    this.gliding = !!p && Math.hypot(dx, to.cy - p.cy) + Math.abs(to.span - p.span) > to.span * 0.004;
    return (this.at = !p || !this.gliding ? to : { cx: p.cx + dx * 0.3, cy: p.cy + (to.cy - p.cy) * 0.3, span: p.span + (to.span - p.span) * 0.3 });
  }

  /** Les villes et les camps, et le nom des plus grandes quand il y a la place. */
  private towns(s: MiniScene, X: (x: number) => number, Y: (y: number) => number, w: number, h: number, dpr: number): void {
    const g = this.ctx, taken: [number, number, number, number][] = [];
    const seen = s.tribes.filter((t) => t.population > 0).map((t) => ({ t, x: X(t.campX), y: Y(t.campY), r: (t.city ? 1.7 + Math.min(2.6, Math.sqrt(t.population) / 15) : 1.5) * dpr })).filter((o) => o.x > -9 && o.x < w + 9 && o.y > -9 && o.y < h + 9);
    seen.sort((a, b) => a.t.population - b.t.population);
    const dot = (x: number, y: number, r: number, fill: string) => {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fillStyle = fill;
      g.fill();
    };
    for (const { t, x, y, r } of seen) {
      dot(x, y, r + dpr, DARK);
      dot(x, y, r, t.city ? PAPER : `rgb(${t.color.join(',')})`);
      if (t.id === s.own) {
        g.beginPath();
        g.arc(x, y, r + 2.8 * dpr, 0, 7);
        g.lineWidth = 1.5 * dpr;
        g.strokeStyle = GOLD;
        g.stroke();
      }
    }
    g.font = `600 ${10.5 * dpr}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    let names = 0;
    for (const { t, x, y, r } of [...seen].reverse().sort((a, b) => Number(b.t.id === s.own) - Number(a.t.id === s.own))) {
      if (names >= 6 || !(t.city || t.id === s.own)) continue;
      const name = t.city || t.name, tw = g.measureText(name).width, cxx = Math.max(tw / 2 + 3 * dpr, Math.min(w - tw / 2 - 3 * dpr, x)), y0 = y + r + 2 * dpr, box: [number, number, number, number] = [cxx - tw / 2, y0, cxx + tw / 2, y0 + 11 * dpr];
      if (box[3] > h || taken.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue;
      taken.push(box);
      names++;
      g.lineWidth = 2.6 * dpr;
      g.strokeStyle = DARK;
      g.strokeText(name, cxx, y0);
      g.fillStyle = t.id === s.own ? GOLD : PAPER;
      g.fillText(name, cxx, y0);
    }
  }

  /** Un appel : un cercle qui s'ouvre, ou une flèche au bord si c'est plus loin que la petite carte. */
  private call(q: Ping, x: number, y: number, w: number, h: number, dpr: number, k: number): void {
    const g = this.ctx, color = q.bad ? `rgba(240,104,72,${1 - k})` : `rgba(244,196,98,${1 - k})`, m = 6 * dpr;
    if (x >= 0 && x <= w && y >= 0 && y <= h) {
      g.beginPath();
      g.arc(x, y, (2 + 13 * Math.sqrt((k * 2) % 1)) * dpr, 0, 7);
      g.lineWidth = 1.7 * dpr;
      g.strokeStyle = color;
      g.stroke();
      return;
    }
    const a = Math.atan2(y - h / 2, x - w / 2), ex = Math.max(m, Math.min(w - m, x)), ey = Math.max(m, Math.min(h - m, y));
    g.save();
    g.translate(ex, ey);
    g.rotate(a);
    g.beginPath();
    g.moveTo(4.5 * dpr, 0), g.lineTo(-3.5 * dpr, -4 * dpr), g.lineTo(-3.5 * dpr, 4 * dpr);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.restore();
  }
}
