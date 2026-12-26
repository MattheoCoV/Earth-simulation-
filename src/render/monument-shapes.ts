import type { MonumentForm } from '../society/monuments';
import { Mat, type Tint } from './materials';
import { B, C, D, O, P, R, S, T, W, type Shape, type V3 } from './shape';

/**
 * Les monuments, une forme par façon de faire et par pays (voir society/monuments.ts, qui dit qui bâtit quoi).
 * Mêmes règles que les maisons : x vers la droite, y vers le haut, la façade vers +z ; au plus 2,2 de large et 1,6 de haut.
 */

/** Des gradins carrés de plus en plus étroits ; renvoie la hauteur du sommet. */
function steps(s: Shape, w: number, n: number, h: number, shrink: number, lean: number, mat: Mat, band = false): number {
  let y = 0;
  for (let k = 0; k < n; k++, w -= shrink) {
    s.frustum(0, y, 0, w, h, w, w - lean, w - lean, mat === Mat.Stone ? P : W, mat);
    const z = w / 2 + 0.003 - lean * 0.2;
    if (band && k < n - 1) s.band([-w / 2 + 0.04, y + h * 0.4, z], [w / 2 - 0.04, y + h * 0.4, z], h * 0.4, [0, y, 0]);
    y += h;
  }
  return y;
}
/** Un escalier droit, du sol (z0) au sommet (z1). */
export const stairs = (s: Shape, w: number, y: number, z0: number, z1: number, tint = O) => s.poly([[-w, 0, z0], [w, 0, z0], [w, y, z1], [-w, y, z1]], [0, 0, 0], tint, Mat.Stone);
const COLUMN: [number, number][] = [[0.05, 0], [0.04, 0.04], [0.035, 0.4], [0.055, 0.46]];
export const column = (s: Shape, x: number, y: number, z: number, h = 0.46, r = 1, tint = O) => s.lathe(x, y, z, COLUMN.map(([a, b]): [number, number] => [a * r, (b / 0.46) * h]), 7, tint, Mat.Plain);
/** Une pierre dressée, un peu de travers. */
const standing = (s: Shape, x: number, z: number, h: number, w = 0.12, d = 0.09) => s.frustum(x, 0, z, w, h, d, w * 0.7, d * 0.7, P, Mat.Plain);
/** Des points sur un cercle. */
export const ring = (n: number, r: number, f: (x: number, z: number, a: number, k: number) => void) => {
  for (let k = 0; k < n; k++) f(Math.sin((k / n) * Math.PI * 2) * r, Math.cos((k / n) * Math.PI * 2) * r, (k / n) * Math.PI * 2, k);
};
/** Un toit de bois à deux pentes tourné vers la façade, avec ses murs. */
export const hall = (s: Shape, y: number, w: number, d: number, wall: number, roof: number, mat = Mat.Planks) =>
  s.box(0, y, 0, w, wall, d, B, Mat.Logs).gable(0, y + wall, 0, w + 0.18, d + 0.16, roof, R, mat, { end: [B, Mat.Planks], thick: 0.04 });
const obelisk = (s: Shape, x: number, z: number, h: number) => s.frustum(x, 0, z, 0.11, h, 0.11, 0.07, 0.07, P, Mat.Plain).frustum(x, h, z, 0.07, 0.07, 0.07, 0.006, 0.006, O, Mat.Plain);
/** Un visage de pierre : arcade, nez, bouche. */
const face = (s: Shape, x: number, y: number, z: number, k: number) => {
  for (const e of [-1, 1]) s.box(x + e * 0.1 * k, y + 0.24 * k, z, 0.09 * k, 0.045 * k, 0.02, D, Mat.Plain);
  return s.box(x, y + 0.33 * k, z, 0.36 * k, 0.05 * k, 0.06 * k, P, Mat.Plain).box(x, y + 0.13 * k, z, 0.09 * k, 0.2 * k, 0.09 * k, P, Mat.Plain).box(x, y + 0.055 * k, z, 0.2 * k, 0.035 * k, 0.02, D, Mat.Plain);
};

/** Des créneaux tout autour d'un toit plat. */
export const battlements = (s: Shape, x: number, y: number, z: number, w: number, d: number, tint: Tint = P, mat = Mat.Stone) => {
  const n = Math.max(2, Math.round(w / 0.15)), m = Math.max(2, Math.round(d / 0.15));
  for (const e of [-1, 1]) {
    for (let k = 0; k < n; k++) s.box(x - w / 2 + ((k + 0.5) / n) * w, y, z + e * (d / 2 - 0.025), (w / n) * 0.56, 0.08, 0.05, tint, mat);
    for (let k = 0; k < m; k++) s.box(x + e * (w / 2 - 0.025), y, z - d / 2 + ((k + 0.5) / m) * d, 0.05, 0.08, (d / m) * 0.56, tint, mat);
  }
  return s;
};
/** Une tour ronde crénelée. */
export const tower = (s: Shape, x: number, z: number, r: number, h: number, tint: Tint, mat: Mat) => {
  s.lathe(x, 0, z, [[r * 1.08, 0], [r, h * 0.3], [r * 0.96, h - 0.06], [r * 1.1, h - 0.02], [r * 1.1, h], [0, h]], 11, tint, mat);
  ring(6, r * 0.96, (a, b) => s.box(x + a, h, z + b, 0.06, 0.07, 0.06, tint, mat));
  return s;
};
/** Un mur crénelé d'un point à l'autre, à partir de la hauteur y ; `gap` laisse la place d'une porte au milieu. */
export function wall(s: Shape, a: [number, number], b: [number, number], h: number, gap: number | null = null, y = 0): Shape {
  if (gap) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = (1 - gap / len) / 2;
    const at = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    wall(s, a, at(k), h, null, y);
    return wall(s, at(1 - k), b, h, null, y);
  }
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, t = 0.045;
  const c: V3 = [(a[0] + b[0]) / 2, y + h / 2, (a[1] + b[1]) / 2];
  const at = (p: [number, number], e: number, v: number): V3 => [p[0] - uz * t * e, y + v, p[1] + ux * t * e];
  for (const e of [-1, 1]) s.poly([at(a, e, 0), at(b, e, 0), at(b, e, h), at(a, e, h)], c, P, Mat.Stone);
  s.poly([at(a, -1, h), at(b, -1, h), at(b, 1, h), at(a, 1, h)], c, P, Mat.Stone);
  for (const p of [a, b]) s.poly([at(p, -1, 0), at(p, 1, 0), at(p, 1, h), at(p, -1, h)], c, P, Mat.Stone);
  const n = Math.max(1, Math.round(len / 0.17));
  for (let k = 0; k < n; k++) s.box(a[0] + ux * len * ((k + 0.5) / n), y + h, a[1] + uz * len * ((k + 0.5) / n), 0.075, 0.07, 0.075, P, Mat.Stone);
  return s;
}

export const MONUMENTS: Partial<Record<MonumentForm, () => Shape>> = {
  // --- Tombeaux ---
  pyramide: () => {
    // Lisse, la pointe claire, et la chapelle des offrandes devant.
    const s = S().frustum(0, 0, 0, 1.7, 1.02, 1.7, 0.26, 0.26, P, Mat.Stone).frustum(0, 1.02, 0, 0.26, 0.18, 0.26, 0.012, 0.012, O, Mat.Plain);
    return s.box(0, 0, 0.92, 0.34, 0.24, 0.24, P, Mat.Stone).door(0, 0, 1.04, 0.13, 0.18, T).box(0, 0, 1.12, 0.12, 0.03, 0.2, P, Mat.Plain);
  },
  aiguilles: () => {
    // Trois pyramides étroites et raides, chacune derrière sa porte à deux tours.
    const s = S();
    for (const [x, z, k] of [[-0.62, -0.1, 0.8], [0.05, -0.3, 1], [0.7, 0.05, 0.72]]) {
      s.frustum(x, 0, z, 0.62 * k, 1.05 * k, 0.62 * k, 0.12 * k, 0.12 * k, P, Mat.Stone).box(x, 0, z + 0.36 * k, 0.24 * k, 0.24 * k, 0.16 * k, W, Mat.Adobe);
      for (const e of [-1, 1]) s.frustum(x + e * 0.12 * k, 0, z + 0.48 * k, 0.17 * k, 0.36 * k, 0.1 * k, 0.12 * k, 0.07 * k, W, Mat.Adobe);
      s.box(x, 0, z + 0.5 * k, 0.08 * k, 0.18 * k, 0.06 * k, D, Mat.Plain);
    }
    return s;
  },
  degres: () => {
    const s = S(), y = steps(s, 1.6, 5, 0.17, 0.27, 0.05, Mat.Stone);
    stairs(s, 0.14, y, 1.0, 0.26).box(0, y, 0, 0.32, 0.2, 0.28, P, Mat.Stone).door(0, y, 0.14, 0.12, 0.15, T);
    // Une haute crête ajourée sur le toit.
    s.frustum(0, y + 0.2, 0, 0.38, 0.09, 0.32, 0.28, 0.2, T, Mat.Plain).box(0, y + 0.29, -0.03, 0.26, 0.2, 0.05, P, Mat.Stone);
    for (const x of [-0.06, 0.06]) s.box(x, y + 0.34, 0, 0.05, 0.08, 0.02, D, Mat.Plain);
    return s;
  },
  mausolee: () => {
    // Un haut socle, une rangée de colonnes, un toit en degrés et une statue tout en haut.
    const s = S().box(0, 0, 0, 1.5, 0.08, 1.3, P, Mat.Stone).box(0, 0.08, 0, 1.2, 0.5, 1.0, P, Mat.Stone).door(0, 0.08, 0.5, 0.18, 0.32, T);
    s.band([-0.58, 0.46, 0.506], [0.58, 0.46, 0.506], 0.09, [0, 0, 0]).box(0, 0.58, 0, 0.72, 0.36, 0.54, W, Mat.Daub);
    for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) for (const z of [-0.4, 0.4]) column(s, x, 0.58, z, 0.36);
    for (const x of [-0.5, 0.5]) for (const z of [-0.14, 0.14]) column(s, x, 0.58, z, 0.36);
    s.box(0, 0.94, 0, 1.2, 0.06, 1.0, P, Mat.Plain);
    for (let k = 0; k < 4; k++) s.box(0, 1 + k * 0.07, 0, 1.05 - k * 0.24, 0.07, 0.86 - k * 0.2, P, Mat.Stone);
    return s.frustum(0, 1.28, 0, 0.12, 0.2, 0.1, 0.08, 0.07, O, Mat.Plain).dome(0, 1.47, 0, 0.045, 0.09, 7, O, Mat.Plain, 3);
  },
  falaise: () => {
    // Une façade de temple taillée dans la roche vive.
    const s = S().frustum(0, 0, -0.35, 1.9, 1.35, 0.8, 1.5, 0.45, P, Mat.Stone).frustum(-0.85, 0, -0.3, 0.5, 0.9, 0.9, 0.25, 0.4, P, Mat.Stone).frustum(0.85, 0, -0.35, 0.55, 1.05, 0.9, 0.25, 0.35, P, Mat.Stone);
    s.box(0, 0, 0.06, 1.0, 1.0, 0.1, O, Mat.Daub);
    for (const x of [-0.42, -0.2, 0.2, 0.42]) column(s, x, 0.04, 0.14, 0.5);
    s.box(0, 0, 0.12, 0.2, 0.4, 0.02, D, Mat.Plain).box(0, 0.54, 0.13, 1.02, 0.06, 0.12, T, Mat.Plain);
    for (const x of [-0.36, 0.36]) s.box(x, 0.6, 0.12, 0.2, 0.3, 0.08, O, Mat.Plain).box(x, 0.65, 0.165, 0.08, 0.17, 0.01, D, Mat.Plain);
    // Au milieu, une rotonde coiffée d'une urne.
    return s.drum(0, 0.6, 0.12, 0.13, 0.28, 10, O, Mat.Plain).cone(0, 0.9, 0.12, 0.17, 0.12, 10, T, Mat.Plain, 0.02).dome(0, 1.02, 0.12, 0.05, 0.12, 7, O, Mat.Plain, 3);
  },
  tertre: () => {
    // Un grand tertre d'herbe ceint de pierres, une porte de dalles, des pierres levées.
    const s = S().lathe(0, 0, 0, [[0.86, 0], [0.86, 0.14]], 22, P, Mat.Stone).lathe(0, 0.12, 0, [[0.88, 0], [0.8, 0.2], [0.58, 0.5], [0.3, 0.7], [0, 0.76]], 22, R, Mat.Turf);
    s.box(0, 0, 0.84, 0.44, 0.36, 0.26, P, Mat.Stone).box(0, 0.36, 0.86, 0.58, 0.09, 0.34, P, Mat.Plain).box(0, 0, 0.972, 0.2, 0.28, 0.01, D, Mat.Plain);
    for (const x of [-0.42, 0.42]) standing(s, x, 1.04, 0.42, 0.13, 0.1);
    return s;
  },
  kourgane: () => {
    // Un haut cône de terre, une statue au sommet, et des chevaux de bois tout autour.
    const s = S().lathe(0, 0, 0, [[0.82, 0], [0.56, 0.34], [0.3, 0.74], [0.1, 0.9], [0, 0.91]], 20, R, Mat.Turf);
    s.frustum(0, 0.88, 0, 0.13, 0.32, 0.1, 0.1, 0.08, P, Mat.Stone).dome(0, 1.2, 0, 0.055, 0.1, 7, P, Mat.Plain, 3);
    ring(9, 0.92, (x, z) => {
      for (const e of [-0.07, 0.07]) s.pole([x + e, 0, z], [x + e, 0.18, z], 0.016);
      s.box(x, 0.16, z, 0.24, 0.09, 0.07, B, Mat.Plain).pole([x + 0.1, 0.22, z], [x + 0.17, 0.36, z], 0.03).box(x + 0.2, 0.33, z, 0.1, 0.05, 0.05, B, Mat.Plain);
    });
    return s;
  },
  navire: () => {
    // Un navire de pierres dressées, plus hautes à la proue et à la poupe, autour d'un tertre bas.
    const s = S().dome(0, 0, 0, 0.34, 0.22, 14, R, Mat.Turf, 4);
    for (let k = 0; k <= 9; k++) {
      const u = (k / 9) * 2 - 1, w = 0.52 * (1 - u * u);
      for (const e of w < 0.01 ? [0] : [-1, 1]) standing(s, u * 1.02, e * w, 0.2 + 0.5 * u ** 4, 0.1, 0.08);
    }
    return s;
  },

  // --- Maisons des dieux ---
  ziggourat: () => {
    // Une montagne de brique : des terrasses peintes, un escalier droit, la maison du dieu tout en haut.
    const s = S(), y = steps(s, 1.7, 4, 0.25, 0.36, 0.08, Mat.Adobe, true);
    stairs(s, 0.17, y, 1.24, 0.32, P).box(0, y, 0, 0.46, 0.3, 0.42, O, Mat.Daub).door(0, y, 0.21, 0.15, 0.22, T).band([-0.22, y + 0.22, 0.214], [0.22, y + 0.22, 0.214], 0.07, [0, y, 0]);
    s.box(0, y + 0.3, 0, 0.52, 0.05, 0.48, T, Mat.Plain);
    return s.banner(-0.3, y - 0.25, 0.4, 0.62).banner(0.3, y - 0.25, 0.4, 0.62);
  },
  pylones: () => {
    // Deux tours massives de chaque côté de la porte, deux obélisques, et la longue salle derrière.
    const s = S().box(0, 0, -0.35, 1.3, 0.46, 1.1, P, Mat.Stone).box(0, 0.46, -0.6, 0.9, 0.12, 0.5, P, Mat.Stone);
    for (const e of [-1, 1]) {
      s.frustum(e * 0.5, 0, 0.32, 0.8, 0.95, 0.3, 0.66, 0.2, W, Mat.Adobe).box(e * 0.5, 0.95, 0.32, 0.72, 0.06, 0.26, O, Mat.Plain);
      s.band([e * 0.5 - 0.32, 0.5, 0.445], [e * 0.5 + 0.32, 0.5, 0.445], 0.16, [e * 0.5, 0.5, 0]).banner(e * 0.32, 0.2, 0.5, 1.15);
      obelisk(s, e * 0.24, 0.78, 0.85);
      // L'allée de béliers couchés.
      for (const z of [0.72, 0.95]) s.box(e * 0.52, 0, z, 0.13, 0.12, 0.2, O, Mat.Plain).box(e * 0.52, 0.12, z + 0.07, 0.08, 0.09, 0.08, O, Mat.Plain);
    }
    return s.box(0, 0.5, 0.32, 0.3, 0.14, 0.24, P, Mat.Stone).box(0, 0, 0.42, 0.2, 0.48, 0.05, D, Mat.Plain);
  },
  colonnes: () => {
    // Un temple entouré de colonnes, sur trois marches, le fronton peint vers la porte.
    const s = S();
    for (let k = 0; k < 3; k++) s.box(0, k * 0.06, 0, 1.24 - k * 0.1, 0.06, 1.8 - k * 0.1, P, Mat.Stone);
    s.box(0, 0.18, 0, 0.6, 0.52, 1.14, W, Mat.Daub).door(0, 0.18, 0.57, 0.18, 0.38, T);
    for (let k = 0; k < 8; k++) for (const e of [-1, 1]) column(s, e * 0.45, 0.18, -0.72 + k * 0.206, 0.52, 1.15);
    for (const x of [-0.15, 0.15]) for (const z of [-0.72, 0.72]) column(s, x, 0.18, z, 0.52, 1.15);
    s.box(0, 0.7, 0, 1.06, 0.08, 1.62, P, Mat.Plain).band([-0.5, 0.705, 0.815], [0.5, 0.705, 0.815], 0.07, [0, 0, 0]);
    return s.gable(0, 0.78, 0, 1.16, 1.68, 0.26, T, Mat.Plain, { end: [W, Mat.Daub], thick: 0.04 });
  },
  enceinte: () => {
    // De hauts murs courbes de pierres sèches, un passage, et une tour pleine en cône.
    const s = S(), N = 26;
    for (let k = 0; k < N; k++) {
      const a = 0.22 + (k / N) * (Math.PI * 2 - 0.44), b = 0.22 + ((k + 1) / N) * (Math.PI * 2 - 0.44), h = 0.42 + 0.06 * Math.sin(a);
      const at = (t: number, r: number, y: number): V3 => [Math.sin(t) * r * 1.08, y, Math.cos(t) * r];
      s.poly([at(a, 0.92, 0), at(b, 0.92, 0), at(b, 0.88, h), at(a, 0.88, h)], [0, 0.2, 0], P, Mat.Stone).poly([at(a, 0.78, 0), at(b, 0.78, 0), at(b, 0.78, h), at(a, 0.78, h)], at((a + b) / 2, 0.86, 0.2), P, Mat.Stone);
      s.poly([at(a, 0.78, h), at(b, 0.78, h), at(b, 0.88, h), at(a, 0.88, h)], [0, 0, 0], O, Mat.Stone);
    }
    s.lathe(-0.35, 0, -0.3, [[0.24, 0], [0.17, 0.7], [0.14, 0.86], [0, 0.88]], 12, P, Mat.Stone);
    // Un second mur, et les cases des gardiens.
    for (const [x, z, r] of [[0.32, -0.28, 0.17], [0.4, 0.22, 0.15], [-0.32, 0.3, 0.16]]) s.drum(x, 0, z, r, 0.2, 10, W, Mat.Daub).cone(x, 0.2, z, r * 1.3, 0.22, 10, R, Mat.Thatch, 0.03);
    for (const e of [-1, 1]) s.frustum(e * 0.24, 0, 0.88, 0.12, 0.62, 0.12, 0.07, 0.07, P, Mat.Plain);
    return s;
  },
  cinqtours: () => {
    // Une île de pierre : deux terrasses et cinq tours en bourgeon de lotus.
    const s = S().box(0, 0, 0, 1.9, 0.12, 1.6, P, Mat.Stone).box(0, 0.12, 0, 1.45, 0.2, 1.2, P, Mat.Stone).box(0, 0.32, 0, 0.9, 0.18, 0.76, P, Mat.Stone);
    const tower = (x: number, y: number, z: number, k: number) => s.box(x, y, z, 0.3 * k, 0.2 * k, 0.3 * k, P, Mat.Stone).lathe(x, y + 0.2 * k, z, [[0.17 * k, 0], [0.19 * k, 0.12 * k], [0.17 * k, 0.16 * k], [0.17 * k, 0.28 * k], [0.13 * k, 0.32 * k], [0.12 * k, 0.44 * k], [0.05 * k, 0.56 * k], [0, 0.66 * k]], 10, P, Mat.Stone);
    for (const x of [-0.58, 0.58]) for (const z of [-0.46, 0.46]) tower(x, 0.32, z, 0.72);
    tower(0, 0.5, 0, 1.1);
    return stairs(s, 0.13, 0.5, 1.0, 0.38).door(0, 0.5, 0.17, 0.12, 0.17, T);
  },
  cerfs: () => {
    // Un tas de pierres, son enclos, et de hautes dalles gravées de cerfs qui courent.
    const s = S().dome(0, 0, -0.2, 0.42, 0.26, 14, P, Mat.Stone, 4);
    ring(22, 0.78, (x, z) => s.box(x, 0, z - 0.2, 0.1, 0.06, 0.09, P, Mat.Plain));
    [-0.86, -0.52, -0.18, 0.18, 0.52, 0.86].forEach((x, k) => {
      const h = 0.78 + 0.16 * ((k * 7) % 3), z = 0.78 + 0.06 * (k % 2);
      s.frustum(x, 0, z, 0.17, h, 0.1, 0.13, 0.08, P, Mat.Plain);
      for (const y of [0.28, 0.46, 0.64]) s.pole([x - 0.05, y, z + 0.052], [x + 0.055, y + 0.1, z + 0.046], 0.012, T);
      s.box(x, h - 0.1, z, 0.145, 0.03, 0.1, T, Mat.Plain);
    });
    return s;
  },
  cromlech: () => {
    // Un cercle de pierres levées coiffées de linteaux ; au centre, cinq grandes portes.
    const s = S();
    ring(16, 0.88, (x, z, a, k) => {
      if (k === 5 || k === 11) return void s.box(x, 0, z, 0.3, 0.1, 0.16, P, Mat.Stone); // Deux sont tombées.
      standing(s, x, z, 0.46, 0.17, 0.15);
      const b = a + Math.PI / 16;
      if (k !== 4 && k !== 10) s.pole([x, 0.5, z], [Math.sin(b + Math.PI / 16) * 0.88, 0.5, Math.cos(b + Math.PI / 16) * 0.88], 0.05, P, Mat.Stone);
    });
    for (const a of [2.1, 2.62, 3.14, 3.66, 4.18]) {
      const c = [Math.sin(a) * 0.45, Math.cos(a) * 0.45], t = [Math.cos(a) * 0.1, -Math.sin(a) * 0.1], h = 0.72 - Math.abs(a - 3.14) * 0.1;
      for (const e of [-1, 1]) standing(s, c[0] + t[0] * e, c[1] + t[1] * e, h, 0.13, 0.13);
      s.pole([c[0] - t[0] * 1.8, h + 0.05, c[1] - t[1] * 1.8], [c[0] + t[0] * 1.8, h + 0.05, c[1] + t[1] * 1.8], 0.055, P, Mat.Stone);
    }
    return s.box(0, 0, 0.05, 0.36, 0.08, 0.15, P, Mat.Plain);
  },
  boisdebout: () => {
    // Un temple de bois : des toits l'un sur l'autre, de plus en plus petits, et des têtes de bêtes aux faîtes.
    const s = S().box(0, 0, 0, 1.4, 0.08, 1.5, P, Mat.Stone);
    let y = 0.08;
    for (const [w, d, h, r] of [[1.12, 1.24, 0.24, 0.34], [0.74, 0.86, 0.56, 0.28], [0.4, 0.48, 0.82, 0.26]]) {
      hall(s, y, w, d, h, r);
      for (const e of [-1, 1]) s.pole([0, y + h + r, e * (d / 2 + 0.06)], [0, y + h + r + 0.12, e * (d / 2 + 0.2)], 0.022, T);
    }
    s.pole([0, 1.1, 0], [0, 1.42, 0], 0.03, T);
    return s.door(0, 0.08, 0.63, 0.2, 0.24, T).banner(-0.72, 0, 0.72, 0.8).banner(0.62, 0, 0.72, 0.8);
  },
  terrasses: () => {
    // Des terrasses de pierres ajustées à flanc de montagne, et en haut la tour ronde du soleil.
    const s = S();
    let y = 0;
    for (let k = 0; k < 5; k++, y += 0.17) s.frustum(0, y, -k * 0.15, 1.9 - k * 0.16, 0.17, 1.5 - k * 0.24, 1.86 - k * 0.16, 1.46 - k * 0.24, P, Mat.Stone, [R, Mat.Turf]);
    stairs(s, 0.1, y, 0.98, -0.32);
    s.lathe(0.3, y, -0.62, [[0.19, 0], [0.16, 0.34], [0.12, 0.34]], 12, P, Mat.Stone).box(0.3, y + 0.12, -0.45, 0.07, 0.12, 0.05, D, Mat.Plain);
    s.box(-0.28, y, -0.62, 0.36, 0.2, 0.26, P, Mat.Stone).gable(-0.28, y + 0.2, -0.62, 0.44, 0.34, 0.24, T, Mat.Thatch).box(-0.28, y, -0.485, 0.1, 0.15, 0.01, D, Mat.Plain);
    return s.lathe(0.02, y, -0.5, [[0.07, 0], [0.06, 0.05], [0.025, 0.06], [0.02, 0.2], [0, 0.2]], 5, O, Mat.Plain);
  },

  // --- Châteaux : d'abord ce qui se lève en quelques semaines, puis ce qui dure (voir society/castles.ts) ---
  motte: () => {
    // Une butte d'herbe, une tour de bois en haut, une cour close de pieux au pied, et la passerelle entre les deux.
    const s = S().lathe(-0.36, 0, -0.18, [[0.6, 0], [0.5, 0.16], [0.36, 0.44], [0.32, 0.5], [0, 0.5]], 20, R, Mat.Turf);
    ring(16, 0.31, (x, z) => s.pole([x - 0.36, 0.44, z - 0.18], [x - 0.36, 0.66, z - 0.18], 0.028, B));
    s.box(-0.36, 0.5, -0.18, 0.3, 0.46, 0.3, B, Mat.Logs).box(-0.36, 0.96, -0.18, 0.4, 0.14, 0.4, B, Mat.Planks).door(-0.36, 0.52, -0.03, 0.09, 0.16, T);
    for (const e of [-0.1, 0.1]) s.box(-0.36 + e, 0.74, -0.028, 0.045, 0.09, 0.01, D, Mat.Plain);
    s.frustum(-0.36, 1.1, -0.18, 0.46, 0.22, 0.46, 0.04, 0.04, B, Mat.Planks).banner(-0.36, 1.3, -0.18, 0.3, 0.16, 0.14);
    const court: [number, number][] = [];
    for (let k = 0; k <= 26; k++) {
      const a = -0.95 + (k / 26) * 4.05;
      court.push([0.42 + Math.sin(a) * 0.56, 0.16 + Math.cos(a) * 0.52]);
    }
    court.forEach(([x, z], k) => (k === 8 || k === 9 ? s : s.pole([x, 0, z], [x, 0.24 + 0.03 * (k % 3), z], 0.034, B)));
    s.box(0.6, 0, -0.06, 0.4, 0.17, 0.26, W, Mat.Daub).gable(0.6, 0.17, -0.06, 0.48, 0.34, 0.2, B, Mat.Planks).box(0.24, 0, 0.36, 0.22, 0.14, 0.2, W, Mat.Daub).gable(0.24, 0.14, 0.36, 0.3, 0.28, 0.16, B, Mat.Planks);
    s.poly([[0.02, 0.06, 0.02], [0.12, 0.06, -0.06], [-0.14, 0.5, -0.16], [-0.2, 0.5, -0.06]], [0, -1, 0], B, Mat.Planks);
    return s;
  },
  ribat: () => {
    // Quatre murs de terre, une tour ronde à chaque coin, une porte étroite.
    const s = S();
    for (const e of [-1, 1]) s.frustum(0, 0, e * 0.56, 1.2, 0.44, 0.16, 1.2, 0.11, W, Mat.Adobe).frustum(e * 0.6, 0, 0, 0.16, 0.44, 1.12, 0.11, 1.12, W, Mat.Adobe);
    for (const x of [-0.6, 0.6]) for (const z of [-0.56, 0.56]) tower(s, x, z, 0.17, 0.62, W, Mat.Adobe);
    s.frustum(0, 0, 0.58, 0.36, 0.6, 0.24, 0.32, 0.2, W, Mat.Adobe).door(0, 0, 0.7, 0.13, 0.26, T).box(-0.2, 0, -0.32, 0.6, 0.24, 0.28, W, Mat.Adobe).box(0.34, 0, 0.1, 0.24, 0.2, 0.4, W, Mat.Adobe);
    return s.banner(0, 0.58, 0.58, 0.42, 0.16, 0.18);
  },
  tourguet: () => {
    // Une tour de pierres sèches, étroite et haute, dont le sommet déborde, et la maison forte à son pied.
    const s = S().lathe(0, 0, 0, [[0.95, 0], [0.8, 0.1], [0, 0.12]], 14, P, Mat.Stone);
    s.frustum(-0.16, 0.1, -0.1, 0.42, 1.06, 0.42, 0.3, 0.3, P, Mat.Stone).box(-0.16, 1.16, -0.1, 0.4, 0.16, 0.4, P, Mat.Stone).frustum(-0.16, 1.32, -0.1, 0.46, 0.16, 0.46, 0.04, 0.04, P, Mat.Stone);
    for (const y of [0.46, 0.74, 1.2]) s.box(-0.16, y, 0.11 - y * 0.05, 0.06, 0.1, 0.02, D, Mat.Plain);
    s.ladder([-0.16, 0.1, 0.42], [-0.16, 0.46, 0.12], 0.1).box(0.36, 0.1, 0, 0.5, 0.32, 0.5, P, Mat.Stone).box(0.36, 0.42, 0, 0.56, 0.05, 0.56, P, Mat.Plain).door(0.36, 0.1, 0.25, 0.12, 0.2, T);
    return s.banner(0.36, 0.46, 0.2, 0.4, 0.16, 0.18);
  },
  donjon: () => {
    // Un donjon carré à quatre tourelles, au milieu d'une cour close de murs et de tours rondes.
    const s = S();
    for (const e of [-1, 1]) wall(s, [-0.78, e * 0.66], [0.78, e * 0.66], 0.34, e < 0 ? null : 0.3), wall(s, [e * 0.78, -0.66], [e * 0.78, 0.66], 0.34);
    for (const x of [-0.78, 0.78]) for (const z of [-0.66, 0.66]) tower(s, x, z, 0.16, 0.5, P, Mat.Stone);
    for (const e of [-1, 1]) tower(s, e * 0.17, 0.68, 0.12, 0.54, P, Mat.Stone);
    s.box(0, 0.26, 0.66, 0.26, 0.24, 0.14, P, Mat.Stone).box(0, 0, 0.7, 0.18, 0.26, 0.06, D, Mat.Plain);
    s.frustum(-0.12, 0, -0.16, 0.66, 1.0, 0.6, 0.6, 0.54, P, Mat.Stone);
    battlements(s, -0.12, 1.0, -0.16, 0.6, 0.54);
    for (const x of [-0.4, 0.16]) for (const z of [-0.42, 0.1]) s.frustum(x, 0, z, 0.16, 1.18, 0.16, 0.14, 0.14, P, Mat.Stone).frustum(x, 1.18, z, 0.18, 0.18, 0.18, 0.01, 0.01, R, Mat.Planks);
    for (const y of [0.34, 0.66]) for (const x of [-0.24, 0]) s.box(x, y, 0.145 - y * 0.03, 0.05, 0.12, 0.02, D, Mat.Plain);
    s.box(0.52, 0, 0.06, 0.26, 0.2, 0.6, P, Mat.Stone).gable(0.52, 0.2, 0.06, 0.36, 0.7, 0.2, R, Mat.Planks);
    return s.banner(-0.12, 1.02, -0.16, 0.42, 0.2, 0.18);
  },
  briques: () => {
    // Quatre ailes de brique autour d'une cour, de grands toits raides, une tour de garde.
    const s = S();
    for (const e of [-1, 1]) {
      s.box(0, 0, e * 0.52, 1.24, 0.5, 0.26, T, Mat.Adobe).box(e * 0.62, 0, 0, 0.26, 0.5, 1.04, T, Mat.Adobe);
      const roof = S().gable(0, 0.5, 0, 0.36, 1.3, 0.36, R, Mat.Planks, { end: [T, Mat.Adobe] });
      s.add(roof.turn().move(0, 0, e * 0.52)).gable(e * 0.62, 0.5, 0, 0.36, 1.1, 0.36, R, Mat.Planks, { end: [T, Mat.Adobe] });
    }
    for (const x of [-0.66, 0.66]) for (const z of [-0.56, 0.56]) s.box(x, 0, z, 0.24, 0.74, 0.24, T, Mat.Adobe).frustum(x, 0.74, z, 0.28, 0.32, 0.28, 0.01, 0.01, R, Mat.Planks);
    s.box(-0.24, 0, -0.52, 0.3, 1.16, 0.3, T, Mat.Adobe).frustum(-0.24, 1.16, -0.52, 0.34, 0.4, 0.34, 0.01, 0.01, R, Mat.Planks);
    s.box(0, 0, 0.66, 0.26, 0.42, 0.06, W, Mat.Daub).door(0, 0, 0.69, 0.15, 0.3, null);
    for (const x of [-0.44, -0.28, 0.28, 0.44]) s.box(x, 0.24, 0.652, 0.06, 0.13, 0.01, W, Mat.Plain);
    return s.box(0, 0, 0.92, 0.2, 0.04, 0.5, B, Mat.Planks).banner(0.5, 0, 0.84, 0.7).banner(-0.5, 0, 0.84, 0.7);
  },
  courtines: () => {
    // Deux enceintes concentriques, la seconde plus haute que la première, et des tours rondes partout.
    const s = S().lathe(0, 0, 0, [[1.02, 0], [0.92, 0.1], [0, 0.12]], 22, W, Mat.Adobe), N = 8, M = 4;
    const at = (k: number, n: number, r: number, o = 0): [number, number] => [Math.sin((k / n) * 6.2832 + o) * r, Math.cos((k / n) * 6.2832 + o) * r];
    for (let k = 0; k < N; k++) wall(s, at(k, N, 0.82, 0.35), at(k + 1, N, 0.82, 0.35), 0.4, k === N - 1 ? 0.24 : null), tower(s, ...at(k, N, 0.82, 0.35), 0.13, 0.52, P, Mat.Stone);
    for (let k = 0; k < M; k++) wall(s, at(k, M, 0.48, 0.6), at(k + 1, M, 0.48, 0.6), 0.66), tower(s, ...at(k, M, 0.48, 0.6), 0.16, 0.98, P, Mat.Stone);
    s.box(0, 0.1, -0.02, 0.3, 0.34, 0.3, P, Mat.Stone).gable(0, 0.44, -0.02, 0.36, 0.36, 0.2, T, Mat.Planks);
    return s.box(0, 0, 0.81, 0.16, 0.26, 0.09, D, Mat.Plain).banner(...([at(0, M, 0.48, 0.6)[0], 0.98, at(0, M, 0.48, 0.6)[1]] as V3), 0.42, 0.2, 0.2);
  },
  kochk: () => {
    // Des murs de terre plissés comme des tuyaux d'orgue, sur un talus, et le logis au-dessus.
    const s = S().frustum(0, 0, 0, 1.7, 0.26, 1.4, 1.36, 1.06, W, Mat.Adobe).box(0, 0.26, 0, 1.24, 0.6, 0.94, W, Mat.Adobe);
    for (let k = 0; k < 9; k++) for (const e of [-1, 1]) s.drum(-0.6 + k * 0.15, 0.26, e * 0.48, 0.08, 0.64, 7, W, Mat.Daub);
    for (let k = 0; k < 6; k++) for (const e of [-1, 1]) s.drum(e * 0.63, 0.26, -0.36 + k * 0.145, 0.08, 0.64, 7, W, Mat.Daub);
    s.box(0, 0.86, 0, 0.6, 0.24, 0.5, W, Mat.Adobe).dome(0, 1.1, 0, 0.24, 0.2, 12, T, Mat.Plain, 4);
    battlements(s, 0, 0.86, 0, 1.24, 0.94, W, Mat.Daub);
    s.poly([[-0.12, 0, 0.98], [0.12, 0, 0.98], [0.12, 0.28, 0.55], [-0.12, 0.28, 0.55]], [0, -1, 0], O, Mat.Daub).box(0, 0.26, 0.52, 0.2, 0.42, 0.12, W, Mat.Daub).box(0, 0.26, 0.585, 0.12, 0.28, 0.01, D, Mat.Plain);
    return s.banner(-0.5, 0.86, 0.36, 0.42, 0.16, 0.16).banner(0.5, 0.86, 0.36, 0.42, 0.16, 0.16);
  },
  tenshu: () => {
    // Un socle de grosses pierres en pente, des étages blancs de plus en plus petits, des toits qui se relèvent.
    const s = S().frustum(0, 0, 0, 1.66, 0.36, 1.4, 1.2, 0.96, P, Mat.Stone);
    let y = 0.36;
    for (const [w, d, h] of [[0.94, 0.74, 0.25], [0.72, 0.56, 0.23], [0.5, 0.38, 0.2]]) {
      s.box(0, y, 0, w, h, d, O, Mat.Daub);
      for (const e of [-0.28, 0, 0.28]) s.box(e * w, y + 0.09, d / 2 + 0.004, 0.07, 0.09, 0.01, D, Mat.Plain);
      s.frustum(0, y + h, 0, w + 0.18, 0.08, d + 0.18, w - 0.14, d - 0.12, T, Mat.Planks);
      for (const x of [-1, 1]) for (const z of [-1, 1]) s.pole([(x * (w + 0.12)) / 2, y + h + 0.02, (z * (d + 0.12)) / 2], [(x * (w + 0.24)) / 2, y + h + 0.06, (z * (d + 0.24)) / 2], 0.016, T);
      y += h + 0.08;
    }
    s.gable(0, y, 0, 0.42, 0.48, 0.17, T, Mat.Planks, { end: [O, Mat.Daub] });
    for (const z of [-0.22, 0.22]) s.pole([0, y + 0.14, z], [0, y + 0.25, z * 1.25], 0.02, T);
    return s.poly([[0.42, 0, 0.98], [0.66, 0, 0.98], [0.5, 0.36, 0.4], [0.3, 0.36, 0.4]], [0, -1, 0], O, Mat.Stone).banner(-0.74, 0, 0.72, 0.62, 0.12, 0.36).banner(-0.56, 0, 0.78, 0.62, 0.12, 0.36);
  },
  casbah: () => {
    // Des tours de terre qui se resserrent vers le ciel, le haut couvert de dessins, des cours en escalier.
    const s = S().box(0, 0, 0, 1.3, 0.56, 1.0, W, Mat.Adobe).box(-0.1, 0.56, -0.12, 0.8, 0.26, 0.6, W, Mat.Adobe);
    for (const [x, z, h] of [[-0.66, 0.5, 0.92], [0.66, 0.5, 0.92], [-0.66, -0.5, 1.04], [0.66, -0.5, 1.04], [0.24, -0.1, 1.22]]) {
      s.frustum(x, 0, z, 0.32, h, 0.32, 0.22, 0.22, W, Mat.Adobe).band([x - 0.1, h - 0.24, z + 0.128], [x + 0.1, h - 0.24, z + 0.128], 0.14, [x, h, z]);
      for (const e of [-1, 1]) for (const f of [-1, 1]) s.frustum(x + e * 0.08, h, z + f * 0.08, 0.07, 0.11, 0.07, 0.02, 0.02, O, Mat.Daub);
    }
    s.band([-0.48, 0.38, 0.503], [0.48, 0.38, 0.503], 0.12, [0, 0, 0]).door(0, 0, 0.5, 0.15, 0.28, T);
    for (const x of [-0.32, 0.32]) s.box(x, 0.18, 0.502, 0.05, 0.1, 0.01, D, Mat.Plain);
    return s.box(0, 0, 0.78, 1.3, 0.16, 0.06, W, Mat.Adobe).banner(0.24, 1.2, -0.1, 0.34, 0.16, 0.16);
  },
  coupoles: () => {
    // Une grande salle de pierre, quatre tours rondes coiffées de coupoles, une enceinte à petites tours rondes.
    const s = S();
    ring(12, 0.94, (x, z, a, k) => {
      const b = a + 0.5236;
      wall(s, [x, z], [Math.sin(b) * 0.94, Math.cos(b) * 0.94], 0.22, k === 11 ? 0.24 : null);
      if (k % 2) s.drum(x, 0, z, 0.1, 0.28, 9, P, Mat.Stone).dome(x, 0.28, z, 0.1, 0.11, 9, O, Mat.Plain, 3);
    });
    s.box(0, 0, 0, 0.74, 0.62, 0.62, P, Mat.Stone);
    battlements(s, 0, 0.62, 0, 0.74, 0.62);
    for (const x of [-0.38, 0.38]) for (const z of [-0.32, 0.32]) s.lathe(x, 0, z, [[0.17, 0], [0.14, 0.74]], 12, P, Mat.Stone).dome(x, 0.74, z, 0.15, 0.22, 12, T, Mat.Plain, 4);
    s.box(0.08, 0.62, -0.1, 0.24, 0.42, 0.24, P, Mat.Stone);
    battlements(s, 0.08, 1.04, -0.1, 0.24, 0.24);
    s.box(0, 0, 0.312, 0.14, 0.24, 0.02, D, Mat.Plain);
    for (const x of [-0.2, 0.2]) s.box(x, 0.32, 0.312, 0.07, 0.13, 0.02, D, Mat.Plain);
    return s.banner(0.08, 1.06, -0.1, 0.36, 0.16, 0.16);
  },
  nidaigle: () => {
    // Un piton de roche, et des murs qui en suivent le bord jusqu'à la tour du sommet.
    const s = S().frustum(0, 0, 0, 1.8, 0.4, 1.4, 1.3, 0.96, P, Mat.Plain).frustum(-0.16, 0.4, -0.1, 1.0, 0.34, 0.8, 0.72, 0.56, P, Mat.Plain).frustum(0.66, 0, 0.36, 0.6, 0.3, 0.6, 0.3, 0.3, P, Mat.Plain);
    wall(s, [-0.58, 0.42], [0.58, 0.42], 0.24, null, 0.38), wall(s, [0.58, 0.42], [0.58, -0.4], 0.24, null, 0.38), wall(s, [-0.58, 0.42], [-0.6, -0.4], 0.24, null, 0.38);
    for (const [x, z] of [[-0.58, 0.42], [0.58, 0.42], [0.58, -0.4]]) s.drum(x, 0.34, z, 0.13, 0.42, 10, P, Mat.Stone).cone(x, 0.78, z, 0.17, 0.2, 10, R, Mat.Plain, 0.02);
    s.box(-0.3, 0.74, -0.1, 0.32, 0.6, 0.34, P, Mat.Stone);
    battlements(s, -0.3, 1.34, -0.1, 0.32, 0.34);
    s.box(0.06, 0.74, -0.12, 0.42, 0.26, 0.34, P, Mat.Stone).gable(0.06, 1.0, -0.12, 0.5, 0.42, 0.2, R, Mat.Planks);
    s.poly([[0.1, 0, 1.0], [0.28, 0, 1.0], [0.16, 0.4, 0.46], [0.02, 0.4, 0.46]], [0, -1, 0], O, Mat.Stone).box(0.1, 0.38, 0.45, 0.13, 0.17, 0.06, D, Mat.Plain);
    return s.banner(-0.3, 1.36, -0.1, 0.3, 0.16, 0.14);
  },

  // --- Feux pour les marins (la flamme est à 1,4 de haut dans les deux) ---
  phare: () => {
    const s = S().box(0, 0, 0, 1.05, 0.14, 1.05, P, Mat.Stone).frustum(0, 0.14, 0, 0.6, 0.72, 0.6, 0.46, 0.46, P, Mat.Stone).door(0, 0.14, 0.3, 0.14, 0.24, T);
    s.box(0, 0.86, 0, 0.54, 0.05, 0.54, O, Mat.Plain).lathe(0, 0.91, 0, [[0.19, 0], [0.16, 0.42]], 10, W, Mat.Daub).drum(0, 1.33, 0, 0.21, 0.04, 10, O, Mat.Plain);
    ring(4, 0.18, (x, z) => s.pole([x, 1.37, z], [x, 1.56, z], 0.018, P));
    return s.lathe(0, 1.38, 0, [[0.07, 0], [0.09, 0.06], [0, 0.17]], 7, T, Mat.Plain).cone(0, 1.58, 0, 0.2, 0.13, 10, R, Mat.Plain, 0.02);
  },
  bucher: () => {
    // Une tour de troncs croisés sur un socle de pierres, et une corbeille de feu.
    const s = S().drum(0, 0, 0, 0.5, 0.16, 12, P, Mat.Stone);
    const at = (e: number, f: number, y: number): V3 => [e * (0.34 - y * 0.15), y, f * (0.34 - y * 0.15)];
    for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      s.pole(at(e, f, 0.1), at(e, f, 1.3), 0.035);
      const [g, h] = [-f, e];
      for (const y of [0.16, 0.52, 0.88]) s.pole(at(e, f, y), at(g, h, y + 0.34), 0.02).pole(at(e, f, y + 0.34), at(g, h, y + 0.34), 0.022);
    }
    s.ladder([0, 0.1, 0.46], [0, 1.28, 0.16]).box(0, 1.26, 0, 0.5, 0.05, 0.5, B, Mat.Planks);
    return s.lathe(0, 1.31, 0, [[0.1, 0], [0.18, 0.1], [0, 0.08]], 8, D, Mat.Plain).lathe(0, 1.37, 0, [[0.09, 0], [0.1, 0.06], [0, 0.2]], 7, T, Mat.Plain);
  },

  // --- Lieux où se voir tous ---
  gradins: () => {
    // Des gradins en demi-cercle ouverts vers le sud, la scène et son mur bas.
    const s = S(), N = 14;
    for (let k = 0; k < 5; k++) {
      const r0 = 0.36 + k * 0.12, r1 = r0 + 0.12, h = 0.08 + k * 0.1;
      const q = (t: number, r: number, y: number): V3 => [Math.cos(t) * r, y, -Math.sin(t) * r + 0.2];
      for (let j = 0; j < N; j++) {
        const a = Math.PI * (j / N), b = Math.PI * ((j + 1) / N);
        s.poly([q(a, r0, h), q(b, r0, h), q(b, r1, h), q(a, r1, h)], [0, -1, 0], P, Mat.Stone);
        s.poly([q(a, r0, h - 0.1), q(b, r0, h - 0.1), q(b, r0, h), q(a, r0, h)], q((a + b) / 2, r1, h), O, Mat.Plain);
        if (k === 4) s.poly([q(a, r1, 0), q(b, r1, 0), q(b, r1, h), q(a, r1, h)], [0, 0.2, 0.2], P, Mat.Stone);
      }
      for (const x of [-1, 1]) s.box(x * (r0 + 0.06), 0, 0.21, 0.12, h, 0.03, P, Mat.Stone);
    }
    s.drum(0, 0, 0.2, 0.34, 0.02, 18, O, Mat.Plain).box(0, 0, 0.62, 0.86, 0.1, 0.22, W, Mat.Planks);
    for (const x of [-0.36, -0.12, 0.12, 0.36]) s.pole([x, 0.1, 0.7], [x, 0.36, 0.7], 0.026, P);
    return s.box(0, 0.36, 0.7, 0.86, 0.05, 0.1, T, Mat.Plain);
  },
  stade: () => {
    // Une longue piste de sable entre deux talus de gradins, fermée en rond au bout ; au départ, une rangée de bornes.
    const s = S().box(0.05, 0, 0, 1.9, 0.015, 0.36, O, Mat.Plain), N = 9;
    for (let k = 0; k < 4; k++) {
      const r0 = 0.2 + k * 0.09, r1 = r0 + 0.09, h = 0.05 + k * 0.06;
      for (const e of [-1, 1]) s.box(-0.02, 0, e * (r0 + 0.045), 1.6, h, 0.09, k % 2 ? P : W, Mat.Stone);
      const q = (a: number, r: number, y: number): V3 => [0.78 + Math.cos(a) * r * 0.62, y, Math.sin(a) * r];
      for (let j = 0; j < N; j++) {
        const a = Math.PI * (j / N - 0.5), b = Math.PI * ((j + 1) / N - 0.5);
        s.poly([q(a, r0, h), q(b, r0, h), q(b, r1, h), q(a, r1, h)], [0, -1, 0], k % 2 ? P : W, Mat.Stone);
        s.poly([q(a, r0, h - 0.06), q(b, r0, h - 0.06), q(b, r0, h), q(a, r0, h)], q((a + b) / 2, r1, h), O, Mat.Plain);
        if (k === 3) s.poly([q(a, r1, 0), q(b, r1, 0), q(b, r1, h), q(a, r1, h)], [0.78, 0.2, 0], P, Mat.Stone);
      }
    }
    for (let k = -2; k <= 2; k++) s.box(-0.8, 0, k * 0.075, 0.03, 0.1, 0.03, T, Mat.Plain);
    // La tribune de ceux qui jugent.
    return s.box(0.1, 0.23, -0.5, 0.3, 0.1, 0.1, P, Mat.Stone).box(0.1, 0.33, -0.53, 0.34, 0.02, 0.16, C, Mat.Felt);
  },
  hippodrome: () => {
    // Un grand ovale de sable, un mur bas au milieu, une borne à chaque bout, et des étendards.
    const s = S(), N = 28;
    const q = (a: number, r: number, y: number): V3 => [Math.cos(a) * (0.55 + r), y, Math.sin(a) * (0.16 + r)];
    for (let j = 0; j < N; j++) {
      const a = (Math.PI * 2 * j) / N, b = (Math.PI * 2 * (j + 1)) / N;
      s.poly([[0, 0.012, 0], q(a, 0.38, 0.012), q(b, 0.38, 0.012)], [0, -1, 0], O, Mat.Plain);
      s.poly([q(a, 0.38, 0), q(b, 0.38, 0), q(b, 0.44, 0.13), q(a, 0.44, 0.13)], [0, 0.4, 0], W, Mat.Turf);
      s.poly([q(a, 0.44, 0.13), q(b, 0.44, 0.13), q(b, 0.54, 0), q(a, 0.54, 0)], [0, -1, 0], W, Mat.Turf);
    }
    s.box(0, 0, 0, 0.7, 0.07, 0.05, P, Mat.Stone);
    for (const e of [-1, 1]) for (const z of [-0.035, 0, 0.035]) s.frustum(e * 0.4, 0, z, 0.045, 0.24, 0.035, 0.02, 0.02, O, Mat.Plain);
    for (const [x, z] of [[-0.9, -0.42], [0, -0.62], [0.9, -0.42]] as const) s.banner(x, 0, z, 0.52, 0.18, 0.16);
    return s;
  },
  arene: () => {
    // Un cercle de terre levée, tassée par les pieds, et du sable au milieu.
    const s = S().lathe(0, 0, 0, [[0.98, 0], [0.88, 0.26], [0.74, 0.26], [0.72, 0.17], [0.6, 0.17], [0.58, 0.08], [0.46, 0.08], [0.44, 0]], 26, W, Mat.Turf).drum(0, 0, 0, 0.44, 0.015, 22, O, Mat.Plain);
    ring(13, 0.93, (x, z, _, k) => k !== 0 && s.pole([x, 0.1, z], [x * 1.02, 0.46, z * 1.02], 0.018, B));
    return s.drum(0, 0, 0, 0.2, 0.02, 16, W, Mat.Plain);
  },
  centcolonnes: () => {
    // Une forêt de colonnes sur une terrasse ; le milieu du toit, plus haut, laisse entrer la lumière.
    const s = S().box(0, 0, 0, 1.8, 0.12, 1.5, P, Mat.Stone).box(0, 0.12, -0.62, 1.6, 0.56, 0.1, W, Mat.Adobe);
    for (let i = 0; i < 7; i++) for (let k = 0; k < 5; k++) column(s, -0.75 + i * 0.25, 0.12, -0.45 + k * 0.26, 0.56, 1.1, k === 4 ? T : O);
    s.box(0, 0.68, -0.05, 1.7, 0.06, 1.3, W, Mat.Adobe).box(0, 0.74, -0.05, 0.62, 0.2, 1.3, P, Mat.Stone).box(0, 0.94, -0.05, 0.7, 0.05, 1.36, O, Mat.Plain);
    for (const x of [-0.18, 0, 0.18]) s.box(x, 0.78, 0.602, 0.1, 0.12, 0.01, D, Mat.Plain);
    return s.band([-0.84, 0.685, 0.604], [0.84, 0.685, 0.604], 0.05, [0, 0, 0]).box(0, 0, 0.84, 0.5, 0.06, 0.2, P, Mat.Stone);
  },
  palabres: () => {
    // L'arbre immense sous lequel on parle, sa place de terre battue et ses rangs de sièges de pierre.
    const s = S().drum(0, 0, 0, 0.98, 0.03, 24, W, Mat.Daub).lathe(0, 0, -0.1, [[0.26, 0], [0.2, 0.2], [0.21, 0.55], [0.12, 0.74], [0, 0.78]], 10, B, Mat.Plain);
    for (const [x, y, z, r] of [[-0.42, 0.98, -0.12, 0.3], [0.4, 1.02, -0.2, 0.32], [0, 1.18, -0.3, 0.36], [0.12, 0.98, 0.2, 0.28], [-0.24, 1.08, 0.12, 0.24]]) s.pole([0, 0.62, -0.1], [x, y, z], 0.045).dome(x, y - 0.02, z, r, r * 0.6, 9, R, Mat.Turf, 3);
    for (const r of [0.62, 0.84]) ring(r > 0.7 ? 18 : 13, r, (x, z) => (z < r * 0.8 ? s.box(x, 0.03, z, 0.12, 0.09, 0.1, P, Mat.Stone) : s));
    return s.box(0, 0.03, 0.34, 0.16, 0.14, 0.12, T, Mat.Plain);
  },
  balle: () => {
    // Un long terrain entre deux murs en pente, un anneau de pierre de chaque côté, un petit temple au bout.
    const s = S().box(0, 0, 0, 0.62, 0.02, 1.7, O, Mat.Daub);
    for (const e of [-1, 1]) {
      s.box(e * 0.72, 0, 0, 0.36, 0.42, 1.4, P, Mat.Stone);
      s.poly([[e * 0.3, 0.02, -0.7], [e * 0.3, 0.02, 0.7], [e * 0.54, 0.24, 0.7], [e * 0.54, 0.24, -0.7]], [e * 0.7, -1, 0], W, Mat.Daub);
      s.band([e * 0.536, 0.27, -0.66], [e * 0.536, 0.27, 0.66], 0.1, [e * 0.9, 0.3, 0]);
      for (let k = 0; k < 8; k++) s.pole([e * 0.5, 0.36 + 0.07 * Math.sin(k * 0.785), 0.07 * Math.cos(k * 0.785)], [e * 0.5, 0.36 + 0.07 * Math.sin((k + 1) * 0.785), 0.07 * Math.cos((k + 1) * 0.785)], 0.018, T);
      s.box(e * 0.74, 0.42, -0.3, 0.26, 0.16, 0.34, P, Mat.Stone).gable(e * 0.74, 0.58, -0.3, 0.36, 0.42, 0.16, R, Mat.Thatch);
    }
    return s.box(0, 0, -0.92, 0.7, 0.2, 0.26, P, Mat.Stone).box(0, 0.2, -0.94, 0.42, 0.2, 0.18, P, Mat.Stone).box(0, 0.2, -0.845, 0.1, 0.14, 0.01, D, Mat.Plain).box(0, 0.4, -0.94, 0.48, 0.06, 0.22, T, Mat.Plain);
  },
  grandetente: () => {
    // La tente où tiennent tous les clans, avec les étendards de chacun.
    const s = S().drum(0, 0, 0, 0.74, 0.34, 20, W, Mat.Felt).ringBand(0, 0.12, 0, 0.747, 0.13, 20).lathe(0, 0.34, 0, [[0.8, -0.03], [0.6, 0.2], [0.2, 0.42], [0.14, 0.44]], 20, R, Mat.Felt);
    s.lathe(0, 0.77, 0, [[0.16, 0], [0.16, 0.06], [0, 0.1]], 10, T, Mat.Plain).door(0, 0, 0.73, 0.24, 0.3, T);
    ring(8, 0.98, (x, z) => (Math.abs(x) > 0.1 || z < 0 ? s.banner(x, 0, z, 0.72, 0.15, 0.34) : s));
    for (const x of [-0.24, 0.24]) s.pole([x, 0, 1.0], [x, 0.52, 1.0], 0.022).box(x, 0.52, 1.0, 0.04, 0.05, 0.12, O, Mat.Plain);
    return s;
  },
  grandehalle: () => {
    // Une très longue salle aux murs bombés comme une coque, avec ses étais tout le long.
    const s = S();
    const xs = [-0.95, -0.55, 0, 0.55, 0.95], half = (x: number) => 0.36 - 0.12 * x * x, top = (x: number) => 0.74 - 0.12 * x * x;
    for (let k = 0; k < 4; k++) {
      const a = xs[k], b = xs[k + 1];
      for (const e of [-1, 1]) {
        s.poly([[a, 0, e * half(a)], [b, 0, e * half(b)], [b, 0.3, e * half(b)], [a, 0.3, e * half(a)]], [0, 0.1, 0], B, Mat.Planks);
        s.poly([[a, 0.27, e * (half(a) + 0.07)], [b, 0.27, e * (half(b) + 0.07)], [b, top(b), 0], [a, top(a), 0]], [0, 0, 0], R, Mat.Planks);
      }
    }
    for (const x of [-0.95, 0.95]) s.poly([[x, 0, -half(x)], [x, 0, half(x)], [x, 0.3, half(x)], [x, top(x), 0], ].slice(0, 4) as V3[], [0, 0.2, 0], B, Mat.Planks).poly([[x, 0, -half(x)], [x, top(x), 0], [x, 0.3, -half(x)]], [0, 0.2, 0], B, Mat.Planks);
    for (let x = -0.8; x < 0.9; x += 0.32) for (const e of [-1, 1]) s.pole([x, 0, e * (half(x) + 0.2)], [x, 0.3, e * half(x)], 0.024);
    for (const x of [-0.98, 0.98]) s.pole([x, top(1) - 0.02, 0], [x * 1.09, top(1) + 0.2, 0], 0.03, T);
    return s.door(0, 0, 0.36, 0.2, 0.26, T).banner(-0.34, 0, 0.56, 0.62).banner(0.26, 0, 0.56, 0.62);
  },

  // --- Là où l'on garde les mots ---
  bibliotheque: () => {
    // Une longue salle à colonnes sur trois marches.
    const s = S();
    for (let k = 0; k < 3; k++) s.box(0, k * 0.06, 0, 1.6 - k * 0.1, 0.06, 1.1 - k * 0.1, P, Mat.Stone);
    s.box(0, 0.18, -0.08, 1.12, 0.46, 0.62, W, Mat.Daub).door(0, 0.18, 0.23, 0.18, 0.34, T);
    for (let k = 0; k < 7; k++) column(s, -0.63 + k * 0.21, 0.18, 0.36);
    for (const x of [-0.63, 0.63]) for (const z of [0.12, -0.12, -0.36]) column(s, x, 0.18, z);
    s.box(0, 0.64, -0.01, 1.44, 0.08, 0.9, P, Mat.Plain).band([-0.7, 0.645, 0.442], [0.7, 0.645, 0.442], 0.07, [0, 0, 0]);
    // Un toit bas, à quatre pentes.
    return s.frustum(0, 0.72, -0.01, 1.52, 0.2, 0.98, 0.8, 0.2, T, Mat.Plain);
  },
  tablettes: () => {
    // Une maison de terre épaisse et fraîche, sans fenêtre, hérissée de bois ; les tablettes sèchent dans la cour.
    const s = S().frustum(0, 0, -0.2, 1.4, 0.62, 0.8, 1.28, 0.7, W, Mat.Adobe).door(0, 0, 0.17, 0.16, 0.3, T);
    for (const x of [-0.45, 0, 0.45]) s.frustum(x, 0, 0.12 - (x ? 0 : 0.06), 0.24, x ? 0.86 : 1.02, 0.2, 0.12, 0.1, W, Mat.Adobe);
    s.box(0, 0, 0.225, 0.15, 0.28, 0.02, D, Mat.Plain);
    for (const y of [0.36, 0.52]) for (let k = 0; k < 9; k++) s.pole([-0.6 + k * 0.15, y, 0.1], [-0.6 + k * 0.15, y, 0.27], 0.012);
    s.box(0, 0, 0.62, 1.4, 0.16, 0.05, W, Mat.Adobe);
    for (const x of [-0.7, 0.7]) s.box(x, 0, 0.38, 0.05, 0.16, 0.5, W, Mat.Adobe);
    for (let k = 0; k < 10; k++) s.box(-0.52 + (k % 5) * 0.11 + (k % 5 > 1 ? 0.45 : 0), 0, 0.36 + 0.12 * (k > 4 ? 1 : 0), 0.08, 0.03, 0.06, T, Mat.Plain);
    return s;
  },
  pavillon: () => {
    // Haut sur pilotis au-dessus d'un bassin (l'eau écarte les fourmis), trois toits relevés.
    const s = S().box(0, 0, 0, 1.5, 0.06, 1.3, P, Mat.Stone).box(0, 0.06, 0, 1.36, 0.012, 1.16, T, Mat.Plain);
    for (const x of [-0.4, 0, 0.4]) for (const z of [-0.3, 0.3]) s.pole([x, 0, z], [x, 0.36, z], 0.035);
    s.box(0, 0.36, 0, 1.06, 0.06, 0.86, B, Mat.Planks).box(0, 0.42, 0, 0.78, 0.32, 0.58, B, Mat.Planks).door(0, 0.42, 0.29, 0.15, 0.24, T);
    for (const x of [-0.26, 0.26]) s.box(x, 0.52, 0.292, 0.12, 0.12, 0.01, T, Mat.Plain);
    s.gable(0, 0.74, 0, 1.12, 0.9, 0.24, R, Mat.Leaf, { lift: 0.1, flare: 0.16 }).gable(0, 0.88, 0, 0.8, 0.7, 0.24, R, Mat.Leaf, { lift: 0.1, flare: 0.14 }).gable(0, 1.02, 0, 0.5, 0.52, 0.28, R, Mat.Leaf, { lift: 0.12, flare: 0.14 });
    return s.poly([[-0.1, 0.02, 0.98], [0.1, 0.02, 0.98], [0.1, 0.42, 0.44], [-0.1, 0.42, 0.44]], [0, 0, 0], B, Mat.Planks);
  },
  gravees: () => {
    // Un champ de pierres dressées où l'on grave les lois, les noms et les histoires, peintes pour qu'on les lise.
    const s = S();
    for (const [x, z, h] of [[-0.8, 0.1, 0.62], [-0.5, -0.4, 0.8], [-0.42, 0.42, 0.55], [-0.05, -0.55, 0.7], [0, 0.05, 1.15], [0.38, 0.5, 0.6], [0.48, -0.32, 0.86], [0.82, 0.12, 0.66]]) {
      s.frustum(x, 0, z, 0.24, h, 0.09, 0.2, 0.07, P, Mat.Plain).frustum(x, h, z, 0.2, 0.06, 0.07, 0.08, 0.05, P, Mat.Plain);
      // Des lignes de signes, et un serpent qui les entoure.
      for (let y = 0.16; y < h - 0.08; y += 0.13) s.pole([x - 0.075, y, z + 0.048], [x + 0.075, y + 0.03, z + 0.044], 0.011, T);
      for (const e of [-1, 1]) s.pole([x + e * 0.1, 0.1, z + 0.046], [x + e * 0.085, h - 0.04, z + 0.038], 0.01, T);
    }
    return s;
  },

  // --- Géants qui veillent sur le pays ---
  sphinx: () => {
    // Un lion couché à tête de roi, taillé dans la roche.
    const s = S().box(0, 0, -0.1, 0.8, 0.06, 2.0, P, Mat.Stone).frustum(0, 0.06, -0.35, 0.6, 0.34, 1.2, 0.4, 1.05, P, Mat.Stone);
    for (const e of [-1, 1]) s.box(e * 0.2, 0.06, 0.5, 0.16, 0.15, 0.72, P, Mat.Stone).frustum(e * 0.3, 0.06, -0.7, 0.2, 0.3, 0.5, 0.12, 0.3, P, Mat.Stone);
    s.frustum(0, 0.06, 0.16, 0.46, 0.5, 0.3, 0.3, 0.26, P, Mat.Stone);
    // La coiffe rayée, puis le visage.
    s.frustum(0, 0.5, 0.14, 0.58, 0.4, 0.26, 0.36, 0.26, T, Mat.Plain).box(0, 0.52, 0.27, 0.28, 0.36, 0.1, O, Mat.Plain);
    face(s, 0, 0.5, 0.325, 0.62);
    return s.box(0, 0.42, 0.33, 0.07, 0.1, 0.06, T, Mat.Plain);
  },
  stele: () => {
    // Une aiguille de pierre haute comme dix hommes, sculptée comme une maison à étages, et ses petites sœurs.
    const s = S().box(0, 0, 0, 0.8, 0.07, 0.7, P, Mat.Stone);
    for (const [x, z, k] of [[0, 0, 1], [-0.62, 0.14, 0.55], [0.6, -0.06, 0.68]]) {
      s.frustum(x, 0, z, 0.27 * k, 1.42 * k, 0.17 * k, 0.17 * k, 0.11 * k, P, Mat.Plain).lathe(x, 1.4 * k, z, [[0.085 * k, 0], [0.07 * k, 0.07 * k], [0, 0.11 * k]], 8, P, Mat.Plain);
      s.box(x, 0.02, z + 0.08 * k, 0.09 * k, 0.17 * k, 0.03, D, Mat.Plain);
      for (let y = 0.3; y < 1.3; y += 0.17) {
        const w = 0.25 - y * 0.07;
        s.box(x, y * k, z, w * k + 0.012, 0.025 * k, (0.165 - y * 0.04) * k + 0.012, T, Mat.Plain);
        for (const e of [-1, 1]) s.box(x + e * w * 0.22 * k, (y + 0.05) * k, z + (0.084 - y * 0.021) * k, 0.045 * k, 0.07 * k, 0.012, D, Mat.Plain);
      }
    }
    return s;
  },
  tetes: () => {
    // Des têtes colossales, casquées, posées à même le sol.
    const s = S();
    for (const [x, z, k] of [[-0.55, 0.2, 1.15], [0.45, -0.25, 1.5], [0.62, 0.62, 0.9]]) {
      s.lathe(x, 0, z, [[0.27 * k, 0], [0.33 * k, 0.12 * k], [0.32 * k, 0.5 * k]], 12, P, Mat.Plain).lathe(x, 0.48 * k, z, [[0.345 * k, 0], [0.33 * k, 0.12 * k], [0.2 * k, 0.25 * k], [0, 0.29 * k]], 12, P, Mat.Plain);
      s.lathe(x, 0.48 * k, z, [[0.35 * k, 0], [0.345 * k, 0.06 * k]], 12, T, Mat.Plain);
      face(s, x, 0.06 * k, z + 0.315 * k, 1.2 * k);
    }
    return s;
  },
  totems: () => {
    // Des troncs sculptés de bêtes empilées, les ailes ouvertes en haut.
    const s = S();
    [[-0.72, 0.1, 0.95], [-0.25, -0.12, 1.3], [0.25, 0.08, 1.12], [0.72, -0.08, 0.85]].forEach(([x, z, h], j) => {
      const n = Math.round(h / 0.24), e = h / n;
      for (let k = 0; k < n; k++) {
        const y = k * e, t = [W, T, O, B][(k + j) % 4];
        s.lathe(x, y, z, [[0.1, 0], [0.12, e * 0.35], [0.095, e]], 8, t, Mat.Plain);
        for (const g of [-1, 1]) s.box(x + g * 0.045, y + e * 0.6, z + 0.1, 0.035, 0.04, 0.02, D, Mat.Plain);
        s.frustum(x, y + e * 0.32, z + 0.13, 0.07, 0.05, 0.1, 0.05, 0.07, k % 2 ? O : T, Mat.Plain);
      }
      for (const g of [-1, 1]) s.poly([[x + g * 0.08, h - 0.1, z], [x + g * 0.36, h - 0.02, z - 0.02], [x + g * 0.33, h - 0.2, z - 0.02], [x + g * 0.08, h - 0.24, z]], [x, h, z - 1], j % 2 ? O : T, Mat.Planks);
    });
    return s;
  },
  moais: () => {
    // Une rangée de géants sur leur plate-forme, le dos à la mer, un chapeau de pierre rouge sur certains.
    const s = S().box(0, 0, 0, 2.0, 0.16, 0.5, P, Mat.Stone).poly([[-1.0, 0, 0.62], [1.0, 0, 0.62], [1.0, 0.16, 0.25], [-1.0, 0.16, 0.25]], [0, -1, 0], P, Mat.Stone);
    [0.86, 1, 0.92, 1.08, 0.82].forEach((k, j) => {
      const x = -0.78 + j * 0.39;
      s.frustum(x, 0.16, 0, 0.26 * k, 0.44 * k, 0.17 * k, 0.24 * k, 0.15 * k, P, Mat.Plain).frustum(x, 0.16 + 0.42 * k, 0.03, 0.17 * k, 0.36 * k, 0.17 * k, 0.15 * k, 0.13 * k, P, Mat.Plain);
      s.box(x, 0.16 + 0.67 * k, 0.12 * k, 0.17 * k, 0.05 * k, 0.05, P, Mat.Plain).box(x, 0.16 + 0.53 * k, 0.13 * k, 0.05 * k, 0.16 * k, 0.06, P, Mat.Plain);
      for (const e of [-1, 1]) s.box(x + e * 0.045 * k, 0.16 + 0.635 * k, 0.118 * k, 0.045 * k, 0.03 * k, 0.012, D, Mat.Plain);
      if (j % 2) s.drum(x, 0.16 + 0.78 * k, 0.02, 0.1 * k, 0.1 * k, 10, T, Mat.Stone);
    });
    return s;
  },
  alignement: () => {
    // Des rangées de menhirs, des plus petits aux plus grands.
    const s = S();
    for (let r = 0; r < 5; r++)
      for (let k = 0; k < 9; k++) standing(s, -0.95 + k * 0.235 + 0.035 * Math.sin(r * 5 + k * 3), -0.62 + r * 0.31 + 0.03 * Math.cos(k * 7 + r), 0.16 + 0.045 * k + 0.06 * Math.abs(Math.sin(k * 4 + r * 9)), 0.11 + 0.006 * k);
    return s;
  },
  colosse: () => {
    // Un géant de bronze debout sur son socle, une torche levée.
    const s = S().box(0, 0, 0, 0.8, 0.16, 0.6, P, Mat.Stone).box(0, 0.16, 0, 0.56, 0.12, 0.4, O, Mat.Plain);
    for (const e of [-1, 1]) s.frustum(e * 0.09, 0.28, 0, 0.12, 0.44, 0.14, 0.13, 0.14, B, Mat.Plain);
    s.frustum(0, 0.6, 0, 0.32, 0.16, 0.2, 0.24, 0.16, C, Mat.Felt).frustum(0, 0.76, 0, 0.24, 0.32, 0.16, 0.36, 0.17, B, Mat.Plain).dome(0, 1.1, 0, 0.09, 0.18, 9, B, Mat.Plain, 4);
    s.pole([-0.17, 1.02, 0], [-0.27, 0.66, 0.05], 0.045, B).pole([0.17, 1.02, 0], [0.33, 1.32, 0.04], 0.045, B).lathe(0.34, 1.32, 0.04, [[0.03, 0], [0.07, 0.08], [0, 0.22]], 7, O, Mat.Plain);
    ring(7, 0.1, (x, z) => s.pole([x, 1.23, z], [x * 1.9, 1.33, z * 1.9], 0.012, O));
    return s;
  },
  statues: () => {
    // Des guerriers de pierre alignés vers le levant, une coupe entre les mains.
    const s = S();
    for (let k = 0; k < 7; k++) {
      const x = -0.9 + k * 0.3, z = 0.2 * Math.cos(k * 2), h = 0.5 + 0.1 * ((k * 5) % 3);
      s.frustum(x, 0, z, 0.2, h, 0.13, 0.17, 0.11, P, Mat.Plain).dome(x, h, z, 0.075, 0.17, 8, P, Mat.Plain, 4);
      s.box(x, h * 0.55, z + 0.07, 0.13, 0.03, 0.03, P, Mat.Plain).box(x, h * 0.58, z + 0.085, 0.05, 0.06, 0.04, O, Mat.Plain).box(x, h * 0.36, z + 0.012, 0.2, 0.035, 0.125, T, Mat.Plain);
    }
    return s;
  },
  // --- Les ouvrages du Moyen Âge ---
  moulinpivot: () => {
    // Un gros pieu sur des tréteaux, et toute la cabane qui tourne dessus ; les ailes sont dessinées à part (voir render/mills.ts).
    const s = S();
    for (const [x, z] of [[-0.42, 0], [0.42, 0], [0, -0.42], [0, 0.42]]) s.pole([x, 0, z], [0, 0.42, 0], 0.035);
    s.pole([-0.44, 0.02, 0], [0.44, 0.02, 0], 0.04).pole([0, 0.02, -0.44], [0, 0.02, 0.44], 0.04).pole([0, 0, 0], [0, 0.5, 0], 0.07);
    s.box(0, 0.36, 0, 0.5, 0.62, 0.62, B, Mat.Planks).gable(0, 0.98, 0, 0.62, 0.76, 0.3, R, Mat.Planks, { end: [B, Mat.Planks], thick: 0.04 });
    s.box(0, 0.6, -0.315, 0.16, 0.26, 0.02, D, Mat.Plain).ladder([0, 0, -0.86], [0, 0.5, -0.36], 0.16).pole([0, 0.05, -1], [0, 0.42, -0.3], 0.03);
    return s.pole([0, 0.88, 0.2], [0, 0.88, 0.42], 0.05);
  },
  moulintour: () => {
    const s = S().lathe(0, 0, 0, [[0.4, 0], [0.37, 0.3], [0.31, 0.9]], 14, W, Mat.Stone).lathe(0, 0.9, 0, [[0.36, 0], [0.24, 0.16], [0, 0.36]], 14, R, Mat.Thatch);
    s.door(0, 0, 0.4, 0.17, 0.28);
    for (const [x, y] of [[-0.12, 0.5], [0.14, 0.66]]) s.box(x, y, 0.345, 0.07, 0.1, 0.03, D, Mat.Plain);
    return s.pole([0, 0.92, 0.1], [0, 0.92, 0.42], 0.045);
  },
  moulinperse: () => {
    // Deux hauts murs de terre font un couloir : le vent n'entre que d'un côté de l'axe.
    const s = S().box(0, 0, 0, 1.0, 0.36, 0.7, W, Mat.Adobe).door(0, 0, 0.35, 0.18, 0.26);
    for (const e of [-1, 1]) s.box(e * 0.44, 0.36, 0, 0.1, 0.78, 0.7, W, Mat.Adobe);
    s.box(-0.24, 0.36, 0.31, 0.3, 0.76, 0.07, W, Mat.Adobe);
    return s.pole([-0.48, 1.1, 0], [0.48, 1.1, 0], 0.035);
  },
  beffroi: () => {
    // Une tour carrée, une cloche dans ses baies, un toit pointu entre quatre clochetons.
    const s = S().frustum(0, 0, 0, 0.62, 0.9, 0.62, 0.54, 0.54, P, Mat.Stone);
    s.box(0, 0, 0.3, 0.26, 0.36, 0.06, D, Mat.Plain).box(0, 0.36, 0.315, 0.34, 0.05, 0.05, O, Mat.Plain);
    for (const y of [0.46]) for (const x of [-0.13, 0.13]) s.box(x, y, 0.285, 0.07, 0.17, 0.02, D, Mat.Plain);
    s.box(0, 0.9, 0, 0.66, 0.05, 0.66, O, Mat.Plain);
    for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) s.box(x, 0.95, z, 0.1, 0.26, 0.1, P, Mat.Stone).frustum(x, 1.21, z, 0.13, 0.2, 0.13, 0.01, 0.01, R, Mat.Planks);
    // La cloche.
    s.lathe(0, 0.98, 0, [[0.12, 0], [0.09, 0.08], [0.06, 0.15], [0, 0.17]], 9, T, Mat.Plain);
    s.box(0, 1.21, 0, 0.5, 0.04, 0.5, P, Mat.Plain).frustum(0, 1.25, 0, 0.5, 0.4, 0.5, 0.02, 0.02, R, Mat.Planks);
    return s.pole([0, 1.6, 0], [0, 1.7, 0], 0.014, O);
  },
  repaire: () => {
    // Trois abris de branches autour d'un feu, un cerf pendu à une perche, des arcs contre un tronc.
    const s = S();
    for (const [a, w] of [[2.6, 0.5], [0.5, 0.44], [4.5, 0.4]] as const) {
      const x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62, ux = -Math.sin(a), uz = Math.cos(a);
      for (const e of [-1, 1]) s.pole([x + ux * e * w * 0.6, 0, z + uz * e * w * 0.6], [x * 0.86 + ux * e * w * 0.6, 0.42, z * 0.86 + uz * e * w * 0.6], 0.026);
      for (let k = -3; k <= 3; k++) s.pole([x * 0.84 + (ux * k * w) / 5, 0.44, z * 0.84 + (uz * k * w) / 5], [x * 1.44 + (ux * k * w) / 5, 0, z * 1.44 + (uz * k * w) / 5], 0.052, k % 2 ? R : B, Mat.Leaf);
      s.pole([x * 0.86 - ux * w * 0.72, 0.42, z * 0.86 - uz * w * 0.72], [x * 0.86 + ux * w * 0.72, 0.42, z * 0.86 + uz * w * 0.72], 0.028).box(x * 1.04, 0, z * 1.04, 0.26, 0.05, 0.26, O, Mat.Hide);
    }
    for (let k = 0; k < 7; k++) s.box(Math.cos(k * 0.9) * 0.14, 0, Math.sin(k * 0.9) * 0.14, 0.08, 0.06, 0.08, P, Mat.Stone);
    for (const a of [0.3, 1.4, 2.5]) s.pole([Math.cos(a) * 0.1, 0.02, Math.sin(a) * 0.1], [-Math.cos(a) * 0.1, 0.08, -Math.sin(a) * 0.1], 0.024, D);
    for (const x of [-0.14, 0.42]) s.pole([x, 0, 0.72], [x + 0.03, 0.44, 0.72], 0.022);
    s.pole([-0.16, 0.42, 0.72], [0.46, 0.42, 0.72], 0.018).box(0.14, 0.14, 0.72, 0.13, 0.26, 0.09, B, Mat.Hide).pole([0.14, 0.14, 0.72], [0.14, 0.02, 0.76], 0.03, B, Mat.Hide);
    return s;
  },
  grotte: () => {
    // De gros rochers, une bouche noire, une peau tendue devant.
    const s = S();
    for (const [x, z, r, h] of [[-0.42, -0.3, 0.46, 0.6], [0.3, -0.38, 0.5, 0.74], [0.72, 0.02, 0.3, 0.36], [-0.78, 0.1, 0.26, 0.3], [0, -0.62, 0.44, 0.52]]) s.dome(x, 0, z, r, h, 7, P, Mat.Stone, 3);
    s.box(-0.06, 0, 0.02, 0.34, 0.34, 0.16, D, Mat.Plain).box(-0.06, 0.34, 0.03, 0.5, 0.14, 0.2, P, Mat.Stone);
    for (const x of [0.2, 0.62]) s.pole([x, 0, 0.62], [x, 0.38, 0.6], 0.022);
    s.poly([[0.14, 0.5, 0.12], [0.7, 0.46, 0.14], [0.66, 0.37, 0.66], [0.16, 0.37, 0.66]], [0.4, 0, 0.4], O, Mat.Hide);
    for (let k = 0; k < 7; k++) s.box(-0.3 + Math.cos(k * 0.9) * 0.13, 0, 0.52 + Math.sin(k * 0.9) * 0.13, 0.08, 0.06, 0.08, P, Mat.Stone);
    return s.box(0.42, 0, 0.42, 0.16, 0.12, 0.12, B, Mat.Planks).box(0.56, 0, 0.36, 0.11, 0.09, 0.1, T, Mat.Plain);
  },
  tourtambour: () => {
    const s = S().frustum(0, 0, 0, 1.0, 0.5, 0.86, 0.86, 0.72, P, Mat.Stone).box(0, 0, 0.42, 0.24, 0.32, 0.06, D, Mat.Plain);
    let y = 0.5, w = 0.66;
    for (let k = 0; k < 2; k++, w -= 0.16) {
      s.box(0, y, 0, w, 0.24, w * 0.86, T, Mat.Planks).box(0, y + 0.04, w * 0.44, w * 0.5, 0.15, 0.02, D, Mat.Plain);
      s.frustum(0, y + 0.22, 0, w + 0.34, 0.16, w * 0.86 + 0.34, w * 0.6, w * 0.5, R, Mat.Planks);
      y += 0.36;
    }
    return s.pole([0, y, 0], [0, y + 0.14, 0], 0.02);
  },
  tourcrieur: () => {
    const s = S().frustum(0, 0, 0, 0.56, 1.0, 0.56, 0.36, 0.36, W, Mat.Adobe).door(0, 0, 0.28, 0.16, 0.28);
    battlements(s, 0, 1.0, 0, 0.38, 0.38, W, Mat.Adobe).frustum(0, 1.0, 0, 0.22, 0.3, 0.22, 0.16, 0.16, W, Mat.Adobe).dome(0, 1.3, 0, 0.1, 0.12, 9, O, Mat.Plain, 4);
    // Les perches qui restent dans le mur servent d'échafaudage.
    for (const y of [0.4, 0.66]) for (const x of [-0.1, 0.1]) s.pole([x, y, 0.2], [x, y, 0.36], 0.012).pole([0.2, y, x], [0.35, y, x], 0.012);
    return s.band([-0.18, 0.84, 0.215], [0.18, 0.84, 0.215], 0.1, [0, 0, 0]);
  },
  nefs: () => {
    // Une nef très haute, des bas-côtés, un transept, des arcs-boutants, deux tours à flèches.
    const s = S();
    s.box(0, 0, -0.18, 0.46, 0.74, 1.36, P, Mat.Stone).gable(0, 0.74, -0.18, 0.56, 1.42, 0.3, R, Mat.Planks, { end: [P, Mat.Stone] });
    for (const e of [-1, 1]) {
      s.box(e * 0.36, 0, -0.18, 0.26, 0.38, 1.2, P, Mat.Stone, [R, Mat.Planks]);
      for (const z of [-0.62, -0.02, 0.24]) s.frustum(e * 0.56, 0, z, 0.1, 0.52, 0.08, 0.05, 0.05, O, Mat.Stone).pole([e * 0.55, 0.5, z], [e * 0.24, 0.68, z], 0.022, P);
      for (const z of [-0.62, -0.02, 0.24]) s.box(e * 0.235, 0.46, z, 0.012, 0.2, 0.09, T, Mat.Plain).box(e * 0.495, 0.1, z + 0.12, 0.012, 0.18, 0.09, T, Mat.Plain);
      s.box(e * 0.3, 0, 0.6, 0.3, 0.98, 0.3, P, Mat.Stone).box(e * 0.3, 0.68, 0.755, 0.07, 0.2, 0.02, D, Mat.Plain);
      s.box(e * 0.3, 0.98, 0.6, 0.34, 0.04, 0.34, O, Mat.Plain).frustum(e * 0.3, 1.02, 0.6, 0.28, 0.52, 0.28, 0.01, 0.01, R, Mat.Planks);
    }
    const cross = S().box(0, 0, 0, 0.34, 0.66, 1.3, P, Mat.Stone).gable(0, 0.66, 0, 0.42, 1.36, 0.28, R, Mat.Planks, { end: [P, Mat.Stone] });
    s.add(cross.turn().move(0, 0, -0.34)).frustum(0, 0.98, -0.34, 0.15, 0.5, 0.15, 0.01, 0.01, R, Mat.Planks);
    // La porte et la rosace.
    s.box(0, 0, 0.72, 0.3, 0.74, 0.08, P, Mat.Stone).box(0, 0, 0.77, 0.16, 0.28, 0.02, D, Mat.Plain);
    const rose: V3[] = [];
    for (let k = 0; k < 12; k++) rose.push([Math.cos((k / 12) * Math.PI * 2) * 0.12, 0.52 + Math.sin((k / 12) * Math.PI * 2) * 0.12, 0.775]);
    for (let k = 0; k < 12; k++) s.poly([[0, 0.52, 0.78], rose[k], rose[(k + 1) % 12]], [0, 0.5, 0], k % 2 ? T : D, Mat.Plain);
    return s.lathe(0, 0, -0.86, [[0.24, 0], [0.24, 0.62], [0.27, 0.62], [0, 0.86]], 10, P, Mat.Stone);
  },
  bardeaux: () => {
    const s = S();
    let y = 0;
    for (const [w, d, h, r] of [[1.0, 1.3, 0.3, 0.22], [0.66, 0.96, 0.24, 0.26], [0.36, 0.56, 0.2, 0.3]]) {
      s.box(0, y, 0, w, h, d, B, Mat.Logs).gable(0, y + h, 0, w + 0.2, d + 0.18, r, R, Mat.Planks, { end: [B, Mat.Planks], thick: 0.04 });
      for (const e of [-1, 1]) s.pole([0, y + h + r, e * (d / 2 + 0.08)], [0, y + h + r + 0.16, e * (d / 2 + 0.2)], 0.02, T);
      y += h + r * 0.62;
    }
    s.box(0, 0, 0.76, 0.34, 0.24, 0.24, B, Mat.Planks).gable(0, 0.24, 0.78, 0.46, 0.34, 0.24, R, Mat.Planks, { end: [T, Mat.Planks] }).box(0, 0, 0.885, 0.15, 0.2, 0.02, D, Mat.Plain);
    return s.frustum(0, y + 0.06, 0, 0.16, 0.16, 0.16, 0.14, 0.14, B, Mat.Planks).frustum(0, y + 0.2, 0, 0.22, 0.27, 0.22, 0.01, 0.01, R, Mat.Planks);
  },
  grandecoupole: () => {
    const s = S().box(0, 0, 0, 1.4, 0.44, 1.3, W, Mat.Stone).box(0, 0.44, 0, 0.96, 0.2, 0.96, W, Mat.Stone);
    for (const e of [-1, 1]) s.dome(0, 0.42, e * 0.44, 0.34, 0.26, 14, T, Mat.Plain, 5).box(e * 0.62, 0, 0.3, 0.14, 0.66, 0.2, W, Mat.Stone).box(e * 0.62, 0, -0.3, 0.14, 0.66, 0.2, W, Mat.Stone);
    s.drum(0, 0.64, 0, 0.45, 0.1, 18, O, Mat.Plain).dome(0, 0.74, 0, 0.47, 0.4, 18, T, Mat.Plain, 7).pole([0, 1.12, 0], [0, 1.28, 0], 0.018, O);
    ring(12, 0.455, (x, z) => s.box(x, 0.65, z, 0.05, 0.08, 0.05, D, Mat.Plain));
    s.box(0, 0, 0.74, 1.1, 0.26, 0.2, W, Mat.Stone);
    for (const x of [-0.36, -0.12, 0.12, 0.36]) s.box(x, 0, 0.845, 0.13, 0.18, 0.02, D, Mat.Plain);
    return s;
  },
  colonnades: () => {
    // Une cour entourée de galeries, une salle à petites coupoles, une tour carrée à étages.
    const s = S();
    for (const e of [-1, 1]) wall(s, [-0.86, e * 0.7], [0.86, e * 0.7], 0.3, e > 0 ? 0.3 : null), wall(s, [e * 0.86, -0.7], [e * 0.86, 0.7], 0.3);
    s.box(0, 0, -0.42, 1.6, 0.34, 0.5, W, Mat.Adobe);
    for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) s.dome(x, 0.34, -0.42, x ? 0.11 : 0.17, x ? 0.12 : 0.22, 10, x ? O : T, Mat.Plain, 4).box(x, 0, -0.165, 0.15, 0.22, 0.02, D, Mat.Plain);
    for (const e of [-1, 1]) for (const z of [-0.02, 0.2, 0.42]) column(s, e * 0.62, 0, z, 0.24, 0.8);
    s.box(0, 0, 0.2, 0.24, 0.05, 0.24, O, Mat.Plain).box(0, 0.05, 0.2, 0.16, 0.02, 0.16, D, Mat.Plain);
    s.box(0.66, 0, 0.56, 0.34, 0.8, 0.34, W, Mat.Stone).box(0.66, 0.8, 0.56, 0.24, 0.32, 0.24, W, Mat.Adobe).drum(0.66, 1.12, 0.56, 0.08, 0.16, 9, W, Mat.Adobe).dome(0.66, 1.28, 0.56, 0.09, 0.12, 9, T, Mat.Plain, 4);
    battlements(s, 0.66, 0.8, 0.56, 0.36, 0.36, O, Mat.Plain);
    return s.band([0.5, 0.64, 0.735], [0.82, 0.64, 0.735], 0.1, [0.66, 0.6, 0.5]);
  },
  banco: () => {
    const s = S().box(0, 0, 0, 1.6, 0.1, 1.2, W, Mat.Adobe).box(0, 0.1, -0.06, 1.4, 0.5, 0.9, W, Mat.Adobe);
    for (const [x, h] of [[-0.44, 0.88], [0, 1.08], [0.44, 0.88]]) {
      s.frustum(x, 0.1, 0.42, 0.32, h - 0.1, 0.22, 0.2, 0.14, W, Mat.Adobe).cone(x, h, 0.42, 0.1, 0.26, 8, W, Mat.Adobe, 0.01).dome(x, h + 0.25, 0.42, 0.025, 0.05, 6, O, Mat.Plain, 3);
      for (let y = 0.34; y < h; y += 0.17) for (const e of [-0.06, 0.06]) s.pole([x + e, y, 0.44], [x + e, y, 0.6], 0.012);
      s.box(x, 0.1, 0.54, 0.1, 0.18, 0.02, D, Mat.Plain);
    }
    // Les pilastres pointus tout le long des murs.
    for (let k = 0; k <= 8; k++) {
      const x = -0.68 + k * 0.17;
      if (Math.abs(Math.abs(x) - 0.44) > 0.1 && Math.abs(x) > 0.12) s.frustum(x, 0.1, 0.4, 0.07, 0.5, 0.07, 0.05, 0.05, W, Mat.Adobe).cone(x, 0.6, 0.4, 0.035, 0.12, 6, W, Mat.Adobe, 0.005);
    }
    for (const e of [-1, 1]) for (const z of [-0.44, -0.24, -0.04, 0.16]) s.frustum(e * 0.71, 0.1, z, 0.07, 0.5, 0.07, 0.05, 0.05, W, Mat.Adobe).cone(e * 0.71, 0.6, z, 0.035, 0.12, 6, W, Mat.Adobe, 0.005);
    return s;
  },
  pagode: () => {
    const s = S().box(0, 0, 0, 1.3, 0.1, 1.3, P, Mat.Stone);
    s.poly([[-0.16, 0, 0.86], [0.16, 0, 0.86], [0.16, 0.1, 0.65], [-0.16, 0.1, 0.65]], [0, 0, 0], O, Mat.Stone);
    let y = 0.1, w = 0.68;
    for (let k = 0; k < 5; k++, w -= 0.085) {
      s.box(0, y, 0, w, 0.17, w, T, Mat.Planks).box(0, y + 0.015, w / 2, w * 0.3, 0.13, 0.02, D, Mat.Plain);
      s.frustum(0, y + 0.17, 0, w + 0.24, 0.08, w + 0.24, w - 0.04, w - 0.04, R, Mat.Planks);
      for (const a of [-1, 1]) for (const b of [-1, 1]) s.pole([a * (w / 2 + 0.11), y + 0.175, b * (w / 2 + 0.11)], [a * (w / 2 + 0.17), y + 0.24, b * (w / 2 + 0.17)], 0.016, O);
      y += 0.252;
    }
    return s.pole([0, y, 0], [0, y + 0.3, 0], 0.022, O).drum(0, y + 0.08, 0, 0.05, 0.02, 8, O, Mat.Plain).drum(0, y + 0.15, 0, 0.04, 0.02, 8, O, Mat.Plain);
  },
  iwans: () => {
    // Un portail immense, une arche sombre, deux tours fines, une coupole bleue derrière.
    const s = S().box(0, 0, -0.1, 1.7, 0.42, 1.0, W, Mat.Adobe);
    s.drum(0, 0.42, -0.26, 0.3, 0.2, 14, T, Mat.Plain).ringBand(0, 0.45, -0.26, 0.305, 0.12, 14).dome(0, 0.62, -0.26, 0.33, 0.42, 14, T, Mat.Plain, 7).pole([0, 1.02, -0.26], [0, 1.16, -0.26], 0.016, O);
    s.box(0, 0, 0.46, 0.84, 0.98, 0.2, T, Mat.Plain).box(0, 0, 0.565, 0.7, 0.9, 0.02, W, Mat.Adobe);
    s.poly([[-0.22, 0, 0.585], [0.22, 0, 0.585], [0.22, 0.46, 0.585], [-0.22, 0.46, 0.585]], [0, 0.2, 0], D, Mat.Plain).poly([[-0.22, 0.46, 0.585], [0.22, 0.46, 0.585], [0, 0.72, 0.585]], [0, 0.2, 0], D, Mat.Plain);
    s.band([-0.34, 0.8, 0.59], [0.34, 0.8, 0.59], 0.13, [0, 0, 0]);
    for (const e of [-1, 1]) {
      s.lathe(e * 0.86, 0, 0.42, [[0.12, 0], [0.085, 0.9], [0.12, 0.96], [0.12, 1.02], [0, 1.1]], 10, T, Mat.Plain).ringBand(e * 0.86, 0.5, 0.42, 0.104, 0.12, 10);
      for (const x of [0.5, 0.68]) s.box(e * x, 0.06, 0.405, 0.12, 0.26, 0.02, T, Mat.Plain).box(e * x, 0.06, 0.415, 0.08, 0.2, 0.02, D, Mat.Plain);
    }
    return s;
  },
  monolithe: () => {
    // Au fond d'une fosse taillée dans la roche, un bloc en croix creusé de portes et de fenêtres.
    const s = S();
    for (const e of [-1, 1]) s.frustum(e * 0.92, 0, 0, 0.3, 0.42, 1.7, 0.16, 1.6, P, Mat.Turf).frustum(0, 0, -0.86, 1.8, 0.46, 0.26, 1.7, 0.14, P, Mat.Turf);
    s.box(0, 0, 0, 1.24, 0.08, 1.24, P, Mat.Stone).box(0, 0.08, 0, 0.4, 0.82, 1.04, T, Mat.Stone).box(0, 0.08, 0, 1.04, 0.82, 0.4, T, Mat.Stone);
    for (const y of [0.34, 0.62, 0.9]) s.box(0, y, 0, 0.43, 0.03, 1.07, O, Mat.Plain).box(0, y, 0, 1.07, 0.03, 0.43, O, Mat.Plain);
    for (const k of [0, 1]) s.box(0, 0.93 + k * 0.035, 0, 0.3 - k * 0.12, 0.035, 0.94 - k * 0.14, P, Mat.Plain).box(0, 0.93 + k * 0.035, 0, 0.94 - k * 0.14, 0.035, 0.3 - k * 0.12, P, Mat.Plain);
    s.box(0, 0.08, 0.525, 0.14, 0.22, 0.02, D, Mat.Plain);
    for (const y of [0.42, 0.7]) s.box(0, y, 0.525, 0.09, 0.12, 0.02, D, Mat.Plain).box(0.525, y, 0, 0.02, 0.12, 0.09, D, Mat.Plain).box(-0.525, y, 0, 0.02, 0.12, 0.09, D, Mat.Plain);
    return s;
  },
  cloitre: () => {
    const s = S().box(0.1, 0, 0.06, 0.62, 0.03, 0.62, R, Mat.Turf);
    // Trois ailes basses, l'église sur le quatrième côté, un puits au milieu du jardin.
    for (const [x, z, w, d] of [[0.62, 0.06, 0.26, 1.12]] as const) s.box(x, 0, z, w, 0.26, d, P, Mat.Stone).gable(x, 0.26, z, w + 0.1, d + 0.1, 0.18, R, Mat.Planks, { end: [P, Mat.Stone] });
    const wing = S().box(0, 0, 0, 0.26, 0.26, 1.0, P, Mat.Stone).gable(0, 0.26, 0, 0.36, 1.06, 0.18, R, Mat.Planks, { end: [P, Mat.Stone] });
    s.add(wing.turn().move(0.1, 0, 0.56));
    const church = S().box(0, 0, 0, 0.36, 0.46, 1.5, P, Mat.Stone).gable(0, 0.46, 0, 0.46, 1.58, 0.26, R, Mat.Planks, { end: [P, Mat.Stone] });
    s.add(church.turn().move(0, 0, -0.52));
    s.box(-0.62, 0, -0.52, 0.32, 0.86, 0.36, P, Mat.Stone).frustum(-0.62, 0.86, -0.52, 0.38, 0.42, 0.42, 0.01, 0.01, R, Mat.Planks).box(-0.62, 0.64, -0.335, 0.1, 0.14, 0.02, D, Mat.Plain);
    s.box(-0.36, 0, 0.06, 0.24, 0.26, 1.0, P, Mat.Stone, [R, Mat.Planks]);
    for (const z of [-0.2, 0, 0.2]) column(s, 0.45, 0, z, 0.2, 0.7), column(s, -0.2, 0, z, 0.2, 0.7);
    s.box(0.1, 0, 0.7, 0.16, 0.22, 0.03, D, Mat.Plain).drum(0.1, 0.03, 0.06, 0.08, 0.08, 9, O, Mat.Stone);
    // Le potager et les ruches, dehors.
    for (const x of [-0.8, -0.68, -0.56]) s.box(x, 0, 0.5, 0.07, 0.04, 0.5, R, Mat.Turf);
    for (const z of [0.86, 0.98]) s.dome(-0.7, 0, z, 0.06, 0.12, 7, O, Mat.Thatch, 3);
    return s;
  },
  lamaserie: () => {
    const s = S().frustum(0, 0, -0.16, 1.9, 0.3, 1.2, 1.6, 1.0, P, Mat.Stone);
    const block = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      s.frustum(x, y, z, w, h, d, w * 0.9, d * 0.9, W, Mat.Adobe).box(x, y + h - 0.06, z, w * 0.93, 0.07, d * 0.93, T, Mat.Sticks);
      const n = Math.max(2, Math.round(w / 0.16));
      for (let r = 0.1; r < h - 0.14; r += 0.17) for (let k = 0; k < n; k++) s.box(x - w * 0.42 + ((k + 0.5) / n) * w * 0.84, y + r, z + d / 2 - 0.004 - (r / h) * d * 0.05, 0.05, 0.09, 0.02, D, Mat.Plain);
    };
    block(-0.5, 0.3, -0.1, 0.62, 0.4, 0.6);
    block(0.52, 0.3, -0.06, 0.58, 0.46, 0.6);
    block(0, 0.3, -0.24, 0.8, 0.74, 0.66);
    s.box(0, 1.04, -0.24, 0.42, 0.12, 0.36, T, Mat.Planks).frustum(0, 1.15, -0.24, 0.62, 0.14, 0.54, 0.26, 0.2, O, Mat.Plain).pole([0, 1.28, -0.24], [0, 1.42, -0.24], 0.025, O);
    stairs(s, 0.12, 0.3, 0.8, 0.4).box(0, 0.3, 0.13, 0.16, 0.22, 0.02, D, Mat.Plain);
    return s.banner(-0.86, 0.12, 0.42, 0.5, 0.16, 0.3).banner(0.86, 0.12, 0.42, 0.5, 0.16, 0.3);
  },
  stoupas: () => {
    const bell = (s: Shape, x: number, z: number, k: number) => s.lathe(x, 0, z, [[0.44 * k, 0], [0.44 * k, 0.1 * k], [0.36 * k, 0.12 * k], [0.36 * k, 0.24 * k], [0.32 * k, 0.4 * k], [0.18 * k, 0.6 * k], [0.12 * k, 0.64 * k], [0.12 * k, 0.72 * k], [0.05 * k, 0.86 * k], [0, 1.2 * k]], 16, O, Mat.Plain);
    const s = S().box(0, 0, 0, 1.9, 0.06, 1.5, P, Mat.Stone);
    bell(s, -0.36, -0.14, 1.15);
    for (const [x, z] of [[-0.82, 0.5], [0.06, 0.56], [-0.86, -0.6]]) bell(s, x, z, 0.36);
    s.ringBand(-0.36, 0.16, -0.14, 0.425, 0.09, 16);
    // La salle où l'on dort et où l'on étudie.
    s.box(0.58, 0.06, -0.1, 0.5, 0.26, 0.9, T, Mat.Planks).gable(0.58, 0.32, -0.1, 0.72, 1.12, 0.16, R, Mat.Planks).gable(0.58, 0.42, -0.1, 0.46, 0.84, 0.22, R, Mat.Planks);
    return s.box(0.58, 0.06, 0.355, 0.14, 0.2, 0.02, D, Mat.Plain);
  },
  zaouia: () => {
    const s = S();
    for (const e of [-1, 1]) wall(s, [-0.8, e * 0.62], [0.8, e * 0.62], 0.22, e > 0 ? 0.26 : null), wall(s, [e * 0.8, -0.62], [e * 0.8, 0.62], 0.22);
    s.box(-0.3, 0, -0.26, 0.56, 0.44, 0.52, O, Mat.Adobe).drum(-0.3, 0.44, -0.26, 0.22, 0.08, 12, O, Mat.Plain).dome(-0.3, 0.52, -0.26, 0.25, 0.3, 14, O, Mat.Plain, 6).pole([-0.3, 0.8, -0.26], [-0.3, 0.92, -0.26], 0.014, T);
    battlements(s, -0.3, 0.44, -0.26, 0.56, 0.52, O, Mat.Plain).door(-0.3, 0, 0, 0.16, 0.26, T);
    s.box(0.44, 0, -0.34, 0.6, 0.26, 0.4, W, Mat.Adobe);
    for (const x of [0.26, 0.44, 0.62]) s.dome(x, 0.26, -0.34, 0.08, 0.08, 8, W, Mat.Adobe, 3).box(x, 0, -0.135, 0.09, 0.16, 0.02, D, Mat.Plain);
    s.box(0.62, 0, 0.42, 0.2, 0.7, 0.2, O, Mat.Adobe).dome(0.62, 0.7, 0.42, 0.09, 0.12, 9, T, Mat.Plain, 4);
    return s.drum(0.14, 0, 0.22, 0.09, 0.1, 9, P, Mat.Stone).pole([0.03, 0.1, 0.22], [0.14, 0.3, 0.22], 0.012).pole([0.25, 0.1, 0.22], [0.14, 0.3, 0.22], 0.012);
  },
  lices: () => {
    // Un pré clos : la barrière au milieu, une clôture basse autour, une tribune couverte et deux tentes au bout.
    const s = S();
    for (let k = 0; k <= 8; k++) s.pole([-0.6 + k * 0.15, 0, 0], [-0.6 + k * 0.15, 0.1, 0], 0.009);
    s.box(0, 0.05, 0, 1.24, 0.05, 0.012, T, Mat.Plain);
    for (let k = 0; k < 8; k += 2) s.box(-0.53 + k * 0.15, 0.052, 0, 0.14, 0.046, 0.016, O, Mat.Plain);
    for (const z of [-0.42, 0.4]) {
      for (let k = 0; k <= 8; k++) s.pole([-0.84 + k * 0.21, 0, z], [-0.84 + k * 0.21, 0.09, z], 0.008);
      s.pole([-0.86, 0.075, z], [0.86, 0.075, z], 0.007);
    }
    // La tribune, au nord, avec son dais.
    for (const [y, z] of [[0, -0.56], [0.06, -0.64], [0.12, -0.72]]) s.box(0, 0, z, 0.7, 0.05 + y, 0.08, B, Mat.Planks);
    for (const x of [-0.34, 0, 0.34]) s.pole([x, 0, -0.5], [x, 0.36, -0.5], 0.01).pole([x, 0, -0.77], [x, 0.4, -0.77], 0.01);
    for (let k = 0; k < 6; k++) s.poly([[-0.36 + k * 0.12, 0.36, -0.48], [-0.24 + k * 0.12, 0.36, -0.48], [-0.24 + k * 0.12, 0.41, -0.79], [-0.36 + k * 0.12, 0.41, -0.79]], [0, 0, -0.6], k % 2 ? O : T, Mat.Plain);
    for (const e of [-1, 1]) {
      const x = e * 0.92, z = e * -0.1;
      s.drum(x, 0, z, 0.13, 0.13, 10, O, Mat.Plain).cone(x, 0.13, z, 0.16, 0.17, 10, T, Mat.Plain, 0.005).box(x, 0, z + 0.125, 0.06, 0.1, 0.02, D, Mat.Plain);
      s.banner(x, 0, z + e * 0.2, 0.4, 0.13, 0.12);
    }
    for (const x of [-0.42, 0.42]) s.banner(x, 0, -0.46, 0.5, 0.12, 0.1);
    return s;
  },
  fosse: () => {
    // Trois longues buttes blanches de chaux, un piquet pour chacun, une pelle, une charrette vide.
    const s = S(), lime = O, soil = B;
    for (const [k, z] of [-0.42, 0, 0.42].entries()) {
      s.box(0, 0, z, 1.5, 0.05, 0.27, soil, Mat.Plain).box(0, 0.05, z, 1.36, 0.05, 0.17, k === 2 ? soil : lime, Mat.Plain);
      for (let j = 0; j < 6; j++) {
        const x = -0.6 + j * 0.24, lean = 0.05 * (((j * 7 + k * 3) % 5) - 2) * 0.5;
        s.pole([x, 0.06, z], [x + lean, 0.34, z], 0.014);
      }
    }
    s.box(-0.95, 0.12, 0.3, 0.3, 0.05, 0.2, B, Mat.Planks).box(-0.95, 0.17, 0.4, 0.3, 0.07, 0.02, B, Mat.Planks).box(-0.95, 0.17, 0.2, 0.3, 0.07, 0.02, B, Mat.Planks);
    for (const z of [0.18, 0.42]) s.drum(-0.95, 0, z, 0.1, 0.02, 9, D, Mat.Plain);
    return s.pole([-0.8, 0.13, 0.24], [-0.55, 0.02, 0.24], 0.012).pole([-0.8, 0.13, 0.36], [-0.55, 0.02, 0.36], 0.012).pole([0.88, 0, 0.2], [0.94, 0.36, 0.24], 0.013);
  },
  cendres: () => {
    // Une plate-forme de pierre noircie, un tas de cendre et des bûches, des jarres tout autour.
    const s = S(), ash = P, burnt = D;
    s.box(0, 0, 0, 1.3, 0.09, 1.0, P, Mat.Stone).box(0, 0.09, 0, 0.94, 0.03, 0.66, burnt, Mat.Plain).cone(0, 0.12, 0, 0.34, 0.12, 9, ash, Mat.Plain, 0.02);
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9;
      s.pole([Math.cos(a) * 0.36, 0.12, Math.sin(a) * 0.26], [Math.cos(a) * 0.08, 0.3, Math.sin(a) * 0.06], 0.022);
    }
    for (let k = 0; k < 14; k++) {
      const x = -0.78 + (k % 7) * 0.26, z = k < 7 ? -0.64 : 0.64;
      s.drum(x, 0, z, 0.05, 0.1, 7, k % 3 ? O : T, Mat.Plain).cone(x, 0.1, z, 0.045, 0.05, 7, D, Mat.Plain);
    }
    return s;
  },
};
