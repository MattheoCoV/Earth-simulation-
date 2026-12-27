import { Mat, type Tint } from './materials';
import { ball, block, car, crane, floor, lamp, lattice, manor, rod, tree, vault, type Manner } from './modern-parts';
import { C, D, E, F, G, H, K, L, M, N, O, P, S, T, V, X, Y, type Shape, type V3 } from './shape';

/**
 * Les merveilles des temps modernes (voir modern/wonders.ts) : une seule de chaque au monde, il faut la reconnaître de loin.
 * Mêmes règles que modern-shapes.ts. Le métal et le verre sont les mêmes partout ; le socle, les pavillons et les couronnes viennent du pays.
 */
type WonderId = 'palaisverre' | 'tourfer' | 'geante' | 'tournuages' | 'voiles' | 'oreille' | 'anneau' | 'foretverre' | 'echelle';

/** Une verrière en demi-cylindre dans le sens de la largeur, avec ses arceaux. */
function nave(s: Shape, x: number, y: number, z: number, w: number, d: number, h: number, n = 10): Shape {
  const at = (k: number, e: number): V3 => [x + (e * w) / 2, y + Math.sin((k / n) * Math.PI) * h, z - (Math.cos((k / n) * Math.PI) * d) / 2];
  for (let k = 0; k < n; k++) {
    s.poly([at(k, -1), at(k, 1), at(k + 1, 1), at(k + 1, -1)], [x, y, z], X, Mat.Curtain, [[0, k / 5], [w / 0.62, k / 5], [w / 0.62, (k + 1) / 5], [0, (k + 1) / 5]]);
    for (const e of [-1, 1]) s.poly([[x + (e * w) / 2, y, z], at(k, e), at(k + 1, e)], [x, y, z], X, Mat.Curtain);
  }
  for (let q = 0; q <= 8; q++) for (let k = 0; k < n; k++) s.pole(at(k, -1 + q / 4), at(k + 1, -1 + q / 4), 0.012, H);
  return s;
}

/** Une bulle à facettes : la charpente se voit, et les arbres au travers. */
function bubble(s: Shape, x: number, z: number, r: number, h: number): Shape {
  const sides = 12, rings = 4, at = (a: number, k: number): V3 => {
    const t = (k / rings) * (Math.PI / 2), q = ((a + (k % 2) * 0.5) / sides) * Math.PI * 2;
    return [x + Math.sin(q) * r * Math.cos(t), 0.05 + h * Math.sin(t), z + Math.cos(q) * r * Math.cos(t)];
  };
  s.lathe(x, 0, z, [[r * 1.04, 0], [r * 1.04, 0.07], [r * 0.96, 0.07]], 20, N, Mat.Slab);
  for (let k = 0; k < rings; k++)
    for (let a = 0; a < sides; a++) {
      const side = (k % 2) as 0 | 1;
      s.pole(at(a, k), at(a + 1, k), 0.011, H);
      if (k + 1 === rings) s.pole(at(a, k), [x, 0.05 + h, z], 0.009, H);
      else s.pole(at(a, k), at(a - (side ? 0 : 1), k + 1), 0.009, H).pole(at(a, k), at(a + (side ? 1 : 0), k + 1), 0.009, H);
      // Le bas est vitré plein, et quelques carreaux plus haut prennent le soleil.
      if (k === 0 || (k + 1 < rings && (a * 5 + k * 3) % 7 < 2)) s.poly([at(a, k), at(a + 1, k), at(a + (side ? 1 : 0), k + 1)], [x, 0, z], X, Mat.Curtain);
    }
  return s;
}

/** Une coque de béton blanc, comme une voile gonflée : deux joues posées sur un pied, et une arête qui avance au-dessus du vide. */
function sail(s: Shape, x: number, z: number, w: number, h: number, back = false): Shape {
  const n = 6, m = 4, dir = back ? -1 : 1, y0 = 0.16;
  const at = (e: number, t: number, q: number): V3 => {
    // Du pied (q = 0) à l'arête (q = 1) ; t suit l'arête, du bas de l'arrière à la pointe de devant.
    const a = 0.18 + t * 1.3, top: V3 = [0, h * Math.sin(a), h * 0.62 * (0.35 - Math.cos(a))], puff = Math.sin(q * Math.PI) * 0.16;
    return [x + e * (w / 2) * (1 - q + puff * 1.5), y0 + top[1] * q + puff * h * 0.55, z + dir * (top[2] * q + h * 0.04 * (1 - q))];
  };
  const core: V3 = [x, y0, z - dir * h * 0.02];
  for (const e of [-1, 1])
    for (let k = 0; k < n; k++)
      for (let q = 0; q < m; q++) {
        const p = [at(e, k / n, q / m), at(e, (k + 1) / n, q / m), at(e, (k + 1) / n, (q + 1) / m), at(e, k / n, (q + 1) / m)];
        s.poly(q ? p : p.slice(1), core, H, Mat.Plain);
      }
  for (let k = 0; k < n; k++) s.pole(at(1, k / n, 1), at(1, (k + 1) / n, 1), 0.012, O);
  // Le vitrage, un peu en retrait dans la bouche de la voile.
  for (let q = 0; q < m; q++) {
    const [a, b, c, d] = [at(-1, 0.88, q / m), at(1, 0.88, q / m), at(1, 0.88, (q + 1) / m), at(-1, 0.88, (q + 1) / m)];
    s.poly(q + 1 < m ? [a, b, c, d] : [a, b, c], [x, y0, z - dir * h], X, Mat.Curtain);
  }
  for (const e of [-1, 1]) for (let q = 0; q < m; q++) s.pole(at(e, 1, q / m), at(e, 1, (q + 1) / m), 0.013, O);
  return s;
}

/** Un cercle dans un plan penché : la coupe de la grande oreille. */
const around = (c: V3, u: V3, v: V3, ax: V3, r: number, deep: number, k: number, n: number): V3 => {
  const a = (k / n) * Math.PI * 2, p = Math.cos(a) * r, q = Math.sin(a) * r;
  return [c[0] + u[0] * p + v[0] * q + ax[0] * deep, c[1] + u[1] * p + v[1] * q + ax[1] * deep, c[2] + u[2] * p + v[2] * q + ax[2] * deep];
};

export const WONDER_SHAPES: Record<WonderId, (m: Manner) => Shape> = {
  // Une nef de verre tout en longueur, un transept plus haut au milieu, des drapeaux sur le faîte.
  palaisverre: (m) => {
    const s = floor(S(), 0, 0, 2.2, 1.7, G, Mat.Turf);
    floor(s, 0, 0.6, 0.5, 0.5, P, Mat.Stone, 0.018);
    block(s, 0, 0, -0.15, 2.06, 0.26, 0.92, [N, Mat.Curtain], 1, [X, Mat.Curtain]);
    block(s, 0, 0.26, -0.15, 1.9, 0.18, 0.62, [N, Mat.Curtain], 1, [X, Mat.Curtain]);
    nave(s, 0, 0.44, -0.15, 1.9, 0.56, 0.24);
    // Le transept.
    block(s, 0, 0, -0.12, 0.52, 0.62, 1.12, [N, Mat.Curtain], 2, [X, Mat.Curtain]);
    vault(s, 0, 0.62, -0.12, 0.52, 1.12, 0.32, X, Mat.Curtain, [X, Mat.Curtain], 10);
    for (const z of [-0.68, -0.4, -0.12, 0.16, 0.44]) for (let k = 0; k < 10; k++) {
      const p = (q: number): V3 => [-Math.cos((q / 10) * Math.PI) * 0.265, 0.62 + Math.sin((q / 10) * Math.PI) * 0.325, z];
      s.pole(p(k), p(k + 1), 0.012, H);
    }
    m.gate(s, 0, 0.45, 0.24, 0.32);
    m.pride(s, 0, 0.93, -0.12, 0.12);
    for (const [k, x] of [-0.9, -0.6, 0.6, 0.9].entries()) s.pole([x, 0.66, -0.15], [x, 0.98, -0.15], 0.01, H).poly([[x, 0.98, -0.15], [x + 0.14, 0.96, -0.13], [x + 0.13, 0.88, -0.13], [x, 0.89, -0.15]], [x, 0, -1], [C, T, Y, F][k], Mat.Felt);
    // Deux bassins et leurs jets.
    for (const x of [-0.62, 0.62]) s.drum(x, 0, 0.56, 0.17, 0.05, 14, P, Mat.Stone).drum(x, 0.05, 0.56, 0.145, 0.004, 14, E, Mat.Plain).pole([x, 0.05, 0.56], [x, 0.24, 0.56], 0.012, H);
    return tree(tree(tree(tree(s, -0.98, 0.7), 0.98, 0.7), -0.32, 0.74, 0.8), 0.32, 0.74, 0.8);
  },
  // Quatre pieds qui s'écartent, trois étages, et rien d'autre que du fer.
  tourfer: (m) => {
    const s = floor(S(), 0, 0, 1.7, 1.7, G, Mat.Turf);
    floor(s, 0, 0, 0.5, 1.7, P, Mat.Stone, 0.018), floor(s, 0, 0, 1.7, 0.36, P, Mat.Stone, 0.017);
    const iron: Tint = L, wide = (y: number) => 0.045 + 0.62 * Math.exp(-y * 2.05), C4: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    // Chaque pied est lui-même une petite tour penchée.
    for (const [i, j] of C4) {
      s.frustum(i * 0.62, 0, j * 0.62, 0.3, 0.07, 0.3, 0.26, 0.26, m.base[0], m.base[1]);
      const at = (y: number, a: number, b: number): V3 => {
        const w = wide(y), t = 0.24 * (1 - y / 0.62) + 0.05;
        return [i * (w - (a * t) / 2), 0.05 + y, j * (w - (b * t) / 2)];
      };
      for (let k = 0; k < 5; k++) {
        const y = k * 0.124, y2 = y + 0.124;
        for (const [a, b, a2, b2] of [[0, 0, 2, 0], [2, 0, 2, 2], [2, 2, 0, 2], [0, 2, 0, 0]] as const) {
          s.pole(at(y, a, b), at(y2, a, b), 0.017, iron).pole(at(y, a, b), at(y2, a2, b2), 0.009, iron).pole(at(y2, a, b), at(y2, a2, b2), 0.009, iron);
        }
      }
    }
    // Les grands arcs du bas.
    for (let e = 0; e < 4; e++) {
      const turn = (x: number, y: number): V3 => (e < 2 ? [x, y, (e ? -1 : 1) * 0.5] : [(e === 2 ? -1 : 1) * 0.5, y, x]);
      for (let k = 0; k < 10; k++) {
        const p = (q: number): [number, number] => [-Math.cos((q / 10) * Math.PI) * 0.42, 0.1 + Math.sin((q / 10) * Math.PI) * 0.36];
        s.pole(turn(...p(k)), turn(...p(k + 1)), 0.018, iron);
      }
    }
    // Trois plates-formes, puis la flèche.
    s.box(0, 0.44, 0, 0.72, 0.03, 0.72, iron, Mat.Plain).box(0, 0.47, 0, 0.66, 0.05, 0.66, X, Mat.Curtain, [iron, Mat.Plain]);
    lattice(s, 0, 0.52, 0, 0.48, 0.24, 0.42, 4, iron, 0.02);
    s.box(0, 0.93, 0, 0.33, 0.03, 0.33, iron, Mat.Plain).box(0, 0.96, 0, 0.27, 0.04, 0.27, X, Mat.Curtain, [iron, Mat.Plain]);
    lattice(s, 0, 1.0, 0, 0.2, 0.07, 0.86, 9, iron, 0.016);
    s.box(0, 1.85, 0, 0.13, 0.05, 0.13, iron, Mat.Plain).box(0, 1.9, 0, 0.07, 0.05, 0.07, Y, Mat.Plain).pole([0, 1.95, 0], [0, 2.2, 0], 0.012, D);
    // Les pavillons des guichets, à la mode du pays.
    manor(s, m, -0.62, 0, 0.22, 0.16, 0.26, 1);
    manor(s, m, 0.62, 0, 0.22, 0.16, 0.26, 1);
    for (let k = 0; k < 7; k++) s.box(-0.18 + k * 0.05, 0.018, 0.72 + (k % 2) * 0.05, 0.022, 0.07, 0.022, [C, D, T, O, F][k % 5], Mat.Plain);
    return lamp(lamp(s, -0.28, 0.78), 0.28, 0.78);
  },
  // Une femme debout, un livre contre elle, une lampe au bout du bras.
  geante: (m) => {
    const s = S().lathe(0, 0, 0, [[0.95, 0], [0.92, 0.05], [0, 0.05]], 11, P, Mat.Stone);
    s.frustum(0, 0.05, 0, 1.0, 0.13, 1.0, 0.86, 0.86, m.base[0], m.base[1]).frustum(0, 0.18, 0, 0.6, 0.44, 0.6, 0.46, 0.46, P, Mat.Stone).box(0, 0.6, 0, 0.54, 0.05, 0.54, m.base[0], m.base[1]);
    m.gate(s, 0, 0.3, 0.16, 0.26);
    const g: Tint = V;
    // La robe et ses plis, la ceinture, les épaules.
    s.lathe(0, 0.65, 0, [[0.2, 0], [0.185, 0.2], [0.15, 0.42], [0.125, 0.54], [0.15, 0.66], [0.14, 0.76], [0.05, 0.82]], 12, g, Mat.Plain);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      s.pole([Math.sin(a) * 0.19, 0.66, Math.cos(a) * 0.19], [Math.sin(a + 0.25) * 0.125, 1.17, Math.cos(a + 0.25) * 0.125], 0.016, g);
    }
    s.pole([-0.13, 1.38, 0.05], [0.1, 1.12, 0.14], 0.03, O);
    ball(s, 0, 1.55, 0.01, 0.075, g);
    // Sa coiffe : celle du pays, et des rayons autour.
    for (let k = 0; k < 7; k++) {
      const a = ((k - 3) / 3) * 1.25;
      s.pole([Math.sin(a) * 0.07, 1.6 + Math.cos(a) * 0.03, 0], [Math.sin(a) * 0.17, 1.6 + Math.cos(a) * 0.13, 0], 0.009, Y);
    }
    m.pride(s, 0, 1.6, 0, 0.05);
    // Le bras levé et sa lampe ; l'autre tient un livre.
    rod(s, [0.12, 1.4, 0], [0.25, 1.72, 0.03], 0.038, g, Mat.Plain, 7);
    s.lathe(0.26, 1.72, 0.03, [[0.02, 0], [0.055, 0.06], [0.05, 0.08]], 9, Y, Mat.Plain), ball(s, 0.26, 1.84, 0.03, 0.05, Y);
    rod(s, [-0.13, 1.38, 0.02], [-0.19, 1.14, 0.1], 0.036, g, Mat.Plain, 7);
    s.box(-0.17, 1.08, 0.15, 0.13, 0.19, 0.035, O, Mat.Plain);
    // Le ponton des bateaux de visiteurs.
    s.box(0.72, 0.03, 0.52, 0.5, 0.03, 0.12, L, Mat.Planks);
    return tree(tree(lamp(lamp(s, -0.36, 0.62), 0.36, 0.62), -0.68, -0.3, 0.8), 0.66, -0.36, 0.8);
  },
  // Des étages en gradins jusqu'aux nuages, et la couronne du pays tout en haut.
  tournuages: (m) => {
    const s = floor(S(), 0, 0, 1.5, 1.5, P, Mat.Stone);
    const tiers: [number, number, number, number][] = [[1.02, 0, 0.34, 3], [0.8, 0.34, 0.34, 3], [0.6, 0.68, 0.44, 4], [0.42, 1.12, 0.4, 4], [0.28, 1.52, 0.2, 2]];
    for (const [w, y, h, f] of tiers) {
      block(s, 0, y, 0, w, h, w, m.wall, f, m.base);
      // Des arêtes de métal montent sans s'arrêter : c'est ce qui la fait paraître si haute.
      for (const e of [-1, 0, 1]) for (const q of [-1, 1]) s.box(e * w * 0.3, y, q * (w / 2 + 0.006), 0.03, h + 0.03, 0.018, M, Mat.Plain).box(q * (w / 2 + 0.006), y, e * w * 0.3, 0.018, h + 0.03, 0.03, M, Mat.Plain);
      s.box(0, y + h - 0.012, 0, w + 0.03, 0.024, w + 0.03, O, Mat.Plain);
    }
    m.crown(s, 0, 1.72, 0, 0.24);
    s.pole([0, 1.8, 0], [0, 2.2, 0], 0.014, M), ball(s, 0, 2.2, 0, 0.022, F);
    m.gate(s, 0, 0.52, 0.2, 0.26);
    s.box(0, 0.27, 0.6, 0.36, 0.02, 0.16, D, Mat.Plain);
    for (const [k, x] of [-0.56, -0.2, 0.34, 0.62].entries()) car(s, x, 0.68, [Y, D, Y, C][k], true, 0.8);
    return lamp(lamp(s, -0.66, 0.58), 0.66, 0.58);
  },
  // Deux rangées de voiles sur une esplanade au ras de l'eau.
  voiles: (m) => {
    const s = floor(S(), 0, 0, 2.2, 1.7, P, Mat.Stone, 0.03);
    s.box(0, 0.03, -0.08, 1.9, 0.13, 1.24, K, Mat.Slab, [P, Mat.Stone]);
    for (let k = 0; k < 5; k++) s.box(0, 0.03, 0.56 + k * 0.045, 1.2 + k * 0.05, 0.13 - k * 0.025, 0.05, P, Mat.Stone);
    for (const [x, k] of [[-0.46, 1], [0.42, 0.8]]) {
      sail(s, x, 0.2, 0.62 * k, 0.62 * k);
      sail(s, x, -0.12, 0.78 * k, 1.0 * k);
      sail(s, x, -0.4, 0.62 * k, 0.74 * k);
      sail(s, x, -0.46, 0.56 * k, 0.52 * k, true);
    }
    // Le petit pavillon du restaurant est du pays.
    manor(s, m, 0.86, 0.36, 0.26, 0.16, 0.26, 1, 0.16);
    m.pride(s, 0.86, 0.36, 0.36, 0.06);
    for (const x of [-0.9, -0.5, 0, 0.5]) lamp(s, x, 0.8, 0.16);
    for (let k = 0; k < 9; k++) s.box(-0.5 + k * 0.12, 0.16, 0.5 + 0.03 * (k % 3), 0.024, 0.075, 0.024, [C, D, T, O, F][k % 5], Mat.Plain);
    return s;
  },
  // Une coupe immense, penchée vers le ciel, sur son chariot de poutrelles.
  oreille: (m) => {
    const s = floor(S(), 0, 0, 2.1, 1.8, G, Mat.Turf);
    s.lathe(0, 0, -0.1, [[0.66, 0], [0.66, 0.05], [0.6, 0.05]], 24, N, Mat.Slab);
    for (const e of [-1, 1]) {
      lattice(s, e * 0.4, 0.05, -0.1, 0.34, 0.12, 0.72, 5, H, 0.017);
      s.box(e * 0.4, 0.75, -0.1, 0.14, 0.12, 0.16, M, Mat.Plain);
    }
    s.pole([-0.4, 0.4, -0.1], [0.4, 0.4, -0.1], 0.02, H).pole([-0.4, 0.8, -0.1], [0.4, 0.8, -0.1], 0.034, M);
    // Le repère de la coupe : son axe regarde en haut et vers nous.
    const ax: V3 = [0.28, 0.76, 0.58], u: V3 = [0.938, -0.345, 0], v: V3 = [0.2, 0.545, -0.814], c: V3 = [-0.02, 0.86, -0.02], n = 26, R = 0.98;
    const deep = (r: number) => 0.34 * (r / R) ** 2;
    const rings = [0, 0.3, 0.58, 0.8, R];
    for (let q = 0; q + 1 < rings.length; q++)
      for (let k = 0; k < n; k++) {
        const p = [around(c, u, v, ax, rings[q], deep(rings[q]), k, n), around(c, u, v, ax, rings[q], deep(rings[q]), k + 1, n), around(c, u, v, ax, rings[q + 1], deep(rings[q + 1]), k + 1, n), around(c, u, v, ax, rings[q + 1], deep(rings[q + 1]), k, n)];
        const back: V3 = [c[0] - ax[0] * 3, c[1] - ax[1] * 3, c[2] - ax[2] * 3], front: V3 = [c[0] + ax[0] * 3, c[1] + ax[1] * 3, c[2] + ax[2] * 3];
        const face = q ? p : [p[0], p[2], p[3]];
        s.poly(face, back, (k >> 1) % 2 ? H : O, Mat.Plain);
        s.poly(face.map(([x, y, z]): V3 => [x - ax[0] * 0.02, y - ax[1] * 0.02, z - ax[2] * 0.02]), front, M, Mat.Plain);
      }
    for (let k = 0; k < n; k++) s.pole(around(c, u, v, ax, R, deep(R), k, n), around(c, u, v, ax, R, deep(R), k + 1, n), 0.016, M);
    // Trois bras tiennent le cornet.
    const top: V3 = [c[0] + ax[0] * 0.78, c[1] + ax[1] * 0.78, c[2] + ax[2] * 0.78];
    for (const k of [2, 11, 19]) s.pole(around(c, u, v, ax, R * 0.86, deep(R * 0.86), k, n), top, 0.012, M);
    ball(s, ...top, 0.06, F);
    manor(s, m, -0.78, 0.6, 0.42, 0.2, 0.3, 1);
    m.pride(s, -0.78, 0.36, 0.6, 0.07);
    return tree(tree(car(s, 0.5, 0.72, C, true), 0.86, 0.6), 0.9, -0.62);
  },
  // Un anneau à demi enterré, quatre puits, et le grand hall au bord.
  anneau: (m) => {
    const s = floor(S(), 0, 0, 2.2, 2.0, G, Mat.Turf), n = 32, R = 0.86, r = 0.075;
    const at = (k: number, q: number): V3 => {
      const a = (k / n) * Math.PI * 2, t = (q / 6) * Math.PI, d = R + Math.cos(t) * r;
      return [Math.sin(a) * d, Math.sin(t) * r * 1.3, Math.cos(a) * d * 0.94];
    };
    for (let k = 0; k < n; k++)
      for (let q = 0; q < 6; q++) {
        const a = ((k + 0.5) / n) * Math.PI * 2, core: V3 = [Math.sin(a) * R, 0, Math.cos(a) * R * 0.94];
        s.poly([at(k, q), at(k + 1, q), at(k + 1, q + 1), at(k, q + 1)], core, q === 3 || q === 2 ? (k % 2 ? T : H) : N, Mat.Plain);
      }
    // Les champs, au milieu, n'ont rien remarqué.
    for (let k = 0; k < 6; k++) floor(s, -0.42 + (k % 3) * 0.42, k < 3 ? -0.24 : 0.2, 0.36, 0.36, [G, Y, O][(k * 2) % 3], Mat.Turf, 0.02);
    for (const [x, z] of [[-0.3, 0.16], [0.08, 0.26], [0.36, -0.2]]) s.box(x, 0.02, z, 0.07, 0.04, 0.035, H, Mat.Plain).box(x + 0.045, 0.045, z, 0.025, 0.025, 0.025, D, Mat.Plain);
    // Quatre puits d'accès, et leurs maisons.
    for (const [x, z] of [[-0.86, 0], [0.86, 0], [0, -0.81]]) s.drum(x, 0, z, 0.15, 0.16, 16, N, Mat.Slab).drum(x, 0.16, z, 0.12, 0.012, 16, X, Mat.Plain);
    s.box(0, 0, 0.76, 0.86, 0.34, 0.42, H, Mat.Sheet).box(0, 0.12, 0.975, 0.8, 0.1, 0.012, X, Mat.Plain).box(0, 0.34, 0.76, 0.9, 0.03, 0.46, T, Mat.Plain);
    s.dome(0, 0.37, 0.76, 0.19, 0.17, 16, X, Mat.Curtain);
    manor(s, m, -0.66, 0.78, 0.34, 0.2, 0.3, 1);
    m.gate(s, 0.26, 0.98, 0.14, 0.2);
    m.pride(s, 0.66, 0, 0.8, 0.1);
    return s;
  },
  // Trois bulles de verre serrées, et ce qu'elles gardent.
  foretverre: (m) => {
    const s = floor(S(), 0, 0, 2.2, 1.8, G, Mat.Turf);
    const domes: [number, number, number, number][] = [[-0.46, -0.22, 0.6, 0.78], [0.5, -0.32, 0.5, 0.62], [0.16, 0.42, 0.4, 0.46]];
    for (const [x, z, r, h] of domes) {
      floor(s, x, z, r * 1.2, r * 1.2, G, Mat.Turf, 0.03);
      const many = Math.round(r * 16);
      for (let k = 0; k < many; k++) {
        const a = k * 2.4, d = r * 0.72 * Math.sqrt((k + 0.4) / many), tall = (0.72 + 0.28 * ((k * 7) % 5) / 4) * (h - 0.1) * Math.sqrt(Math.max(0.12, 1 - (d / r) ** 2)) * 2.4;
        tree(s, x + Math.sin(a) * d, z + Math.cos(a) * d, Math.max(0.6, tall));
      }
      bubble(s, x, z, r, h);
    }
    manor(s, m, -0.42, 0.68, 0.4, 0.18, 0.26, 1);
    m.gate(s, -0.42, 0.82, 0.14, 0.17);
    m.pride(s, 0.82, 0, 0.6, 0.09);
    s.drum(0.68, 0, 0.66, 0.14, 0.02, 14, E, Mat.Plain);
    return s;
  },
  // Une dalle, des haubans, et un câble qui ne s'arrête pas (le reste : skyCables dans modern-map.ts).
  echelle: (m) => {
    const s = S().lathe(0, 0, 0, [[1.02, 0], [0.98, 0.07], [0, 0.07]], 16, N, Mat.Slab);
    s.lathe(0, 0.07, 0, [[0.62, 0], [0.56, 0.12], [0.3, 0.16], [0.24, 0.42], [0.2, 0.46], [0, 0.46]], 16, H, Mat.Slab);
    s.lathe(0, 0.3, 0, [[0.262, 0], [0.252, 0.06]], 16, X, Mat.Curtain).lathe(0, 0.185, 0, [[0.5, 0], [0.48, 0.03]], 16, T, Mat.Plain);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.3, x = Math.sin(a), z = Math.cos(a);
      s.frustum(x * 0.86, 0.07, z * 0.86, 0.13, 0.12, 0.13, 0.07, 0.07, M, Mat.Plain).pole([x * 0.86, 0.17, z * 0.86], [x * 0.03, 1.36, z * 0.03], 0.009, M);
    }
    // Le câble, et trois cabines qui se croisent.
    s.pole([0, 0.4, 0], [0, 2.2, 0], 0.022, H);
    for (const [y, c] of [[0.72, C], [1.18, H], [1.7, T]] as const) s.lathe(0, y, 0, [[0.02, 0], [0.085, 0.05], [0.085, 0.16], [0.02, 0.22]], 10, c, Mat.Plain).lathe(0, y + 0.08, 0, [[0.088, 0], [0.088, 0.045]], 10, X, Mat.Plain);
    s.lathe(0, 1.34, 0, [[0.1, 0], [0.13, 0.02], [0.1, 0.05]], 14, M, Mat.Plain);
    // Les gares du bas gardent les toits du pays.
    manor(s, m, -0.62, 0.42, 0.34, 0.2, 0.26, 1, 0.07);
    manor(s, m, 0.62, 0.42, 0.34, 0.2, 0.26, 1, 0.07);
    m.gate(s, 0, 0.6, 0.18, 0.2);
    m.pride(s, 0, 0.07, 0.86, 0.09);
    return crane(s, 0.62, -0.5, 0.42, 0.26, Y);
  },
};
