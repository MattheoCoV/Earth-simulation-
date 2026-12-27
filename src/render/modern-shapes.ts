import type { EdificeId } from '../modern/ids';
import type { Tradition } from '../society/culture';
import { Mat } from './materials';
import { MANNERS, ball, barn, block, car, crane, floor, heap, jitter, lamp, lattice, manor, plane, rails, rod, sawtooth, sign, tank, tower, train, tree, vault, type Manner } from './modern-parts';
import { A, B, C, D, F, G, H, K, L, M, N, O, P, S, T, W, X, Y, E, type Shape } from './shape';
import { WONDER_SHAPES } from './wonder-shapes';

/**
 * Les bâtiments des temps modernes, et les maisons d'une ville qui a grandi (voir modern/edifices.ts, qui dit à quoi ils servent).
 * Mêmes règles que les monuments : x vers la droite, y vers le haut, la façade vers +z ; au plus 2,2 de large et 2 de haut.
 * Les murs, les toits, les portes et les cheminées viennent du pays (voir MANNERS) ; les machines sont les mêmes partout.
 */
export type ModernHome = 'facade' | 'rangee' | 'immeuble' | 'residence' | 'verre' | 'jardin';
/** Une par âge, des Lumières aux étoiles. */
export const MODERN_HOMES: ModernHome[] = ['facade', 'rangee', 'immeuble', 'residence', 'verre', 'jardin'];
/** Au cœur de la ville : là où l'on commande, et là où l'on garde le grain (voir hallKind et granaryKind dans village.ts). */
export type ModernHeart = 'mairie' | 'cooperative';
export const MODERN_HEARTS: ModernHeart[] = ['mairie', 'cooperative'];

/** Où sortent les fumées et les flammes : [x, hauteur, z, force]. Rempli en dessinant (voir stacksOf). */
export type Vent = [number, number, number, number];
let vents: Vent[] = [];
/** Une cheminée du pays, et sa fumée. */
const stack = (s: Shape, m: Manner, x: number, z: number, h: number, r = 0.05, force = 1) => {
  m.stack(s, x, z, h, r);
  vents.push([x, h + 0.02, z, force]);
  return s;
};
/** Une cheminée de tôle, la même partout. */
const pipe = (s: Shape, x: number, z: number, h: number, r = 0.025, force = 0.5, tint = M) => {
  rod(s, [x, 0, z], [x, h, z], r, tint, Mat.Plain, 7);
  vents.push([x, h + 0.02, z, force]);
  return s;
};
const yard = (s: Shape, w: number, d: number, tint = P, mat = Mat.Stone) => floor(s, 0, 0, w, d, tint, mat);

export const EDIFICE_SHAPES: Record<EdificeId, (m: Manner) => Shape> = {
  // --- XVIIe siècle ---
  // Un long corps à deux étages, un pavillon au milieu, et les pièces de drap qui sèchent dans la cour.
  manufacture: (m) => {
    const s = yard(S(), 2.1, 1.5);
    manor(s, m, -0.62, -0.3, 0.8, 0.46, 0.5, 2);
    manor(s, m, 0.62, -0.3, 0.8, 0.46, 0.5, 2);
    const y = manor(s, m, 0, -0.26, 0.5, 0.64, 0.6, 3);
    m.pride(s, 0, y - 0.1, -0.26, 0.13);
    m.gate(s, 0, 0.05, 0.2, 0.26);
    for (const [k, x] of [-0.8, -0.5, 0.5, 0.8].entries()) {
      s.pole([x - 0.12, 0, 0.42], [x - 0.12, 0.3, 0.42], 0.012).pole([x + 0.12, 0, 0.42], [x + 0.12, 0.3, 0.42], 0.012);
      s.poly([[x - 0.12, 0.06, 0.42], [x + 0.12, 0.06, 0.42], [x + 0.12, 0.29, 0.42], [x - 0.12, 0.29, 0.42]], [x, 0, 0], [T, C, O, C][k], Mat.Felt);
    }
    return s;
  },
  academie: (m) => {
    const s = yard(S(), 1.7, 1.6);
    manor(s, m, -0.45, -0.1, 0.5, 0.56, 0.9, 2);
    manor(s, m, 0.45, -0.1, 0.5, 0.56, 0.9, 2);
    block(s, 0, 0, -0.14, 0.56, 0.7, 0.8, m.wall, 2, m.base);
    // La salle ronde des séances, et sa lunette pointée vers le ciel.
    s.drum(0, 0.7, -0.14, 0.27, 0.16, 14, m.wall[0], Mat.Plain).dome(0, 0.86, -0.14, 0.28, 0.27, 14, G, Mat.Plain).box(0, 0.9, 0.02, 0.07, 0.2, 0.16, D, Mat.Plain);
    rod(s, [0, 0.95, -0.02], [0.1, 1.2, 0.26], 0.03, Y, Mat.Plain, 7);
    for (const x of [-0.2, -0.07, 0.07, 0.2]) s.lathe(x, 0.05, 0.36, [[0.035, 0], [0.028, 0.03], [0.026, 0.36], [0.04, 0.4]], 8, O, Mat.Plain);
    s.box(0, 0.45, 0.32, 0.54, 0.06, 0.16, O, Mat.Plain).box(0, 0, 0.36, 0.6, 0.05, 0.3, P, Mat.Stone);
    m.gate(s, 0, 0.27, 0.16, 0.28);
    return tree(tree(s, -0.6, 0.62), 0.6, 0.62);
  },
  arsenal: (m) => {
    const s = yard(S(), 2, 1.7);
    manor(s, m, 0, -0.5, 1.5, 0.42, 0.5, 2);
    for (const x of [-0.85, 0.85]) s.box(x, 0, 0.1, 0.12, 0.34, 1.4, m.base[0], m.base[1]);
    for (const x of [-0.55, 0.55]) s.box(x, 0, 0.78, 0.6, 0.34, 0.12, m.base[0], m.base[1]);
    m.gate(s, 0, 0.76, 0.24, 0.3);
    for (let k = 0; k < 5; k++) rod(s, [-0.55 + k * 0.18, 0.08, 0.12], [-0.55 + k * 0.18, 0.12, 0.42], 0.032, D, Mat.Plain, 7);
    for (const [x, y, z] of [[0.5, 0.04, 0.3], [0.58, 0.04, 0.3], [0.5, 0.04, 0.38], [0.58, 0.04, 0.38], [0.54, 0.1, 0.34]]) ball(s, x, y, z, 0.042, D);
    return stack(s, m, 0.62, -0.18, 0.86, 0.045, 0.5);
  },
  caserne: (m) => {
    const s = yard(S(), 2.1, 1.8, W, Mat.Daub);
    manor(s, m, 0, -0.6, 1.9, 0.6, 0.42, 3);
    manor(s, m, -0.78, 0.18, 0.36, 0.5, 1, 2);
    manor(s, m, 0.78, 0.18, 0.36, 0.5, 1, 2);
    m.gate(s, 0, -0.38, 0.22, 0.3);
    s.banner(0, 0, 0.1, 0.95, 0.26, 0.24);
    // Les guérites rayées, et une section au garde-à-vous.
    for (const x of [-0.42, 0.42]) s.box(x, 0, 0.72, 0.13, 0.26, 0.13, T, Mat.Plain).frustum(x, 0.26, 0.72, 0.17, 0.08, 0.17, 0.02, 0.02, D, Mat.Plain).box(x, 0.02, 0.79, 0.07, 0.2, 0.01, D, Mat.Plain);
    for (let k = 0; k < 10; k++) s.box(-0.28 + (k % 5) * 0.14, 0, 0.3 + Math.floor(k / 5) * 0.14, 0.05, 0.15, 0.05, C, Mat.Plain);
    return s;
  },
  // Un temple, mais pour l'argent : des colonnes tout autour, et de longues marches.
  bourse: (m) => {
    const s = S().box(0, 0, 0, 1.6, 0.06, 1.7, P, Mat.Stone).box(0, 0.06, 0, 1.46, 0.06, 1.56, P, Mat.Stone);
    block(s, 0, 0.12, 0, 0.9, 0.62, 1.05, m.wall, 2, m.base);
    for (let k = 0; k < 6; k++) for (const e of [-1, 1]) s.lathe(-0.6 + k * 0.24, 0.12, e * 0.66, [[0.045, 0], [0.036, 0.04], [0.032, 0.5], [0.052, 0.56]], 8, O, Mat.Plain);
    for (let k = 1; k < 5; k++) for (const e of [-1, 1]) s.lathe(e * 0.6, 0.12, -0.66 + k * 0.264, [[0.045, 0], [0.036, 0.04], [0.032, 0.5], [0.052, 0.56]], 8, O, Mat.Plain);
    s.box(0, 0.68, 0, 1.36, 0.1, 1.48, O, Mat.Plain).band([-0.66, 0.69, 0.745], [0.66, 0.69, 0.745], 0.08, [0, 0, 0]);
    m.roof(s, 0, 0.78, 0, 1.0, 1.1);
    m.gate(s, 0, 0.54, 0.2, 0.4);
    return s;
  },
  cafe: (m) => {
    const s = yard(S(), 1.7, 1.5);
    manor(s, m, 0, -0.3, 1.1, 0.7, 0.7, 3);
    s.box(0, 0.05, 0.055, 0.94, 0.24, 0.02, X, Mat.Plain).box(0, 0.05, 0.07, 0.16, 0.24, 0.02, D, Mat.Plain);
    s.poly([[-0.56, 0.36, 0.06], [0.56, 0.36, 0.06], [0.56, 0.27, 0.42], [-0.56, 0.27, 0.42]], [0, 0, 0], C, Mat.Felt);
    for (const x of [-0.6, -0.2, 0.2, 0.6]) {
      s.drum(x, 0.1, 0.52, 0.075, 0.015, 9, O, Mat.Plain).pole([x, 0, 0.52], [x, 0.1, 0.52], 0.01, D);
      for (const e of [-1, 1]) s.box(x + e * 0.12, 0, 0.52, 0.05, 0.07, 0.05, B, Mat.Plain);
    }
    return lamp(lamp(s, -0.76, 0.3), 0.76, 0.3);
  },
  gazette: (m) => {
    const s = yard(S(), 1.5, 1.4);
    const y = manor(s, m, 0, -0.2, 1.1, 0.74, 0.8, 3);
    sign(s, 0, 0.46, 0.22, 0.9, 0.12, T);
    s.box(-0.28, 0.06, 0.205, 0.36, 0.3, 0.02, X, Mat.Plain);
    m.gate(s, 0.3, 0.21, 0.18, 0.28);
    // Les rouleaux de papier et les paquets du matin.
    for (const [x, z] of [[-0.5, 0.46], [-0.36, 0.48], [-0.43, 0.58]]) rod(s, [x, 0.06, z - 0.08], [x, 0.06, z + 0.08], 0.06, H, Mat.Plain, 9);
    for (let k = 0; k < 6; k++) s.box(0.35 + (k % 3) * 0.12, Math.floor(k / 3) * 0.05, 0.56, 0.1, 0.05, 0.08, H, Mat.Plain);
    return stack(s, m, 0.4, -0.44, y + 0.12, 0.03, 0.2);
  },

  // --- XVIIIe siècle ---
  // Le chevalement et sa roue, le bâtiment de la machine, le terril.
  mine: (m) => {
    const s = yard(S(), 1.9, 1.7, A, Mat.Daub);
    lattice(s, 0.1, 0, 0.1, 0.42, 0.2, 0.86, 4, B, 0.022);
    s.box(0.1, 0.86, 0.1, 0.26, 0.04, 0.26, B, Mat.Planks);
    for (const e of [-0.05, 0.05]) for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2, b = ((k + 1) / 10) * Math.PI * 2, at = (t: number): [number, number, number] => [0.1 + e, 1.02 + Math.sin(t) * 0.14, 0.1 + Math.cos(t) * 0.14];
      s.pole(at(a), at(b), 0.012, D);
      if (k % 2) s.pole([0.1 + e, 1.02, 0.1], at(a), 0.006, D);
    }
    s.pole([0.1, 1.1, 0.02], [-0.42, 0.4, -0.42], 0.007, D);
    manor(s, m, -0.55, -0.45, 0.6, 0.36, 0.5, 1);
    stack(s, m, -0.8, -0.05, 0.95, 0.045, 0.6);
    heap(heap(s, 0.72, -0.4, 0.42, 0.42, D), 0.86, 0.02, 0.24, 0.2, A);
    rails(s, 0.1, 0.25, 0.86, 0.1);
    for (const z of [0.44, 0.62]) s.frustum(0.1, 0.03, z, 0.09, 0.09, 0.12, 0.13, 0.15, B, Mat.Planks, [D, Mat.Daub]);
    return s;
  },
  hautfourneau: (m) => {
    const s = yard(S(), 1.8, 1.7, A, Mat.Daub);
    s.frustum(0, 0, -0.1, 0.62, 0.3, 0.62, 0.56, 0.56, P, Mat.Stone).lathe(0, 0.3, -0.1, [[0.27, 0], [0.3, 0.16], [0.2, 0.6], [0.17, 0.78], [0.21, 0.84], [0, 0.84]], 12, K, Mat.Brick);
    for (const y of [0.42, 0.66, 0.88]) s.lathe(0, y, -0.1, [[0.32 - (y - 0.4) * 0.24, 0], [0.32 - (y - 0.4) * 0.24, 0.03]], 12, D, Mat.Plain);
    vents.push([0, 1.18, -0.1, 1.4]);
    // La coulée.
    s.box(0, 0, 0.215, 0.2, 0.18, 0.02, D, Mat.Plain).box(0, 0.02, 0.23, 0.1, 0.1, 0.02, Y, Mat.Plain).box(0, 0.016, 0.45, 0.05, 0.012, 0.46, Y, Mat.Plain).box(0.14, 0.016, 0.62, 0.3, 0.012, 0.05, F, Mat.Plain);
    // Le plan incliné par où l'on charge.
    s.poly([[0.86, 0.04, -0.34], [0.86, 0.04, -0.2], [0.14, 1.04, -0.08], [0.14, 1.04, -0.2]], [0, 0, 0], B, Mat.Planks);
    for (const t of [0.25, 0.55, 0.8]) s.pole([0.86 - 0.72 * t, 0, -0.24], [0.86 - 0.72 * t, 1.0 * t, -0.2], 0.018);
    manor(s, m, -0.6, 0.1, 0.44, 0.3, 0.9, 1);
    stack(s, m, -0.42, -0.6, 1.25, 0.05, 1);
    return heap(heap(s, 0.66, 0.42, 0.22, 0.18, D), 0.36, 0.66, 0.16, 0.12, F);
  },
  filature: (m) => {
    const s = yard(S(), 2, 1.5);
    const y = manor(s, m, -0.05, -0.12, 1.5, 0.86, 0.62, 5);
    // La tour de l'escalier, pour que cinq cents personnes montent sans se croiser.
    block(s, 0.3, 0, 0.26, 0.24, 1.02, 0.2, m.wall, 5, m.base);
    m.pride(s, 0.3, 1.02, 0.26, 0.12);
    m.gate(s, -0.3, 0.2, 0.2, 0.24);
    stack(s, m, 0.84, -0.3, y + 0.35, 0.055, 1);
    barn(s, m, -0.6, 0.52, 0.5, 0.2, 0.3, 0.1);
    for (const [x, z] of [[0.62, 0.5], [0.75, 0.52], [0.68, 0.62]]) s.box(x, 0, z, 0.12, 0.12, 0.09, O, Mat.Felt);
    return s;
  },
  // Une cour, des écuries, une malle jaune prête à partir.
  relaisposte: (m) => {
    const s = yard(S(), 1.8, 1.6, W, Mat.Daub);
    manor(s, m, 0, -0.5, 1.4, 0.5, 0.44, 2);
    barn(s, m, -0.7, 0.2, 0.34, 0.28, 0.9);
    m.gate(s, 0, -0.27, 0.24, 0.3);
    s.box(0.2, 0.08, 0.36, 0.2, 0.17, 0.32, Y, Mat.Plain).box(0.2, 0.25, 0.36, 0.16, 0.03, 0.28, D, Mat.Plain).box(0.2, 0.15, 0.36, 0.206, 0.06, 0.12, X, Mat.Plain);
    for (const x of [0.09, 0.31]) for (const z of [0.25, 0.48]) rod(s, [x - 0.01, 0.06, z], [x + 0.01, 0.06, z], 0.06, D, Mat.Plain, 9);
    for (const x of [0.14, 0.26]) s.box(x, 0.08, 0.68, 0.06, 0.09, 0.2, B, Mat.Plain).box(x, 0.15, 0.79, 0.04, 0.1, 0.05, B, Mat.Plain), [0.6, 0.76].forEach((z) => s.pole([x, 0, z], [x, 0.09, z], 0.012, B));
    s.pole([0.72, 0, 0.5], [0.72, 0.4, 0.5], 0.016).box(0.72, 0.34, 0.5, 0.2, 0.12, 0.02, Y, Mat.Plain);
    return s;
  },

  // --- XIXe siècle ---
  usine: (m) => {
    const s = yard(S(), 2.1, 1.7, A, Mat.Daub);
    block(s, -0.2, 0, -0.2, 1.5, 0.34, 0.95, m.wall, 1);
    sawtooth(s, -0.2, 0.34, -0.2, 1.5, 0.95, 5);
    manor(s, m, 0.78, 0, 0.4, 0.54, 0.6, 2);
    m.gate(s, -0.2, 0.28, 0.22, 0.24);
    stack(stack(s, m, 0.72, -0.56, 1.5, 0.06, 1.3), m, 0.96, -0.6, 1.25, 0.05, 0.8);
    rails(s, -0.75, 0.3, 0.84);
    s.box(-0.75, 0.04, 0.6, 0.13, 0.12, 0.24, B, Mat.Planks);
    for (const x of [-0.35, -0.2, 0.05]) s.box(x, 0, 0.62, 0.11, 0.1, 0.11, B, Mat.Planks);
    return heap(s, 0.5, 0.62, 0.2, 0.16);
  },
  acierie: (m) => {
    const s = yard(S(), 2.2, 1.8, A, Mat.Daub);
    barn(s, m, -0.3, -0.2, 0.7, 0.5, 1.2, 0.2);
    barn(s, m, 0.38, -0.2, 0.64, 0.4, 1.2, 0.18);
    s.box(-0.3, 0.68, -0.2, 0.2, 0.09, 1.0, L, Mat.Sheet);
    // Par la grande porte, on voit le métal couler.
    s.box(-0.3, 0, 0.41, 0.4, 0.4, 0.02, D, Mat.Plain).box(-0.3, 0.06, 0.425, 0.16, 0.24, 0.01, Y, Mat.Plain).box(0.38, 0, 0.41, 0.34, 0.26, 0.02, D, Mat.Plain).box(0.38, 0.02, 0.425, 0.3, 0.04, 0.01, F, Mat.Plain);
    vents.push([-0.3, 0.86, -0.2, 1.2]);
    for (const [x, h] of [[0.86, 1.45], [0.98, 1.3]]) stack(s, m, x, -0.5, h, 0.05, 1.2);
    stack(s, m, 0.9, -0.12, 1.15, 0.05, 0.8);
    for (let k = 0; k < 5; k++) s.box(-0.6 + k * 0.05, 0.015 + (k % 2) * 0.03, 0.66, 0.035, 0.03, 0.4, M, Mat.Plain);
    crane(s, 0.7, 0.5, 0.55, 0.32, M);
    return heap(s, -0.9, -0.5, 0.18, 0.18);
  },
  // Une nef de fer et de verre, un corps de pierre avec l'horloge, et le train sous la verrière.
  gare: (m) => {
    const s = yard(S(), 2.2, 2, P, Mat.Slab);
    vault(s, 0, 0.3, -0.36, 1.1, 1.24, 0.5, X, Mat.Curtain, [X, Mat.Curtain]);
    for (const x of [-0.56, 0.56]) s.box(x, 0, -0.36, 0.06, 0.32, 1.24, m.base[0], m.base[1]);
    for (let k = 0; k < 4; k++) for (let a = 0; a < 6; a++) {
      const z = -0.96 + k * 0.4, at = (t: number): [number, number, number] => [-Math.cos((t / 6) * Math.PI) * 0.565, 0.3 + Math.sin((t / 6) * Math.PI) * 0.515, z];
      s.pole(at(a), at(a + 1), 0.013, L);
    }
    block(s, 0, 0, 0.46, 1.5, 0.46, 0.36, m.wall, 2, m.base);
    for (const x of [-0.24, 0, 0.24]) m.gate(s, x, 0.645, 0.15, 0.24);
    const y = manor(s, m, -0.86, 0.46, 0.34, 0.62, 0.42, 2) * 0.3 + 0.62;
    manor(s, m, 0.86, 0.46, 0.34, 0.62, 0.42, 2);
    m.pride(s, 0, 0.46, 0.46, 0.22);
    for (const x of [-0.28, 0.02, 0.3]) rails(s, x, -1, 0.2);
    train(s, 0.3, -0.72, 0);
    vents.push([0.3, 0.3, -0.64, y > 0 ? 0.6 : 0]);
    return lamp(lamp(s, -0.55, 0.86), 0.55, 0.86);
  },
  gazometre: (m) => {
    const s = yard(S(), 1.8, 1.6, A, Mat.Daub);
    for (const [x, z, r, h] of [[-0.42, -0.2, 0.36, 0.44], [0.42, -0.32, 0.28, 0.3]]) {
      s.lathe(x, 0, z, [[r, 0], [r, h], [r * 0.5, h + 0.06], [0, h + 0.08]], 18, M, Mat.Sheet);
      // La cage de fer où monte et descend la cloche.
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2, b = ((k + 1) / 9) * Math.PI * 2, R = r + 0.045, at = (t: number, y: number): [number, number, number] => [x + Math.sin(t) * R, y, z + Math.cos(t) * R];
        s.pole(at(a, 0), at(a, 0.74), 0.012, D).pole(at(a, 0.74), at(b, 0.74), 0.009, D).pole(at(a, 0.4), at(b, 0.4), 0.006, D);
      }
    }
    manor(s, m, 0.2, 0.42, 0.8, 0.3, 0.36, 1);
    stack(s, m, 0.72, 0.36, 1.0, 0.045, 1);
    rod(s, [-0.42, 0.05, 0.16], [-0.2, 0.05, 0.42], 0.025, D);
    return heap(lamp(s, -0.6, 0.62), -0.45, 0.55, 0.17, 0.14);
  },
  // Trois ailes séparées par des jardins : l'air circule, les fièvres non.
  hopital: (m) => {
    const s = yard(S(), 2.1, 1.8, G, Mat.Turf);
    for (const x of [-0.74, 0, 0.74]) manor(s, m, x, -0.35, 0.38, 0.46, 0.9, 2);
    manor(s, m, 0, 0.3, 1.86, 0.4, 0.34, 2);
    m.pride(s, 0, 0.6, 0.3, 0.17);
    m.gate(s, 0, 0.48, 0.2, 0.28);
    s.box(0, 0.42, 0.485, 0.3, 0.14, 0.02, H, Mat.Plain).box(0, 0.45, 0.5, 0.16, 0.035, 0.01, T, Mat.Plain).box(0, 0.435, 0.5, 0.035, 0.1, 0.01, T, Mat.Plain);
    floor(s, 0, 0.72, 0.24, 0.36, W, Mat.Daub, 0.02);
    for (const [x, z] of [[-0.37, -0.5], [0.37, -0.5], [-0.37, -0.1], [0.37, -0.1], [-0.7, 0.72], [0.7, 0.72]]) tree(s, x, z, 0.8);
    return s;
  },
  ecole: (m) => {
    const s = yard(S(), 1.8, 1.7, W, Mat.Daub);
    manor(s, m, 0, -0.4, 1.5, 0.42, 0.5, 2);
    // Deux portes, et l'horloge au milieu : personne n'est jamais en avance.
    for (const x of [-0.5, 0.5]) m.gate(s, x, -0.14, 0.15, 0.26);
    m.pride(s, 0, 0.55, -0.4, 0.17);
    for (const x of [-0.84, 0.84]) s.box(x, 0, 0.3, 0.05, 0.15, 0.95, m.base[0], m.base[1]);
    for (const x of [-0.5, 0.5]) s.box(x, 0, 0.78, 0.68, 0.15, 0.05, m.base[0], m.base[1]);
    tree(s, 0.45, 0.32, 1.7);
    for (let k = 0; k < 9; k++) s.box(-0.55 + 0.18 * (k % 4) + 0.08 * jitter(k, 3), 0, 0.15 + 0.17 * Math.floor(k / 4) + 0.06 * jitter(k, 4), 0.035, 0.09, 0.035, [C, T, H][k % 3], Mat.Plain);
    return s;
  },
  centrale: (m) => {
    const s = yard(S(), 2.1, 1.7, A, Mat.Daub);
    block(s, 0, 0, 0.1, 1.5, 0.56, 0.6, m.wall, 1, m.base);
    m.roof(s, 0, 0.56, 0.1, 1.5, 0.6);
    s.box(0, 0, -0.42, 1.5, 0.34, 0.42, m.base[0], m.base[1]);
    for (const x of [-0.6, -0.2, 0.2, 0.6]) stack(s, m, x, -0.44, 1.5, 0.05, 1);
    m.gate(s, 0, 0.42, 0.22, 0.3);
    for (const x of [0.86, 0.98]) lattice(s, x, 0, 0.55, 0.12, 0.05, 0.62, 4, M, 0.008).pole([x - 0.12, 0.54, 0.55], [x + 0.12, 0.54, 0.55], 0.008, M);
    for (const x of [-0.75, -0.55]) s.box(x, 0, 0.62, 0.12, 0.13, 0.12, M, Mat.Sheet).pole([x, 0.13, 0.62], [x, 0.2, 0.62], 0.02, H);
    return heap(s, -0.92, -0.4, 0.2, 0.2);
  },
  // Une coque sur sa cale, dans son échafaudage.
  chantier: (m) => {
    const s = yard(S(), 2.1, 1.9, P, Mat.Slab);
    s.poly([[-0.4, 0.02, 0.95], [0.4, 0.02, 0.95], [0.4, 0.14, -0.8], [-0.4, 0.14, -0.8]], [0, -1, 0], B, Mat.Planks);
    const z = [-0.75, -0.55, 0.45, 0.85], w = [0.2, 0.3, 0.3, 0.02];
    for (let k = 0; k < 3; k++)
      for (const e of [-1, 1]) {
        s.poly([[e * w[k] * 0.55, 0.12, z[k]], [e * w[k + 1] * 0.55, 0.12, z[k + 1]], [e * w[k + 1], 0.46 + (k === 2 ? 0.08 : 0), z[k + 1]], [e * w[k], 0.46, z[k]]], [0, 0.3, 0], F, Mat.Sheet);
        s.poly([[e * w[k] * 1.0, 0.46, z[k]], [e * w[k + 1] * 1.0, 0.46 + (k === 2 ? 0.08 : 0), z[k + 1]], [0, 0.46 + (k === 2 ? 0.08 : 0), z[k + 1]], [0, 0.46, z[k]]], [0, 0, 0], B, Mat.Planks);
      }
    s.poly([[-0.2, 0.46, -0.75], [0.2, 0.46, -0.75], [0.11, 0.12, -0.75], [-0.11, 0.12, -0.75]], [0, 0.2, 0], F, Mat.Sheet);
    s.box(0, 0.46, -0.2, 0.26, 0.14, 0.5, H, Mat.Plain);
    rod(s, [0, 0.6, -0.15], [0, 0.84, -0.18], 0.05, D);
    for (const e of [-0.46, 0.46]) for (let k = 0; k < 6; k++) s.pole([e, 0, -0.75 + k * 0.28], [e, 0.56, -0.75 + k * 0.28], 0.013).pole([e, 0.3, -0.75 + Math.min(4, k) * 0.28], [e, 0.3, -0.47 + Math.min(4, k) * 0.28], 0.011);
    crane(s, 0.72, 0.1, 0.8, 0.55, M);
    manor(s, m, -0.8, -0.3, 0.36, 0.36, 0.9, 1);
    return stack(s, m, -0.8, 0.4, 0.9, 0.04, 0.6);
  },
  conserverie: (m) => {
    const s = yard(S(), 1.8, 1.5);
    manor(s, m, -0.2, -0.2, 1.2, 0.34, 0.7, 1);
    stack(s, m, 0.62, -0.36, 1.05, 0.045, 0.7);
    m.gate(s, -0.2, 0.16, 0.2, 0.24);
    // Des pyramides de boîtes.
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - r; k++) s.drum(0.3 + k * 0.1 + r * 0.05, r * 0.09, 0.5, 0.044, 0.085, 9, M, Mat.Plain);
    for (const x of [-0.7, -0.52, -0.34]) s.frustum(x, 0, 0.5, 0.13, 0.12, 0.13, 0.15, 0.15, B, Mat.Planks, [[F, G, Y][Math.round((x + 0.7) * 5.5)], Mat.Daub]);
    return s;
  },
  grandmagasin: (m) => {
    const s = yard(S(), 1.7, 1.6, P, Mat.Slab);
    block(s, 0, 0.28, -0.1, 1.3, 0.62, 1.1, m.wall, 3, m.base);
    s.box(0, 0, -0.1, 1.26, 0.28, 1.06, X, Mat.Curtain);
    for (const x of [-0.6, -0.36, -0.12, 0.12, 0.36, 0.6]) s.box(x, 0, 0.44, 0.04, 0.3, 0.04, O, Mat.Plain);
    for (const x of [-0.48, -0.24, 0, 0.24, 0.48]) s.poly([[x - 0.11, 0.27, 0.45], [x + 0.11, 0.27, 0.45], [x + 0.11, 0.2, 0.6], [x - 0.11, 0.2, 0.6]], [x, 0, 0], C, Mat.Felt);
    // La verrière du grand escalier, et les deux tours d'angle.
    s.lathe(0, 0.9, -0.1, [[0.36, 0], [0.36, 0.08], [0.32, 0.24], [0.18, 0.38], [0, 0.42]], 16, X, Mat.Curtain);
    for (const x of [-0.56, 0.56]) m.pride(s, x, 0.9, 0.36, 0.14);
    sign(s, 0, 0.8, 0.46, 0.7, 0.1, T);
    return lamp(lamp(s, -0.74, 0.7), 0.74, 0.7);
  },
  parlement: (m) => {
    const s = yard(S(), 2.1, 1.7, G, Mat.Turf);
    s.box(0, 0, 0.02, 1.9, 0.1, 1.1, P, Mat.Stone);
    manor(s, m, -0.64, -0.05, 0.6, 0.48, 0.74, 2, 0.1);
    manor(s, m, 0.64, -0.05, 0.6, 0.48, 0.74, 2, 0.1);
    block(s, 0, 0.1, -0.05, 0.8, 0.62, 0.86, m.wall, 2, m.base);
    for (let k = 0; k < 6; k++) s.lathe(-0.35 + k * 0.14, 0.1, 0.48, [[0.042, 0], [0.034, 0.04], [0.03, 0.46], [0.048, 0.52]], 8, O, Mat.Plain);
    s.box(0, 0.62, 0.44, 0.86, 0.08, 0.22, O, Mat.Plain).poly([[-0.43, 0.7, 0.55], [0.43, 0.7, 0.55], [0, 0.9, 0.55]], [0, 0.7, 0], O, Mat.Daub);
    for (let k = 0; k < 5; k++) s.box(0, 0, 0.84 - k * 0.055, 0.8, 0.02 * (k + 1), 0.06, O, Mat.Plain);
    m.crown(s, 0, 0.72, -0.05, 0.52);
    return s.banner(-0.62, 0.66, 0.3, 0.55, 0.2, 0.16).banner(0.62, 0.66, 0.3, 0.55, 0.2, 0.16);
  },
  telegraphe: (m) => {
    const s = yard(S(), 1.5, 1.4);
    const y = manor(s, m, 0, -0.1, 0.96, 0.6, 0.7, 2);
    m.gate(s, 0, 0.26, 0.18, 0.28);
    // Le râtelier sur le toit, d'où partent tous les fils.
    for (const x of [-0.34, 0, 0.34]) s.pole([x, 0.55, -0.1], [x, y + 0.42, -0.1], 0.016, D);
    for (const h of [0.2, 0.3, 0.4]) {
      s.pole([-0.44, y + h, -0.1], [0.44, y + h, -0.1], 0.012, B);
      for (let k = 0; k < 7; k++) s.box(-0.4 + k * 0.133, y + h + 0.01, -0.1, 0.024, 0.035, 0.024, H, Mat.Plain);
    }
    for (const [x, z] of [[-0.68, 0.5], [0.68, 0.5]]) {
      s.pole([x, 0, z], [x, 0.7, z], 0.018).pole([x - 0.12, 0.62, z], [x + 0.12, 0.62, z], 0.012);
      for (const e of [-0.1, 0, 0.1]) s.pole([x + e, 0.64, z], [x * 0.5 + e, y + 0.3, -0.1], 0.003, D);
    }
    return s;
  },
  cimenterie: (m) => {
    const s = yard(S(), 2, 1.6, N, Mat.Daub);
    // Le four tournant, en pente, sur ses piles.
    rod(s, [-0.8, 0.44, 0.12], [0.45, 0.22, 0.12], 0.12, N, Mat.Slab, 10);
    for (const x of [-0.6, -0.15, 0.3]) s.box(x, 0, 0.12, 0.1, 0.36 - 0.17 * (x + 0.8) - 0.03, 0.2, N, Mat.Slab);
    for (const x of [0.62, 0.84]) for (const z of [-0.45, -0.18]) s.drum(x, 0, z, 0.115, 0.78, 12, N, Mat.Slab);
    s.box(0.73, 0.78, -0.31, 0.44, 0.14, 0.46, N, Mat.Sheet);
    s.poly([[0.02, 0.1, -0.56], [0.02, 0.1, -0.46], [0.62, 0.84, -0.3], [0.62, 0.84, -0.4]], [0, 0, 0], M, Mat.Sheet);
    manor(s, m, -0.5, -0.45, 0.6, 0.32, 0.4, 1);
    stack(s, m, -0.88, 0.14, 1.3, 0.055, 1.2);
    for (let k = 0; k < 6; k++) s.box(0.35 + (k % 3) * 0.13, Math.floor(k / 3) * 0.05, 0.56, 0.11, 0.05, 0.08, O, Mat.Plain);
    return heap(s, -0.25, 0.58, 0.24, 0.18, P);
  },

  // --- Début du XXe siècle ---
  derrick: (m) => {
    const s = yard(S(), 1.9, 1.7, W, Mat.Daub);
    for (const [x, z, h] of [[-0.45, -0.3, 1.15], [0.35, -0.5, 1.0]]) lattice(s, x, 0, z, 0.36, 0.08, h, 6, B, 0.013).box(x, h, z, 0.12, 0.05, 0.12, D, Mat.Plain).box(x, 0, z, 0.42, 0.05, 0.42, B, Mat.Planks);
    // Le cheval qui dit oui toute la journée.
    for (const [x, z] of [[0.15, 0.35], [0.7, 0.05]]) {
      s.pole([x, 0, z - 0.06], [x, 0.26, z], 0.016, D).pole([x, 0, z + 0.06], [x, 0.26, z], 0.016, D).pole([x - 0.2, 0.31, z], [x + 0.2, 0.22, z], 0.02, F).box(x + 0.21, 0.14, z, 0.05, 0.13, 0.06, F, Mat.Plain).box(x - 0.2, 0.18, z, 0.08, 0.1, 0.06, M, Mat.Plain).pole([x + 0.23, 0, z], [x + 0.23, 0.14, z], 0.006, D);
    }
    tank(tank(s, -0.6, 0.45, 0.17, 0.2, M, Mat.Sheet), -0.22, 0.55, 0.13, 0.16, M, Mat.Sheet);
    barn(s, m, 0.66, 0.6, 0.4, 0.2, 0.26, 0.1);
    s.lathe(-0.05, 0.016, 0.0, [[0.16, 0], [0, 0.002]], 9, D, Mat.Plain);
    vents.push([0.86, 0.5, -0.6, 0.5]);
    return s.pole([0.86, 0, -0.6], [0.86, 0.46, -0.6], 0.014, D).box(0.86, 0.46, -0.6, 0.05, 0.07, 0.05, Y, Mat.Plain);
  },
  raffinerie: (m) => {
    const s = yard(S(), 2.1, 1.7, N, Mat.Slab);
    for (const [x, z, h, r] of [[-0.35, -0.4, 1.3, 0.075], [-0.12, -0.45, 1.05, 0.06], [0.08, -0.38, 1.45, 0.07], [0.28, -0.46, 0.9, 0.055]]) {
      rod(s, [x, 0, z], [x, h, z], r, M, Mat.Plain, 10);
      for (const y of [0.35, 0.65, 0.95]) if (y < h) s.lathe(x, y, z, [[r + 0.03, 0], [r + 0.03, 0.015], [r, 0.015]], 10, H, Mat.Plain);
    }
    for (const y of [0.2, 0.42]) rod(s, [-0.5, y, -0.26], [0.9, y, -0.26], 0.02, M).pole([-0.45, 0, -0.26], [-0.45, y, -0.26], 0.012, D).pole([0.4, 0, -0.26], [0.4, y, -0.26], 0.012, D);
    for (const [x, z] of [[-0.72, 0.28], [-0.32, 0.36], [0.08, 0.3]]) tank(s, x, z, 0.175, 0.2);
    for (const x of [0.48, 0.8]) ball(s, x, 0.2, 0.34, 0.13), [-0.09, 0.09].forEach((e) => s.pole([x + e, 0, 0.34], [x + e, 0.2, 0.34], 0.012, M));
    manor(s, m, -0.78, -0.35, 0.34, 0.34, 0.5, 1);
    // La torche qui ne s'éteint jamais.
    lattice(s, 0.88, 0, -0.55, 0.12, 0.04, 1.35, 6, F, 0.008).box(0.88, 1.35, -0.55, 0.05, 0.1, 0.05, Y, Mat.Plain);
    vents.push([0.88, 1.5, -0.55, 1]);
    return s;
  },
  usineauto: (m) => {
    const s = yard(S(), 2.2, 1.8, A);
    block(s, -0.1, 0, -0.35, 1.8, 0.32, 0.9, [N, Mat.Facade], 1);
    sawtooth(s, -0.1, 0.32, -0.35, 1.8, 0.9, 7, 0.13);
    manor(s, m, -0.6, 0.26, 0.7, 0.4, 0.34, 2);
    stack(s, m, 0.94, -0.6, 1.3, 0.05, 0.9);
    lattice(s, 0.92, 0, -0.1, 0.18, 0.14, 0.62, 3, M, 0.012);
    s.lathe(0.92, 0.62, -0.1, [[0, -0.05], [0.14, 0.04], [0.14, 0.2], [0, 0.29]], 12, H, Mat.Plain);
    for (let k = 0; k < 12; k++) car(s, 0.02 + (k % 6) * 0.15, 0.42 + Math.floor(k / 6) * 0.22, D);
    return s;
  },
  // Un pré, des hangars, et trois machines de toile.
  aerodrome: (m) => {
    const s = yard(S(), 2.2, 1.9, G, Mat.Turf);
    floor(s, 0.1, 0.45, 1.9, 0.4, W, Mat.Daub, 0.02);
    for (const x of [-0.7, -0.1]) vault(s, x, 0, -0.5, 0.52, 0.6, 0.32, L, Mat.Sheet, m.shed).box(x, 0, -0.19, 0.36, 0.22, 0.02, D, Mat.Plain);
    manor(s, m, 0.6, -0.55, 0.5, 0.34, 0.36, 1);
    block(s, 0.62, 0.34, -0.5, 0.2, 0.26, 0.2, [N, Mat.Curtain], 1);
    plane(plane(plane(s, -0.6, 0.1, 0.9, false, T), 0.05, 0.12, 0.9, false, C), 0.55, 0.46, 0.95, false, F);
    s.pole([0.95, 0, -0.1], [0.95, 0.46, -0.1], 0.012, H);
    return rod(s, [0.95, 0.44, -0.1], [0.75, 0.39, -0.04], 0.035, F, Mat.Plain, 7);
  },
  cinema: (m) => {
    const s = yard(S(), 1.6, 1.5, P, Mat.Slab);
    s.box(0, 0, -0.25, 1.0, 0.56, 0.9, m.base[0], m.base[1]);
    m.roof(s, 0, 0.56, -0.25, 1.0, 0.9);
    // Une façade plus haute que la salle, une enseigne debout, une marquise pleine d'ampoules.
    s.box(0, 0, 0.24, 1.12, 0.86, 0.1, m.wall[0], Mat.Plain).box(0, 0.86, 0.24, 0.7, 0.12, 0.1, T, Mat.Plain).box(0, 0.98, 0.24, 0.36, 0.1, 0.1, T, Mat.Plain);
    s.box(0, 0.28, 0.4, 1.0, 0.09, 0.26, F, Mat.Plain).box(0, 0.4, 0.3, 0.62, 0.32, 0.02, H, Mat.Plain).box(-0.1, 0.44, 0.315, 0.24, 0.24, 0.01, C, Mat.Plain);
    for (let k = 0; k < 11; k++) s.box(-0.45 + k * 0.09, 0.3, 0.535, 0.03, 0.03, 0.012, Y, Mat.Plain);
    s.box(0.62, 0.35, 0.3, 0.09, 0.8, 0.16, F, Mat.Plain);
    for (let k = 0; k < 6; k++) s.box(0.62, 0.42 + k * 0.12, 0.385, 0.05, 0.05, 0.01, Y, Mat.Plain);
    for (const x of [-0.26, 0, 0.26]) s.box(x, 0, 0.3, 0.16, 0.24, 0.02, D, Mat.Plain);
    return s;
  },
  usinechimique: (m) => {
    const s = yard(S(), 2.1, 1.7, N, Mat.Slab);
    manor(s, m, -0.66, -0.4, 0.62, 0.42, 0.6, 2);
    for (const [x, z, r, h] of [[0.0, -0.45, 0.16, 0.46], [0.36, -0.45, 0.16, 0.46], [0.72, -0.45, 0.16, 0.46]]) s.lathe(x, 0, z, [[r, 0.06], [r, h], [r * 0.4, h + 0.16], [0.04, h + 0.2]], 12, H, Mat.Plain).lathe(x, 0, z, [[r + 0.01, h * 0.5], [r + 0.01, h * 0.62]], 12, Y, Mat.Plain);
    for (const y of [0.55, 0.62]) rod(s, [-0.35, y, -0.45], [0.9, y, -0.45], 0.018, M);
    for (const [x, tint] of [[-0.2, Y], [0.12, H], [0.44, G]] as const) rod(s, [x, 0.13, 0.05], [x, 0.13, 0.55], 0.11, tint, Mat.Plain, 10), s.box(x, 0, 0.3, 0.16, 0.05, 0.4, N, Mat.Plain);
    stack(s, m, -0.86, 0.1, 1.25, 0.05, 1);
    pipe(pipe(s, 0.86, 0.1, 1.05, 0.03, 0.8), 0.95, 0.2, 0.85, 0.025, 0.5);
    for (let k = 0; k < 6; k++) s.box(-0.72 + (k % 3) * 0.14, Math.floor(k / 3) * 0.06, 0.55, 0.12, 0.06, 0.1, O, Mat.Plain);
    return s;
  },
  // Un mur courbe, l'eau retenue derrière, et la salle des turbines en bas.
  barrage: (m) => {
    const s = S().frustum(-1.0, 0, -0.1, 0.4, 0.62, 1.2, 0.16, 0.9, P, Mat.Stone, [G, Mat.Turf]).frustum(1.0, 0, -0.1, 0.4, 0.62, 1.2, 0.16, 0.9, P, Mat.Stone, [G, Mat.Turf]);
    const n = 9, at = (k: number, r: number): [number, number] => [Math.sin(-0.95 + (k / n) * 1.9) * r, -0.95 + Math.cos(-0.95 + (k / n) * 1.9) * r];
    for (let k = 0; k < n; k++) {
      const [x0, z0] = at(k, 1.12), [x1, z1] = at(k + 1, 1.12), [u0, w0] = at(k, 0.98), [u1, w1] = at(k + 1, 0.98), y = 0.56, mid = k === 4;
      s.poly([[x0, 0, z0 + 0.12], [x1, 0, z1 + 0.12], [x1, y, z1], [x0, y, z0]], [0, 0.2, -0.9], N, Mat.Slab).poly([[x0, y, z0], [x1, y, z1], [u1, y, w1], [u0, y, w0]], [0, 0, 0], N, Mat.Plain);
      if (mid) s.poly([[x0 + 0.02, 0.01, z0 + 0.14], [x1 - 0.02, 0.01, z1 + 0.14], [x1 - 0.02, y - 0.06, z1 + 0.02], [x0 + 0.02, y - 0.06, z0 + 0.02]], [0, 0.2, -0.9], H, Mat.Plain);
      s.poly([[u0, 0.46, w0], [u1, 0.46, w1], [0, 0.46, -0.75]], [0, 0, 0], E, Mat.Plain);
    }
    s.box(0, 0, 0.62, 0.3, 0.02, 0.6, E, Mat.Plain);
    manor(s, m, -0.42, 0.52, 0.46, 0.24, 0.26, 1);
    lattice(s, 0.55, 0, 0.55, 0.12, 0.05, 0.6, 4, M, 0.008).pole([0.42, 0.52, 0.55], [0.68, 0.52, 0.55], 0.008, M);
    return s;
  },
  antenne: (m) => {
    const s = yard(S(), 1.6, 1.4, P, Mat.Slab);
    manor(s, m, -0.2, 0, 0.9, 0.5, 0.7, 2);
    s.box(-0.2, 0.05, 0.36, 0.34, 0.3, 0.02, X, Mat.Curtain);
    lattice(s, 0.5, 0, -0.2, 0.28, 0.03, 1.85, 10, F, 0.01);
    for (const y of [0.7, 1.2, 1.6]) s.box(0.5, y, -0.2, 0.2 - y * 0.08, 0.05, 0.2 - y * 0.08, H, Mat.Plain);
    s.lathe(0.56, 0.95, -0.08, [[0.02, 0], [0.09, 0.05], [0.1, 0.07]], 10, H, Mat.Plain).box(0.5, 1.85, -0.2, 0.03, 0.04, 0.03, F, Mat.Plain);
    return sign(s, -0.2, 0.4, 0.37, 0.5, 0.08, T);
  },
  bureaux: (m) => {
    const s = yard(S(), 1.3, 1.3, P, Mat.Slab);
    block(s, 0, 0, 0, 0.86, 0.46, 0.86, m.wall, 3, m.base);
    s.box(0, 0, 0.44, 0.3, 0.2, 0.04, X, Mat.Curtain);
    tower(s, m, 0, 0, 0.56, 1.1, 8, true);
    return tree(tree(s, -0.55, 0.55, 0.7), 0.55, 0.55, 0.7);
  },
  electromenager: (m) => {
    const s = yard(S(), 2, 1.6, A);
    block(s, 0, 0, -0.25, 1.7, 0.4, 0.8, [N, Mat.Curtain], 1);
    s.box(0, 0.4, -0.25, 1.76, 0.05, 0.86, H, Mat.Slab);
    m.crown(s, -0.6, 0.45, -0.3, 0.26);
    sign(s, 0.3, 0.45, 0.1, 0.8, 0.13, T);
    // Des cubes blancs qui attendent le camion.
    for (let k = 0; k < 9; k++) s.box(0.3 + (k % 3) * 0.13, Math.floor(k / 6) * 0.13, 0.34 + (Math.floor(k / 3) % 2) * 0.13, 0.11, 0.13, 0.11, H, Mat.Plain);
    s.box(-0.4, 0.04, 0.5, 0.42, 0.18, 0.15, T, Mat.Plain).box(-0.68, 0.03, 0.5, 0.12, 0.13, 0.14, H, Mat.Plain);
    return pipe(s, 0.75, -0.5, 0.75, 0.03, 0.4);
  },

  // --- Milieu du XXe siècle ---
  recherche: (m) => {
    const s = yard(S(), 2, 1.7, G, Mat.Turf);
    block(s, -0.35, 0, -0.35, 1.2, 0.62, 0.36, [N, Mat.Facade], 4, [N, Mat.Slab]);
    block(s, 0.25, 0, 0.16, 0.36, 0.42, 0.7, m.wall, 2, m.base);
    m.roof(s, 0.25, 0.42, 0.16, 0.36, 0.7);
    s.box(-0.35, 0.62, -0.35, 0.3, 0.1, 0.2, M, Mat.Sheet);
    // La grande oreille.
    s.pole([0.72, 0, -0.35], [0.72, 0.4, -0.35], 0.03, H).lathe(0.72, 0.4, -0.35, [[0.03, 0], [0.22, 0.09], [0.3, 0.2]], 14, H, Mat.Plain).pole([0.72, 0.42, -0.35], [0.72, 0.68, -0.35], 0.008, M);
    s.lathe(-0.55, 0, 0.35, [[0.24, 0], [0.24, 0.1], [0.17, 0.24], [0, 0.3]], 14, H, Mat.Plain).box(-0.55, 0.12, 0.55, 0.05, 0.2, 0.06, D, Mat.Plain);
    for (const [x, z] of [[-0.1, 0.62], [-0.85, 0.65], [0.62, 0.6], [0.85, 0.3]]) tree(s, x, z);
    return s;
  },
  nucleaire: (m) => {
    const s = yard(S(), 2.2, 1.9, N, Mat.Slab);
    for (const x of [-0.64, 0.02]) {
      s.lathe(x, 0, -0.45, [[0.32, 0], [0.24, 0.45], [0.2, 0.75], [0.23, 1.0], [0.21, 1.0], [0.18, 0.75]], 20, N, Mat.Plain);
      vents.push([x, 1.02, -0.45, 2]);
    }
    s.lathe(0.6, 0, 0.0, [[0.22, 0], [0.22, 0.34], [0.17, 0.47], [0, 0.55]], 16, H, Mat.Slab);
    block(s, 0.1, 0, 0.3, 0.7, 0.32, 0.4, [N, Mat.Facade], 1);
    manor(s, m, -0.65, 0.4, 0.5, 0.3, 0.34, 1);
    rod(s, [0.86, 0, -0.3], [0.86, 0.9, -0.3], 0.03, H, Mat.Plain, 8).lathe(0.86, 0.7, -0.3, [[0.032, 0], [0.032, 0.08]], 8, F, Mat.Plain);
    for (const x of [0.75, 0.98]) lattice(s, x, 0, 0.65, 0.1, 0.05, 0.55, 4, M, 0.007).pole([x - 0.1, 0.48, 0.65], [x + 0.1, 0.48, 0.65], 0.007, M);
    return s;
  },
  aeroport: (m) => {
    const s = yard(S(), 2.2, 2, G, Mat.Turf);
    floor(s, 0, 0.72, 2.2, 0.3, A, Mat.Slab, 0.02);
    for (let k = 0; k < 7; k++) s.box(-0.96 + k * 0.32, 0.02, 0.72, 0.16, 0.006, 0.022, H, Mat.Plain);
    floor(s, -0.1, 0.22, 1.8, 0.72, N, Mat.Slab, 0.018);
    // L'aérogare, sous la grande vague de verre ; la tour a la couronne du pays.
    block(s, -0.2, 0, -0.52, 1.5, 0.24, 0.44, [N, Mat.Curtain], 1);
    vault(s, -0.2, 0.24, -0.52, 0.5, 1.56, 0.14, H, Mat.Plain, [X, Mat.Curtain], 6);
    s.drum(0.8, 0, -0.5, 0.07, 0.68, 10, N, Mat.Slab).lathe(0.8, 0.68, -0.5, [[0.08, 0], [0.15, 0.06], [0.16, 0.18], [0, 0.18]], 10, X, Mat.Curtain);
    m.crown(s, 0.8, 0.86, -0.5, 0.17);
    plane(plane(plane(s, -0.65, 0.12, 0.85, true, T), -0.15, 0.12, 0.85, true, C), 0.35, 0.12, 0.85, true, F);
    s.add(plane(S(), 0, 0, 0.9, true, T).turn().move(0.55, 0.01, 0.72));
    return s;
  },
  supermarche: (m) => {
    const s = yard(S(), 2.1, 1.9, A);
    s.box(0, 0, -0.5, 1.7, 0.36, 0.8, H, Mat.Sheet, [N, Mat.Slab]).box(0, 0.02, -0.09, 0.8, 0.24, 0.02, X, Mat.Curtain).box(0, 0.28, 0, 0.9, 0.05, 0.24, T, Mat.Plain);
    sign(s, 0, 0.36, -0.12, 0.7, 0.17, F);
    m.pride(s, 0.7, 0.36, -0.2, 0.14);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) {
      const x = -0.86 + k * 0.2, z = 0.24 + r * 0.24;
      s.box(x + 0.1, 0.016, z, 0.01, 0.004, 0.15, H, Mat.Plain);
      if (jitter(r * 9 + k, 71) > -0.22) car(s, x, z, [H, F, M, C, D, Y][Math.floor((jitter(r * 9 + k, 72) + 0.5) * 6)]);
    }
    for (const x of [-0.55, 0.55]) lamp(s, x, 0.38, 0.38);
    return s;
  },
  terminal: (m) => {
    const s = yard(S(), 2.2, 1.9, N, Mat.Slab);
    for (const x of [-0.6, 0.3]) {
      for (const e of [-0.16, 0.16]) for (const z of [0.25, 0.7]) s.pole([x + e, 0, z], [x + e, 0.86, z], 0.018, F);
      for (const e of [-0.16, 0.16]) s.pole([x + e, 0.86, 0.02], [x + e, 0.86, 1.05], 0.02, F).pole([x + e, 0.4, 0.25], [x + e, 0.4, 0.7], 0.012, F);
      s.pole([x, 0.86, 0.7], [x, 1.2, 0.6], 0.016, F).pole([x, 1.2, 0.6], [x, 0.88, 1.04], 0.006, D).pole([x, 1.2, 0.6], [x, 0.88, 0.05], 0.006, D).box(x, 0.8, 0.9, 0.2, 0.05, 0.08, H, Mat.Plain).pole([x, 0.8, 0.9], [x, 0.4, 0.9], 0.005, D).box(x, 0.32, 0.9, 0.24, 0.08, 0.09, C, Mat.Sheet);
    }
    // Les montagnes de boîtes.
    const paint = [F, T, M, C, Y, G, H, K];
    for (let k = 0; k < 40; k++) {
      const c = k % 5, r = Math.floor(k / 5) % 4, y = Math.floor(k / 20);
      if (y && jitter(k, 81) < -0.12) continue;
      s.box(-0.82 + c * 0.3, y * 0.09 + 0.015, -0.72 + r * 0.17, 0.27, 0.088, 0.1, paint[Math.floor((jitter(k, 82) + 0.5) * paint.length)], Mat.Sheet);
    }
    manor(s, m, 0.84, -0.4, 0.36, 0.4, 0.5, 2);
    return s;
  },
  silo: (m) => {
    const s = yard(S(), 1.8, 1.7, G, Mat.Turf);
    floor(s, 0, 0.1, 0.9, 0.9, N, Mat.Slab, 0.03);
    s.drum(0, 0, 0.1, 0.27, 0.07, 16, N, Mat.Slab).lathe(0, 0.072, 0.1, [[0.2, 0], [0, 0.004]], 16, D, Mat.Plain).box(0.34, 0.03, 0.1, 0.34, 0.08, 0.42, N, Mat.Slab);
    s.lathe(0, 0.03, 0.1, [[0.09, 0], [0.09, 0.14], [0.05, 0.28], [0, 0.36]], 10, H, Mat.Plain).lathe(0, 0.18, 0.1, [[0.092, 0], [0.086, 0.03]], 10, F, Mat.Plain);
    manor(s, m, -0.55, -0.55, 0.42, 0.2, 0.3, 1);
    for (let k = 0; k < 20; k++) {
      const e = Math.floor(k / 5), t = (k % 5) / 5, q = [[-0.85 + t * 1.7, -0.8], [0.85, -0.8 + t * 1.6], [0.85 - t * 1.7, 0.8], [-0.85, 0.8 - t * 1.6]], [x, z] = q[e], [x2, z2] = [x + [0.34, 0, -0.34, 0][e], z + [0, 0.32, 0, -0.32][e]];
      s.pole([x, 0, z], [x, 0.2, z], 0.009, M).pole([x, 0.19, z], [x2, 0.19, z2], 0.004, M).pole([x, 0.1, z], [x2, 0.1, z2], 0.004, M);
    }
    return s.pole([0.6, 0, -0.6], [0.6, 0.6, -0.6], 0.01, M).lathe(0.6, 0.5, -0.6, [[0.02, 0], [0.12, 0.07]], 10, H, Mat.Plain);
  },
  // La fusée contre sa tour rouge, au-dessus de la fosse.
  basespatiale: (m) => {
    const s = yard(S(), 2.1, 1.8, N, Mat.Slab);
    s.frustum(0.1, 0, 0, 0.9, 0.12, 0.8, 0.7, 0.6, N, Mat.Slab).box(0.1, 0.121, 0, 0.26, 0.004, 0.5, D, Mat.Plain);
    s.lathe(0.12, 0.13, 0, [[0.06, 0], [0.095, 0.05], [0.095, 0.92], [0.065, 1.02], [0.065, 1.22], [0.02, 1.4], [0.008, 1.55], [0, 1.56]], 14, H, Mat.Plain);
    for (const y of [0.4, 0.8]) s.lathe(0.12, y, 0, [[0.097, 0], [0.097, 0.05]], 14, D, Mat.Plain);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + 0.78, c = Math.sin(a), d = Math.cos(a);
      s.poly([[0.12 + c * 0.09, 0.3, d * 0.09], [0.12 + c * 0.2, 0.14, d * 0.2], [0.12 + c * 0.09, 0.14, d * 0.09]], [0, 0.2, 9], F, Mat.Plain);
    }
    lattice(s, -0.18, 0.12, 0, 0.18, 0.15, 1.4, 8, F, 0.011);
    for (const y of [0.55, 0.95, 1.25]) s.box(-0.02, y, 0, 0.2, 0.03, 0.05, F, Mat.Plain);
    s.box(0.78, 0, -0.45, 0.46, 0.72, 0.5, N, Mat.Sheet).box(0.78, 0, -0.19, 0.24, 0.6, 0.02, D, Mat.Plain).box(0.78, 0.6, -0.185, 0.3, 0.1, 0.02, C, Mat.Plain);
    manor(s, m, -0.7, 0.5, 0.5, 0.26, 0.34, 1);
    ball(ball(s, 0.62, 0.13, 0.55, 0.12), 0.9, 0.13, 0.5, 0.12);
    return s;
  },

  // --- Aujourd'hui ---
  fabpuces: (m) => {
    const s = yard(S(), 2.1, 1.7, G, Mat.Turf);
    s.box(0, 0, -0.15, 1.7, 0.48, 0.9, H, Mat.Slab).box(0, 0.16, -0.15, 1.72, 0.05, 0.92, T, Mat.Plain);
    block(s, -0.45, 0, 0.4, 0.7, 0.36, 0.24, [N, Mat.Curtain], 1);
    for (let k = 0; k < 8; k++) s.box(-0.66 + k * 0.19, 0.48, -0.35, 0.12, 0.12, 0.2, M, Mat.Sheet), k % 2 && vents.push([-0.66 + k * 0.19, 0.62, -0.35, 0.15]);
    for (const x of [0.4, 0.6, 0.8]) tank(s, x, 0.5, 0.08, 0.32);
    m.pride(s, -0.45, 0.36, 0.4, 0.13);
    return tree(tree(s, 0.05, 0.62), -0.95, 0.62);
  },
  serveurs: (m) => {
    const s = yard(S(), 1.9, 1.6, A);
    for (const x of [-0.45, 0.45]) {
      s.box(x, 0, -0.2, 0.8, 0.4, 0.9, L, Mat.Sheet).box(x, 0.05, 0.255, 0.7, 0.04, 0.01, T, Mat.Plain);
      for (let k = 0; k < 6; k++) s.drum(x - 0.22 + (k % 3) * 0.22, 0.4, -0.4 + Math.floor(k / 3) * 0.36, 0.085, 0.07, 10, M, Mat.Plain).lathe(x - 0.22 + (k % 3) * 0.22, 0.471, -0.4 + Math.floor(k / 3) * 0.36, [[0.065, 0], [0, 0.002]], 10, D, Mat.Plain);
    }
    manor(s, m, 0, 0.5, 0.44, 0.24, 0.26, 1);
    for (const x of [-0.6, -0.4]) s.box(x, 0, 0.5, 0.15, 0.14, 0.12, M, Mat.Sheet);
    lattice(s, 0.78, 0, 0.55, 0.1, 0.05, 0.5, 4, M, 0.007);
    return s;
  },
  solaire: (m) => {
    const s = yard(S(), 2.2, 1.9, G, Mat.Turf);
    for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) {
      if (r === 4 && k === 2) continue;
      const x = -0.72 + k * 0.72, z = -0.75 + r * 0.36;
      s.poly([[x - 0.32, 0.05, z + 0.12], [x + 0.32, 0.05, z + 0.12], [x + 0.32, 0.2, z - 0.08], [x - 0.32, 0.2, z - 0.08]], [x, 0, z - 1], L, Mat.Cells);
      s.poly([[x - 0.32, 0.045, z + 0.12], [x + 0.32, 0.045, z + 0.12], [x + 0.32, 0.195, z - 0.08], [x - 0.32, 0.195, z - 0.08]], [x, 1, z], M, Mat.Plain);
      for (const e of [-0.24, 0.24]) s.pole([x + e, 0, z], [x + e, 0.12, z], 0.012, M);
    }
    manor(s, m, 0.74, 0.7, 0.4, 0.2, 0.24, 1);
    for (const [x, z] of [[-0.36, 0.5], [0.35, -0.2], [0.34, 0.12]]) s.box(x, 0.03, z, 0.07, 0.05, 0.045, H, Mat.Felt).box(x + 0.045, 0.05, z, 0.025, 0.03, 0.03, D, Mat.Plain);
    return s;
  },
  // Les mâts ; les pales, elles, tournent (voir render/mills.ts).
  eoliennes: (m) => {
    const s = yard(S(), 1.9, 1.7, G, Mat.Turf);
    for (const [x, , z] of TURBINES) {
      s.lathe(x, 0, z, [[0.05, 0], [0.036, 0.6], [0.026, 1.22], [0, 1.22]], 10, H, Mat.Plain).box(x, 1.2, z - 0.01, 0.055, 0.055, 0.15, H, Mat.Plain);
      s.drum(x, 0, z, 0.1, 0.03, 10, N, Mat.Slab);
    }
    manor(s, m, 0.05, 0.62, 0.34, 0.18, 0.22, 1);
    return s;
  },
  usineauto2: (m) => {
    const s = yard(S(), 2.2, 1.8, A);
    s.box(-0.1, 0, -0.35, 1.8, 0.36, 0.95, H, Mat.Slab).box(-0.1, 0.02, 0.13, 1.5, 0.2, 0.02, X, Mat.Curtain);
    for (let k = 0; k < 8; k++) {
      const x = -0.8 + k * 0.2;
      s.poly([[x - 0.08, 0.38, 0.05], [x + 0.08, 0.38, 0.05], [x + 0.08, 0.44, -0.75], [x - 0.08, 0.44, -0.75]], [x, 0, 0], L, Mat.Cells);
    }
    m.crown(s, 0.94, 0.02, -0.35, 0.24);
    // Deux bras orange, sortis pour la photo.
    for (const x of [-0.75, -0.45]) s.drum(x, 0, 0.45, 0.05, 0.06, 9, D, Mat.Plain).pole([x, 0.06, 0.45], [x + 0.05, 0.28, 0.45], 0.024, Y).pole([x + 0.05, 0.28, 0.45], [x + 0.2, 0.2, 0.5], 0.018, Y).pole([x + 0.2, 0.2, 0.5], [x + 0.2, 0.12, 0.5], 0.01, D);
    for (let k = 0; k < 10; k++) car(s, 0.12 + (k % 5) * 0.17, 0.4 + Math.floor(k / 5) * 0.22, [H, C, M, H, T][k % 5]);
    return s;
  },
  // L'anneau où l'on tient un morceau d'étoile.
  reacteur: (m) => {
    const s = yard(S(), 2.1, 1.9, N, Mat.Slab);
    const n = 18, q = 6, at = (i: number, j: number): [number, number, number] => {
      const a = (i / n) * Math.PI * 2, b = (j / q) * Math.PI * 2, r = 0.52 + Math.cos(b) * 0.15;
      return [Math.sin(a) * r, 0.24 + Math.sin(b) * 0.15, -0.15 + Math.cos(a) * r];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < q; j++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      s.poly([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], [Math.sin(a) * 0.52, 0.24, -0.15 + Math.cos(a) * 0.52], i % 3 ? H : T, Mat.Plain);
    }
    s.lathe(0, 0, -0.15, [[0.2, 0], [0.2, 0.5], [0.13, 0.66], [0, 0.72]], 16, X, Mat.Curtain).pole([0, 0.7, -0.15], [0, 1.0, -0.15], 0.012, Y);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      s.pole([Math.sin(a) * 0.7, 0, -0.15 + Math.cos(a) * 0.7], [Math.sin(a) * 0.58, 0.44, -0.15 + Math.cos(a) * 0.58], 0.02, M).pole([Math.sin(a) * 0.58, 0.44, -0.15 + Math.cos(a) * 0.58], [0, 0.6, -0.15], 0.01, M);
    }
    block(s, 0.78, 0, 0.55, 0.44, 0.4, 0.5, [N, Mat.Curtain], 2);
    manor(s, m, -0.72, 0.68, 0.5, 0.26, 0.32, 1);
    return tree(tree(s, -0.1, 0.75), 0.25, 0.78);
  },
  // Trois murs de ventilateurs face au vent, un dôme, et le tuyau qui descend dans la roche.
  aspirateurs: (m) => {
    const s = yard(S(), 2.1, 1.9, G, Mat.Turf);
    for (let r = 0; r < 3; r++) {
      const z = -0.68 + r * 0.48;
      for (const x of [-0.66, 0, 0.66].slice(0, r === 2 ? 2 : 3)) {
        for (const e of [-0.25, 0.25]) s.box(x + e, 0, z, 0.03, 0.12, 0.2, M, Mat.Plain);
        s.box(x, 0.12, z, 0.6, 0.4, 0.2, H, Mat.Sheet).box(x, 0.52, z, 0.62, 0.03, 0.22, T, Mat.Plain);
        for (let k = 0; k < 6; k++) {
          const fx = x - 0.19 + (k % 3) * 0.19, fy = 0.225 + Math.floor(k / 3) * 0.19;
          rod(s, [fx, fy, z + 0.09], [fx, fy, z + 0.112], 0.078, D, Mat.Plain, 10);
          rod(s, [fx, fy, z + 0.112], [fx, fy, z + 0.12], 0.022, H, Mat.Plain, 6);
        }
        s.pole([x, 0.05, z - 0.14], [x, 0.05, z - 0.24], 0.02, M);
      }
    }
    s.drum(0.68, 0, 0.36, 0.22, 0.12, 14, N, Mat.Slab).dome(0.68, 0.12, 0.36, 0.22, 0.16, 14, H, Mat.Plain);
    for (const z of [0.36]) rod(s, [-0.9, 0.06, z], [0.48, 0.06, z], 0.028, Y, Mat.Plain, 7);
    manor(s, m, -0.5, 0.72, 0.5, 0.24, 0.3, 1);
    return tree(tree(s, 0.2, 0.78), 0.92, 0.78);
  },
  // Une tour de serres : du vert et une lumière violette à chaque étage.
  serrehaute: (m) => {
    const s = yard(S(), 1.7, 1.5);
    s.box(0, 0, -0.1, 0.96, 0.1, 0.8, m.base[0], m.base[1]);
    for (let k = 0; k < 7; k++) {
      const y = 0.1 + k * 0.21, w = 0.86 - 0.05 * (k >> 1), d = 0.7 - 0.05 * (k >> 1);
      s.box(0, y, -0.1, w - 0.06, 0.16, d - 0.06, X, Mat.Curtain).box(0, y + 0.16, -0.1, w, 0.05, d, H, Mat.Plain);
      // Ce qui déborde des balcons.
      for (let q = 0; q < 6; q++) s.box(-w / 2 + 0.07 + (q * (w - 0.14)) / 5, y + 0.01, -0.1 + d / 2, 0.1, 0.07 + 0.05 * (jitter(k * 6 + q, 91) + 0.5), 0.06, G, Mat.Leaf);
      for (let q = 0; q < 4; q++) s.box(w / 2, y + 0.01, -0.36 + q * 0.17, 0.06, 0.07 + 0.05 * (jitter(k * 4 + q, 92) + 0.5), 0.11, G, Mat.Leaf);
    }
    m.crown(s, 0, 1.57, -0.1, 0.5);
    m.gate(s, 0, 0.3, 0.18, 0.22);
    for (const x of [-0.62, 0.62]) for (let k = 0; k < 3; k++) s.box(x, 0, -0.3 + k * 0.3, 0.24, 0.05, 0.18, B, Mat.Planks).box(x, 0.05, -0.3 + k * 0.3, 0.2, 0.045, 0.14, G, Mat.Leaf);
    return tree(s, 0.62, 0.62);
  },
  // La halle, son tapis roulant, et trois tas de couleurs qui en sortent.
  tri: (m) => {
    const s = yard(S(), 2.1, 1.7, A);
    barn(s, m, -0.45, -0.4, 1.0, 0.42, 0.7);
    s.box(-0.45, 0.02, -0.04, 0.5, 0.26, 0.02, D, Mat.Plain);
    s.poly([[0.0, 0.34, -0.36], [0.0, 0.34, -0.22], [0.62, 0.06, -0.22], [0.62, 0.06, -0.36]], [0.3, -1, -0.3], D, Mat.Plain).pole([0.0, 0.33, -0.21], [0.62, 0.05, -0.21], 0.014, Y).pole([0.0, 0.33, -0.37], [0.62, 0.05, -0.37], 0.014, Y);
    for (const [k, c] of ([M, T, Y] as const).entries()) {
      const x = -0.62 + k * 0.56;
      s.box(x - 0.24, 0, 0.42, 0.03, 0.16, 0.44, N, Mat.Slab).box(x, 0, 0.2, 0.5, 0.16, 0.03, N, Mat.Slab);
      heap(s, x, 0.4, 0.19, 0.2, c);
      for (let q = 0; q < 7; q++) s.box(x + jitter(k * 7 + q, 93) * 0.3, 0.02 + 0.1 * (jitter(k * 7 + q, 94) + 0.5), 0.42 + jitter(k * 7 + q, 95) * 0.24, 0.05, 0.04, 0.05, [H, C, c][q % 3], Mat.Sheet);
    }
    heap(s, 0.76, -0.3, 0.26, 0.24, D);
    s.drum(0.55, 0, 0.0, 0.05, 0.06, 9, D, Mat.Plain).pole([0.55, 0.06, 0.0], [0.62, 0.34, -0.06], 0.022, F).pole([0.62, 0.34, -0.06], [0.76, 0.26, -0.2], 0.016, F);
    return m.pride(s, -0.45, 0.42, -0.02, 0.13), s;
  },
  ...WONDER_SHAPES,
};
/** Où se dressent les éoliennes : [x, hauteur de l'essieu, z]. */
export const TURBINES: [number, number, number][] = [[-0.55, 1.225, -0.35], [0.1, 1.225, -0.05], [0.65, 1.225, -0.45]];

export const HOME_SHAPES: Record<ModernHome, (m: Manner) => Shape> = {
  // Le siècle des Lumières : trois étages de hautes fenêtres, une porte cochère, un lanternon à l'huile.
  facade: (m) => {
    const s = S();
    s.box(0, 0, 0, 1.0, 0.24, 0.84, m.base[0], m.base[1]);
    block(s, 0, 0.24, 0, 0.98, 0.5, 0.82, m.wall, 2, m.base);
    m.roof(s, 0, 0.74, 0, 0.98, 0.82);
    m.gate(s, 0, 0.42, 0.15, 0.2);
    for (const x of [-0.32, 0.32]) s.box(x, 0.05, 0.425, 0.12, 0.14, 0.012, D, Mat.Plain).box(x, 0.2, 0.43, 0.17, 0.02, 0.03, O, Mat.Plain);
    s.box(0, 0.23, 0.425, 1.02, 0.025, 0.04, O, Mat.Plain).box(0, 0.48, 0.42, 1.0, 0.018, 0.03, O, Mat.Plain).box(0, 0.72, 0.425, 1.02, 0.03, 0.05, O, Mat.Plain);
    for (const x of [-0.49, 0.49]) s.box(x, 0.24, 0.415, 0.05, 0.5, 0.03, O, Mat.Plain);
    return s;
  },
  // Quatre maisons identiques, collées, une cheminée chacune : on y vit à dix, et l'usine est au bout de la rue.
  rangee: (m) => {
    const s = S();
    block(s, 0, 0, 0, 1.5, 0.5, 0.62, m.wall, 2, m.base);
    m.roof(s, 0, 0.5, 0, 1.5, 0.62);
    for (const x of [-0.56, -0.19, 0.19, 0.56]) s.door(x - 0.07, 0, 0.31, 0.1, 0.24, T);
    for (const x of [-0.375, 0, 0.375]) s.box(x, 0, 0.31, 0.03, 0.52, 0.03, m.base[0], Mat.Plain);
    return s;
  },
  // Cinq étages sur boutiques, autour d'une cour.
  immeuble: (m) => {
    const s = S();
    s.box(0, 0, 0, 1.16, 0.22, 1.0, m.base[0], m.base[1]);
    for (const x of [-0.36, 0.36]) s.box(x, 0.03, 0.505, 0.3, 0.15, 0.02, X, Mat.Plain).poly([[x - 0.18, 0.2, 0.51], [x + 0.18, 0.2, 0.51], [x + 0.18, 0.15, 0.62], [x - 0.18, 0.15, 0.62]], [x, 0, 0], C, Mat.Felt);
    m.gate(s, 0, 0.5, 0.12, 0.17);
    block(s, 0, 0.22, 0, 1.12, 0.78, 0.96, m.wall, 4, m.base);
    m.roof(s, 0, 1, 0, 1.12, 0.96);
    for (const y of [0.42, 0.8]) s.box(0, y, 0.5, 1.0, 0.02, 0.05, D, Mat.Plain);
    return s;
  },
  // Une tour d'habitation et ses balcons, sur un carré d'herbe.
  residence: (m) => {
    const s = floor(S(), 0, 0, 1.3, 1.2, G, Mat.Turf, 0.02);
    block(s, 0, 0, -0.1, 0.72, 2.1, 0.6, [N, Mat.Facade], 13);
    for (let k = 1; k < 13; k++) s.box(-0.18, k * 0.161, 0.23, 0.3, 0.05, 0.08, k % 2 ? T : H, Mat.Plain);
    m.crown(s, 0, 2.1, -0.1, 0.42);
    s.box(0.2, 0, 0.22, 0.16, 0.16, 0.06, X, Mat.Curtain);
    return car(tree(tree(s, -0.5, 0.4, 0.8), 0.52, 0.3, 0.8), 0.15, 0.46, F, true);
  },
  // L'âge numérique : du verre du sol au ciel, un hall éclairé jour et nuit, deux vélos devant.
  verre: (m) => {
    const s = floor(S(), 0, 0, 1.2, 1.1, P, Mat.Slab, 0.02);
    s.box(0, 0, 0, 0.84, 0.16, 0.74, X, Mat.Curtain).box(0, 0.16, 0, 0.9, 0.025, 0.8, H, Mat.Slab);
    block(s, -0.08, 0.18, 0, 0.56, 1.75, 0.58, [N, Mat.Curtain], 12);
    block(s, 0.28, 0.18, -0.06, 0.22, 1.35, 0.44, [H, Mat.Facade], 9);
    m.crown(s, -0.08, 1.93, 0, 0.34);
    for (const x of [-0.42, -0.34]) for (const e of [-0.03, 0.03]) rod(s, [x + e, 0.045, 0.46], [x + e, 0.045, 0.47], 0.025, D, Mat.Plain, 7);
    return tree(tree(s, 0.44, 0.42, 0.75), -0.5, -0.36, 0.7);
  },
  // L'âge des étoiles : du bois, des terrasses en escalier, des arbres à chaque étage, et le toit fait le courant.
  jardin: (m) => {
    const s = floor(S(), 0, 0, 1.25, 1.15, G, Mat.Turf, 0.02);
    for (let k = 0; k < 5; k++) {
      const w = 1.0 - k * 0.13, d = 0.86 - k * 0.09, y = k * 0.3, x = (k % 2 ? 1 : -1) * 0.03 * k;
      block(s, x, y, -0.04, w - 0.08, 0.27, d - 0.1, [B, Mat.Facade], 2, [G, Mat.Turf]);
      s.box(x, y + 0.27, -0.04, w, 0.03, d, O, Mat.Planks).box(x, y + 0.3, -0.04 + d / 2 - 0.035, w - 0.02, 0.03, 0.06, G, Mat.Turf);
      if (k < 4) for (const e of [-1, 1]) s.add(tree(S(), 0, 0, 0.5).move(x + e * (w / 2 - 0.06), y + 0.3, -0.04 + d / 2 - 0.07));
    }
    s.poly([[-0.16, 1.52, 0.14], [0.3, 1.52, 0.14], [0.3, 1.7, -0.26], [-0.16, 1.7, -0.26]], [0, 0, 0], X, Mat.Cells);
    m.gate(s, 0, 0.35, 0.17, 0.2);
    return tree(tree(s, -0.52, 0.46, 0.9), 0.54, 0.44, 0.7);
  },
};

export const HEART_SHAPES: Record<ModernHeart, (m: Manner) => Shape> = {
  // Un perron, un balcon pour les jours de fête, une horloge que tout le monde regarde.
  mairie: (m) => {
    const s = yard(S(), 1.7, 1.25);
    manor(s, m, -0.52, -0.08, 0.5, 0.46, 0.56, 2);
    manor(s, m, 0.52, -0.08, 0.5, 0.46, 0.56, 2);
    const y = manor(s, m, 0, -0.06, 0.56, 0.68, 0.66, 3);
    m.pride(s, 0, y - 0.06, -0.06, 0.2);
    for (let k = 0; k < 3; k++) s.box(0, 0, 0.44 - k * 0.05, 0.44, 0.03 * (k + 1), 0.06, O, Mat.Plain);
    m.gate(s, 0, 0.28, 0.16, 0.3);
    s.box(0, 0.38, 0.33, 0.46, 0.03, 0.14, O, Mat.Plain).box(0, 0.47, 0.395, 0.46, 0.015, 0.015, D, Mat.Plain);
    for (const x of [-0.22, -0.11, 0, 0.11, 0.22]) s.pole([x, 0.4, 0.395], [x, 0.48, 0.395], 0.007, D);
    s.banner(-0.36, 0.5, 0.24, 0.42, 0.18, 0.14).banner(0.36, 0.5, 0.24, 0.42, 0.18, 0.14);
    for (const x of [-0.7, 0.7]) lamp(tree(s, x, 0.42, 0.85), x * 0.6, 0.52);
    return s;
  },
  // Le grain ne craint plus les rats : quatre tours de béton, un élévateur, et un camion qui attend dessous.
  cooperative: (m) => {
    const s = yard(S(), 1.5, 1.2, A, Mat.Slab);
    for (const [k, [x, z]] of ([[-0.42, -0.24], [-0.06, -0.24], [-0.42, 0.12], [-0.06, 0.12]] as const).entries()) {
      tank(s, x, z, 0.175, 1.02 + 0.02 * (k % 2), k % 2 ? H : O);
      for (const h of [0.3, 0.62, 0.92]) s.ringBand(x, h, z, 0.178, 0.02, 14);
    }
    // La tour de l'élévateur, et la passerelle qui verse le grain d'un silo à l'autre.
    s.box(0.26, 0, -0.06, 0.24, 1.36, 0.26, N, Mat.Slab).gable(0.26, 1.36, -0.06, 0.28, 0.3, 0.1, M, Mat.Sheet);
    s.box(-0.14, 1.12, -0.06, 0.62, 0.07, 0.1, M, Mat.Sheet);
    for (const h of [0.35, 0.65, 0.95]) s.box(0.26, h, 0.075, 0.09, 0.1, 0.01, X, Mat.Curtain);
    // Le bureau du peseur, lui, est une maison du pays.
    manor(s, m, 0.56, -0.2, 0.32, 0.26, 0.5, 1);
    rod(s, [0.3, 0.7, 0.07], [0.42, 0.24, 0.36], 0.022, M);
    return car(s, 0.42, 0.42, F, true);
  },
};

const known = new Map<string, Vent[]>();
/** Une maison moderne prend la place d'une ancienne (voir FOOTPRINT dans village.ts) : on garde sa hauteur, on resserre sa façade. */
const TIGHT: Record<ModernHome, number> = { facade: 0.98, rangee: 0.76, immeuble: 0.98, residence: 0.88, verre: 0.92, jardin: 0.92 };
function squeeze(s: Shape, kind: ModernHome): Shape {
  const k = TIGHT[kind];
  for (const f of s.faces) f.v = f.v.map(([x, y, z]) => [x * k, y, z * k]);
  return s;
}
/** Une largeur de bâtiment dans modern/edifices.ts en fait à peu près 1,9 sur le terrain, cour comprise. */
const FIT = 0.9;
export function modernShape(t: Tradition, kind: EdificeId | ModernHome | ModernHeart): Shape {
  vents = [];
  const m = MANNERS[t];
  if (kind in HOME_SHAPES) return squeeze(HOME_SHAPES[kind as ModernHome](m), kind as ModernHome);
  if (kind in HEART_SHAPES) return HEART_SHAPES[kind as ModernHeart](m);
  // Les plus grandes cours dépassent un peu de leur carré : on les ramène à la taille d'une image.
  const s = EDIFICE_SHAPES[kind as EdificeId](m).move(0, 0, 0, FIT);
  known.set(`${t}/${kind}`, vents.map(([x, h, z, k]) => [x * FIT, h * FIT, z * FIT, k]));
  return s;
}
/** Les cheminées de ce bâtiment, en largeurs de bâtiment. */
export function ventsOf(t: Tradition, kind: EdificeId): Vent[] {
  const key = `${t}/${kind}`;
  if (!known.has(key)) modernShape(t, kind);
  return known.get(key)!;
}
export const isModern = (kind: string): kind is EdificeId | ModernHome | ModernHeart => kind in EDIFICE_SHAPES || kind in HOME_SHAPES || kind in HEART_SHAPES;
