import type { PeopleView, TribeView } from '../agents/people';
import type { Biome } from '../world/biomes';
import type { Waterways } from '../world/waterways';
import { tiledLand } from './ages';
import { building } from './buildings';
import { drawBuilding } from './building-sprites';
import type { Camera } from './camera';
import { tribePalette, type Palette } from './materials';
import { townscape, type About, type Thing, type Townscape } from './townscape';
import { villagePlan } from './village';

/** Ce que l'on touche dans une ville renouvelée : quel bâtiment sous le doigt, dans les deux vues, et le cerne qui le montre. */

/** Un point du monde (`h` : sa hauteur, en cases) à l'écran. */
export type Lift = (x: number, y: number, h: number) => [number, number] | null;
/** La carte à plat raccourcit les hauteurs (voir PITCH, building-sprites.ts). */
export const flatLift = (flat: (x: number, y: number) => [number, number] | null, zoom: number): Lift => (x, y, h) => {
  const at = flat(x, y);
  return at && [at[0], at[1] - h * zoom * 0.81];
};
/** En dessous de ce zoom, un bâtiment est plus petit que le doigt. */
export const TOUCH_ZOOM = 110;

/** Les couleurs d'une tribu, puis les mêmes sous des toits de tuiles. */
export function paints(t: TribeView, land: Biome): [Palette, Palette] {
  const colors = tribePalette(t, land);
  return [colors, t.tiles > 0 || t.modern.open || tiledLand(t) ? tribePalette(t, land, true) : colors];
}
/** Ce qui se dresse dans cette ville, si elle est renouvelée. */
export function scapeOf(t: TribeView, land: Biome, water: Waterways): Townscape | null {
  if (t.population <= 0) return null;
  const plan = villagePlan(t, water);
  return plan.town ? townscape(t, plan, land, ...paints(t, land)) : null;
}

const bulks = new Map<string, [number, number]>();
/** Hauteur et demi-largeur d'une forme, en parts de sa taille. */
function bulk(t: TribeView, kind: Thing['kind']): [number, number] {
  const key = `${t.culture.tradition}/${kind}`;
  let b = bulks.get(key);
  if (!b) {
    let tall = 0, wide = 0;
    for (const f of building(t.culture.tradition, kind, false)) for (const v of f.v) (tall = Math.max(tall, v[1])), (wide = Math.max(wide, Math.abs(v[0]), Math.abs(v[2])));
    bulks.set(key, (b = [tall, Math.min(0.6, wide)]));
  }
  return b;
}

export interface Touched {
  tribe: number;
  about: About;
  /** Où il est, par rapport au centre de la ville : on le retrouve ainsi quand la ville change. */
  x: number;
  y: number;
}
/** Le bâtiment sous le doigt : celui de devant, s'il y en a plusieurs l'un derrière l'autre. */
export function buildingAt(lift: Lift, cam: Camera, W: number, v: PeopleView, biomeAt: (x: number, y: number) => Biome, water: Waterways, sx: number, sy: number): Touched | null {
  if (cam.zoom < TOUCH_ZOOM) return null;
  let best: Touched | null = null, front = -Infinity;
  for (const t of v.tribes) {
    const x0 = t.campX - Math.round((t.campX - cam.cx) / W) * W;
    if (Math.abs(x0 - cam.cx) > 12 || Math.abs(t.campY - cam.cy) > 12) continue;
    for (const o of scapeOf(t, biomeAt(t.campX, t.campY), water)?.things ?? []) {
      if (!o.about) continue;
      const [tall, wide] = bulk(t, o.kind), foot = lift(x0 + o.x, t.campY + o.y, 0), top = lift(x0 + o.x, t.campY + o.y, tall * o.size * o.tall);
      if (!foot || !top) continue;
      // Un tas est petit : le doigt a droit à quelques pixels de plus.
      const r = Math.max(7, wide * o.size * cam.zoom * 0.92), low = foot[1] + r * 0.55;
      if (Math.abs(sx - foot[0]) > r || sy > low || sy < Math.min(top[1], foot[1] - 8) || low <= front) continue;
      (front = low), (best = { tribe: t.id, about: o.about, x: o.x, y: o.y });
    }
  }
  return best;
}

/** Le même, retrouvé dans la ville d'aujourd'hui (null : il n'y est plus). */
export function found(scape: Townscape | null, b: Touched): Thing | null {
  let best: Thing | null = null, near = 0.03;
  for (const o of scape?.things ?? []) {
    const d = Math.hypot(o.x - b.x, o.y - b.y);
    if (o.about === b.about && d < near) (near = d), (best = o);
  }
  return best;
}

/** Un cerne ocre au pied du bâtiment choisi. */
export function drawTouched(ctx: CanvasRenderingContext2D, lift: Lift, cam: Camera, W: number, t: TribeView, o: Thing): void {
  const [, wide] = bulk(t, o.kind), at = lift(t.campX - Math.round((t.campX - cam.cx) / W) * W + o.x, t.campY + o.y, 0), r = Math.max(9, wide * o.size * cam.zoom * 1.12);
  if (!at) return;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(at[0], at[1], r, r * 0.62, 0, 0, Math.PI * 2);
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = 'rgba(28,20,12,0.55)';
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#e3a13e';
  ctx.stroke();
  ctx.restore();
}

const faces = new WeakMap<Palette, Map<string, string>>();
/** Son portrait, pour la fiche. */
export function portraitOf(t: TribeView, o: Thing): string {
  let mine = faces.get(o.look);
  if (!mine) faces.set(o.look, (mine = new Map()));
  let url = mine.get(o.kind);
  if (url) return url;
  const c = document.createElement('canvas'), [tall] = bulk(t, o.kind);
  c.width = c.height = 168;
  const size = 132 / Math.max(1, tall * 0.81 + 0.35);
  drawBuilding(c.getContext('2d')!, t.culture, o.kind, o.look, 84, 160 - size * 0.42, size, -0.35);
  mine.set(o.kind, (url = c.toDataURL()));
  return url;
}
