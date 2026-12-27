import { CALLINGS, type CallingId } from '../society/callings';
import type { FigureView } from '../society/figures';
import { iconPath } from '../ui/icons';
import type { Project } from './politics';

/**
 * Au-dessus d'une grande figure, un médaillon avec le signe de ce qu'elle fait, à plat comme en relief : on la trouve dans une foule.
 * Doré pour qui est connu chez soi, avec un second filet pour qui l'est partout, et du laurier pour une légende.
 */
export const FIGURES_FROM = 26;
const NAMES_FROM = 90;
/** Ceux dont le nom est déjà écrit au-dessus d'un médaillon. */
export const namedAbove = (figures: FigureView[], zoom: number): ReadonlySet<number> => new Set(zoom < NAMES_FROM ? [] : figures.filter((f) => f.died < 0).map((f) => f.who));
const paths = new Map<CallingId, Path2D>();
const signOf = (id: CallingId) => paths.get(id) ?? (paths.set(id, iconPath(CALLINGS[id].icon)), paths.get(id)!);

export const medalRadius = (zoom: number, rank: number) => Math.min(13, 6.5 + zoom * 0.025) * (1 + 0.1 * (rank - 1));
/** Où est son médaillon, au-dessus de sa tête. */
const above = (at: [number, number], zoom: number, r: number): [number, number] => [at[0], at[1] - Math.min(38, 7 + zoom * 0.1) - r];

/** Celles que l'on voit, de la moins connue à la plus connue (qui passe devant). */
function shown(project: Project, zoom: number, figures: FigureView[], ids: ArrayLike<number>, xs: ArrayLike<number>, ys: ArrayLike<number>): { f: FigureView; x: number; y: number; r: number }[] {
  const live = new Map<number, FigureView>();
  if (zoom >= FIGURES_FROM) for (const f of figures) if (f.died < 0) live.set(f.who, f);
  const out: { f: FigureView; x: number; y: number; r: number }[] = [];
  for (let k = 0; live.size && k < ids.length; k++) {
    const f = live.get(ids[k]);
    if (!f) continue;
    live.delete(f.who);
    const at = project(xs[k], ys[k]);
    if (!at) continue;
    const r = medalRadius(zoom, f.rank), [x, y] = above(at, zoom, r);
    out.push({ f, x, y, r });
  }
  return out.sort((a, b) => a.f.rank - b.f.rank);
}

export function drawFigures(ctx: CanvasRenderingContext2D, project: Project, zoom: number, figures: FigureView[], ids: ArrayLike<number>, xs: ArrayLike<number>, ys: ArrayLike<number>, w: number, h: number): void {
  const list = shown(project, zoom, figures, ids, xs, ys).filter((q) => q.x > -40 && q.y > -40 && q.x < w + 40 && q.y < h + 40);
  if (!list.length) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.font = "600 13px 'Familjen Grotesk', system-ui, sans-serif";
  for (const { f, x, y, r } of list) {
    // La petite pointe qui dit de qui l'on parle.
    ctx.fillStyle = '#2a2119';
    ctx.beginPath();
    ctx.moveTo(x - 0.34 * r, y + 0.9 * r);
    ctx.lineTo(x, y + 1.5 * r);
    ctx.lineTo(x + 0.34 * r, y + 0.9 * r);
    ctx.fill();
    if (f.rank === 3) laurel(ctx, x, y, r);
    disc(ctx, x, y, r, '#2a2119');
    ctx.strokeStyle = '#e2a64b';
    ctx.lineWidth = Math.max(1.4, 0.16 * r);
    ctx.stroke();
    if (f.rank >= 2) {
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, r + 2.6, 0, Math.PI * 2);
      ctx.stroke();
    }
    const s = (1.16 * r) / 24;
    ctx.save();
    ctx.translate(x - 12 * s, y - 12 * s);
    ctx.scale(s, s);
    ctx.strokeStyle = '#f3e6cb';
    ctx.lineWidth = 2.2;
    ctx.stroke(signOf(f.calling));
    ctx.restore();
    if (zoom < NAMES_FROM) continue;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20,17,13,0.85)';
    ctx.strokeText(f.name, x, y - r - 7);
    ctx.fillStyle = '#f0c987';
    ctx.fillText(f.name, x, y - r - 7);
  }
  ctx.restore();
}
function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function laurel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = '#9fb667';
  for (const side of [1, -1]) for (let k = 0; k < 5; k++) {
    const a = Math.PI / 2 + side * (0.45 + k * 0.42), q = r + 4;
    ctx.beginPath();
    ctx.ellipse(x + q * Math.cos(a), y + q * Math.sin(a), 0.36 * r, 0.15 * r, a + side * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Le médaillon sous le doigt : qui est-ce (-1 : aucun) ? */
export function figureAt(project: Project, zoom: number, figures: FigureView[], ids: ArrayLike<number>, xs: ArrayLike<number>, ys: ArrayLike<number>, sx: number, sy: number): number {
  let best = -1, near = Infinity;
  for (const { f, x, y, r } of shown(project, zoom, figures, ids, xs, ys)) {
    const d = Math.hypot(x - sx, y - sy);
    if (d < Math.max(16, r + 4) && d <= near) (near = d), (best = f.who);
  }
  return best;
}
