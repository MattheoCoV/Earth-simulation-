import type { PeopleView, TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Line } from '../modern/lines';
import { carsOn, flights, poseAt, roadTrack, trackOf, trainsOn, type Flight, type Rolling, type Track } from '../modern/tracks';
import type { Waterways } from '../world/waterways';
import type { Camera } from './camera';
import { asphalt, roadsFrom, groundOf } from './ages';
import { avenues, streetLamps, type Avenues } from './avenues';
import { sizeOfMonument } from './civic';
import { fieldsNow } from './fields';
import { YARD_TURN } from './mills';
import { ventsOf } from './modern-shapes';
import { parkedCars } from './pavement';
import { homeKind } from './town-shapes';
import { localHour } from '../climate/sun';
import { candles, drawnScape } from './townscape';
import { streetColor, villagePlan } from './village';

/**
 * Ce que les temps modernes ajoutent à la carte : des rails et des trains, des fils, des autoroutes, des voitures, des avions,
 * la fumée des cheminées, et des villes qui ne s'éteignent plus la nuit.
 */
type RGB = [number, number, number];
/** La même inclinaison que les bâtiments (voir building-sprites.ts). */
const UP = Math.cos(0.62), OVER = Math.sin(0.62);
export interface Map2D {
  cam: Camera;
  v: PeopleView;
  worldW: number;
  waters: Waterways;
  /** Temps d'animation, arrêté en pause. */
  time: number;
  /** L'heure de la partie. */
  tick?: number;
}
const sx = (cam: Camera, x: number, W: number) => {
  let dx = x - cam.cx;
  dx -= Math.round(dx / W) * W;
  return cam.viewW / 2 + dx * cam.zoom;
};
const sy = (cam: Camera, y: number) => cam.viewH / 2 + (y - cam.cy) * cam.zoom;
const css = (c: RGB, k = 1) => `rgb(${c.map((v) => Math.round(Math.min(255, v * k))).join()})`;

/** Les couleurs des voitures et des wagons. */
export const PAINT: RGB[] = [[196, 60, 48], [224, 222, 214], [52, 62, 82], [212, 168, 60], [92, 122, 98], [40, 40, 44], [138, 156, 176]];
export const paintOf = (tone: number): RGB => PAINT[Math.floor(tone * PAINT.length) % PAINT.length];
/** À quel moment d'une ville moderne on en est : de quoi choisir la machine en tête de train. */
export const railAge = (a: TribeView, b: TribeView): 'vapeur' | 'electrique' | 'rapide' => (a.modern.fast || b.modern.fast ? 'rapide' : a.modern.steam && b.modern.steam ? 'vapeur' : 'electrique');
export const alive = (l: Line, tribes: TribeView[]) => tribes[l.a]?.population > 0 && tribes[l.b]?.population > 0;

/** Tracés déjà dessinés, en cases. */
const drawn = new WeakMap<Track, { all: Path2D; left: Path2D; right: Path2D }>();
function shapesOf(t: Track): { all: Path2D; left: Path2D; right: Path2D } {
  let d = drawn.get(t);
  if (d) return d;
  const side = (off: number) => {
    const p = new Path2D();
    t.path.forEach((_, k) => {
      const q = poseAt(t, t.at[k], false, off);
      if (k) p.lineTo(q.x, q.y);
      else p.moveTo(q.x, q.y);
    });
    return p;
  };
  drawn.set(t, (d = { all: side(0), left: side(-1), right: side(1) }));
  return d;
}
function sidesOf(t: Track, gauge: number): Path2D {
  const key = `${gauge}`, kept = sided.get(t) ?? new Map<string, Path2D>();
  sided.set(t, kept);
  let p = kept.get(key);
  if (p) return p;
  p = new Path2D();
  for (const off of [-gauge, gauge])
    t.path.forEach((_, k) => {
      const q = poseAt(t, t.at[k], false, off);
      if (k) p!.lineTo(q.x, q.y);
      else p!.moveTo(q.x, q.y);
    });
  kept.set(key, p);
  return p;
}
const sided = new WeakMap<Track, Map<string, Path2D>>();

/** Les rues d'une ville, prêtes à dessiner : rangées par largeur, leur sol, leurs arbres. */
interface Paved {
  lanes: [number, Path2D][];
  all: Path2D;
  main: Path2D;
  yards: Path2D;
  trees: [Path2D, Path2D, Path2D];
}
const paved = new WeakMap<Avenues, Paved>();
function pavedOf(plan: Avenues): Paved {
  let d = paved.get(plan);
  if (d) return d;
  const by = new Map<number, Path2D>(), all = new Path2D(), main = new Path2D(), yards = new Path2D(), trees: Paved['trees'] = [new Path2D(), new Path2D(), new Path2D()];
  for (const { pts, w } of plan.lanes)
    for (let k = 0; k < pts.length; k++) {
      if (!k) {
        all.moveTo(...pts[0]);
        continue;
      }
      all.lineTo(...pts[k]);
      const wide = Math.round(((w[k] + w[k - 1]) / 2) * 200) / 200, p = by.get(wide) ?? new Path2D();
      by.set(wide, p);
      p.moveTo(...pts[k - 1]), p.lineTo(...pts[k]);
      if (wide >= 0.05) main.moveTo(...pts[k - 1]), main.lineTo(...pts[k]);
    }
  const disc = (p: Path2D, x: number, y: number, r: number, flat = 1) => (p.moveTo(x + r, y), p.ellipse(x, y, r, r * flat, 0, 0, Math.PI * 2));
  for (const [x, y, r] of plan.yards) disc(yards, x, y, r * 1.05, 0.86);
  for (const [x, y] of plan.trees) {
    const r = 0.013 + 0.009 * hash(Math.round(x * 200), Math.round(y * 200));
    disc(trees[0], x + 0.008, y + 0.005, r * 1.05, 0.7), disc(trees[1], x, y - r * 0.7, r), disc(trees[2], x - r * 0.25, y - r * 1.05, r * 0.6);
  }
  paved.set(plan, (d = { lanes: [...by], all, main, yards, trees }));
  return d;
}
const DIRT: RGB = [178, 150, 110], KERB: RGB = [134, 110, 76];
/** Les rues hors du bourg, et le sol foulé autour d'elles (voir avenues.ts). */
export function drawAvenues(ctx: CanvasRenderingContext2D, s: Map2D): void {
  const { cam, v, worldW: W } = s, z = cam.zoom;
  if (z < 16) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const t of v.tribes) {
    if (t.population <= 0 || !t.village) continue;
    const x0 = sx(cam, t.campX, W), y0 = sy(cam, t.campY), far = 5 * z;
    if (x0 < -far || y0 < -far || x0 > cam.viewW + far || y0 > cam.viewH + far) continue;
    const plan = avenues(t, v.tribes, v.monuments, s.waters);
    if (!plan.lanes.length) continue;
    const d = pavedOf(plan), modern = t.modern.era >= 11, stone = t.better.paved + (asphalt(t) ? 1 : 0);
    ctx.save();
    ctx.translate(x0, y0);
    ctx.scale(z, z);
    if (modern) {
      // Le sol de la ville : de moins en moins d'herbe à mesure que l'on approche de la rue.
      const soil = groundOf(t).join();
      for (const [wide, a] of [[0.44, 0.22], [0.27, 0.3]]) (ctx.strokeStyle = `rgba(${soil},${a})`), (ctx.lineWidth = wide), ctx.stroke(d.all);
      ctx.fillStyle = `rgba(${soil},0.45)`;
      ctx.fill(d.yards);
    }
    for (const [color, more] of [[KERB, 0.01], [DIRT, 0]] as [RGB, number][]) {
      ctx.strokeStyle = css(streetColor(color, more ? (stone > 1 ? stone : 0.6 * stone) : stone));
      for (const [w, path] of d.lanes) (ctx.lineWidth = Math.max(1 / z, w + more)), ctx.stroke(path);
    }
    if (stone > 1 && z >= 60) {
      ctx.setLineDash([0.03, 0.03]);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(222,216,196,0.7)';
      ctx.lineWidth = 0.004;
      ctx.stroke(d.main);
      ctx.setLineDash([]);
      ctx.lineCap = 'round';
    }
    if (modern && z >= 30) [['rgba(20,26,12,0.3)', 0], ['rgb(66,98,46)', 1], ['rgb(98,132,64)', 2]].forEach(([c, k]) => ((ctx.fillStyle = c as string), ctx.fill(d.trees[k as number])));
    ctx.restore();
  }
  ctx.restore();
}

/** Les voies, au sol, sous les bâtiments. */
export function drawTracks(ctx: CanvasRenderingContext2D, s: Map2D): void {
  const { cam, v, worldW: W } = s, z = cam.zoom;
  if (z < 4 || !v.lines.length) return;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (const kind of ['route', 'rail', 'fil'] as const)
    for (const l of v.lines) {
      if (l.kind !== kind || !alive(l, v.tribes) || l.built < 0.03) continue;
      if (kind === 'fil' && z < 34) continue;
      const t = trackNow(l, v, W, s.waters), [x0] = t.path[0];
      ctx.save();
      ctx.translate(sx(cam, x0, W) - x0 * z, sy(cam, 0));
      ctx.scale(z, z);
      // Un chantier avance depuis la ville qui le paie ; une ligne coupée a un trou au milieu.
      if (l.cut) ctx.setLineDash([t.len * 0.42, t.len * 0.16]);
      else if (l.built < 1) ctx.setLineDash([t.len * l.built, t.len]);
      const { all } = shapesOf(t), stroke = (path: Path2D, w: number, color: string) => {
        ctx.lineWidth = Math.max(0.6 / z, w);
        ctx.strokeStyle = color;
        ctx.stroke(path);
      };
      if (kind === 'route') {
        stroke(all, Math.max(0.086, 3 / z), 'rgb(128,126,120)');
        stroke(all, Math.max(0.074, 2.2 / z), 'rgb(74,74,78)');
        if (z >= 30) {
          stroke(all, 0.008, 'rgb(150,152,140)');
          if (l.built >= 1 && !l.cut) {
            ctx.setLineDash([0.03, 0.04]);
            stroke(sidesOf(t, 0.02), 0.003, 'rgba(236,234,222,0.8)');
          }
        }
      } else if (kind === 'rail') {
        if (z < 30) {
          // De loin, le signe des cartes : un trait noir et ses tirets clairs.
          stroke(all, 2.6 / z, 'rgba(38,34,32,0.9)');
          if (l.built >= 1 && !l.cut) {
            ctx.setLineDash([6 / z, 6 / z]);
            stroke(all, 1.1 / z, 'rgba(232,226,212,0.95)');
          }
        } else {
          stroke(all, 0.05, 'rgb(124,114,102)');
          if (l.built >= 1 && !l.cut) ctx.setLineDash([0.009, 0.016]);
          stroke(all, 0.034, 'rgb(84,64,46)');
          ctx.setLineDash(l.cut ? [t.len * 0.42, t.len * 0.16] : l.built < 1 ? [t.len * l.built, t.len] : []);
          stroke(sidesOf(t, 0.0105), 0.0036, 'rgb(176,178,184)');
        }
      }
      ctx.restore();
      if (kind === 'fil') poles(ctx, cam, t, W, l);
    }
  ctx.restore();
}

/** Des poteaux tous les pas, un fil qui pend entre eux. */
function poles(ctx: CanvasRenderingContext2D, cam: Camera, t: Track, W: number, l: Line): void {
  const z = cam.zoom, GAP = 0.17, H = 0.075 * z, n = Math.floor((t.len * l.built) / GAP);
  let last: [number, number] | null = null;
  ctx.lineCap = 'round';
  for (let k = 0; k <= n; k++) {
    if (l.cut && Math.abs(k / n - 0.5) < 0.08) {
      last = null;
      continue;
    }
    const p = poseAt(t, k * GAP), x = sx(cam, p.x, W), y = sy(cam, p.y);
    if (x < -60 || y < -60 || x > cam.viewW + 60 || y > cam.viewH + 60) {
      last = [x, y - H];
      continue;
    }
    ctx.strokeStyle = 'rgb(82,62,44)';
    ctx.lineWidth = Math.max(0.8, 0.007 * z);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - H);
    ctx.moveTo(x - 0.016 * z, y - H * 0.88);
    ctx.lineTo(x + 0.016 * z, y - H * 0.88);
    ctx.stroke();
    if (last) {
      ctx.strokeStyle = 'rgba(40,36,34,0.7)';
      ctx.lineWidth = Math.max(0.5, 0.002 * z);
      ctx.beginPath();
      ctx.moveTo(last[0], last[1] + H * 0.12);
      ctx.quadraticCurveTo((x + last[0]) / 2, (y - H + last[1]) / 2 + H * 0.4, x, y - H * 0.88);
      ctx.stroke();
    }
    last = [x, y - H];
  }
}

/** Un bloc posé sur la carte, long de L et large de w, haut de h (en pixels), le nez vers (dx, dy). */
function crate(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, L: number, w: number, h: number, color: RGB, base = 0): void {
  const c: [number, number][] = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [x + (dx * a * L) / 2 - (dy * b * w) / 2, y + (dy * a * L) / 2 + (dx * b * w) / 2 - base]);
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = c[k], [bx, by] = c[(k + 1) % 4], my = (ay + by) / 2 - (y - base);
    if (my <= 0) continue;
    ctx.fillStyle = css(color, 0.62 + 0.16 * Math.min(1, my / (L / 2)));
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx, by - h);
    ctx.lineTo(ax, ay - h);
    ctx.fill();
  }
  ctx.fillStyle = css(color);
  ctx.beginPath();
  for (const [a, b] of c) ctx.lineTo(a, b - h);
  ctx.fill();
}

/** Une voiture, un wagon, une locomotive. */
function vehicle(ctx: CanvasRenderingContext2D, x: number, y: number, r: Rolling, z: number): void {
  const { dx, dy, tone } = r, box = (L: number, w: number, h: number, color: RGB, base = 0, along = 0) => crate(ctx, x + dx * along * z, y + dy * along * z, dx, dy, L * z, w * z, h * z, color, base * z);
  switch (r.kind) {
    case 'auto':
      box(0.036, 0.017, 0.008, paintOf(tone), 0.003);
      return box(0.02, 0.015, 0.007, [70, 92, 104], 0.011, -0.002);
    case 'camion':
      box(0.05, 0.02, 0.02, [226, 222, 212], 0.004, -0.008);
      return box(0.014, 0.019, 0.016, paintOf(tone), 0.004, 0.026);
    case 'loco':
      box(0.064, 0.022, 0.01, [150, 50, 42], 0.004);
      box(0.044, 0.018, 0.014, [44, 44, 48], 0.014, 0.008);
      return box(0.018, 0.026, 0.026, [44, 44, 48], 0.014, -0.022);
    case 'wagon':
      box(0.066, 0.026, 0.026, tone < 0.5 ? [116, 66, 48] : [78, 92, 74], 0.006);
      return box(0.066, 0.02, 0.003, [86, 82, 80], 0.032);
    default:
      // Rames électriques, puis trains rapides au nez pointu.
      box(0.07, 0.026, 0.028, tone < 0.5 ? [206, 208, 210] : [58, 96, 128], 0.005);
      return box(0.072, 0.0265, 0.007, [54, 62, 76], 0.016);
  }
}

/** Trains, voitures et camions. */
export function drawTraffic(ctx: CanvasRenderingContext2D, s: Map2D): void {
  const { cam, v, worldW: W } = s, z = cam.zoom;
  if (z < 30) return;
  const seen = (x: number, y: number) => x > -20 && y > -20 && x < cam.viewW + 20 && y < cam.viewH + 20, roll: { y: number; x: number; r: Rolling }[] = [];
  const put = (list: Rolling[]) => {
    for (const r of list) {
      const x = sx(cam, r.x, W), y = sy(cam, r.y);
      if (seen(x, y)) roll.push({ x, y, r });
    }
  };
  for (const list of traffic(v, W, s.waters, s.time)) put(list);
  roll.sort((a, b) => a.y - b.y);
  for (const { x, y, r } of roll) vehicle(ctx, x, y, r, z);
  // La vapeur des locomotives reste derrière elles.
  for (const { x, y, r } of roll) {
    if (r.kind !== 'loco') continue;
    for (let k = 0; k < 9; k++) {
      const a = (s.time / 1800 + k / 9) % 1, d = a * 0.4;
      ctx.fillStyle = `rgba(232,228,222,${0.55 * (1 - a) * Math.min(1, a * 8)})`;
      ctx.beginPath();
      ctx.arc(x + (0.022 * r.dx - d * r.dx) * z, y - (0.05 + a * 0.12) * z + (0.022 - d) * r.dy * z, (0.01 + 0.035 * a) * z, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
const laid = new WeakMap<PeopleView, Map<Line, Track>>();
/** La voie d'une ligne, cherchée une seule fois par état du monde. */
export function trackNow(l: Line, v: PeopleView, W: number, waters: Waterways): Track {
  let now = laid.get(v);
  if (!now) laid.set(v, (now = new Map()));
  let track = now.get(l);
  if (!track) now.set(l, (track = trackOf(l, v.tribes, v.monuments, W, waters)));
  return track;
}
type Moving = Rolling[] & { track?: Track; old?: boolean };
let rolled: { v: PeopleView | null; time: number; list: Moving[] } = { v: null, time: -1, list: [] };
/** Tout ce qui roule en ce moment entre les villes, ligne par ligne. (La carte, puis ses phares, le demandent à la même image.) */
export function traffic(v: PeopleView, W: number, waters: Waterways, time: number): Moving[] {
  if (rolled.v !== v || rolled.time !== time) rolled = { v, time, list: allMoving(v, W, waters, time) };
  return rolled.list;
}
function allMoving(v: PeopleView, W: number, waters: Waterways, time: number): Moving[] {
  const out: Moving[] = [], add = (track: Track, list: Rolling[], old = false) => out.push(Object.assign(list, { track, old }));
  for (const l of v.lines) {
    if (l.built < 1 || l.cut || !alive(l, v.tribes)) continue;
    const A = v.tribes[l.a], B = v.tribes[l.b];
    if (l.kind === 'fil' || l.kind === 'fibre') continue;
    const track = trackNow(l, v, W, waters);
    if (l.kind === 'rail') add(track, trainsOn(track, l.a * 31 + l.b, time, railAge(A, B)));
    else add(track, carsOn(track, l.a * 57 + l.b, time, 3 + 5 * Math.max(A.modern.cars, B.modern.cars), 0.021, 0.62));
  }
  // Sur les routes d'avant, à mesure que les gens ont des voitures.
  for (const t of v.tribes)
    if (t.population > 0 && t.modern.cars > 0.12)
      for (const [o, use] of roadsFrom(t, v.tribes, W)) {
        const track = use > 0.15 ? roadTrack(t, o, W, waters) : null;
        if (track) add(track, carsOn(track, t.id * 71 + o.id, time, 2.2 * t.modern.cars * use * (o.modern.open ? 1 : 0.5), 0.011, 0.38), true);
      }
  // Et en ville, de la maison au travail.
  for (const t of v.tribes)
    if (t.population > 0 && t.modern.cars > 0.12) avenues(t, v.tribes, v.monuments, waters).routes.forEach((track, k) => add(track, carsOn(track, t.id * 83 + k, time, 1.6 * t.modern.cars, 0.012, 0.3), true));
  // Celles qui ne vont nulle part, au bord du trottoir.
  for (const t of v.tribes) if (t.population > 0 && t.modern.cars > 0.12) out.push(parkedCars(t, villagePlan(t, waters)));
  return out;
}

/** La fumée des cheminées, que le vent pousse vers l'est. */
export function drawWorksSmoke(ctx: CanvasRenderingContext2D, s: Map2D): void {
  const { cam, v, worldW: W } = s, z = cam.zoom;
  if (z < 12) return;
  for (const m of v.monuments) {
    if (!m.works || m.built < 1 || m.ruin || m.works.run < 0.08) continue;
    const x0 = sx(cam, m.x, W), y0 = sy(cam, m.y), size = sizeOfMonument(m) * z;
    if (x0 < -3 * z || y0 < -2 * z || x0 > cam.viewW + z || y0 > cam.viewH + 3 * z) continue;
    const c = Math.cos(YARD_TURN), n = Math.sin(YARD_TURN);
    ventsOf(m.culture.tradition, m.works.id).forEach(([px, h, pz, force], j) => {
      if (!force) return;
      const x = x0 + (px * c + pz * n) * size, y = y0 - h * UP * size + (pz * c - px * n) * OVER * size, thick = force * Math.min(1, 0.35 + m.works!.run), puffs = z >= 30 ? 9 : 5;
      for (let k = 0; k < puffs; k++) {
        const a = (s.time / 7000 + k / puffs + hash(j, 5) + m.x) % 1, r = (0.04 + 0.32 * a) * size * (0.7 + 0.5 * thick);
        ctx.fillStyle = `rgba(74,70,68,${0.34 * thick * (1 - a) * Math.min(1, a * 9)})`;
        ctx.beginPath();
        ctx.arc(x + (a * 1.6 + 0.08 * Math.sin(k * 2.1)) * size, y - (a * 0.95 + 0.1 * Math.sin(a * 5 + k)) * size, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
  // Les grandes villes industrielles vivent sous un voile brun.
  for (const t of v.tribes) {
    if (t.population <= 0 || t.modern.smog < 0.12) continue;
    const x = sx(cam, t.campX, W), y = sy(cam, t.campY), r = (t.reach + 1.3) * z;
    if (x < -r || y < -r || x > cam.viewW + r || y > cam.viewH + r) continue;
    const g = ctx.createRadialGradient(x + 0.3 * z, y - 0.1 * z, 0, x + 0.3 * z, y - 0.1 * z, r), a = Math.min(0.42, 0.55 * t.modern.smog);
    g.addColorStop(0, `rgba(126,108,78,${a})`);
    g.addColorStop(0.6, `rgba(126,110,84,${a * 0.7})`);
    g.addColorStop(1, 'rgba(126,112,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r + z, 2 * r);
  }
}

/** Le câble de l'échelle du ciel, bien plus haut que le dessin du bâtiment : jusqu'où on le voit (en cases), et où en sont ses cabines (0 en bas, 1 là-haut). */
export const CABLE = 9;
export const cabins = (time: number): number[] => [0, 1, 2].map((k) => {
  const a = (time / 60000 + k / 3) % 1;
  return k === 1 ? 1 - a : a;
});
function skyCables(ctx: CanvasRenderingContext2D, s: Map2D): void {
  const { cam, v, worldW: W } = s, z = cam.zoom;
  if (z < 12) return;
  for (const m of v.monuments) {
    if (m.works?.id !== 'echelle' || m.built < 1 || m.ruin) continue;
    const size = sizeOfMonument(m) * z, x = sx(cam, m.x, W), foot = sy(cam, m.y) - 2.1 * UP * size, high = CABLE * UP * z;
    if (x < -z || x > cam.viewW + z || foot < 0 || foot - high > cam.viewH) continue;
    const g = ctx.createLinearGradient(0, foot, 0, foot - high);
    g.addColorStop(0, 'rgba(236,234,226,0.95)');
    g.addColorStop(0.5, 'rgba(236,234,226,0.55)');
    g.addColorStop(1, 'rgba(236,234,226,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = Math.max(1, 0.03 * size);
    ctx.beginPath();
    ctx.moveTo(x, foot);
    ctx.lineTo(x, foot - high);
    ctx.stroke();
    if (m.works.run < 0.08) continue;
    const c = v.tribes[m.tribe].color, r = Math.max(1.2, 0.07 * size);
    for (const a of cabins(s.time)) {
      ctx.fillStyle = `rgba(${c.join()},${Math.min(1, 1.7 * (1 - a))})`;
      ctx.beginPath();
      ctx.ellipse(x, foot - a * high, r, 1.5 * r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Les avions et leur ombre, et le câble de l'échelle du ciel. */
export function drawFlights(ctx: CanvasRenderingContext2D, s: Map2D): void {
  const { cam, v, worldW: W } = s, z = cam.zoom;
  skyCables(ctx, s);
  if (z < 10) return;
  for (const f of flights(v.monuments, W, s.time)) drawPlane(ctx, s, f, f.jet ? 'rgb(240,240,238)' : css(paintOf(f.tone)), f.jet ? 'rgb(206,210,214)' : 'rgb(222,204,164)');
}

/** Un avion, son fuselage et ses ailes, et son ombre sur le sol. */
export function drawPlane(ctx: CanvasRenderingContext2D, s: Map2D, f: Flight, hull: string, wings: string): void {
  const { cam, worldW: W } = s, z = cam.zoom, x = sx(cam, f.x, W), y = sy(cam, f.y);
  if (x < -50 || y < -50 || x > cam.viewW + 50 || y > cam.viewH + 80 + z) return;
  const k = Math.max(9, 0.2 * z) * (f.jet ? 1 : 0.7) * (f.big ?? 1), up = f.alt * UP * z, body = (ox: number, oy: number, fill: string, wing: string) => {
    const at = (a: number, b: number): [number, number] => [ox + (f.dx * a - f.dy * b) * k, oy + (f.dy * a + f.dx * b) * k];
    const shape = (pts: [number, number][], color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [a, b] of pts) ctx.lineTo(...at(a, b));
      ctx.fill();
    };
    if (f.jet) shape([[0.12, 0], [-0.12, 0.46], [-0.2, 0.46], [-0.08, 0], [-0.2, -0.46], [-0.12, -0.46]], wing), shape([[-0.38, 0], [-0.46, 0.17], [-0.5, 0.17], [-0.46, 0], [-0.5, -0.17], [-0.46, -0.17]], wing);
    else shape([[0.16, 0.42], [0.02, 0.42], [0.02, -0.42], [0.16, -0.42]], wing), shape([[-0.32, 0.15], [-0.42, 0.15], [-0.42, -0.15], [-0.32, -0.15]], wing);
    shape([[0.5, 0], [0.38, 0.055], [-0.42, 0.045], [-0.5, 0], [-0.42, -0.045], [0.38, -0.055]], fill);
  };
  body(x + 0.12 * up, y, 'rgba(0,0,0,0.22)', 'rgba(0,0,0,0.22)');
  body(x, y - up, hull, wings);
}

/** Combien de fenêtres on voit de loin, au plus. */
const FLOORS_LIT: Partial<Record<string, number>> = { jardin: 5, verre: 8, residence: 6, immeuble: 5, facade: 3, rangee: 3 };
/** La lumière que les villes modernes jettent dans la nuit. À dessiner après l'obscurité. */
export function drawCityLights(ctx: CanvasRenderingContext2D, s: Map2D, dark: (x: number, y: number) => number): void {
  const { cam, v, worldW: W } = s, z = cam.zoom;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Avant le gaz et l'électricité : une chandelle derrière un volet, une lanterne au coin d'une rue.
  if (z >= 60)
    for (const t of v.tribes) {
      if (t.population <= 0 || t.modern.light >= 0.04) continue;
      const night = Math.min(1, dark(t.campX, t.campY) * 2), x0 = sx(cam, t.campX, W), y0 = sy(cam, t.campY), far = (t.reach + 0.3) * z;
      if (night < 0.08 || x0 < -far || y0 < -far || x0 > cam.viewW + far || y0 > cam.viewH + far) continue;
      const scape = drawnScape(villagePlan(t, s.waters)), awake = candles(localHour(s.tick ?? 20, t.campX, W));
      scape?.lights.forEach(([lx, ly, size], n) => {
        if (size < 0.053 && hash(t.id * 977 + n, 67) > awake) return;
        const x = x0 + lx * z, y = y0 + (ly - 0.022) * z, r = 1.15 * size * z, h = ctx.createRadialGradient(x, y, 0, x, y, r), a = night * (0.86 + 0.14 * Math.sin(s.time / 340 + n * 2.1));
        h.addColorStop(0, `rgba(255,196,104,${0.95 * a})`), h.addColorStop(0.13, `rgba(255,170,82,${0.6 * a})`), h.addColorStop(0.4, `rgba(255,140,60,${0.2 * a})`), h.addColorStop(1, 'rgba(255,130,50,0)');
        (ctx.fillStyle = h), ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      });
    }
  for (const t of v.tribes) {
    const light = t.modern.light;
    if (t.population <= 0 || light < 0.04) continue;
    const night = Math.min(1, dark(t.campX, t.campY) * 2), x0 = sx(cam, t.campX, W), y0 = sy(cam, t.campY), far = (t.reach + 4.5) * z;
    if (night < 0.08 || x0 < -far || y0 < -far || x0 > cam.viewW + far || y0 > cam.viewH + far) continue;
    const warm = t.modern.electric ? '255,206,132' : '255,176,92', R = Math.max(5, (t.reach + 0.35) * z);
    const g = ctx.createRadialGradient(x0, y0, 0, x0, y0, R), a = night * Math.min(1, light) * (z < 14 ? 0.85 : 0.3);
    g.addColorStop(0, `rgba(${warm},${a})`);
    g.addColorStop(0.45, `rgba(${warm},${a * 0.42})`);
    g.addColorStop(1, `rgba(${warm},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x0 - R, y0 - R, R * 2, R * 2);
    if (z < 16) continue;
    const plan = villagePlan(t, s.waters), dot = Math.max(0.9, 0.0085 * z), glow = (x: number, y: number, r: number, k: number) => {
      ctx.fillStyle = `rgba(${warm},${night * k})`;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    plan.homes.forEach((h, n) => {
      const kind = homeKind(t, n), tall = FLOORS_LIT[kind] ?? 1;
      for (let k = 0; k < tall; k++) {
        if (hash(t.id * 977 + n * 11 + k, 61) > light * 0.72) continue;
        const wide = kind === 'rangee' ? 0.034 : 0.022;
        glow(x0 + (h.x + (hash(n * 7 + k, 62) - 0.5) * 2 * wide) * z, y0 + (h.y + 0.012 - (tall > 3 ? 0.075 * hash(n * 7 + k, 63) : 0.012)) * z, dot * (z >= 60 ? 0.8 : 1), 0.9);
      }
    });
    // Un réverbère tous les quelques pas, sur les rues.
    if (z >= 26)
      plan.lanes.forEach((l, k) => {
        if (k % 3 || hash(k, 64) > light) return;
        const [px, py] = l.pts[1], x = x0 + px * z, y = y0 + py * z, r = 0.075 * z, h = ctx.createRadialGradient(x, y, 0, x, y, r);
        h.addColorStop(0, `rgba(${warm},${0.5 * night})`);
        h.addColorStop(1, `rgba(${warm},0)`);
        ctx.fillStyle = h;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      });
    if (z < 20) continue;
    // Les faubourgs : les rues, puis les fenêtres.
    const beyond = avenues(t, v.tribes, v.monuments, s.waters), r = Math.max(2, 0.085 * z);
    streetLamps(beyond).forEach(([a, b], k) => {
      const x = x0 + a * z, y = y0 + b * z;
      if (hash(k, 68) > light || x < -r || y < -r || x > cam.viewW + r || y > cam.viewH + r) return;
      const h = ctx.createRadialGradient(x, y, 0, x, y, r);
      h.addColorStop(0, `rgba(${warm},${0.5 * night})`);
      h.addColorStop(1, `rgba(${warm},0)`);
      ctx.fillStyle = h;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
    fieldsNow(t, v.tribes, s.waters, v.monuments).outskirts.forEach((o, n) => {
      if ((o.kind === 'etage' || o.kind === 'village') && hash(t.id * 977 + n, 69) < light * 0.72) glow(x0 + (o.x + 0.014) * z, y0 + (o.y - 0.008) * z, dot * 0.9, 0.9);
    });
  }
  // Les bâtiments qui tournent la nuit, et les phares des voitures.
  for (const m of v.monuments) {
    if (!m.works || m.built < 1 || m.ruin || m.works.run < 0.08) continue;
    const light = v.tribes[m.tribe]?.modern.light ?? 0, x = sx(cam, m.x, W), y = sy(cam, m.y), size = sizeOfMonument(m) * z;
    if (light < 0.04 || z < 14 || x < -size || y < -size || x > cam.viewW + size || y > cam.viewH + size) continue;
    const night = Math.min(1, dark(m.x, m.y) * 2), r = size * 1.1, g = ctx.createRadialGradient(x, y - size * 0.15, 0, x, y - size * 0.15, r);
    if (night < 0.08) continue;
    g.addColorStop(0, `rgba(255,210,140,${0.42 * night * light})`);
    g.addColorStop(1, 'rgba(255,210,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    if (z >= 30)
      for (let k = 0; k < 14; k++) {
        if (hash(Math.round(m.x * 50) + k, 65) > light) continue;
        ctx.fillStyle = `rgba(255,214,140,${0.85 * night})`;
        const d = Math.max(0.8, 0.007 * z);
        ctx.fillRect(x + (hash(Math.round(m.y * 50) + k, 66) - 0.5) * size * 1.2, y - hash(Math.round(m.x * 70) + k, 67) * size * 0.42 + size * 0.1, d, d);
      }
  }
  if (z >= 40)
    for (const list of traffic(v, W, s.waters, s.time))
      for (const r of list) {
        if (r.kind === 'wagon' || r.kind === 'voiture' || r.still) continue;
        const x = sx(cam, r.x + r.dx * 0.06, W), y = sy(cam, r.y + r.dy * 0.06), night = Math.min(1, dark(r.x, r.y) * 2);
        if (night < 0.1 || x < -9 || y < -9 || x > cam.viewW + 9 || y > cam.viewH + 9) continue;
        const q = 0.05 * z, g = ctx.createRadialGradient(x, y, 0, x, y, q);
        g.addColorStop(0, `rgba(255,236,190,${0.8 * night})`);
        g.addColorStop(1, 'rgba(255,236,190,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - q, y - q, q * 2, q * 2);
      }
  ctx.restore();
}
