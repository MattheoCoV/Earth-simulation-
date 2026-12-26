import { hash } from '../core/hash';
import type { Tradition } from '../society/culture';
import { BAYS, FLOORS, Mat, type Tint } from './materials';
import { A, B, C, D, F, G, H, K, L, M, N, O, P, R, S, T, W, X, Y, type Shape, type V3 } from './shape';

/**
 * De quoi assembler les bâtiments d'après la Renaissance (voir modern-shapes.ts).
 *
 * Une machine est la même partout ; ce qui l'abrite, non. Chaque tradition garde ses murs, ses toits, ses cheminées et ses portes,
 * même quand elle bâtit une usine : on reconnaît d'où vient une ville à la première gare.
 */
type Skin = [Tint, Mat];
export interface Manner {
  /** Les murs percés de fenêtres, le soubassement, et la matière des hangars. */
  wall: Skin;
  base: Skin;
  shed: Skin;
  /** Un toit de ville, posé sur un corps de bâtiment large de w, profond de d ; renvoie la hauteur gagnée. */
  roof: (s: Shape, x: number, y: number, z: number, w: number, d: number) => number;
  /** Une cheminée d'usine, du sol à la hauteur h. */
  stack: (s: Shape, x: number, z: number, h: number, r: number) => void;
  /** Une entrée, sur une façade tournée vers +z. */
  gate: (s: Shape, x: number, z: number, w: number, h: number) => void;
  /** Le haut d'une tour ou d'un gratte-ciel. */
  crown: (s: Shape, x: number, y: number, z: number, w: number) => void;
  /** Un clocheton, une horloge, un dôme : ce qui dit « ici, c'est officiel ». */
  pride: (s: Shape, x: number, y: number, z: number, w: number) => void;
}

/** Un cylindre d'un point à un autre. */
export function rod(s: Shape, a: V3, b: V3, r: number, tint: Tint, mat: Mat = Mat.Plain, sides = 8, caps = true): Shape {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, u: V3 = [d[0] / l, d[1] / l, d[2] / l];
  const k: V3 = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let e: V3 = [u[1] * k[2] - u[2] * k[1], u[2] * k[0] - u[0] * k[2], u[0] * k[1] - u[1] * k[0]];
  const m = Math.hypot(...e);
  e = [e[0] / m, e[1] / m, e[2] / m];
  const f: V3 = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]];
  const at = (p: V3, t: number): V3 => {
    const c = Math.cos((t / sides) * Math.PI * 2) * r, n = Math.sin((t / sides) * Math.PI * 2) * r;
    return [p[0] + e[0] * c + f[0] * n, p[1] + e[1] * c + f[1] * n, p[2] + e[2] * c + f[2] * n];
  };
  const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  for (let t = 0; t < sides; t++) {
    s.poly([at(a, t), at(a, t + 1), at(b, t + 1), at(b, t)], mid, tint, mat);
    if (caps) s.poly([at(b, t), at(b, t + 1), b], mid, tint, mat).poly([at(a, t), at(a, t + 1), a], mid, tint, mat);
  }
  return s;
}
/** Une voûte en demi-cylindre, dans le sens de la profondeur : verrières, hangars. */
export function vault(s: Shape, x: number, y: number, z: number, w: number, d: number, h: number, tint: Tint, mat: Mat, end: Skin | null = [tint, mat], n = 8): Shape {
  const at = (k: number, e: number): V3 => [x - (Math.cos((k / n) * Math.PI) * w) / 2, y + Math.sin((k / n) * Math.PI) * h, z + (e * d) / 2];
  for (let k = 0; k < n; k++) {
    const u0 = (k / n) * 2, u1 = ((k + 1) / n) * 2;
    s.poly([at(k, -1), at(k, 1), at(k + 1, 1), at(k + 1, -1)], [x, y, z], tint, mat, [[0, u0], [d / 0.62, u0], [d / 0.62, u1], [0, u1]]);
    if (end) for (const e of [-1, 1]) s.poly([[x, y, z + (e * d) / 2], at(k, e), at(k + 1, e)], [x, y, z], end[0], end[1]);
  }
  return s;
}
/** Un corps de bâtiment percé de fenêtres : un nombre entier de travées et d'étages sur chaque face. */
export function block(s: Shape, x: number, y: number, z: number, w: number, h: number, d: number, skin: Skin, floors: number, top: Skin = [N, Mat.Slab], w2 = w, d2 = d): Shape {
  const c: V3 = [x, y + h / 2, z], v = floors / FLOORS;
  const side = (a: V3, b: V3, b2: V3, a2: V3, long: number) => {
    const u = Math.max(1, Math.round(long / 0.15)) / BAYS;
    s.poly([a, b, b2, a2], c, skin[0], skin[1], [[0, 0], [u, 0], [u, v], [0, v]]);
  };
  const lo = (i: number, k: number): V3 => [x + (i * w) / 2, y, z + (k * d) / 2], hi = (i: number, k: number): V3 => [x + (i * w2) / 2, y + h, z + (k * d2) / 2];
  side(lo(-1, 1), lo(1, 1), hi(1, 1), hi(-1, 1), w);
  side(lo(1, 1), lo(1, -1), hi(1, -1), hi(1, 1), d);
  side(lo(1, -1), lo(-1, -1), hi(-1, -1), hi(1, -1), w);
  side(lo(-1, -1), lo(-1, 1), hi(-1, 1), hi(-1, -1), d);
  return s.poly([hi(-1, 1), hi(1, 1), hi(1, -1), hi(-1, -1)], c, top[0], top[1]);
}
/** Le même, à la façon du pays, avec son toit ; renvoie la hauteur du faîte. */
export function manor(s: Shape, m: Manner, x: number, z: number, w: number, h: number, d: number, floors: number, y = 0): number {
  if (!y) s.box(x, 0, z, w + 0.05, 0.05, d + 0.05, m.base[0], m.base[1]);
  block(s, x, y, z, w, h, d, m.wall, floors, m.base);
  return y + h + m.roof(s, x, y + h, z, w, d);
}
/** Un hangar bas : murs de brique ou de planches, toit de tôle à deux pentes. */
export const barn = (s: Shape, m: Manner, x: number, z: number, w: number, h: number, d: number, rise = 0.16): Shape => s.box(x, 0, z, w, h, d, m.shed[0], m.shed[1]).gable(x, h, z, w + 0.08, d + 0.06, rise, M, Mat.Sheet, { end: m.shed, thick: 0.03, endInset: 0.03 });
/** Un toit en dents de scie : un pan plein, un pan vitré tourné vers le nord. */
export function sawtooth(s: Shape, x: number, y: number, z: number, w: number, d: number, n: number, rise = 0.16, tint: Tint = L, mat: Mat = Mat.Sheet): Shape {
  for (let k = 0; k < n; k++) {
    const x0 = x - w / 2 + (k / n) * w, x1 = x0 + w / n, c: V3 = [(x0 + x1) / 2, y, z];
    s.poly([[x0, y, z - d / 2], [x0, y, z + d / 2], [x0, y + rise, z + d / 2], [x0, y + rise, z - d / 2]], c, X, Mat.Curtain, [[0, 0], [d / 0.62, 0], [d / 0.62, 0.33], [0, 0.33]]);
    s.poly([[x0, y + rise, z - d / 2], [x0, y + rise, z + d / 2], [x1, y, z + d / 2], [x1, y, z - d / 2]], c, tint, mat);
    for (const e of [-1, 1]) s.poly([[x0, y, z + (e * d) / 2], [x1, y, z + (e * d) / 2], [x0, y + rise, z + (e * d) / 2]], c, K, Mat.Brick);
  }
  return s;
}
/** Une charpente de fer à jour : quatre pieds qui se rapprochent, des cercles et des croix. */
export function lattice(s: Shape, x: number, y: number, z: number, w0: number, w1: number, h: number, n: number, tint: Tint = M, r = 0.014): Shape {
  const at = (k: number, i: number, j: number): V3 => {
    const w = (w0 + (w1 - w0) * (k / n)) / 2;
    return [x + i * w, y + (k / n) * h, z + j * w];
  };
  const C4: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let c = 0; c < 4; c++) {
    const [i, j] = C4[c], [i2, j2] = C4[(c + 1) % 4];
    s.pole(at(0, i, j), at(n, i, j), r, tint);
    for (let k = 0; k < n; k++) {
      s.pole(at(k, i, j), at(k + 1, i2, j2), r * 0.6, tint);
      if (k) s.pole(at(k, i, j), at(k, i2, j2), r * 0.7, tint);
    }
  }
  return s;
}
export const heap = (s: Shape, x: number, z: number, r: number, h: number, tint: Tint = D): Shape => s.lathe(x, 0, z, [[r, 0], [r * 0.6, h * 0.55], [0, h]], 9, tint, Mat.Daub);
export const tank = (s: Shape, x: number, z: number, r: number, h: number, tint: Tint = H, mat = Mat.Plain): Shape => s.lathe(x, 0, z, [[r, 0], [r, h], [r * 0.5, h + r * 0.18], [0, h + r * 0.22]], 14, tint, mat);
export const ball = (s: Shape, x: number, y: number, z: number, r: number, tint: Tint = H): Shape => s.lathe(x, y, z, [[0, -r], [r * 0.6, -r * 0.8], [r, 0], [r * 0.7, r * 0.7], [0, r]], 12, tint, Mat.Plain);
/** Une dalle posée au sol : cour pavée, piste, quai. */
export const floor = (s: Shape, x: number, z: number, w: number, d: number, tint: Tint = A, mat = Mat.Slab, h = 0.015): Shape => s.box(x, 0, z, w, h, d, tint, mat);
export const tree = (s: Shape, x: number, z: number, k = 1): Shape => s.pole([x, 0, z], [x, 0.14 * k, z], 0.018 * k).lathe(x, 0.1 * k, z, [[0.03 * k, 0], [0.11 * k, 0.07 * k], [0.09 * k, 0.18 * k], [0, 0.25 * k]], 7, G, Mat.Turf);
export const lamp = (s: Shape, x: number, z: number, h = 0.24): Shape => s.pole([x, 0, z], [x, h, z], 0.009, D).box(x, h, z, 0.035, 0.04, 0.035, Y, Mat.Plain);
export function car(s: Shape, x: number, z: number, tint: Tint, turn = false, k = 1): Shape {
  const w = (turn ? 0.13 : 0.065) * k, d = (turn ? 0.065 : 0.13) * k;
  return s.box(x, 0.02, z, w, 0.034 * k, d, tint, Mat.Plain).box(x, 0.02 + 0.034 * k, z, w * 0.72, 0.028 * k, d * 0.62, X, Mat.Plain);
}
/** Des rails et leurs traverses, dans le sens de la profondeur. */
export function rails(s: Shape, x: number, z0: number, z1: number, gauge = 0.09): Shape {
  for (let z = z0 + 0.04; z < z1; z += 0.09) s.box(x, 0, z, gauge * 1.7, 0.012, 0.03, B, Mat.Plain);
  for (const e of [-1, 1]) s.box(x + (e * gauge) / 2, 0.012, (z0 + z1) / 2, 0.012, 0.014, z1 - z0, M, Mat.Plain);
  return s;
}
/** Une locomotive et ses wagons, à l'arrêt, le nez vers +z. */
export function train(s: Shape, x: number, z: number, cars: number, tint: Tint = C, steam = true): Shape {
  if (steam) {
    rod(s, [x, 0.1, z - 0.07], [x, 0.1, z + 0.12], 0.042, D, Mat.Plain, 8).box(x, 0.05, z - 0.11, 0.1, 0.12, 0.08, D, Mat.Plain).pole([x, 0.12, z + 0.08], [x, 0.2, z + 0.08], 0.014, D);
    s.box(x, 0.03, z - 0.01, 0.09, 0.03, 0.28, F, Mat.Plain);
  } else s.box(x, 0.03, z, 0.1, 0.13, 0.26, tint, Mat.Plain).box(x, 0.1, z + 0.02, 0.104, 0.035, 0.2, X, Mat.Plain);
  for (let k = 1; k <= cars; k++) s.box(x, 0.03, z - 0.04 - k * 0.26, 0.1, 0.12, 0.23, tint, Mat.Plain).box(x, 0.08, z - 0.04 - k * 0.26, 0.104, 0.035, 0.2, steam ? D : X, Mat.Plain).box(x, 0.15, z - 0.04 - k * 0.26, 0.09, 0.012, 0.23, L, Mat.Plain);
  return s;
}
/** Un avion posé, le nez vers +z : à hélice (toile et bois) ou à réaction. */
export function plane(s: Shape, x: number, z: number, k: number, jet: boolean, tint: Tint = C): Shape {
  if (!jet) {
    s.box(x, 0.05 * k, z, 0.05 * k, 0.05 * k, 0.3 * k, tint, Mat.Plain);
    for (const y of [0.05, 0.13]) s.box(x, y * k, z + 0.07 * k, 0.42 * k, 0.01, 0.075 * k, O, Mat.Plain);
    for (const e of [-0.15, 0.15]) s.pole([x + e * k, 0.05 * k, z + 0.07 * k], [x + e * k, 0.135 * k, z + 0.07 * k], 0.005);
    return s.box(x, 0.06 * k, z - 0.13 * k, 0.14 * k, 0.01, 0.05 * k, O, Mat.Plain).box(x, 0.06 * k, z - 0.13 * k, 0.01, 0.07 * k, 0.05 * k, tint, Mat.Plain).box(x, 0.02 * k, z + 0.158 * k, 0.012, 0.12 * k, 0.008, B, Mat.Plain);
  }
  rod(s, [x, 0.08 * k, z - 0.24 * k], [x, 0.08 * k, z + 0.24 * k], 0.035 * k, H, Mat.Plain, 7);
  for (const e of [-1, 1]) {
    s.poly([[x, 0.07 * k, z + 0.08 * k], [x + e * 0.3 * k, 0.08 * k, z - 0.1 * k], [x + e * 0.3 * k, 0.08 * k, z - 0.15 * k], [x, 0.07 * k, z - 0.05 * k]], [x, 0, z], H, Mat.Plain);
    rod(s, [x + e * 0.12 * k, 0.05 * k, z - 0.04 * k], [x + e * 0.12 * k, 0.05 * k, z + 0.05 * k], 0.016 * k, M, Mat.Plain, 6);
    s.poly([[x, 0.09 * k, z - 0.18 * k], [x + e * 0.11 * k, 0.09 * k, z - 0.25 * k], [x, 0.09 * k, z - 0.24 * k]], [x, 0, z], H, Mat.Plain);
  }
  return s.poly([[x, 0.1 * k, z - 0.14 * k], [x, 0.22 * k, z - 0.25 * k], [x, 0.1 * k, z - 0.25 * k]], [x - 1, 0.1, z], tint, Mat.Plain);
}
/** Une grue de quai ou de chantier. */
export function crane(s: Shape, x: number, z: number, h: number, reach: number, tint: Tint = F): Shape {
  lattice(s, x, 0, z, 0.12, 0.07, h, 4, tint, 0.01).box(x, h, z, 0.1, 0.07, 0.1, H, Mat.Plain);
  s.pole([x, h + 0.07, z - reach * 0.35], [x, h + 0.09, z + reach], 0.016, tint).pole([x, h, z], [x, h + 0.2, z], 0.012, tint).pole([x, h + 0.2, z], [x, h + 0.09, z + reach * 0.9], 0.005, D).pole([x, h + 0.2, z], [x, h + 0.08, z - reach * 0.33], 0.005, D);
  return s.pole([x, h + 0.08, z + reach * 0.8], [x, h * 0.45, z + reach * 0.8], 0.004, D).box(x, h + 0.02, z - reach * 0.33, 0.07, 0.06, 0.07, N, Mat.Plain);
}
/** Des façades de verre et de béton : ce que l'on bâtit partout depuis les gratte-ciel, avec la couronne du pays. */
export function tower(s: Shape, m: Manner, x: number, z: number, w: number, h: number, floors: number, glass: boolean): Shape {
  const skin: Skin = glass ? [N, Mat.Curtain] : m.wall;
  s.box(x, 0, z, w + 0.06, 0.09, w + 0.06, m.base[0], m.base[1]);
  block(s, x, 0.09, z, w, h, w, skin, floors);
  m.crown(s, x, 0.09 + h, z, w);
  return s;
}
export const sign = (s: Shape, x: number, y: number, z: number, w: number, h: number, tint: Tint = F): Shape => s.box(x, y, z, w, h, 0.03, tint, Mat.Plain).band([x - w * 0.44, y + h * 0.25, z + 0.018], [x + w * 0.44, y + h * 0.25, z + 0.018], h * 0.5, [x, y, z - 1]);

const parapet = (s: Shape, x: number, y: number, z: number, w: number, d: number, h: number, skin: Skin) => {
  for (const e of [-1, 1]) s.box(x, y, z + e * (d / 2 - 0.02), w + 0.03, h, 0.05, skin[0], skin[1]).box(x + e * (w / 2 - 0.02), y, z, 0.05, h, d - 0.04, skin[0], skin[1]);
  return s;
};
/** Un arc en ogive ou en plein cintre, sombre, sur une façade. */
const arch = (s: Shape, x: number, y: number, z: number, w: number, h: number, point: number, tint: Tint = D) => {
  const pts: V3[] = [[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h * (1 - point), z], [x, y + h, z], [x - w / 2, y + h * (1 - point), z]];
  return s.poly([pts[0], pts[1], pts[2], pts[4]], [x, y, z - 1], tint, Mat.Plain).poly([pts[4], pts[2], pts[3]], [x, y, z - 1], tint, Mat.Plain);
};

export const MANNERS: Record<Tradition, Manner> = {
  // Pays des longues maisons : brique rouge, hautes ardoises, pignons en gradins, cheminées carrées.
  longue: {
    wall: [K, Mat.Facade], base: [P, Mat.Stone], shed: [K, Mat.Brick],
    roof: (s, x, y, z, w, d) => {
      const h = Math.min(0.34, 0.26 + 0.1 * d), along = w >= d, len = along ? w : d, half = along ? d : w;
      const r = S().gable(0, 0, 0, half + 0.08, len + 0.02, h, L, Mat.Planks, { end: [K, Mat.Brick], thick: 0.03, endInset: 0.02 });
      for (const e of [-1, 1]) for (let k = 0; k < 4; k++) r.box(0, k * h * 0.27, (e * len) / 2, half * (1 - k / 4) + 0.06, h * 0.27, 0.05, O, Mat.Plain);
      const n = Math.max(1, Math.round(len / 0.5));
      for (let k = 0; k < n; k++) r.box(half * 0.16, h * 0.55, -len / 2 + ((k + 0.5) / n) * len, 0.07, h * 0.75, 0.07, K, Mat.Brick);
      s.add((along ? r.turn() : r).move(x, y, z));
      return h;
    },
    stack: (s, x, z, h, r) => void s.box(x, 0, z, r * 3, h * 0.16, r * 3, P, Mat.Stone).frustum(x, h * 0.16, z, r * 2.2, h * 0.76, r * 2.2, r * 1.5, r * 1.5, K, Mat.Brick).box(x, h * 0.92, z, r * 2.1, h * 0.05, r * 2.1, O, Mat.Plain).box(x, h * 0.97, z, r * 1.5, h * 0.03, r * 1.5, K, Mat.Brick, [D, Mat.Plain]),
    gate: (s, x, z, w, h) => void arch(s.box(x, 0, z, w + 0.12, h + 0.08, 0.05, O, Mat.Plain), x, 0, z + 0.027, w, h, 0.25),
    crown: (s, x, y, z, w) => {
      let v = y, k = w;
      for (let n = 0; n < 3; n++) (k *= 0.72), s.box(x, v, z, k, w * 0.22, k, K, Mat.Facade), (v += w * 0.22);
      s.frustum(x, v, z, k * 0.8, w * 0.7, k * 0.8, 0.01, 0.01, G, Mat.Plain, null);
    },
    pride: (s, x, y, z, w) => void s.box(x, y, z, w, w * 1.5, w, K, Mat.Brick).box(x, y + w * 0.75, z + w / 2, w * 0.6, w * 0.6, 0.02, H, Mat.Plain).pole([x, y + w * 1.05, z + w / 2 + 0.014], [x, y + w * 1.27, z + w / 2 + 0.014], 0.008, D).frustum(x, y + w * 1.5, z, w * 1.15, w * 1.7, w * 1.15, 0.01, 0.01, L, Mat.Planks, null),
  },
  // Pays des maisons rondes : terre ocre, tours d'angle coiffées de cônes, perches qui dépassent.
  ronde: {
    wall: [W, Mat.Facade], base: [W, Mat.Adobe], shed: [W, Mat.Adobe],
    roof: (s, x, y, z, w, d) => {
      parapet(s, x, y, z, w, d, 0.05, [W, Mat.Daub]);
      const r = Math.min(0.12, w * 0.16);
      for (const e of [-1, 1]) s.drum(x + (e * w) / 2, 0, z + d / 2, r, y + 0.06, 10, W, Mat.Daub).ringBand(x + (e * w) / 2, y - 0.1, z + d / 2, r + 0.005, 0.1, 10).cone(x + (e * w) / 2, y + 0.07, z + d / 2, r * 1.35, r * 2.1, 10, R, Mat.Thatch, 0.02);
      const n = Math.max(2, Math.round(w / 0.3));
      for (let k = 0; k < n; k++) s.pole([x - w / 2 + ((k + 0.5) / n) * w, y - 0.07, z + d / 2 - 0.03], [x - w / 2 + ((k + 0.5) / n) * w, y - 0.07, z + d / 2 + 0.07], 0.014);
      return 0.07 + r * 2.1;
    },
    stack: (s, x, z, h, r) => {
      s.lathe(x, 0, z, [[r * 1.9, 0], [r * 1.5, h * 0.2], [r * 1.05, h * 0.75], [r * 1.35, h * 0.95], [r * 1.1, h], [0, h]], 10, W, Mat.Daub);
      for (const k of [0.3, 0.55]) s.ringBand(x, h * k, z, r * (1.62 - k * 0.75), h * 0.09, 10);
    },
    gate: (s, x, z, w, h) => void s.lathe(x, 0, z - 0.02, [[w * 0.9, 0], [w * 0.8, h], [w * 0.4, h * 1.35], [0, h * 1.45]], 10, W, Mat.Daub).box(x, 0, z + w * 0.82 - 0.02, w * 0.9, h * 0.85, 0.05, D, Mat.Plain),
    crown: (s, x, y, z, w) => {
      s.lathe(x, y, z, [[w * 0.5, 0], [w * 0.52, w * 0.12], [w * 0.36, w * 0.5], [w * 0.12, w * 1.0], [0, w * 1.35]], 12, T, Mat.Plain);
      for (let k = 0; k < 6; k++) s.box(x + Math.sin(k * 1.047) * w * 0.44, y - w * 0.4, z + Math.cos(k * 1.047) * w * 0.44, 0.03, w * 0.6, 0.03, O, Mat.Plain);
    },
    pride: (s, x, y, z, w) => void s.drum(x, y, z, w * 0.55, w * 1.2, 12, W, Mat.Daub).ringBand(x, y + w * 0.5, z, w * 0.56, w * 0.5, 12).cone(x, y + w * 1.2, z, w * 0.8, w * 1.2, 12, R, Mat.Thatch, 0.03).pole([x, y + w * 2.3, z], [x, y + w * 2.7, z], 0.012, O),
  },
  // Pays des terrasses : murs de chaux, arcs en ogive, toits plats, tours qui attrapent le vent.
  terrasse: {
    wall: [O, Mat.Facade], base: [W, Mat.Adobe], shed: [W, Mat.Adobe],
    roof: (s, x, y, z, w, d) => {
      parapet(s, x, y, z, w, d, 0.07, [O, Mat.Daub]);
      const n = Math.max(2, Math.round(w / 0.14));
      for (let k = 0; k < n; k++) s.frustum(x - w / 2 + ((k + 0.5) / n) * w, y + 0.07, z + d / 2 - 0.02, (w / n) * 0.6, 0.06, 0.05, 0.01, 0.03, O, Mat.Daub);
      s.box(x + w * 0.32, y, z - d * 0.2, 0.13, 0.26, 0.13, W, Mat.Adobe).box(x + w * 0.32, y + 0.14, z - d * 0.2 + 0.062, 0.09, 0.08, 0.012, D, Mat.Plain).box(x + w * 0.32, y + 0.26, z - d * 0.2, 0.16, 0.03, 0.16, O, Mat.Plain);
      return 0.29;
    },
    stack: (s, x, z, h, r) => void s.frustum(x, 0, z, r * 3.4, h * 0.7, r * 3.4, r * 1.7, r * 1.7, W, Mat.Adobe).box(x, h * 0.7, z, r * 2.3, h * 0.04, r * 2.3, O, Mat.Daub).frustum(x, h * 0.74, z, r * 1.6, h * 0.26, r * 1.6, r * 1.3, r * 1.3, O, Mat.Daub, [D, Mat.Plain]),
    gate: (s, x, z, w, h) => {
      s.box(x, 0, z, w * 1.7, h * 1.35, 0.06, O, Mat.Daub).band([x - w * 0.8, h * 1.12, z + 0.034], [x + w * 0.8, h * 1.12, z + 0.034], h * 0.18, [x, 0, z - 1]);
      arch(s, x, 0, z + 0.034, w * 0.95, h, 0.42);
    },
    crown: (s, x, y, z, w) => {
      let v = y;
      for (const k of [0.86, 0.62, 0.4]) s.frustum(x, v, z, w * k, w * 0.26, w * k, w * (k - 0.05), w * (k - 0.05), O, Mat.Facade), (v += w * 0.26);
      s.pole([x, v, z], [x, v + w * 0.5, z], 0.012, T);
    },
    pride: (s, x, y, z, w) => void s.box(x, y, z, w, w * 1.7, w, O, Mat.Daub).band([x - w / 2, y + w * 1.25, z + w / 2 + 0.004], [x + w / 2, y + w * 1.25, z + w / 2 + 0.004], w * 0.3, [x, y, z]).box(x, y + w * 1.7, z, w * 1.2, 0.04, w * 1.2, W, Mat.Daub).lathe(x, y + w * 1.74, z, [[w * 0.42, 0], [w * 0.48, w * 0.2], [w * 0.3, w * 0.5], [0, w * 0.8]], 10, O, Mat.Daub),
  },
  // Pays des pilotis : bois laqué, galeries, plusieurs toits aux coins relevés.
  pilotis: {
    wall: [W, Mat.Facade], base: [B, Mat.Planks], shed: [B, Mat.Planks],
    roof: (s, x, y, z, w, d) => {
      let v = y;
      for (const k of [1, 0.6]) {
        const a = w * k + 0.14, b = d * k + 0.14, h = 0.13;
        s.frustum(x, v, z, a, h, b, a * 0.66, b * 0.62, R, Mat.Leaf);
        for (const i of [-1, 1]) for (const j of [-1, 1]) s.pole([x + i * a * 0.45, v + 0.01, z + j * b * 0.45], [x + i * a * 0.55, v + 0.08, z + j * b * 0.55], 0.012, T);
        v += h;
        if (k === 1) s.box(x, v - 0.01, z, w * 0.58, 0.07, d * 0.55, T, Mat.Planks), (v += 0.05);
      }
      for (const i of [-1, 1]) s.pole([x + (i * w) / 2, 0.03, z + d / 2 + 0.05], [x + (i * w) / 2, y, z + d / 2 + 0.05], 0.018, T);
      return v - y;
    },
    stack: (s, x, z, h, r) => {
      s.lathe(x, 0, z, [[r * 1.4, 0], [r * 1.15, h * 0.5], [r * 0.9, h], [0, h]], 8, B, Mat.Brick);
      for (const k of [0.35, 0.65, 0.95]) s.lathe(x, h * k, z, [[r * (1.5 - k * 0.45), 0], [r * (1.75 - k * 0.45), 0.02], [r * (1.5 - k * 0.45), 0.05]], 8, T, Mat.Plain);
    },
    gate: (s, x, z, w, h) => {
      for (const e of [-1, 1]) s.pole([x + e * w * 0.7, 0, z + 0.06], [x + e * w * 0.7, h * 1.15, z + 0.06], 0.026, T);
      s.box(x, 0, z, w, h, 0.03, D, Mat.Plain).pole([x - w * 1.05, h * 1.1, z + 0.06], [x + w * 1.05, h * 1.1, z + 0.06], 0.024, T).frustum(x, h * 1.18, z + 0.03, w * 2.3, 0.07, 0.2, w * 1.5, 0.06, R, Mat.Leaf);
    },
    crown: (s, x, y, z, w) => {
      let v = y;
      for (const k of [1.25, 0.95, 0.66]) s.frustum(x, v, z, w * k, w * 0.2, w * k, w * k * 0.62, w * k * 0.62, T, Mat.Leaf).box(x, v + w * 0.2, z, w * k * 0.6, w * 0.16, w * k * 0.6, N, Mat.Curtain), (v += w * 0.36);
      s.pole([x, v, z], [x, v + w * 0.8, z], 0.012, Y);
    },
    pride: (s, x, y, z, w) => {
      let v = y;
      for (const k of [1, 0.78, 0.56]) s.box(x, v, z, w * k * 0.8, w * 0.4, w * k * 0.8, T, Mat.Planks).frustum(x, v + w * 0.38, z, w * k * 1.4, w * 0.22, w * k * 1.4, w * k * 0.7, w * k * 0.7, R, Mat.Leaf), (v += w * 0.6);
      s.pole([x, v, z], [x, v + w * 0.5, z], 0.012, Y);
    },
  },
  // Pays des tentes : brique crue, grandes portes voûtées, coupoles vernies, cheminées rayées.
  feutre: {
    wall: [W, Mat.Facade], base: [P, Mat.Brick], shed: [P, Mat.Brick],
    roof: (s, x, y, z, w, d) => {
      parapet(s, x, y, z, w, d, 0.06, [W, Mat.Daub]);
      const n = w > d * 1.7 ? 3 : 1, r = Math.min(d * 0.4, (w / n) * 0.4);
      for (let k = 0; k < n; k++) {
        const c = x + (k - (n - 1) / 2) * (w / n), big = k === (n - 1) / 2 ? 1 : 0.76;
        s.ringBand(c, y, z, r * big * 0.96, 0.08, 14).lathe(c, y + 0.08, z, [[r * big, 0], [r * big * 1.05, r * 0.24], [r * big * 0.78, r * 0.7], [r * big * 0.3, r * 1.05], [0, r * 1.18]], 14, T, Mat.Plain);
      }
      return 0.08 + r * 1.18;
    },
    stack: (s, x, z, h, r) => {
      s.lathe(x, 0, z, [[r * 1.5, 0], [r * 1.0, h], [0, h]], 12, P, Mat.Brick);
      for (const k of [0.22, 0.48, 0.74, 0.92]) s.ringBand(x, h * k, z, r * (1.52 - k * 0.5), h * 0.07, 12);
    },
    gate: (s, x, z, w, h) => {
      s.box(x, 0, z + 0.02, w * 1.7, h * 1.5, 0.1, W, Mat.Brick).band([x - w * 0.8, h * 1.22, z + 0.074], [x + w * 0.8, h * 1.22, z + 0.074], h * 0.22, [x, 0, z - 1]);
      for (const e of [-1, 1]) s.box(x + e * w * 0.7, 0.02, z + 0.073, w * 0.16, h * 1.18, 0.008, T, Mat.Plain);
      arch(s, x, 0, z + 0.076, w, h * 1.1, 0.35);
    },
    crown: (s, x, y, z, w) => void s.ringBand(x, y, z, w * 0.42, w * 0.22, 14).lathe(x, y + w * 0.22, z, [[w * 0.44, 0], [w * 0.5, w * 0.14], [w * 0.4, w * 0.42], [w * 0.14, w * 0.7], [0, w * 0.82]], 14, T, Mat.Plain).pole([x, y + w, z], [x, y + w * 1.35, z], 0.012, Y),
    pride: (s, x, y, z, w) => void s.lathe(x, y, z, [[w * 0.5, 0], [w * 0.42, w * 1.9]], 12, P, Mat.Brick).ringBand(x, y + w * 0.9, z, w * 0.48, w * 0.4, 12).lathe(x, y + w * 1.9, z, [[w * 0.56, 0], [w * 0.56, w * 0.12], [w * 0.4, w * 0.5], [0, w * 0.86]], 12, T, Mat.Plain),
  },
  // Pays des tertres : granit gris, rondins, toits d'herbe, pignons droits.
  tertre: {
    wall: [P, Mat.Facade], base: [P, Mat.Stone], shed: [B, Mat.Logs],
    roof: (s, x, y, z, w, d) => {
      const along = w >= d, len = along ? w : d, half = along ? d : w, h = Math.min(0.26, 0.14 + 0.18 * half);
      const r = S().gable(0, 0, 0, half + 0.14, len + 0.12, h, R, Mat.Turf, { end: [B, Mat.Logs], thick: 0.06, endInset: 0.08 });
      for (const e of [-1, 1]) r.pole([-half * 0.12, h - 0.03, (e * len) / 2 + 0.05], [half * 0.16, h + 0.12, (e * len) / 2 + 0.08], 0.014, B).pole([half * 0.12, h - 0.03, (e * len) / 2 + 0.05], [-half * 0.16, h + 0.12, (e * len) / 2 + 0.08], 0.014, B);
      r.box(0, h * 0.6, len * 0.22, 0.1, h * 0.7, 0.1, P, Mat.Stone);
      s.add((along ? r.turn() : r).move(x, y, z));
      return h + 0.1;
    },
    stack: (s, x, z, h, r) => void s.frustum(x, 0, z, r * 4, h * 0.45, r * 4, r * 2.4, r * 2.4, P, Mat.Stone).frustum(x, h * 0.45, z, r * 2.2, h * 0.52, r * 2.2, r * 1.7, r * 1.7, P, Mat.Stone, [D, Mat.Plain]).box(x, h * 0.95, z, r * 2.3, h * 0.03, r * 2.3, P, Mat.Plain),
    gate: (s, x, z, w, h) => {
      for (const e of [-1, 1]) s.box(x + e * w * 0.72, 0, z + 0.03, w * 0.34, h * 1.1, 0.12, P, Mat.Stone);
      s.box(x, h * 1.1, z + 0.03, w * 2, 0.07, 0.15, P, Mat.Plain).box(x, 0, z, w * 1.1, h * 1.1, 0.03, D, Mat.Plain);
    },
    crown: (s, x, y, z, w) => {
      let v = y;
      for (const k of [0.8, 0.56]) s.box(x, v, z, w, 0.03, w, G, Mat.Turf).box(x - (w * (1 - k)) / 2, v + 0.03, z, w * k, w * 0.3, w * k, P, Mat.Facade, [G, Mat.Turf]), (v += w * 0.3 + 0.03);
      s.pole([x - w * 0.2, v, z], [x - w * 0.2, v + w * 0.4, z], 0.012, M);
    },
    pride: (s, x, y, z, w) => void s.frustum(x, y, z, w, w * 1.5, w, w * 0.86, w * 0.86, P, Mat.Stone).box(x, y + w * 0.8, z + w * 0.46, w * 0.5, w * 0.4, 0.02, O, Mat.Plain).gable(x, y + w * 1.5, z, w * 1.2, w * 1.2, w * 0.9, R, Mat.Turf, { end: [B, Mat.Logs], thick: 0.05 }),
  },
};
/** Un petit désordre sans hasard. */
export const jitter = (k: number, seed: number) => hash(k, seed) - 0.5;
