import type { LaterForm } from '../modern/later';
import type { Tradition } from '../society/culture';
import { Mat } from './materials';
import { MANNERS, ball, barn, block, car, floor, heap, lamp, lattice, manor, rod, sawtooth, sign, tower, tree, vault, type Manner } from './modern-parts';
import { A, B, C, D, E, F, G, H, K, L, M, N, O, P, S, T, W, X, Y, type Shape } from './shape';

/**
 * Ce que deviennent les vieux bâtiments quand l'âge change : les ouvrages d'une ville (voir modern/later.ts, qui dit quand et à quel prix),
 * puis les fermes, les ateliers et les maisons isolées (voir ages.ts, qui choisit à qui le tour).
 * Mêmes règles que modern-shapes.ts : la façade vers +z, au plus 2,2 de large ; murs, toits et portes viennent du pays.
 */

/** Hors les murs : la première version est de brique et de fonte, la seconde de tôle et de béton. */
export type LaterTrade = 'fermebrique' | 'fermetole' | 'cottage' | 'pavillon' | 'mecanique' | 'garage' | 'faiencerie' | 'megisserie' | 'confection' | 'brasseriecuivre' | 'fonderiebrique' | 'ateliertole' | 'turbine';

const yard = (s: Shape, w: number, d: number, tint = P, mat = Mat.Stone) => floor(s, 0, 0, w, d, tint, mat);
const lawn = (s: Shape, w: number, d: number) => floor(s, 0, 0, w, d, G, Mat.Turf);
/** Une rangée de colonnes ou de poteaux, face à la rue. */
const columns = (s: Shape, x0: number, x1: number, z: number, y: number, h: number, n: number, r = 0.03) => {
  for (let k = 0; k < n; k++) s.lathe(x0 + ((x1 - x0) * k) / (n - 1), y, z, [[r * 1.4, 0], [r, 0.03], [r * 0.9, h - 0.04], [r * 1.5, h]], 8, O, Mat.Plain);
  return s;
};
const steps = (s: Shape, x: number, z: number, w: number, n = 3) => {
  for (let k = 0; k < n; k++) s.box(x, 0, z + (n - k) * 0.045, w + 0.04 * (n - k), 0.03 * (k + 1), 0.05, P, Mat.Stone);
  return s;
};
const bench = (s: Shape, x: number, z: number) => s.box(x, 0.03, z, 0.14, 0.015, 0.045, B, Mat.Plain).box(x, 0.05, z - 0.02, 0.14, 0.03, 0.01, B, Mat.Plain);
/** Un tracteur, le nez vers +x. */
const tractor = (s: Shape, x: number, z: number) => {
  rod(s, [x - 0.05, 0.06, z - 0.05], [x - 0.05, 0.06, z + 0.05], 0.055, D, Mat.Plain, 9);
  rod(s, [x + 0.09, 0.035, z - 0.045], [x + 0.09, 0.035, z + 0.045], 0.032, D, Mat.Plain, 8);
  return s.box(x + 0.05, 0.05, z, 0.14, 0.055, 0.06, F, Mat.Plain).box(x - 0.045, 0.09, z, 0.07, 0.085, 0.07, X, Mat.Plain);
};

export const LATER_SHAPES: Record<LaterForm | LaterTrade, (m: Manner) => Shape> = {
  // Trois nefs de fer, celle du milieu plus haute, des vitres partout.
  hallefer: (m) => {
    const s = yard(S(), 1.9, 1.35, P, Mat.Slab);
    s.box(0, 0, 0, 1.72, 0.1, 1.16, K, Mat.Brick);
    for (const e of [-1, 1]) {
      s.box(e * 0.62, 0.1, 0, 0.46, 0.3, 1.14, N, Mat.Curtain);
      vault(s, e * 0.62, 0.4, 0, 0.52, 1.2, 0.14, L, Mat.Sheet, [X, Mat.Curtain]);
    }
    s.box(0, 0.1, 0, 0.78, 0.46, 1.18, N, Mat.Curtain);
    vault(s, 0, 0.56, 0, 0.86, 1.26, 0.3, X, Mat.Curtain, [N, Mat.Curtain]);
    for (let k = 0; k < 5; k++) for (const x of [-0.85, -0.39, 0.39, 0.85]) s.pole([x, 0, -0.56 + k * 0.28], [x, Math.abs(x) < 0.5 ? 0.56 : 0.42, -0.56 + k * 0.28], 0.018, G);
    s.box(0, 0.86, 0, 0.16, 0.1, 0.7, M, Mat.Plain).box(0, 0.05, 0.6, 0.36, 0.3, 0.02, D, Mat.Plain);
    for (const [x, tint] of [[-0.66, F], [-0.36, C], [0.4, O], [0.7, G]] as const) s.box(x, 0, 0.64, 0.2, 0.09, 0.1, B, Mat.Plain).box(x, 0.09, 0.64, 0.17, 0.03, 0.08, tint, Mat.Plain);
    m.gate(s, 0, 0.6, 0.26, 0.3);
    m.pride(s, 0, 0.84, 0.52, 0.11);
    return s;
  },
  dispensaire: (m) => {
    const s = lawn(S(), 1.8, 1.4);
    manor(s, m, 0, -0.35, 1.4, 0.44, 0.42, 2);
    for (const e of [-1, 1]) manor(s, m, e * 0.56, 0.14, 0.36, 0.36, 0.62, 2);
    s.box(0, 0.3, -0.12, 0.3, 0.3, 0.03, H, Mat.Plain).box(0, 0.34, -0.1, 0.06, 0.2, 0.01, G, Mat.Plain).box(0, 0.41, -0.1, 0.2, 0.06, 0.01, G, Mat.Plain);
    m.gate(s, 0, -0.13, 0.15, 0.24);
    floor(s, 0, 0.3, 0.3, 0.8, P, Mat.Slab, 0.025);
    for (const x of [-0.2, 0.2]) s.box(x, 0.02, 0.2, 0.05, 0.12, 0.04, H, Mat.Plain), tree(s, x, 0.55, 0.7);
    return s;
  },
  bainsdouches: (m) => {
    const s = yard(S(), 1.5, 1.2);
    manor(s, m, 0, -0.12, 1.2, 0.46, 0.7, 2);
    // Une frise de faïence, et la grande cheminée de la chaudière.
    s.box(0, 0.34, 0.235, 1.1, 0.1, 0.015, E, Mat.Plain).band([-0.52, 0.355, 0.245], [0.52, 0.355, 0.245], 0.07, [0, 0, 0]);
    for (const x of [-0.34, 0.34]) s.box(x, 0, 0.24, 0.17, 0.26, 0.02, D, Mat.Plain).box(x, 0.27, 0.245, 0.22, 0.04, 0.03, H, Mat.Plain);
    m.stack(s, 0.42, -0.5, 0.95, 0.04);
    s.lathe(-0.45, 0, -0.52, [[0.13, 0], [0.13, 0.62], [0.05, 0.7], [0, 0.72]], 12, M, Mat.Sheet);
    return steps(s, 0, 0.26, 0.9, 2);
  },
  // Un bassin à ciel ouvert, six lignes d'eau, un plongeoir, et un long bâtiment de verre.
  piscine: (m) => {
    const s = yard(S(), 2, 1.6, O, Mat.Slab);
    s.box(0, 0, -0.52, 1.7, 0.34, 0.42, N, Mat.Curtain).box(0, 0.34, -0.52, 1.8, 0.04, 0.52, H, Mat.Slab);
    s.box(-0.12, 0.012, 0.22, 1.36, 0.01, 0.74, H, Mat.Plain).box(-0.12, 0.018, 0.22, 1.26, 0.01, 0.64, X, Mat.Plain).box(-0.12, 0.022, 0.22, 1.2, 0.01, 0.58, E, Mat.Plain);
    for (let k = 1; k < 5; k++) s.box(-0.12, 0.032, -0.07 + k * 0.116, 1.2, 0.006, 0.012, k % 2 ? H : F, Mat.Plain);
    s.pole([0.68, 0, 0.22], [0.68, 0.34, 0.22], 0.02, H).box(0.6, 0.34, 0.22, 0.28, 0.02, 0.09, H, Mat.Plain).pole([0.78, 0, 0.22], [0.74, 0.34, 0.22], 0.012, M);
    for (const [x, tint] of [[-0.8, F], [-0.5, Y], [-0.2, C], [0.1, F], [0.4, H]] as const) s.pole([x, 0, 0.68], [x, 0.2, 0.68], 0.008, D).cone(x, 0.17, 0.68, 0.11, 0.05, 8, tint, Mat.Felt, 0.01);
    m.gate(s, -0.5, -0.3, 0.16, 0.24);
    m.pride(s, 0.66, 0.36, -0.52, 0.13);
    return s;
  },
  lycee: (m) => {
    const s = yard(S(), 2, 1.5);
    manor(s, m, 0, -0.45, 1.8, 0.66, 0.42, 3);
    for (const e of [-1, 1]) manor(s, m, e * 0.74, 0.12, 0.34, 0.56, 0.76, 3);
    const y = manor(s, m, 0, -0.38, 0.46, 0.76, 0.56, 3);
    m.pride(s, 0, y - 0.08, -0.38, 0.15);
    m.gate(s, 0, -0.09, 0.17, 0.28);
    // La grille, le préau, les marronniers.
    for (let k = 0; k < 15; k++) s.pole([-0.56 + k * 0.08, 0, 0.68], [-0.56 + k * 0.08, 0.16, 0.68], 0.006, D);
    s.pole([-0.56, 0.13, 0.68], [0.56, 0.13, 0.68], 0.007, D);
    return bench(tree(tree(s, -0.34, 0.34, 1.1), 0.34, 0.34, 1.1), 0, 0.3);
  },
  campus: (m) => {
    const s = lawn(S(), 2.1, 1.7);
    // Une barre sur pilotis, un amphithéâtre en éventail, une tour.
    for (let k = 0; k < 6; k++) s.box(-0.85 + k * 0.26, 0, -0.55, 0.04, 0.16, 0.3, N, Mat.Slab);
    block(s, -0.2, 0.16, -0.55, 1.5, 0.42, 0.4, [N, Mat.Facade], 3);
    block(s, 0.78, 0, -0.5, 0.36, 1.25, 0.36, [N, Mat.Facade], 8);
    s.lathe(-0.45, 0, 0.18, [[0.36, 0], [0.4, 0.2], [0.42, 0.24], [0, 0.4]], 14, N, Mat.Slab).box(-0.45, 0, 0.56, 0.3, 0.14, 0.05, X, Mat.Curtain);
    s.box(0.34, 0, 0.14, 0.6, 0.18, 0.4, N, Mat.Curtain).box(0.34, 0.18, 0.14, 0.68, 0.03, 0.48, H, Mat.Slab);
    floor(s, 0.1, 0.55, 1.6, 0.09, P, Mat.Slab, 0.025);
    for (const [x, z] of [[0.75, 0.5], [0.9, 0.2], [-0.9, 0.6], [0.05, 0.72], [-0.92, 0.2]]) tree(s, x, z, 0.9);
    m.gate(s, 0.78, -0.31, 0.16, 0.22);
    m.pride(s, 0.78, 1.22, -0.5, 0.15);
    return bench(s, 0.4, 0.66);
  },
  grandhotel: (m) => {
    const s = yard(S(), 1.7, 1.4);
    manor(s, m, 0, -0.2, 1.36, 0.92, 0.72, 5);
    s.box(0, 0, 0.17, 1.3, 0.2, 0.05, O, Mat.Plain);
    for (const x of [-0.5, -0.28, 0.28, 0.5]) s.box(x, 0.03, 0.2, 0.15, 0.14, 0.01, X, Mat.Plain);
    // La marquise de verre, le tapis, le portier.
    s.box(0, 0.24, 0.34, 0.5, 0.025, 0.32, M, Mat.Sheet).pole([-0.23, 0, 0.48], [-0.23, 0.24, 0.48], 0.01, Y).pole([0.23, 0, 0.48], [0.23, 0.24, 0.48], 0.01, Y).box(0, 0.015, 0.42, 0.2, 0.01, 0.46, F, Mat.Felt).box(0, 0.03, 0.2, 0.18, 0.18, 0.012, D, Mat.Plain);
    for (const y of [0.38, 0.56, 0.74]) s.box(0, y, 0.185, 1.2, 0.014, 0.05, D, Mat.Plain);
    sign(s, 0, 0.84, 0.17, 0.7, 0.1, T);
    return car(lamp(lamp(s, -0.62, 0.5), 0.62, 0.5), 0.42, 0.6, D, true);
  },
  stationservice: (m) => {
    const s = yard(S(), 1.8, 1.4, A, Mat.Plain);
    s.box(-0.4, 0, -0.4, 0.8, 0.3, 0.4, H, Mat.Plain).box(-0.4, 0.05, -0.195, 0.7, 0.2, 0.01, X, Mat.Curtain).box(-0.4, 0.3, -0.4, 0.86, 0.05, 0.46, F, Mat.Plain);
    manor(s, m, 0.42, -0.42, 0.5, 0.26, 0.36, 1);
    s.box(0.42, 0.02, -0.235, 0.36, 0.2, 0.01, D, Mat.Plain);
    // L'auvent, les pompes, et l'enseigne que l'on voit du bout de la route.
    s.box(0, 0.42, 0.22, 1.3, 0.06, 0.6, H, Mat.Plain).box(0, 0.43, 0.525, 1.3, 0.04, 0.01, F, Mat.Plain);
    for (const x of [-0.4, 0.4]) {
      s.pole([x, 0, 0.22], [x, 0.42, 0.22], 0.022, M).box(x, 0, 0.22, 0.34, 0.03, 0.12, N, Mat.Plain);
      for (const e of [-0.1, 0.1]) s.box(x + e, 0.03, 0.22, 0.055, 0.13, 0.05, F, Mat.Plain).box(x + e, 0.12, 0.248, 0.035, 0.025, 0.005, H, Mat.Plain);
    }
    s.pole([0.8, 0, 0.55], [0.8, 0.72, 0.55], 0.018, M).box(0.8, 0.6, 0.55, 0.05, 0.22, 0.26, F, Mat.Plain).box(0.828, 0.65, 0.55, 0.005, 0.1, 0.18, H, Mat.Plain);
    return car(car(s, -0.22, 0.36, C, true), 0.5, 0.05, Y, true);
  },
  posteville: (m) => {
    const s = yard(S(), 1.5, 1.2);
    const y = manor(s, m, 0, -0.18, 1.06, 0.54, 0.62, 2);
    m.pride(s, 0, y - 0.06, -0.14, 0.13);
    sign(s, 0, 0.29, 0.14, 0.66, 0.08, Y);
    m.gate(s, 0, 0.14, 0.15, 0.22);
    // La boîte aux lettres, et la voiture de la tournée.
    s.box(0.32, 0.05, 0.2, 0.08, 0.14, 0.07, Y, Mat.Plain).box(0.32, 0.15, 0.237, 0.05, 0.012, 0.005, D, Mat.Plain);
    s.box(-0.4, 0.03, 0.42, 0.26, 0.13, 0.13, Y, Mat.Plain).box(-0.23, 0.03, 0.42, 0.09, 0.1, 0.12, D, Mat.Plain);
    return lamp(s, 0.58, 0.42);
  },
  maisonpeuple: (m) => {
    const s = yard(S(), 1.5, 1.35);
    manor(s, m, 0, -0.2, 1.1, 0.72, 0.84, 3);
    s.box(0, 0.05, 0.235, 0.96, 0.5, 0.02, M, Mat.Plain).box(0, 0.06, 0.248, 0.92, 0.48, 0.01, X, Mat.Curtain).box(0, 0.02, 0.26, 0.24, 0.24, 0.015, D, Mat.Plain);
    // Le balcon des discours, et les bannières.
    s.box(0, 0.56, 0.3, 0.6, 0.025, 0.15, O, Mat.Plain);
    for (let k = 0; k < 7; k++) s.pole([-0.27 + k * 0.09, 0.58, 0.37], [-0.27 + k * 0.09, 0.65, 0.37], 0.006, D);
    for (const x of [-0.46, 0.4]) s.box(x, 0.36, 0.25, 0.12, 0.32, 0.012, F, Mat.Felt);
    s.banner(0, 0.62, 0.3, 0.5, 0.24, 0.17);
    return bench(steps(s, 0, 0.25, 0.4, 2), 0.5, 0.5);
  },
  rotative: (m) => {
    const s = yard(S(), 1.7, 1.3);
    block(s, -0.22, 0, -0.12, 1.1, 0.36, 0.8, m.wall, 2, m.base);
    sawtooth(s, -0.22, 0.36, -0.12, 1.1, 0.8, 4, 0.14);
    manor(s, m, 0.56, -0.12, 0.42, 0.56, 0.84, 3);
    sign(s, -0.22, 0.22, 0.29, 0.8, 0.1, T);
    s.box(-0.5, 0, 0.29, 0.24, 0.2, 0.02, D, Mat.Plain);
    for (const [x, z] of [[-0.12, 0.48], [0.04, 0.48], [-0.04, 0.56]]) rod(s, [x, 0.065, z - 0.07], [x, 0.065, z + 0.07], 0.065, H, Mat.Plain, 10);
    for (let k = 0; k < 6; k++) s.box(0.36 + (k % 3) * 0.12, Math.floor(k / 3) * 0.05, 0.5, 0.1, 0.05, 0.08, O, Mat.Plain);
    m.stack(s, -0.68, -0.42, 0.9, 0.038);
    return s;
  },
  mediatheque: (m) => {
    const s = lawn(S(), 1.7, 1.4);
    floor(s, 0, 0.42, 1.2, 0.44, P, Mat.Slab, 0.025);
    // Un cube de verre qui dépasse d'un socle de bois, et un toit que l'on a planté.
    s.box(0, 0, -0.18, 1.3, 0.24, 0.72, B, Mat.Planks).box(0.14, 0.24, -0.14, 1.1, 0.4, 0.78, N, Mat.Curtain).box(0.14, 0.64, -0.14, 1.16, 0.03, 0.84, H, Mat.Slab).box(0.14, 0.67, -0.14, 1.0, 0.03, 0.68, G, Mat.Turf);
    s.box(-0.3, 0, 0.19, 0.3, 0.2, 0.02, X, Mat.Curtain);
    for (let k = 0; k < 8; k++) s.box(-0.36 + k * 0.125, 0.24, 0.27, 0.03, 0.4, 0.05, [T, O, C, B][k % 4], Mat.Plain);
    m.gate(s, -0.3, 0.2, 0.2, 0.26);
    return bench(bench(tree(tree(s, -0.7, 0.45), 0.7, 0.48, 0.8), -0.2, 0.52), 0.24, 0.52);
  },
  sanatorium: (m) => {
    const s = lawn(S(), 2, 1.4);
    block(s, 0, 0, -0.25, 1.6, 0.62, 0.36, m.wall, 3, m.base);
    m.roof(s, 0, 0.62, -0.25, 1.6, 0.36);
    // Trois étages de galeries au soleil, et des chaises longues.
    for (const y of [0.02, 0.22, 0.42]) {
      s.box(0, y, 0.05, 1.56, 0.02, 0.24, H, Mat.Plain);
      for (let k = 0; k < 9; k++) s.pole([-0.76 + k * 0.19, y, 0.16], [-0.76 + k * 0.19, y + 0.2, 0.16], 0.009, H);
      s.pole([-0.76, y + 0.075, 0.16], [0.76, y + 0.075, 0.16], 0.007, H);
      for (let k = 0; k < 8; k++) s.box(-0.66 + k * 0.19, y + 0.03, 0.03, 0.07, 0.03, 0.14, k % 3 ? O : C, Mat.Plain);
    }
    s.box(0, 0.62, 0.05, 1.6, 0.02, 0.26, H, Mat.Plain);
    for (const x of [-0.85, -0.5, 0.5, 0.85]) tree(s, x, 0.5, 1.1);
    floor(s, 0, 0.42, 0.2, 0.5, P, Mat.Slab, 0.025);
    return bench(s, 0.26, 0.5);
  },
  caisse: (m) => {
    const s = yard(S(), 1.5, 1.3);
    block(s, 0, 0.1, -0.2, 1.12, 0.62, 0.8, m.wall, 2, m.base);
    s.box(0, 0, -0.1, 1.24, 0.1, 1.04, P, Mat.Stone);
    columns(s, -0.48, 0.48, 0.34, 0.1, 0.5, 6, 0.036);
    s.box(0, 0.6, 0.12, 1.16, 0.1, 0.56, O, Mat.Plain);
    // Le fronton, et l'horloge au milieu.
    s.poly([[-0.58, 0.7, 0.4], [0.58, 0.7, 0.4], [0, 0.92, 0.4]], [0, 0, 0], O, Mat.Plain).poly([[-0.58, 0.7, 0.4], [0, 0.92, 0.4], [0, 0.92, -0.16], [-0.58, 0.7, -0.16]], [0, 0, 0], L, Mat.Sheet).poly([[0.58, 0.7, 0.4], [0, 0.92, 0.4], [0, 0.92, -0.16], [0.58, 0.7, -0.16]], [0, 0, 0], L, Mat.Sheet);
    rod(s, [0, 0.785, 0.4], [0, 0.785, 0.415], 0.055, H, Mat.Plain, 12).pole([0, 0.785, 0.42], [0, 0.825, 0.42], 0.006, D).pole([0, 0.785, 0.42], [0.025, 0.785, 0.42], 0.006, D);
    m.gate(s, 0, 0.21, 0.17, 0.32);
    return lamp(lamp(steps(s, 0, 0.42, 0.9, 3), -0.62, 0.52), 0.62, 0.52);
  },
  siegebanque: (m) => {
    const s = yard(S(), 1.4, 1.3, P, Mat.Slab);
    s.box(0, 0, 0, 1.0, 0.24, 0.9, X, Mat.Curtain).box(0, 0.24, 0, 1.06, 0.03, 0.96, H, Mat.Slab);
    tower(s, m, 0, -0.06, 0.6, 1.25, 11, true);
    s.box(0, 1.14, 0.25, 0.3, 0.13, 0.02, Y, Mat.Plain);
    // Une boule d'acier que personne ne comprend, sur le parvis.
    ball(s, -0.44, 0.1, 0.52, 0.09, M);
    return tree(tree(s, 0.5, 0.52, 0.7), 0.3, 0.54, 0.7);
  },
  pharmacie: (m) => {
    const s = yard(S(), 1.2, 1.1);
    manor(s, m, 0, -0.14, 0.86, 0.6, 0.62, 3);
    s.box(0, 0.02, 0.18, 0.82, 0.21, 0.02, D, Mat.Plain).box(-0.2, 0.05, 0.195, 0.34, 0.14, 0.01, X, Mat.Plain).box(0.24, 0.02, 0.195, 0.14, 0.19, 0.01, G, Mat.Plain);
    for (let k = 0; k < 4; k++) s.lathe(-0.31 + k * 0.075, 0.06, 0.205, [[0.02, 0], [0.024, 0.04], [0.01, 0.06], [0, 0.07]], 7, [E, F, G, Y][k], Mat.Plain);
    // L'enseigne verte, au coin.
    s.box(0.46, 0.32, 0.26, 0.02, 0.15, 0.05, G, Mat.Plain).box(0.46, 0.37, 0.26, 0.02, 0.05, 0.15, G, Mat.Plain).pole([0.44, 0.4, 0.17], [0.46, 0.4, 0.26], 0.007, D);
    sign(s, -0.06, 0.24, 0.17, 0.7, 0.07, G);
    return lamp(s, -0.5, 0.36);
  },
  bistrot: (m) => {
    const s = yard(S(), 1.3, 1.2);
    manor(s, m, 0, -0.2, 0.9, 0.58, 0.64, 3);
    s.box(0, 0.02, 0.13, 0.86, 0.2, 0.02, F, Mat.Plain).box(-0.22, 0.07, 0.145, 0.32, 0.12, 0.01, X, Mat.Plain).box(0.22, 0.07, 0.145, 0.32, 0.12, 0.01, X, Mat.Plain).box(0, 0.02, 0.145, 0.1, 0.18, 0.01, D, Mat.Plain);
    s.poly([[-0.45, 0.27, 0.13], [0.45, 0.27, 0.13], [0.45, 0.21, 0.36], [-0.45, 0.21, 0.36]], [0, 0, 0], F, Mat.Felt);
    for (const [x, z] of [[-0.36, 0.4], [-0.08, 0.44], [0.24, 0.4], [0.48, 0.46]]) {
      s.drum(x, 0.085, z, 0.055, 0.012, 9, H, Mat.Plain).pole([x, 0, z], [x, 0.085, z], 0.008, D);
      for (const e of [-1, 1]) s.box(x + e * 0.085, 0, z, 0.04, 0.055, 0.04, B, Mat.Plain).box(x + e * 0.105, 0.055, z, 0.008, 0.045, 0.04, B, Mat.Plain);
    }
    return lamp(s, -0.56, 0.44);
  },
  neons: (m) => {
    const s = yard(S(), 1.3, 1.2, A, Mat.Slab);
    s.box(0, 0, -0.16, 0.96, 0.34, 0.62, m.wall[0], Mat.Plain).box(0, 0.34, -0.16, 1.02, 0.05, 0.68, D, Mat.Plain);
    s.box(0, 0.05, 0.155, 0.84, 0.2, 0.012, X, Mat.Curtain).box(0.3, 0.02, 0.165, 0.13, 0.22, 0.012, D, Mat.Plain);
    // Des tubes de couleur, une flèche, une étoile.
    s.box(0, 0.4, 0.12, 0.7, 0.17, 0.03, D, Mat.Plain);
    for (const [x, w, y, tint] of [[-0.18, 0.24, 0.51, F], [0.14, 0.3, 0.51, Y], [-0.05, 0.52, 0.43, E]] as const) s.box(x, y, 0.14, w, 0.025, 0.012, tint, Mat.Plain);
    s.box(0.48, 0.26, 0.2, 0.03, 0.44, 0.12, F, Mat.Plain).box(0.5, 0.3, 0.2, 0.006, 0.36, 0.05, Y, Mat.Plain);
    s.pole([0.46, 0.7, 0.2], [0.34, 0.56, 0.28], 0.013, Y).pole([0.34, 0.56, 0.28], [0.36, 0.63, 0.25], 0.011, Y).pole([0.34, 0.56, 0.28], [0.41, 0.56, 0.26], 0.011, Y);
    for (const [x, tint] of [[-0.4, F], [-0.28, D], [-0.16, C]] as const) rod(s, [x, 0.035, 0.36], [x, 0.035, 0.45], 0.03, D, Mat.Plain, 7).box(x, 0.05, 0.4, 0.025, 0.04, 0.1, tint, Mat.Plain);
    m.pride(s, -0.3, 0.38, -0.3, 0.12);
    return car(s, 0.3, 0.46, T, true);
  },
  criee: (m) => {
    const s = yard(S(), 1.6, 1.2, N, Mat.Slab), nave = S();
    for (const x of [-0.36, 0.36]) for (const z of [-0.66, -0.22, 0.22, 0.66]) nave.pole([x, 0, z], [x, 0.34, z], 0.02, G);
    nave.gable(0, 0.34, 0, 0.88, 1.5, 0.2, L, Mat.Sheet, { end: [X, Mat.Curtain], thick: 0.03 });
    s.add(nave.turn().move(0, 0, -0.1));
    manor(s, m, -0.6, -0.3, 0.3, 0.3, 0.44, 1);
    // Des caisses de glace, et des poissons dedans.
    for (let k = 0; k < 12; k++) s.box(-0.3 + (k % 6) * 0.17, 0, 0.0 + Math.floor(k / 6) * 0.2, 0.14, 0.05, 0.11, B, Mat.Plain).box(-0.3 + (k % 6) * 0.17, 0.05, Math.floor(k / 6) * 0.2, 0.11, 0.012, 0.08, k % 3 ? H : M, Mat.Plain);
    s.box(0.5, 0.03, 0.46, 0.32, 0.17, 0.15, H, Mat.Plain).box(0.29, 0.03, 0.46, 0.09, 0.13, 0.14, T, Mat.Plain);
    return s;
  },
  opera: (m) => {
    const s = yard(S(), 1.8, 1.6);
    block(s, 0, 0.08, -0.45, 1.0, 0.94, 0.5, m.wall, 3, m.base);
    block(s, 0, 0.08, 0.05, 1.3, 0.62, 0.7, m.wall, 2, m.base);
    s.box(0, 0, -0.08, 1.42, 0.08, 1.36, P, Mat.Stone);
    // La cage de scène derrière, la coupole de la salle, la loggia devant.
    m.roof(s, 0, 1.02, -0.45, 1.0, 0.5);
    s.drum(0, 0.7, 0.02, 0.4, 0.08, 16, O, Mat.Plain).dome(0, 0.78, 0.02, 0.4, 0.24, 16, L, Mat.Sheet).lathe(0, 1.0, 0.02, [[0.05, 0], [0.05, 0.07], [0, 0.13]], 8, Y, Mat.Plain);
    for (let k = 0; k < 5; k++) s.box(-0.44 + k * 0.22, 0.08, 0.41, 0.12, 0.2, 0.02, D, Mat.Plain);
    s.box(0, 0.32, 0.45, 1.24, 0.03, 0.14, O, Mat.Plain);
    columns(s, -0.55, 0.55, 0.48, 0.35, 0.27, 8, 0.024);
    s.box(0, 0.62, 0.45, 1.3, 0.07, 0.16, O, Mat.Plain).box(0, 0.36, 0.41, 1.1, 0.24, 0.01, F, Mat.Plain);
    for (const x of [-0.58, 0.58]) s.lathe(x, 0.69, 0.45, [[0.05, 0], [0.03, 0.05], [0.04, 0.11], [0, 0.17]], 7, Y, Mat.Plain);
    return lamp(lamp(steps(s, 0, 0.5, 1.0, 3), -0.74, 0.62), 0.74, 0.62);
  },
  coupole: (m) => {
    const s = lawn(S(), 1.5, 1.3);
    manor(s, m, -0.42, 0.02, 0.5, 0.3, 0.5, 1);
    s.drum(0.2, 0, -0.06, 0.42, 0.5, 18, m.wall[0], Mat.Plain).lathe(0.2, 0.5, -0.06, [[0.45, 0], [0.45, 0.04]], 18, M, Mat.Plain).dome(0.2, 0.54, -0.06, 0.42, 0.42, 18, H, Mat.Plain, 7);
    // La fente ouverte, et le bout de la lunette.
    s.box(0.2, 0.62, 0.22, 0.12, 0.3, 0.2, D, Mat.Plain);
    rod(s, [0.2, 0.68, -0.02], [0.2, 0.94, 0.34], 0.045, M, Mat.Plain, 9);
    s.box(0.2, 0, 0.37, 0.14, 0.22, 0.02, D, Mat.Plain);
    return tree(tree(s, -0.62, 0.48, 0.8), 0.62, 0.46, 0.8);
  },
  grandeoreille: (m) => {
    const s = lawn(S(), 1.6, 1.4);
    manor(s, m, -0.5, 0.3, 0.42, 0.2, 0.3, 1);
    s.box(-0.5, 0.06, 0.455, 0.3, 0.09, 0.01, X, Mat.Curtain).drum(0.06, 0, -0.08, 0.26, 0.14, 14, N, Mat.Slab);
    lattice(s, 0.06, 0.14, -0.08, 0.36, 0.16, 0.44, 3, M, 0.013);
    // L'assiette, basculée vers le ciel du sud, et son oreille au bout de trois perches.
    const dish = S().lathe(0, 0, 0, [[0.06, 0], [0.34, 0.09], [0.56, 0.25], [0.6, 0.31]], 20, H, Mat.Plain).lathe(0, 0.012, 0, [[0.6, 0.3], [0.34, 0.1], [0, 0.01]], 20, O, Mat.Slab);
    for (let k = 0; k < 3; k++) dish.pole([Math.sin(k * 2.09) * 0.46, 0.17, Math.cos(k * 2.09) * 0.46], [0, 0.52, 0], 0.01, M);
    dish.box(0, 0.5, 0, 0.09, 0.06, 0.09, M, Mat.Plain);
    const c = Math.cos(0.62), n = Math.sin(0.62);
    for (const f of dish.faces) (f.v = f.v.map(([x, y, z]) => [x, y * c - z * n, y * n + z * c])), (f.n = f.n.map(([x, y, z]) => [x, y * c - z * n, y * n + z * c]));
    s.add(dish.move(0.06, 0.66, -0.06));
    return tree(s, 0.62, 0.46, 0.8);
  },
  minoterie: (m) => {
    const s = yard(S(), 1.6, 1.3);
    manor(s, m, -0.12, -0.12, 0.86, 1.0, 0.62, 5);
    block(s, 0.5, 0, -0.08, 0.4, 0.4, 0.54, m.wall, 2, m.base);
    s.box(0.5, 0.4, -0.08, 0.46, 0.04, 0.6, L, Mat.Sheet);
    m.stack(s, 0.6, -0.44, 1.3, 0.045);
    // Le palan sous le pignon, et les sacs.
    s.pole([-0.12, 0.86, 0.19], [-0.12, 0.86, 0.36], 0.018, D).pole([-0.12, 0.86, 0.34], [-0.12, 0.36, 0.34], 0.005, D).box(-0.12, 0.27, 0.34, 0.09, 0.1, 0.07, O, Mat.Daub);
    s.box(-0.12, 0, 0.2, 0.22, 0.24, 0.02, D, Mat.Plain);
    for (let k = 0; k < 7; k++) s.box(0.26 + (k % 4) * 0.1, k > 3 ? 0.055 : 0, 0.42, 0.085, 0.055, 0.12, O, Mat.Daub);
    return s.box(-0.5, 0.04, 0.44, 0.34, 0.14, 0.15, T, Mat.Plain).box(-0.72, 0.03, 0.44, 0.09, 0.14, 0.14, D, Mat.Plain);
  },
  jardinpublic: (m) => {
    const s = lawn(S(), 1.75, 1.3);
    // Des allées en croix, un bassin, un kiosque à musique.
    floor(s, 0, 0, 1.75, 0.1, O, Mat.Daub, 0.022);
    floor(s, 0, 0, 0.1, 1.3, O, Mat.Daub, 0.022);
    s.lathe(0, 0, 0, [[0.3, 0], [0.3, 0.02], [0, 0.021]], 18, O, Mat.Daub);
    s.drum(-0.02, 0.0, 0, 0.17, 0.05, 10, P, Mat.Stone);
    for (let k = 0; k < 8; k++) s.pole([-0.02 + Math.sin(k * 0.785) * 0.15, 0.05, Math.cos(k * 0.785) * 0.15], [-0.02 + Math.sin(k * 0.785) * 0.15, 0.25, Math.cos(k * 0.785) * 0.15], 0.008, G);
    s.cone(-0.02, 0.27, 0, 0.2, 0.12, 10, L, Mat.Sheet, 0.02).pole([-0.02, 0.39, 0], [-0.02, 0.45, 0], 0.007, Y);
    s.lathe(0.52, 0, 0.36, [[0.2, 0], [0.2, 0.035], [0.17, 0.035]], 16, P, Mat.Stone).lathe(0.52, 0.02, 0.36, [[0.17, 0], [0, 0.002]], 16, E, Mat.Plain).pole([0.52, 0, 0.36], [0.52, 0.12, 0.36], 0.012, O);
    for (const [x, z, k] of [[-0.72, -0.5, 1.2], [-0.38, -0.46, 1], [0.32, -0.5, 1.1], [0.72, -0.46, 1.3], [-0.74, 0.42, 1.1], [-0.34, 0.46, 1.2], [0.8, 0.1, 0.9]]) tree(s, x, z, k);
    for (const [x, z, tint] of [[-0.55, 0.22, F], [-0.55, -0.22, Y], [0.45, -0.2, F]] as const) s.lathe(x, 0.015, z, [[0.09, 0], [0.07, 0.03], [0, 0.04]], 10, tint, Mat.Turf);
    m.gate(s, 0, 0.58, 0.16, 0.2);
    return lamp(lamp(bench(bench(s, -0.3, 0.16), 0.28, 0.17), 0.14, 0.56), -0.14, -0.56);
  },
  terrainsport: (m) => {
    const s = lawn(S(), 1.75, 1.2);
    // Les lignes, les buts, une petite tribune.
    const line = (x: number, z: number, w: number, d: number) => s.box(x, 0.016, z, w, 0.006, d, H, Mat.Plain);
    for (const e of [-1, 1]) line(0, e * 0.42 + 0.04, 1.44, 0.014), line(e * 0.72, 0.04, 0.014, 0.85), line(e * 0.6, 0.04 - 0.17, 0.24, 0.012), line(e * 0.6, 0.04 + 0.17, 0.24, 0.012), line(e * 0.48, 0.04, 0.012, 0.35);
    line(0, 0.04, 0.012, 0.85);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      s.box(Math.sin(a) * 0.12, 0.016, 0.04 + Math.cos(a) * 0.12, 0.045, 0.006, 0.02, H, Mat.Plain);
    }
    for (const e of [-1, 1]) s.pole([e * 0.72, 0, -0.06], [e * 0.72, 0.12, -0.06], 0.009, H).pole([e * 0.72, 0, 0.14], [e * 0.72, 0.12, 0.14], 0.009, H).pole([e * 0.72, 0.12, -0.06], [e * 0.72, 0.12, 0.14], 0.009, H);
    for (let k = 0; k < 3; k++) s.box(0, 0, -0.5 - k * 0.045, 0.8, 0.05 * (k + 1), 0.05, N, Mat.Slab);
    s.box(0, 0.26, -0.55, 0.86, 0.02, 0.2, F, Mat.Sheet);
    for (const x of [-0.4, 0.4]) s.pole([x, 0, -0.62], [x, 0.26, -0.62], 0.01, M);
    for (const [x, z, t] of [[-0.3, 0.1, F], [-0.12, -0.1, F], [0.05, 0.2, C], [0.26, -0.02, C], [0.4, 0.18, F], [-0.5, -0.14, C]] as const) s.box(x, 0.015, z, 0.028, 0.075, 0.028, t, Mat.Plain);
    manor(s, m, 0.62, -0.48, 0.34, 0.18, 0.2, 1);
    return s;
  },
  stademoderne: (m) => {
    const s = yard(S(), 2.1, 1.75, A, Mat.Slab);
    // Un anneau de gradins, plus haut côté tribune, une pelouse au milieu, quatre mâts de projecteurs.
    const n = 28, at = (k: number, r: number, y: number): [number, number, number] => [Math.sin((k / n) * Math.PI * 2) * r * 0.98, y, Math.cos((k / n) * Math.PI * 2) * r * 0.8];
    for (let k = 0; k < n; k++) {
      const back = Math.cos(((k + 0.5) / n) * Math.PI * 2) < -0.25, h = back ? 0.46 : 0.3, mid: [number, number, number] = [0, -1, 0];
      s.poly([at(k, 1, 0), at(k + 1, 1, 0), at(k + 1, 1.04, h), at(k, 1.04, h)], mid, N, Mat.Facade, [[0, 0], [0.5, 0], [0.5, 0.66], [0, 0.66]]);
      for (let j = 0; j < 4; j++) s.poly([at(k, 0.66 + j * 0.095, (h * (j + 0.4)) / 4.4), at(k + 1, 0.66 + j * 0.095, (h * (j + 0.4)) / 4.4), at(k + 1, 0.66 + (j + 1) * 0.095, (h * (j + 1.4)) / 4.4), at(k, 0.66 + (j + 1) * 0.095, (h * (j + 1.4)) / 4.4)], mid, (k + j) % 5 === 0 ? C : j % 2 ? H : T, Mat.Slab);
      if (back) s.poly([at(k, 1.05, h + 0.1), at(k + 1, 1.05, h + 0.1), at(k + 1, 0.74, h + 0.15), at(k, 0.74, h + 0.15)], [0, 0, 0], H, Mat.Sheet).pole(at(k, 1.03, h), at(k, 1.03, h + 0.1), 0.01, M);
    }
    s.box(0, 0.02, 0, 0.98, 0.012, 0.72, G, Mat.Turf);
    for (let k = 0; k < 5; k += 2) s.box(-0.39 + k * 0.196, 0.033, 0, 0.19, 0.003, 0.66, G, Mat.Plain);
    s.box(0, 0.036, 0, 0.012, 0.004, 0.66, H, Mat.Plain);
    for (const x of [-0.86, 0.86]) for (const z of [-0.68, 0.68]) lattice(s, x, 0, z, 0.08, 0.05, 0.86, 5, M, 0.007).box(x, 0.86, z, 0.17, 0.1, 0.03, Y, Mat.Plain);
    m.gate(s, 0, 0.84, 0.28, 0.28);
    m.pride(s, 0, 0.32, 0.8, 0.14);
    return s;
  },
  pharetour: (m) => {
    const s = S().lathe(0, 0, 0, [[0.6, 0], [0.5, 0.08], [0, 0.09]], 12, P, Mat.Stone);
    manor(s, m, 0.36, 0.1, 0.34, 0.24, 0.3, 1, 0.08);
    for (let k = 0; k < 5; k++) s.lathe(0, 0.08 + k * 0.25, 0, [[0.2 - k * 0.018, 0], [0.182 - k * 0.018, 0.25]], 16, k % 2 ? F : H, Mat.Plain);
    s.drum(0, 1.33, 0, 0.17, 0.025, 16, D, Mat.Plain).drum(0, 1.355, 0, 0.085, 0.16, 12, Y, Mat.Plain);
    for (let k = 0; k < 10; k++) s.pole([Math.sin(k * 0.628) * 0.155, 1.35, Math.cos(k * 0.628) * 0.155], [Math.sin(k * 0.628) * 0.155, 1.43, Math.cos(k * 0.628) * 0.155], 0.006, H);
    for (let k = 0; k < 6; k++) s.pole([Math.sin(k * 1.047) * 0.09, 1.355, Math.cos(k * 1.047) * 0.09], [Math.sin(k * 1.047) * 0.09, 1.52, Math.cos(k * 1.047) * 0.09], 0.007, D);
    return s.cone(0, 1.53, 0, 0.12, 0.1, 12, F, Mat.Plain, 0.02).pole([0, 1.62, 0], [0, 1.72, 0], 0.007, D).box(0, 0.09, 0.19, 0.09, 0.18, 0.03, D, Mat.Plain);
  },
  sallelecture: (m) => {
    const s = yard(S(), 1.9, 1.5);
    for (const e of [-1, 1]) manor(s, m, e * 0.62, -0.1, 0.5, 0.5, 0.86, 2);
    block(s, 0, 0, -0.12, 0.84, 0.6, 0.96, m.wall, 2, m.base);
    s.drum(0, 0.6, -0.1, 0.4, 0.1, 18, O, Mat.Plain).dome(0, 0.7, -0.1, 0.4, 0.3, 18, X, Mat.Curtain, 5).lathe(0, 0.99, -0.1, [[0.07, 0], [0.07, 0.07], [0, 0.12]], 8, G, Mat.Plain);
    columns(s, -0.33, 0.33, 0.44, 0.09, 0.42, 5, 0.034);
    s.box(0, 0, 0.42, 0.84, 0.09, 0.2, P, Mat.Stone).box(0, 0.51, 0.41, 0.82, 0.09, 0.2, O, Mat.Plain);
    m.gate(s, 0, 0.37, 0.15, 0.3);
    return tree(tree(steps(s, 0, 0.5, 0.7, 3), -0.7, 0.56, 0.9), 0.7, 0.56, 0.9);
  },

  // --- Hors les murs, première version : la brique, la fonte, la courroie ---
  fermebrique: (m) => {
    const s = floor(S(), 0.1, 0.05, 1.5, 1.2, W, Mat.Daub);
    manor(s, m, -0.28, -0.12, 0.7, 0.42, 0.5, 2);
    // L'étable de brique, la charrette à foin sous l'auvent, le tas de fumier.
    barn(s, m, 0.5, -0.1, 0.5, 0.36, 0.9, 0.2);
    s.box(0.5, 0, 0.355, 0.26, 0.28, 0.02, D, Mat.Plain).door(-0.28, 0, 0.135, 0.13, 0.24, T);
    s.lathe(-0.62, 0, 0.38, [[0.15, 0], [0.16, 0.12], [0.08, 0.26], [0, 0.3]], 9, Y, Mat.Thatch);
    rod(s, [0.06, 0.06, 0.4], [0.06, 0.06, 0.52], 0.06, B, Mat.Plain, 9).box(0.1, 0.07, 0.46, 0.34, 0.06, 0.1, B, Mat.Planks);
    return heap(s, 0.5, 0.52, 0.11, 0.08, B);
  },
  cottage: (m) => {
    const s = lawn(S(), 1.1, 1.05);
    manor(s, m, 0, -0.12, 0.72, 0.42, 0.52, 2);
    s.door(0, 0, 0.145, 0.13, 0.24, T);
    for (const x of [-0.24, 0.24]) s.box(x, 0.09, 0.148, 0.12, 0.02, 0.03, C, Mat.Plain);
    // Trois rangs de légumes et une barrière blanche.
    for (let k = 0; k < 3; k++) s.box(0.3, 0.015, 0.26 + k * 0.08, 0.32, 0.03, 0.035, G, Mat.Turf);
    for (let k = 0; k < 11; k++) if (Math.abs(k - 4) > 1) s.box(-0.5 + k * 0.1, 0, 0.5, 0.02, 0.09, 0.012, H, Mat.Plain);
    return tree(s, -0.38, 0.28, 0.8);
  },
  mecanique: (m) => {
    const s = yard(S(), 1.3, 1.15);
    block(s, -0.08, 0, -0.1, 0.92, 0.36, 0.64, m.wall, 1, m.base);
    sawtooth(s, -0.08, 0.36, -0.1, 0.92, 0.64, 3, 0.14);
    m.stack(s, 0.5, -0.34, 0.95, 0.036);
    s.box(-0.2, 0, 0.225, 0.3, 0.27, 0.02, D, Mat.Plain);
    // Une roue dentée, des essieux, une machine qui attend son tour.
    rod(s, [0.3, 0.1, 0.32], [0.3, 0.1, 0.36], 0.1, M, Mat.Plain, 12).box(0.3, 0.085, 0.362, 0.04, 0.03, 0.01, D, Mat.Plain);
    return rod(rod(s, [-0.5, 0.03, 0.42], [0.0, 0.03, 0.42], 0.022, M), [-0.5, 0.03, 0.48], [0.0, 0.03, 0.48], 0.022, M);
  },
  faiencerie: (m) => {
    const s = yard(S(), 1.35, 1.15);
    manor(s, m, -0.3, -0.16, 0.6, 0.4, 0.5, 2);
    // Deux fours en bouteille, et les assiettes au soleil.
    for (const [x, z, k] of [[0.26, -0.2, 1], [0.52, 0.12, 0.82]] as const) s.lathe(x, 0, z, [[0.19 * k, 0], [0.21 * k, 0.24 * k], [0.13 * k, 0.56 * k], [0.065 * k, 0.86 * k], [0.08 * k, 0.94 * k], [0, 0.93 * k]], 12, K, Mat.Brick).box(x, 0, z + 0.19 * k, 0.1 * k, 0.15 * k, 0.03, D, Mat.Plain);
    s.box(-0.24, 0.1, 0.38, 0.5, 0.015, 0.14, B, Mat.Planks);
    for (let k = 0; k < 10; k++) s.drum(-0.44 + (k % 5) * 0.1, 0.115, 0.35 + Math.floor(k / 5) * 0.07, 0.03, 0.02 + 0.02 * (k % 3), 8, k % 2 ? H : E, Mat.Plain);
    return s.door(-0.3, 0, 0.095, 0.12, 0.23, T);
  },
  megisserie: (m) => {
    const s = yard(S(), 1.35, 1.15);
    block(s, -0.12, 0, -0.18, 0.84, 0.34, 0.52, m.wall, 1, m.base);
    // Le grand séchoir ajouré, au-dessus.
    s.box(-0.12, 0.34, -0.18, 0.84, 0.26, 0.52, B, Mat.Planks);
    for (let k = 0; k < 7; k++) s.box(-0.46 + k * 0.115, 0.38, 0.085, 0.05, 0.18, 0.01, D, Mat.Plain);
    s.add(S().gable(0, 0, 0, 0.64, 0.98, 0.16, L, Mat.Sheet, { end: [B, Mat.Planks] }).turn().move(-0.12, 0.6, -0.18));
    m.stack(s, 0.48, -0.36, 0.85, 0.034);
    for (const [x, z] of [[-0.42, 0.32], [-0.14, 0.32], [0.14, 0.32], [0.42, 0.18]]) s.drum(x, 0, z, 0.105, 0.07, 12, B, Mat.Planks).lathe(x, 0.072, z, [[0.085, 0], [0, 0.002]], 12, K, Mat.Plain);
    return s;
  },
  confection: (m) => {
    const s = yard(S(), 1.3, 1.1);
    manor(s, m, 0, -0.14, 0.98, 0.6, 0.54, 3);
    sign(s, 0, 0.21, 0.13, 0.7, 0.07, C);
    s.box(-0.28, 0.02, 0.135, 0.3, 0.17, 0.012, X, Mat.Plain).door(0.12, 0, 0.135, 0.12, 0.19, T);
    // Des rouleaux d'étoffe sur un diable.
    for (const [k, tint] of ([C, F, E, Y] as const).entries()) rod(s, [0.3 + (k % 2) * 0.07, 0.05 + Math.floor(k / 2) * 0.06, 0.26], [0.3 + (k % 2) * 0.07, 0.05 + Math.floor(k / 2) * 0.06, 0.5], 0.032, tint, Mat.Felt, 8);
    return lamp(s, -0.52, 0.36);
  },
  brasseriecuivre: (m) => {
    const s = yard(S(), 1.4, 1.15);
    manor(s, m, -0.26, -0.14, 0.68, 0.56, 0.56, 2);
    m.stack(s, -0.58, -0.44, 0.95, 0.036);
    // Derrière une vitre, deux cuves de cuivre ; devant, les tonneaux.
    s.box(0.36, 0, -0.14, 0.5, 0.05, 0.5, N, Mat.Slab);
    for (const x of [0.24, 0.5]) s.lathe(x, 0.05, -0.14, [[0.115, 0], [0.12, 0.16], [0.07, 0.27], [0.026, 0.34], [0.026, 0.5], [0, 0.5]], 14, F, Mat.Plain);
    for (const x of [0.12, 0.62]) s.pole([x, 0, 0.1], [x, 0.56, 0.1], 0.012, D);
    s.box(0.37, 0.56, -0.12, 0.56, 0.03, 0.54, L, Mat.Sheet);
    for (let k = 0; k < 6; k++) rod(s, [-0.14 + (k % 3) * 0.13 + (k > 2 ? 0.065 : 0), 0.055 + (k > 2 ? 0.095 : 0), 0.34], [-0.14 + (k % 3) * 0.13 + (k > 2 ? 0.065 : 0), 0.055 + (k > 2 ? 0.095 : 0), 0.47], 0.055, B, Mat.Planks, 9);
    return s.door(-0.26, 0, 0.145, 0.15, 0.25, T);
  },
  fonderiebrique: (m) => {
    const s = yard(S(), 1.4, 1.15, A, Mat.Daub);
    barn(s, m, -0.2, -0.1, 0.84, 0.44, 0.72, 0.2);
    s.box(-0.2, 0.62, -0.1, 0.2, 0.1, 0.5, M, Mat.Sheet).box(-0.2, 0, 0.265, 0.34, 0.32, 0.02, D, Mat.Plain).box(-0.2, 0.02, 0.28, 0.2, 0.1, 0.01, Y, Mat.Plain);
    // Le cubilot, et les pièces qui refroidissent dans le sable.
    s.lathe(0.42, 0, -0.18, [[0.14, 0], [0.13, 0.5], [0.08, 0.66], [0.07, 0.98], [0, 0.98]], 12, L, Mat.Sheet).lathe(0.42, 0.28, -0.18, [[0.145, 0], [0.145, 0.03]], 12, D, Mat.Plain);
    m.stack(s, -0.58, -0.4, 1.05, 0.04);
    return heap(rod(s.box(0.3, 0, 0.36, 0.4, 0.04, 0.24, O, Mat.Daub), [0.2, 0.06, 0.36], [0.42, 0.06, 0.36], 0.035, D, Mat.Plain, 8), 0.56, 0.2, 0.11, 0.09, D);
  },
  // Une vanne, une salle de brique, et l'eau qui ressort en bouillonnant : la roue est dessous, on ne la voit plus.
  turbine: (m) => {
    const s = yard(S(), 1.2, 1.0);
    manor(s, m, -0.12, -0.08, 0.66, 0.42, 0.54, 2);
    s.box(0.44, 0, 0, 0.32, 0.18, 0.86, N, Mat.Slab).box(0.44, 0.17, 0, 0.18, 0.02, 0.8, E, Mat.Plain);
    s.pole([0.34, 0.18, -0.28], [0.34, 0.46, -0.28], 0.016, D).pole([0.54, 0.18, -0.28], [0.54, 0.46, -0.28], 0.016, D).box(0.44, 0.44, -0.28, 0.26, 0.04, 0.05, D, Mat.Plain).box(0.44, 0.18, -0.28, 0.17, 0.16, 0.02, M, Mat.Sheet);
    rod(s, [0.44, 0.52, -0.28], [0.44, 0.52, -0.25], 0.06, F, Mat.Plain, 10);
    s.pole([-0.44, 0, 0.36], [-0.44, 0.62, 0.36], 0.015).pole([-0.53, 0.55, 0.36], [-0.35, 0.55, 0.36], 0.01);
    for (const x of [-0.51, -0.44, -0.37]) s.box(x, 0.56, 0.36, 0.018, 0.03, 0.018, H, Mat.Plain);
    return s.door(-0.12, 0, 0.195, 0.13, 0.24, T);
  },

  // --- Hors les murs, seconde version : la tôle, le béton, le camion ---
  fermetole: (m) => {
    const s = floor(S(), 0.05, 0.05, 1.7, 1.3, P, Mat.Daub);
    manor(s, m, -0.52, -0.24, 0.5, 0.36, 0.46, 2);
    // Un grand hangar, deux silos, le tracteur dans la cour.
    s.box(0.24, 0, -0.2, 0.74, 0.3, 0.72, H, Mat.Sheet).gable(0.24, 0.3, -0.2, 0.82, 0.78, 0.14, G, Mat.Sheet, { end: [H, Mat.Sheet], thick: 0.02 }).box(0.24, 0, 0.165, 0.44, 0.25, 0.02, D, Mat.Plain);
    for (const z of [-0.36, -0.06]) s.lathe(0.76, 0, z, [[0.12, 0], [0.12, 0.62], [0.06, 0.7], [0, 0.72]], 12, M, Mat.Sheet);
    for (let k = 0; k < 5; k++) rod(s, [-0.5 + k * 0.13, 0.055, 0.48], [-0.5 + k * 0.13, 0.055, 0.57], 0.055, k % 2 ? O : Y, Mat.Thatch, 9);
    return car(tractor(s, 0.4, 0.42), -0.46, 0.2, C, true);
  },
  pavillon: (m) => {
    const s = lawn(S(), 1.25, 1.1);
    manor(s, m, -0.12, -0.14, 0.7, 0.34, 0.5, 1);
    s.box(0.38, 0, -0.1, 0.3, 0.24, 0.42, m.wall[0], Mat.Plain).box(0.38, 0.24, -0.1, 0.35, 0.03, 0.47, L, Mat.Slab).box(0.38, 0.01, 0.115, 0.22, 0.19, 0.01, H, Mat.Sheet);
    s.door(-0.2, 0, 0.115, 0.12, 0.23, T).box(0.06, 0.08, 0.115, 0.22, 0.14, 0.015, X, Mat.Plain);
    floor(s, 0.38, 0.34, 0.22, 0.42, N, Mat.Slab, 0.022);
    // Une voiture dans l'allée, une piscine gonflable, une haie.
    s.lathe(-0.36, 0.015, 0.34, [[0.13, 0], [0.14, 0.04], [0.12, 0.04]], 14, E, Mat.Plain).lathe(-0.36, 0.04, 0.34, [[0.12, 0], [0, 0.002]], 14, X, Mat.Plain);
    for (const [x, z, w, d] of [[-0.58, 0, 0.05, 1.0], [-0.24, 0.51, 0.62, 0.05]]) s.box(x, 0.01, z, w, 0.09, d, G, Mat.Turf);
    return tree(car(s, 0.38, 0.38, F), 0.06, 0.36, 0.7);
  },
  garage: (m) => {
    const s = yard(S(), 1.35, 1.15, A, Mat.Slab);
    s.box(0, 0, -0.16, 1.0, 0.36, 0.58, N, Mat.Slab).box(0, 0.36, -0.16, 1.06, 0.04, 0.64, M, Mat.Sheet).box(0, 0.36, 0.14, 1.0, 0.13, 0.03, T, Mat.Plain).box(0, 0.4, 0.158, 0.5, 0.05, 0.006, H, Mat.Plain);
    for (const x of [-0.3, 0.06]) s.box(x, 0, 0.135, 0.28, 0.28, 0.012, D, Mat.Plain);
    s.box(0.36, 0.06, 0.135, 0.2, 0.2, 0.012, X, Mat.Curtain);
    car(car(car(s, -0.3, 0.22, C), 0.42, 0.4, Y, true), 0.1, 0.44, m.wall[0], true);
    for (let k = 0; k < 3; k++) rod(s, [-0.54, 0.02 + k * 0.032, 0.36], [-0.54, 0.05 + k * 0.032, 0.36], 0.05, D, Mat.Plain, 10);
    m.pride(s, 0.36, 0.38, -0.24, 0.1);
    return s;
  },
  ateliertole: (m) => {
    const s = yard(S(), 1.4, 1.15, N, Mat.Slab);
    s.box(0.08, 0, -0.14, 0.94, 0.4, 0.62, M, Mat.Sheet).box(0.08, 0.4, -0.14, 1.0, 0.04, 0.68, L, Mat.Sheet).box(0.2, 0, 0.175, 0.36, 0.3, 0.02, T, Mat.Sheet);
    s.box(0.08, 0.31, 0.175, 0.9, 0.05, 0.012, X, Mat.Curtain);
    block(s, -0.5, 0, -0.06, 0.26, 0.3, 0.42, m.wall, 1, m.base);
    s.box(-0.5, 0.3, -0.06, 0.3, 0.03, 0.46, H, Mat.Slab);
    for (const x of [-0.14, 0.3]) s.lathe(x, 0.44, -0.2, [[0.05, 0], [0.05, 0.05], [0.07, 0.06], [0, 0.1]], 8, H, Mat.Plain);
    // Un camion à quai, des palettes.
    s.box(0.36, 0.05, 0.4, 0.32, 0.17, 0.15, H, Mat.Plain).box(0.13, 0.03, 0.4, 0.1, 0.13, 0.14, C, Mat.Plain);
    for (let k = 0; k < 4; k++) s.box(-0.36 + (k % 2) * 0.15, k > 1 ? 0.09 : 0, 0.4, 0.12, 0.085, 0.12, B, Mat.Plain);
    m.gate(s, -0.5, 0.16, 0.12, 0.18);
    return s;
  },
};
export const LATER_TRADES: LaterTrade[] = ['fermebrique', 'fermetole', 'cottage', 'pavillon', 'mecanique', 'garage', 'faiencerie', 'megisserie', 'confection', 'brasseriecuivre', 'fonderiebrique', 'ateliertole', 'turbine'];

/** Un ouvrage refait tient sur le terrain de l'ancien ; un atelier aussi, à peine plus large que la maison d'avant. */
const FIT = 0.92, SNUG = 0.94;
export const isLaterShape = (kind: string): kind is LaterForm | LaterTrade => kind in LATER_SHAPES;
export function laterShape(t: Tradition, kind: LaterForm | LaterTrade): Shape {
  return LATER_SHAPES[kind](MANNERS[t]).move(0, 0, 0, (LATER_TRADES as string[]).includes(kind) ? SNUG : FIT);
}
