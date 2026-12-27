import { hash } from '../core/hash';
import type { Tradition } from '../society/culture';
import { awning, barrel, body, bush, chimney, crate, ember, entry, fence, hip, jar, kit, lean, log, lump, pane, pinnacle, rail, raised, roof, sack, shut, shutters, spurs, steps, teeth, wall, wheel, within } from './city-parts';
import { faneOf, homeOf, palaceOf, sanctuaryOf, type HomeKind } from './city-homes';
import { barrier, beams, bench, cement, coal, depot, drums, elevator, engines, flowerbed, gantry, gaslight, hangar, streetlight } from './city-modern';
import { Mat, Tint } from './materials';
import { B, C, D, E, F, G, H, K, M, N, O, P, R, S, T, V, W, Y, type Shape, type V3 } from './shape';

/**
 * Les villes renouvelées : maisons qui ne se répètent pas, grands bâtiments, réserves que l'on voit se remplir, ateliers, port,
 * et ce qui traîne aux abords. Mêmes règles que les autres formes (voir shape.ts) : une seule description pour les deux vues.
 *
 * Trois sortes de formes :
 * - les bâtiments de la simulation (maisons, temple, grenier, ateliers, rempart) ;
 * - ses réserves, une forme par niveau (0 : la place est vide, 4 : elle est pleine) ;
 * - les petits objets d'ambiance, seuls à être décoratifs.
 */

// --- Les maisons ---

/** La petite maison de tout le monde. */
const plain = () => {
  const s = raised(S(), 0.76, 0.86, 0.27);
  s.box(0, 0.32, -0.09, 0.66, 0.36, 0.62, W, Mat.Planks);
  for (const x of [-0.33, 0.33]) for (const z of [-0.4, 0.22]) s.box(x, 0.32, z, 0.05, 0.38, 0.05, B, Mat.Plain);
  shutters(entry(s, -0.08, 0.32, 0.22, 0.17, 0.28), 0.19, 0.42, 0.22, 0.1, 0.13);
  rail(rail(s, [-0.36, 0.4], [-0.2, 0.4], 0.32, 1), [0.06, 0.4], [0.36, 0.4], 0.32, 3);
  steps(s, -0.08, 0.32, 0.4, 0.2, 3);
  // Dessous, au sec : le bois de la semaine et une jarre.
  for (const [x, y] of [[0.12, 0.05], [0.22, 0.05], [0.17, 0.13]]) log(s, x, y, -0.2, 0.3, 0.045);
  return jar(s, -0.24, 0.3, 0.06).add(roof(0, 0.7, -0.04, 1, 1, 0.46));
};
/** Deux toits jumeaux, une terrasse devant. */
const twin = () => {
  const s = raised(S(), 0.98, 0.9, 0.24, 3, 3);
  for (const [x, z, d] of [[-0.25, -0.12, 0.6], [0.25, -0.17, 0.5]] as const) s.box(x, 0.29, z, 0.44, 0.34, d, W, Mat.Planks).add(roof(x, 0.64, z, 0.58, d + 0.26, 0.36, { lift: 0.07, horn: 0.1 }));
  shutters(entry(s, -0.25, 0.29, 0.18, 0.16, 0.27), 0.25, 0.38, 0.08, 0.11, 0.13);
  rail(rail(s, [-0.47, 0.43], [-0.12, 0.43], 0.29, 3), [0.12, 0.43], [0.47, 0.43], 0.29, 3);
  steps(s, 0, 0.29, 0.43, 0.2, 3);
  jar(jar(s, 0.38, 0.32, 0.05, 0.29), 0.28, 0.34, 0.04, 0.29);
  return barrel(s, -0.36, 0.54);
};
/** La longue maison, son faîte le long de la rue et sa galerie devant. */
const gallery = () => {
  const s = raised(S(), 1, 0.8, 0.22, 4, 3);
  s.box(0, 0.27, -0.12, 0.92, 0.36, 0.46, W, Mat.Planks);
  shutters(shutters(entry(s, 0, 0.27, 0.11, 0.17, 0.28), -0.28, 0.36, 0.11, 0.1, 0.13), 0.28, 0.36, 0.11, 0.1, 0.13);
  s.add(roof(0, 0.64, 0, 0.72, 1.08, 0.36, { lift: 0.1, flare: 0.16 }).turn().move(0, 0, -0.12));
  lean(s, 0, 0.2, 0.47, 0.7, 0.56, 1.06, R, Mat.Leaf, false);
  for (const x of [-0.45, -0.15, 0.15, 0.45]) s.box(x, 0.27, 0.37, 0.035, 0.31, 0.035, B, Mat.Plain);
  rail(rail(s, [-0.45, 0.37], [-0.15, 0.37], 0.27, 2), [0.15, 0.37], [0.45, 0.37], 0.27, 2);
  steps(s, 0, 0.27, 0.39, 0.2, 3);
  // Le linge de la galerie.
  s.poly([[0.2, 0.5, 0.39], [0.32, 0.5, 0.39], [0.32, 0.33, 0.395], [0.2, 0.33, 0.395]], [0.2, 0.4, 0], C, Mat.Felt);
  return sack(s, -0.38, 0.52, 0.055);
};
/** La maison d'un marchand : un étage en encorbellement sur un rez-de-chaussée enduit, deux toits l'un sur l'autre. */
const tall = () => {
  const s = S().box(0, 0, 0, 0.84, 0.08, 0.84, P, Mat.Stone).box(0, 0.08, 0, 0.7, 0.38, 0.7, H, Mat.Daub);
  for (const x of [-0.35, 0.35]) for (const z of [-0.35, 0.35]) s.box(x, 0.08, z, 0.06, 0.4, 0.06, B, Mat.Plain);
  shutters(shutters(entry(s, 0, 0.08, 0.35, 0.18, 0.28), -0.22, 0.18, 0.35, 0.08, 0.14), 0.22, 0.18, 0.35, 0.08, 0.14);
  s.frustum(0, 0.47, 0, 1.06, 0.16, 1.06, 0.76, 0.76, R, Mat.Leaf);
  s.box(0, 0.6, 0, 0.78, 0.05, 0.78, B, Mat.Planks).box(0, 0.65, 0, 0.66, 0.32, 0.66, W, Mat.Planks);
  shutters(shutters(s, -0.16, 0.73, 0.33, 0.1, 0.15), 0.16, 0.73, 0.33, 0.1, 0.15);
  rail(s, [-0.37, 0.37], [0.37, 0.37], 0.65, 5, 0.1);
  s.add(roof(0, 0.98, 0, 0.92, 0.94, 0.42, { lift: 0.12, horn: 0.13 }));
  // L'enseigne et la toile du marchand.
  awning(s, 0, 0.48, 0.5, 0.2, 0.36, C, 4);
  return crate(crate(s, 0.36, 0.5, 0.13), 0.34, 0.5, 0.1, 0.12);
};
/** En équerre : un corps, une aile, et la cour entre les deux. */
const corner = () => {
  const s = raised(S(), 0.52, 0.9, 0.22, 2, 3, -0.23);
  s.box(-0.23, 0.27, -0.05, 0.46, 0.36, 0.74, W, Mat.Planks).add(roof(-0.23, 0.64, -0.05, 0.64, 1, 0.38, { lift: 0.08 }));
  s.box(0.22, 0, -0.24, 0.5, 0.05, 0.42, P, Mat.Stone).box(0.22, 0.05, -0.24, 0.46, 0.38, 0.36, H, Mat.Daub).add(roof(0, 0.43, 0, 0.5, 0.56, 0.26, { lift: 0.04, horn: 0.08, flare: 0.06 }).turn().move(0.24, 0, -0.24));
  shutters(entry(s, -0.23, 0.27, 0.32, 0.17, 0.27), 0.12, 0.17, -0.06, 0.08, 0.12);
  entry(s, 0.32, 0.05, -0.06, 0.13, 0.25, W);
  steps(s, -0.23, 0.27, 0.4, 0.2, 3);
  fence(s, [[0.02, 0.44], [0.22, 0.47], [0.42, 0.46], [0.48, 0.3], [0.48, 0.02]], 0.16);
  for (const [x, z] of [[0.12, 0.3], [0.24, 0.34], [0.36, 0.3], [0.14, 0.16], [0.28, 0.18], [0.4, 0.14]]) bush(s, x, z, 0.045);
  return s;
};

// --- Le centre ---

/** Le grand sanctuaire : une terrasse, un porche à toits emboîtés, une tour à cinq toits, quatre petits autels. `worn` : le temps a passé. */
const sanctuary = (worn: boolean) => {
  const s = S().box(0, 0, 0, 1.3, 0.1, 1.3, P, Mat.Stone).box(0, 0.1, 0, 1.06, 0.1, 1.06, P, Mat.Stone);
  // Les murets et leurs bornes blanches.
  for (const e of [-1, 1]) {
    s.box(e * 0.63, 0.1, 0, 0.04, 0.08, 1.26, H, Mat.Daub).box(0, 0.1, -0.63, 1.26, 0.08, 0.04, H, Mat.Daub).box(e * 0.41, 0.1, 0.63, 0.46, 0.08, 0.04, H, Mat.Daub);
    for (const z of [-0.63, -0.2, 0.24, 0.63]) s.box(e * 0.63, 0.1, z, 0.08, 0.15, 0.08, H, Mat.Daub).frustum(e * 0.63, 0.25, z, 0.08, 0.06, 0.08, 0, 0, Y, Mat.Plain, null);
  }
  for (let k = 0; k < 5; k++) s.box(0, 0, 0.86 - k * 0.055, 0.32, 0.04 * (k + 1), 0.06, P, Mat.Stone);
  // Les gardiens de l'escalier.
  for (const e of [-1, 1]) s.box(e * 0.24, 0, 0.76, 0.13, 0.12, 0.13, P, Mat.Stone).lathe(e * 0.24, 0.12, 0.76, [[0.05, 0], [0.065, 0.08], [0.035, 0.13], [0.045, 0.17], [0, 0.23]], 7, O, Mat.Plain);
  // La salle, devant : colonnes, fronton doré, deux toits emboîtés.
  s.box(0, 0.2, 0.17, 0.46, 0.32, 0.46, H, Mat.Daub);
  for (const x of [-0.27, -0.12, 0.12, 0.27]) s.box(x, 0.2, 0.46, 0.05, 0.34, 0.05, F, Mat.Plain);
  entry(s, 0, 0.2, 0.4, 0.18, 0.29, F, Y);
  s.add(roof(0, 0.54, 0.2, 0.76, 0.66, 0.26, { lift: 0.05, flare: 0.08, horn: 0.12, ridge: Y, end: [Y, Mat.Motif0] })).add(roof(0, 0.7, 0.1, 0.56, 0.52, 0.28, { lift: 0.06, flare: 0.08, horn: 0.14, ridge: Y, end: [Y, Mat.Motif0] }));
  // La tour aux cinq toits.
  s.box(0, 0.2, -0.26, 0.56, 0.5, 0.5, H, Mat.Daub);
  let y = 0.68, w = 0.9;
  for (let k = 0; k < 5; k++) {
    s.frustum(0, y, -0.26, w, 0.15, w, w * 0.56, w * 0.56, R, Mat.Leaf).box(0, y - 0.02, -0.26, w * 1.01, 0.028, w * 1.01, Y, Mat.Plain);
    for (const a of [-1, 1]) for (const b of [-1, 1]) if (!worn || k !== 1 || a > 0) s.pole([a * w * 0.48, y + 0.02, -0.26 + b * w * 0.48], [a * w * 0.56, y + 0.09, -0.26 + b * w * 0.56], 0.018, Y);
    s.box(0, y + 0.13, -0.26, w * 0.5, 0.1, w * 0.5, k % 2 ? H : F, Mat.Planks);
    y += 0.215;
    w *= 0.79;
  }
  s.lathe(0, y - 0.03, -0.26, [[0.1, 0], [0.12, 0.06], [0.05, 0.12], [0.06, 0.16], [0.018, 0.24], [0, 0.36]], 8, Y, Mat.Plain);
  // Les quatre autels d'angle.
  for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(a * 0.44, 0.2, b * 0.44, 0.15, 0.12, 0.15, H, Mat.Daub).lathe(a * 0.44, 0.32, b * 0.44, [[0.1, 0], [0.09, 0.06], [0.04, 0.13], [0.05, 0.16], [0, 0.32]], 8, b > 0 ? Y : O, Mat.Plain);
  s.banner(-0.52, 0.1, 0.56, 0.62, 0.14, 0.34).banner(0.38, 0.1, 0.56, 0.62, 0.14, 0.34);
  if (worn) {
    // De l'herbe entre les pierres, des dalles descellées, un pan rapiécé de chaume.
    for (const [x, z, r] of [[-0.56, 0.4, 0.07], [0.5, 0.22, 0.06], [-0.4, 0.56, 0.05], [0.56, -0.3, 0.08], [-0.3, 0.3, 0.05], [0.33, 0.6, 0.045]]) bush(s, x, z, r, r, 0.1);
    s.box(0.52, 0.1, 0.42, 0.16, 0.05, 0.12, P, Mat.Stone).box(-0.72, 0, 0.5, 0.14, 0.07, 0.11, P, Mat.Stone).box(0.74, 0, 0.3, 0.1, 0.06, 0.13, P, Mat.Stone);
    s.poly([[0.13, 0.905, 0.3], [0.31, 0.63, 0.3], [0.31, 0.63, 0.12], [0.13, 0.905, 0.12]].map(([x, h, z]): V3 => [x + 0.012, h + 0.02, z]), [0, 0, 0.2], B, Mat.Planks);
  }
  return s;
};

/** Le grenier : on voit le grain monter derrière les lattes, et les sacs déjà mesurés au pied (un par quart). */
const silo = (level: number) => {
  const s = S(), w = 1.02, d = 0.6, base = 0.2, h = 0.66, front = d / 2 - 0.02;
  for (const x of [-0.42, 0, 0.42]) for (const z of [-0.23, 0.23]) s.box(x, 0, z, 0.13, 0.05, 0.13, P, Mat.Stone).box(x, 0.05, z, 0.075, base - 0.05, 0.075, B, Mat.Plain).lathe(x, base - 0.05, z, [[0.1, 0], [0.1, 0.03], [0, 0.03]], 7, P, Mat.Plain);
  s.box(0, base, 0, w, 0.05, d, B, Mat.Planks).box(0, base + 0.05, -0.02, w - 0.14, h, d - 0.16, D, Mat.Plain);
  if (level) s.box(0, base + 0.05, 0, w - 0.1, h * 0.25 * level * 0.94, d - 0.09, Y, Mat.Turf);
  // Les lattes, assez écartées pour voir derrière ; une latte claire à chaque quart, comme sur une mesure.
  for (let k = 0; k < 5; k++) for (const z of [-front, front]) s.box((k / 4 - 0.5) * (w - 0.06), base + 0.05, z, 0.05, h, 0.04, B, Mat.Plain);
  for (let k = 1; k < 4; k++) {
    for (const z of [-front, front]) s.box(0, base + 0.04 + (h * k) / 4, z, w - 0.06, 0.02, 0.03, W, Mat.Plain);
    for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) s.box(x, base + 0.04 + (h * k) / 4, 0, 0.03, 0.02, d - 0.06, W, Mat.Plain);
  }
  s.add(roof(0, base + h + 0.05, 0, d + 0.16, w + 0.16, 0.34, { lift: 0.12, flare: 0.16, horn: 0.14 }).turn());
  for (let k = 0; k < level; k++) sack(s, 0.06 + k * 0.15, d / 2 + 0.14 + 0.03 * (k % 2), 0.08);
  return s.ladder([-0.28, 0, d / 2 + 0.26], [-0.28, base + 0.05, d / 2 + 0.02], 0.15);
};
/** L'entrepôt : un long toit au-dessus des réserves, ouvert sur la cour. */
const warehouse = () => {
  const s = wall(S().box(0, 0, 0, 1.5, 0.06, 0.72, P, Mat.Stone), 0, 0.06, -0.31, 1.42, 0.5, 0.06);
  for (const x of [-0.71, 0.71]) wall(s, x, 0.06, -0.08, 0.06, 0.5, 0.5);
  for (const x of [-0.69, -0.23, 0.23, 0.69]) s.box(x, 0.06, 0.3, 0.07, 0.48, 0.07, B, Mat.Plain).box(x, 0.06, -0.27, 0.05, 0.5, 0.04, B, Mat.Plain);
  s.box(0, 0.5, 0.3, 1.46, 0.05, 0.06, B, Mat.Plain);
  s.add(roof(0, 0.56, 0, 0.96, 1.6, 0.36, { lift: 0.08, flare: 0.14, horn: 0.12, solid: true }).turn());
  if (!RIDGED.has(kit().tradition)) return s;
  // Un lanterneau sur le faîte, pour que l'air passe.
  const top = kit().tradition === 'pilotis' ? 0.84 : 0.94;
  return s.box(0, top, 0, 0.36, 0.12, 0.2, B, Mat.Planks).add(roof(0, top + 0.12, 0, 0.36, 0.5, 0.14, { lift: 0.03, flare: 0.05, horn: 0 }).turn());
};

// --- Les réserves, de 0 (vide) à 4 (pleine) ---

/** Le cadre d'une place : deux lisses, quatre piquets. */
const bay = (s: Shape, w = 0.9, d = 0.7, h = 0.5) => {
  for (const z of [-d * 0.36, d * 0.36]) s.box(0, 0, z, w, 0.05, 0.06, B, Mat.Plain);
  for (const x of [-w / 2, w / 2]) for (const z of [-d * 0.36, d * 0.36]) s.box(x, 0, z, 0.05, h, 0.05, B, Mat.Plain);
  return s;
};
const wood = (level: number) => {
  const s = bay(S(), 0.92, 0.8, 0.62), r = 0.076;
  for (let row = 0; row < level; row++) for (let k = 0; k < 5; k++) log(s, (k - 2) * r * 2.12 + (row % 2 ? 0.03 : -0.03), 0.05 + r + row * r * 1.82, -0.42 - 0.04 * hash(row * 7 + k, 3), 0.42 + 0.06 * hash(row * 7 + k, 4), r, k % 2 ? B : W);
  return level ? s : s.box(-0.1, 0.05, 0.1, 0.5, 0.02, 0.05, O, Mat.Plain).box(0.2, 0.05, -0.05, 0.3, 0.02, 0.05, O, Mat.Plain);
};
const stone = (level: number) => {
  const s = S();
  for (const x of [-0.3, 0.3]) s.box(x, 0, 0, 0.07, 0.05, 0.82, B, Mat.Plain);
  for (let row = 0; row < level; row++) for (let k = 0; k < 6; k++) {
    const u = hash(row * 11 + k, 5), x = (k % 3 - 1) * 0.29 + (row % 2 ? 0.035 : -0.02), z = (k < 3 ? -0.2 : 0.2) + 0.02 * u;
    s.box(x, 0.05 + row * 0.145, z, 0.265, 0.135, 0.36, u > 0.72 ? O : P, Mat.Stone);
  }
  return level === 0 ? lump(lump(s, -0.1, 0.03, 0.1, 0.06, P), 0.2, 0.03, -0.1, 0.045, P) : s;
};
const clay = (level: number) => {
  const s = S();
  // Un bac de planches, bas devant.
  s.box(0, 0, -0.4, 0.96, 0.3, 0.05, B, Mat.Planks).box(-0.46, 0, 0, 0.05, 0.22, 0.8, B, Mat.Planks).box(0.46, 0, 0, 0.05, 0.22, 0.8, B, Mat.Planks).box(0, 0, 0.4, 0.96, 0.09, 0.05, B, Mat.Planks);
  if (!level) return s.box(0, 0, 0, 0.86, 0.02, 0.76, K, Mat.Daub);
  s.lathe(0, 0, 0, [[0.4 + 0.02 * level, 0], [0.36, 0.06 + 0.08 * level], [0.16, 0.08 + 0.13 * level], [0, 0.09 + 0.145 * level]], 9, K, Mat.Daub);
  for (let k = 0; k < level * 2; k++) s.box(-0.26 + (k % 4) * 0.17, 0.02, 0.24 + 0.12 * Math.floor(k / 4), 0.13, 0.09, 0.1, K, Mat.Daub);
  return s;
};
/** Un tas de minerai dans son coffre de pierre ; la couleur dit le métal. */
const ore = (tint: Tint, second: Tint) => (level: number) => {
  const s = S().box(0, 0, -0.36, 0.86, 0.22, 0.09, P, Mat.Stone).box(-0.4, 0, 0, 0.09, 0.18, 0.72, P, Mat.Stone).box(0.4, 0, 0, 0.09, 0.18, 0.72, P, Mat.Stone);
  if (level) s.lathe(0, 0, 0, [[0.36, 0], [0.3, 0.05 + 0.07 * level], [0, 0.07 + 0.12 * level]], 7, tint, Mat.Stone);
  for (let k = 0; k < level * 4; k++) {
    const a = k * 2.4, r = 0.3 * Math.sqrt((k % 5) / 5 + 0.12), up = (0.05 + 0.11 * level) * (1 - r / 0.38);
    lump(s, Math.cos(a) * r, Math.max(0, up), Math.sin(a) * r, 0.075 + 0.04 * hash(k, 9), k % 3 ? tint : second);
  }
  return s;
};
const jars = (level: number) => {
  // Une étagère à trois rangs, qui se garnit de bas en haut.
  const s = S();
  for (const x of [-0.46, 0.46]) for (const z of [-0.14, 0.14]) s.box(x, 0, z, 0.045, 0.62, 0.045, B, Mat.Plain);
  for (const y of [0.05, 0.33]) s.box(0, y, 0, 0.96, 0.035, 0.36, B, Mat.Planks);
  for (let k = 0; k < level * 3; k++) jar(s, -0.36 + (k % 6) * 0.145, 0.02, 0.066, k < 6 ? 0.085 : 0.365, k % 4 === 1 ? O : K);
  return s;
};
const hides = (level: number) => {
  const s = bay(S(), 0.84, 0.66, 0.1);
  for (let k = 0; k < level * 3; k++) s.box((k % 2 ? 0.02 : -0.02) + 0.03 * hash(k, 6), 0.05 + k * 0.036, 0, 0.72 - 0.04 * hash(k, 7), 0.034, 0.56, ([W, O, B] as const)[k % 3], Mat.Hide);
  return s;
};
const tools = (level: number) => {
  // Un râtelier : houes, haches et faucilles, manche en bas.
  const s = S();
  for (const x of [-0.44, 0.44]) s.box(x, 0, 0, 0.05, 0.42, 0.05, B, Mat.Plain);
  s.box(0, 0.34, 0, 0.94, 0.035, 0.05, B, Mat.Plain);
  for (let k = 0; k < level * 3; k++) {
    const x = -0.38 + k * 0.069;
    s.pole([x, 0.02, 0.16], [x + 0.01, 0.52, 0], 0.013, W).box(x + 0.02, 0.48, 0.01, k % 2 ? 0.09 : 0.05, 0.05, 0.03, M, Mat.Plain);
  }
  return s;
};
const arms = (level: number) => {
  const s = S();
  for (const x of [-0.5, 0.5]) s.box(x, 0, 0, 0.055, 0.5, 0.055, B, Mat.Plain);
  s.box(0, 0.42, 0, 1.06, 0.04, 0.05, B, Mat.Plain).box(0, 0.12, 0, 1.06, 0.04, 0.05, B, Mat.Plain);
  for (let k = 0; k < level * 4; k++) {
    const x = -0.45 + k * 0.06;
    s.pole([x, 0, 0.1], [x, 0.86, -0.03], 0.012, W).frustum(x, 0.86, -0.03, 0.04, 0.1, 0.02, 0, 0, M, Mat.Plain, null);
  }
  for (let k = 0; k < level; k++) {
    const x = -0.36 + k * 0.24, at = (a: number, r: number): V3 => [x + Math.cos(a) * r, 0.2 + Math.sin(a) * r, 0.12];
    for (let j = 0; j < 4; j++) s.poly([at((j * Math.PI) / 2, 0.11), at(((j + 0.5) * Math.PI) / 2, 0.11), at(((j + 1) * Math.PI) / 2, 0.11), [x, 0.2, 0.15]], [x, 0.2, -1], j % 2 ? C : T, Mat.Plain);
  }
  return s;
};

// --- Les ateliers : `on` quand on y travaille ---

/** Les toits à faîte : on y perce un lanterneau pour que l'air passe (à `LOFT` près, ceux qui montent plus raide). */
const RIDGED: ReadonlySet<Tradition> = new Set<Tradition>(['pilotis', 'longue', 'tertre']);
const LOFT = 0.02;
/** Une halle de travail : un socle, des poteaux, un toit haut. */
const workhall = (w: number, d: number, h: number, x = 0, z = 0, rise = 0.32, tint: Tint = R) => {
  const s = S().box(x, 0, z, w, 0.05, d, P, Mat.Stone);
  for (const a of [-1, 1]) for (const b of [-1, 0, 1]) s.box(x + a * w * 0.44, 0.05, z + b * d * 0.42, 0.055, h - 0.05, 0.055, B, Mat.Plain);
  return s.add(roof(x, h, z, w + 0.2, d + 0.2, rise, { lift: 0.05, flare: 0.08, horn: 0.09, tint }));
};
const forge = (on: boolean) => {
  const s = wall(workhall(0.66, 0.66, 0.52, -0.16, -0.12), -0.16, 0.05, -0.43, 0.62, 0.44, 0.05);
  chimney(s, 0.34, -0.2, 0.36, 1.16);
  ember(s, 0.34, 0.12, 0.0, 0.2, 0.2, on);
  // L'enclume, l'auge, le charbon et les barres.
  s.box(-0.08, 0.05, 0.2, 0.1, 0.12, 0.1, B, Mat.Logs).box(-0.08, 0.17, 0.2, 0.17, 0.06, 0.07, M, Mat.Plain).box(0.18, 0, 0.36, 0.24, 0.1, 0.12, B, Mat.Planks).box(0.18, 0.1, 0.36, 0.2, 0.006, 0.08, E, Mat.Plain);
  s.lathe(0.5, 0, 0.32, [[0.16, 0], [0.1, 0.09], [0, 0.13]], 7, D, Mat.Stone);
  if (on) for (let k = 0; k < 4; k++) s.box(-0.42 + k * 0.045, 0.05, 0.3, 0.03, 0.03, 0.3, M, Mat.Plain);
  else shut(s, -0.16, 0.05, 0.22, 0.5, 0.34);
  // L'enseigne : une roue de fer.
  return wheel(s, -0.52, 0.18, 0.2, 0.17);
};
const foundry = (on: boolean) => {
  const s = S().box(0, 0, 0, 1.1, 0.04, 0.9, P, Mat.Stone).add(workhall(0.5, 0.5, 0.46, -0.3, -0.18));
  // Deux hauts fourneaux de terre, cerclés de fer.
  for (const [x, z, h] of [[0.18, -0.16, 0.96], [0.46, 0.06, 0.72]] as const) {
    s.lathe(x, 0.04, z, [[0.2, 0], [0.19, h * 0.4], [0.12, h * 0.86], [0.13, h], [0.09, h]], 10, K, Mat.Brick).lathe(x, 0.04 + h, z, [[0.09, 0], [0, 0.005]], 10, on ? F : D, Mat.Plain);
    for (const y of [0.3, 0.62]) s.lathe(x, 0.04 + h * y, z, [[0.2 - y * 0.075, 0], [0.198 - y * 0.075, 0.03]], 10, D, Mat.Plain);
    ember(s, x, 0.04, z + 0.19, 0.12, 0.15, on);
  }
  // Le soufflet, les moules, les lingots.
  s.box(-0.02, 0.04, 0.18, 0.16, 0.12, 0.22, B, Mat.Hide).pole([-0.02, 0.18, 0.28], [-0.12, 0.3, 0.32], 0.015);
  if (on) for (let k = 0; k < 7; k++) s.frustum(-0.42 + (k % 3) * 0.13 + (k > 5 ? 0.13 : k > 2 ? 0.06 : 0), 0.04 + (k > 5 ? 0.1 : k > 2 ? 0.05 : 0), 0.3, 0.12, 0.05, 0.22, 0.09, 0.18, k % 2 ? V : Y, Mat.Plain);
  else shut(s, -0.3, 0.04, 0.08, 0.4, 0.32);
  return s;
};
const pottery = (on: boolean) => {
  const s = workhall(0.56, 0.6, 0.44, -0.3, -0.16, 0.28);
  // Le grand four : une coupole de brique et sa cheminée.
  s.drum(0.3, 0, -0.14, 0.31, 0.12, 12, P, Mat.Stone).dome(0.3, 0.12, -0.14, 0.29, 0.38, 12, K, Mat.Brick, 4).lathe(0.3, 0.44, -0.14, [[0.1, 0], [0.075, 0.3], [0.095, 0.34], [0, 0.34]], 8, K, Mat.Brick);
  ember(s, 0.3, 0.1, 0.15, 0.15, 0.17, on);
  // Les planches de séchage, garnies quand on travaille.
  for (const y of [0.05, 0.22]) s.box(-0.3, y, 0.12, 0.5, 0.025, 0.12, B, Mat.Planks);
  if (on) {
    for (let k = 0; k < 8; k++) jar(s, -0.49 + (k % 4) * 0.125, 0.13, 0.04, k < 4 ? 0.075 : 0.245, k % 3 ? K : O);
    for (let k = 0; k < 6; k++) jar(s, 0.02 + k * 0.095, 0.4 + 0.04 * (k % 2), 0.05, 0, k % 4 === 1 ? O : K);
  } else shut(s, -0.3, 0.05, 0.2, 0.46, 0.32);
  return s.lathe(-0.44, 0, 0.4, [[0.13, 0], [0.09, 0.09], [0, 0.13]], 7, K, Mat.Daub);
};
const tannery = (on: boolean) => {
  const s = workhall(0.92, 0.42, 0.42, -0.02, -0.28, 0.26).box(-0.02, 0.05, -0.46, 0.86, 0.36, 0.05, B, Mat.Planks);
  // Les cuves, chacune son bain.
  const baths = [W, F, O, K, B, E];
  for (let k = 0; k < 6; k++) {
    const x = -0.42 + (k % 3) * 0.24, z = 0.1 + Math.floor(k / 3) * 0.24;
    s.lathe(x, 0, z, [[0.1, 0], [0.105, 0.09], [0.08, 0.09]], 9, P, Mat.Stone).lathe(x, 0.075, z, [[0.09, 0], [0, 0.003]], 9, on ? baths[k] : D, Mat.Plain);
  }
  // Les peaux tendues sur leurs cadres.
  for (const [x, z] of on ? [[0.34, 0.02], [0.46, 0.2], [0.36, 0.4]] : [[0.4, 0.2]]) {
    for (const e of [-1, 1]) s.pole([x + e * 0.12, 0, z], [x + e * 0.12, 0.4, z - 0.05], 0.015);
    s.pole([x - 0.14, 0.38, z - 0.05], [x + 0.14, 0.38, z - 0.05], 0.014);
    if (on) s.poly([[x - 0.09, 0.07, z], [x + 0.08, 0.05, z], [x + 0.1, 0.35, z - 0.045], [x - 0.1, 0.35, z - 0.045]], [x, 0.2, z - 1], O, Mat.Hide);
  }
  return on ? s : shut(s, -0.02, 0.05, -0.05, 0.6, 0.3);
};
const weaving = (on: boolean) => {
  const s = body(raised(S(), 0.96, 0.5, 0.16, 4, 2, -0.04, -0.24), -0.04, 0.21, -0.3, 0.86, 0.34, 0.34);
  pane(pane(entry(s, -0.04, 0.21, -0.12, 0.16, 0.26), -0.32, 0.28, -0.12, 0.12, 0.15), 0.24, 0.28, -0.12, 0.12, 0.15);
  s.add(roof(0, 0.56, 0, 0.66, 1.06, 0.32, { lift: 0.12, flare: 0.16, solid: true }).turn().move(-0.04, 0, -0.26));
  // Le séchoir : de longs draps teints, comme des drapeaux.
  for (const z of [0.16, 0.42]) {
    for (const x of [-0.5, 0, 0.5]) s.box(x, 0, z, 0.035, 0.52, 0.035, B, Mat.Plain);
    s.pole([-0.54, 0.51, z], [0.54, 0.51, z], 0.015);
    if (on) ([C, Y, O, F, C, E] as Tint[]).forEach((c, k) => {
      const x = -0.43 + k * 0.165 + (z > 0.3 ? 0.03 : 0), low = 0.09 + 0.08 * hash(k + (z > 0.3 ? 9 : 0), 8);
      s.poly([[x - 0.06, 0.5, z + 0.01], [x + 0.06, 0.5, z + 0.01], [x + 0.065, low, z + 0.05], [x - 0.055, low, z + 0.05]], [x, 0.3, z - 1], c, Mat.Felt);
    });
  }
  if (on) return s.lathe(0.42, 0, -0.0, [[0.09, 0], [0.11, 0.1], [0.08, 0.1]], 8, B, Mat.Planks).lathe(0.42, 0.085, 0, [[0.1, 0], [0, 0.002]], 8, C, Mat.Plain);
  return shut(s, -0.04, 0.21, -0.1, 0.24, 0.3);
};
const brewery = (on: boolean) => {
  const s = body(S().box(-0.18, 0, -0.16, 0.72, 0.05, 0.62, P, Mat.Stone), -0.18, 0.05, -0.18, 0.62, 0.42, 0.5, kit().fine).add(roof(-0.18, 0.48, -0.18, 0.84, 0.74, 0.36, { lift: 0.06, solid: true }));
  if (RIDGED.has(kit().tradition)) s.box(-0.18, 0.8, -0.18, 0.18, 0.16 + LOFT, 0.24, B, Mat.Planks).add(roof(-0.18, 0.96 + LOFT, -0.18, 0.3, 0.36, 0.14, { lift: 0.02, flare: 0.04, horn: 0 }));
  pane(entry(s, -0.28, 0.05, 0.07, 0.19, 0.3), 0.0, 0.18, 0.07, 0.1, 0.14);
  // La cuve de cuivre sur son foyer.
  s.lathe(0.38, 0, -0.18, [[0.19, 0], [0.19, 0.13], [0, 0.13]], 9, P, Mat.Stone).lathe(0.38, 0.12, -0.18, [[0.16, 0], [0.19, 0.12], [0.14, 0.24], [0.05, 0.32], [0.05, 0.42], [0, 0.42]], 10, V, Mat.Plain);
  ember(s, 0.38, 0, 0.0, 0.13, 0.1, on);
  // Les tonneaux : pleins et empilés quand on brasse.
  const many = on ? [[-0.46, 0.34, 0], [-0.29, 0.38, 0], [-0.12, 0.34, 0], [-0.375, 0.36, 0.18], [0.14, 0.36, 0]] : [[-0.46, 0.34, 0], [0.14, 0.36, 0]];
  for (const [x, z, y] of many) barrel(s, x, z, 0.08, 0.18, y);
  return on ? sack(sack(s, 0.36, 0.3, 0.07), 0.48, 0.24, 0.065) : shut(s, -0.28, 0.05, 0.1, 0.22, 0.3);
};
const armoury = (on: boolean) => {
  const s = S().box(-0.08, 0, -0.18, 0.9, 0.06, 0.56, P, Mat.Stone).box(-0.08, 0.06, -0.2, 0.8, 0.42, 0.46, P, Mat.Stone).add(roof(0, 0.49, 0, 0.72, 1.0, 0.34, { lift: 0.08, flare: 0.1, horn: 0.15, solid: true }).turn().move(-0.08, 0, -0.2));
  entry(s, -0.08, 0.06, 0.03, 0.22, 0.32, W);
  // Des boucliers sur la façade, à la couleur de la tribu.
  for (const x of [-0.36, 0.2]) {
    const at = (a: number, r: number): V3 => [x + Math.cos(a) * r, 0.31 + Math.sin(a) * r, 0.045];
    for (let j = 0; j < 4; j++) s.poly([at((j * Math.PI) / 2, 0.1), at(((j + 0.5) * Math.PI) / 2, 0.1), at(((j + 1) * Math.PI) / 2, 0.1), [x, 0.31, 0.07]], [x, 0.31, -1], j % 2 ? C : O, Mat.Plain);
  }
  s.banner(0.42, 0, 0.12, 0.86, 0.17, 0.34);
  if (!on) return shut(s, -0.08, 0.06, 0.07, 0.26, 0.32);
  s.add(arms(4).move(-0.22, 0, 0.36, 0.62));
  // Le mannequin d'essai.
  return s.pole([0.42, 0, 0.36], [0.42, 0.44, 0.36], 0.022).pole([0.28, 0.3, 0.36], [0.56, 0.3, 0.36], 0.02).lathe(0.42, 0.14, 0.36, [[0.05, 0], [0.09, 0.08], [0.075, 0.2], [0, 0.22]], 7, O, Mat.Felt);
};

// --- Le rempart de bois ---

/** Au pays de la terre et de la brique, un mur en pente plutôt que des pieux. */
const EARTHEN: ReadonlySet<Tradition> = new Set<Tradition>(['ronde', 'terrasse', 'feutre']);
const palisade = () => {
  const { tradition } = kit();
  if (EARTHEN.has(tradition)) {
    const s = S().frustum(0, 0, 0, 1.08, 0.72, 0.42, 1.08, 0.24, W, tradition === 'ronde' ? Mat.Daub : Mat.Adobe, [W, Mat.Daub]).box(0, 0.52, -0.2, 1.08, 0.04, 0.16, B, Mat.Planks);
    if (tradition === 'ronde') {
      for (const x of [-0.36, 0, 0.36]) s.frustum(x, 0, 0.17, 0.14, 0.84, 0.16, 0.08, 0.06, W, Mat.Daub), pinnacle(s, x, 0.72, 0.06, 0.1, 0.2);
      return spurs(s, 0, 0.48, 0.12, 1, 5, 0.12);
    }
    for (let k = 0; k < 4; k++) s.box(-0.405 + k * 0.27, 0.72, 0.07, 0.15, 0.13, 0.09, W, Mat.Daub);
    if (tradition === 'feutre') s.band([-0.54, 0.5, 0.155], [0.54, 0.5, 0.155], 0.13, [0, 0.4, -1]);
    else s.box(0, 0.6, 0.145, 1.08, 0.035, 0.02, O, Mat.Daub);
    return s;
  }
  const dry = tradition === 'tertre', s = dry ? S().frustum(0, 0, 0, 1.08, 0.4, 0.44, 1.08, 0.3, P, Mat.Stone) : S().frustum(0, 0, 0, 1.08, 0.15, 0.46, 1.08, 0.2, B, Mat.Daub);
  for (let k = 0; k < 9; k++) {
    const x = -0.47 + k * 0.1175, h = 0.82 + 0.1 * hash(k, 4);
    s.box(x, 0.06, 0, 0.1, h, 0.1, k % 3 ? B : W, Mat.Logs).frustum(x, 0.06 + h, 0, 0.1, 0.12, 0.1, 0, 0, W, Mat.Plain, null);
  }
  // Le chemin de ronde, côté ville, et ses étais.
  s.box(0, 0.5, -0.17, 1.06, 0.045, 0.22, B, Mat.Planks);
  for (const x of [-0.4, 0.4]) s.pole([x, 0, -0.34], [x, 0.52, -0.2], 0.026);
  return s.pole([-0.53, 0.68, 0.065], [0.53, 0.68, 0.065], 0.028).pole([-0.53, 0.3, 0.065], [0.53, 0.3, 0.065], 0.028);
};
const watchtower = () => {
  const s = S(), { tradition } = kit();
  if (EARTHEN.has(tradition)) {
    s.frustum(0, 0, 0, 0.84, 1.06, 0.84, 0.62, 0.62, W, tradition === 'ronde' ? Mat.Daub : Mat.Adobe).box(0, 1.04, 0, 0.74, 0.07, 0.74, O, Mat.Daub).box(0, 0.42, 0.37, 0.08, 0.2, 0.03, D, Mat.Plain);
    if (tradition === 'ronde') for (const y of [0.4, 0.74]) spurs(s, 0, y, 0.41 - y * 0.1, 0.5, 3, 0.13, 0.022);
    if (tradition !== 'terrasse') {
      for (const x of [-0.29, 0.29]) for (const z of [-0.29, 0.29]) s.box(x, 1.1, z, 0.06, 0.34, 0.06, B, Mat.Plain);
      return hip(s, 0, 1.42, 0, 0.9, 0.26, 0.9).banner(0, 1.66, 0, 0.42, 0.26, 0.24);
    }
    return teeth(s, 0, 1.1, 0, 0.74, 0.74, [W, Mat.Daub], 0.13, 0.14).banner(0, 1.08, 0, 0.6, 0.26, 0.24);
  }
  for (const x of [-0.26, 0.26]) for (const z of [-0.26, 0.26]) s.pole([x * 1.3, 0, z * 1.3], [x, 1.0, z], 0.04);
  for (const [a, b] of [[-0.3, 0.3], [0.3, -0.3]]) s.pole([a, 0.14, 0.31], [b * 0.9, 0.8, 0.27], 0.022).pole([0.31, 0.14, a], [0.27, 0.8, b * 0.9], 0.022);
  s.box(0, 0.98, 0, 0.74, 0.05, 0.74, B, Mat.Planks);
  for (const e of [-1, 1]) s.box(e * 0.34, 1.03, 0, 0.04, 0.2, 0.72, W, Mat.Planks).box(0, 1.03, e * 0.34, 0.72, 0.2, 0.04, W, Mat.Planks);
  for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.3]) s.box(x, 1.03, z, 0.05, 0.5, 0.05, B, Mat.Plain);
  return hip(s, 0, 1.52, 0, 0.98, 0.3, 0.98).banner(0, 1.8, 0, 0.42, 0.26, 0.24).ladder([0, 0, -0.52], [0, 1.0, -0.36], 0.18);
};
const gatehouse = () => {
  const s = S(), { tradition, wall: [tint, mat] } = kit(), logs = tradition === 'pilotis' || tradition === 'longue';
  for (const e of [-1, 1]) {
    s.box(e * 0.46, 0, 0, 0.3, 0.12, 0.42, P, Mat.Stone);
    if (logs) s.box(e * 0.46, 0.12, 0, 0.26, 0.86, 0.36, B, Mat.Logs);
    else s.frustum(e * 0.46, 0.12, 0, 0.3, 0.86, 0.4, 0.24, 0.32, tint, mat);
    hip(s, e * 0.46, 0.98, 0, 0.5, 0.24, 0.6);
    // Les vantaux ouverts, et la bannière de la ville sur chaque pilier.
    s.box(e * 0.3, 0.02, 0.24, 0.04, 0.62, 0.3, W, Mat.Planks).poly([[e * 0.46 - 0.08, 0.86, 0.2], [e * 0.46 + 0.08, 0.86, 0.2], [e * 0.46 + 0.07, 0.42, 0.21], [e * 0.46 - 0.07, 0.42, 0.21]], [e * 0.46, 0.6, 0], C, Mat.Felt);
  }
  s.box(0, 0.74, 0, 0.72, 0.1, 0.16, B, Mat.Plain).box(0, 0.84, 0, 0.7, 0.18, 0.3, logs ? W : tint, logs ? Mat.Planks : mat);
  pane(s, 0, 0.88, 0.155, 0.1, 0.1);
  return s.add(roof(0, 1.02, 0, 0.56, 0.86, 0.3, { lift: 0.12, flare: 0.14, horn: 0.14, solid: true }).turn());
};

// --- Le port ---

const wharf = () => {
  const s = S().box(0, 0.08, 0, 1.02, 0.06, 0.9, B, Mat.Planks);
  for (const x of [-0.44, 0, 0.44]) for (const z of [-0.36, 0.38]) s.box(x, -0.3, z, 0.075, 0.42 + (z > 0 ? 0.12 : 0), 0.075, B, Mat.Plain);
  return s;
};
const pier = () => {
  const s = S().box(0, 0.08, 0, 0.42, 0.05, 1.02, B, Mat.Planks);
  for (const x of [-0.19, 0.19]) for (const z of [-0.34, 0.34]) s.box(x, -0.3, z, 0.06, 0.5, 0.06, B, Mat.Plain);
  return s;
};
/** La grue du port : une roue où l'on marche, une flèche, une charge qui pend. */
const crane = () => {
  const s = S().box(0, 0, 0, 0.66, 0.08, 0.66, P, Mat.Stone);
  for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) s.pole([x * 1.2, 0.08, z * 1.2], [x * 0.5, 0.98, z * 0.5], 0.034);
  wheel(s, -0.27, 0.42, 0, 0.32);
  s.box(0, 0.6, 0, 0.36, 0.05, 0.36, B, Mat.Planks);
  s.pole([0, 0.94, -0.2], [0, 1.42, 0.62], 0.036).pole([0, 0.8, 0.02], [0, 1.2, 0.3], 0.024);
  hip(s, 0, 0.96, -0.06, 0.46, 0.2, 0.52);
  s.pole([0, 1.4, 0.6], [0, 0.72, 0.6], 0.008, O);
  return crate(s, 0, 0.6, 0.17, 0.56);
};
const nets = () => {
  const s = S();
  for (const x of [-0.42, 0, 0.42]) s.pole([x, 0, 0], [x, 0.5, 0], 0.018);
  s.pole([-0.46, 0.48, 0], [0.46, 0.48, 0], 0.014);
  for (const [x, w, low] of [[-0.21, 0.36, 0.12], [0.2, 0.32, 0.2]]) s.poly([[x - w / 2, 0.47, 0.01], [x + w / 2, 0.47, 0.01], [x + w * 0.4, low, 0.06], [x - w * 0.42, low + 0.04, 0.06]], [x, 0.3, -1], P, Mat.Hide);
  for (let k = 0; k < 6; k++) s.box(-0.36 + k * 0.14, 0.43, 0.02, 0.03, 0.03, 0.03, k % 2 ? F : O, Mat.Plain);
  return barrel(s, 0.52, 0.12, 0.07, 0.15);
};
const skiff = () => {
  // Une barque retournée qu'on calfate.
  const s = S(), w = [0.02, 0.15, 0.19, 0.17, 0.05], z = [-0.5, -0.25, 0, 0.26, 0.5];
  for (let k = 0; k < 4; k++) for (const e of [-1, 1]) s.poly([[e * w[k], 0.08, z[k]], [e * w[k + 1], 0.08, z[k + 1]], [0, 0.25, z[k + 1]], [0, 0.25, z[k]]], [0, 0, 0], k % 2 ? B : W, Mat.Planks);
  for (const k of [-0.3, 0.3]) s.box(0, 0, k, 0.44, 0.07, 0.05, B, Mat.Logs);
  return s.pole([0, 0.255, -0.5], [0, 0.255, 0.5], 0.014, O);
};

// --- Les petites choses ---

const stall = (goods: Tint[], cloth: Tint) => () => {
  const s = S().box(0, 0, 0.1, 0.9, 0.2, 0.34, B, Mat.Planks);
  awning(s, 0, 0, 1.06, 0.72, 0.52, cloth, 6);
  goods.forEach((g, k) => {
    const x = -0.36 + (k * 0.72) / Math.max(1, goods.length - 1);
    if (k % 3 === 2) jar(s, x, 0.12, 0.045, 0.2, g);
    else s.box(x, 0.2, 0.1, 0.13, 0.03, 0.2, W, Mat.Planks).dome(x, 0.225, 0.1, 0.055, 0.06, 6, g, Mat.Plain, 2);
  });
  return crate(sack(s, 0.42, 0.42, 0.06), -0.4, 0.42, 0.12);
};
const cart = (load: 'sacs' | 'bois' | '') => () => {
  const s = S().box(0, 0.2, 0, 0.44, 0.045, 0.72, B, Mat.Planks);
  for (const e of [-1, 1]) wheel(s, e * 0.27, 0.2, -0.04, 0.2).box(e * 0.21, 0.24, 0, 0.025, 0.12, 0.72, W, Mat.Planks).pole([e * 0.14, 0.21, 0.36], [e * 0.1, 0.05, 0.86], 0.018);
  if (load === 'sacs') for (const [x, z, y] of [[-0.09, -0.2, 0], [0.09, -0.18, 0], [-0.08, 0.02, 0], [0.09, 0.05, 0], [0, 0.22, 0], [0, -0.08, 0.1]]) sack(s, x, z, 0.075, 0.24 + y);
  if (load === 'bois') for (const [x, y] of [[-0.12, 0], [0, 0], [0.12, 0], [-0.06, 0.1], [0.06, 0.1]]) log(s, x, 0.3 + y, -0.42, 0.44, 0.055);
  return s;
};
/** Quelqu'un et sa brouette, dans le sens où il marche (z). `load` : ce qu'elle porte. */
const porter = (load: '' | 'metal' | 'argile' | 'peaux' | 'sacs' | 'jarres' | 'caisses') => () => {
  const s = S();
  // Les jambes, la tunique aux couleurs de la tribu, les bras tendus, la tête.
  for (const e of [-1, 1]) s.box(e * 0.07, 0, -0.34 + e * 0.05, 0.08, 0.36, 0.09, B, Mat.Plain).pole([e * 0.12, 0.66, -0.32], [e * 0.15, 0.42, -0.02], 0.028, W);
  s.frustum(0, 0.32, -0.34, 0.27, 0.42, 0.2, 0.2, 0.14, C, Mat.Plain).lathe(0, 0.74, -0.34, [[0.06, 0], [0.095, 0.08], [0.08, 0.17], [0, 0.22]], 7, W, Mat.Plain).lathe(0, 0.86, -0.36, [[0.105, 0], [0.08, 0.08], [0, 0.12]], 7, D, Mat.Plain);
  for (const e of [-1, 1]) s.pole([e * 0.15, 0.42, -0.04], [e * 0.13, 0.26, 0.62], 0.022, B).pole([e * 0.15, 0.36, 0.14], [e * 0.15, 0, 0.12], 0.02, B);
  s.box(0, 0.24, 0.3, 0.34, 0.05, 0.46, B, Mat.Planks);
  wheel(s, 0, 0.14, 0.62, 0.14);
  if (load === 'metal') s.lathe(0, 0.29, 0.3, [[0.2, 0], [0.12, 0.12], [0, 0.16]], 7, M, Mat.Stone);
  if (load === 'argile') s.lathe(0, 0.29, 0.3, [[0.21, 0], [0.13, 0.13], [0, 0.18]], 7, K, Mat.Daub);
  if (load === 'peaux') s.box(0, 0.29, 0.3, 0.32, 0.06, 0.4, O, Mat.Felt).box(0.01, 0.35, 0.3, 0.3, 0.06, 0.36, W, Mat.Felt).box(-0.01, 0.41, 0.31, 0.27, 0.05, 0.32, K, Mat.Felt);
  if (load === 'sacs') sack(sack(sack(s, -0.08, 0.2, 0.1, 0.29), 0.08, 0.26, 0.1, 0.29), 0, 0.42, 0.1, 0.29);
  if (load === 'jarres') for (const [x, z] of [[-0.08, 0.18], [0.08, 0.28], [-0.06, 0.42]]) s.lathe(x, 0.29, z, [[0.04, 0], [0.085, 0.1], [0.05, 0.2], [0.06, 0.24]], 7, K, Mat.Plain);
  if (load === 'caisses') crate(crate(s, 0, 0.2, 0.22, 0.29), 0.01, 0.42, 0.18, 0.29, O);
  return s;
};
/** Une camionnette, bâchée ou vide. */
const truck = (full: boolean) => () => {
  const s = S().box(0, 0.13, -0.05, 0.4, 0.07, 1, D, Mat.Plain).box(0, 0.2, 0.33, 0.4, 0.3, 0.26, C, Mat.Plain).box(0, 0.33, 0.35, 0.41, 0.13, 0.2, D, Mat.Plain).box(0, 0.18, 0.47, 0.38, 0.16, 0.03, M, Mat.Plain);
  for (const e of [-1, 1]) for (const z of [-0.34, 0.3]) wheel(s, e * 0.2, 0.11, z, 0.11);
  if (full) return s.box(0, 0.2, -0.19, 0.42, 0.42, 0.68, O, Mat.Felt);
  return s.box(0, 0.2, -0.19, 0.42, 0.03, 0.68, B, Mat.Planks).box(-0.2, 0.2, -0.19, 0.02, 0.12, 0.68, B, Mat.Planks).box(0.2, 0.2, -0.19, 0.02, 0.12, 0.68, B, Mat.Planks);
};
const barrels = () => crate(barrel(barrel(barrel(S(), -0.2, 0.05, 0.14, 0.34), 0.1, -0.12, 0.14, 0.34), 0.12, 0.2, 0.12, 0.28), -0.18, -0.26, 0.24);
const crates = () => sack(crate(crate(crate(S(), -0.18, -0.06, 0.28), 0.15, 0.04, 0.24, 0, B), -0.14, -0.05, 0.2, 0.24), 0.02, 0.3, 0.1);
const firewood = () => {
  const s = S();
  for (let row = 0; row < 3; row++) for (let k = 0; k < 6 - row; k++) log(s, -0.34 + k * 0.13 + row * 0.065, 0.065 + row * 0.11, -0.2, 0.2 + 0.03 * hash(row * 7 + k, 2), 0.062, (k + row) % 2 ? B : W);
  return s.box(0.5, 0, 0.12, 0.16, 0.14, 0.16, B, Mat.Logs).pole([0.5, 0.14, 0.12], [0.6, 0.36, 0.14], 0.014, W).box(0.5, 0.15, 0.12, 0.1, 0.05, 0.03, M, Mat.Plain);
};
const laundry = () => {
  const s = S();
  for (const x of [-0.5, 0.5]) s.pole([x, 0, 0], [x, 0.5, 0], 0.02).pole([x - 0.06, 0.46, 0], [x + 0.06, 0.46, 0], 0.012);
  s.pole([-0.5, 0.47, 0], [0.5, 0.45, 0], 0.007, O);
  ([[-0.34, 0.17, O, 0.17], [-0.12, 0.2, C, 0.22], [0.12, 0.16, H, 0.13], [0.33, 0.19, W, 0.2]] as [number, number, Tint, number][]).forEach(([x, w, c, low]) => s.poly([[x - w / 2, 0.46, 0.006], [x + w / 2, 0.46, 0.006], [x + w / 2, low, 0.03], [x - w / 2, low + 0.02, 0.03]], [x, 0.3, -1], c, Mat.Felt));
  return s;
};
const patch = (seed: number) => () => {
  // Un potager : trois planches de légumes, sa clôture.
  const s = fence(S(), [[-0.5, 0.42], [-0.17, 0.45], [0.17, 0.44], [0.5, 0.42], [0.52, 0], [0.5, -0.42], [0, -0.44], [-0.5, -0.42], [-0.52, 0], [-0.5, 0.42]], 0.13);
  for (let row = 0; row < 3; row++) {
    s.box(0, 0, -0.26 + row * 0.26, 0.86, 0.03, 0.15, B, Mat.Turf);
    for (let k = 0; k < 6; k++) {
      const u = hash(seed * 31 + row * 7 + k, 3), x = -0.36 + k * 0.144;
      bush(s, x, -0.26 + row * 0.26, 0.04 + 0.025 * u, 0.06 + 0.05 * u, 0.03);
      if (row === seed % 3 && u > 0.35) s.box(x, 0.08 + 0.04 * u, -0.24 + row * 0.26, 0.035, 0.035, 0.035, seed % 2 ? F : Y, Mat.Plain);
    }
  }
  return s;
};
const tree = (seed: number) => () => {
  const s = S().pole([0, 0, 0], [0.04, 0.6, 0.02], 0.06, B, Mat.Logs);
  for (let k = 0; k < 5; k++) {
    const a = k * 2.5 + seed, r = k ? 0.24 : 0, y = k ? 0.42 + 0.1 * hash(seed * 5 + k, 1) : 0.62;
    s.lathe(0.03 + Math.cos(a) * r, y, 0.02 + Math.sin(a) * r, [[0.06, 0], [0.25, 0.14], [0.22, 0.32], [0, 0.44]], 7, G, Mat.Turf);
  }
  if (seed % 2) for (let k = 0; k < 7; k++) s.box(Math.cos(k * 2.1) * 0.36, 0.6 + 0.14 * hash(k, seed), Math.sin(k * 2.1) * 0.36, 0.05, 0.05, 0.05, seed % 4 === 1 ? F : Y, Mat.Plain);
  return s;
};
const palm = () => {
  const s = S().pole([0, 0, 0], [0.05, 0.5, 0], 0.045, B, Mat.Logs).pole([0.05, 0.5, 0], [0.13, 1.02, 0.02], 0.036, B, Mat.Logs);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), at = (r: number, y: number, w: number): V3[] => [[0.13 + c * r - n * w, y, 0.02 + n * r + c * w], [0.13 + c * r + n * w, y, 0.02 + n * r - c * w]];
    const [p, q] = at(0.03, 1.04, 0.03), [u, v] = at(0.26, 1.14, 0.06), [e, f] = at(0.5, 0.93, 0.012);
    s.poly([p, q, v, u], [0.13, 0.4, 0], G, Mat.Leaf).poly([u, v, f, e], [0.13, 0.4, 0], G, Mat.Leaf);
  }
  return s;
};
/** Un sapin : des jupes de branches, l'une sur l'autre. */
const pine = () => {
  const s = S().pole([0, 0, 0], [0.02, 0.4, 0], 0.045, B, Mat.Logs);
  for (let k = 0; k < 4; k++) s.lathe(0.01, 0.2 + k * 0.23, 0, [[0.34 - k * 0.07, 0], [0.13 - k * 0.026, 0.27], [0, 0.34]], 8, G, Mat.Turf);
  return s;
};
/** Un acacia : un parasol au bout d'un tronc qui se partage. */
const thorn = () => {
  const s = S().pole([0, 0, 0], [0.03, 0.42, 0], 0.042, B, Mat.Logs);
  for (const [x, y, z, r] of [[-0.24, 0.72, 0.06, 0.27], [0.24, 0.78, -0.08, 0.3], [0.02, 0.86, 0.14, 0.24]]) s.pole([0.03, 0.4, 0], [x, y, z], 0.022, B, Mat.Logs).lathe(x, y - 0.02, z, [[r * 0.5, 0], [r, 0.05], [r * 0.72, 0.13], [0, 0.17]], 8, G, Mat.Leaf);
  return s;
};
/** Un cyprès, droit comme une flamme. */
const cypress = () => S().pole([0, 0, 0], [0, 0.16, 0], 0.035, B, Mat.Logs).lathe(0, 0.1, 0, [[0.05, 0], [0.13, 0.2], [0.14, 0.45], [0.08, 0.85], [0, 1.1]], 8, G, Mat.Leaf);
/** Un bouleau : un tronc clair, un feuillage léger. */
const birch = () => {
  const s = S().pole([0, 0, 0], [0.03, 0.95, 0], 0.032, O, Mat.Plain);
  for (const y of [0.16, 0.33, 0.52]) s.box(0.008 + y * 0.03, y, 0, 0.068, 0.022, 0.068, D, Mat.Plain);
  for (const [x, y, z, r] of [[0.16, 0.5, 0.05, 0.17], [-0.13, 0.62, -0.05, 0.18], [0.03, 0.78, 0.06, 0.2], [0.02, 1, 0, 0.13]]) s.lathe(x, y, z, [[0.05, 0], [r, 0.1], [r * 0.8, 0.24], [0, 0.34]], 7, G, Mat.Turf);
  return s;
};
/** Les mêmes, vus de loin en relief : la silhouette et la couleur, sans les feuilles ni les rondins (voir AFAR). */
const farTree = () => {
  const s = S().box(0.01, 0, 0.01, 0.09, 0.5, 0.09, B, Mat.Logs);
  for (const [x, y, z, r] of [[0.02, 0.5, 0, 0.36], [0.2, 0.36, 0.14, 0.28], [-0.16, 0.4, -0.1, 0.29]]) s.lathe(x, y, z, [[r * 0.4, 0], [r, r * 0.55], [0, r * 1.6]], 6, G, Mat.Turf);
  return s;
};
const farPine = () => S().box(0, 0, 0, 0.08, 0.26, 0.08, B, Mat.Logs).lathe(0.01, 0.2, 0, [[0.34, 0], [0, 0.6]], 6, G, Mat.Turf).lathe(0.01, 0.55, 0, [[0.22, 0], [0, 0.68]], 6, G, Mat.Turf);
const farWood = () => S().frustum(-0.02, 0, 0, 0.78, 0.33, 0.42, 0.4, 0.4, B, Mat.Logs);
const wellhead = () => {
  const s = S().lathe(0, 0, 0, [[0.42, 0], [0.4, 0.07]], 12, P, Mat.Stone).lathe(0, 0, 0, [[0.3, 0], [0.29, 0.26], [0.22, 0.26], [0.22, 0.2]], 12, P, Mat.Stone).lathe(0, 0.2, 0, [[0.22, 0], [0, 0.003]], 12, E, Mat.Plain);
  for (const e of [-1, 1]) s.box(e * 0.29, 0, 0, 0.05, 0.72, 0.05, B, Mat.Plain);
  return jar(s.pole([-0.29, 0.6, 0], [0.29, 0.6, 0], 0.024).pole([0, 0.6, 0], [0, 0.36, 0], 0.007, O).lathe(0, 0.28, 0, [[0.05, 0], [0.07, 0.1]], 7, B, Mat.Planks).add(roof(0, 0.72, 0, 0.56, 0.78, 0.24, { lift: 0.05, flare: 0.06, horn: 0.08 }).turn()), 0.42, 0.26, 0.06);
};
const lantern = () => S().box(0, 0, 0, 0.22, 0.08, 0.22, P, Mat.Stone).box(0, 0.08, 0, 0.07, 0.42, 0.07, P, Mat.Stone).box(0, 0.5, 0, 0.17, 0.13, 0.17, Y, Mat.Plain).frustum(0, 0.63, 0, 0.32, 0.11, 0.32, 0.05, 0.05, P, Mat.Stone).lathe(0, 0.74, 0, [[0.035, 0], [0, 0.09]], 6, P, Mat.Plain);
const footbridge = () => {
  const s = S().box(0, 0.05, 0, 0.42, 0.045, 1, B, Mat.Planks);
  for (const e of [-1, 1]) rail(s, [e * 0.2, -0.48], [e * 0.2, 0.48], 0.09, 3, 0.16).box(e * 0.17, -0.1, -0.3, 0.05, 0.16, 0.05, B, Mat.Plain).box(e * 0.17, -0.1, 0.3, 0.05, 0.16, 0.05, B, Mat.Plain);
  return s;
};
const scaffold = () => {
  // Des perches, deux planchers, une échelle : on répare.
  const s = S();
  for (const x of [-0.5, 0, 0.5]) for (const z of [-0.12, 0.12]) s.pole([x, 0, z], [x, 1.02, z], 0.018, W);
  for (const y of [0.36, 0.74]) s.box(0, y, 0, 1.1, 0.025, 0.28, W, Mat.Planks).pole([-0.52, y + 0.2, 0.12], [0.52, y + 0.2, 0.12], 0.012, W);
  s.pole([-0.5, 0.02, 0.12], [0, 0.74, 0.12], 0.012, W);
  return s.ladder([0.3, 0, 0.34], [0.3, 0.38, 0.14], 0.14);
};
/** Un chantier, avant les murs : des pierres au sol, puis la charpente (voir `rising` dans townscape.ts). */
const footing = () => {
  const s = S();
  for (const [x, z, w, d] of [[0, -0.42, 0.98, 0.1], [0, 0.42, 0.98, 0.1], [-0.44, 0, 0.1, 0.8], [0.44, 0, 0.1, 0.8]]) s.box(x, 0, z, w, 0.09, d, P, Mat.Stone);
  s.lathe(0.12, 0, 0.1, [[0.16, 0], [0, 0.12]], 7, K, Mat.Daub);
  for (const [x, z] of [[-0.44, -0.42], [0.44, -0.42], [-0.44, 0.42], [0.44, 0.42]]) s.pole([x, 0, z], [x, 0.34, z], 0.018, W);
  return s.box(-0.16, 0, 0.02, 0.24, 0.12, 0.18, P, Mat.Stone);
};
const skeleton = () => {
  const s = footing();
  for (const x of [-0.42, 0.42]) for (const z of [-0.4, 0, 0.4]) s.box(x, 0.06, z, 0.06, 0.62, 0.06, B, Mat.Plain);
  for (const x of [-0.42, 0.42]) s.box(x, 0.66, 0, 0.07, 0.06, 0.96, B, Mat.Plain);
  for (const z of [-0.4, 0, 0.4]) s.pole([-0.46, 0.68, z], [0, 1.08, z], 0.028).pole([0.46, 0.68, z], [0, 1.08, z], 0.028).box(0, 0.66, z, 0.9, 0.05, 0.05, B, Mat.Plain);
  return s.pole([0, 1.09, -0.48], [0, 1.09, 0.48], 0.03);
};

/** Ce que le feu a laissé d'une maison : de la cendre, des pans de mur noircis, des poutres tombées, la cheminée debout. */
const rubble = (burnt: boolean) => () => {
  const s = S(), soot = burnt ? D : B, beam = burnt ? D : B;
  s.lathe(0, 0, 0, [[0.6, 0], [0.5, 0.025], [0, 0.05]], 11, soot, Mat.Daub);
  for (const [x, z, w, d, h] of [[-0.42, -0.12, 0.08, 0.5, 0.36], [-0.12, -0.38, 0.52, 0.08, 0.26], [0.42, 0.14, 0.08, 0.34, 0.2], [0.24, 0.38, 0.26, 0.08, 0.13]]) s.box(x, 0, z, w, h, d, P, Mat.Stone).box(x + (w > 0.1 ? 0.1 : 0), h, z + (d > 0.1 ? 0.08 : 0), w > 0.1 ? w * 0.5 : w, 0.09, d > 0.1 ? d * 0.5 : d, burnt ? K : N, Mat.Daub);
  s.pole([-0.38, 0.4, -0.2], [0.2, 0.03, 0.26], 0.032, beam).pole([0.36, 0.26, 0.02], [-0.22, 0.03, 0.34], 0.028, beam).pole([-0.1, 0.32, -0.36], [0.3, 0.04, 0.02], 0.028, beam).pole([-0.3, 0.05, 0.36], [0.12, 0.09, 0.4], 0.026, beam);
  if (burnt) s.box(0.3, 0, -0.32, 0.17, 0.62, 0.17, P, Mat.Stone).box(0.3, 0.62, -0.32, 0.13, 0.07, 0.17, K, Mat.Stone);
  else for (const [x, z, r] of [[0.1, 0.1, 0.13], [-0.24, 0.16, 0.1], [0.24, -0.16, 0.11]]) s.lathe(x, 0, z, [[r, 0], [r * 0.8, r * 0.7], [0, r]], 6, G, Mat.Leaf);
  for (let k = 0; k < 9; k++) s.box((hash(k, 91) - 0.5) * 0.9, 0.02, (hash(k, 92) - 0.5) * 0.9, 0.08, 0.05, 0.07, k % 3 ? P : K, Mat.Stone);
  return s;
};

/** De loin, une ville a mille arbres et autant de bûches : la forme simple qui les remplace en relief. */
export const AFAR: Partial<Record<string, 'arbreLoin' | 'sapinLoin' | 'buchesLoin'>> = { arbreA: 'arbreLoin', arbreB: 'arbreLoin', arbreC: 'arbreLoin', bouleau: 'arbreLoin', sapin: 'sapinLoin', buches: 'buchesLoin' };

/** Les niveaux d'une réserve : vide, un quart, à moitié, trois quarts, pleine. */
export const LEVELS = 4;
const byLevel = <N extends string>(name: N, make: (level: number) => Shape) => Object.fromEntries([0, 1, 2, 3, 4].map((k) => [`${name}${k}`, () => make(k)])) as Record<`${N}${Level}`, () => Shape>;
export type Level = 0 | 1 | 2 | 3 | 4;
const work = <N extends string>(name: N, make: (on: boolean) => Shape) => ({ [`${name}Actif`]: () => make(true), [`${name}Clos`]: () => make(false) }) as Record<`${N}${'Actif' | 'Clos'}`, () => Shape>;

/** Une maison : celle du pays, ou celle des pilotis. */
const home = <N extends HomeKind>(name: N, stilts?: () => Shape) => ({ [name]: () => homeOf(name) ?? (stilts ?? plain)() }) as Record<N, () => Shape>;

const CITY = {
  ...home('hutte'), ...home('abri'), ...home('enclos'), ...home('petite', plain), ...home('jumelle', twin), ...home('galerie', gallery), ...home('etagee', tall), ...home('equerre', corner), ...home('haute'), ...home('cour'), ...home('comptoir'), ...home('tourelle'),
  sanctuaire: () => sanctuaryOf(false) ?? sanctuary(false), sanctuaireUse: () => sanctuaryOf(true) ?? sanctuary(true), autel: () => faneOf(false), autelUse: () => faneOf(true), palaisroyal: palaceOf, entrepot: warehouse,
  ...byLevel('silo', silo), ...byLevel('elevateur', elevator),
  ...byLevel('tascharbon', coal), ...byLevel('tasfonte', beams(D)), ...byLevel('tasacier', beams(M)), ...byLevel('tasciment', cement), ...byLevel('futs', drums), ...byLevel('machines', engines),
  magasin: depot, hangar, grueacier: gantry, reverbere: gaslight, lampadaire: streetlight, barriere: barrier, banc: bench, massifA: flowerbed(0), massifB: flowerbed(1),
  ...byLevel('tasbois', wood), ...byLevel('taspierre', stone), ...byLevel('tasargile', clay),
  ...byLevel('tascuivre', ore(V, K)), ...byLevel('tasetain', ore(M, O)), ...byLevel('tasfer', ore(K, D)), ...byLevel('tassel', ore(H, O)),
  ...byLevel('jarres', jars), ...byLevel('peaux', hides), ...byLevel('outils', tools), ...byLevel('armes', arms),
  ...work('forge', forge), ...work('fonderie', foundry), ...work('potier', pottery), ...work('tannerie', tannery), ...work('tissage', weaving), ...work('brasserie', brewery), ...work('armurerie', armoury),
  palissade: palisade, vigie: watchtower, portail: gatehouse,
  quai: wharf, ponton: pier, grue: crane, filets: nets, barque: skiff,
  etalFruits: stall([F, Y, K, G, Y], C), etalPots: stall([K, O, K, K, O], Y), etalDraps: stall([C, F, E, O, Y], O), etalGrain: stall([Y, O, B, Y, W], F),
  porteurVide: porter(''), porteurMetal: porter('metal'), porteurArgile: porter('argile'), porteurPeaux: porter('peaux'), porteurSacs: porter('sacs'), porteurJarres: porter('jarres'), porteurCaisses: porter('caisses'), camionPlein: truck(true), camionVide: truck(false),
  charrette: cart('sacs'), charretteBois: cart('bois'), charretteVide: cart(''),
  tonneaux: barrels, caisses: crates, buches: firewood, linge: laundry, potagerA: patch(1), potagerB: patch(2), arbreA: tree(1), arbreB: tree(2), arbreC: tree(3), palmier: palm, sapin: pine, acacia: thorn, cypres: cypress, bouleau: birch, arbreLoin: farTree, sapinLoin: farPine, buchesLoin: farWood,
  puits: wellhead, lanterne: lantern, passerelle: footbridge, echafaudage: scaffold, fondations: footing, charpente: skeleton, decombres: rubble(true), masure: rubble(false),
} satisfies Record<string, () => Shape>;
export type CityKind = keyof typeof CITY;
export const isCity = (kind: string): kind is CityKind => kind in CITY;
/** Une forme de ville renouvelée, bâtie à la façon d'un pays. */
export const cityShape = (t: Tradition, kind: CityKind): Shape => within(t, CITY[kind]);
/** Où brûle le feu d'un atelier renouvelé (x, hauteur, z, taille), et d'où sort sa fumée. */
export const FIRES: Partial<Record<CityKind, { fire?: [number, number, number, number]; flue: [number, number, number] }>> = {
  forgeActif: { fire: [0.34, 0.12, 0.06, 0.16], flue: [0.34, 1.24, -0.2] },
  fonderieActif: { fire: [0.18, 1.0, -0.16, 0.14], flue: [0.18, 1.06, -0.16] },
  potierActif: { fire: [0.3, 0.1, 0.2, 0.12], flue: [0.3, 0.8, -0.14] },
  brasserieActif: { fire: [0.38, 0.02, 0.04, 0.1], flue: [0.38, 0.6, -0.18] },
};
