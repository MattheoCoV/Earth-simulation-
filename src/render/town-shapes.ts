import type { ModernHome } from './modern-shapes';
import { hash } from '../core/hash';
import type { Tradition } from '../society/culture';
import { Mat, Tint } from './materials';
import { B, C, D, O, P, R, S, T, W, type Shape, E, G } from './shape';

/**
 * Ce qu'une ville refait en mieux (voir society/upgrades.ts) : maisons à étages, hôtels, muraille à tours, grange, logis du seigneur.
 * Chaque tradition garde sa façon de faire : on reconnaît la maison d'avant dans celle d'après. Mêmes règles que buildings.ts.
 */
export type TownKind = 'etage' | 'hotel' | 'muraille' | 'tour' | 'porte' | 'glacis' | 'bastion' | 'ravelin' | 'douve' | 'grange' | 'logis' | 'statue' | 'fontaine';
export const TOWN_KINDS: TownKind[] = ['etage', 'hotel', 'muraille', 'tour', 'porte', 'glacis', 'bastion', 'ravelin', 'douve', 'grange', 'logis', 'statue', 'fontaine'];

/** De quoi sont faits les murs solides de ce pays. */
const SOLID: Record<Tradition, [Tint, Mat]> = { ronde: [W, Mat.Adobe], longue: [P, Mat.Stone], terrasse: [W, Mat.Adobe], pilotis: [P, Mat.Stone], feutre: [W, Mat.Adobe], tertre: [P, Mat.Stone] };
/** Et leurs toits raides. */
const TOP: Record<Tradition, Mat> = { ronde: Mat.Thatch, longue: Mat.Planks, terrasse: Mat.Sticks, pilotis: Mat.Leaf, feutre: Mat.Felt, tertre: Mat.Planks };

const windows = (s: Shape, y: number, z: number, xs: number[], w = 0.1, h = 0.15, frame: Tint | null = null) => {
  for (const x of xs) frame === null ? s.box(x, y, z, w, h, 0.02, D, Mat.Plain) : s.door(x, y, z, w, h, frame);
  return s;
};
const merlons = (s: Shape, x: number, y: number, z: number, w: number, d: number, tint: Tint, mat: Mat, size = 0.13) => {
  const nx = Math.max(2, Math.round(w / (size * 1.9))), nz = Math.max(2, Math.round(d / (size * 1.9)));
  for (let k = 0; k < nx; k++) for (const e of [-1, 1]) s.box(x - w / 2 + ((k + 0.5) / nx) * w, y, z + e * (d / 2 - 0.03), size, 0.12, 0.07, tint, mat);
  for (let k = 0; k < nz; k++) for (const e of [-1, 1]) s.box(x + e * (w / 2 - 0.03), y, z - d / 2 + ((k + 0.5) / nz) * d, 0.07, 0.12, size, tint, mat);
  return s;
};
/** Un étage de pans de bois, plus large que celui du dessous. */
const jetty = (s: Shape, w: number, y: number, h: number, d: number, tint: Tint = B) => {
  s.box(0, y, 0, w, h, d, W, Mat.Daub);
  for (const z of [-1, 1]) {
    for (const x of [-0.5, -0.17, 0.17, 0.5]) s.pole([x * w, y, (z * d) / 2], [x * w, y + h, (z * d) / 2], 0.022, tint);
    s.pole([-w / 2, y + 0.02, (z * d) / 2], [w / 2, y + 0.02, (z * d) / 2], 0.03, tint).pole([-w / 2, y, (z * d) / 2], [-w * 0.17, y + h, (z * d) / 2], 0.016, tint).pole([w / 2, y, (z * d) / 2], [w * 0.17, y + h, (z * d) / 2], 0.016, tint);
  }
  for (const x of [-1, 1]) for (const z of [-0.25, 0, 0.25]) s.pole([(x * w) / 2, y, z * d], [(x * w) / 2, y + h, z * d], 0.02, tint);
  return s;
};
/** Un toit retroussé, large de w, au-dessus de y. */
const swoop = (s: Shape, y: number, w: number, d: number, h: number, top: number) => {
  s.frustum(0, y, 0, w, h, d, w * top, d * top, R, Mat.Leaf);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.pole([x * w * 0.47, y + 0.02, z * d * 0.47], [x * w * 0.56, y + 0.1, z * d * 0.56], 0.02, T);
  return s;
};
/** Un pignon en gradins. */
const stepped = (s: Shape, y: number, z: number, w: number, n: number, rise: number, tint: Tint = P) => {
  for (let k = 0; k < n; k++) s.box(0, y + k * rise, z, w * (1 - k / n), rise, 0.09, tint, Mat.Stone);
  return s;
};

const ETAGE: Record<Tradition, () => Shape> = {
  // Boutique en bas, deux étages en surplomb, le grain sous le toit.
  longue: () => {
    const s = S().box(0, 0, 0, 0.7, 0.42, 1.0, P, Mat.Stone).door(-0.2, 0, 0.5, 0.16, 0.34, T).box(0.14, 0.14, 0.5, 0.3, 0.2, 0.03, D, Mat.Plain).box(0.14, 0.12, 0.56, 0.34, 0.03, 0.14, B, Mat.Planks);
    jetty(s, 0.8, 0.42, 0.36, 1.1);
    jetty(s, 0.9, 0.78, 0.34, 1.2);
    windows(windows(s, 0.52, 0.56, [-0.2, 0.2], 0.12, 0.17, T), 0.86, 0.61, [-0.24, 0, 0.24], 0.1, 0.16, T);
    return s.gable(0, 1.11, 0, 1.04, 1.34, 0.62, R, Mat.Thatch, { end: [W, Mat.Motif0], endInset: 0.08 }).box(0.24, 1.26, -0.34, 0.14, 0.56, 0.14, P, Mat.Stone);
  },
  // Deux tours rondes, l'une plus haute, reliées par une terrasse.
  ronde: () => {
    const s = S().lathe(-0.12, 0, -0.06, [[0.4, 0], [0.37, 0.62], [0.36, 1.12]], 14, W, Mat.Daub).ringBand(-0.12, 0.6, -0.06, 0.385, 0.16, 14).cone(-0.12, 1.1, -0.06, 0.48, 0.56, 14, R, Mat.Thatch).door(-0.12, 0, 0.33, 0.18, 0.36, T);
    windows(s, 0.84, 0.3, [-0.24, 0], 0.09, 0.14);
    for (const a of [-1.1, -0.4, 0.4, 1.1]) s.pole([-0.12 + Math.sin(a) * 0.34, 0.56, -0.06 + Math.cos(a) * 0.34], [-0.12 + Math.sin(a) * 0.48, 0.56, -0.06 + Math.cos(a) * 0.48], 0.02);
    s.drum(0.34, 0, 0.12, 0.25, 0.62, 12, W, Mat.Daub);
    for (let k = 0; k < 9; k++) s.box(0.34 + Math.sin(k * 0.7) * 0.22, 0.62, 0.12 + Math.cos(k * 0.7) * 0.22, 0.08, 0.1, 0.08, W, Mat.Daub);
    return s.ladder([0.42, 0.62, 0.2], [0.18, 0.98, 0.1], 0.1);
  },
  // Trois niveaux, et des fenêtres de bois ajouré qui avancent sur la rue.
  terrasse: () => {
    const s = S().box(0, 0, 0, 0.92, 0.5, 0.88, W, Mat.Adobe).box(-0.05, 0.5, -0.04, 0.8, 0.42, 0.76, W, Mat.Adobe).box(-0.14, 0.92, -0.12, 0.58, 0.38, 0.56, W, Mat.Adobe);
    for (const [y, w, d, x, z] of [[0.5, 0.92, 0.88, 0, 0], [0.92, 0.8, 0.76, -0.05, -0.04], [1.3, 0.58, 0.56, -0.14, -0.12]]) {
      for (const e of [-1, 1]) s.box(x, y - 0.02, z + e * (d / 2 - 0.03), w + 0.02, 0.09, 0.06, W, Mat.Daub).box(x + e * (w / 2 - 0.03), y - 0.02, z, 0.06, 0.09, d, W, Mat.Daub);
    }
    s.door(-0.2, 0, 0.44, 0.18, 0.36, T);
    s.box(0.2, 0.56, 0.4, 0.24, 0.28, 0.16, B, Mat.Sticks).frustum(0.2, 0.84, 0.4, 0.28, 0.06, 0.2, 0.2, 0.12, B, Mat.Planks).box(-0.24, 0.6, 0.38, 0.16, 0.2, 0.1, B, Mat.Sticks);
    s.band([-0.42, 1.14, 0.164], [0.14, 1.14, 0.164], 0.13, [0, 1, -0.3]);
    return s.poly([[0.02, 1.3, 0.12], [0.02, 1.3, -0.3], [0.36, 1.12, -0.3], [0.36, 1.12, 0.12]], [0, 0, 0], C, Mat.Felt).pole([0.35, 0.92, 0.12], [0.35, 1.13, 0.12], 0.014).pole([0.35, 0.92, -0.3], [0.35, 1.13, -0.3], 0.014);
  },
  // Deux étages de bois à galeries, un toit au-dessus de chacun.
  pilotis: () => {
    const s = S().box(0, 0, 0, 0.92, 0.1, 0.98, P, Mat.Stone).box(0, 0.1, 0, 0.72, 0.44, 0.78, W, Mat.Planks).door(0, 0.1, 0.39, 0.2, 0.34, T);
    for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0, 0.42]) s.pole([x, 0.1, z], [x, 0.56, z], 0.026, T);
    swoop(s, 0.54, 1.12, 1.18, 0.16, 0.72);
    s.box(0, 0.68, 0, 0.6, 0.4, 0.66, W, Mat.Planks).box(0, 0.7, 0.36, 0.7, 0.03, 0.12, B, Mat.Planks);
    windows(s, 0.78, 0.335, [-0.18, 0, 0.18], 0.11, 0.2);
    for (const x of [-0.33, -0.11, 0.11, 0.33]) s.pole([x, 0.72, 0.41], [x, 0.84, 0.41], 0.012, T);
    s.pole([-0.35, 0.84, 0.41], [0.35, 0.84, 0.41], 0.014, T);
    swoop(s, 1.06, 0.96, 1.02, 0.12, 0.7);
    return s.gable(0, 1.16, 0, 0.68, 0.84, 0.3, R, Mat.Leaf, { lift: 0.12, flare: 0.12, end: [W, Mat.Motif0], endInset: 0.08 });
  },
  // De la brique sur deux niveaux, une petite coupole, une loggia.
  feutre: () => {
    const s = S().box(0, 0, -0.02, 0.9, 0.52, 0.84, W, Mat.Adobe).box(0, 0.52, -0.08, 0.86, 0.44, 0.68, W, Mat.Adobe).door(0, 0, 0.4, 0.2, 0.38, T);
    s.band([-0.44, 0.4, 0.404], [0.44, 0.4, 0.404], 0.13, [0, 0, 0]);
    windows(s, 0.6, 0.262, [-0.28, 0, 0.28], 0.15, 0.24, T);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) s.pole([x, 0.52, 0.34], [x, 0.94, 0.34], 0.022, T);
    s.box(0, 0.94, 0, 0.94, 0.06, 0.82, B, Mat.Planks).drum(-0.14, 1.0, -0.1, 0.27, 0.1, 14, W, Mat.Daub).dome(-0.14, 1.1, -0.1, 0.28, 0.34, 14, R, Mat.Felt);
    return s.pole([-0.14, 1.42, -0.1], [-0.14, 1.56, -0.1], 0.014, O).box(0.3, 1.0, -0.26, 0.13, 0.3, 0.13, W, Mat.Daub);
  },
  // Haute et étroite, en pierre jusqu'au toit, des lucarnes et deux cheminées.
  tertre: () => {
    const s = S().box(0, 0, 0, 0.78, 1.0, 0.98, P, Mat.Stone).door(-0.16, 0, 0.49, 0.18, 0.36, T);
    windows(windows(s, 0.44, 0.495, [-0.22, 0, 0.22], 0.09, 0.15), 0.74, 0.495, [-0.22, 0, 0.22], 0.09, 0.14);
    for (const z of [-0.45, 0.45]) stepped(s, 1.0, z, 0.82, 5, 0.12);
    s.gable(0, 0.98, 0, 0.88, 0.84, 0.54, R, Mat.Turf, { end: null, thick: 0.05 });
    for (const z of [-0.45, 0.45]) s.box(0, 1.56, z, 0.18, 0.2, 0.11, P, Mat.Stone);
    return s.box(0.32, 1.1, 0.06, 0.2, 0.2, 0.2, P, Mat.Stone).box(0.425, 1.14, 0.06, 0.01, 0.12, 0.1, D, Mat.Plain);
  },
};

const HOTEL: Record<Tradition, () => Shape> = {
  // Un corps de pierre, une tourelle d'escalier, de hautes fenêtres, un porche.
  longue: () => {
    const s = S().box(0.08, 0, -0.04, 0.84, 1.02, 0.96, P, Mat.Stone).box(0.08, 0.5, -0.04, 0.88, 0.04, 1.0, O, Mat.Plain);
    s.door(0.16, 0, 0.44, 0.24, 0.4, T);
    windows(s, 0.6, 0.445, [-0.08, 0.16, 0.4], 0.13, 0.28, O);
    for (const z of [-0.5, 0.42]) s.add(stepped(S(), 1.02, z, 0.9, 5, 0.12).move(0.08, 0, 0));
    s.gable(0.08, 1.0, -0.04, 0.96, 0.84, 0.58, R, Mat.Planks, { end: null, thick: 0.05 });
    s.drum(-0.4, 0, 0.36, 0.19, 1.24, 10, P, Mat.Stone).cone(-0.4, 1.24, 0.36, 0.24, 0.48, 10, R, Mat.Planks, 0.02);
    for (const y of [0.3, 0.62, 0.94]) s.box(-0.4, y, 0.55, 0.06, 0.12, 0.02, D, Mat.Plain);
    return s.box(0.34, 1.2, -0.24, 0.13, 0.56, 0.16, P, Mat.Stone).banner(0.42, 0.62, 0.47, 0.3, 0.14, 0.22);
  },
  // La grande maison de terre : pilastres, pointes, et des bois qui sortent du mur.
  ronde: () => {
    const s = S().box(0, 0, 0, 1.02, 1.0, 0.86, W, Mat.Adobe).door(0, 0, 0.44, 0.2, 0.42, T);
    for (const x of [-0.49, -0.27, 0.27, 0.49]) s.frustum(x, 0, 0.43, 0.13, 1.22, 0.16, 0.08, 0.1, W, Mat.Daub).frustum(x, 1.22, 0.43, 0.09, 0.16, 0.1, 0.01, 0.01, W, Mat.Daub);
    for (const x of [-0.14, 0.14]) s.frustum(x, 0.5, 0.43, 0.08, 0.7, 0.1, 0.05, 0.06, W, Mat.Daub);
    s.band([-0.2, 0.84, 0.445], [0.2, 0.84, 0.445], 0.13, [0, 0, 0]);
    for (const y of [0.62, 0.8]) for (const x of [-0.38, 0.38]) s.pole([x, y, 0.4], [x, y, 0.56], 0.02);
    windows(s, 0.56, 0.435, [-0.38, 0, 0.38], 0.09, 0.14, T);
    for (const e of [-1, 1]) s.box(e * 0.48, 1.0, 0, 0.06, 0.12, 0.86, W, Mat.Daub);
    return s.box(0, 1.0, -0.4, 1.02, 0.12, 0.06, W, Mat.Daub).drum(-0.2, 1.0, -0.14, 0.2, 0.24, 12, W, Mat.Daub).cone(-0.2, 1.24, -0.14, 0.28, 0.32, 12, R, Mat.Thatch);
  },
  // Une cour, des arcades, et une tour qui attrape le vent.
  terrasse: () => {
    const s = S().box(0, 0, -0.24, 1.1, 0.72, 0.5, W, Mat.Adobe);
    for (const e of [-1, 1]) s.box(e * 0.42, 0, 0.18, 0.26, 0.56, 0.56, W, Mat.Adobe).box(e * 0.42, 0.55, 0.18, 0.3, 0.07, 0.6, W, Mat.Daub);
    s.box(0, 0, 0.44, 0.6, 0.38, 0.06, W, Mat.Daub).door(0, 0, 0.47, 0.17, 0.3, T).box(0, 0.71, -0.24, 1.14, 0.08, 0.54, W, Mat.Daub);
    for (const x of [-0.21, 0, 0.21]) s.box(x, 0.02, 0.012, 0.14, 0.26, 0.02, D, Mat.Plain).box(x, 0.4, 0.012, 0.13, 0.2, 0.02, B, Mat.Sticks);
    s.box(0, 0.01, 0.2, 0.26, 0.02, 0.2, T, Mat.Plain);
    s.box(0.32, 0.72, -0.28, 0.28, 0.76, 0.28, W, Mat.Adobe).box(0.32, 1.44, -0.28, 0.34, 0.06, 0.34, O, Mat.Daub);
    for (const x of [-0.08, 0, 0.08]) s.box(0.32 + x, 1.12, -0.136, 0.045, 0.28, 0.02, D, Mat.Plain).box(0.464, 1.12, -0.28 + x, 0.02, 0.28, 0.045, D, Mat.Plain);
    return s.band([-0.5, 0.52, 0.014], [0.5, 0.52, 0.014], 0.13, [0, 0, -0.3]).drum(-0.3, 0.76, -0.24, 0.2, 0.05, 12, O, Mat.Daub).dome(-0.3, 0.8, -0.24, 0.2, 0.2, 12, O, Mat.Daub, 4);
  },
  // Un portique, une grande salle, deux ailes basses, des lanternes.
  pilotis: () => {
    const s = S().box(0, 0, 0, 1.16, 0.16, 1.06, P, Mat.Stone);
    for (const e of [-1, 1]) s.add(swoop(S().box(0, 0.16, 0, 0.3, 0.3, 0.6, W, Mat.Planks), 0.46, 0.44, 0.76, 0.18, 0.5).move(e * 0.42, 0, 0.12));
    s.box(0, 0.16, -0.12, 0.56, 0.5, 0.66, W, Mat.Planks).door(0, 0.16, 0.21, 0.2, 0.34, T);
    for (const x of [-0.26, 0.26]) s.pole([x, 0.16, 0.4], [x, 0.66, 0.4], 0.035, T);
    s.add(swoop(S(), 0.66, 0.92, 1.12, 0.18, 0.66).move(0, 0, -0.04)).box(0, 0.82, -0.1, 0.46, 0.28, 0.54, W, Mat.Planks);
    windows(s, 0.88, 0.175, [-0.12, 0.12], 0.12, 0.15);
    s.add(S().gable(0, 1.08, 0, 0.78, 0.8, 0.38, R, Mat.Leaf, { lift: 0.2, flare: 0.2, end: [O, Mat.Motif0], endInset: 0.1 }).move(0, 0, -0.1));
    for (const x of [-0.42, 0.42]) s.dome(x, 0.3, 0.5, 0.05, 0.08, 7, T, Mat.Plain, 3);
    return s.box(0, 0, 0.58, 0.32, 0.08, 0.12, P, Mat.Stone);
  },
  // Une haute porte voûtée au milieu de la façade, deux coupoles vernies.
  feutre: () => {
    const s = S().box(0, 0, -0.06, 1.1, 0.7, 0.84, W, Mat.Adobe).box(0, 0, 0.34, 0.5, 1.04, 0.16, W, Mat.Adobe).box(0, 0, 0.425, 0.3, 0.6, 0.02, D, Mat.Plain).frustum(0, 0.6, 0.425, 0.3, 0.16, 0.02, 0.02, 0.02, D, Mat.Plain);
    s.band([-0.24, 0.84, 0.424], [0.24, 0.84, 0.424], 0.16, [0, 0, 0]);
    for (const e of [-1, 1]) s.band([e * 0.4 - 0.15, 0.46, 0.364], [e * 0.4 + 0.15, 0.46, 0.364], 0.15, [0, 0, 0]).box(e * 0.4, 0.08, 0.364, 0.16, 0.3, 0.02, D, Mat.Plain).drum(e * 0.32, 0.7, -0.12, 0.24, 0.12, 14, W, Mat.Daub).ringBand(e * 0.32, 0.71, -0.12, 0.246, 0.1, 14).lathe(e * 0.32, 0.82, -0.12, [[0.25, 0], [0.27, 0.1], [0.2, 0.28], [0.06, 0.4], [0, 0.46]], 14, T, Mat.Plain);
    return s.box(0, 1.03, 0.34, 0.54, 0.05, 0.2, O, Mat.Daub);
  },
  // Une maison-tour : échauguettes aux coins, toit très raide.
  tertre: () => {
    const s = S().frustum(0, 0, 0, 0.86, 1.14, 0.86, 0.8, 0.8, P, Mat.Stone).door(0, 0, 0.43, 0.2, 0.38, T);
    windows(windows(s, 0.5, 0.42, [-0.2, 0.2], 0.1, 0.18, O), 0.82, 0.41, [-0.2, 0, 0.2], 0.09, 0.15);
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.lathe(x * 0.38, 0.86, z * 0.38, [[0.02, 0], [0.13, 0.14], [0.13, 0.46]], 9, P, Mat.Stone).cone(x * 0.38, 1.32, z * 0.38, 0.17, 0.3, 9, R, Mat.Planks, 0.02);
    s.box(0, 1.12, 0, 0.84, 0.06, 0.84, P, Mat.Plain);
    s.gable(0, 1.18, 0, 0.7, 0.74, 0.46, R, Mat.Planks, { end: [P, Mat.Stone], thick: 0.05 }).box(0.2, 1.3, -0.2, 0.13, 0.4, 0.13, P, Mat.Stone);
    return s.banner(0, 1.6, 0.3, 0.2, 0.14, 0.12);
  },
};

/** Un toit pointu ou une plate-forme, au-dessus d'une tour. */
const towerTop = (s: Shape, t: Tradition, y: number, r: number): Shape => {
  const [tint, mat] = SOLID[t];
  if (t === 'longue' || t === 'ronde') return s.cone(0, y, 0, r * 1.25, r * 1.5, 10, R, TOP[t], 0.03);
  if (t === 'pilotis') return swoop(s.box(0, y, 0, r * 1.3, 0.2, r * 1.3, T, Mat.Planks), y + 0.18, r * 2.5, r * 2.5, 0.3, 0.12);
  return merlons(s, 0, y, 0, r * 2, r * 2, tint, mat, 0.14);
};
const muraille = (t: Tradition) => {
  const [tint, mat] = SOLID[t], s = S().frustum(0, 0, 0, 1.08, 1.0, 0.42, 1.08, 0.36, tint, mat);
  for (let k = 0; k < 4; k++) s.box(-0.4 + k * 0.27, 1.0, 0.15, 0.15, 0.17, 0.09, tint, mat);
  if (t === 'ronde') for (const x of [-0.36, 0, 0.36]) s.pole([x, 0.7, 0.1], [x, 0.7, 0.32], 0.028);
  if (t === 'feutre' || t === 'terrasse') s.band([-0.54, 0.76, 0.2], [0.54, 0.76, 0.2], 0.16, [0, 0.7, 0]);
  // Des contreforts arrondis, dans la terre des steppes ; des consoles de pierre, sous le parapet du nord.
  if (t === 'feutre') for (const x of [-0.27, 0.27]) s.lathe(x, 0, 0.12, [[0.14, 0], [0.09, 0.9], [0, 0.98]], 8, tint, mat);
  if (t === 'tertre') for (let k = 0; k < 5; k++) s.box(-0.43 + k * 0.215, 0.86, 0.22, 0.07, 0.12, 0.08, tint, Mat.Plain);
  // Le chemin de ronde, de bois, côté ville ; couvert là où il pleut beaucoup.
  s.box(0, 0.78, -0.26, 1.08, 0.04, 0.2, B, Mat.Planks);
  if (t === 'pilotis') s.box(0, 1.0, -0.05, 1.08, 0.2, 0.2, T, Mat.Planks).poly([[-0.55, 1.18, 0.28], [0.55, 1.18, 0.28], [0.55, 1.36, 0], [-0.55, 1.36, 0]], [0, 1, 0], R, Mat.Leaf).poly([[-0.55, 1.18, -0.28], [0.55, 1.18, -0.28], [0.55, 1.36, 0], [-0.55, 1.36, 0]], [0, 1, 0], R, Mat.Leaf);
  return s;
};
const tour = (t: Tradition) => {
  const [tint, mat] = SOLID[t], round = t === 'longue' || t === 'ronde';
  if (t === 'tertre') {
    // Carrée, en grosses pierres, sous un toit de planches très raide.
    const s = S().frustum(0, 0, 0.04, 0.94, 1.5, 0.88, 0.84, 0.8, tint, mat).box(0, 1.5, 0.04, 0.96, 0.08, 0.9, tint, Mat.Plain);
    for (const y of [0.55, 1.0]) s.box(0, y, 0.47, 0.07, 0.24, 0.03, D, Mat.Plain);
    return s.gable(0, 1.58, 0.04, 0.98, 0.94, 0.62, R, Mat.Planks, { end: [B, Mat.Planks], thick: 0.05 });
  }
  const s = round ? S().lathe(0, 0, 0.04, [[0.52, 0], [0.46, 0.3], [0.44, 1.42]], 12, tint, mat) : S().frustum(0, 0, 0.04, 1.0, 1.42, 0.92, 0.84, 0.8, tint, mat);
  for (const y of [0.55, 1.0]) s.box(0, y, round ? 0.49 : 0.47, 0.07, 0.24, 0.03, D, Mat.Plain);
  if (t === 'ronde') for (const y of [0.78, 1.24]) for (const x of [-0.26, 0.26]) s.pole([x, y, 0.3], [x, y, 0.58], 0.026);
  if (t === 'feutre') for (const y of [0.26, 0.8]) s.band([-0.4, y, 0.5], [0.4, y, 0.5], 0.12, [0, y, 0]);
  if (round) s.lathe(0, 1.42, 0, [[0.44, 0], [0.5, 0.06], [0.5, 0.2]], 12, tint, mat);
  return round ? towerTop(s, t, 1.6, 0.46) : towerTop(s, t, 1.42, 0.42);
};
const porte = (t: Tradition) => {
  const [tint, mat] = SOLID[t], s = S();
  for (const e of [-1, 1]) s.add(tour(t).move(e * 0.62, 0, 0, 0.72));
  s.box(0, 0.66, 0, 0.72, 0.42, 0.46, tint, mat);
  for (const e of [-1, 1]) s.box(e * 0.29, 0, 0, 0.14, 0.68, 0.46, tint, mat);
  // La herse à demi levée, et ses pointes.
  for (let k = 0; k < 5; k++) s.pole([-0.18 + k * 0.09, 0.44, 0.12], [-0.18 + k * 0.09, 0.7, 0.12], 0.014, D);
  s.pole([-0.22, 0.54, 0.12], [0.22, 0.54, 0.12], 0.014, D).box(0, 0.8, 0.235, 0.2, 0.18, 0.02, C, Mat.Felt);
  return merlons(s, 0, 1.08, 0, 0.7, 0.46, tint, mat, 0.12);
};
/** Contre les canons : bas, épais, de la terre tassée derrière un mur en pente. */
const glacis = (t: Tradition) => {
  const [tint, mat] = SOLID[t];
  return S().frustum(0, 0, 0.1, 1.1, 0.62, 0.9, 1.1, 0.5, tint, mat, [W, Mat.Turf]).box(0, 0.6, 0.3, 1.1, 0.07, 0.1, O, Mat.Plain);
};
const bastion = (t: Tradition) => {
  const [tint, mat] = SOLID[t], s = S(), y = 0.68, c: [number, number, number] = [0, 0.3, 0.2];
  const lo: [number, number][] = [[-0.95, -0.35], [-0.95, 0.35], [0, 1.25], [0.95, 0.35], [0.95, -0.35]], hi = lo.map(([x, z]): [number, number] => [x * 0.86, z * 0.86]);
  for (let k = 0; k < 5; k++) {
    const a = lo[k], b = lo[(k + 1) % 5], a2 = hi[k], b2 = hi[(k + 1) % 5];
    s.poly([[a[0], 0, a[1]], [b[0], 0, b[1]], [b2[0], y, b2[1]], [a2[0], y, a2[1]]], c, tint, mat);
    if (k < 4) s.pole([a2[0], y + 0.03, a2[1]], [b2[0], y + 0.03, b2[1]], 0.045, O);
  }
  s.poly([hi[0], hi[1], hi[3], hi[4]].map(([x, z]): [number, number, number] => [x, y, z]), c, G, Mat.Turf).poly([hi[1], hi[2], hi[3]].map(([x, z]): [number, number, number] => [x, y, z]), c, W, Mat.Turf);
  // Deux canons sur la plate-forme.
  for (const e of [-1, 1]) s.pole([e * 0.2, y + 0.12, 0.3], [e * 0.36, y + 0.16, 0.72], 0.06, D);
  return s;
};

/** Une demi-lune : un coin de terre et de pierre posé dans le fossé, devant le mur, pour que personne n'arrive en face. */
const ravelin = (t: Tradition) => {
  const [tint, mat] = SOLID[t], s = S(), y = 0.42, c: [number, number, number] = [0, 0.2, 0.1];
  const lo: [number, number][] = [[-0.85, -0.3], [0, 0.95], [0.85, -0.3]], hi = lo.map(([x, z]): [number, number] => [x * 0.8, z * 0.8]);
  for (let k = 0; k < 3; k++) {
    const a = lo[k], b = lo[(k + 1) % 3], a2 = hi[k], b2 = hi[(k + 1) % 3];
    s.poly([[a[0], 0, a[1]], [b[0], 0, b[1]], [b2[0], y, b2[1]], [a2[0], y, a2[1]]], c, tint, mat);
    if (k < 2) s.pole([a2[0], y + 0.03, a2[1]], [b2[0], y + 0.03, b2[1]], 0.045, O);
  }
  return s.poly(hi.map(([x, z]): [number, number, number] => [x, y, z]), c, G, Mat.Turf);
};
/** Un pan de fossé plein d'eau, avec son bord de pierre et le chemin couvert derrière. */
const douve = () => S().box(0, 0, 0, 1.24, 0.16, 1, E, Mat.Plain).box(0, 0, 0.52, 1.24, 0.2, 0.07, O, Mat.Stone).frustum(0, 0, 0.74, 1.24, 0.22, 0.4, 1.24, 0.12, G, Mat.Turf);

/** Le héros d'un chant, en marbre, sur son socle : une jambe pliée, un bras levé (voir society/patrons.ts). */
const statue = () => {
  const s = S().box(0, 0, 0, 0.86, 0.12, 0.86, P, Mat.Stone).box(0, 0.12, 0, 0.6, 0.62, 0.6, P, Mat.Stone).box(0, 0.74, 0, 0.72, 0.08, 0.72, O, Mat.Stone);
  s.pole([-0.09, 0.82, 0], [-0.07, 1.3, 0], 0.07, O).pole([0.12, 0.82, 0.1], [0.11, 1.08, 0.1], 0.06, O).pole([0.11, 1.08, 0.1], [0.06, 1.3, 0], 0.07, O);
  s.frustum(0, 1.27, 0, 0.27, 0.2, 0.17, 0.2, 0.14, O, Mat.Stone).frustum(0, 1.46, 0, 0.21, 0.26, 0.15, 0.32, 0.17, O, Mat.Stone);
  s.pole([0.16, 1.68, 0], [0.34, 1.86, 0.04], 0.045, O).pole([0.34, 1.86, 0.04], [0.3, 2.12, 0.06], 0.04, O).pole([-0.16, 1.68, 0], [-0.25, 1.44, 0.03], 0.045, O).pole([-0.25, 1.44, 0.03], [-0.16, 1.28, 0.1], 0.04, O);
  // Un drapé qui tombe derrière, et une branche de laurier.
  s.poly([[-0.16, 1.7, -0.09], [0.16, 1.7, -0.09], [0.22, 0.84, -0.16], [-0.2, 0.84, -0.16]], [0, 1.2, 0.2], O, Mat.Stone);
  return s.drum(0, 1.7, 0, 0.05, 0.08, 8, O, Mat.Stone).dome(0, 1.82, 0, 0.09, 0.12, 8, O, Mat.Stone, 3).dome(0, 1.79, 0, 0.085, 0.001, 8, O, Mat.Stone, 2).pole([0.3, 2.1, 0.06], [0.36, 2.22, 0.06], 0.02, T);
};

/** La fontaine de la place, là où brûlait le feu du village : deux vasques, et autant de pans que le pays aime en compter. */
const SIDES: Record<Tradition, number> = { ronde: 16, longue: 8, terrasse: 4, pilotis: 6, feutre: 10, tertre: 12 };
const fontaine = (t: Tradition) => {
  const n = SIDES[t], s = S().lathe(0, 0, 0, [[1.25, 0], [1.25, 0.03], [0, 0.03]], n, O, Mat.Slab);
  s.lathe(0, 0.03, 0, [[0.86, 0], [0.86, 0.05], [0.78, 0.08], [0.78, 0.24], [0.84, 0.28], [0.74, 0.3], [0.72, 0.2]], n, P, Mat.Stone).lathe(0, 0.2, 0, [[0.74, 0], [0, 0.001]], n, Tint.Water, Mat.Plain);
  s.lathe(0, 0.2, 0, [[0.16, 0], [0.1, 0.1], [0.09, 0.4], [0.14, 0.46], [0.36, 0.56], [0.38, 0.62], [0.32, 0.6]], n, P, Mat.Stone).lathe(0, 0.78, 0, [[0.33, 0], [0, 0.001]], n, Tint.Water, Mat.Plain);
  return s.lathe(0, 0.78, 0, [[0.07, 0], [0.05, 0.2], [0.09, 0.26], [0.05, 0.36], [0, 0.42]], n, O, Mat.Stone);
};

const GRANGE: Record<Tradition, () => Shape> = {
  longue: () => {
    // Un toit immense posé sur deux rangs de poteaux, un porche assez haut pour une charrette pleine.
    const s = S().box(0, 0, 0, 0.92, 0.34, 1.5, P, Mat.Stone).gable(0, 0.34, 0, 1.12, 1.62, 0.86, R, Mat.Thatch, { end: [B, Mat.Planks], endInset: 0.08 }).turn();
    s.box(0, 0, 0.5, 0.46, 0.56, 0.24, P, Mat.Stone).box(0, 0, 0.625, 0.32, 0.46, 0.02, D, Mat.Plain).gable(0, 0.56, 0.4, 0.62, 0.62, 0.36, R, Mat.Thatch, { end: [B, Mat.Planks] });
    for (const x of [-0.6, -0.36, 0.36, 0.6]) s.frustum(x, 0, 0.5, 0.1, 0.36, 0.12, 0.08, 0.02, P, Mat.Stone);
    return s;
  },
  tertre: () => {
    const s = S().box(0, 0, 0, 0.9, 0.4, 1.46, P, Mat.Stone).gable(0, 0.4, 0, 1.12, 1.56, 0.6, R, Mat.Turf, { end: [P, Mat.Stone], thick: 0.09, endInset: 0.08 }).turn();
    s.box(0, 0, 0.455, 0.36, 0.42, 0.02, D, Mat.Plain);
    for (const x of [-0.5, 0.5]) for (const y of [0.12]) s.box(x, y, 0.452, 0.05, 0.18, 0.02, D, Mat.Plain);
    return s.poly([[-0.2, 0, 0.86], [0.2, 0, 0.86], [0.2, 0.1, 0.46], [-0.2, 0.1, 0.46]], [0, -1, 0], P, Mat.Stone);
  },
  ronde: () => {
    const s = S();
    for (const [x, z, k] of [[-0.5, -0.1, 1], [0, -0.3, 1.15], [0.5, -0.08, 1], [-0.24, 0.32, 0.8], [0.28, 0.34, 0.8]]) {
      for (const e of [-1, 1]) for (const f of [-1, 1]) s.box(x + e * 0.13 * k, 0, z + f * 0.13 * k, 0.08, 0.16, 0.08, P, Mat.Stone);
      s.lathe(x, 0.14, z, [[0.2 * k, 0], [0.27 * k, 0.26 * k], [0.24 * k, 0.6 * k], [0.18 * k, 0.72 * k]], 12, W, Mat.Daub).ringBand(x, 0.14 + 0.26 * k, z, 0.276 * k, 0.17, 12).cone(x, 0.14 + 0.72 * k, z, 0.34 * k, 0.36 * k, 12, R, Mat.Thatch);
    }
    return s.ladder([0, 0, 0.12], [0, 0.8, -0.06]);
  },
  terrasse: () => {
    // Des cellules voûtées empilées comme les alvéoles d'une ruche, une par famille.
    const s = S().box(0, 0, -0.14, 1.5, 0.94, 0.52, W, Mat.Adobe);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) {
      const x = -0.62 + k * 0.25, y = 0.03 + r * 0.31;
      s.box(x, y, 0.125, 0.13, 0.17, 0.02, D, Mat.Plain).lathe(x, y + 0.15, 0.12, [[0.1, 0], [0.075, 0.05], [0, 0.08]], 8, O, Mat.Daub);
    }
    for (let k = 0; k < 6; k++) s.dome(-0.62 + k * 0.25, 0.92, -0.14, 0.13, 0.13, 8, W, Mat.Daub, 3);
    for (const x of [-0.36, 0.14]) s.pole([x, 0.62, 0.1], [x + 0.02, 0.62, 0.26], 0.018);
    return s.poly([[-0.86, 0, 0.4], [-0.86, 0, 0.16], [-0.3, 0.32, 0.16], [-0.3, 0.32, 0.4]], [0, -1, 0], W, Mat.Daub).ladder([0.4, 0, 0.4], [0.4, 0.62, 0.15]);
  },
  pilotis: () => {
    const s = S();
    for (let i = 0; i < 6; i++) for (const z of [-0.3, 0.3]) s.pole([-0.62 + i * 0.25, 0, z], [-0.62 + i * 0.25, 0.34, z], 0.04).lathe(-0.62 + i * 0.25, 0.27, z, [[0.09, 0], [0.09, 0.03], [0, 0.03]], 7, P, Mat.Plain);
    s.box(0, 0.34, 0, 1.44, 0.05, 0.8, B, Mat.Planks).box(0, 0.39, 0, 1.3, 0.46, 0.62, B, Mat.Logs);
    for (const x of [-0.42, 0, 0.42]) s.door(x, 0.4, 0.31, 0.15, 0.3, T);
    s.add(S().gable(0, 0.84, 0, 1.0, 1.52, 0.52, R, Mat.Leaf, { lift: 0.14, flare: 0.22, end: [W, Mat.Motif0], endInset: 0.12 }).turn());
    return s.ladder([0, 0, 0.66], [0, 0.36, 0.42], 0.18);
  },
  feutre: () => {
    // Un silo de brique à coupole, frais même en été, et deux plus petits.
    const s = S();
    for (const [x, z, k] of [[-0.18, -0.12, 1.2], [0.5, 0.08, 0.8], [0.12, 0.42, 0.62]]) {
      let y = 0;
      for (const r of [0.44, 0.38, 0.31, 0.23, 0.14]) s.lathe(x, y, z, [[r * k, 0], [(r - 0.03) * k, 0.15 * k], [(r - 0.07) * k, 0.15 * k]], 14, W, Mat.Adobe), (y += 0.15 * k);
      s.dome(x, y, z, 0.08 * k, 0.1 * k, 8, O, Mat.Daub, 3).box(x, 0, z + 0.43 * k, 0.16 * k, 0.26 * k, 0.08, D, Mat.Plain);
    }
    return s.box(-0.72, 0, 0.36, 0.1, 0.2, 0.5, W, Mat.Adobe);
  },
};

const LOGIS: Record<Tradition, () => Shape> = {
  longue: () => {
    // La grande salle de pierre, ses contreforts, une tour carrée au bout.
    const s = S().box(0, 0, 0, 0.56, 0.62, 1.04, P, Mat.Stone).gable(0, 0.62, 0, 0.7, 1.12, 0.5, R, Mat.Planks, { end: [P, Mat.Stone] }).turn();
    for (const x of [-0.42, -0.16, 0.1, 0.36]) s.frustum(x, 0, 0.32, 0.07, 0.56, 0.12, 0.06, 0.03, P, Mat.Stone);
    windows(s, 0.24, 0.285, [-0.29, 0.23], 0.12, 0.3, O).door(-0.03, 0, 0.28, 0.15, 0.32, T);
    s.box(-0.62, 0, 0, 0.36, 1.06, 0.4, P, Mat.Stone);
    windows(s, 0.7, 0.205, [-0.62], 0.1, 0.18, O);
    merlons(s, -0.62, 1.06, 0, 0.38, 0.42, P, Mat.Stone, 0.08);
    return s.banner(-0.62, 1.06, 0, 0.46, 0.2, 0.18).box(0.42, 0.9, -0.1, 0.1, 0.34, 0.1, P, Mat.Stone);
  },
  tertre: () => {
    const s = S().box(0, 0, 0, 0.6, 0.56, 1.1, P, Mat.Stone).gable(0, 0.56, 0, 0.78, 1.16, 0.44, R, Mat.Planks, { end: [P, Mat.Stone] }).turn();
    windows(s, 0.22, 0.305, [-0.3, 0.3], 0.12, 0.24, O).door(0, 0, 0.3, 0.17, 0.34, T);
    for (const e of [-1, 1]) s.drum(e * 0.56, 0, 0.14, 0.2, 0.86, 10, P, Mat.Stone).cone(e * 0.56, 0.86, 0.14, 0.26, 0.46, 10, R, Mat.Planks, 0.03);
    return s.banner(-0.56, 1.28, 0.14, 0.24, 0.16, 0.14).banner(0.56, 1.28, 0.14, 0.24, 0.16, 0.14);
  },
  ronde: () => {
    const s = S();
    for (const [x, z, r, h] of [[0, -0.14, 0.32, 0.86], [-0.52, 0.02, 0.2, 0.62], [0.52, 0.02, 0.2, 0.62]]) s.lathe(x, 0, z, [[r, 0], [r * 0.94, h]], 14, W, Mat.Daub).ringBand(x, h * 0.58, z, r * 0.98, 0.17, 14).cone(x, h, z, r * 1.32, r * 1.7, 14, R, Mat.Thatch).pole([x, h + r * 1.6, z], [x, h + r * 1.6 + 0.2, z], 0.018, O);
    for (const e of [-1, 1]) s.box(e * 0.3, 0, 0.4, 0.44, 0.3, 0.07, W, Mat.Daub).band([e * 0.3 - 0.2, 0.1, 0.44], [e * 0.3 + 0.2, 0.1, 0.44], 0.14, [0, 0, 0]);
    return s.door(0, 0, 0.18, 0.18, 0.4, T).banner(-0.1, 0.3, 0.42, 0.46).banner(0.1, 0.3, 0.42, 0.46);
  },
  terrasse: () => {
    const s = S().box(0, 0, -0.12, 1.24, 0.6, 0.6, W, Mat.Adobe).box(0, 0.6, -0.16, 0.72, 0.3, 0.46, W, Mat.Adobe);
    for (let k = 0; k < 5; k++) s.box(-0.44 + k * 0.22, 0.04, 0.185, 0.13, 0.32, 0.02, D, Mat.Plain).pole([-0.55 + k * 0.22, 0, 0.3], [-0.55 + k * 0.22, 0.42, 0.3], 0.025, O);
    s.pole([0.55, 0, 0.3], [0.55, 0.42, 0.3], 0.025, O).box(0, 0.42, 0.26, 1.2, 0.06, 0.18, B, Mat.Planks).band([-0.6, 0.44, 0.355], [0.6, 0.44, 0.355], 0.12, [0, 0, 0]);
    merlons(merlons(s, 0, 0.6, -0.12, 1.24, 0.6, W, Mat.Daub, 0.1), 0, 0.9, -0.16, 0.72, 0.46, W, Mat.Daub, 0.09);
    windows(s, 0.66, 0.075, [-0.2, 0, 0.2], 0.1, 0.16, T).drum(0, 0.9, -0.16, 0.2, 0.08, 12, O, Mat.Daub).dome(0, 0.98, -0.16, 0.21, 0.26, 12, T, Mat.Plain);
    return s.banner(-0.52, 0.6, 0.1, 0.6).banner(0.44, 0.6, 0.1, 0.6);
  },
  pilotis: () => {
    const s = S().box(0, 0, 0, 1.3, 0.2, 0.96, P, Mat.Stone).box(0, 0.2, 0, 0.96, 0.32, 0.6, O, Mat.Planks);
    for (let k = 0; k < 6; k++) for (const z of [-0.38, 0.38]) s.pole([-0.55 + k * 0.22, 0.2, z], [-0.55 + k * 0.22, 0.54, z], 0.028, T);
    swoop(s, 0.52, 1.44, 1.08, 0.2, 0.66).box(0, 0.7, 0, 0.72, 0.24, 0.44, O, Mat.Planks);
    s.add(S().gable(0, 0.94, 0, 0.8, 1.02, 0.36, R, Mat.Leaf, { lift: 0.2, flare: 0.2, end: [O, Mat.Motif0], endInset: 0.12 }).turn());
    s.door(0, 0.2, 0.3, 0.2, 0.26, T);
    for (let k = 0; k < 4; k++) s.box(0, 0, 0.66 - k * 0.05, 0.34, 0.05 * (k + 1), 0.06, P, Mat.Stone);
    return s.banner(-0.6, 0.2, 0.44, 0.6).banner(0.5, 0.2, 0.44, 0.6);
  },
  feutre: () => {
    const s = S().box(0, 0, -0.1, 1.3, 0.54, 0.66, W, Mat.Adobe).box(0, 0, 0.24, 0.52, 0.94, 0.16, W, Mat.Adobe).box(0, 0, 0.325, 0.32, 0.54, 0.02, D, Mat.Plain).frustum(0, 0.54, 0.325, 0.32, 0.16, 0.02, 0.02, 0.02, D, Mat.Plain).band([-0.25, 0.76, 0.324], [0.25, 0.76, 0.324], 0.15, [0, 0, 0]);
    for (const e of [-1, 1]) {
      s.lathe(e * 0.68, 0, 0.18, [[0.12, 0], [0.09, 1.0], [0.12, 1.04], [0.12, 1.1]], 10, W, Mat.Daub).ringBand(e * 0.68, 0.7, 0.18, 0.102, 0.18, 10).dome(e * 0.68, 1.1, 0.18, 0.1, 0.14, 8, T, Mat.Plain, 3);
      for (const x of [0.36, 0.54]) s.box(e * x, 0.08, 0.235, 0.11, 0.28, 0.02, D, Mat.Plain);
    }
    s.drum(0, 0.54, -0.14, 0.28, 0.2, 16, W, Mat.Daub).ringBand(0, 0.58, -0.14, 0.286, 0.13, 16);
    return s.lathe(0, 0.74, -0.14, [[0.29, 0], [0.33, 0.12], [0.27, 0.34], [0.1, 0.54], [0, 0.62]], 16, T, Mat.Plain).pole([0, 1.34, -0.14], [0, 1.5, -0.14], 0.014, O);
  },
};

export const TOWN: Record<TownKind, (t: Tradition) => Shape> = { etage: (t) => ETAGE[t](), hotel: (t) => HOTEL[t](), muraille, tour, porte, glacis, bastion, ravelin, douve, grange: (t) => GRANGE[t](), logis: (t) => LOGIS[t](), statue, fontaine };

/** Une tour de temps en temps le long du mur (`k` : rang du pan, de la porte vers le fond, deux par deux). */
export const isTower = (k: number) => k % 12 === 4 || k % 12 === 5;

/** Les logements refaits depuis les Lumières (voir flatsOf dans modern/state.ts). */
type Stock = Record<'fronts' | 'rows' | 'flats' | 'towers' | 'glass' | 'gardens', number>;
/** La part des maisons d'un village refaites à l'âge de sa ville. */
const RURAL = [0.2, 0.45, 0.62, 0.76, 0.84, 0.88];
/** Quelle maison est-ce ? On refait d'abord celles du centre, et jamais une maison ne redevient ce qu'elle était. */
export function homeKind(t: { id: number; village: boolean; better: { solid: number; storeys: number; mansions: number }; modern?: Stock & { lent: number } }, n: number): 'village' | 'cite' | 'etage' | 'hotel' | 'camp' | 'cottage' | 'pavillon' | ModernHome {
  if (!t.village) return 'camp';
  const b = t.better, m = t.modern, key = n - Math.floor(hash(t.id * 17 + n, 71) * Math.min(n, 9));
  const all = m ? m.fronts + m.rows + m.flats + m.towers + m.glass + m.gardens : 0;
  if (m && all) {
    // La vieille ville reste au milieu : on refait autour. Une rangée devient un immeuble, un immeuble devient une tour, et jamais l'inverse.
    const old = 9 + (t.id % 5), k = key - old;
    if (k >= 0 && k < all) {
      let r = hash(t.id * 31 + n, 97) * all;
      for (const [kind, many] of [['jardin', m.gardens], ['verre', m.glass], ['residence', m.towers], ['immeuble', m.flats], ['rangee', m.rows]] as const) if ((r -= many) < 0) return kind;
      return 'facade';
    }
  }
  // Au village, pas d'immeubles : des maisons basses avec un potager, puis des pavillons et leur allée.
  if (m && m.lent >= 11 && hash(t.id * 31 + n, 99) < RURAL[Math.min(m.lent, 16) - 11]) return hash(t.id * 13 + n, 98) < 0.3 * (m.lent - 13) ? 'pavillon' : 'cottage';
  if (n % 5 === t.id % 5 && Math.floor(n / 5) < b.mansions) return 'hotel';
  return key < b.storeys ? 'etage' : key < b.solid ? 'cite' : 'village';
}
