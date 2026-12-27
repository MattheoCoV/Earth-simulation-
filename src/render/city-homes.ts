import type { Tradition } from '../society/culture';
import { hash } from '../core/hash';
import { arch, awning, barrel, body, bush, chimney, cupola, entry, fence, hip, jar, kit, lean, log, pane, parapet, pinnacle, rail, raised, roof, sack, shutters, spurs, steps, teeth, crow, crate } from './city-parts';
import { Mat, Tint } from './materials';
import { B, C, D, E, F, G, H, K, L, O, P, R, S, T, W, Y, type Shape, type V3 } from './shape';

/**
 * Les maisons, les sanctuaires et les palais des villes renouvelées, pays par pays (voir city-shapes.ts pour ceux des pilotis et pour tout le reste).
 *
 * Trois âges pour une maison : `hutte`, `abri` et `enclos` au village ; `petite`, `jumelle`, `galerie`, `equerre` et `etagee` dans une cité ;
 * `haute` et `cour` quand la ville est riche. Toutes tiennent dans le même carré : on peut changer l'une pour l'autre sans refaire la rue.
 */
export type HomeKind = 'hutte' | 'abri' | 'enclos' | 'petite' | 'jumelle' | 'galerie' | 'equerre' | 'etagee' | 'haute' | 'cour' | 'comptoir' | 'tourelle';
type Homes = Record<Exclude<HomeKind, 'comptoir' | 'tourelle'>, () => Shape>;

/** Un mur bas autour d'une cour, d'un point à l'autre. */
const lowWall = (s: Shape, pts: [number, number][], h = 0.16, tint: Tint = W, mat: Mat = Mat.Daub, thick = 0.05) => {
  for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k], l = Math.hypot(bx - ax, bz - az) || 1, nx = ((bz - az) / l) * thick * 0.5, nz = (-(bx - ax) / l) * thick * 0.5, c: V3 = [(ax + bx) / 2, h / 2, (az + bz) / 2];
    s.poly([[ax + nx, 0, az + nz], [bx + nx, 0, bz + nz], [bx + nx, h, bz + nz], [ax + nx, h, az + nz]], c, tint, mat).poly([[ax - nx, 0, az - nz], [bx - nx, 0, bz - nz], [bx - nx, h, bz - nz], [ax - nx, h, az - nz]], c, tint, mat);
    s.poly([[ax + nx, h, az + nz], [bx + nx, h, bz + nz], [bx - nx, h, bz - nz], [ax - nx, h, az - nz]], c, tint, mat).poly([[bx + nx, 0, bz + nz], [bx - nx, 0, bz - nz], [bx - nx, h, bz - nz], [bx + nx, h, bz + nz]], c, tint, mat);
    if (k === 1) s.poly([[ax + nx, 0, az + nz], [ax - nx, 0, az - nz], [ax - nx, h, az - nz], [ax + nx, h, az + nz]], c, tint, mat);
  }
  return s;
};
/** Quelques bûches contre un mur. */
const logs = (s: Shape, x: number, z: number, n = 3, r = 0.04) => {
  for (let k = 0; k < n; k++) log(s, x + (k % 3) * r * 2 + (k > 2 ? r : 0), r + (k > 2 ? r * 1.7 : 0), z - 0.14, z + 0.14, r, k % 2 ? W : B);
  return s;
};

// --- Terre et chaume : cases rondes, puis maisons à pilastres ---

const hut = (s: Shape, x: number, z: number, r: number, h: number, top: number, band = true, door = true) => {
  s.lathe(x, 0, z, [[r * 1.04, 0], [r, h * 0.3], [r * 0.95, h]], 12, W, Mat.Daub);
  if (band) s.ringBand(x, h * 0.42, z, r * 0.995, h * 0.34, 12);
  s.lathe(x, h - 0.05, z, [[r * 1.2, -0.03], [r * 1.32, 0.02], [r * 0.72, top * 0.56], [r * 0.2, top * 0.94], [0.02, top]], 12, R, Mat.Thatch).lathe(x, h - 0.05 + top * 0.86, z, [[r * 0.33, 0], [r * 0.24, 0.045], [0.02, 0.12]], 8, B, Mat.Sticks).pole([x, h + top, z], [x, h + top + 0.08, z], 0.014, T);
  if (door) s.box(x, 0, z + r * 0.97, 0.21, h * 0.86, 0.07, O, Mat.Daub).box(x, 0, z + r * 0.97 + 0.02, 0.14, h * 0.76, 0.06, D, Mat.Plain).box(x - 0.045, 0, z + r * 0.97 + 0.04, 0.055, h * 0.74, 0.045, C, Mat.Planks);
  return s;
};
/** Un petit grenier de famille, sur ses pierres. */
const pot = (s: Shape, x: number, z: number, k = 1) => {
  for (const a of [0.5, 2.6, 4.7]) s.box(x + Math.sin(a) * 0.08 * k, 0, z + Math.cos(a) * 0.08 * k, 0.05, 0.09, 0.05, P, Mat.Stone);
  return s.lathe(x, 0.08, z, [[0.09 * k, 0], [0.14 * k, 0.12 * k], [0.12 * k, 0.28 * k]], 9, W, Mat.Daub).cone(x, 0.08 + 0.27 * k, z, 0.17 * k, 0.17 * k, 9, R, Mat.Thatch, 0.02);
};
/** Une maison de terre à toit plat, ses pilastres et ses pointes. */
const mud = (s: Shape, x: number, y: number, z: number, w: number, h: number, d: number) => body(s, x, y, z, w, h, d).add(roof(x, y + h, z, w + 0.1, d + 0.1, 0.3, { solid: true }));

const ronde: Homes = {
  hutte: () => sack(logs(hut(S(), 0, -0.06, 0.38, 0.36, 0.62), 0.36, 0.3), -0.34, 0.4, 0.07),
  abri: () => jar(jar(lowWall(hut(hut(S(), -0.18, -0.14, 0.27, 0.34, 0.46), 0.26, 0.1, 0.2, 0.28, 0.36, false), [[0.02, -0.02], [0.12, 0.02]], 0.2), -0.36, 0.34, 0.07), -0.22, 0.4, 0.055),
  enclos: () => fence(pot(hut(S(), -0.12, -0.14, 0.3, 0.36, 0.5), 0.32, -0.16, 1.1), [[-0.44, 0.18], [-0.42, 0.42], [-0.2, 0.5]], 0.2).add(fence(S(), [[0.1, 0.5], [0.32, 0.46], [0.46, 0.3], [0.48, 0.04]], 0.2)),
  petite: () => {
    const s = hut(S(), -0.04, -0.12, 0.34, 0.56, 0.5);
    lowWall(lowWall(s, [[-0.4, -0.04], [-0.46, 0.22], [-0.38, 0.44], [-0.14, 0.5]]), [[0.14, 0.5], [0.36, 0.42], [0.46, 0.2], [0.36, -0.06]]);
    pinnacle(pinnacle(s, -0.14, 0.14, 0.5, 0.09, 0.13), 0.14, 0.14, 0.5, 0.09, 0.13);
    return jar(jar(bush(s, -0.32, 0.26, 0.06), 0.28, 0.28, 0.055), 0.34, 0.14, 0.045);
  },
  jumelle: () => {
    const s = hut(hut(S(), -0.2, -0.14, 0.28, 0.54, 0.44), 0.29, -0.04, 0.2, 0.42, 0.36, false);
    s.box(0.06, 0, 0.12, 0.22, 0.34, 0.07, W, Mat.Daub);
    pinnacle(pinnacle(s, -0.03, 0.34, 0.12, 0.08, 0.12), 0.15, 0.34, 0.12, 0.08, 0.12);
    lowWall(s, [[0.46, 0.1], [0.44, 0.34], [0.2, 0.44]], 0.15);
    return sack(jar(jar(s, -0.36, 0.3, 0.06), -0.24, 0.36, 0.045), 0.28, 0.3, 0.06);
  },
  galerie: () => {
    const s = mud(S(), 0, 0, -0.16, 0.9, 0.52, 0.5);
    pane(pane(entry(s, 0, 0, 0.09, 0.17, 0.32), -0.28, 0.2, 0.09, 0.11, 0.14), 0.28, 0.2, 0.09, 0.11, 0.14);
    lean(s, 0, 0.08, 0.46, 0.47, 0.36, 0.94);
    for (const x of [-0.14, 0.14]) s.box(x, 0, 0.41, 0.04, 0.34, 0.04, B, Mat.Plain);
    return jar(jar(s, -0.3, 0.28, 0.055), 0.32, 0.26, 0.06);
  },
  equerre: () => {
    const s = mud(mud(S(), -0.23, 0, -0.04, 0.46, 0.56, 0.78), 0.24, 0, -0.24, 0.42, 0.38, 0.36);
    pane(entry(s, -0.23, 0, 0.35, 0.16, 0.32), 0.24, 0.16, -0.06, 0.1, 0.13);
    lowWall(s, [[0.02, 0.46], [0.44, 0.44], [0.47, 0.0]], 0.17);
    return bush(pot(s, 0.3, 0.22, 0.86), 0.12, 0.28, 0.06);
  },
  etagee: () => {
    const s = mud(mud(S(), 0, 0, 0, 0.86, 0.5, 0.78), -0.06, 0.5, -0.1, 0.62, 0.4, 0.5);
    pane(pane(entry(s, 0, 0, 0.39, 0.18, 0.34), -0.27, 0.2, 0.385, 0.1, 0.14), 0.27, 0.2, 0.385, 0.1, 0.14);
    pane(pane(s, -0.2, 0.64, 0.145, 0.1, 0.14), 0.08, 0.64, 0.145, 0.1, 0.14);
    spurs(s, 0, 0.42, 0.37, 0.7, 5, 0.1);
    s.ladder([0.36, 0.5, 0.2], [0.27, 0.94, 0.04], 0.1);
    return awning(jar(s, 0.34, 0.6, 0.05, 0.02), -0.27, 0.48, 0.34, 0.2, 0.32, C, 4);
  },
  haute: () => {
    const s = S().box(0, 0, 0, 0.94, 0.05, 0.9, P, Mat.Stone);
    mud(mud(s, 0, 0.05, 0, 0.86, 0.94, 0.78), -0.1, 0.99, -0.12, 0.46, 0.26, 0.4);
    for (const x of [-0.27, 0.27]) arch(s, x, 0.05, 0.395, 0.15, 0.32, O);
    entry(s, 0, 0.05, 0.395, 0.17, 0.32, C, O);
    for (const y of [0.46, 0.7]) for (const x of [-0.27, 0, 0.27]) pane(s, x, y, 0.385, 0.1, 0.14);
    s.band([-0.4, 0.38, 0.394], [0.4, 0.38, 0.394], 0.07, [0, 0, 0]);
    spurs(spurs(s, 0, 0.64, 0.37, 0.76, 5, 0.1), 0, 0.9, 0.37, 0.76, 5, 0.1);
    return s;
  },
  cour: () => {
    const s = mud(S(), 0, 0, -0.24, 0.96, 0.74, 0.42);
    for (const e of [-1, 1]) hut(s, e * 0.36, 0.26, 0.15, 0.52, 0.34, true, false);
    s.box(0, 0, 0.36, 0.5, 0.26, 0.06, W, Mat.Daub).box(0, 0, 0.36, 0.26, 0.42, 0.1, W, Mat.Daub).box(0, 0, 0.405, 0.14, 0.32, 0.03, D, Mat.Plain).box(-0.04, 0, 0.42, 0.06, 0.32, 0.02, C, Mat.Planks);
    for (const x of [-0.1, 0, 0.1]) pinnacle(s, x, 0.42, 0.36, 0.08, 0.16);
    for (const x of [-0.3, 0, 0.3]) pane(s, x, 0.4, -0.035, 0.1, 0.15);
    entry(s, 0, 0, -0.035, 0.16, 0.3);
    return bush(bush(s, -0.12, 0.14, 0.06), 0.14, 0.1, 0.07);
  },
};

// --- Bois et torchis : longues maisons, puis pans de bois à étages ---

const longue: Homes = {
  hutte: () => {
    const s = S().box(0, 0, 0, 0.66, 0.05, 0.96, P, Mat.Stone);
    body(s, 0, 0.05, 0, 0.6, 0.25, 0.9).add(roof(0, 0.28, 0, 0.88, 1.08, 0.42));
    entry(s, 0, 0.05, 0.45, 0.16, 0.24, C);
    return jar(logs(s, 0.34, 0.12, 5), -0.36, 0.36, 0.055);
  },
  abri: () => {
    const s = body(S(), -0.1, 0, -0.06, 0.52, 0.26, 0.7).add(roof(-0.1, 0.25, -0.06, 0.74, 0.86, 0.38));
    entry(s, -0.1, 0, 0.29, 0.15, 0.24, C);
    // Un bûcher sous un pan de chaume.
    s.poly([[0.18, 0.36, -0.36], [0.18, 0.36, 0.24], [0.5, 0.2, 0.24], [0.5, 0.2, -0.36]], [0.3, 0, 0], R, Mat.Thatch);
    for (const z of [-0.32, 0.2]) s.box(0.46, 0, z, 0.04, 0.2, 0.04, B, Mat.Plain);
    return sack(logs(logs(s, 0.28, 0.02, 3), 0.28, -0.24, 3), -0.38, 0.38, 0.06);
  },
  enclos: () => {
    const s = body(S(), -0.18, 0, -0.06, 0.5, 0.28, 0.84).add(roof(-0.18, 0.27, -0.06, 0.74, 1, 0.4));
    entry(s, -0.18, 0, 0.36, 0.15, 0.25, C);
    fence(s, [[0.12, 0.44], [0.3, 0.46], [0.47, 0.4], [0.5, 0.1], [0.48, -0.2], [0.4, -0.4], [0.2, -0.42]], 0.18);
    // Une meule de foin.
    s.lathe(0.32, 0, -0.18, [[0.12, 0], [0.13, 0.12], [0.02, 0.32]], 8, Y, Mat.Thatch);
    for (const [x, z] of [[0.24, 0.24], [0.36, 0.26], [0.26, 0.12], [0.38, 0.12]]) bush(s, x, z, 0.045);
    return s;
  },
  petite: () => {
    const s = S().box(0, 0, -0.04, 0.68, 0.08, 0.84, P, Mat.Stone);
    body(s, 0, 0.08, -0.04, 0.62, 0.4, 0.78).add(roof(0, 0.47, -0.04, 0.82, 0.98, 0.34));
    pane(entry(s, -0.14, 0.08, 0.35, 0.16, 0.28), 0.16, 0.2, 0.35, 0.11, 0.14);
    chimney(s, 0.24, -0.24, 0.16, 1.06);
    s.box(0, 0.62, 0.41, 0.09, 0.11, 0.03, D, Mat.Plain);
    return logs(bush(bush(s, 0.2, 0.44, 0.055), 0.3, 0.42, 0.045), -0.44, -0.1, 3);
  },
  jumelle: () => {
    const s = S().box(0, 0, -0.08, 0.94, 0.07, 0.8, P, Mat.Stone);
    for (const [x, z, h, d] of [[-0.24, -0.05, 0.44, 0.78], [0.24, -0.13, 0.34, 0.62]] as const) body(s, x, 0.07, z, 0.43, h, d).add(roof(x, 0.06 + h, z, 0.55, d + 0.14, 0.28, { horn: 0.07 }));
    pane(entry(s, -0.32, 0.07, 0.34, 0.14, 0.27), -0.14, 0.2, 0.34, 0.09, 0.13);
    pane(entry(s, 0.3, 0.07, 0.18, 0.13, 0.25, W), 0.15, 0.2, 0.18, 0.08, 0.12);
    fence(s, [[0.06, 0.42], [0.24, 0.45], [0.46, 0.42], [0.48, 0.22]], 0.14);
    for (const [x, z] of [[0.14, 0.32], [0.24, 0.35], [0.4, 0.32]]) bush(s, x, z, 0.045);
    return chimney(s, 0, -0.3, 0.16, 1.0);
  },
  galerie: () => {
    const s = S().box(0, 0, -0.12, 0.96, 0.07, 0.6, P, Mat.Stone);
    body(s, 0, 0.07, -0.14, 0.92, 0.38, 0.5).add(roof(0, 0.44, 0, 0.72, 1.06, 0.32).turn().move(0, 0, -0.14));
    pane(pane(entry(s, 0, 0.07, 0.11, 0.16, 0.28), -0.28, 0.18, 0.11, 0.11, 0.14), 0.28, 0.18, 0.11, 0.11, 0.14);
    // Deux lucarnes, et la galerie où l'on travaille quand il pleut.
    for (const x of [-0.24, 0.24]) s.box(x, 0.56, 0.02, 0.18, 0.18, 0.2, W, Mat.Daub).box(x, 0.6, 0.125, 0.09, 0.1, 0.02, D, Mat.Plain).add(S().gable(x, 0.73, 0, 0.26, 0.3, 0.14, R, Mat.Thatch, { end: [W, Mat.Daub], thick: 0.03 }));
    lean(s, 0, 0.12, 0.44, 0.44, 0.34, 0.98);
    for (const x of [-0.14, 0.14]) s.box(x, 0, 0.39, 0.04, 0.33, 0.04, B, Mat.Plain);
    return barrel(barrel(chimney(s, 0.34, -0.3, 0.16, 1.0), -0.32, 0.28, 0.065, 0.16), -0.18, 0.3, 0.055, 0.14);
  },
  equerre: () => {
    const s = S().box(-0.23, 0, -0.03, 0.52, 0.07, 0.88, P, Mat.Stone).box(0.24, 0, -0.26, 0.46, 0.07, 0.4, P, Mat.Stone);
    body(s, -0.23, 0.07, -0.03, 0.46, 0.42, 0.8).add(roof(-0.23, 0.48, -0.03, 0.62, 0.98, 0.32));
    body(s, 0.23, 0.07, -0.26, 0.44, 0.3, 0.34).add(roof(0, 0.36, 0, 0.48, 0.56, 0.22, { horn: 0 }).turn().move(0.24, 0, -0.26));
    pane(entry(s, -0.3, 0.07, 0.37, 0.15, 0.28), 0.12, 0.16, -0.09, 0.09, 0.12);
    entry(s, 0.34, 0.07, -0.09, 0.12, 0.24, W);
    fence(s, [[0.02, 0.44], [0.24, 0.47], [0.46, 0.44], [0.48, 0.2], [0.48, 0]], 0.15);
    for (const [x, z] of [[0.12, 0.3], [0.25, 0.33], [0.38, 0.3], [0.14, 0.15], [0.28, 0.17], [0.4, 0.14]]) bush(s, x, z, 0.045);
    return chimney(s, -0.36, -0.26, 0.15, 1.04);
  },
  etagee: () => {
    const s = S().box(0, 0, -0.03, 0.72, 0.36, 0.78, P, Mat.Stone);
    entry(s, -0.18, 0, 0.36, 0.16, 0.3).box(0.15, 0.12, 0.365, 0.28, 0.17, 0.02, D, Mat.Plain).box(0.15, 0.1, 0.42, 0.32, 0.025, 0.13, B, Mat.Planks);
    awning(s, 0.15, 0.48, 0.36, 0.2, 0.3, C, 4);
    body(s, 0, 0.36, -0.02, 0.8, 0.32, 0.84), body(s, 0, 0.68, 0, 0.88, 0.3, 0.9);
    for (const x of [-0.2, 0.2]) pane(s, x, 0.44, 0.402, 0.11, 0.15);
    for (const x of [-0.27, 0, 0.27]) pane(s, x, 0.75, 0.452, 0.09, 0.14);
    s.add(roof(0, 0.97, 0, 1.0, 1.06, 0.36));
    return chimney(s, 0.28, -0.28, 0.16, 1.62);
  },
  // Brique et pierre blanche, trois étages de hautes fenêtres, un pignon qui monte en gradins.
  haute: () => {
    const s = S().box(0, 0, 0, 0.88, 0.07, 0.9, P, Mat.Stone).box(0, 0.07, 0, 0.8, 1.0, 0.82, K, Mat.Brick);
    for (const y of [0.4, 0.72, 1.02]) s.box(0, y, 0, 0.84, 0.035, 0.86, O, Mat.Plain);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(a * 0.385, 0.07, b * 0.395, 0.07, 1.0, 0.07, O, Mat.Stone);
    entry(s, 0, 0.07, 0.41, 0.17, 0.28, C, O);
    for (const x of [-0.25, 0.25]) glazing(s, x, 0.14, 0.41, 0.13, 0.2);
    for (const y of [0.47, 0.78]) for (const x of [-0.25, 0, 0.25]) glazing(s, x, y, 0.41, 0.12, 0.19);
    s.add(S().gable(0, 1.05, 0, 0.88, 0.78, 0.62, L, Mat.Tiles, { end: null, thick: 0.04 }));
    for (const e of [-1, 1]) crow(s, 0, 1.05, e * 0.39, 0.84, 0.66, 5, [K, Mat.Brick], 0.06).add(crow(S(), 0, 1.075, e * 0.39, 0.86, 0.66, 5, [O, Mat.Plain], 0.05));
    glazing(s, 0, 1.18, 0.425, 0.12, 0.16);
    return chimney(s, 0.27, -0.12, 0.15, 1.72, K, Mat.Brick);
  },
  // Un hôtel de pierre au fond de sa cour, une tourelle, un portail.
  cour: () => {
    const s = S().box(0, 0, -0.2, 0.96, 0.78, 0.48, H, Mat.Daub).box(0, 0, -0.2, 1.0, 0.07, 0.52, P, Mat.Stone).box(0, 0.4, -0.2, 0.99, 0.03, 0.51, O, Mat.Plain);
    for (const x of [-0.34, -0.11, 0.12, 0.35]) glazing(s, x, 0.48, 0.045, 0.11, 0.2), x > 0 || glazing(s, x, 0.14, 0.045, 0.11, 0.2);
    entry(s, 0.23, 0.05, 0.045, 0.17, 0.3, C, O);
    s.add(S().gable(0, 0.78, 0, 0.56, 1.02, 0.46, L, Mat.Tiles, { end: [H, Mat.Daub], thick: 0.04 }).turn().move(0, 0, -0.2));
    for (const x of [-0.24, 0.24]) s.box(x, 0.84, -0.02, 0.15, 0.18, 0.14, O, Mat.Plain).box(x, 0.87, 0.055, 0.08, 0.1, 0.01, D, Mat.Plain).add(S().gable(x, 1.02, -0.04, 0.2, 0.2, 0.1, L, Mat.Tiles, { thick: 0.02, end: [O, Mat.Plain] }));
    s.drum(-0.4, 0, 0.08, 0.13, 1.0, 10, H, Mat.Daub).cone(-0.4, 1.0, 0.08, 0.17, 0.4, 10, L, Mat.Tiles, 0.02);
    lowWall(lowWall(s, [[-0.46, 0.2], [-0.46, 0.48], [-0.12, 0.48]], 0.24, P, Mat.Stone), [[0.12, 0.48], [0.46, 0.48], [0.46, 0.04]], 0.24, P, Mat.Stone);
    for (const e of [-1, 1]) s.box(e * 0.12, 0, 0.48, 0.09, 0.32, 0.09, O, Mat.Stone).dome(e * 0.12, 0.32, 0.48, 0.045, 0.06, 7, O, Mat.Plain, 3);
    return chimney(bush(bush(s, 0.28, 0.32, 0.07), -0.2, 0.34, 0.06), 0.38, -0.24, 0.13, 1.4);
  },
};
/** Une haute fenêtre à petits carreaux, dans son cadre de pierre. */
function glazing(s: Shape, x: number, y: number, z: number, w: number, h: number): Shape {
  return s.box(x, y - 0.02, z, w + 0.045, h + 0.045, 0.02, O, Mat.Plain).box(x, y, z + 0.006, w, h, 0.022, D, Mat.Plain).box(x, y, z + 0.02, 0.012, h, 0.01, O, Mat.Plain).box(x, y + h * 0.58, z + 0.02, w, 0.012, 0.01, O, Mat.Plain);
}

// --- Terre crue : des cubes, des terrasses, des cours ---

const cube = (s: Shape, x: number, y: number, z: number, w: number, h: number, d: number, horn = 0) => body(s, x, y, z, w, h, d).add(roof(x, y + h, z, w + 0.14, d + 0.14, 0, { solid: true, horn }));
/** Une fenêtre de bois ajouré qui avance sur la rue. */
const bay = (s: Shape, x: number, y: number, z: number, w = 0.2, h = 0.26) => s.box(x, y, z + 0.05, w, h, 0.12, B, Mat.Sticks).box(x, y - 0.03, z + 0.05, w + 0.03, 0.03, 0.14, B, Mat.Plain).box(x, y + h, z + 0.05, w + 0.04, 0.035, 0.16, B, Mat.Planks).box(x, y + h * 0.35, z + 0.112, w * 0.6, h * 0.36, 0.006, D, Mat.Plain);
const terrasse: Homes = {
  hutte: () => {
    const s = cube(S(), 0, 0, -0.06, 0.74, 0.42, 0.7);
    pane(entry(s, 0.12, 0, 0.29, 0.16, 0.3), -0.18, 0.2, 0.29, 0.1, 0.11);
    s.ladder([-0.24, 0, 0.5], [-0.24, 0.56, 0.24], 0.13).box(0.14, 0.44, -0.16, 0.3, 0.05, 0.26, Y, Mat.Thatch);
    return jar(jar(s, 0.34, 0.4, 0.06), 0.24, 0.44, 0.045);
  },
  // Deux ruches de terre et leur mur commun.
  abri: () => {
    const s = S();
    for (const [x, z, r, h] of [[-0.2, -0.1, 0.27, 0.74], [0.26, -0.04, 0.2, 0.56]]) {
      s.lathe(x, 0, z, [[r, 0], [r * 0.98, h * 0.3], [r * 0.76, h * 0.64], [r * 0.4, h * 0.9], [r * 0.12, h]], 12, W, Mat.Daub).lathe(x, h * 0.28, z, [[r * 1.02, 0], [r * 0.99, 0.03]], 12, O, Mat.Daub).lathe(x, h * 0.96, z, [[r * 0.2, 0], [r * 0.16, 0.05], [0, 0.05]], 8, O, Mat.Daub);
      s.box(x, 0, z + r * 0.94, 0.19, h * 0.42, 0.08, O, Mat.Daub).box(x, 0, z + r * 0.94 + 0.03, 0.12, h * 0.35, 0.06, D, Mat.Plain);
    }
    return jar(jar(lowWall(s, [[-0.46, 0.1], [-0.44, 0.38], [-0.24, 0.46]], 0.14), 0.12, 0.34, 0.06), 0.4, 0.3, 0.05);
  },
  enclos: () => {
    const s = cube(S(), -0.2, 0, -0.18, 0.52, 0.42, 0.46);
    entry(s, -0.2, 0, 0.05, 0.15, 0.29);
    lowWall(lowWall(s, [[-0.46, 0.05], [-0.46, 0.46], [-0.1, 0.46]], 0.18), [[0.1, 0.46], [0.46, 0.44], [0.46, -0.4], [0.06, -0.4]], 0.18);
    // Le four à pain, et le figuier.
    s.dome(0.28, 0, -0.2, 0.13, 0.17, 9, K, Mat.Daub, 3).box(0.28, 0.02, -0.08, 0.07, 0.07, 0.04, D, Mat.Plain);
    s.pole([0.28, 0, 0.2], [0.3, 0.26, 0.2], 0.024);
    return jar(bush(s, 0.3, 0.2, 0.15, 0.2, 0.2), -0.3, 0.3, 0.05);
  },
  petite: () => {
    const s = cube(cube(S(), 0, 0, -0.04, 0.8, 0.48, 0.74, 0.1), -0.16, 0.48, -0.2, 0.4, 0.3, 0.36);
    pane(entry(s, -0.16, 0, 0.33, 0.17, 0.33, C, O), 0.2, 0.2, 0.33, 0.12, 0.15);
    s.ladder([0.28, 0.48, 0.16], [0.06, 0.82, -0.1], 0.11);
    awning(s, -0.16, 0.46, 0.38, 0.24, 0.34, C, 4);
    return jar(jar(s, 0.26, 0.42, 0.06), 0.38, 0.4, 0.045);
  },
  jumelle: () => {
    const s = cube(cube(S(), -0.25, 0, -0.08, 0.44, 0.66, 0.68, 0.1), 0.26, 0, -0.14, 0.42, 0.44, 0.56);
    pane(entry(s, -0.25, 0, 0.26, 0.15, 0.31, C, O), -0.25, 0.44, 0.26, 0.11, 0.14);
    pane(entry(s, 0.32, 0, 0.14, 0.14, 0.29, T, O), 0.15, 0.2, 0.14, 0.08, 0.12);
    // L'escalier qui monte à la terrasse, contre le mur.
    for (let k = 0; k < 6; k++) s.box(0.04, 0, 0.36 - k * 0.075, 0.13, 0.075 * (k + 1), 0.08, W, Mat.Daub);
    // Les tapis que l'on aère.
    s.poly([[0.16, 0.54, 0.15], [0.36, 0.54, 0.15], [0.36, 0.34, 0.165], [0.16, 0.34, 0.165]], [0.26, 0.4, -1], C, Mat.Motif0);
    return jar(s, 0.42, 0.3, 0.055);
  },
  galerie: () => {
    const s = cube(S(), 0, 0, -0.18, 0.94, 0.54, 0.5, 0.1);
    pane(pane(entry(s, 0, 0, 0.07, 0.17, 0.32, C, O), -0.3, 0.2, 0.07, 0.11, 0.15), 0.3, 0.2, 0.07, 0.11, 0.15);
    // Une galerie de colonnes blanches, une terrasse au-dessus.
    for (const x of [-0.42, -0.14, 0.14, 0.42]) s.lathe(x, 0, 0.36, [[0.05, 0], [0.04, 0.04], [0.032, 0.3], [0.05, 0.36]], 8, O, Mat.Plain);
    s.box(0, 0.36, 0.22, 0.98, 0.06, 0.36, W, Mat.Daub).box(0, 0.42, 0.385, 0.98, 0.07, 0.04, O, Mat.Daub);
    // Une toile sur la terrasse.
    s.add(awning(S(), 0, 0, 0.46, 0.32, 0.27, C, 4).move(0.18, 0.56, -0.2));
    return jar(jar(s, -0.28, 0.24, 0.055), 0.3, 0.22, 0.06);
  },
  equerre: () => {
    const s = cube(cube(S(), -0.24, 0, -0.04, 0.44, 0.52, 0.8, 0.1), 0.23, 0, -0.26, 0.46, 0.4, 0.36);
    s.dome(0.23, 0.42, -0.26, 0.16, 0.17, 12, O, Mat.Daub, 4);
    pane(entry(s, -0.24, 0, 0.36, 0.15, 0.32, C, O), 0.23, 0.14, -0.08, 0.1, 0.14);
    lowWall(s, [[0, 0.46], [0.46, 0.44], [0.46, -0.06]], 0.24);
    // La cour : un bassin, un citronnier.
    s.box(0.14, 0, 0.12, 0.17, 0.05, 0.17, O, Mat.Daub).box(0.14, 0.05, 0.12, 0.12, 0.006, 0.12, E, Mat.Plain).pole([0.34, 0, 0.18], [0.34, 0.24, 0.18], 0.02);
    bush(s, 0.34, 0.18, 0.13, 0.2, 0.18);
    for (const [x, y, z] of [[0.28, 0.26, 0.27], [0.4, 0.3, 0.24], [0.36, 0.25, 0.3]]) s.box(x, y, z, 0.03, 0.03, 0.03, Y, Mat.Plain);
    return s;
  },
  etagee: () => {
    const s = cube(cube(cube(S(), 0, 0, 0, 0.88, 0.48, 0.82), -0.06, 0.48, -0.06, 0.72, 0.38, 0.66), -0.16, 0.86, -0.16, 0.48, 0.3, 0.44, 0.1);
    entry(s, -0.2, 0, 0.41, 0.17, 0.33, C, O);
    arch(s, 0.2, 0.04, 0.41, 0.17, 0.32, O);
    bay(bay(s, 0.14, 0.55, 0.27), -0.24, 0.55, 0.27, 0.16, 0.24);
    pane(s, -0.16, 0.94, 0.06, 0.11, 0.15);
    // Une toile sur la terrasse du haut.
    s.poly([[0.1, 1.12, -0.34], [0.32, 1.02, -0.34], [0.32, 1.02, 0.02], [0.1, 1.12, 0.02]], [0.2, 0, 0], C, Mat.Felt);
    for (const z of [-0.34, 0.02]) s.box(0.3, 0.86, z, 0.02, 0.17, 0.02, B, Mat.Plain);
    return jar(s, 0.38, 0.52, 0.055);
  },
  // Haute et étroite, des frises blanches entre les étages, une tour qui attrape le vent.
  haute: () => {
    const s = body(S(), 0, 0, 0, 0.84, 1.18, 0.8);
    for (const y of [0.36, 0.66, 0.94]) s.band([-0.42, y, 0.404], [0.42, y, 0.404], 0.07, [0, y, 0]).box(0, y - 0.012, 0, 0.86, 0.014, 0.82, O, Mat.Plain).box(0, y + 0.07, 0, 0.86, 0.014, 0.82, O, Mat.Plain);
    arch(arch(entry(s, 0, 0, 0.4, 0.16, 0.29, C, O), -0.27, 0.02, 0.4, 0.14, 0.29, O), 0.27, 0.02, 0.4, 0.14, 0.29, O);
    bay(bay(s, -0.2, 0.45, 0.4, 0.2, 0.2), 0.2, 0.45, 0.4, 0.2, 0.2);
    for (const x of [-0.28, 0, 0.28]) arch(s, x, 0.75, 0.4, 0.11, 0.18, O);
    parapet(s, 0, 1.18, 0, 0.88, 0.84, 0.07, [W, Mat.Daub]), teeth(s, 0, 1.25, 0, 0.88, 0.84, [O, Mat.Daub], 0.07, 0.06);
    s.box(0.24, 1.18, -0.2, 0.26, 0.5, 0.26, W, Mat.Adobe).box(0.24, 1.68, -0.2, 0.32, 0.045, 0.32, O, Mat.Daub);
    for (const x of [-0.06, 0.06]) s.box(0.24 + x, 1.4, -0.068, 0.05, 0.24, 0.012, D, Mat.Plain).box(0.372, 1.4, -0.2 + x, 0.012, 0.24, 0.05, D, Mat.Plain);
    return s.dome(-0.18, 1.18, -0.12, 0.18, 0.2, 12, O, Mat.Daub, 4);
  },
  cour: () => {
    const s = cube(cube(cube(S(), 0, 0, -0.32, 0.98, 0.62, 0.3, 0.1), -0.38, 0, 0.08, 0.22, 0.46, 0.5), 0.38, 0, 0.08, 0.22, 0.46, 0.5);
    s.box(0, 0, 0.42, 0.98, 0.3, 0.07, W, Mat.Adobe).box(0, 0, 0.43, 0.32, 0.54, 0.1, W, Mat.Adobe).box(0, 0.54, 0.43, 0.36, 0.04, 0.13, O, Mat.Daub);
    arch(s, 0, 0, 0.485, 0.18, 0.42, T).box(-0.05, 0, 0.5, 0.07, 0.3, 0.016, C, Mat.Planks);
    for (const x of [-0.3, 0, 0.3]) bay(s, x, 0.3, -0.17, 0.15, 0.2);
    s.lathe(0, 0, 0.1, [[0.13, 0], [0.13, 0.06], [0.1, 0.06]], 8, O, Mat.Stone).lathe(0, 0.05, 0.1, [[0.11, 0], [0, 0.002]], 8, E, Mat.Plain);
    cupola(s, -0.24, 0.64, -0.32, 0.14, 0.18, T, Mat.Plain, 0.05);
    return bush(bush(s, -0.18, 0.28, 0.06), 0.18, 0.28, 0.06);
  },
};

// --- Feutre et brique ---

const ger = (s: Shape, x: number, y: number, z: number, r: number, h: number, top: number, porch = true) => {
  s.lathe(x, y, z, [[r, 0], [r, h]], 14, W, Mat.Felt).ringBand(x, y + h * 0.58, z, r * 1.012, h * 0.36, 14);
  s.lathe(x, y + h, z, [[r * 1.06, -0.025], [r * 1.03, 0.02], [r * 0.66, top * 0.6], [r * 0.24, top]], 14, R, Mat.Felt).lathe(x, y + h + top, z, [[r * 0.27, -0.035], [r * 0.25, 0.045], [0, 0.06]], 9, B, Mat.Plain);
  for (const a of [0.55, 1.6, 2.7, 3.6, 4.7, 5.75]) s.pole([x + Math.sin(a) * r * 1.04, y + h + 0.012, z + Math.cos(a) * r * 1.04], [x + Math.sin(a) * r * 0.27, y + h + top + 0.012, z + Math.cos(a) * r * 0.27], 0.01, T);
  s.box(x, y, z + r - 0.01, 0.24, h * 1.02, 0.07, T, Mat.Planks).box(x, y, z + r + 0.02, 0.16, h * 0.9, 0.05, D, Mat.Plain).box(x - 0.05, y, z + r + 0.036, 0.07, h * 0.9, 0.04, C, Mat.Planks);
  if (porch) s.poly([[x - 0.16, y + h * 1.06, z + r], [x + 0.16, y + h * 1.06, z + r], [x + 0.14, y + h * 0.92, z + r + 0.16], [x - 0.14, y + h * 0.92, z + r + 0.16]], [x, 0, z], C, Mat.Felt);
  return s;
};
const brick = (s: Shape, x: number, y: number, z: number, w: number, h: number, d: number) => body(s, x, y, z, w, h, d).add(roof(x, y + h, z, w + 0.12, d + 0.12, 0.3, { solid: true }));
/** Une haute façade percée d'un grand arc. */
const portal = (s: Shape, x: number, z: number, w: number, h: number, y = 0) => {
  s.box(x, y, z, w, h, 0.12, W, Mat.Adobe).box(x, y + h, z, w + 0.05, 0.035, 0.15, O, Mat.Daub);
  s.band([x - w / 2 + 0.01, y + h - 0.13, z + 0.064], [x + w / 2 - 0.01, y + h - 0.13, z + 0.064], 0.11, [x, y, z - 1]);
  for (const e of [-1, 1]) s.box(x + e * (w / 2 - 0.035), y, z + 0.065, 0.05, h - 0.14, 0.012, T, Mat.Plain);
  return arch(s, x, y, z + 0.06, w * 0.52, h * 0.7, T).box(x, y, z + 0.084, w * 0.3, h * 0.36, 0.012, C, Mat.Planks);
};
const feutre: Homes = {
  hutte: () => logs(sack(ger(S(), 0, 0, -0.04, 0.4, 0.34, 0.28, false), 0.38, 0.32, 0.065), -0.46, 0.24, 3, 0.036),
  abri: () => {
    const s = ger(S(), -0.16, 0, -0.1, 0.29, 0.29, 0.22, false).lathe(0.3, 0, 0, [[0.2, 0], [0.03, 0.44]], 8, W, Mat.Hide);
    for (const a of [0.4, 1.9, 3.4, 4.9]) s.pole([0.3 + Math.sin(a) * 0.02, 0.42, Math.cos(a) * 0.02], [0.3 - Math.sin(a) * 0.06, 0.54, -Math.cos(a) * 0.06], 0.01);
    return jar(s.poly([[0.24, 0, 0.19], [0.36, 0, 0.19], [0.3, 0.22, 0.11]], [0.3, 0, 0], D, Mat.Plain), -0.32, 0.36, 0.055);
  },
  enclos: () => {
    const s = ger(S(), -0.16, 0, -0.12, 0.29, 0.3, 0.23, false);
    fence(s, [[0.12, 0.42], [0.3, 0.46], [0.48, 0.36], [0.5, 0.06], [0.44, -0.24], [0.24, -0.38]], 0.2);
    s.lathe(0.32, 0, -0.08, [[0.1, 0], [0.12, 0.1], [0.02, 0.26]], 8, Y, Mat.Thatch).box(0.28, 0, 0.24, 0.22, 0.07, 0.1, B, Mat.Planks);
    return s.pole([-0.44, 0, 0.34], [-0.44, 0.5, 0.34], 0.014).poly([[-0.44, 0.5, 0.34], [-0.3, 0.47, 0.35], [-0.44, 0.38, 0.34]], [-0.4, 0.4, -1], C, Mat.Felt);
  },
  petite: () => {
    const s = S().box(0, 0, -0.02, 0.9, 0.07, 0.9, B, Mat.Planks);
    ger(s, 0, 0.07, -0.08, 0.36, 0.34, 0.27);
    steps(s, 0, 0.07, 0.42, 0.22, 1);
    rail(rail(s, [-0.42, 0.4], [-0.16, 0.4], 0.07, 2), [0.16, 0.4], [0.42, 0.4], 0.07, 2);
    return jar(sack(s, -0.34, 0.3, 0.055, 0.07), 0.34, 0.28, 0.05, 0.07);
  },
  jumelle: () => {
    const s = brick(S(), -0.2, 0, -0.1, 0.48, 0.46, 0.62);
    pane(entry(s, -0.28, 0, 0.21, 0.15, 0.31, C, T), -0.1, 0.18, 0.21, 0.09, 0.14);
    ger(s, 0.28, 0, 0.02, 0.21, 0.27, 0.19, false);
    return jar(lowWall(s, [[-0.44, 0.3], [-0.42, 0.46], [-0.06, 0.46]], 0.14, W, Mat.Adobe), 0.1, 0.36, 0.055);
  },
  galerie: () => {
    const s = brick(S().box(0, 0, 0, 0.98, 0.05, 0.86, W, Mat.Adobe), 0, 0.05, -0.18, 0.94, 0.44, 0.46);
    entry(s, 0, 0.05, 0.05, 0.17, 0.3, C, T);
    for (const x of [-0.3, 0.3]) arch(s, x, 0.1, 0.05, 0.13, 0.25, T);
    // Une galerie de colonnettes peintes.
    for (const x of [-0.42, -0.21, 0.21, 0.42]) s.box(x, 0.05, 0.34, 0.05, 0.05, 0.05, O, Mat.Plain).box(x, 0.1, 0.34, 0.032, 0.28, 0.032, T, Mat.Plain).box(x, 0.38, 0.34, 0.07, 0.03, 0.06, O, Mat.Plain);
    s.box(0, 0.41, 0.2, 0.98, 0.05, 0.34, B, Mat.Planks).band([-0.48, 0.41, 0.375], [0.48, 0.41, 0.375], 0.06, [0, 0, 0]);
    return jar(s, 0.32, 0.22, 0.055, 0.05);
  },
  equerre: () => {
    const s = brick(S(), 0.26, 0, -0.26, 0.42, 0.38, 0.38);
    ger(s, -0.18, 0, -0.12, 0.25, 0.3, 0.21, false);
    entry(s, 0.26, 0, -0.07, 0.13, 0.27, W, T);
    lowWall(lowWall(s, [[-0.46, -0.1], [-0.46, 0.46], [-0.1, 0.46]], 0.22, W, Mat.Adobe), [[0.12, 0.46], [0.47, 0.46], [0.47, -0.06]], 0.22, W, Mat.Adobe);
    for (const x of [-0.1, 0.12]) s.box(x, 0, 0.46, 0.09, 0.32, 0.09, W, Mat.Adobe).dome(x, 0.32, 0.46, 0.05, 0.06, 7, T, Mat.Plain, 3);
    return bush(bush(jar(s, 0.34, 0.12, 0.055), 0.32, 0.32, 0.06), -0.32, 0.32, 0.05);
  },
  etagee: () => {
    const s = body(S(), 0, 0, 0, 0.9, 0.44, 0.8);
    brick(s, 0, 0.44, -0.08, 0.86, 0.38, 0.6);
    pane(pane(entry(s, 0, 0, 0.4, 0.18, 0.31, C, T), -0.28, 0.16, 0.4, 0.13, 0.17), 0.28, 0.16, 0.4, 0.13, 0.17);
    s.box(0, 0.44, 0.3, 0.92, 0.035, 0.24, B, Mat.Planks);
    for (const x of [-0.28, 0, 0.28]) arch(s, x, 0.48, 0.222, 0.13, 0.22, T);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) s.box(x, 0.47, 0.38, 0.028, 0.33, 0.028, T, Mat.Plain);
    s.box(0, 0.8, 0.3, 0.94, 0.04, 0.24, B, Mat.Planks);
    return awning(jar(rail(s, [-0.42, 0.39], [0.42, 0.39], 0.47, 4, 0.1), 0.38, 0.52, 0.055), -0.26, 0.5, 0.34, 0.2, 0.33, C, 4);
  },
  haute: () => {
    const s = body(body(S(), 0, 0, -0.06, 0.94, 0.42, 0.74), 0, 0.42, -0.08, 0.9, 0.4, 0.68);
    portal(s, 0, 0.36, 0.44, 1.08);
    for (const e of [-1, 1]) arch(arch(s, e * 0.34, 0.08, 0.31, 0.13, 0.27, T), e * 0.34, 0.5, 0.26, 0.12, 0.22, T);
    s.box(0, 0.82, -0.08, 0.96, 0.05, 0.74, O, Mat.Daub);
    for (const e of [-1, 1]) cupola(s, e * 0.25, 0.87, -0.12, 0.2, 0.28, T, Mat.Plain, 0.08);
    return s;
  },
  cour: () => {
    const s = S();
    lowWall(s, [[-0.46, 0.4], [-0.46, -0.44], [0.46, -0.44], [0.46, 0.4]], 0.36, W, Mat.Adobe, 0.08);
    s.box(0, 0, 0.4, 0.96, 0.36, 0.08, W, Mat.Adobe).band([-0.46, 0.25, 0.444], [0.46, 0.25, 0.444], 0.09, [0, 0, 0]);
    portal(s, 0, 0.41, 0.34, 0.66);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.lathe(a * 0.45, 0, b * 0.41, [[0.085, 0], [0.07, 0.5], [0.09, 0.53]], 9, W, Mat.Adobe).dome(a * 0.45, 0.53, b * 0.41, 0.08, 0.1, 9, T, Mat.Plain, 3);
    s.box(0, 0, -0.14, 0.56, 0.52, 0.44, W, Mat.Adobe);
    return cupola(bush(bush(entry(s, 0, 0, 0.08, 0.15, 0.3, C, T), -0.32, 0.2, 0.07), 0.32, 0.2, 0.07), 0, 0.52, -0.14, 0.21, 0.3, T, Mat.Plain, 0.1);
  },
};

// --- Pierre, rondins et gazon ---

const stone = (s: Shape, x: number, y: number, z: number, w: number, h: number, d: number, rise = 0.32, tint: Tint = R) => body(s, x, y, z, w, h, d).add(roof(x, y + h, z, w + 0.08, d + 0.08, rise, { solid: true, tint }));
/** De la tourbe mise à sécher, en tas. */
const peat = (s: Shape, x: number, z: number) => {
  for (let k = 0; k < 9; k++) s.box(x + (k % 3) * 0.07 + (k > 5 ? 0.035 : 0), Math.floor(k / 3) * 0.045, z + 0.02 * hash(k, 5), 0.066, 0.042, 0.1, D, Mat.Daub);
  return s;
};
const tertre: Homes = {
  // Une ronde de pierres sèches sous un cône d'herbe.
  hutte: () => {
    const s = S().lathe(0, 0, -0.04, [[0.42, 0], [0.4, 0.3]], 13, P, Mat.Stone).lathe(0, 0.26, -0.04, [[0.44, 0], [0.47, 0.03], [0.26, 0.28], [0.08, 0.46], [0.06, 0.46]], 13, R, Mat.Turf).lathe(0, 0.72, -0.04, [[0.07, 0], [0, 0.002]], 8, D, Mat.Plain);
    s.box(0, 0, 0.36, 0.3, 0.33, 0.12, P, Mat.Stone).box(0, 0.33, 0.37, 0.36, 0.05, 0.15, O, Mat.Stone);
    return logs(entry(s, 0, 0, 0.42, 0.14, 0.24), 0.36, 0.34, 3);
  },
  // Un toit d'herbe posé à même le sol.
  abri: () => {
    const s = S().gable(0, 0.08, 0, 0.86, 0.96, 0.5, R, Mat.Turf, { end: [B, Mat.Logs], thick: 0.1, endInset: 0.1 });
    entry(s, 0, 0, 0.42, 0.16, 0.28).pole([-0.16, 0, 0.5], [0.05, 0.68, 0.5], 0.024).pole([0.16, 0, 0.5], [-0.05, 0.68, 0.5], 0.024);
    s.box(0.06, 0.42, -0.2, 0.12, 0.26, 0.12, P, Mat.Stone);
    return peat(s, -0.46, 0.3);
  },
  enclos: () => {
    const s = S().box(-0.14, 0, -0.14, 0.62, 0.24, 0.56, P, Mat.Stone).add(S().gable(0, 0.22, 0, 0.72, 0.78, 0.38, R, Mat.Turf, { end: [B, Mat.Logs], thick: 0.09 }).turn().move(-0.14, 0, -0.14));
    entry(s, -0.14, 0, 0.15, 0.15, 0.24);
    lowWall(lowWall(s, [[-0.48, 0.1], [-0.46, 0.44], [-0.2, 0.5]], 0.15, P, Mat.Stone, 0.08), [[0.06, 0.5], [0.4, 0.44], [0.5, 0.1], [0.46, -0.3], [0.24, -0.42]], 0.15, P, Mat.Stone, 0.08);
    for (const [x, z] of [[0.24, 0.24], [0.36, 0.2], [0.3, 0.06]]) bush(s, x, z, 0.05);
    return s;
  },
  petite: () => {
    const s = stone(S(), 0, 0, -0.04, 0.7, 0.4, 0.76);
    pane(entry(s, -0.14, 0, 0.34, 0.16, 0.29, C, O), 0.18, 0.16, 0.34, 0.12, 0.13);
    s.box(0, 0.78, -0.38, 0.17, 0.24, 0.12, P, Mat.Stone).box(0, 1.02, -0.38, 0.2, 0.035, 0.14, O, Mat.Stone);
    return peat(bush(s, 0.28, 0.44, 0.05), -0.48, 0.3);
  },
  jumelle: () => {
    const s = stone(stone(S(), -0.24, 0, -0.05, 0.44, 0.5, 0.74, 0.27), 0.24, 0, -0.12, 0.42, 0.34, 0.6, 0.26);
    pane(entry(s, -0.24, 0, 0.32, 0.15, 0.29, C, O), -0.24, 0.36, 0.32, 0.1, 0.12);
    pane(entry(s, 0.3, 0, 0.18, 0.14, 0.27, W, O), 0.15, 0.14, 0.18, 0.09, 0.12);
    lowWall(s, [[0.04, 0.42], [0.46, 0.42], [0.48, 0.18]], 0.14, P, Mat.Stone, 0.07);
    return bush(bush(s, 0.18, 0.3, 0.05), 0.36, 0.3, 0.045);
  },
  // Un étage de rondins sur un socle de pierre, sa galerie dehors.
  galerie: () => {
    const s = S().box(0, 0, -0.08, 0.8, 0.28, 0.62, P, Mat.Stone).box(0, 0.28, -0.06, 0.88, 0.32, 0.6, B, Mat.Logs);
    for (const x of [-0.44, 0.44]) for (const z of [-0.36, 0.24]) s.box(x, 0.28, z, 0.07, 0.34, 0.07, B, Mat.Logs);
    s.add(roof(0, 0.6, 0, 0.9, 1.08, 0.3).turn().move(0, 0, 0.0));
    entry(s, -0.2, 0, 0.23, 0.16, 0.24, C, O).box(0, 0.26, 0.34, 0.92, 0.035, 0.2, B, Mat.Planks);
    pane(pane(s, -0.24, 0.38, 0.245, 0.12, 0.14), 0.24, 0.38, 0.245, 0.12, 0.14).box(0, 0.3, 0.25, 0.14, 0.26, 0.02, D, Mat.Plain);
    for (const x of [-0.44, 0, 0.44]) s.box(x, 0, 0.42, 0.045, 0.6, 0.045, B, Mat.Plain);
    rail(rail(s, [-0.44, 0.43], [0, 0.43], 0.29, 3), [0, 0.43], [0.44, 0.43], 0.29, 3);
    s.poly([[0.14, 0.44, 0.45], [0.34, 0.44, 0.45], [0.34, 0.3, 0.46], [0.14, 0.3, 0.46]], [0.2, 0.3, 0], C, Mat.Felt);
    return logs(s, 0.12, 0.36, 5);
  },
  equerre: () => {
    const s = stone(S(), -0.23, 0, -0.03, 0.46, 0.44, 0.8, 0.28);
    s.box(0.23, 0, -0.26, 0.46, 0.28, 0.36, P, Mat.Stone).add(S().gable(0, 0.27, 0, 0.44, 0.54, 0.24, R, Mat.Turf, { end: [P, Mat.Stone], thick: 0.08 }).turn().move(0.24, 0, -0.26));
    pane(entry(s, -0.23, 0, 0.37, 0.15, 0.28, C, O), 0.12, 0.1, -0.08, 0.09, 0.12);
    entry(s, 0.32, 0, -0.08, 0.13, 0.23, W, B);
    lowWall(s, [[0, 0.46], [0.44, 0.46], [0.48, 0.18], [0.48, -0.04]], 0.15, P, Mat.Stone, 0.07);
    for (const [x, z] of [[0.12, 0.32], [0.26, 0.34], [0.38, 0.3]]) bush(s, x, z, 0.05);
    return peat(s, 0.16, 0.1);
  },
  etagee: () => {
    const s = stone(S(), 0, 0, -0.02, 0.78, 0.74, 0.82, 0.4);
    entry(s, -0.17, 0, 0.39, 0.17, 0.31, C, O).box(0.17, 0.1, 0.395, 0.24, 0.18, 0.02, D, Mat.Plain).box(0.17, 0.08, 0.44, 0.28, 0.025, 0.12, B, Mat.Planks);
    s.box(0, 0.38, -0.02, 0.81, 0.03, 0.85, O, Mat.Stone);
    for (const x of [-0.24, 0, 0.24]) pane(s, x, 0.48, 0.395, 0.12, 0.16);
    pane(s, 0, 0.82, 0.395, 0.1, 0.13);
    for (const z of [-0.38, 0.34]) s.box(0, 1.2, z, 0.18, 0.18, 0.12, P, Mat.Stone).box(0, 1.38, z, 0.2, 0.03, 0.14, O, Mat.Stone);
    return barrel(s, 0.36, 0.5, 0.065, 0.16);
  },
  // Une maison-tour, ses échauguettes et son toit raide.
  haute: () => {
    const s = S().frustum(0, 0, 0, 0.84, 1.1, 0.82, 0.78, 0.76, P, Mat.Stone);
    entry(s, 0, 0, 0.4, 0.18, 0.31, C, O);
    for (const y of [0.4, 0.74]) s.box(0, y, 0, 0.85, 0.03, 0.83, O, Mat.Stone);
    for (const x of [-0.23, 0.23]) glazing(s, x, 0.47, 0.4, 0.12, 0.18), glazing(s, x, 0.8, 0.385, 0.11, 0.17);
    glazing(s, 0, 0.8, 0.385, 0.11, 0.17);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.lathe(a * 0.37, 0.84, b * 0.36, [[0.02, 0], [0.11, 0.12], [0.11, 0.42]], 9, P, Mat.Stone).cone(a * 0.37, 1.26, b * 0.36, 0.15, 0.3, 9, L, Mat.Tiles, 0.02);
    s.box(0, 1.1, 0, 0.8, 0.05, 0.78, O, Mat.Stone).add(S().gable(0, 1.15, 0, 0.66, 0.66, 0.44, L, Mat.Tiles, { end: [P, Mat.Stone], thick: 0.04 }));
    return s.box(0.18, 1.25, -0.16, 0.13, 0.42, 0.13, P, Mat.Stone);
  },
  cour: () => {
    const s = stone(S(), 0.06, 0, -0.22, 0.8, 0.62, 0.42, 0.01, L);
    s.add(S().gable(0, 0.62, 0, 0.5, 0.86, 0.4, L, Mat.Tiles, { end: [P, Mat.Stone], thick: 0.04 }).turn().move(0.06, 0, -0.22));
    for (const e of [-0.37, 0.49]) s.add(crow(S(), 0, 0.58, 0, 0.5, 0.5, 4).turn().move(e, 0, -0.22));
    s.lathe(-0.36, 0, 0.02, [[0.17, 0], [0.155, 0.92]], 11, P, Mat.Stone).lathe(-0.36, 0.92, 0.02, [[0.175, 0], [0.175, 0.05]], 11, O, Mat.Stone).cone(-0.36, 0.97, 0.02, 0.21, 0.42, 11, L, Mat.Tiles, 0.02);
    for (const x of [-0.08, 0.16, 0.38]) glazing(s, x, 0.36, -0.005, 0.1, 0.16);
    entry(s, 0.12, 0, -0.005, 0.16, 0.28, C, O);
    lowWall(lowWall(s, [[-0.46, 0.14], [-0.46, 0.47], [-0.1, 0.47]], 0.2, P, Mat.Stone, 0.07), [[0.14, 0.47], [0.48, 0.47], [0.48, 0.02]], 0.2, P, Mat.Stone, 0.07);
    for (const x of [-0.1, 0.14]) s.box(x, 0, 0.47, 0.09, 0.28, 0.09, O, Mat.Stone);
    return bush(bush(s, 0.34, 0.3, 0.07), -0.24, 0.34, 0.05);
  },
};

// --- Pilotis : seulement ce que la cité médiévale n'a pas (le reste est dans city-shapes.ts) ---

const pilotis: Omit<Homes, 'petite' | 'jumelle' | 'galerie' | 'equerre' | 'etagee'> = {
  hutte: () => {
    const s = raised(S(), 0.72, 0.84, 0.24).box(0, 0.29, -0.1, 0.62, 0.3, 0.56, R, Mat.Sticks);
    s.box(0, 0.29, 0.185, 0.16, 0.26, 0.03, D, Mat.Plain).ladder([0, 0, 0.6], [0, 0.3, 0.42], 0.16);
    return logs(jar(s, 0.24, 0.3, 0.05, 0.29), -0.16, 0, 3).add(roof(0, 0.6, -0.03, 0.98, 1.02, 0.5, { horn: 0, lift: 0.06 }));
  },
  abri: () => {
    const s = raised(S(), 0.9, 0.7, 0.16, 3, 2).box(-0.2, 0.21, -0.1, 0.46, 0.28, 0.44, R, Mat.Sticks);
    for (const [x, z] of [[-0.42, 0.3], [0.42, 0.3], [0.42, -0.3], [0.08, 0.3]]) s.box(x, 0.21, z, 0.045, 0.34, 0.045, B, Mat.Plain);
    s.box(-0.2, 0.21, 0.125, 0.14, 0.24, 0.02, D, Mat.Plain).box(0.26, 0.21, -0.08, 0.26, 0.03, 0.3, O, Mat.Felt);
    return sack(jar(s, 0.34, 0.2, 0.05, 0.21), 0.2, 0.44, 0.06).add(roof(0, 0.53, 0, 0.9, 1.1, 0.4, { horn: 0, lift: 0.08 }).turn());
  },
  enclos: () => {
    const s = raised(S(), 0.56, 0.72, 0.22, 2, 3, -0.18, -0.08).box(-0.18, 0.27, -0.14, 0.5, 0.28, 0.5, R, Mat.Sticks);
    s.box(-0.18, 0.27, 0.115, 0.14, 0.24, 0.02, D, Mat.Plain).ladder([-0.18, 0, 0.46], [-0.18, 0.28, 0.28], 0.14).add(roof(-0.18, 0.56, -0.08, 0.76, 0.9, 0.42, { horn: 0, lift: 0.06 }));
    fence(s, [[0.02, 0.48], [0.26, 0.5], [0.48, 0.42], [0.5, 0.08], [0.48, -0.24], [0.26, -0.36]], 0.17);
    for (const [x, z] of [[0.2, 0.3], [0.34, 0.3], [0.24, 0.12], [0.38, 0.1], [0.3, -0.08]]) bush(s, x, z, 0.05);
    return s;
  },
  // Trois niveaux, trois toits, des balcons tout autour.
  haute: () => {
    const s = S().box(0, 0, 0, 0.94, 0.08, 0.94, P, Mat.Stone).box(0, 0.08, 0, 0.74, 0.36, 0.74, H, Mat.Daub);
    entry(s, 0, 0.08, 0.37, 0.19, 0.29, C, T);
    for (const x of [-0.25, 0.25]) glazing(s, x, 0.14, 0.37, 0.12, 0.2);
    let y = 0.44, w = 0.72;
    for (let k = 0; k < 2; k++) {
      s.frustum(0, y, 0, w + 0.36, 0.14, w + 0.36, w * 0.98, w * 0.98, R, Mat.Leaf).box(0, y + 0.13, 0, w + 0.08, 0.035, w + 0.08, B, Mat.Planks).box(0, y + 0.16, 0, w * 0.86, 0.3, w * 0.86, k ? W : H, k ? Mat.Planks : Mat.Daub);
      for (const e of [-1, 1]) for (const f of [-1, 1]) s.pole([(e * (w + 0.34)) / 2, y + 0.01, (f * (w + 0.34)) / 2], [(e * (w + 0.44)) / 2, y + 0.09, (f * (w + 0.44)) / 2], 0.018, T);
      for (const x of [-0.17, 0.17]) shutters(s, x, y + 0.23, w * 0.43, 0.1, 0.15);
      rail(s, [-w * 0.52, w * 0.53], [w * 0.52, w * 0.53], y + 0.165, 5, 0.09);
      (y += 0.46), (w *= 0.86);
    }
    return s.add(roof(0, y, 0, w + 0.26, w + 0.28, 0.36, { lift: 0.1, horn: 0.12, ridge: Y }));
  },
  cour: () => {
    const s = S().box(0, 0, -0.16, 1, 0.12, 0.62, P, Mat.Stone).box(0, 0.12, -0.2, 0.86, 0.36, 0.42, H, Mat.Daub);
    for (const x of [-0.42, -0.21, 0.21, 0.42]) s.box(x, 0.12, 0.1, 0.05, 0.36, 0.05, F, Mat.Plain);
    entry(s, 0, 0.12, 0.01, 0.2, 0.3, C, T);
    for (const x of [-0.28, 0.28]) shutters(s, x, 0.22, 0.01, 0.12, 0.16);
    s.add(roof(0, 0.48, 0, 0.84, 1.12, 0.34, { lift: 0.1, ridge: Y }).turn().move(0, 0, -0.14)).box(0, 0.72, -0.14, 0.4, 0.14, 0.22, W, Mat.Planks).add(roof(0, 0.86, 0, 0.42, 0.62, 0.2, { lift: 0.05, horn: 0.08, ridge: Y }).turn().move(0, 0, -0.14));
    lowWall(lowWall(s, [[-0.48, 0.16], [-0.48, 0.48], [-0.13, 0.48]], 0.2, H, Mat.Daub), [[0.13, 0.48], [0.48, 0.48], [0.48, 0.16]], 0.2, H, Mat.Daub);
    for (const e of [-1, 1]) s.box(e * 0.13, 0, 0.48, 0.06, 0.38, 0.06, F, Mat.Plain);
    s.add(roof(0, 0.36, 0, 0.2, 0.46, 0.12, { lift: 0.04, horn: 0, flare: 0.06 }).turn().move(0, 0, 0.48));
    return bush(bush(steps(s, 0, 0.12, 0.13, 0.24, 2), -0.32, 0.32, 0.075), 0.32, 0.32, 0.075);
  },
};
/** Les maisons que chaque pays sait bâtir dès la Renaissance, avec ses murs, ses toits et ses fenêtres à lui. */
const EVERYWHERE: Partial<Record<HomeKind, () => Shape>> = {
  // La maison d'un marchand : des arcades de pierre où l'on vend, une loge au-dessus, le logis sous le toit.
  comptoir: () => {
    const { fine } = kit(), s = S().box(0, 0, 0, 1, 0.06, 0.96, P, Mat.Stone);
    s.box(0, 0.06, -0.12, 0.92, 0.36, 0.62, P, Mat.Stone).box(0, 0.42, 0, 0.96, 0.05, 0.86, O, Mat.Stone);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) s.box(x, 0.06, 0.36, 0.09, 0.28, 0.09, O, Mat.Stone).box(x, 0.33, 0.36, 0.13, 0.09, 0.11, O, Mat.Stone);
    for (const x of [-0.28, 0.28]) s.box(x, 0.06, 0.192, 0.17, 0.27, 0.02, D, Mat.Plain);
    entry(s, 0, 0.06, 0.19, 0.16, 0.28, C, O);
    s.box(0, 0.47, -0.06, 0.92, 0.36, 0.72, fine[0], fine[1]);
    for (const x of [-0.32, 0, 0.32]) pane(s, x, 0.55, 0.3, 0.12, 0.18);
    rail(s, [-0.46, 0.41], [0.46, 0.41], 0.47, 7, 0.1);
    s.add(roof(0, 0.83, 0, 0.78, 1, 0.34, { solid: true, horn: 0.08 }).turn().move(0, 0, -0.06));
    return barrel(crate(crate(awning(s, -0.28, 0.4, 0.26, 0.2, 0.36, C, 4), 0.36, 0.5, 0.11), 0.36, 0.5, 0.08, 0.1), 0.2, 0.52, 0.045, 0.12);
  },
  // Un logis et sa tour : de là-haut, on guette ses navires et ses rivaux.
  tourelle: () => {
    const { fine, tradition } = kit(), s = S().box(0, 0, 0, 0.98, 0.06, 0.94, P, Mat.Stone);
    s.box(0.1, 0.06, 0, 0.72, 0.62, 0.78, fine[0], fine[1]).box(0.1, 0.35, 0, 0.75, 0.035, 0.81, O, Mat.Stone);
    entry(s, 0.02, 0.06, 0.39, 0.17, 0.28, C, O);
    for (const x of [-0.12, 0.12, 0.34]) pane(s, x, 0.44, 0.39, 0.1, 0.15);
    pane(s, 0.32, 0.14, 0.39, 0.1, 0.15);
    s.add(roof(0.1, 0.68, 0, 0.88, 0.94, 0.36, { solid: true, horn: 0.06 }));
    s.box(-0.33, 0.06, 0.16, 0.32, 1.02, 0.32, fine[0], fine[1]).box(-0.33, 1.04, 0.16, 0.37, 0.05, 0.37, O, Mat.Stone).box(-0.33, 0.56, 0.16, 0.34, 0.03, 0.34, O, Mat.Stone);
    for (const y of [0.22, 0.72]) pane(s, -0.33, y, 0.32, 0.1, 0.16);
    s.box(-0.168, 0.76, 0.16, 0.012, 0.15, 0.1, D, Mat.Plain);
    hip(s, -0.33, 1.09, 0.16, 0.44, 0.26, 0.44);
    return bush(tradition === 'terrasse' ? jar(s, 0.42, 0.46, 0.05) : barrel(s, 0.42, 0.46, 0.05, 0.13), -0.2, 0.44, 0.06);
  },
};
const HOMES: Record<Tradition, typeof EVERYWHERE> = { ronde, longue, terrasse, pilotis, feutre, tertre };
/** La maison `kind`, à la façon du pays pour lequel on bâtit (undefined : elle est dans city-shapes.ts). */
export const homeOf = (kind: HomeKind): Shape | undefined => (HOMES[kit().tradition][kind] ?? EVERYWHERE[kind])?.();

// --- Le sanctuaire d'une cité antique ---

const stairs = (s: Shape, z: number, w: number, h: number, n: number, tint: Tint = P, run = 0.055) => {
  for (let k = 0; k < n; k++) s.box(0, 0, z - k * run, w, (h * (k + 1)) / n, run + 0.005, tint, Mat.Stone);
  return s;
};
const column = (s: Shape, x: number, y: number, z: number, h: number, r = 0.036, tint: Tint = O) => s.box(x, y, z, r * 2.7, 0.03, r * 2.7, P, Mat.Stone).lathe(x, y + 0.03, z, [[r, 0], [r * 0.8, h - 0.06]], 9, tint, Mat.Plain).box(x, y + h - 0.035, z, r * 2.7, 0.035, r * 2.7, tint, Mat.Plain);
/** Un grand vase où brûle le feu sacré. */
const brazier = (s: Shape, x: number, z: number) => s.box(x, 0, z, 0.11, 0.16, 0.11, P, Mat.Stone).lathe(x, 0.16, z, [[0.03, 0], [0.075, 0.05], [0.08, 0.08], [0, 0.08]], 8, Tint.Copper, Mat.Plain).lathe(x, 0.24, z, [[0.045, 0], [0.03, 0.05], [0, 0.12]], 6, F, Mat.Plain);
const FANES: Record<Tradition, () => Shape> = {
  // Une ronde de colonnes peintes sur trois marches, deux cônes l'un sur l'autre.
  ronde: () => {
    const s = S().drum(0, 0, 0, 0.72, 0.07, 18, P, Mat.Stone).drum(0, 0.07, 0, 0.62, 0.07, 18, P, Mat.Stone).drum(0, 0.14, 0, 0.36, 0.46, 14, W, Mat.Daub).ringBand(0, 0.24, 0, 0.366, 0.24, 14);
    for (let k = 0; k < 12; k++) { const a = ((k + 0.5) / 12) * Math.PI * 2; column(s, Math.sin(a) * 0.54, 0.14, Math.cos(a) * 0.54, 0.44, 0.034, k % 2 ? T : O); }
    entry(s, 0, 0.14, 0.35, 0.2, 0.34, C, O);
    s.lathe(0, 0.54, 0, [[0.62, 0], [0.7, 0.03], [0.46, 0.26], [0.3, 0.4]], 16, R, Mat.Thatch).lathe(0, 0.9, 0, [[0.27, 0], [0.27, 0.18]], 14, W, Mat.Motif0, true).lathe(0, 1.04, 0, [[0.34, 0], [0.4, 0.03], [0.22, 0.32], [0.06, 0.58], [0, 0.62]], 14, R, Mat.Thatch);
    s.pole([0, 1.6, 0], [0, 1.86, 0], 0.022, Y).lathe(0, 1.78, 0, [[0, 0], [0.05, 0.04], [0, 0.09]], 8, Y, Mat.Plain);
    return brazier(brazier(stairs(s, 0.82, 0.3, 0.14, 3), -0.28, 0.72), 0.28, 0.72).banner(-0.62, 0, 0.4, 0.74, 0.15, 0.36).banner(0.48, 0, 0.4, 0.74, 0.15, 0.36);
  },
  // Une halle à colonnade de troncs sculptés, trois toits étagés et des poteaux dressés.
  longue: () => {
    const s = S().box(0, 0, 0, 1.16, 0.08, 1.24, P, Mat.Stone).box(0, 0.08, 0, 1.04, 0.07, 1.12, P, Mat.Stone);
    for (const x of [-0.45, 0.45]) for (let k = 0; k < 5; k++) column(s, x, 0.15, -0.5 + k * 0.25, 0.4, 0.036, T);
    for (const x of [-0.16, 0.16]) column(s, x, 0.15, 0.5, 0.4, 0.036, T);
    s.box(0, 0.15, -0.06, 0.6, 0.42, 0.8, B, Mat.Planks);
    entry(s, 0, 0.15, 0.34, 0.2, 0.34, C, Y);
    s.frustum(0, 0.54, 0, 1.16, 0.3, 1.26, 0.58, 0.82, R, Mat.Thatch).box(0, 0.8, -0.02, 0.52, 0.26, 0.76, B, Mat.Planks).add(roof(0, 1.02, -0.02, 0.76, 1.02, 0.34, { horn: 0.16, end: [Y, Mat.Motif0] }));
    s.box(0, 1.36, -0.02, 0.2, 0.24, 0.2, B, Mat.Planks).frustum(0, 1.58, -0.02, 0.32, 0.5, 0.32, 0.01, 0.01, R, Mat.Thatch, null);
    for (const e of [-1, 1]) s.box(e * 0.5, 0, 0.72, 0.1, 0.62, 0.1, B, Mat.Logs).box(e * 0.5, 0.62, 0.72, 0.15, 0.16, 0.15, T, Mat.Plain).box(e * 0.5, 0.67, 0.8, 0.1, 0.05, 0.02, Y, Mat.Plain);
    return brazier(brazier(stairs(s, 0.78, 0.34, 0.15, 3), -0.27, 0.74), 0.27, 0.74);
  },
  // Trois terrasses, un escalier droit jusqu'à la chapelle bleue.
  terrasse: () => {
    const s = S();
    let y = 0;
    for (const [w, h] of [[1.36, 0.34], [1.04, 0.32], [0.72, 0.28]]) {
      s.frustum(0, y, 0, w, h, w * 0.94, w - 0.08, w * 0.94 - 0.08, W, Mat.Adobe, [O, Mat.Daub]);
      const z = (w * 0.94) / 2 - 0.018;
      for (let k = 0; k < 5; k++) for (const e of [-1, 1]) s.box(e * (w * 0.1 + (k * w) / 12.5), y, z, 0.045, h * 0.94, 0.05, W, Mat.Daub);
      s.band([-w / 2 + 0.03, y + h - 0.1, z - 0.008], [w / 2 - 0.03, y + h - 0.1, z - 0.008], 0.08, [0, y, -1]);
      teeth(s, 0, y + h, 0, w - 0.09, w * 0.94 - 0.09, [O, Mat.Daub], 0.07, 0.05);
      y += h;
    }
    s.box(0, y, -0.05, 0.44, 0.34, 0.36, T, Mat.Adobe).box(0, y + 0.34, -0.05, 0.5, 0.05, 0.42, O, Mat.Daub);
    arch(s, 0, y, 0.13, 0.15, 0.28, Y);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.frustum(a * 0.21, y + 0.39, -0.05 + b * 0.17, 0.07, 0.11, 0.07, 0.01, 0.01, Y, Mat.Plain, null);
    for (let k = 0; k < 11; k++) s.box(0, 0, 0.94 - k * 0.072, 0.26, (k + 1) * (y / 11.2), 0.075, O, Mat.Daub);
    return brazier(brazier(s, -0.26, 0.86), 0.26, 0.86).banner(-0.56, 0, 0.72, 0.8, 0.15, 0.4).banner(0.42, 0, 0.72, 0.8, 0.15, 0.4);
  },
  // Une pyramide de pierre à degrés, un pavillon à deux toits au sommet.
  pilotis: () => {
    const s = S();
    let y = 0;
    for (const w of [1.3, 1.04, 0.8]) s.box(0, y, 0, w, 0.17, w, P, Mat.Stone).box(0, y + 0.155, 0, w + 0.03, 0.025, w + 0.03, O, Mat.Stone), (y += 0.18);
    for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) s.box(x, y, z, 0.055, 0.36, 0.055, F, Mat.Plain);
    s.box(0, y, -0.02, 0.36, 0.32, 0.36, H, Mat.Daub);
    entry(s, 0, y, 0.16, 0.15, 0.26, F, Y);
    s.frustum(0, y + 0.34, 0, 0.8, 0.16, 0.8, 0.42, 0.42, R, Mat.Leaf).box(0, y + 0.48, 0, 0.34, 0.12, 0.34, F, Mat.Planks).add(roof(0, y + 0.6, 0, 0.54, 0.56, 0.28, { lift: 0.08, ridge: Y, end: [Y, Mat.Motif0] }));
    for (const w of [0.58, 0.45]) for (const a of [-1, 1]) for (const b of [-1, 1]) s.lathe(a * w, w > 0.5 ? 0.18 : 0.36, b * w, [[0.05, 0], [0.06, 0.05], [0.02, 0.12], [0, 0.2]], 7, O, Mat.Plain);
    stairs(s, 0.92, 0.3, y, 9, O, 0.06);
    return brazier(brazier(s, -0.26, 0.84), 0.26, 0.84).banner(-0.56, 0, 0.74, 0.72, 0.15, 0.36).banner(0.42, 0, 0.74, 0.72, 0.15, 0.36);
  },
  // Une grande tente sur un tertre de brique, entourée de pierres levées et de mâts à rubans.
  feutre: () => {
    const s = S().lathe(0, 0, 0, [[0.76, 0], [0.7, 0.16]], 18, W, Mat.Adobe).lathe(0, 0.16, 0, [[0.7, 0], [0, 0.002]], 18, O, Mat.Slab);
    ger(s, 0, 0.16, -0.06, 0.46, 0.44, 0.4);
    s.lathe(0, 1.02, -0.06, [[0.13, 0], [0.15, 0.06], [0.05, 0.16], [0, 0.26]], 9, Y, Mat.Plain);
    for (let k = 0; k < 8; k++) { const a = 0.62 + (k / 7) * (Math.PI * 2 - 1.24); s.frustum(Math.sin(a) * 0.63, 0.14, Math.cos(a) * 0.63, 0.12, 0.3 + 0.14 * hash(k, 3), 0.1, 0.07, 0.06, P, Mat.Stone); }
    for (const e of [-1, 1]) {
      s.pole([e * 0.4, 0.14, 0.56], [e * 0.4, 1.24, 0.56], 0.02, T).lathe(e * 0.4, 1.22, 0.56, [[0.04, 0], [0.05, 0.04], [0, 0.1]], 7, Y, Mat.Plain);
      for (const [k, c] of ([C, O, T] as Tint[]).entries()) s.poly([[e * 0.4, 1.16 - k * 0.12, 0.56], [e * 0.4 + 0.24, 1.1 - k * 0.13, 0.6], [e * 0.4 + 0.22, 1.04 - k * 0.13, 0.6], [e * 0.4, 1.09 - k * 0.12, 0.56]], [e * 0.4, 1, -1], c, Mat.Felt);
    }
    return brazier(brazier(stairs(s, 0.86, 0.32, 0.16, 3, W), -0.26, 0.82), 0.26, 0.82);
  },
  // Une salle de pierre sous son tertre, un cercle de pierres levées devant la porte.
  tertre: () => {
    const s = S().lathe(0, 0, -0.1, [[0.72, 0], [0.68, 0.24]], 18, P, Mat.Stone).lathe(0, 0.22, -0.1, [[0.7, 0], [0.62, 0.16], [0.42, 0.38], [0.2, 0.5]], 18, G, Mat.Turf).lathe(0, 0.66, -0.1, [[0.24, 0], [0.22, 0.36]], 12, P, Mat.Stone).lathe(0, 0.98, -0.1, [[0.28, 0], [0.3, 0.04], [0.02, 0.44]], 12, R, Mat.Turf);
    for (const e of [-1, 1]) s.box(e * 0.2, 0, 0.56, 0.16, 0.5, 0.2, O, Mat.Stone).box(e * 0.36, 0, 0.48, 0.2, 0.34, 0.24, P, Mat.Stone);
    s.box(0, 0.5, 0.56, 0.64, 0.13, 0.24, O, Mat.Stone).box(0, 0, 0.54, 0.24, 0.5, 0.16, D, Mat.Plain).band([-0.3, 0.53, 0.684], [0.3, 0.53, 0.684], 0.08, [0, 0.5, 0]);
    for (const [x, z, h] of [[-0.66, 0.42, 0.44], [0.66, 0.42, 0.5], [-0.52, 0.72, 0.36], [0.52, 0.72, 0.4], [-0.78, 0.06, 0.4], [0.78, 0.06, 0.34]]) s.frustum(x, 0, z, 0.15, h, 0.11, 0.09, 0.07, P, Mat.Stone);
    s.pole([0, 1.4, -0.1], [0, 1.62, -0.1], 0.02, Y);
    return brazier(brazier(s, -0.26, 0.84), 0.26, 0.84);
  },
};

// --- Le grand sanctuaire, du Moyen Âge à la Renaissance (celui des pilotis est dans city-shapes.ts) ---

const GREAT: Record<Exclude<Tradition, 'pilotis'>, () => Shape> = {
  // Trois tours de terre hérissées de bois, des pilastres, des pointes partout.
  ronde: () => {
    const s = S().box(0, 0, 0, 1.36, 0.1, 1.2, W, Mat.Adobe).box(0, 0.1, -0.12, 1.16, 0.62, 0.78, W, Mat.Daub);
    parapet(s, 0, 0.72, -0.12, 1.18, 0.8, 0.09);
    for (let k = 0; k < 7; k++) {
      const x = -0.57 + k * 0.19;
      s.frustum(x, 0.1, 0.3, 0.1, 0.72, 0.13, 0.06, 0.06, W, Mat.Daub), pinnacle(s, x, 0.8, 0.27, 0.085, 0.17), pinnacle(s, x, 0.8, -0.5, 0.07, 0.13);
    }
    for (const [x, h, w] of [[-0.42, 1.2, 0.3], [0, 1.52, 0.36], [0.42, 1.2, 0.3]]) {
      s.frustum(x, 0.1, 0.26, w, h - 0.1, w * 0.86, w * 0.56, w * 0.5, W, Mat.Daub);
      for (let y = 0.36; y < h - 0.1; y += 0.2) { const g = (w / 2) * (1 - (0.44 * (y - 0.1)) / (h - 0.1)); spurs(s, x, y, 0.26 + g * 0.82, g * 1.5, 3, 0.11, 0.017); }
      s.lathe(x, h, 0.26, [[w * 0.3, 0], [w * 0.26, 0.05], [w * 0.1, 0.19], [0.012, 0.28]], 8, W, Mat.Daub).lathe(x, h + 0.25, 0.26, [[0, 0], [0.04, 0.05], [0, 0.11]], 7, O, Mat.Plain);
    }
    for (const x of [-0.21, 0.21]) arch(s, x, 0.1, 0.275, 0.13, 0.36, O);
    entry(s, 0, 0.1, 0.405, 0.18, 0.36, C, O);
    s.band([-0.56, 0.56, 0.274], [0.56, 0.56, 0.274], 0.1, [0, 0.5, 0]);
    // Une case ronde derrière, au toit de chaume : la plus vieille partie.
    s.lathe(0, 0.72, -0.18, [[0.24, 0], [0.23, 0.2]], 12, W, Mat.Motif0, true).cone(0, 0.92, -0.18, 0.32, 0.36, 12, R, Mat.Thatch);
    return stairs(s, 0.72, 0.4, 0.1, 3, O).banner(-0.62, 0.1, 0.5, 0.66, 0.15, 0.36).banner(0.48, 0.1, 0.5, 0.66, 0.15, 0.36);
  },
  // Une nef de pierre à contreforts, une tour et sa flèche.
  longue: () => {
    const s = S().box(0, 0, -0.06, 1.0, 0.08, 1.34, P, Mat.Stone).box(0, 0.08, -0.16, 0.5, 0.62, 1.02, P, Mat.Stone).add(S().gable(0, 0.7, -0.16, 0.6, 1.08, 0.46, R, Mat.Thatch, { end: [P, Mat.Stone], endInset: 0.03, thick: 0.05 }));
    for (const e of [-1, 1]) {
      s.box(e * 0.35, 0.08, -0.16, 0.22, 0.32, 0.96, P, Mat.Stone).poly([[e * 0.48, 0.38, -0.66], [e * 0.48, 0.38, 0.34], [e * 0.24, 0.56, 0.34], [e * 0.24, 0.56, -0.66]], [0, 0, 0], R, Mat.Thatch);
      for (let k = 0; k < 4; k++) {
        const z = -0.56 + k * 0.27;
        s.box(e * 0.48, 0.08, z, 0.08, 0.34, 0.06, O, Mat.Stone).frustum(e * 0.48, 0.42, z, 0.07, 0.12, 0.06, 0, 0, O, Mat.Stone, null).pole([e * 0.47, 0.42, z], [e * 0.25, 0.66, z], 0.018, O);
        if (k < 3) s.box(e * 0.463, 0.16, z + 0.135, 0.012, 0.17, 0.09, D, Mat.Plain).box(e * 0.252, 0.6, z + 0.135, 0.012, 0.08, 0.08, D, Mat.Plain);
      }
    }
    // La tour, ses cloches, sa flèche.
    s.box(0, 0.08, 0.42, 0.42, 1.06, 0.36, P, Mat.Stone);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(a * 0.21, 0.08, 0.42 + b * 0.18, 0.08, 1.12, 0.08, O, Mat.Stone).frustum(a * 0.21, 1.2, 0.42 + b * 0.18, 0.08, 0.2, 0.08, 0, 0, O, Mat.Stone, null);
    for (const y of [0.52, 0.82]) s.box(0, y, 0.42, 0.45, 0.03, 0.39, O, Mat.Stone);
    s.frustum(0, 1.14, 0.42, 0.42, 0.78, 0.36, 0.02, 0.02, R, Mat.Thatch, null).pole([0, 1.86, 0.42], [0, 2.06, 0.42], 0.014, Y).lathe(0, 1.96, 0.42, [[0, 0], [0.04, 0.035], [0, 0.075]], 7, Y, Mat.Plain);
    arch(s, 0, 0.08, 0.6, 0.18, 0.4, O).box(-0.045, 0.08, 0.615, 0.08, 0.28, 0.016, C, Mat.Planks);
    // La rosace, et les ouïes du clocher.
    s.add(S().lathe(0, 0, 0, [[0.09, 0], [0.085, 0.02], [0, 0.02]], 12, O, Mat.Plain).lathe(0, 0.018, 0, [[0.066, 0], [0, 0.01]], 12, T, Mat.Plain)).faces.slice(-60).forEach((f) => { f.v = f.v.map(([x, y, z]): V3 => [x, 0.68 - z, 0.6 + y]); f.n = f.n.map(([x, y, z]): V3 => [x, -z, y]); });
    for (const x of [-0.08, 0.08]) arch(s, x, 0.88, 0.6, 0.07, 0.2, null), s.box(0.215, 0.88, 0.42 + x, 0.012, 0.16, 0.07, D, Mat.Plain);
    return stairs(s, 0.72, 0.42, 0.08, 2, O).banner(-0.4, 0, 0.62, 0.62, 0.14, 0.34).banner(0.3, 0, 0.62, 0.62, 0.14, 0.34);
  },
  // Une cour à arcades, une salle sous sa coupole, deux tours fines.
  terrasse: () => {
    const s = S().box(0, 0, 0, 1.38, 0.09, 1.3, O, Mat.Slab).box(0, 0.09, -0.26, 1.12, 0.52, 0.62, W, Mat.Adobe);
    parapet(s, 0, 0.61, -0.26, 1.14, 0.64, 0.05, [O, Mat.Daub]), teeth(s, 0, 0.66, -0.26, 1.14, 0.64, [O, Mat.Daub], 0.07, 0.07);
    s.lathe(0, 0.61, -0.26, [[0.34, 0], [0.33, 0.2]], 8, O, Mat.Daub);
    for (let k = 0; k < 8; k++) { const a = ((k + 0.5) / 8) * Math.PI * 2; s.box(Math.sin(a) * 0.31, 0.66, -0.26 + Math.cos(a) * 0.31, 0.07, 0.12, 0.07, D, Mat.Plain); }
    cupola(s, 0, 0.79, -0.26, 0.32, 0.44, T, Mat.Plain, 0.06);
    for (const e of [-1, 1]) cupola(s, e * 0.42, 0.61, -0.26, 0.13, 0.17, O, Mat.Daub, 0.05);
    // Le grand arc de la salle, puis les arcades de la cour.
    s.box(0, 0.09, 0.07, 0.42, 0.68, 0.1, W, Mat.Adobe).box(0, 0.77, 0.07, 0.46, 0.04, 0.13, O, Mat.Daub).band([-0.2, 0.62, 0.124], [0.2, 0.62, 0.124], 0.11, [0, 0.5, 0]);
    arch(s, 0, 0.09, 0.115, 0.22, 0.48, T).box(-0.05, 0.09, 0.135, 0.09, 0.32, 0.014, C, Mat.Planks);
    for (const x of [-0.42, 0.42]) arch(s, x, 0.12, 0.055, 0.15, 0.34, T);
    for (const e of [-1, 1]) {
      for (let k = 0; k < 4; k++) s.lathe(e * 0.6, 0.09, 0.14 + k * 0.14, [[0.026, 0], [0.022, 0.24], [0.036, 0.28]], 7, O, Mat.Plain);
      s.box(e * 0.61, 0.37, 0.35, 0.1, 0.05, 0.58, W, Mat.Daub);
      // Les tours.
      s.box(e * 0.62, 0.09, -0.54, 0.17, 0.66, 0.17, W, Mat.Adobe).lathe(e * 0.62, 0.75, -0.54, [[0.075, 0], [0.066, 0.62], [0.1, 0.66], [0.1, 0.72], [0.06, 0.72], [0.055, 0.86]], 9, O, Mat.Daub);
      cupola(s, e * 0.62, 1.6, -0.54, 0.066, 0.1, T, Mat.Plain, 0.02);
      s.ringBand(e * 0.62, 1.0, -0.54, 0.074, 0.09, 9);
    }
    s.lathe(0, 0.09, 0.4, [[0.13, 0], [0.13, 0.07], [0.1, 0.07]], 8, O, Mat.Stone).lathe(0, 0.15, 0.4, [[0.11, 0], [0, 0.002]], 8, E, Mat.Plain);
    return stairs(s, 0.74, 0.4, 0.09, 3, O);
  },
  // Une façade immense percée d'un arc, une coupole vernie, deux tours.
  feutre: () => {
    const s = S().box(0, 0, 0, 1.36, 0.1, 1.26, W, Mat.Adobe, [O, Mat.Slab]).box(0, 0.1, -0.16, 1.1, 0.56, 0.78, W, Mat.Adobe);
    s.box(0, 0.66, -0.16, 1.14, 0.04, 0.82, O, Mat.Daub);
    const c: V3 = [0, 0.4, -0.16];
    s.band([-0.55, 0.5, 0.234], [0.55, 0.5, 0.234], 0.12, c).band([-0.554, 0.5, -0.55], [-0.554, 0.5, 0.23], 0.12, c).band([0.554, 0.5, -0.55], [0.554, 0.5, 0.23], 0.12, c);
    portal(s, 0, 0.3, 0.6, 1.02, 0.1);
    for (const e of [-1, 1]) for (const y of [0.12, 0.36]) arch(s, e * 0.42, y, 0.235, 0.12, 0.2, T);
    s.lathe(0, 0.7, -0.2, [[0.32, 0], [0.32, 0.24]], 16, W, Mat.Motif0, true).lathe(0, 0.94, -0.2, [[0.33, 0], [0.37, 0.12], [0.33, 0.3], [0.2, 0.5], [0.06, 0.62], [0, 0.66]], 16, T, Mat.Plain);
    for (let k = 0; k < 16; k += 2) { const a = (k / 16) * Math.PI * 2; s.pole([Math.sin(a) * 0.37, 1.06, -0.2 + Math.cos(a) * 0.37], [Math.sin(a) * 0.2, 1.445, -0.2 + Math.cos(a) * 0.2], 0.014, O); }
    s.pole([0, 1.58, -0.2], [0, 1.82, -0.2], 0.016, Y).lathe(0, 1.66, -0.2, [[0, 0], [0.04, 0.035], [0, 0.075]], 7, Y, Mat.Plain);
    for (const e of [-1, 1]) {
      s.lathe(e * 0.56, 0.1, 0.32, [[0.105, 0], [0.075, 1.1], [0.11, 1.16], [0.11, 1.24]], 10, W, Mat.Adobe).ringBand(e * 0.56, 0.44, 0.32, 0.1, 0.12, 10).ringBand(e * 0.56, 0.86, 0.32, 0.09, 0.12, 10);
      cupola(s, e * 0.56, 1.34, 0.32, 0.085, 0.13, T, Mat.Plain, 0.04);
      cupola(s, e * 0.42, 0.68, -0.42, 0.12, 0.16, T, Mat.Plain, 0.05);
    }
    return stairs(s, 0.78, 0.44, 0.1, 3, O).banner(-0.36, 0, 0.72, 0.6, 0.14, 0.32).banner(0.26, 0, 0.72, 0.6, 0.14, 0.32);
  },
  // Une haute salle à gradins, une tour ronde coiffée d'ardoise, des pierres levées à l'entrée.
  tertre: () => {
    const s = S().box(0, 0, -0.04, 1.2, 0.08, 1.26, P, Mat.Stone).box(0, 0.08, -0.1, 0.62, 0.66, 0.98, P, Mat.Stone);
    s.add(S().gable(0, 0.72, -0.1, 0.72, 0.94, 0.54, R, Mat.Turf, { end: null, thick: 0.07 }));
    for (const e of [-1, 1]) crow(s, 0, 0.7, -0.1 + e * 0.48, 0.72, 0.68, 6, [P, Mat.Stone], 0.08);
    for (const e of [-1, 1]) for (let k = 0; k < 4; k++) s.frustum(e * 0.35, 0.08, -0.5 + k * 0.27, 0.12, 0.56, 0.08, 0.04, 0.07, O, Mat.Stone);
    s.lathe(0.42, 0.08, 0.26, [[0.21, 0], [0.18, 1.06]], 12, P, Mat.Stone).lathe(0.42, 1.14, 0.26, [[0.21, 0], [0.21, 0.07]], 12, O, Mat.Stone).cone(0.42, 1.21, 0.26, 0.25, 0.58, 12, R, Mat.Turf, 0.03).pole([0.42, 1.76, 0.26], [0.42, 1.96, 0.26], 0.014, Y);
    for (const y of [0.5, 0.94]) s.box(0.42, y, 0.455 - y * 0.02, 0.06, 0.15, 0.03, D, Mat.Plain);
    s.lathe(-0.42, 0.08, 0.26, [[0.16, 0], [0.14, 0.64]], 11, P, Mat.Stone).cone(-0.42, 0.72, 0.26, 0.19, 0.38, 11, R, Mat.Turf, 0.03);
    arch(s, 0, 0.08, 0.41, 0.2, 0.4, O).box(-0.05, 0.08, 0.43, 0.09, 0.28, 0.016, C, Mat.Planks);
    for (const x of [-0.17, 0, 0.17]) s.box(x, 0.74, 0.425, 0.07, 0.17, 0.02, D, Mat.Plain).box(x, 0.72, 0.43, 0.1, 0.02, 0.03, O, Mat.Stone);
    for (const [x, z, h] of [[-0.62, 0.66, 0.4], [0.62, 0.66, 0.44], [-0.34, 0.74, 0.32], [0.34, 0.74, 0.34]]) s.frustum(x, 0, z, 0.14, h, 0.1, 0.09, 0.06, P, Mat.Stone);
    return stairs(s, 0.68, 0.36, 0.08, 2, O).banner(-0.24, 0.08, 0.5, 0.6, 0.13, 0.3).banner(0.14, 0.08, 0.5, 0.6, 0.13, 0.3);
  },
};
/** Le temps est passé par là : de l'herbe entre les pierres, des dalles descellées. */
const weather = (s: Shape) => {
  for (const [x, z, r] of [[-0.6, 0.42, 0.07], [0.54, 0.26, 0.06], [-0.44, 0.58, 0.05], [0.6, -0.3, 0.08], [-0.64, -0.14, 0.06], [0.36, 0.62, 0.05]]) bush(s, x, z, r, r, 0.06);
  return s.box(0.56, 0.06, 0.46, 0.16, 0.06, 0.12, P, Mat.Stone).box(-0.74, 0, 0.52, 0.14, 0.07, 0.11, P, Mat.Stone).box(0.78, 0, 0.34, 0.1, 0.06, 0.13, P, Mat.Stone);
};
/** Le grand sanctuaire du pays (null : celui des pilotis, dans city-shapes.ts). */
export function sanctuaryOf(worn: boolean): Shape | null {
  const { tradition } = kit();
  return tradition === 'pilotis' ? null : worn ? weather(GREAT[tradition]()) : GREAT[tradition]();
}
export const faneOf = (worn: boolean): Shape => (worn ? weather(FANES[kit().tradition]()) : FANES[kit().tradition]());

/** Le palais : une cour, un grand corps, deux ailes, deux tours. Le même plan partout, bâti comme on bâtit dans le pays. */
export function palaceOf(): Shape {
  const { tradition: t, fine } = kit(), s = S().box(0, 0, -0.02, 1.4, 0.09, 1.14, P, Mat.Stone);
  body(s, 0, 0.09, -0.24, 0.66, 0.72, 0.5, fine).add(roof(0, 0.81, 0, 0.66, 0.84, 0.34, { solid: true, horn: 0.14, ridge: Y }).turn().move(0, 0, -0.24));
  for (const e of [-1, 1]) {
    body(s, e * 0.47, 0.09, -0.12, 0.32, 0.4, 0.62, fine).add(roof(e * 0.47, 0.49, -0.12, 0.44, 0.74, 0.24, { solid: true, horn: 0.08 }));
    pane(pane(s, e * 0.47, 0.2, 0.195, 0.12, 0.16), e * 0.2, 0.5, 0.015, 0.11, 0.17);
    // Les tours d'angle, derrière.
    s.box(e * 0.56, 0.09, -0.46, 0.24, 1.0, 0.24, fine[0], fine[1]).box(e * 0.56, 1.06, -0.46, 0.29, 0.05, 0.29, O, Mat.Stone).box(e * 0.56, 0.78, -0.335, 0.08, 0.15, 0.02, D, Mat.Plain);
    hip(s, e * 0.56, 1.11, -0.46, 0.36, 0.24, 0.36).banner(e * 0.56, 1.34, -0.46, 0.42, 0.2, 0.18);
  }
  pane(s, 0, 0.5, 0.015, 0.12, 0.18);
  // Le porche.
  for (const x of [-0.16, 0.16]) s.box(x, 0.09, 0.2, 0.06, 0.36, 0.06, t === 'pilotis' ? F : O, Mat.Plain);
  s.add(roof(0, 0.45, 0.1, 0.52, 0.42, 0.18, { solid: t !== 'terrasse' && t !== 'ronde', horn: 0.07, ridge: Y }));
  entry(s, 0, 0.09, 0.015, 0.2, 0.33, C, O);
  // Le mur de la cour, ses piliers, la garde.
  for (const e of [-1, 1]) {
    s.box(e * 0.43, 0.09, 0.5, 0.52, 0.16, 0.06, fine[0], fine[1]).box(e * 0.43, 0.25, 0.5, 0.54, 0.025, 0.08, O, Mat.Stone);
    s.box(e * 0.17, 0.09, 0.5, 0.1, 0.34, 0.1, O, Mat.Stone).lathe(e * 0.17, 0.43, 0.5, [[0.02, 0], [0.05, 0.05], [0, 0.1]], 7, Y, Mat.Plain).box(e * 0.68, 0.09, 0.5, 0.09, 0.26, 0.09, O, Mat.Stone);
    s.banner(e * 0.3 - 0.06, 0.09, 0.42, 0.62, 0.15, 0.36);
    bush(s, e * 0.46, 0.34, 0.09, 0.13, 0.09), bush(s, e * 0.3, 0.3, 0.055, 0.08, 0.09);
  }
  return stairs(s, 0.68, 0.3, 0.09, 2, O);
}
