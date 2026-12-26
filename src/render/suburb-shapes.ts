import type { SUBURB_FORMS } from '../society/monuments';
import { Mat, type Tint } from './materials';
import { battlements, column, ring, stairs, tower, wall } from './monument-shapes';
import { B, C, D, E, G, O, P, R, S, T, W, type Shape } from './shape';

/** Les bâtiments des faubourgs (voir society/suburb.ts), une forme par façon de faire. Mêmes règles que les monuments. */
export type SuburbForm = (typeof SUBURB_FORMS)[number];

const pane = (s: Shape, x: number, y: number, z: number, w: number, h: number) => s.box(x, y, z, w, h, 0.02, D, Mat.Plain);
/** Une grande porte voûtée dans son cadre (façade vers z). */
const iwan = (s: Shape, x: number, z: number, w: number, h: number) =>
  pane(s.box(x, 0, z, w, h, 0.18, W, Mat.Adobe), x, 0, z + 0.095, w * 0.56, h * 0.52).frustum(x, h * 0.52, z + 0.095, w * 0.56, h * 0.18, 0.02, 0.02, 0.02, D, Mat.Plain).band([x - w * 0.46, h * 0.76, z + 0.096], [x + w * 0.46, h * 0.76, z + 0.096], h * 0.18, [x, 0, z - 1]);
const minaret = (s: Shape, x: number, z: number, h: number) => s.lathe(x, 0, z, [[0.12, 0], [0.085, h * 0.86], [0.13, h * 0.88], [0.13, h * 0.92], [0.08, h * 0.93], [0.08, h]], 10, W, Mat.Adobe).ringBand(x, h * 0.6, z, 0.102, 0.16, 10).dome(x, h, z, 0.09, 0.13, 8, T, Mat.Plain, 3);
const dome = (s: Shape, x: number, y: number, z: number, r: number, tint: Tint = O) => s.drum(x, y, z, r, r * 0.2, 12, W, Mat.Daub).dome(x, y + r * 0.2, z, r, r * 0.86, 12, tint, Mat.Plain, 4);
/** Un pavillon ouvert à toit retroussé. */
const pavilion = (s: Shape, x: number, z: number, w: number, d: number, h: number, roof: number, y = 0) => {
  for (const e of [-1, 1]) for (const f of [-1, 0, 1]) s.pole([x + e * w * 0.42, y, z + f * d * 0.42], [x + e * w * 0.42, y + h, z + f * d * 0.42], 0.026, T);
  s.frustum(x, y + h, z, w * 1.2, roof * 0.45, d * 1.2, w * 0.7, d * 0.7, R, Mat.Leaf).gable(x, y + h + roof * 0.42, z, w * 0.78, d * 0.84, roof * 0.6, R, Mat.Leaf, { lift: 0.08, flare: 0.1, end: [O, Mat.Motif0] });
  return s;
};
const house = (w: number, d: number, h: number, roof: number, mat = Mat.Planks) => S().box(0, 0, 0, w, h, d, P, Mat.Stone).gable(0, h, 0, w + 0.14, d + 0.12, roof, R, mat, { end: [P, Mat.Stone] });
const stall = (s: Shape, x: number, z: number, tint: Tint) => s.box(x, 0, z, 0.2, 0.1, 0.12, B, Mat.Planks).box(x - 0.04, 0.1, z, 0.08, 0.05, 0.07, tint, Mat.Plain).box(x + 0.05, 0.1, z, 0.06, 0.04, 0.07, O, Mat.Plain);

const k0 = (x: number) => Math.round(x * 10) % 2 === 0;
/** Une perche entre deux fourches, et du poisson ouvert qui pend. */
const fishRack = (s: Shape, x: number, z: number, w: number) => {
  for (const e of [-1, 1]) s.pole([x + e * w * 0.5, 0, z - 0.07], [x + e * w * 0.5, 0.36, z], 0.016).pole([x + e * w * 0.5, 0, z + 0.07], [x + e * w * 0.5, 0.36, z], 0.016);
  for (const y of [0.2, 0.34]) {
    s.pole([x - w * 0.5, y, z], [x + w * 0.5, y, z], 0.01);
    for (let k = 0; k < Math.round(w * 11); k++) s.frustum(x - w * 0.46 + k * 0.088, y - 0.1, z, 0.018, 0.1, 0.012, 0.046, 0.014, k % 4 ? O : P, Mat.Plain);
  }
  return s;
};

export const SUBURB: Record<string, () => Shape> = {
  // --- Vendre à l'abri ---
  halle: () => {
    // Un seul grand toit posé sur des poteaux, des étals dessous, un clocheton au milieu.
    const s = S().box(0, 0, 0, 1.9, 0.05, 1.2, P, Mat.Stone);
    for (let k = 0; k < 6; k++) for (const z of [-0.5, -0.18, 0.18, 0.5]) {
      const x = -0.85 + k * 0.34;
      s.pole([x, 0.05, z], [x, 0.46, z], 0.034).pole([x, 0.32, z], [x + 0.1, 0.46, z], 0.016).pole([x, 0.32, z], [x - 0.1, 0.46, z], 0.016);
    }
    for (let k = 0; k < 5; k++) stall(s, -0.68 + k * 0.34, 0.36, k % 2 ? T : C), stall(s, -0.68 + k * 0.34, -0.34, k % 2 ? C : T);
    s.add(S().gable(0, 0.46, 0, 1.36, 2.04, 0.66, R, Mat.Thatch, { end: [B, Mat.Planks], thick: 0.06 }).turn());
    return s.box(0, 1.0, 0, 0.24, 0.26, 0.24, B, Mat.Planks).frustum(0, 1.26, 0, 0.34, 0.28, 0.34, 0.01, 0.01, R, Mat.Planks).box(0, 1.06, 0.125, 0.1, 0.14, 0.01, D, Mat.Plain);
  },
  souk: () => {
    const s = S().box(0, 0, 0, 1.9, 0.42, 1.1, W, Mat.Adobe);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) dome(s, -0.74 + i * 0.37, 0.42, -0.36 + j * 0.36, 0.15, j === 1 ? O : W);
    for (let k = 0; k < 6; k++) {
      const x = -0.78 + k * 0.312;
      pane(s, x, 0, 0.555, 0.2, 0.28).poly([[x - 0.14, 0.34, 0.56], [x + 0.14, 0.34, 0.56], [x + 0.14, 0.26, 0.78], [x - 0.14, 0.26, 0.78]], [x, 0, 0.6], k % 2 ? C : O, Mat.Felt);
      s.pole([x - 0.13, 0, 0.77], [x - 0.13, 0.27, 0.77], 0.011).pole([x + 0.13, 0, 0.77], [x + 0.13, 0.27, 0.77], 0.011);
      if (k % 2) stall(s, x, 0.68, T);
    }
    return s;
  },
  bazar: () => {
    // Une croisée d'allées voûtées, une grande coupole au milieu, une porte vernie.
    const s = S().box(0, 0, 0, 1.9, 0.36, 0.5, W, Mat.Adobe).box(0, 0, 0, 0.5, 0.36, 1.4, W, Mat.Adobe);
    for (const e of [-1, 1]) for (const k of [0.46, 0.76]) dome(s, e * k, 0.36, 0, 0.15), k < 0.7 && dome(s, 0, 0.36, e * k, 0.15);
    s.drum(0, 0, 0, 0.46, 0.62, 16, W, Mat.Adobe).ringBand(0, 0.44, 0, 0.466, 0.15, 16).lathe(0, 0.62, 0, [[0.45, 0], [0.42, 0.2], [0.28, 0.4], [0.1, 0.5]], 16, T, Mat.Plain).drum(0, 1.11, 0, 0.1, 0.08, 8, D, Mat.Plain);
    iwan(s, 0, 0.72, 0.62, 0.86);
    for (const x of [-0.8, -0.56, 0.56, 0.8]) pane(s, x, 0, 0.255, 0.14, 0.24), stall(s, x, 0.4, x < 0 ? C : T);
    return s;
  },
  marchetoit: () => {
    const s = S().box(0, 0, 0, 1.9, 0.08, 1.3, P, Mat.Stone);
    for (const x of [-0.62, 0, 0.62]) pavilion(s, x, 0, 0.52, 1.16, 0.36, x ? 0.42 : 0.56, 0.08);
    for (const x of [-0.62, 0, 0.62]) for (const z of [-0.3, 0.1, 0.5]) stall(s, x, z, z ? C : T);
    return s;
  },
  // --- Soigner ---
  hoteldieu: () => {
    // Une très longue salle, un toit de tuiles à losanges, une petite tour et la cour des remèdes.
    const s = house(0.62, 1.8, 0.44, 0.62).turn().move(0, 0, -0.24);
    for (let k = 0; k < 6; k++) pane(s, -0.72 + k * 0.29, 0.12, 0.075, 0.1, 0.26).box(-0.58 + k * 0.29, 0, 0.1, 0.05, 0.36, 0.08, P, Mat.Stone);
    for (let k = 0; k < 4; k++) s.poly([[-0.62 + k * 0.42, 0.56, 0.035], [-0.52 + k * 0.42, 0.7, -0.045], [-0.62 + k * 0.42, 0.84, -0.13], [-0.72 + k * 0.42, 0.7, -0.045]], [0, 0, -0.3], T, Mat.Plain);
    s.frustum(0.3, 0.98, -0.24, 0.18, 0.22, 0.18, 0.16, 0.16, B, Mat.Planks).frustum(0.3, 1.2, -0.24, 0.24, 0.36, 0.24, 0.01, 0.01, R, Mat.Planks);
    wall(wall(s, [-0.86, 0.1], [-0.86, 0.72], 0.16), [0.86, 0.1], [0.86, 0.72], 0.16);
    wall(s, [-0.86, 0.72], [0.86, 0.72], 0.16, 0.3);
    for (const x of [-0.6, -0.36, 0.36, 0.6]) s.box(x, 0, 0.42, 0.16, 0.05, 0.36, W, Mat.Turf);
    return s;
  },
  bimaristan: () => {
    const s = S();
    for (const e of [-1, 1]) s.box(e * 0.68, 0, 0, 0.36, 0.42, 1.3, W, Mat.Adobe), battlements(s, e * 0.68, 0.42, 0, 0.36, 1.3, W, Mat.Daub);
    s.box(0, 0, -0.5, 1.0, 0.42, 0.34, W, Mat.Adobe).box(0, 0, 0.56, 1.0, 0.36, 0.18, W, Mat.Adobe);
    iwan(s, 0, 0.62, 0.5, 0.78);
    iwan(s, 0, -0.38, 0.54, 0.66);
    dome(dome(s, 0, 0.42, -0.62, 0.24, T), 0.68, 0.42, -0.42, 0.13);
    dome(s, -0.68, 0.42, -0.42, 0.13);
    // Le bassin et quatre orangers.
    s.box(0, 0, 0.1, 0.36, 0.05, 0.3, O, Mat.Stone).box(0, 0.05, 0.1, 0.28, 0.005, 0.22, T, Mat.Plain);
    for (const x of [-0.32, 0.32]) for (const z of [-0.08, 0.3]) s.pole([x, 0, z], [x, 0.14, z], 0.016).dome(x, 0.12, z, 0.09, 0.14, 7, R, Mat.Turf, 3);
    return s;
  },
  maisonsoins: () => {
    const s = S().box(0, 0, 0, 1.7, 0.12, 1.2, P, Mat.Stone);
    s.box(0, 0.12, -0.22, 0.5, 0.36, 0.5, T, Mat.Planks);
    pavilion(s, 0, -0.18, 0.72, 0.72, 0.42, 0.62, 0.12);
    for (const e of [-1, 1]) pavilion(s, e * 0.62, 0.14, 0.32, 0.66, 0.3, 0.32, 0.12);
    pane(s, 0, 0.12, 0.04, 0.16, 0.26);
    for (const x of [-0.24, -0.08, 0.08, 0.24]) s.box(x, 0.12, 0.42, 0.11, 0.04, 0.26, W, Mat.Turf);
    return stairs(s, 0.16, 0.12, 0.8, 0.58);
  },
  caseplantes: () => {
    const s = S();
    for (const [x, z, r] of [[-0.6, -0.36, 0.28], [0.04, -0.56, 0.32], [0.64, -0.3, 0.28], [-0.72, 0.28, 0.22], [0.76, 0.34, 0.22]]) {
      s.drum(x, 0, z, r, 0.34, 12, W, Mat.Daub).ringBand(x, 0.12, z, r + 0.005, 0.15, 12).cone(x, 0.33, z, r * 1.34, r * 1.35, 12, R, Mat.Thatch);
      const a = Math.atan2(-x, 0.1 - z);
      s.box(x + Math.sin(a) * r, 0, z + Math.cos(a) * r, 0.14, 0.26, 0.08, D, Mat.Plain);
    }
    // Le jardin, en rond autour du puits.
    ring(8, 0.26, (x, z, _a, k) => s.dome(x, 0, z + 0.14, 0.08, 0.05 + 0.04 * (k % 3), 7, k % 2 ? W : T, k % 2 ? Mat.Turf : Mat.Plain, 2));
    return s.drum(0, 0, 0.14, 0.09, 0.1, 9, P, Mat.Stone);
  },
  // --- Se laver ---
  etuves: () => {
    const s = S().box(0, 0, 0, 1.1, 0.36, 0.86, P, Mat.Stone).box(0, 0.36, 0, 1.18, 0.34, 0.94, W, Mat.Daub);
    for (const x of [-0.59, -0.3, 0, 0.3, 0.59]) s.pole([x, 0.36, 0.475], [x, 0.7, 0.475], 0.024);
    s.add(S().gable(0, 0.7, 0, 1.06, 1.3, 0.5, R, Mat.Thatch, { end: [W, Mat.Motif0] }).turn());
    for (const x of [-0.42, 0.34]) s.box(x, 0.8, -0.2, 0.18, 0.7, 0.18, P, Mat.Stone);
    s.door(-0.18, 0, 0.43, 0.18, 0.3, T);
    for (const x of [-0.42, -0.14, 0.16, 0.44]) pane(s, x, 0.46, 0.475, 0.11, 0.13);
    // Les cuviers, dehors, et le bois pour chauffer.
    for (const [x, z] of [[0.36, 0.72], [0.72, 0.6], [0.04, 0.78]]) s.drum(x, 0, z, 0.15, 0.17, 10, B, Mat.Planks).lathe(x, 0.172, z, [[0.12, 0], [0, 0.002]], 10, T, Mat.Plain);
    for (let k = 0; k < 6; k++) s.pole([-0.8, 0.05 + 0.08 * Math.floor(k / 3), -0.3 + (k % 3) * 0.1], [-0.6, 0.05 + 0.08 * Math.floor(k / 3), -0.3 + (k % 3) * 0.1], 0.04);
    return s;
  },
  hammam: () => {
    const s = S().box(0, 0, 0, 1.4, 0.38, 0.96, W, Mat.Adobe).box(-0.36, 0, 0.1, 0.78, 0.52, 0.9, W, Mat.Adobe);
    dome(s, -0.36, 0.52, 0.1, 0.33, O);
    for (const [x, z, r] of [[0.24, 0.22, 0.2], [0.24, -0.24, 0.18], [0.56, 0, 0.16]]) dome(s, x, 0.38, z, r, O);
    // Les trous en étoile, bouchés de verre.
    ring(6, 0.2, (x, z) => s.box(-0.36 + x, 0.8, 0.1 + z, 0.045, 0.045, 0.045, T, Mat.Plain));
    s.drum(-0.36, 0.86, 0.1, 0.07, 0.1, 8, T, Mat.Plain).box(0.6, 0, -0.42, 0.17, 0.86, 0.17, W, Mat.Adobe).box(0.6, 0.86, -0.42, 0.1, 0.05, 0.1, D, Mat.Plain);
    return s.band([-0.72, 0.36, 0.554], [0, 0.36, 0.554], 0.13, [0, 0, 0]).door(-0.36, 0, 0.55, 0.18, 0.3, T);
  },
  sauna: () => {
    const s = S().lathe(0.42, 0, 0.36, [[0.44, 0], [0.4, 0.05], [0.36, 0.05]], 14, P, Mat.Stone).lathe(0.42, 0.03, 0.36, [[0.37, 0], [0, 0.002]], 14, T, Mat.Plain);
    for (const [x, z] of [[-0.52, -0.3], [0.24, -0.52], [-0.62, 0.42]]) {
      s.box(x, 0, z, 0.5, 0.26, 0.42, B, Mat.Logs).add(S().gable(0, 0.26, 0, 0.6, 0.6, 0.28, R, Mat.Turf, { end: [B, Mat.Logs], thick: 0.07 }).turn().move(x, 0, z));
      pane(s, x, 0, z + 0.215, 0.13, 0.2).box(x + 0.14, 0.42, z - 0.05, 0.1, 0.16, 0.1, P, Mat.Stone);
    }
    // Le ponton d'où l'on saute, et les fagots de bouleau.
    s.box(0.02, 0.05, 0.36, 0.42, 0.03, 0.16, B, Mat.Planks);
    for (const z of [0.7, 0.8]) s.pole([-0.4, 0, z], [-0.1, 0.03, z], 0.04, O);
    return s;
  },
  bassins: () => {
    // Des marches qui descendent vers l'eau de tous les côtés ; on les voit par-dessus le bord.
    const s = S();
    for (let k = 0; k < 4; k++) {
      const r = 0.9 - k * 0.15, y = 0.3 - k * 0.07;
      for (const e of [-1, 1]) s.box(e * (r - 0.075), 0, 0, 0.15, y, r * 1.64, k % 2 ? O : P, Mat.Stone).box(0, 0, e * (r * 0.82 - 0.06), r * 2 - 0.3, y, 0.12, k % 2 ? O : P, Mat.Stone);
    }
    s.box(0, 0, 0, 0.62, 0.06, 0.5, T, Mat.Plain);
    for (const x of [-0.8, 0.8]) for (const z of [-0.64, 0.64]) {
      for (const e of [-1, 1]) for (const f of [-1, 1]) s.pole([x + e * 0.1, 0.3, z + f * 0.1], [x + e * 0.1, 0.56, z + f * 0.1], 0.02, O);
      s.frustum(x, 0.56, z, 0.34, 0.12, 0.34, 0.2, 0.2, R, Mat.Plain).frustum(x, 0.68, z, 0.2, 0.18, 0.2, 0.01, 0.01, T, Mat.Plain);
    }
    return s.box(0, 0.3, -0.72, 0.6, 0.34, 0.18, W, Mat.Stone).box(0, 0.3, -0.62, 0.16, 0.22, 0.02, D, Mat.Plain).frustum(0, 0.64, -0.72, 0.7, 0.3, 0.28, 0.2, 0.06, T, Mat.Plain);
  },
  // --- Étudier ---
  collegecour: () => {
    const s = S().box(0, 0, 0.06, 0.96, 0.03, 0.76, R, Mat.Turf);
    const wing = (d: number) => {
      const o = house(0.32, d, 0.44, 0.3);
      for (let k = 0; k < Math.floor(d / 0.24); k++) for (const y of [0.08, 0.27]) for (const e of [-1, 1]) o.box(e * 0.162, y, -d / 2 + 0.14 + k * 0.24, 0.012, 0.11, 0.08, D, Mat.Plain);
      return o;
    };
    s.add(wing(1.3).move(-0.7, 0, 0)).add(wing(1.3).move(0.7, 0, 0)).add(wing(1.1).turn().move(0, 0, -0.5)).add(wing(1.1).turn().move(0, 0, 0.62));
    // La tour de l'entrée, avec sa cloche et son escalier.
    s.box(0, 0, 0.66, 0.36, 0.94, 0.4, P, Mat.Stone);
    battlements(s, 0, 0.94, 0.66, 0.38, 0.42);
    pane(pane(s, 0, 0, 0.865, 0.18, 0.28), 0, 0.5, 0.865, 0.13, 0.26);
    for (const x of [-0.17, 0.17]) s.lathe(x, 0, 0.84, [[0.06, 0], [0.06, 1.06], [0, 1.22]], 8, P, Mat.Stone);
    return s.box(0.44, 0.5, -0.5, 0.1, 0.42, 0.1, P, Mat.Stone);
  },
  madrasa: () => {
    const s = S();
    s.box(0, 0, -0.52, 1.5, 0.46, 0.34, W, Mat.Adobe);
    for (const e of [-1, 1]) s.box(e * 0.66, 0, 0.02, 0.3, 0.46, 1.0, W, Mat.Adobe);
    s.box(0, 0, 0.5, 1.5, 0.46, 0.24, W, Mat.Adobe);
    for (const x of [-0.6, -0.42, 0.42, 0.6]) for (const y of [0.03, 0.25]) pane(s, x, y, 0.625, 0.11, 0.17);
    iwan(s, 0, 0.58, 0.56, 1.0);
    iwan(s, 0, -0.42, 0.5, 0.72);
    for (const e of [-1, 1]) minaret(s, e * 0.8, 0.6, 1.24), s.drum(e * 0.44, 0.46, -0.52, 0.19, 0.16, 12, W, Mat.Daub).ringBand(e * 0.44, 0.48, -0.52, 0.196, 0.12, 12).lathe(e * 0.44, 0.62, -0.52, [[0.2, 0], [0.22, 0.08], [0.15, 0.24], [0, 0.4]], 12, T, Mat.Plain);
    return s;
  },
  sankore: () => {
    // Une tour en pointe hérissée de bois, une cour basse.
    const s = S().box(0.3, 0, 0, 1.2, 0.36, 1.1, W, Mat.Adobe).frustum(-0.5, 0, 0, 0.66, 1.34, 0.66, 0.24, 0.24, W, Mat.Adobe).frustum(-0.5, 1.34, 0, 0.2, 0.2, 0.2, 0.04, 0.04, W, Mat.Daub);
    for (const y of [0.4, 0.66, 0.92, 1.16]) {
      const r = 0.33 - y * 0.157;
      for (const k of [-0.5, 0.5]) s.pole([-0.5 + k * r, y, r - 0.05], [-0.5 + k * r, y, r + 0.12], 0.018).pole([-0.5 - r + 0.05, y, k * r], [-0.5 - r - 0.12, y, k * r], 0.018).pole([-0.5 + r - 0.05, y, k * r], [-0.5 + r + 0.12, y, k * r], 0.018);
    }
    for (let k = 0; k < 6; k++) s.frustum(-0.1 + k * 0.18, 0.02, 0.56, 0.07, 0.42, 0.09, 0.03, 0.05, W, Mat.Daub);
    for (const x of [0.08, 0.44, 0.8]) pane(s, x - 0.09, 0, 0.556, 0.09, 0.2);
    return s.box(0.36, 0.36, 0.02, 0.6, 0.004, 0.5, D, Mat.Plain);
  },
  grandesalle: () => {
    const s = S().box(0, 0, 0, 1.8, 0.14, 1.2, P, Mat.Stone);
    pavilion(s, 0, -0.08, 0.96, 0.86, 0.42, 0.7, 0.14);
    for (const e of [-1, 1]) s.box(e * 0.7, 0.14, -0.06, 0.24, 0.3, 0.9, T, Mat.Planks).gable(e * 0.7, 0.44, -0.06, 0.4, 1.04, 0.2, R, Mat.Leaf, { lift: 0.06, end: [O, Mat.Motif0] });
    // La chaire et des tapis, pour les débats.
    s.box(0, 0.14, -0.32, 0.22, 0.16, 0.16, T, Mat.Plain);
    for (const x of [-0.22, 0, 0.22]) for (const z of [-0.06, 0.12]) s.box(x, 0.14, z, 0.12, 0.012, 0.1, C, Mat.Felt);
    return stairs(s, 0.2, 0.14, 0.86, 0.58);
  },
  // --- Dormir en route ---
  auberge: () => {
    const s = house(0.6, 1.16, 0.42, 0.46, Mat.Thatch).turn().move(-0.18, 0, -0.26);
    s.box(-0.18, 0.4, -0.26, 1.2, 0.05, 0.66, B, Mat.Planks).door(-0.3, 0, 0.045, 0.18, 0.32, T);
    for (const x of [-0.6, 0.02, 0.24]) s.door(x, 0.14, 0.045, 0.11, 0.16, T);
    s.box(0.18, 0.62, -0.26, 0.15, 0.5, 0.15, P, Mat.Stone);
    // L'écurie en équerre, l'abreuvoir, l'enseigne.
    s.add(S().box(0, 0, -0.16, 0.34, 0.3, 0.06, B, Mat.Planks).gable(0, 0.32, 0, 0.5, 0.84, 0.24, R, Mat.Thatch, { end: [B, Mat.Planks] }).move(0.66, 0, 0.12));
    for (const x of [0.48, 0.84]) for (const z of [-0.2, 0.12, 0.46]) s.pole([x, 0, z], [x, 0.32, z], 0.026);
    s.box(0.2, 0, 0.42, 0.34, 0.1, 0.14, P, Mat.Stone).box(0.2, 0.1, 0.42, 0.28, 0.004, 0.09, T, Mat.Plain);
    s.pole([-0.76, 0, 0.34], [-0.76, 0.66, 0.34], 0.024).pole([-0.76, 0.62, 0.34], [-0.5, 0.62, 0.34], 0.016).box(-0.6, 0.42, 0.34, 0.18, 0.17, 0.02, C, Mat.Plain);
    return s.lathe(0.86, 0, 0.78, [[0.14, 0], [0.17, 0.1], [0.1, 0.24], [0, 0.32]], 9, O, Mat.Thatch);
  },
  caravanserail: () => {
    const s = S();
    for (const e of [-1, 1]) s.box(e * 0.78, 0, 0, 0.32, 0.4, 1.5, W, Mat.Adobe).box(0, 0, e * 0.6, 1.3, 0.4, 0.3, W, Mat.Adobe);
    for (const x of [-0.9, 0.9]) for (const z of [-0.72, 0.72]) tower(s, x, z, 0.14, 0.52, W, Mat.Adobe);
    for (let k = 0; k < 4; k++) {
      const x = -0.42 + k * 0.28;
      if (k !== 1 && k !== 2) pane(s, x, 0.04, 0.755, 0.02, 0.2);
      pane(s, x, 0.02, -0.445, 0.17, 0.26);
      for (const e of [-1, 1]) s.box(e * 0.615, 0.02, -0.33 + k * 0.22, 0.02, 0.24, 0.14, D, Mat.Plain);
    }
    iwan(s, 0, 0.72, 0.46, 0.72);
    // Le puits et deux chameaux couchés, dans la cour.
    s.drum(0, 0, 0, 0.1, 0.1, 9, P, Mat.Stone);
    for (const [x, z] of [[-0.34, 0.18], [0.32, -0.14]]) s.dome(x, 0, z, 0.12, 0.13, 7, O, Mat.Hide, 3).dome(x, 0.08, z, 0.05, 0.11, 6, O, Mat.Hide, 2).pole([x + 0.1, 0.05, z], [x + 0.18, 0.2, z], 0.024, O).box(x + 0.21, 0.18, z, 0.08, 0.04, 0.05, O, Mat.Plain);
    return s;
  },
  reposoir: () => {
    const s = S();
    for (const x of [-0.5, 0, 0.5]) for (const z of [-0.36, 0.36]) s.pole([x, 0, z], [x, 0.22, z], 0.036);
    s.box(0, 0.22, 0, 1.24, 0.05, 0.96, B, Mat.Planks);
    pavilion(s, 0, 0, 1.0, 0.76, 0.36, 0.6, 0.27);
    s.box(0, 0.27, -0.36, 0.98, 0.18, 0.03, T, Mat.Planks).ladder([0, 0, 0.72], [0, 0.26, 0.48], 0.2);
    // Les jarres d'eau fraîche, sous leur petit toit.
    for (const x of [0.76, 0.9]) s.lathe(x, 0.14, 0.42, [[0.04, 0], [0.075, 0.07], [0.04, 0.14], [0.05, 0.16]], 8, T, Mat.Plain);
    return s.box(0.83, 0, 0.42, 0.34, 0.14, 0.16, B, Mat.Planks).pole([0.83, 0.1, 0.34], [0.83, 0.5, 0.34], 0.018).frustum(0.83, 0.48, 0.42, 0.44, 0.14, 0.34, 0.02, 0.02, R, Mat.Leaf);
  },
  // --- Des pigeons, pour un seul ---
  colombier: () => {
    const s = S().lathe(0, 0, 0, [[0.52, 0], [0.5, 0.86]], 16, P, Mat.Stone).lathe(0, 0.5, 0, [[0.5, 0], [0.56, 0.03], [0.5, 0.06]], 16, O, Mat.Plain).door(0, 0, 0.5, 0.18, 0.32, T);
    s.cone(0, 0.86, 0, 0.62, 0.52, 16, R, Mat.Planks, 0.03).drum(0, 1.24, 0, 0.13, 0.16, 8, O, Mat.Plain).cone(0, 1.4, 0, 0.19, 0.2, 8, R, Mat.Planks, 0.02);
    ring(12, 0.5, (x, z, _a, k) => k % 12 !== 0 && s.box(x, 0.64, z, 0.06, 0.07, 0.06, D, Mat.Plain));
    for (const [x, y, z] of [[0.2, 1.24, 0.24], [-0.3, 1.12, 0.22], [0.36, 1.06, 0.1], [-0.12, 1.2, 0.3], [0.7, 0, 0.5], [0.56, 0, 0.66]]) s.dome(x, y, z, 0.045, 0.06, 5, O, Mat.Plain, 2);
    return s;
  },
  tourpigeons: () => {
    const s = S().lathe(0, 0, 0, [[0.5, 0], [0.42, 0.5], [0.46, 0.54], [0.42, 0.58], [0.38, 1.0], [0.44, 1.04]], 16, W, Mat.Adobe).ringBand(0, 0.62, 0, 0.415, 0.16, 16).door(0, 0, 0.48, 0.15, 0.26, T);
    s.lathe(0, 1.04, 0, [[0.44, 0], [0.38, 0.03], [0, 0.04]], 16, W, Mat.Daub);
    const turret = (x: number, z: number, h: number) => {
      s.drum(x, 1.06, z, 0.1, h, 8, O, Mat.Daub).cone(x, 1.06 + h, z, 0.13, 0.15, 8, O, Mat.Daub, 0.01);
      for (const e of [-1, 0, 1]) s.box(x + e * 0.05, 1.06 + h * 0.5, z + 0.095, 0.025, 0.04, 0.02, D, Mat.Plain);
    };
    turret(0, 0, 0.36);
    ring(4, 0.28, (x, z) => turret(x, z, 0.16));
    ring(10, 0.42, (x, z) => s.pole([x * 0.9, 0.86, z * 0.9], [x * 1.14, 0.86, z * 1.14], 0.014));
    return s;
  },
  voliere: () => {
    const s = S().box(0, 0, 0, 0.9, 0.1, 0.9, P, Mat.Stone);
    for (const x of [-0.26, 0.26]) for (const z of [-0.26, 0.26]) s.pole([x, 0.1, z], [x, 0.56, z], 0.036, T);
    s.box(0, 0.56, 0, 0.68, 0.42, 0.68, B, Mat.Planks);
    for (const y of [0.64, 0.8]) for (const k of [-0.22, -0.07, 0.07, 0.22]) s.box(k, y, 0.345, 0.07, 0.09, 0.01, D, Mat.Plain).box(0.345, y, k, 0.01, 0.09, 0.07, D, Mat.Plain);
    s.box(0, 0.6, 0.38, 0.6, 0.02, 0.08, T, Mat.Plain).frustum(0, 0.98, 0, 1.04, 0.2, 1.04, 0.5, 0.5, R, Mat.Leaf).frustum(0, 1.18, 0, 0.5, 0.26, 0.5, 0.02, 0.02, R, Mat.Leaf).pole([0, 1.4, 0], [0, 1.56, 0], 0.018, O);
    for (const [x, z] of [[-0.12, 0.38], [0.16, 0.38], [0.3, 0.56], [0.4, 0.42]]) s.dome(x, z < 0.4 ? 0.62 : 0.1, z, 0.04, 0.06, 5, O, Mat.Plain, 2);
    return s.ladder([-0.1, 0.1, 0.6], [-0.1, 0.56, 0.36], 0.12);
  },
  // --- Se réunir entre gens du même métier ---
  maisonguilde: () => {
    // Trois façades serrées, étroites et hautes, chacune son pignon.
    const s = S();
    for (const [x, w, h, tint, mat, n] of [[-0.56, 0.5, 0.86, P, Mat.Stone, 4], [0, 0.58, 1.0, W, Mat.Daub, 5], [0.56, 0.5, 0.82, O, Mat.Stone, 4]] as const) {
      s.box(x, 0, -0.06, w, h, 0.9, tint, mat).gable(x, h, -0.08, w, 0.86, 0.42, R, Mat.Planks, { end: null, thick: 0.03 });
      for (let k = 0; k < n; k++) s.box(x, h + k * 0.11, 0.37, w * (1 - k / n), 0.11, 0.07, tint, mat);
      s.box(x, h + n * 0.11, 0.37, 0.07, 0.09, 0.07, T, Mat.Plain).box(x, 0.32, 0.405, w, 0.035, 0.04, T, Mat.Plain).box(x, 0.6, 0.405, w, 0.03, 0.03, O, Mat.Plain);
      for (const y of [0.38, 0.65]) for (const e of [-1, 0, 1]) pane(s, x + e * w * 0.29, y, 0.396, 0.09, 0.17);
      pane(s, x, 0, 0.396, 0.16, 0.26).box(x, h + 0.1, 0.41, 0.1, 0.12, 0.02, T, Mat.Plain);
    }
    for (const x of [-0.74, -0.38, 0.38, 0.74]) s.pole([x, 0.5, 0.4], [x, 0.5, 0.56], 0.012, D).box(x, 0.36, 0.54, 0.02, 0.13, 0.1, C, Mat.Plain);
    return s.banner(0, 1.5, 0.3, 0.2, 0.14, 0.12);
  },
  loggia: () => {
    const s = S().box(0.12, 0, -0.06, 1.3, 0.96, 0.8, P, Mat.Stone);
    for (let k = 0; k < 5; k++) column(s, -0.46 + k * 0.29, 0, 0.5, 0.34, 1), pane(s, -0.4 + k * 0.26, 0, 0.345, 0.14, 0.28);
    s.box(0.12, 0.34, 0.44, 1.3, 0.1, 0.24, P, Mat.Stone);
    for (let k = 0; k < 4; k++) s.door(-0.3 + k * 0.28, 0.5, 0.345, 0.12, 0.26, O);
    battlements(s, 0.12, 0.96, -0.06, 1.34, 0.84);
    // La tour, plus haute que tout, de travers par rapport au reste.
    s.box(-0.62, 0, -0.1, 0.28, 1.28, 0.28, P, Mat.Stone).box(-0.62, 1.28, -0.1, 0.36, 0.14, 0.36, P, Mat.Stone);
    battlements(s, -0.62, 1.42, -0.1, 0.36, 0.36);
    return pane(s, -0.62, 1.0, 0.045, 0.1, 0.18).banner(0.3, 0.44, 0.58, 0.28, 0.14, 0.2).banner(-0.1, 0.44, 0.58, 0.28, 0.14, 0.2);
  },
  // --- Ceux que l'on écarte, ceux qui prêtent, ceux qui cherchent ---
  maladrerie: () => {
    // Un long toit bas, un muret tout autour, des carrés de légumes et la cloche près de l'entrée.
    const s = house(1.0, 0.4, 0.3, 0.32, Mat.Thatch).move(-0.12, 0, -0.42);
    for (let k = 0; k < 4; k++) s.door(-0.5 + k * 0.25, 0, -0.215, 0.1, 0.2, B);
    for (const [x, z, w, d] of [[0, -0.76, 1.8, 0.05], [-0.9, 0, 0.05, 1.5], [0.9, 0, 0.05, 1.5], [-0.55, 0.76, 0.75, 0.05], [0.55, 0.76, 0.75, 0.05]]) s.box(x, 0, z, w, 0.16, d, P, Mat.Stone);
    for (const [x, z] of [[-0.55, 0.12], [-0.55, 0.44], [-0.1, 0.12], [-0.1, 0.44]]) for (let n = 0; n < 4; n++) s.box(x - 0.13 + n * 0.085, 0, z, 0.045, 0.05 + 0.025 * (n % 2), 0.2, G, Mat.Plain);
    s.drum(0.46, 0, 0.18, 0.12, 0.13, 10, P, Mat.Stone).drum(0.46, 0.131, 0.18, 0.085, 0.004, 10, T, Mat.Plain);
    return s.pole([0.24, 0, 0.7], [0.24, 0.48, 0.7], 0.025).pole([0.24, 0.46, 0.7], [0.4, 0.46, 0.7], 0.018).lathe(0.37, 0.33, 0.7, [[0.05, 0], [0.035, 0.06], [0, 0.1]], 8, O, Mat.Plain);
  },
  enclos: () => {
    const s = S();
    for (const [x, z, r] of [[-0.52, -0.38, 0.24], [0.02, -0.52, 0.21], [0.54, -0.3, 0.25], [-0.6, 0.2, 0.2]]) s.drum(x, 0, z, r, 0.24, 12, W, Mat.Daub).door(x, 0, z + r - 0.01, 0.12, 0.2).cone(x, 0.22, z, r * 1.32, 0.34, 12, R, Mat.Thatch);
    ring(22, 0.94, (x, z) => (z > 0.8 ? 0 : s.box(x, 0, z * 0.9, 0.09, 0.14 + 0.03 * Math.sin(x * 9), 0.09, P, Mat.Stone)));
    s.drum(0.05, 0, 0.1, 0.13, 0.12, 10, P, Mat.Stone).drum(0.05, 0.121, 0.1, 0.09, 0.004, 10, D, Mat.Plain);
    // La pierre où l'on pose le pain.
    return s.box(0.3, 0, 0.82, 0.24, 0.1, 0.16, P, Mat.Stone).dome(0.27, 0.1, 0.82, 0.04, 0.04, 7, B, Mat.Plain, 2).dome(0.34, 0.1, 0.8, 0.035, 0.035, 7, B, Mat.Plain, 2);
  },
  banque: () => {
    // Trois étages serrés, des arcades en bas, des barreaux, une corniche lourde comme un coffre.
    const s = S().box(0, 0, 0, 1.16, 0.06, 0.92, P, Mat.Stone).box(0, 0.06, -0.06, 1.06, 0.4, 0.74, P, Mat.Stone).box(0, 0.46, -0.06, 1.0, 0.34, 0.7, W, Mat.Adobe).box(0, 0.8, -0.06, 1.0, 0.28, 0.7, W, Mat.Adobe);
    s.box(0, 0.45, -0.06, 1.08, 0.03, 0.78, P, Mat.Stone).box(0, 0.79, -0.06, 1.05, 0.03, 0.75, P, Mat.Stone).frustum(0, 1.08, -0.06, 1.04, 0.09, 0.74, 1.24, 0.94, P, Mat.Stone).frustum(0, 1.17, -0.06, 1.2, 0.14, 0.9, 0.5, 0.3, R, Mat.Planks);
    for (let k = -1; k <= 1; k++) {
      pane(s, k * 0.33, 0.06, 0.315, 0.2, 0.22).frustum(k * 0.33, 0.28, 0.315, 0.2, 0.08, 0.02, 0.05, 0.02, D, Mat.Plain);
      if (k) for (let n = -2; n < 3; n++) s.box(k * 0.33 + n * 0.038, 0.06, 0.328, 0.01, 0.26, 0.012, O, Mat.Plain);
      for (const y of [0.54, 0.86]) pane(s, k * 0.33, y, 0.295, 0.13, 0.16).box(k * 0.33, y + 0.16, 0.3, 0.17, 0.025, 0.03, P, Mat.Stone);
    }
    // Le banc, la balance et les sacs.
    s.box(0.24, 0.06, 0.5, 0.36, 0.1, 0.12, P, Mat.Stone).pole([0.18, 0.16, 0.5], [0.18, 0.3, 0.5], 0.01, O).pole([0.1, 0.29, 0.5], [0.26, 0.29, 0.5], 0.008, O).lathe(0.34, 0.16, 0.5, [[0.04, 0], [0.05, 0.04], [0.015, 0.08], [0, 0.09]], 7, B, Mat.Plain);
    return s.pole([-0.53, 0.62, 0.3], [-0.53, 0.68, 0.5], 0.012, B).box(-0.53, 0.5, 0.46, 0.012, 0.16, 0.13, T, Mat.Plain);
  },
  comptoir: () => {
    const s = S().box(0, 0, 0, 1.3, 0.12, 0.96, P, Mat.Stone).box(0, 0.12, -0.08, 1.02, 0.38, 0.6, W, Mat.Daub);
    for (const x of [-0.5, -0.17, 0.17, 0.5]) s.pole([x, 0.12, 0.34], [x, 0.52, 0.34], 0.028, T).pole([x, 0.12, 0.23], [x, 0.5, 0.23], 0.024, T);
    pane(s, 0, 0.12, 0.225, 0.2, 0.3);
    for (const e of [-1, 1]) { pane(s, e * 0.33, 0.22, 0.225, 0.2, 0.18); for (let n = -2; n < 3; n++) s.box(e * 0.33 + n * 0.036, 0.22, 0.24, 0.011, 0.18, 0.011, T, Mat.Plain); }
    s.frustum(0, 0.5, 0, 1.44, 0.13, 1.06, 0.9, 0.52, R, Mat.Leaf).box(0, 0.6, -0.04, 0.72, 0.24, 0.42, W, Mat.Daub);
    pane(s, 0, 0.64, 0.175, 0.44, 0.14);
    s.add(S().gable(0, 0.82, -0.04, 0.66, 0.96, 0.3, R, Mat.Leaf, { lift: 0.12, flare: 0.12, end: [T, Mat.Motif0] }).turn());
    for (const e of [-1, 1]) s.pole([e * 0.58, 0.46, 0.44], [e * 0.58, 0.38, 0.44], 0.006, D).lathe(e * 0.58, 0.25, 0.44, [[0.03, 0], [0.06, 0.06], [0.03, 0.13], [0, 0.13]], 8, T, Mat.Plain);
    return s.box(0, 0.12, 0.42, 0.3, 0.1, 0.1, B, Mat.Planks).box(0.06, 0.22, 0.42, 0.07, 0.035, 0.05, O, Mat.Plain);
  },
  touralchimie: () => {
    // Une tour ronde, une cheminée tordue, un appentis plein de cornues et la porte noircie.
    const s = S().drum(-0.12, 0, -0.08, 0.38, 0.86, 14, P, Mat.Stone).drum(-0.12, 0.86, -0.08, 0.44, 0.08, 14, P, Mat.Stone).cone(-0.12, 0.94, -0.08, 0.52, 0.62, 14, R, Mat.Planks).door(-0.12, 0, 0.29, 0.17, 0.3, B);
    s.pole([-0.36, 0.7, -0.24], [-0.54, 1.0, -0.3], 0.055, D).pole([-0.54, 1.0, -0.3], [-0.46, 1.44, -0.3], 0.055, D);
    for (const [x, y, z] of [[0.08, 0.5, 0.26], [-0.32, 0.56, 0.25]]) pane(s, x, y, z, 0.1, 0.16);
    s.box(0.52, 0, 0.0, 0.5, 0.06, 0.6, P, Mat.Stone);
    for (const z of [-0.26, 0.28]) s.pole([0.74, 0, z], [0.74, 0.42, z], 0.022);
    s.poly([[0.2, 0.62, -0.34], [0.82, 0.4, -0.34], [0.82, 0.4, 0.36], [0.2, 0.62, 0.36]], [0.5, 0, 0], R, Mat.Planks);
    // L'alambic : une panse de cuivre, un bec, un pot.
    s.box(0.46, 0.06, 0.1, 0.24, 0.1, 0.2, P, Mat.Stone).lathe(0.46, 0.16, 0.1, [[0.07, 0], [0.095, 0.05], [0.05, 0.12], [0.035, 0.17], [0, 0.19]], 10, O, Mat.Plain).pole([0.48, 0.32, 0.1], [0.66, 0.18, 0.18], 0.014, O).lathe(0.67, 0.06, 0.19, [[0.04, 0], [0.05, 0.06], [0.02, 0.12], [0, 0.12]], 8, T, Mat.Plain);
    for (const [x, z, k] of [[0.3, 0.44, 1], [0.44, 0.5, 0.8], [0.56, 0.44, 1.1]]) s.lathe(x, 0, z, [[0.035 * k, 0], [0.055 * k, 0.05 * k], [0.018 * k, 0.1 * k], [0.018 * k, 0.15 * k]], 8, T, Mat.Plain);
    return s;
  },
  fourneaux: () => {
    const s = S().box(-0.3, 0, -0.14, 0.9, 0.5, 0.7, W, Mat.Adobe);
    battlements(s, -0.3, 0.5, -0.14, 0.9, 0.7, W, Mat.Daub);
    dome(s, -0.34, 0.5, -0.14, 0.24, T);
    pane(s, -0.42, 0, 0.215, 0.17, 0.3).box(-0.12, 0.24, 0.215, 0.12, 0.12, 0.02, T, Mat.Plain);
    for (let k = 0; k < 5; k++) {
      const x = 0.28 + (k % 3) * 0.24, z = -0.34 + Math.floor(k / 3) * 0.36 + (k % 2) * 0.05;
      s.lathe(x, 0, z, [[0.11, 0], [0.11, 0.12], [0.07, 0.22], [0.04, 0.22]], 9, W, Mat.Daub).box(x, 0, z + 0.1, 0.07, 0.07, 0.03, D, Mat.Plain).lathe(x, 0.2, z, [[0.045, 0], [0.065, 0.05], [0.02, 0.11], [0, 0.12]], 8, k % 2 ? O : T, Mat.Plain);
      s.pole([x, 0.3, z], [x + 0.12, 0.17, z + 0.1], 0.009, O);
    }
    for (let k = 0; k < 5; k++) s.lathe(-0.62 + k * 0.17, 0, 0.42 + 0.05 * (k % 2), [[0.04, 0], [0.065, 0.07], [0.03, 0.13], [0.04, 0.15]], 8, k % 2 ? T : W, Mat.Plain);
    return s;
  },
  // --- Boire, et garder pour l'hiver ---
  taverne: () => {
    // Une maison basse et large, sa branche verte au bout d'une perche, des tonneaux, et des tables dehors.
    const s = S().box(0, 0, -0.3, 1.24, 0.12, 0.66, P, Mat.Stone).box(0, 0.12, -0.3, 1.2, 0.28, 0.62, W, Mat.Daub);
    for (const x of [-0.58, -0.2, 0.2, 0.58]) s.pole([x, 0.1, 0.018], [x, 0.42, 0.018], 0.022);
    s.add(S().gable(0.3, 0.4, 0, 0.8, 1.34, 0.42, R, Mat.Thatch, { end: [W, Mat.Daub] }).turn()).door(0, 0, 0.02, 0.18, 0.32, B);
    for (const x of [-0.4, 0.4]) pane(s, x, 0.18, 0.015, 0.16, 0.13).box(x, 0.16, 0.035, 0.2, 0.02, 0.04, B, Mat.Planks);
    s.box(0.44, 0.5, -0.42, 0.15, 0.5, 0.15, P, Mat.Stone);
    // La branche verte, l'enseigne des tavernes.
    s.pole([0.14, 0.44, 0.02], [0.2, 0.56, 0.36], 0.012);
    for (let k = 0; k < 6; k++) s.dome(0.2 + 0.045 * Math.cos(k * 1.05), 0.47 + 0.03 * (k % 3), 0.35 + 0.045 * Math.sin(k * 1.05), 0.05, 0.06, 6, G, Mat.Plain, 2);
    for (const [x, z] of [[-0.42, 0.42], [0.46, 0.5], [0.02, 0.74]]) {
      s.box(x, 0.13, z, 0.32, 0.025, 0.14, B, Mat.Planks).box(x - 0.12, 0, z, 0.025, 0.13, 0.1, B, Mat.Plain).box(x + 0.12, 0, z, 0.025, 0.13, 0.1, B, Mat.Plain);
      for (const e of [-1, 1]) s.box(x, 0.06, z + e * 0.13, 0.32, 0.02, 0.05, B, Mat.Planks);
      s.drum(x - 0.06, 0.155, z, 0.018, 0.04, 6, O, Mat.Plain).drum(x + 0.07, 0.155, z + 0.03, 0.018, 0.04, 6, O, Mat.Plain);
    }
    for (const [x, z, y] of [[-0.78, -0.12, 0], [-0.78, 0.1, 0], [-0.78, -0.01, 0.2]]) s.lathe(x, y, z, [[0.075, 0], [0.1, 0.1], [0.075, 0.2], [0, 0.2]], 9, B, Mat.Planks);
    return s;
  },
  paillote: () => {
    // Un grand toit de paille sans murs, des jarres enterrées, des nattes.
    const s = S().drum(0, 0, 0, 0.78, 0.04, 16, W, Mat.Daub);
    ring(8, 0.6, (x, z) => s.pole([x, 0.04, z], [x, 0.44, z], 0.026));
    s.cone(0, 0.42, 0, 0.84, 0.56, 16, R, Mat.Thatch).pole([0, 0.9, 0], [0, 1.08, 0], 0.02);
    for (let k = 0; k < 5; k++) s.lathe(-0.2 + k * 0.1, 0.04, -0.1 + 0.05 * (k % 2), [[0.05, 0], [0.055, 0.05], [0.03, 0.09], [0.038, 0.11]], 8, T, Mat.Plain);
    ring(7, 0.44, (x, z) => s.box(x, 0.04, z, 0.17, 0.012, 0.13, k0(x) ? O : T, Mat.Motif0));
    for (const [x, z] of [[0.86, 0.3], [0.94, 0.12], [-0.9, 0.24]]) s.lathe(x, 0, z, [[0.06, 0], [0.09, 0.09], [0.04, 0.17], [0.05, 0.2]], 9, W, Mat.Daub);
    return s;
  },
  saurisserie: () => {
    // Une grange haute aux volets ouverts : dedans, des rangs de poissons ; la fumée sort par le faîte. Des tonneaux devant.
    const s = S().box(-0.14, 0, -0.16, 1.0, 0.14, 0.76, P, Mat.Stone).box(-0.14, 0.14, -0.16, 0.96, 0.52, 0.72, B, Mat.Planks);
    s.add(S().gable(0.16, 0.66, 0, 0.92, 1.1, 0.44, R, Mat.Planks, { end: [B, Mat.Planks] }).turn().move(-0.14, 0, 0)).box(-0.14, 1.06, -0.16, 0.5, 0.12, 0.14, B, Mat.Planks).frustum(-0.14, 1.18, -0.16, 0.58, 0.08, 0.22, 0.5, 0.02, R, Mat.Planks);
    s.door(-0.14, 0, 0.21, 0.2, 0.34, B);
    for (const x of [-0.46, 0.18]) {
      pane(s, x, 0.24, 0.205, 0.22, 0.34);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) s.frustum(x - 0.075 + k * 0.05, 0.27 + r * 0.1, 0.222, 0.014, 0.07, 0.012, 0.024, 0.012, O, Mat.Plain);
    }
    for (const [x, z, y] of [[0.56, 0.3, 0], [0.76, 0.24, 0], [0.62, 0.5, 0], [0.82, 0.46, 0], [0.68, 0.36, 0.2]]) s.lathe(x, y, z, [[0.075, 0], [0.095, 0.1], [0.075, 0.2], [0, 0.2]], 9, B, Mat.Planks);
    return fishRack(s, -0.35, 0.66, 0.8);
  },
  claies: () => {
    const s = S();
    for (const z of [-0.6, -0.2, 0.2, 0.6]) fishRack(s, -0.2, z, 1.2);
    s.box(0.72, 0, -0.3, 0.42, 0.26, 0.42, W, Mat.Daub).frustum(0.72, 0.26, -0.3, 0.6, 0.22, 0.6, 0.1, 0.1, R, Mat.Leaf).door(0.72, 0, -0.085, 0.14, 0.2);
    for (const [x, z] of [[0.62, 0.22], [0.82, 0.3], [0.7, 0.44]]) s.lathe(x, 0, z, [[0.08, 0], [0.1, 0.08], [0.09, 0.13], [0, 0.13]], 9, B, Mat.Leaf);
    return s;
  },
  // --- Le temps et les livres ---
  horloge: () => {
    // Une tour étroite, un grand cadran à une seule aiguille sur chaque face, la cloche au-dessus.
    const s = S().box(0, 0, 0, 0.62, 0.1, 0.62, P, Mat.Stone).frustum(0, 0.1, 0, 0.5, 0.86, 0.5, 0.46, 0.46, P, Mat.Stone).door(0, 0.1, 0.25, 0.16, 0.26, T);
    for (let k = 0; k < 4; k++) {
      const face = S().box(0, 0.62, 0.24, 0.4, 0.4, 0.03, T, Mat.Plain);
      for (let n = 0; n < 12; n++) face.box(Math.sin(n * 0.5236) * 0.155, 0.805 + Math.cos(n * 0.5236) * 0.155, 0.262, 0.03, 0.03, 0.012, O, Mat.Plain);
      face.pole([0, 0.82, 0.275], [0.075, 0.93, 0.275], 0.014, O).box(0, 0.805, 0.27, 0.035, 0.035, 0.02, O, Mat.Plain);
      s.add(k === 0 ? face : k === 1 ? face.turn() : k === 2 ? face.turn().turn() : face.turn().turn().turn());
    }
    s.box(0, 0.98, 0, 0.6, 0.05, 0.6, O, Mat.Plain);
    for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) s.pole([x, 1.03, z], [x, 1.26, z], 0.028, B);
    return s.lathe(0, 1.05, 0, [[0.11, 0], [0.08, 0.08], [0.05, 0.14], [0, 0.16]], 9, O, Mat.Plain).frustum(0, 1.26, 0, 0.58, 0.36, 0.58, 0.02, 0.02, R, Mat.Planks).pole([0, 1.6, 0], [0, 1.7, 0], 0.014, O);
  },
  horlogeeau: () => {
    // Une façade : douze petites portes, un arc de lampes, et deux oiseaux au-dessus de leurs vases.
    const s = S().box(0, 0, -0.1, 1.1, 1.05, 0.5, W, Mat.Adobe);
    battlements(s, 0, 1.05, -0.1, 1.1, 0.5, W, Mat.Daub);
    for (let k = 0; k < 6; k++) for (const y of [0.62, 0.82]) pane(s, -0.4 + k * 0.16, y, 0.155, 0.09, 0.13).box(-0.4 + k * 0.16, y + 0.13, 0.165, 0.11, 0.025, 0.03, T, Mat.Plain);
    s.band([-0.5, 0.52, 0.156], [0.5, 0.52, 0.156], 0.08, [0, 0, -1]);
    pane(s, 0, 0, 0.155, 0.3, 0.38).frustum(0, 0.38, 0.155, 0.3, 0.12, 0.02, 0.02, 0.02, D, Mat.Plain);
    for (const e of [-1, 1]) s.lathe(e * 0.36, 0, 0.3, [[0.06, 0], [0.11, 0.1], [0.05, 0.2], [0.07, 0.24]], 9, T, Mat.Plain).pole([e * 0.36, 0.42, 0.16], [e * 0.36, 0.42, 0.28], 0.014, O).dome(e * 0.36, 0.38, 0.3, 0.05, 0.08, 6, O, Mat.Plain, 2);
    dome(s, 0, 1.05, -0.1, 0.2, T);
    return s.box(0, 0, 0.5, 0.5, 0.06, 0.26, T, Mat.Plain);
  },
  tourciel: () => {
    // Trois étages qui se resserrent, la roue à godets sur le côté, et la sphère du ciel tout en haut, à découvert.
    const s = S().box(0, 0, 0, 1.0, 0.08, 1.0, P, Mat.Stone);
    let y = 0.08, w = 0.7;
    for (let k = 0; k < 3; k++) {
      s.box(0, y, 0, w, 0.3, w, k % 2 ? O : T, Mat.Planks);
      for (const x of [-1, 1]) for (const z of [-1, 1]) s.pole([(x * w) / 2, y, (z * w) / 2], [(x * w) / 2, y + 0.3, (z * w) / 2], 0.03, B);
      pane(s, 0, y + 0.02, w / 2 + 0.01, w * 0.3, 0.22);
      y += 0.3;
      if (k < 2) s.frustum(0, y, 0, w * 1.34, 0.11, w * 1.34, w * 0.86, w * 0.86, R, Mat.Leaf), (y += 0.1);
      w *= 0.82;
    }
    s.box(0, y, 0, w * 1.5, 0.05, w * 1.5, B, Mat.Planks);
    y += 0.05;
    ring(12, 0.15, (x, z) => s.pole([x, y + 0.18, z], [x * 0.98, y + 0.2, z * 0.98], 0.02, O));
    ring(10, 0.15, (x, z) => s.box(x, y + 0.18 + z * 0.9, 0, 0.03, 0.03, 0.03, O, Mat.Plain));
    s.dome(0, y + 0.13, 0, 0.06, 0.1, 8, T, Mat.Plain, 3).pole([0, y, 0], [0, y + 0.14, 0], 0.02, O);
    // La roue.
    for (let k = 0; k < 10; k++) {
      const a = k * 0.6283;
      s.pole([0.44, 0.4, 0], [0.44, 0.4 + Math.sin(a) * 0.3, Math.cos(a) * 0.3], 0.012, B).box(0.44, 0.38 + Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.09, 0.05, 0.07, B, Mat.Planks);
    }
    return s;
  },
  imprimerie: () => {
    // Un atelier ouvert : la grande vis de la presse sous l'auvent, les pages qui sèchent sur des cordes.
    const s = house(0.86, 0.6, 0.42, 0.44);
    s.move(-0.22, 0, -0.16).door(-0.3, 0, 0.15, 0.15, 0.27, T);
    for (const x of [-0.52, -0.08]) pane(s, x, 0.14, 0.145, 0.13, 0.16);
    for (const x of [0.3, 0.78]) s.pole([x, 0, 0.12], [x, 0.44, 0.12], 0.026).pole([x, 0, 0.56], [x, 0.36, 0.56], 0.026);
    s.frustum(0.54, 0.42, 0.34, 0.62, 0.07, 0.6, 0.5, 0.5, R, Mat.Planks);
    // La presse : deux montants, une vis, un plateau, le marbre.
    for (const x of [0.42, 0.66]) s.box(x, 0, 0.34, 0.05, 0.38, 0.08, B, Mat.Planks);
    s.box(0.54, 0.33, 0.34, 0.3, 0.05, 0.1, B, Mat.Planks).pole([0.54, 0.2, 0.34], [0.54, 0.34, 0.34], 0.025, D).box(0.54, 0.16, 0.34, 0.18, 0.04, 0.16, B, Mat.Planks).box(0.54, 0.08, 0.38, 0.2, 0.04, 0.26, O, Mat.Plain).pole([0.46, 0.25, 0.4], [0.64, 0.25, 0.3], 0.012, B);
    for (const z of [0.36, 0.52]) {
      s.pole([-0.66, 0.34, z], [0.22, 0.34, z], 0.007, D).pole([-0.66, 0, z], [-0.66, 0.36, z], 0.016).pole([0.2, 0, z], [0.2, 0.36, z], 0.016);
      for (let k = 0; k < 6; k++) s.box(-0.56 + k * 0.13, 0.21, z, 0.085, 0.13, 0.008, O, Mat.Plain);
    }
    return s;
  },
  planches: () => {
    // Une longue salle à claire-voie : l'air passe, les planches ne pourrissent pas.
    const s = S().box(0, 0, 0, 1.5, 0.14, 0.86, P, Mat.Stone).box(0, 0.14, 0, 1.24, 0.42, 0.58, W, Mat.Daub);
    for (let k = 0; k < 6; k++) s.pole([-0.65 + k * 0.26, 0.14, 0.33], [-0.65 + k * 0.26, 0.58, 0.33], 0.03, T);
    for (let k = 0; k < 5; k++) {
      pane(s, -0.52 + k * 0.26, 0.2, 0.295, 0.18, 0.3);
      for (let n = -2; n < 3; n++) s.box(-0.52 + k * 0.26 + n * 0.034, 0.2, 0.31, 0.012, 0.3, 0.012, B, Mat.Plain);
    }
    s.add(S().gable(0, 0.56, 0, 0.98, 1.5, 0.4, R, Mat.Leaf, { lift: 0.14, flare: 0.12, end: [T, Mat.Motif0] }).turn());
    // Devant, les planches du jour et l'encre.
    for (let k = 0; k < 4; k++) s.box(-0.36 + k * 0.17, 0, 0.6, 0.13, 0.1, 0.02, k % 2 ? D : B, Mat.Planks);
    return s.drum(0.46, 0, 0.6, 0.05, 0.08, 8, D, Mat.Plain);
  },
  confrerie: () => {
    const s = S().box(0, 0, -0.1, 1.24, 0.56, 0.84, W, Mat.Adobe);
    battlements(s, 0, 0.56, -0.1, 1.24, 0.84, W, Mat.Daub);
    iwan(s, 0, 0.32, 0.5, 0.84);
    for (const e of [-1, 1]) {
      for (const x of [0.36, 0.52]) pane(s, e * x, 0.06, 0.325, 0.1, 0.26);
      s.band([e * 0.45 - 0.16, 0.38, 0.324], [e * 0.45 + 0.16, 0.38, 0.324], 0.13, [0, 0, 0]);
      dome(s, e * 0.4, 0.56, -0.2, 0.18);
    }
    s.drum(0, 0.56, -0.2, 0.22, 0.2, 14, W, Mat.Daub).ringBand(0, 0.6, -0.2, 0.226, 0.13, 14).cone(0, 0.76, -0.2, 0.25, 0.5, 14, T, Mat.Plain, 0.02);
    // Ce que fait chaque métier, posé devant la porte.
    return s.drum(-0.5, 0, 0.58, 0.07, 0.16, 8, T, Mat.Plain).box(0.5, 0, 0.58, 0.16, 0.12, 0.12, C, Mat.Felt).box(0.34, 0, 0.62, 0.1, 0.09, 0.08, D, Mat.Plain);
  },
  assemblee: () => {
    const s = S().box(0, 0, 0, 1.5, 0.12, 1.3, P, Mat.Stone);
    for (const e of [-1, 1]) wall(s, [e * 0.66, -0.56], [e * 0.66, 0.56], 0.3, null, 0.12);
    s.box(0, 0.12, -0.36, 1.1, 0.42, 0.44, O, Mat.Stone);
    s.add(S().gable(0, 0.54, 0, 0.72, 1.3, 0.38, R, Mat.Leaf, { lift: 0.2, flare: 0.14, end: [T, Mat.Motif0] }).turn().move(0, 0, -0.36));
    // Le portail à trois passages, et ses toits qui rebiquent.
    for (const x of [-0.5, -0.18, 0.18, 0.5]) s.pole([x, 0.12, 0.44], [x, 0.56, 0.44], 0.035, T);
    s.box(0, 0.5, 0.44, 1.16, 0.08, 0.16, T, Mat.Planks);
    s.add(S().gable(0, 0.58, 0, 0.42, 0.56, 0.24, R, Mat.Leaf, { lift: 0.14, flare: 0.1, end: null }).turn().move(0, 0.1, 0.44));
    for (const e of [-1, 1]) s.add(S().gable(0, 0.58, 0, 0.36, 0.38, 0.17, R, Mat.Leaf, { lift: 0.1, flare: 0.06, end: null }).turn().move(e * 0.38, 0, 0.44)).dome(e * 0.34, 0.36, 0.5, 0.05, 0.08, 7, C, Mat.Plain, 3);
    s.box(0, 0.12, 0.1, 0.16, 0.14, 0.16, T, Mat.Plain);
    return s.box(0, 0, 0.72, 0.44, 0.07, 0.16, P, Mat.Stone);
  },
  // --- Payer un plafond (voir society/patrons.ts) ---
  palazzo: () => {
    // Trois étages de plus en plus fins, une corniche, une loggia à colonnes, un fronton et un escalier double.
    const s = S().box(0, 0, 0, 1.7, 0.3, 0.86, P, Mat.Stone).box(0, 0.3, 0, 1.64, 0.32, 0.8, W, Mat.Daub).box(0, 0.62, 0, 1.6, 0.24, 0.76, W, Mat.Daub);
    for (const [y, w, d] of [[0.29, 1.76, 0.92], [0.61, 1.7, 0.86], [0.85, 1.78, 0.94]]) s.box(0, y, 0, w, 0.035, d, O, Mat.Stone);
    s.add(S().gable(0, 0.88, 0, 0.92, 1.7, 0.24, R, Mat.Planks, { end: [W, Mat.Daub] }).turn());
    for (const z of [0.44, -0.44]) for (let k = 0; k < 7; k++) {
      const x = -0.69 + k * 0.23;
      if (z > 0 && Math.abs(x) < 0.3) continue;
      s.box(x, 0.36, z * 0.93, 0.1, 0.17, 0.02, D, Mat.Plain).box(x, 0.54, z * 0.95, 0.13, 0.02, 0.03, O, Mat.Stone).box(x, 0.67, z * 0.88, 0.08, 0.11, 0.02, D, Mat.Plain).box(x, 0.08, z * 0.99, 0.07, 0.11, 0.02, D, Mat.Plain);
    }
    s.box(0, 0.3, 0.42, 0.7, 0.5, 0.14, W, Mat.Daub).box(0, 0.32, 0.492, 0.5, 0.42, 0.01, D, Mat.Plain);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) s.drum(x, 0.3, 0.54, 0.028, 0.46, 8, O, Mat.Stone).box(x, 0.75, 0.54, 0.09, 0.03, 0.09, O, Mat.Stone);
    s.box(0, 0.78, 0.5, 0.78, 0.05, 0.2, O, Mat.Stone).gable(0, 0.83, 0.48, 0.8, 0.24, 0.2, O, Mat.Stone, { end: [T, Mat.Motif0] });
    for (const e of [-1, 1]) for (let k = 0; k < 6; k++) s.box(e * (0.12 + k * 0.07), 0, 0.64, 0.07, 0.3 - k * 0.05, 0.16, P, Mat.Stone);
    s.box(0, 0, 0.6, 0.18, 0.3, 0.24, P, Mat.Stone);
    for (const x of [-0.8, -0.4, 0.4, 0.8]) s.drum(x, 0.88, 0.42, 0.02, 0.06, 6, O, Mat.Stone).dome(x, 0.94, 0.42, 0.035, 0.05, 6, O, Mat.Plain, 2);
    // Le jardin dessiné à la règle, et sa fontaine.
    for (const e of [-1, 1]) for (const f of [0, 1]) s.box(e * (0.52 + f * 0.26), 0, 0.82, 0.18, 0.06, 0.3, G, Mat.Turf);
    return s.drum(0, 0, 0.92, 0.13, 0.05, 12, P, Mat.Stone).lathe(0, 0.052, 0.92, [[0.1, 0], [0, 0.002]], 12, E, Mat.Plain).pole([0, 0.05, 0.92], [0, 0.17, 0.92], 0.018, O).drum(0, 0.16, 0.92, 0.05, 0.015, 8, O, Mat.Stone);
  },
  riad: () => {
    const s = S();
    for (const e of [-1, 1]) s.box(e * 0.72, 0, 0, 0.3, 0.42, 1.3, W, Mat.Adobe), battlements(s, e * 0.72, 0.42, 0, 0.3, 1.3, W, Mat.Daub);
    s.box(0, 0, -0.52, 1.16, 0.42, 0.28, W, Mat.Adobe).box(0, 0, 0.56, 1.16, 0.34, 0.18, W, Mat.Adobe);
    battlements(s, 0, 0.42, -0.52, 1.16, 0.28, W, Mat.Daub);
    // La salle des ambassadeurs : une tour carrée, une bande de carreaux, un toit vert.
    s.box(0, 0.3, -0.56, 0.54, 0.62, 0.42, W, Mat.Adobe).band([-0.27, 0.76, -0.349], [0.27, 0.76, -0.349], 0.12, [0, 0, -1]).frustum(0, 0.92, -0.56, 0.64, 0.24, 0.52, 0.02, 0.02, T, Mat.Planks);
    iwan(s, 0, 0.6, 0.42, 0.62);
    // Les galeries, le long bassin, les orangers.
    for (const e of [-1, 1]) for (let k = 0; k < 6; k++) s.pole([e * 0.48, 0, -0.32 + k * 0.15], [e * 0.48, 0.3, -0.32 + k * 0.15], 0.016, O);
    for (const e of [-1, 1]) s.box(e * 0.5, 0.3, 0.06, 0.14, 0.05, 0.86, O, Mat.Daub);
    for (let k = 0; k < 5; k++) s.pole([-0.32 + k * 0.16, 0, -0.33], [-0.32 + k * 0.16, 0.3, -0.33], 0.016, O);
    s.box(0, 0.3, -0.34, 0.86, 0.05, 0.12, O, Mat.Daub).box(0, 0, 0.06, 0.28, 0.03, 0.66, O, Mat.Stone).box(0, 0.03, 0.06, 0.21, 0.004, 0.58, E, Mat.Plain);
    for (const e of [-1, 1]) for (const z of [-0.14, 0.1, 0.34]) s.pole([e * 0.28, 0, z], [e * 0.28, 0.1, z], 0.012).dome(e * 0.28, 0.08, z, 0.065, 0.1, 7, G, Mat.Turf, 2);
    return s;
  },
  kiosques: () => {
    // Un étang, un pont en dos d'âne, un grand pavillon et trois petits.
    const s = S().lathe(0.1, 0, 0.18, [[0.74, 0], [0.7, 0.04], [0.64, 0.04]], 18, P, Mat.Stone).lathe(0.1, 0.02, 0.18, [[0.65, 0], [0, 0.003]], 18, E, Mat.Plain);
    s.box(0, 0, -0.52, 1.2, 0.12, 0.6, P, Mat.Stone);
    pavilion(s, 0, -0.52, 0.86, 0.46, 0.4, 0.5, 0.12);
    s.box(0, 0.12, -0.6, 0.6, 0.36, 0.24, T, Mat.Planks);
    for (const [x, z, r] of [[-0.72, 0.1, 0.17], [0.8, -0.08, 0.17], [0.22, 0.3, 0.15]]) {
      s.drum(x, 0, z, r, 0.08, 8, P, Mat.Stone);
      ring(6, r * 0.8, (a, b) => s.pole([x + a, 0.08, z + b], [x + a, 0.34, z + b], 0.014, T));
      s.lathe(x, 0.33, z, [[r * 1.5, 0], [r * 0.8, 0.1], [r * 0.3, 0.2], [0.012, 0.28]], 8, R, Mat.Leaf).drum(x, 0.59, z, 0.02, 0.05, 6, O, Mat.Plain);
    }
    for (let k = 0; k < 7; k++) s.box(-0.42 + k * 0.085, 0.04 + 0.1 * Math.sin((k / 6) * 3.14), 0.3, 0.09, 0.03, 0.13, T, Mat.Planks);
    // Des nénuphars, et un arbre penché.
    for (const [x, z] of [[-0.18, 0.56], [0.42, 0.62], [0.5, 0.14], [-0.1, 0.02]]) s.drum(x, 0.024, z, 0.045, 0.006, 7, G, Mat.Turf).box(x, 0.03, z, 0.02, 0.02, 0.02, C, Mat.Plain);
    return s.pole([-0.62, 0, 0.6], [-0.46, 0.34, 0.5], 0.022).dome(-0.42, 0.3, 0.48, 0.17, 0.16, 8, G, Mat.Turf, 3);
  },
  // --- Jouer ---
  theatrebois: () => {
    // L'anneau de bois : trois galeries, un toit de chaume en couronne, la scène couverte et son drapeau les jours de jeu.
    const s = S(), n = 12, R1 = 0.66, R0 = 0.42;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832, m = (a + b) / 2, at = (r: number, q: number, y: number): [number, number, number] => [Math.sin(q) * r, y, Math.cos(q) * r], mid = at((R0 + R1) / 2, m, 0.3);
      s.poly([at(R1, a, 0), at(R1, b, 0), at(R1, b, 0.66), at(R1, a, 0.66)], mid, W, Mat.Daub);
      s.poly([at(R0, a, 0.02), at(R0, b, 0.02), at(R0, b, 0.12), at(R0, a, 0.12)], mid, B, Mat.Planks);
      for (const y of [0.3, 0.5]) s.poly([at(R0, a, y), at(R0, b, y), at(R0, b, y + 0.05), at(R0, a, y + 0.05)], mid, B, Mat.Planks);
      s.poly([at(R1 + 0.05, a, 0.62), at(R1 + 0.05, b, 0.62), at((R0 + R1) / 2, b, 0.86), at((R0 + R1) / 2, a, 0.86)], [0, 0, 0], R, Mat.Thatch).poly([at(R0 - 0.04, a, 0.64), at(R0 - 0.04, b, 0.64), at((R0 + R1) / 2, b, 0.86), at((R0 + R1) / 2, a, 0.86)], at(1.4, m, 0), R, Mat.Thatch);
      s.pole(at(R1 + 0.005, a, 0), at(R1 + 0.005, a, 0.66), 0.024, B).pole(at(R1 + 0.005, a, 0.34), at(R1 + 0.005, b, 0.34), 0.018, B).pole(at(R1 + 0.005, a, 0), at(R1 + 0.005, b, 0.34), 0.012, B).pole(at(R0, a, 0), at(R0, a, 0.66), 0.018, B);
      if (k !== 6) pane(s, Math.sin(m) * (R1 + 0.0), 0.44, Math.cos(m) * (R1 + 0.0), 0.05, 0.07);
    }
    s.box(0, 0, -0.18, 0.46, 0.1, 0.4, B, Mat.Planks).box(0, 0.1, -0.37, 0.5, 0.5, 0.05, T, Mat.Motif0);
    for (const x of [-0.17, 0.17]) s.pole([x, 0.1, -0.04], [x, 0.52, -0.04], 0.024, C);
    s.add(S().gable(0, 0.52, 0, 0.46, 0.44, 0.2, R, Mat.Thatch, { end: [T, Mat.Motif0] }).move(0, 0, -0.2)).box(0, 0.7, -0.36, 0.2, 0.2, 0.16, W, Mat.Daub).gable(0, 0.9, -0.36, 0.26, 0.24, 0.12, R, Mat.Thatch, { end: [W, Mat.Daub] });
    return s.banner(0, 1.0, -0.36, 0.34, 0.16, 0.14).door(0, 0, R1 - 0.01, 0.16, 0.26, B);
  },
  theatrecour: () => {
    const s = S().box(0, 0, -0.52, 1.4, 0.62, 0.32, W, Mat.Adobe);
    for (const e of [-1, 1]) {
      s.box(e * 0.62, 0, 0.1, 0.22, 0.56, 1.0, W, Mat.Adobe);
      // Les balcons d'où regardent les voisins.
      s.box(e * 0.47, 0.32, 0.1, 0.1, 0.03, 0.9, B, Mat.Planks);
      for (let k = 0; k < 7; k++) s.pole([e * 0.43, 0.34, -0.32 + k * 0.14], [e * 0.43, 0.44, -0.32 + k * 0.14], 0.01, B);
      s.pole([e * 0.43, 0.44, -0.34], [e * 0.43, 0.44, 0.54], 0.013, B);
      for (const z of [-0.2, 0.1, 0.4]) s.box(e * 0.505, 0.35, z, 0.02, 0.17, 0.1, D, Mat.Plain), s.pole([e * 0.45, 0, z], [e * 0.45, 0.32, z], 0.016, B);
    }
    // L'estrade, ses rideaux, une toile tendue contre le soleil.
    s.box(0, 0, -0.2, 0.86, 0.13, 0.36, B, Mat.Planks).box(0, 0.13, -0.35, 0.8, 0.36, 0.02, C, Mat.Felt).box(0, 0.49, -0.34, 0.92, 0.05, 0.05, T, Mat.Plain);
    s.poly([[-0.52, 0.6, -0.34], [0.52, 0.6, -0.34], [0.52, 0.54, 0.16], [-0.52, 0.54, 0.16]], [0, 0, 0], O, Mat.Felt);
    for (let k = 0; k < 3; k++) s.box(0, 0, 0.12 + k * 0.15, 0.62, 0.06, 0.05, B, Mat.Planks);
    battlements(s, 0, 0.62, -0.52, 1.4, 0.32, W, Mat.Daub);
    wall(s, [-0.62, 0.62], [0.62, 0.62], 0.3, 0.34);
    return s.banner(0.62, 0.56, 0.5, 0.4, 0.14, 0.2);
  },
  scenetoit: () => {
    const s = S().box(-0.14, 0, -0.1, 1.0, 0.16, 0.86, P, Mat.Stone).box(-0.14, 0.16, -0.1, 0.96, 0.03, 0.82, B, Mat.Planks);
    for (const x of [-0.54, 0.26]) for (const z of [-0.44, 0.24]) s.pole([x, 0.16, z], [x, 0.64, z], 0.034, T);
    // Le pin peint, au fond.
    s.box(-0.14, 0.19, -0.46, 0.8, 0.42, 0.03, O, Mat.Planks).pole([-0.2, 0.2, -0.44], [-0.1, 0.42, -0.44], 0.02, B);
    for (const [x, y, r] of [[-0.26, 0.42, 0.09], [0.0, 0.46, 0.1], [-0.12, 0.52, 0.08]]) s.box(x, y, -0.44, r * 2, r * 0.8, 0.012, G, Mat.Turf);
    s.add(S().gable(0, 0.62, 0, 1.04, 1.3, 0.46, R, Mat.Leaf, { lift: 0.12, flare: 0.14, end: [O, Mat.Motif0] }).move(-0.14, 0, -0.1));
    // La passerelle par où entrent les fantômes, et les nattes du public.
    s.box(0.64, 0.13, -0.32, 0.66, 0.05, 0.2, B, Mat.Planks);
    for (const x of [0.44, 0.66, 0.88]) s.pole([x, 0, -0.24], [x, 0.4, -0.24], 0.016, T);
    s.add(S().gable(0, 0.4, 0, 0.34, 0.72, 0.14, R, Mat.Leaf, { lift: 0.04, flare: 0.05, end: null }).turn().move(0.66, 0, -0.32));
    for (let k = 0; k < 8; k++) s.box(-0.46 + (k % 4) * 0.22, 0, 0.5 + Math.floor(k / 4) * 0.18, 0.18, 0.015, 0.13, k % 3 ? O : C, Mat.Felt);
    for (const x of [-0.7, 0.46]) s.pole([x, 0, 0.4], [x, 0.34, 0.4], 0.014).dome(x, 0.3, 0.4, 0.05, 0.09, 7, C, Mat.Plain, 3);
    return s;
  },
  // --- Regarder la nuit (voir society/reform.ts) ---
  observatoire: () => {
    // Une tour ronde sur une maison à terrasse, un dôme fendu, le long tube de cuivre qui en sort.
    const s = S().box(0, 0, 0, 1.3, 0.34, 0.84, P, Mat.Stone).box(0, 0.34, 0, 1.38, 0.05, 0.92, O, Mat.Stone);
    for (const e of [-1, 1]) for (let k = 0; k < 7; k++) s.drum(e * 0.66, 0.39, -0.42 + k * 0.14, 0.016, 0.09, 6, O, Mat.Stone);
    for (let k = 0; k < 10; k++) s.drum(-0.63 + k * 0.14, 0.39, 0.43, 0.016, 0.09, 6, O, Mat.Stone);
    s.box(0, 0.48, 0.43, 1.34, 0.025, 0.05, O, Mat.Stone);
    for (const x of [-0.48, -0.24, 0.24, 0.48]) pane(s, x, 0.1, 0.425, 0.1, 0.16);
    s.door(0, 0, 0.425, 0.16, 0.25, T).drum(0, 0.39, -0.04, 0.33, 0.52, 14, W, Mat.Daub).ringBand(0, 0.76, -0.04, 0.336, 0.09, 14).drum(0, 0.91, -0.04, 0.37, 0.04, 14, O, Mat.Stone);
    for (const a of [-0.9, 0, 0.9, 2.2, 4]) s.box(Math.sin(a) * 0.33, 0.52, -0.04 + Math.cos(a) * 0.33, 0.07, 0.17, 0.07, D, Mat.Plain);
    s.dome(0, 0.95, -0.04, 0.33, 0.3, 14, T, Mat.Plain, 5).poly([[0.1, 1.24, 0.03], [0.1, 1.24, -0.11], [0.35, 0.96, -0.12], [0.35, 0.96, 0.04]], [0, 0.9, -0.04], D, Mat.Plain);
    s.pole([0.12, 1.08, -0.04], [0.66, 1.52, 0.02], 0.045, B).pole([0.6, 1.47, 0.013], [0.72, 1.57, 0.027], 0.058, O).pole([0.36, 1.276, -0.013], [0.4, 1.308, -0.009], 0.052, O);
    // Dehors, une sphère de cercles et un cadran.
    ring(12, 0.11, (x, z) => s.box(-0.46 + x, 0.62 + z, 0.1, 0.03, 0.03, 0.02, O, Mat.Plain));
    ring(12, 0.11, (x, z) => s.box(-0.46, 0.62 + z, 0.1 + x, 0.02, 0.03, 0.03, O, Mat.Plain));
    return s.pole([-0.46, 0.39, 0.1], [-0.46, 0.52, 0.1], 0.02, O).drum(0.48, 0.39, 0.1, 0.09, 0.08, 10, P, Mat.Stone).poly([[0.42, 0.47, 0.1], [0.54, 0.47, 0.1], [0.54, 0.58, 0.1]], [0, 0.4, 1], O, Mat.Plain);
  },
  grandarc: () => {
    // L'escalier vers rien, entre deux quarts de cercle gradués, et deux cuvettes tournées vers le ciel.
    const s = S().box(0, 0, 0, 1.7, 0.05, 1.3, P, Mat.Stone);
    for (const e of [-1, 1]) s.poly([[e * 0.1, 0.05, 0.56], [e * 0.1, 0.05, -0.5], [e * 0.1, 1.0, -0.5]], [0, 0.3, -0.2], C, Mat.Adobe).pole([e * 0.1, 0.06, 0.56], [e * 0.1, 1.04, -0.5], 0.03, O);
    for (let k = 0; k < 14; k++) s.box(0, 0.05, 0.5 - k * 0.075, 0.18, 0.05 + k * 0.067, 0.075, C, Mat.Adobe);
    s.box(0, 0.05, -0.54, 0.2, 0.97, 0.08, C, Mat.Adobe).pole([0, 1.0, -0.52], [0, 1.16, -0.52], 0.02, O).cone(0, 1.14, -0.52, 0.13, 0.12, 8, O, Mat.Stone, 0.02);
    for (const e of [-1, 1]) for (let k = 0; k < 8; k++) {
      const a = (k / 7) * 1.45, b = ((k + 1) / 7) * 1.45, r = 0.6;
      if (k === 7) break;
      s.pole([e * (0.12 + Math.sin(a) * r), 0.68 - Math.cos(a) * r + 0.02, -0.06], [e * (0.12 + Math.sin(b) * r), 0.68 - Math.cos(b) * r + 0.02, -0.06], 0.055, k % 2 ? O : C);
      if (k > 3) s.box(e * (0.12 + Math.sin(a) * r), 0.05, -0.06, 0.08, 0.56 - Math.cos(a) * r, 0.1, C, Mat.Adobe);
    }
    for (const x of [-0.56, 0.56]) s.lathe(x, 0.05, 0.44, [[0.19, 0], [0.19, 0.1], [0.16, 0.1], [0.1, 0.04], [0, 0.03]], 14, O, Mat.Stone);
    return s;
  },
  terrasseciel: () => {
    const s = S().frustum(0, 0, 0, 1.4, 0.44, 1.2, 1.2, 1.0, P, Mat.Stone);
    battlements(s, 0, 0.44, 0, 1.2, 1.0, P, Mat.Stone);
    stairs(s, 0.22, 0.44, 0.92, 0.5);
    pavilion(s, -0.3, -0.24, 0.44, 0.38, 0.28, 0.3, 0.44);
    // La sphère de bronze, ses dragons, et un globe étoilé.
    for (const t of [0, 1.05, 2.1]) ring(14, 0.2, (x, z) => s.box(0.24 + x * Math.cos(t), 0.76 + z, 0.06 + x * Math.sin(t), 0.035, 0.035, 0.035, O, Mat.Plain));
    ring(14, 0.24, (x, z) => s.box(0.24 + x, 0.76 + x * 0.42, 0.06 + z, 0.035, 0.03, 0.035, T, Mat.Plain));
    ring(4, 0.18, (x, z) => s.pole([0.24 + x, 0.44, 0.06 + z], [0.24 + x * 0.6, 0.62, 0.06 + z * 0.6], 0.018, O));
    return s.drum(-0.3, 0.44, 0.3, 0.05, 0.1, 8, O, Mat.Stone).dome(-0.3, 0.6, 0.3, 0.1, 0.1, 10, T, Mat.Plain, 4).lathe(-0.3, 0.5, 0.3, [[0.02, 0], [0.1, 0.1]], 10, T, Mat.Plain);
  },
};
