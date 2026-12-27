import { hash } from '../core/hash';
import { crate, kit, sack } from './city-parts';
import { Mat } from './materials';
import { MANNERS, block, car, crane, floor, lamp, lattice, manor, rod, sawtooth, tank, vault } from './modern-parts';
import { A, B, D, F, G, H, K, L, M, N, O, P, S, X, Y, type Shape } from './shape';

/**
 * Ce qu'une ville renouvelée range et montre depuis les Lumières : ses silos, son magasin, son charbon et son acier en tas, ses réverbères.
 * Les réserves ont une forme par niveau (0 : vide, 4 : pleine), comme les autres (voir city-shapes.ts).
 */

/** Un coin de cour, avec ses trois murets. */
const pen = (s: Shape) => floor(s, 0, 0, 0.94, 0.9, N, Mat.Slab, 0.02).box(0, 0, -0.4, 0.94, 0.24, 0.07, N, Mat.Slab).box(-0.44, 0, 0, 0.07, 0.2, 0.8, N, Mat.Slab).box(0.44, 0, 0, 0.07, 0.2, 0.8, N, Mat.Slab);

/** Le charbon : un tas noir et mat, quelques gros morceaux au pied. */
export const coal = (level: number) => {
  const s = pen(S());
  if (level) s.lathe(0, 0.02, -0.02, [[0.38, 0], [0.31, 0.06 * level], [0.13, 0.11 * level + 0.02], [0, 0.12 * level + 0.03]], 9, D, Mat.Stone);
  for (let k = 0; k < level * 3; k++) {
    const a = k * 2.4 + 0.6, r = 0.24 + 0.12 * hash(k, 21);
    s.lathe(Math.cos(a) * r, 0.02, Math.sin(a) * r, [[0.06, 0], [0.045, 0.05], [0, 0.07]], 5, k % 3 ? D : L, Mat.Stone);
  }
  return level ? rod(s, [0.28, 0.02, 0.36], [0.12, 0.34, 0.1], 0.012, B).box(0.3, 0.02, 0.38, 0.1, 0.02, 0.09, M, Mat.Plain) : s;
};
/** La fonte et l'acier : des poutres en croix, un rang par quart. */
export const beams = (tint = M) => (level: number) => {
  const s = floor(S(), 0, 0, 0.94, 0.9, N, Mat.Slab, 0.02);
  for (const x of [-0.3, 0.3]) s.box(x, 0.02, 0, 0.06, 0.05, 0.84, B, Mat.Planks);
  for (let k = 0; k < level; k++)
    for (let j = 0; j < 4; j++) {
      const at = -0.3 + j * 0.2, y = 0.07 + k * 0.1;
      if (k % 2) s.box(at, y, 0, 0.1, 0.022, 0.8, tint, Mat.Plain).box(at, y + 0.022, 0, 0.026, 0.05, 0.8, tint, Mat.Plain).box(at, y + 0.07, 0, 0.1, 0.022, 0.8, tint, Mat.Plain);
      else s.box(0, y, at, 0.84, 0.022, 0.1, tint, Mat.Plain).box(0, y + 0.022, at, 0.84, 0.05, 0.026, tint, Mat.Plain).box(0, y + 0.07, at, 0.84, 0.022, 0.1, tint, Mat.Plain);
    }
  return s;
};
/** Le ciment : des sacs sur des palettes. */
export const cement = (level: number) => {
  const s = floor(S(), 0, 0, 0.94, 0.9, N, Mat.Slab, 0.02);
  for (const x of [-0.22, 0.22]) s.box(x, 0.02, 0, 0.4, 0.05, 0.7, B, Mat.Planks);
  for (let k = 0; k < level * 6; k++) {
    const row = Math.floor(k / 6), x = (k % 2 ? 0.22 : -0.22) + 0.02 * (hash(k, 22) - 0.5), z = -0.23 + (Math.floor(k / 2) % 3) * 0.23;
    s.frustum(x, 0.07 + row * 0.1, z, 0.36, 0.1, 0.2, 0.33, 0.17, k % 5 ? O : H, Mat.Felt);
  }
  return s;
};
/** Le pétrole : des fûts debout, rouges et noirs. */
export const drums = (level: number) => {
  const s = floor(S(), 0, 0, 0.94, 0.9, N, Mat.Slab, 0.02);
  for (let k = 0; k < level * 3; k++) {
    const x = -0.3 + (k % 4) * 0.2, z = -0.26 + Math.floor(k / 4) * 0.25;
    s.lathe(x, 0.02, z, [[0.085, 0], [0.085, 0.26], [0, 0.265]], 9, k % 4 === 1 ? L : k % 3 ? F : K, Mat.Plain).lathe(x, 0.14, z, [[0.092, 0], [0.092, 0.02]], 9, D, Mat.Plain);
  }
  return s;
};
/** Les machines : des caisses à claire-voie, et ce qui dépasse. */
export const engines = (level: number) => {
  const s = floor(S(), 0, 0, 0.94, 0.9, N, Mat.Slab, 0.02);
  for (const [k, [x, z, y]] of ([[-0.23, -0.2, 0], [0.22, -0.18, 0], [-0.2, 0.22, 0], [-0.1, -0.16, 0.3]] as const).entries()) if (k < level) crate(s, x, z, 0.35 - 0.02 * k, 0.02 + y, k % 2 ? O : B);
  return level > 1 ? rod(s, [0.24, 0.16, 0.2], [0.24, 0.16, 0.34], 0.13, M, Mat.Plain, 12).box(0.24, 0.02, 0.27, 0.24, 0.06, 0.2, D, Mat.Plain) : s;
};

/** Les silos d'une ville à tracteurs : la fente vitrée dit jusqu'où monte le grain. */
export const elevator = (level: number) => {
  const { tradition } = kit(), s = floor(S(), 0, 0.04, 1.24, 1.06, N, Mat.Slab);
  for (const [x, z] of [[-0.36, -0.12], [0.04, -0.12]] as const) {
    tank(s, x, z, 0.2, 0.94, x < 0 ? H : O);
    for (const y of [0.22, 0.46, 0.7]) s.lathe(x, y, z, [[0.205, 0], [0.205, 0.018]], 14, M, Mat.Plain);
    s.box(x, 0.08, z + 0.198, 0.11, 0.82, 0.02, D, Mat.Plain);
    if (level) s.box(x, 0.09, z + 0.206, 0.085, 0.2 * level, 0.02, Y, Mat.Plain);
  }
  s.box(0.36, 0, -0.14, 0.2, 1.22, 0.24, N, Mat.Slab).gable(0.36, 1.22, -0.14, 0.25, 0.3, 0.1, M, Mat.Sheet);
  s.box(-0.02, 1.02, -0.12, 0.72, 0.06, 0.09, M, Mat.Sheet);
  for (const y of [0.4, 0.7, 1]) s.box(0.36, y, -0.012, 0.08, 0.1, 0.012, X, Mat.Curtain);
  // Le guichet du peseur, une remorque qui attend, et des sacs quand il y en a trop.
  manor(s, MANNERS[tradition], 0.4, 0.3, 0.28, 0.2, 0.26, 1);
  if (level > 2) sack(sack(sack(s, -0.3, 0.32, 0.06), -0.17, 0.36, 0.055), -0.24, 0.42, 0.05);
  return car(s, 0.02, 0.34, F, true, 1.3);
};
/** Le magasin des réserves : de la brique, des portes hautes, un quai de chargement et sa grue. */
export const depot = () => {
  const m = MANNERS[kit().tradition], s = floor(S(), 0, 0.03, 1.22, 0.94, P, Mat.Stone);
  block(s, 0, 0, -0.14, 1.12, 0.44, 0.56, m.wall, 1, m.base);
  sawtooth(s, 0, 0.44, -0.14, 1.12, 0.56, 4, 0.16);
  s.box(0, 0.02, 0.22, 1.12, 0.09, 0.16, N, Mat.Slab).box(0, 0.35, 0.22, 1.16, 0.03, 0.22, M, Mat.Sheet);
  for (const x of [-0.36, 0, 0.36]) s.box(x, 0.11, 0.142, 0.22, 0.22, 0.02, D, Mat.Plain);
  for (const x of [-0.55, -0.18, 0.18, 0.55]) s.box(x, 0.11, 0.3, 0.022, 0.24, 0.022, M, Mat.Plain);
  return crate(crate(s, -0.18, 0.24, 0.1, 0.11), 0.19, 0.24, 0.12, 0.11, O);
};
/** Un entrepôt de tôle et ses conteneurs. */
export const hangar = () => {
  const s = floor(S(), 0, 0.03, 1.22, 0.94, A);
  vault(s.box(-0.12, 0, -0.14, 0.92, 0.28, 0.58, H, Mat.Sheet), -0.12, 0.28, -0.14, 0.92, 0.58, 0.18, M, Mat.Sheet, [H, Mat.Sheet]);
  for (const x of [-0.36, 0.1]) s.box(x, 0, 0.155, 0.28, 0.26, 0.015, D, Mat.Sheet);
  for (const [x, y, z, c] of [[0.48, 0, -0.24, F], [0.48, 0.13, -0.24, Y], [0.48, 0, 0.02, L], [-0.3, 0, 0.36, K]] as const) s.box(x, y + 0.015, z, x > 0 ? 0.14 : 0.32, 0.125, x > 0 ? 0.24 : 0.13, c, Mat.Sheet);
  return s;
};
/** Une grue de fer, au bord du quai. */
export const gantry = () => crane(lattice(floor(S(), 0, 0, 0.7, 0.7, N, Mat.Slab, 0.05), 0, 0.05, 0, 0.3, 0.2, 0.7, 3, F, 0.02), 0, 0, 0.95, 0.62, F);

/** Un réverbère, puis un lampadaire. */
export const gaslight = () => S().lathe(0, 0, 0, [[0.09, 0], [0.05, 0.08], [0.03, 0.12]], 7, D, Mat.Plain).pole([0, 0.1, 0], [0, 0.82, 0], 0.022, D).box(0, 0.8, 0, 0.13, 0.16, 0.13, Y, Mat.Plain).frustum(0, 0.96, 0, 0.18, 0.08, 0.18, 0.03, 0.03, D, Mat.Plain).pole([-0.09, 0.72, 0], [0.09, 0.72, 0], 0.012, D);
export const streetlight = () => S().pole([0, 0, 0], [0, 1.05, 0], 0.022, M).pole([0, 1.05, 0], [0.2, 1.12, 0.02], 0.016, M).box(0.2, 1.08, 0.02, 0.16, 0.035, 0.07, Y, Mat.Plain);
/** Devant un atelier où plus personne ne vient : une barrière et des planches en croix. */
export const barrier = () => {
  const s = S();
  for (const x of [-0.42, 0.42]) s.box(x, 0, 0, 0.07, 0.34, 0.07, N, Mat.Slab);
  s.box(0, 0.22, 0.01, 0.8, 0.08, 0.03, H, Mat.Plain);
  for (const x of [-0.27, 0, 0.27]) s.box(x, 0.222, 0.016, 0.11, 0.076, 0.03, F, Mat.Plain);
  return s.pole([-0.32, 0.04, 0.05], [0.3, 0.4, 0.05], 0.022, B).pole([0.32, 0.04, 0.06], [-0.3, 0.4, 0.06], 0.022, B);
};
/** Un banc sous sa lampe, un massif de fleurs. */
export const bench = () => lamp(S(), 0.34, 0, 0.5).box(-0.05, 0.12, 0, 0.6, 0.03, 0.17, B, Mat.Planks).box(-0.05, 0.16, -0.08, 0.6, 0.12, 0.025, B, Mat.Planks).box(-0.28, 0, 0, 0.03, 0.12, 0.15, D, Mat.Plain).box(0.18, 0, 0, 0.03, 0.12, 0.15, D, Mat.Plain);
export const flowerbed = (seed: number) => () => {
  const s = S().lathe(0, 0, 0, [[0.47, 0], [0.46, 0.05], [0.42, 0.05]], 14, O, Mat.Stone).lathe(0, 0.02, 0, [[0.42, 0], [0.4, 0.05], [0, 0.09]], 12, G, Mat.Turf);
  for (let k = 0; k < 26; k++) {
    const r = 0.38 * Math.sqrt((k + 0.4) / 26), a = k * 2.4;
    s.box(Math.cos(a) * r, 0.07 + 0.03 * (1 - r), Math.sin(a) * r, 0.055, 0.045, 0.055, r < 0.17 ? Y : (k + seed) % 3 ? F : H, Mat.Plain);
  }
  return s;
};
