import type { Tradition } from '../society/culture';
import { Mat, type Tint } from './materials';
import { MANNERS, lattice, rod } from './modern-parts';
import { B, C, D, F, G, H, M, N, O, P, R, S, T, W, type Shape, type V3 } from './shape';

/**
 * Ce que l'on bâtit au bout d'un pays pour voir venir (voir borders/ranks.ts) : une plate-forme sur quatre troncs, une tour de pierre,
 * une redoute basse et ses canons, un fort dont on ne voit que les coupoles, un poste de radar. Les tours changent d'un peuple à l'autre ;
 * à partir du béton, on se ressemble davantage. Mêmes règles que buildings.ts : la porte vers +z, qui est toujours du côté de chez soi.
 */
export type PostForm = 'posteguet' | 'postetour' | 'posteredoute' | 'postefort' | 'posteradar' | 'posteantenne' | 'posteassise';
export const POST_FORMS: PostForm[] = ['posteguet', 'postetour', 'posteredoute', 'postefort', 'posteradar', 'posteantenne', 'posteassise'];

/** Où brûle le feu d'alarme (ou la lampe rouge), pour chaque rang de tour. */
export const BEACON: V3[] = [[0.46, 1.36, 0.1], [0.56, 1.5, 0.14], [-0.62, 0.86, 0.34], [0.44, 0.62, 0.3], [0, 1.3, -0.1]];
/** À quelle hauteur tourne l'antenne. */
export const DISH_Y = 1.24;

const TOP: Record<Tradition, Mat> = { ronde: Mat.Thatch, longue: Mat.Planks, terrasse: Mat.Hide, pilotis: Mat.Leaf, feutre: Mat.Felt, tertre: Mat.Turf };
const SOLID: Record<Tradition, [Tint, Mat]> = { ronde: [W, Mat.Adobe], longue: [P, Mat.Stone], terrasse: [W, Mat.Adobe], pilotis: [P, Mat.Stone], feutre: [W, Mat.Adobe], tertre: [P, Mat.Stone] };

/** Un panier de fer plein de bois, au bout d'une potence. */
const basket = (s: Shape, [x, y, z]: V3, from: V3): Shape => {
  s.pole(from, [x, y - 0.12, z], 0.022, D);
  s.lathe(x, y - 0.13, z, [[0.03, 0], [0.09, 0.07], [0.1, 0.12]], 8, D, Mat.Plain);
  for (const a of [0, 1.05, 2.1]) s.pole([x - Math.cos(a) * 0.09, y - 0.03, z - Math.sin(a) * 0.09], [x + Math.cos(a) * 0.09, y + 0.03, z + Math.sin(a) * 0.09], 0.02, B);
  return s;
};
/** Le bois sec que l'on n'a pas le droit de brûler pour se chauffer. */
const pile = (s: Shape, x: number, z: number, n = 3): Shape => {
  for (let k = 0; k < n; k++) for (let j = 0; j < n - k; j++) rod(s, [x - 0.13, 0.04 + k * 0.066, z + (j - (n - k - 1) / 2) * 0.078], [x + 0.13, 0.04 + k * 0.066, z + (j - (n - k - 1) / 2) * 0.078], 0.037, B, Mat.Plain, 6);
  return s;
};
const slit = (s: Shape, x: number, y: number, z: number) => s.box(x, y, z, 0.05, 0.2, 0.025, D, Mat.Plain);

const guet = (t: Tradition): Shape => {
  const s = S(), y = 0.98;
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.pole([i * 0.4, 0, j * 0.4], [i * 0.27, y, j * 0.27], 0.036).pole([i * 0.25, y, j * 0.25], [i * 0.25, y + 0.5, j * 0.25], 0.024);
  for (const e of [-1, 1]) s.pole([-0.36 * e, 0.24, 0.36], [0.31 * e, 0.68, 0.31], 0.018).pole([-0.36 * e, 0.24, -0.36], [0.31 * e, 0.68, -0.31], 0.018).pole([0.36 * e, 0.24, -0.36], [0.31 * e, 0.68, 0.31], 0.018);
  s.box(0, y, 0, 0.7, 0.05, 0.7, B, Mat.Planks);
  // Un garde-corps, de ce que l'on a : des peaux, des branches ou des planches.
  const wall: [Tint, Mat] = t === 'feutre' ? [O, Mat.Felt] : t === 'terrasse' ? [B, Mat.Hide] : t === 'tertre' ? [B, Mat.Logs] : t === 'longue' ? [B, Mat.Planks] : [B, Mat.Sticks];
  for (const e of [-1, 1]) s.box(e * 0.32, y + 0.05, 0, 0.03, 0.18, 0.66, ...wall);
  s.box(0, y + 0.05, -0.32, 0.66, 0.18, 0.03, ...wall).box(0.16, y + 0.05, 0.32, 0.34, 0.18, 0.03, ...wall);
  if (t === 'ronde') s.cone(0, y + 0.5, 0, 0.5, 0.4, 10, R, Mat.Thatch, 0.03);
  else if (t === 'feutre') s.cone(0, y + 0.48, 0, 0.44, 0.34, 8, O, Mat.Felt, 0.01).lathe(0, y + 0.48, 0, [[0.445, 0], [0.445, 0.05]], 8, T, Mat.Plain);
  else if (t === 'terrasse') s.poly([[-0.4, y + 0.46, 0.36], [0.4, y + 0.46, 0.36], [0.4, y + 0.58, -0.36], [-0.4, y + 0.58, -0.36]], [0, 0, 0], O, Mat.Hide).poly([[-0.4, y + 0.45, 0.36], [0.4, y + 0.45, 0.36], [0.4, y + 0.57, -0.36], [-0.4, y + 0.57, -0.36]], [0, 3, 0], O, Mat.Hide);
  else if (t === 'pilotis') s.frustum(0, y + 0.48, 0, 0.92, 0.3, 0.92, 0.14, 0.14, R, Mat.Leaf);
  else if (t === 'tertre') {
    // Des pieux taillés en pointe tout autour, et l'herbe du toit presque jusqu'à eux.
    s.gable(0, y + 0.46, 0, 0.8, 0.86, 0.46, R, TOP[t], { end: [B, Mat.Planks], thick: 0.05 });
    for (const e of [-1, 1]) for (let k = 0; k < 5; k++) s.pole([e * 0.345, y - 0.04, -0.28 + k * 0.14], [e * 0.37, y + 0.3, -0.28 + k * 0.14], 0.022);
  } else s.gable(0, y + 0.48, 0, 0.76, 0.84, 0.32, R, TOP[t], { end: null, thick: 0.04 });
  s.ladder([-0.14, 0, 0.72], [-0.14, y + 0.06, 0.34], 0.15);
  return pile(basket(s, BEACON[0], [0.26, y + 0.3, 0.1]), 0.1, -0.02);
};

const tour = (t: Tradition): Shape => {
  const [tint, mat] = SOLID[t], s = S(), round = t === 'longue' || t === 'ronde';
  // Un pied plus large, un fût qui se resserre, la porte au premier étage et une échelle que l'on retire.
  if (round) s.lathe(0, 0, 0, [[0.5, 0], [0.42, 0.22], [0.37, 1.18]], 14, tint, mat);
  else if (t === 'pilotis') s.frustum(0, 0, 0, 0.94, 0.62, 0.94, 0.72, 0.72, tint, mat);
  else if (t === 'feutre') s.frustum(0, 0, 0, 1.02, 1.26, 1.02, 0.62, 0.62, tint, mat);
  else s.frustum(0, 0, 0, 0.9, 1.2, 0.9, 0.72, 0.72, tint, mat);
  const face = (y: number) => (round ? 0.42 - 0.05 * y : t === 'pilotis' ? 0.47 - 0.17 * y : t === 'feutre' ? 0.51 - 0.16 * y : 0.45 - 0.075 * y);
  const sill = t === 'pilotis' ? 0.3 : 0.44;
  s.door(0, sill, face(sill + 0.12), 0.15, 0.26, T).ladder([0, 0, 0.78], [0, sill, face(sill) + 0.02], 0.15);
  if (t !== 'pilotis') slit(slit(s, -0.18, 0.86, face(0.86) - (round ? 0.05 : 0)), 0.18, 0.86, face(0.86) - (round ? 0.05 : 0));
  const crown = (y: number, w: number, n: number, k = 0.13) => {
    for (let q = 0; q < n; q++) for (const e of [-1, 1]) {
      const p = -w / 2 + ((q + 0.5) / n) * w;
      s.box(p, y, e * (w / 2 - 0.04), k, 0.13, 0.08, tint, mat).box(e * (w / 2 - 0.04), y, p, 0.08, 0.13, k, tint, mat);
    }
  };
  if (t === 'longue') {
    // Un hourd de bois en surplomb, sous un toit pointu.
    s.lathe(0, 1.1, 0, [[0.37, 0], [0.5, 0.1], [0.5, 0.36]], 12, B, Mat.Planks);
    for (let k = 0; k < 6; k++) s.box(Math.sin(k * 1.047) * 0.5, 1.28, Math.cos(k * 1.047) * 0.5, 0.1, 0.08, 0.1, D, Mat.Plain);
    s.cone(0, 1.46, 0, 0.6, 0.5, 12, R, Mat.Planks, 0.03);
  } else if (t === 'ronde') {
    for (const y of [0.66, 1.02]) for (let k = 0; k < 7; k++) s.pole([Math.sin(k * 0.9) * 0.3, y, Math.cos(k * 0.9) * 0.3], [Math.sin(k * 0.9) * 0.5, y, Math.cos(k * 0.9) * 0.5], 0.022);
    s.lathe(0, 1.18, 0, [[0.4, 0], [0.42, 0.18], [0.36, 0.18]], 14, tint, mat).ringBand(0, 1.2, 0, 0.425, 0.13, 14);
    for (let k = 0; k < 4; k++) s.pole([Math.sin(k * 1.57 + 0.78) * 0.3, 1.2, Math.cos(k * 1.57 + 0.78) * 0.3], [Math.sin(k * 1.57 + 0.78) * 0.3, 1.58, Math.cos(k * 1.57 + 0.78) * 0.3], 0.02);
    s.cone(0, 1.56, 0, 0.46, 0.3, 12, R, Mat.Thatch, 0.03);
  } else if (t === 'terrasse') {
    s.box(0, 1.2, 0, 0.8, 0.07, 0.8, tint, Mat.Plain).band([-0.36, 1.02, 0.375], [0.36, 1.02, 0.375], 0.13, [0, 1, 0]);
    crown(1.27, 0.8, 4);
    for (const i of [-1, 1]) for (const j of [-1, 1]) s.frustum(i * 0.36, 1.27, j * 0.36, 0.14, 0.26, 0.14, 0.03, 0.03, tint, mat);
  } else if (t === 'pilotis') {
    // Un pavillon de bois à deux toits, posé sur son socle de pierre.
    let y = 0.62;
    for (const w of [0.66, 0.5]) {
      s.box(0, y, 0, w, 0.32, w, T, Mat.Planks);
      for (const e of [-0.24, 0.24]) s.box(e * w, y + 0.09, w / 2, 0.12, 0.13, 0.02, D, Mat.Plain);
      s.frustum(0, y + 0.3, 0, w * 1.6, 0.17, w * 1.6, w * 0.8, w * 0.8, R, Mat.Leaf);
      for (const i of [-1, 1]) for (const j of [-1, 1]) s.pole([i * w * 0.76, y + 0.31, j * w * 0.76], [i * w * 0.88, y + 0.4, j * w * 0.88], 0.018, T);
      y += 0.44;
    }
    s.frustum(0, y, 0, 0.42, 0.2, 0.42, 0.03, 0.03, R, Mat.Leaf);
  } else if (t === 'feutre') {
    // Une tour à feu des steppes : tout en pente, avec ses lits de roseaux.
    for (const y of [0.3, 0.62, 0.94]) s.box(0, y, 0, 1.02 - 0.32 * y, 0.035, 1.02 - 0.32 * y, B, Mat.Sticks);
    s.box(0, 1.26, 0, 0.74, 0.06, 0.74, tint, Mat.Plain);
    crown(1.32, 0.74, 3, 0.15);
    s.lathe(-0.1, 1.32, 0, [[0.2, 0], [0.2, 0.16], [0, 0.3]], 8, O, Mat.Felt);
  } else {
    // Grosses pierres, échauguettes aux coins, un toit d'herbe très raide.
    for (const i of [-1, 1]) for (const j of [-1, 1]) s.lathe(i * 0.34, 0.92, j * 0.34, [[0.02, 0], [0.12, 0.13], [0.12, 0.42]], 8, tint, mat).cone(i * 0.34, 1.34, j * 0.34, 0.15, 0.22, 8, R, Mat.Planks, 0.02);
    s.box(0, 1.2, 0, 0.78, 0.06, 0.78, tint, Mat.Plain).gable(0, 1.26, 0, 0.7, 0.72, 0.44, R, Mat.Turf, { end: [P, Mat.Stone], thick: 0.05 });
  }
  basket(s, BEACON[1], [0.34, 1.16, 0.1]);
  return pile(s, -0.6, 0.36, 2);
};

/** Où dort la garnison d'une redoute. */
const barracks = (s: Shape, t: Tradition): void => {
  const holes = (z: number, ...at: number[]) => { for (const x of at) s.box(x, 0.09, z, 0.08, 0.11, 0.015, D, Mat.Plain); };
  if (t === 'ronde') {
    for (const [x, z, r] of [[-0.16, -0.08, 0.2], [0.19, -0.02, 0.16]] as const) s.drum(x, 0.02, z, r, 0.22, 10, W, Mat.Adobe).cone(x, 0.24, z, r * 1.25, r * 1.2, 10, R, Mat.Thatch, 0.02).box(x, 0.02, z + r, 0.09, 0.15, 0.02, D, Mat.Plain);
  } else if (t === 'terrasse') {
    s.box(-0.08, 0, -0.08, 0.4, 0.24, 0.32, W, Mat.Adobe).box(0.2, 0, -0.04, 0.2, 0.36, 0.26, W, Mat.Adobe).box(-0.08, 0.24, -0.08, 0.44, 0.03, 0.36, W, Mat.Plain).box(0.2, 0.36, -0.04, 0.24, 0.03, 0.3, W, Mat.Plain).ladder([-0.02, 0.02, 0.2], [-0.02, 0.3, 0.08], 0.08);
    for (const x of [-0.24, -0.14]) s.pole([x, 0.2, 0.04], [x, 0.2, 0.13], 0.014);
    holes(0.085, -0.2);
  } else if (t === 'pilotis') {
    for (const x of [-0.24, 0, 0.24]) for (const z of [-0.2, 0.08]) s.pole([x, 0, z], [x, 0.12, z], 0.02);
    s.box(0, 0.12, -0.06, 0.6, 0.03, 0.38, B, Mat.Planks).box(0, 0.15, -0.06, 0.48, 0.16, 0.26, W, Mat.Sticks).gable(0, 0.31, -0.06, 0.4, 0.6, 0.22, R, Mat.Leaf, { end: [W, Mat.Sticks], thick: 0.03, flare: 0.05 }).box(0, 0.15, 0.072, 0.1, 0.13, 0.015, D, Mat.Plain);
  } else if (t === 'feutre') {
    for (const [x, z, r] of [[-0.18, -0.08, 0.19], [0.19, -0.02, 0.16]] as const) s.drum(x, 0.02, z, r, 0.16, 12, O, Mat.Felt).dome(x, 0.18, z, r * 1.03, r * 0.55, 12, O, Mat.Felt, 3).box(x, 0.02, z + r, 0.09, 0.14, 0.02, T, Mat.Plain);
  } else if (t === 'tertre') {
    s.frustum(0, 0, -0.08, 0.66, 0.3, 0.42, 0.36, 0.14, G, Mat.Turf).box(0, 0, 0.1, 0.36, 0.22, 0.05, P, Mat.Stone);
    holes(0.13, -0.1, 0.1);
  } else {
    s.box(0, 0, -0.06, 0.52, 0.28, 0.3, W, Mat.Daub).gable(0, 0.28, -0.06, 0.38, 0.62, 0.2, R, Mat.Tiles, { end: [W, Mat.Daub], thick: 0.03 }).box(0.16, 0.28, -0.08, 0.07, 0.28, 0.07, P, Mat.Stone);
    holes(0.095, -0.15, 0.15);
  }
};

/** Basse, en étoile, de la terre sur la pierre, des canons qui dépassent et un mât. */
const redoute = (t: Tradition): Shape => {
  const [tint, mat] = SOLID[t], s = S(), h = 0.34, star: [number, number][] = [], n = 4;
  for (let k = 0; k < n * 4; k++) {
    const a = (Math.floor(k / 4) * Math.PI) / 2 + Math.PI / 4 + [-0.52, -0.2, 0.2, 0.52][k % 4], r = [0.68, 0.98, 0.98, 0.68][k % 4];
    star.push([Math.sin(a) * r, Math.cos(a) * r * 0.98]);
  }
  for (let k = 0; k < star.length; k++) {
    const [ax, az] = star[k], [bx, bz] = star[(k + 1) % star.length], q = 0.86, u = 0.62;
    s.poly([[ax, 0, az], [bx, 0, bz], [bx * q, h, bz * q], [ax * q, h, az * q]], [0, 0, 0], tint, mat);
    s.poly([[ax * q, h, az * q], [bx * q, h, bz * q], [bx * u, h * 0.82, bz * u], [ax * u, h * 0.82, az * u]], [0, 0, 0], G, Mat.Turf);
    s.poly([[ax * u, 0.02, az * u], [bx * u, 0.02, bz * u], [bx * u, h * 0.82, bz * u], [ax * u, h * 0.82, az * u]], [ax * 2, 0, az * 2], tint, Mat.Plain);
  }
  s.box(0, 0.005, 0, 0.98, 0.02, 0.98, P, Mat.Daub);
  // La caserne, basse et trapue, comme on fait les maisons chez soi ; la poterne, du même côté.
  barracks(s, t);
  s.box(0, 0, 0.66, 0.24, 0.27, 0.06, O, Mat.Stone).box(0, 0, 0.7, 0.13, 0.2, 0.03, D, Mat.Plain);
  for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
    const x = Math.sin(a), z = Math.cos(a);
    rod(s, [x * 0.56, h + 0.02, z * 0.56], [x * 0.98, h + 0.09, z * 0.98], 0.042, D, Mat.Plain, 8).box(x * 0.6, h - 0.05, z * 0.6, 0.13, 0.08, 0.13, B, Mat.Plain);
  }
  return basket(s, BEACON[2], [-0.5, 0.26, 0.3]).banner(0.34, 0.1, 0.3, 0.9, 0.3, 0.2);
};

/** On n'en voit que le dessus : de l'herbe, des coupoles, et un casernement qui regarde chez soi. */
const fort = (t: Tradition): Shape => {
  const m = MANNERS[t], s = S();
  s.frustum(0, 0, -0.08, 1.9, 0.26, 1.3, 1.36, 0.8, G, Mat.Turf);
  s.box(0, 0, 0.44, 1.3, 0.3, 0.26, N, Mat.Slab).box(0, 0.3, 0.42, 1.36, 0.05, 0.34, N, Mat.Plain);
  for (const x of [-0.5, -0.28, 0.28, 0.5]) s.box(x, 0.12, 0.575, 0.11, 0.09, 0.015, D, Mat.Plain);
  m.gate(s, 0, 0.57, 0.16, 0.2);
  for (const [x, z, r] of [[-0.36, -0.16, 0.24], [0.34, -0.22, 0.2]] as const) {
    s.lathe(x, 0.22, z, [[r * 1.3, 0], [r * 1.24, 0.08], [r, 0.09]], 16, N, Mat.Plain).lathe(x, 0.3, z, [[r, 0], [r * 0.94, 0.07], [r * 0.66, 0.14], [0, 0.18]], 16, M, Mat.Plain);
    for (const e of [-0.05, 0.05]) rod(s, [x + e, 0.38, z - r * 0.6], [x + e, 0.42, z - r * 2.1], 0.02, D, Mat.Plain, 7);
  }
  s.lathe(0.02, 0.24, 0.04, [[0.09, 0], [0.09, 0.1], [0.05, 0.16], [0, 0.17]], 10, M, Mat.Plain).box(0.02, 0.33, -0.05, 0.08, 0.02, 0.02, D, Mat.Plain);
  // Des barbelés, devant.
  for (let k = 0; k < 9; k++) s.pole([-0.88 + k * 0.22, 0, -0.84], [-0.88 + k * 0.22, 0.13, -0.86], 0.01, D);
  for (const y of [0.06, 0.12]) s.pole([-0.88, y, -0.85], [0.88, y, -0.85], 0.005, D);
  s.pole([0.44, 0.35, 0.3], [0.44, 0.6, 0.3], 0.012, D);
  return s.banner(-0.52, 0.34, 0.44, 0.5, 0.24, 0.16);
};

/** Un pylône, un abri sans fenêtre, une clôture. L'antenne est à part : elle tourne. */
const radar = (t: Tradition): Shape => {
  const m = MANNERS[t], s = S().box(0, 0, 0, 1.5, 0.015, 1.2, N, Mat.Slab);
  lattice(s, 0, 0, -0.1, 0.46, 0.2, 1.16, 4, M, 0.016).box(0, 1.16, -0.1, 0.3, 0.04, 0.3, H, Mat.Plain);
  // L'abri suit la manière du pays ; le reste est le même partout.
  s.box(-0.44, 0, 0.2, 0.44, 0.24, 0.34, m.wall[0], Mat.Plain);
  m.roof(s, -0.44, 0.24, 0.2, 0.44, 0.34);
  m.gate(s, -0.44, 0.372, 0.1, 0.16);
  // Un camion bâché, des fûts, et une clôture qui ne ferme pas les canards dehors.
  s.box(0.46, 0.05, 0.24, 0.15, 0.17, 0.3, G, Mat.Plain).box(0.46, 0.04, 0.46, 0.14, 0.13, 0.1, G, Mat.Plain);
  for (let k = 0; k < 3; k++) rod(s, [0.56 - k * 0.09, 0, -0.42], [0.56 - k * 0.09, 0.1, -0.42], 0.037, k % 2 ? F : M, Mat.Plain, 8);
  for (const e of [-1, 1]) {
    for (let k = 0; k < 6; k++) s.pole([-0.72 + k * 0.288, 0, e * 0.58], [-0.72 + k * 0.288, 0.16, e * 0.58], 0.008, M);
    for (let k = 1; k < 5; k++) s.pole([e * 0.72, 0, -0.58 + k * 0.232], [e * 0.72, 0.16, -0.58 + k * 0.232], 0.008, M);
    for (const y of [0.08, 0.15]) s.pole([-0.72, y, e * 0.58], [e < 0 ? 0.72 : 0.3, y, e * 0.58], 0.004, M).pole([e * 0.72, y, -0.58], [e * 0.72, y, 0.58], 0.004, M);
  }
  return s;
};
/** Une grille courbe, large et basse, et ce qui l'éclaire. */
const antenne = (): Shape => {
  const s = S().pole([0, 0, 0], [0, 0.1, 0], 0.03, D), n = 8, at = (k: number, y: number): V3 => {
    const a = (k / n - 0.5) * 1.5;
    return [Math.sin(a) * 0.5, 0.06 + y * 0.3, -0.16 + (1 - Math.cos(a)) * 0.5 + 0.06 * (2 * y - 1) ** 2];
  };
  for (let k = 0; k < n; k++) for (const [a, b] of [[0, 0.5], [0.5, 1]]) {
    const v = [at(k, a), at(k + 1, a), at(k + 1, b), at(k, b)];
    s.poly(v, [0, 0.2, 1], H, Mat.Plain).poly(v, [0, 0.2, -1], M, Mat.Sheet);
  }
  for (const k of [0, 4, 8]) s.pole(at(k, 0), at(k, 1), 0.012, F);
  return s.pole([0, 0.08, -0.12], [0, 0.18, 0.24], 0.01, D).box(0, 0.16, 0.24, 0.06, 0.05, 0.03, C, Mat.Plain);
};

/** La terre rapportée sous une redoute, quand le terrain penche, et le mur qui la tient (la vue en relief seulement : à plat, le sol est plat). */
const assise = (): Shape => S().lathe(0, -0.9, 0, [[1.16, 0], [1.05, 0.88], [0.98, 0.9]], 12, P, Mat.Stone).lathe(0, 0, 0, [[0.98, 0], [0, 0.004]], 12, P, Mat.Daub);

const FORMS: Record<PostForm, (t: Tradition) => Shape> = { posteguet: guet, postetour: tour, posteredoute: redoute, postefort: fort, posteradar: radar, posteantenne: antenne, posteassise: assise };
export const isPost = (kind: string): kind is PostForm => kind in FORMS;
export const postShape = (t: Tradition, kind: PostForm): Shape => FORMS[kind](t);
