import type { PeopleView, TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { VEINS, VEIN_KINDS, type VeinKind } from '../veins/kinds';
import { roadTo } from '../veins/land';
import type { VeinView } from '../veins/view';
import type { Waterways } from '../world/waterways';
import type { World } from '../world/world';
import type { Kind } from './buildings';
import type { Camera } from './camera';
import { iconPath } from '../ui/icons';
import { settle, type Box } from './labels';
import type { Project } from './politics';
import { wallSpots } from './village';

/**
 * Les grands gisements : un signe sur la carte, un poste de mine dans le paysage, et des gens sur la route entre les deux.
 * Le poste change avec ceux qui le tiennent : quatre tentes et un trou, puis une forge et une palissade, puis un chevalement ou des derricks.
 */
export interface PostPart {
  kind: Kind;
  x: number;
  y: number;
  size: number;
  rot: number;
}
export const POST_RADIUS = 0.26;

const known = new Map<string, PostPart[]>();
/** Ce qui est bâti autour du trou, par rapport au gisement (en cases). Rien ne pose un pied dans l'eau. */
export function postParts(v: Pick<VeinView, 'id' | 'kind' | 'size' | 'x' | 'y' | 'hands' | 'wall' | 'owner'>, t: Pick<TribeView, 'ageRank' | 'metal' | 'modern'>, waters: Waterways): PostPart[] {
  if (v.owner < 0) return [];
  const late = t.modern.known.manufacture !== undefined, oil = v.kind === 'petrole' && t.modern.known.petrole !== undefined, wall = late || v.wall < 0.25 ? 0 : v.wall < 0.7 ? 1 : 2, crew = 1 + v.size + Math.round(2 * Math.min(1, v.hands)), old = t.metal === 'métal';
  const key = `${v.id},${v.x.toFixed(2)},${v.y.toFixed(2)},${late},${oil},${wall},${crew},${old}`, done = known.get(key);
  if (done) return done;
  const out: PostPart[] = [], dry = (x: number, y: number, r: number) => !waters.afloat(v.x + x, v.y + y, r);
  const put = (kind: Kind, size: number, near: number, far: number, seed: number) => {
    for (let k = 0; k < 30; k++) {
      const a = hash(v.id * 17 + seed, k) * Math.PI * 2, r = near + hash(v.id * 17 + seed, 50 + k) * (far - near), x = Math.cos(a) * r, y = Math.sin(a) * r * 0.86;
      if (!dry(x, y, size * 0.5) || out.some((o) => Math.hypot(o.x - x, o.y - y) < 0.62 * (o.size + size))) continue;
      return void out.push({ kind, x, y, size, rot: (hash(v.id + seed, 99) - 0.5) * 1.2 });
    }
  };
  if (oil) for (let k = 0; k < v.size; k++) put('derrick', 0.2, 0.09, 0.24, 1 + k);
  else if (late) put('mine', 0.24, 0.1, 0.16, 1);
  else if (!old) put('forge', 0.085, 0.1, 0.15, 1);
  for (let k = 0; k < crew; k++) put(old ? 'camp' : 'ferme', 0.062, 0.1, late ? 0.3 : 0.2, 10 + k);
  if (wall) for (const [x, y, rot] of wallSpots(1, POST_RADIUS, v.id + 900)) if (dry(x, y, 0.02)) out.push({ kind: 'rempart', x, y, size: wall > 1 ? 0.055 : 0.04, rot });
  if (known.size > 300) known.clear();
  known.set(key, out);
  return out;
}

/** Les cailloux que l'on a remontés, de la couleur de ce qu'on y cherche. */
export function heap(v: Pick<VeinView, 'id' | 'size'>): [number, number, number][] {
  return Array.from({ length: 5 + 3 * v.size }, (_, k) => {
    const a = hash(v.id, 300 + k) * Math.PI * 2, r = 0.035 + 0.035 * hash(v.id, 340 + k);
    return [Math.cos(a) * r, Math.sin(a) * r * 0.8, 0.011 + 0.012 * hash(v.id, 380 + k)];
  });
}

/** Le trou, la terre battue et les tas, sous les bâtiments (vue à plat). */
export function drawPit(ctx: CanvasRenderingContext2D, v: VeinView, x: number, y: number, z: number): void {
  const c = VEINS[v.kind].color, blob = (rx: number, ry: number, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx * z, ry * z, 0, 0, Math.PI * 2); ctx.fill(); };
  if (v.owner >= 0) blob(POST_RADIUS * 0.8, POST_RADIUS * 0.66, 'rgba(150,126,92,0.75)');
  blob(0.055, 0.04, 'rgba(96,80,62,0.95)');
  blob(0.034, 0.024, v.left > 0 ? 'rgba(26,21,18,1)' : 'rgba(58,74,74,1)');
  if (v.left <= 0) return;
  for (const [dx, dy, r] of heap(v)) {
    // De la roche d'abord, avec la couleur de ce qu'on y cherche ; et des éclats, pas des billes.
    ctx.fillStyle = `rgb(${c.map((k, n) => Math.round((0.6 * k + 0.4 * [120, 110, 98][n]) * (0.72 + 0.4 * hash(v.id, Math.round(dx * 1e4))))).join(',')})`;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) { const a = k * 1.257 + dx * 90, q = r * z * (0.65 + 0.35 * hash(v.id + k, Math.round(dy * 1e4))); ctx.lineTo(x + dx * z + Math.cos(a) * q, y + dy * z + Math.sin(a) * q * 0.8); }
    ctx.fill();
  }
}

/** Le drapeau de ceux à qui c'est. */
export function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, color: [number, number, number], time: number): void {
  const w = 0.62 * h, wave = Math.sin(time / 300 + x) * 0.06 * h;
  ctx.strokeStyle = '#4a3521';
  ctx.lineWidth = Math.max(1, 0.05 * h);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.stroke();
  ctx.fillStyle = `rgb(${color.join(',')})`;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.quadraticCurveTo(x + w / 2, y - h + wave, x + w, y - h + 0.03 * h);
  ctx.lineTo(x + w, y - 0.62 * h);
  ctx.quadraticCurveTo(x + w / 2, y - 0.62 * h + wave, x, y - 0.6 * h);
  ctx.fill();
}

// --- Les signes, par-dessus la carte (à plat comme en relief) ---

/** Un dessin par ressource, reconnaissable sans la couleur (dans un carré de 16 centré sur 0). */
const SIGN: Record<VeinKind, string> = {
  obsidienne: 'M-1-6 4-2 2 6-4 3-3-3z',
  sel: 'M-4-4H1L4-1V4H-1L-4 1zM-4-4-1-1H4M-1-1V4',
  cuivre: 'M0-6 5 0 0 6-5 0z',
  etain: 'M0-5.500 5.500 4.500H-5.500z',
  or: 'M-3-2.500H3L5.500 4H-5.500z',
  fer: 'M-5-3.500H5V-1H2V2H4V4H-4V2H-2V-1Q-5-1-5-3.500z',
  gemmes: 'M-3-4.500H3L5.500-1 0 5.500-5.500-1zM-5.500-1H5.500M0 5.500-2-1 0-4.500 2-1z',
  salpetre: 'M0-5.500V5.500M-4.800-2.800 4.800 2.800M4.800-2.800-4.800 2.800',
  charbon: 'M-3-5H3L5.500 0 3 5H-3L-5.500 0z',
  petrole: 'M0-6Q5 0 5 2A5 4.300 0 0 1-5 2Q-5 0 0-6z',
  bauxite: 'M0-5 1.500-1.500 6 1V2.500L1.500 1 1 4 2.500 5.500H-2.500L-1 4-1.500 1-6 2.500V1L-1.500-1.500z',
  uranium: 'M0-1.200 2.600-5.600A6.500 6.500 0 0 0-2.600-5.600zM1.200 1H6.400A6.500 6.500 0 0 1 3.600 5.200zM-1.200 1H-6.400A6.500 6.500 0 0 0-3.600 5.200z',
  terresrares: 'M-3-3H3V3H-3zM-1.500-3V-5.500M1.500-3V-5.500M-1.500 3V5.500M1.500 3V5.500M-3-1.500H-5.500M-3 1.500H-5.500M3-1.500H5.500M3 1.500H5.500',
};
const paths = new Map<VeinKind, Path2D>();
const signOf = (k: VeinKind) => paths.get(k) ?? (paths.set(k, new Path2D(SIGN[k])), paths.get(k)!);
/** Clair sur sombre, ou sombre sur clair. */
const ink = ([r, g, b]: number[]) => (0.3 * r + 0.59 * g + 0.11 * b > 135 ? '#1d1914' : '#f4ead6');

/** Le même signe, pour la légende et les fiches. */
export const veinSign = (k: VeinKind, size = 20): string => {
  const c = VEINS[k].color, i = ink(c), lines = ['salpetre', 'sel', 'gemmes', 'terresrares'].includes(k);
  return `<svg class="vein-sign" width="${size}" height="${size}" viewBox="-10 -10 20 20" aria-hidden="true"><circle r="9" fill="rgb(${c.join(',')})" stroke="rgba(20,17,13,.7)"/><path d="${SIGN[k]}" fill="${lines ? 'none' : i}" stroke="${i}" stroke-width="${lines ? 1.5 : 0.6}" stroke-linejoin="round" transform="scale(.92)"/></svg>`;
};

/** À partir de quel zoom on les montre dans le paysage, et quand le poste lui-même suffit. */
const FROM = 11, CLOSE = 260;
const wrapTo = (x: number, cx: number, W: number) => x - Math.round((x - cx) / W) * W;

export const signRadius = (zoom: number, themed: boolean) => (themed ? Math.max(8, Math.min(13, 6 + zoom * 0.35)) : Math.max(7, Math.min(12, 5 + zoom * 0.14)));
/** Se voit-il en ce moment ? Dans le paysage, seulement ceux qui ont un maître ou qui font parler d'eux. */
export const signShown = (v: VeinView, zoom: number, themed: boolean) => themed || (zoom >= FROM && zoom < CLOSE && v.left > 0 && (v.owner >= 0 || v.glint > 0));

export function drawVeins(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, world: World, v: PeopleView, time: number, themed: boolean, focus = -1, taken: Box[] = []): void {
  const W = world.width, z = cam.zoom;
  if (!themed && z < FROM) return;
  const { veins, treks } = v.lodes, byId = new Map(veins.map((o) => [o.id, o]));
  const at = (o: { x: number; y: number }) => project(wrapTo(o.x, cam.cx, W), o.y), on = (q: [number, number] | null, m = 40): q is [number, number] => !!q && q[0] > -m && q[1] > -m && q[0] < cam.viewW + m && q[1] < cam.viewH + m;
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';

  // De la mine à la ville, la route et ses chariots.
  const way = (t: TribeView, o: VeinView): [number, number][] => {
    const road = roadTo(world, t, o), shift = Math.round((t.campX - cam.cx) / W) * W, pts: [number, number][] = [];
    if (road.length < 2) return [];
    for (const [x, y] of road) { const q = project(x - shift, y); if (!q) return []; pts.push(q); }
    return pts;
  };
  const along = (pts: [number, number][], k: number): [number, number] => {
    const len = pts.map((q, n) => (n ? Math.hypot(q[0] - pts[n - 1][0], q[1] - pts[n - 1][1]) : 0)), all = len.reduce((a, b) => a + b, 0);
    let d = k * all;
    for (let n = 1; n < pts.length; n++) { if (d <= len[n]) { const f = len[n] ? d / len[n] : 0; return [pts[n - 1][0] + f * (pts[n][0] - pts[n - 1][0]), pts[n - 1][1] + f * (pts[n][1] - pts[n - 1][1])]; } d -= len[n]; }
    return pts[pts.length - 1];
  };
  for (const o of veins) {
    if (o.owner < 0 || (!on(at(o), 300) && !on(at({ x: v.tribes[o.owner].campX, y: v.tribes[o.owner].campY }), 300))) continue;
    const t = v.tribes[o.owner], pts = way(t, o);
    if (!pts.length) continue;
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = themed ? 2 : 1.4;
    ctx.strokeStyle = `rgba(${t.color.join(',')},${o.dug > 0 ? (focus < 0 || focus === t.id ? 0.8 : 0.3) : 0.2})`;
    ctx.beginPath();
    pts.forEach((q, n) => (n ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
    ctx.stroke();
    ctx.setLineDash([]);
    if (o.dug <= 0) continue;
    for (let k = 0; k < 2; k++) {
      const [x, y] = along(pts, 1 - ((time / 26000 + k / 2 + hash(o.id, 5)) % 1)), s = Math.max(2, Math.min(4.500, z * 0.05));
      ctx.fillStyle = 'rgba(30,24,18,0.85)';
      ctx.fillRect(x - s - 1, y - s * 0.8 - 1, 2 * s + 2, 1.6 * s + 2);
      ctx.fillStyle = `rgb(${VEINS[o.kind].color.join(',')})`;
      ctx.fillRect(x - s, y - s * 0.8, 2 * s, 1.6 * s);
    }
  }
  // Ceux qui sont en marche : pour s'installer, ou pour prendre.
  for (const k of treks) {
    const o = byId.get(k.vein), t = v.tribes[k.from];
    if (!o || !t.population) continue;
    const pts = way(t, o), from = at({ x: t.campX, y: t.campY }), to = at(o), q = pts.length ? along(pts, k.at) : from && to ? ([from[0] + (to[0] - from[0]) * k.at, from[1] + (to[1] - from[1]) * k.at] as [number, number]) : null;
    if (!on(q)) continue;
    const r = 9, c = `rgb(${t.color.join(',')})`;
    ctx.fillStyle = c;
    ctx.strokeStyle = k.goal === 'prendre' ? '#d8432e' : 'rgba(20,17,13,0.85)';
    ctx.lineWidth = 2.500;
    ctx.beginPath();
    ctx.arc(q[0], q[1], r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(q[0] - 6, q[1] - 6);
    ctx.scale(0.5, 0.5);
    ctx.lineWidth = 2.600;
    ctx.strokeStyle = ink(t.color);
    ctx.stroke(iconPath(k.goal === 'prendre' ? 'swords' : 'pickaxe'));
    ctx.restore();
  }

  const r = signRadius(z, themed), font = (n: number, w = 600) => `${w} ${n}px 'Familjen Grotesk', system-ui, sans-serif`;
  // Ce qui compte le plus se dessine et s'écrit d'abord.
  const shown = veins.filter((o) => signShown(o, z, themed)).map((o) => ({ o, q: at(o) })).filter((e): e is { o: VeinView; q: [number, number] } => on(e.q)).sort((a, b) => b.o.fight + b.o.glint - a.o.fight - a.o.glint || b.o.size - a.o.size);
  for (const { q: [x, y] } of shown) taken.push([x - r - 4, y - (themed || z < 60 ? 0 : 0.17 * z) - r - 4, 2 * r + 8, 2 * r + 8]);
  for (const { o, q } of shown) {
    const [x, y] = q, up = themed || z < 60 ? 0 : 0.17 * z, cy = y - up, owner = o.owner >= 0 ? v.tribes[o.owner] : null, c = VEINS[o.kind].color, mine = focus < 0 || o.owner === focus || o.coveted.includes(focus), empty = o.left <= 0;
    ctx.globalAlpha = empty ? 0.45 : mine ? 1 : 0.45;
    if (up) { ctx.strokeStyle = 'rgba(30,24,18,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, cy); ctx.stroke(); }
    // La ruée : on le voit briller de loin.
    if (o.glint > 0 && !empty) {
      const beat = 0.5 + 0.5 * Math.sin(time / 260 + o.id);
      ctx.strokeStyle = `rgba(255,232,150,${(0.25 + 0.55 * beat) * o.glint})`;
      ctx.lineWidth = 2;
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + time / 5000; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (r + 5), cy + Math.sin(a) * (r + 5)); ctx.lineTo(x + Math.cos(a) * (r + 8 + 4 * beat), cy + Math.sin(a) * (r + 8 + 4 * beat)); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(20,17,13,0.9)';
    ctx.beginPath();
    ctx.arc(x, cy, r + 3.500, 0, Math.PI * 2);
    ctx.fill();
    // L'anneau dit à qui il est, et combien il en reste.
    ctx.lineWidth = 3;
    ctx.strokeStyle = owner ? `rgba(${owner.color.join(',')},0.3)` : 'rgba(241,230,210,0.16)';
    ctx.beginPath();
    ctx.arc(x, cy, r + 1.500, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = owner ? `rgb(${owner.color.join(',')})` : 'rgba(241,230,210,0.75)';
    ctx.beginPath();
    ctx.arc(x, cy, r + 1.500, -Math.PI / 2, -Math.PI / 2 + (o.left / o.full) * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgb(${c.join(',')})`;
    ctx.beginPath();
    ctx.arc(x, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(x, cy);
    ctx.scale(r / 9.500, r / 9.500);
    ctx.fillStyle = ctx.strokeStyle = ink(c);
    ctx.lineWidth = ['salpetre', 'sel', 'gemmes', 'terresrares'].includes(o.kind) ? 1.500 : 0.600;
    if (ctx.lineWidth < 1) ctx.fill(signOf(o.kind));
    ctx.stroke(signOf(o.kind));
    ctx.restore();
    if (o.fight > 0 || (o.coveted.length && themed)) {
      ctx.fillStyle = o.fight > 0 ? '#d8432e' : '#c98a2b';
      ctx.beginPath();
      ctx.arc(x + r, cy - r, 6.500, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(x + r - 4.500, cy - r - 4.500);
      ctx.scale(0.375, 0.375);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff6e4';
      ctx.stroke(iconPath(o.fight > 0 ? 'swords' : 'target'));
      ctx.restore();
    }
    if (!(themed ? z >= 7 || shown.length < 12 : z >= 26) || (empty && z < 16)) continue;
    const size = o.size === 3 ? 13 : 12, text = o.name;
    ctx.font = font(size, o.size === 3 ? 700 : 600);
    const w = ctx.measureText(text).width + 6, box: [number, number, number, number] = [x - w / 2, cy + r + 5, w, size + 3];
    if (!settle(taken, ...box)) continue;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 3.500;
    ctx.strokeStyle = 'rgba(20,17,13,0.85)';
    ctx.strokeText(text, x, cy + r + 5);
    ctx.fillStyle = '#f6ecd8';
    ctx.fillText(text, x, cy + r + 5);
  }
  ctx.restore();
}

/** Le signe que l'on touche, ou -1. */
export function veinAt(project: Project, cam: Camera, worldW: number, v: PeopleView, themed: boolean, sx: number, sy: number): number {
  let best = -1, near = Math.max(20, signRadius(cam.zoom, themed) + 6);
  for (const o of v.lodes.veins) {
    if (!signShown(o, cam.zoom, themed)) continue;
    const q = project(wrapTo(o.x, cam.cx, worldW), o.y);
    if (!q) continue;
    const d = Math.hypot(q[0] - sx, q[1] - (themed || cam.zoom < 60 ? 0 : 0.17 * cam.zoom) - sy);
    if (d < near) (near = d), (best = o.id);
  }
  return best;
}
/** Les ressources dont quelqu'un, quelque part, connaît déjà un gisement. */
export const kindsSeen = (v: PeopleView): VeinKind[] => VEIN_KINDS.filter((k) => v.lodes.veins.some((o) => o.kind === k));
