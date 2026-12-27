import type { Tradition } from '../society/culture';
import type { MonumentForm } from '../society/monuments';
import { hash } from '../core/hash';
import { Mat, Tint } from './materials';
import { MODERN_HEARTS, MODERN_HOMES, isModern, modernShape, type ModernHeart, type ModernHome } from './modern-shapes';
import { MONUMENTS } from './monument-shapes';
import { POST_FORMS, isPost, postShape, type PostForm } from './post-shapes';
import { LATER_TRADES, isLaterShape, laterShape, type LaterTrade } from './later-shapes';
import { LATER_IDS } from '../modern/later';
import { EDIFICE_IDS } from '../modern/ids';
import { SUBURB } from './suburb-shapes';
import { cityShape, isCity, type CityKind } from './city-shapes';
import { TOWN, TOWN_KINDS, type TownKind } from './town-shapes';
import { type Face, type V3, type Shape, B, C, D, G, O, P, R, S, T, W } from './shape';

/**
 * Les bâtiments de chaque tradition, décrits une seule fois sous forme de facettes texturées :
 * la vue en relief en fait des formes 3D (render3d/buildings3d.ts), la carte 2D des images (render/building-sprites.ts).
 *
 * Repère : x vers la droite, y vers le haut, z vers la porte. Une habitation a une largeur d'environ 1
 * (un adulte mesure environ 0,5), pied au sol en y = 0.
 */
/** Ce qu'on bâtit : abri d'un camp, maison d'un village, maison d'une cité, puis les bâtiments communs. */
type Core = 'camp' | 'village' | 'cite' | 'grenier' | 'temple' | 'palais' | 'rempart';
/** Puis ce qu'on bâtit hors les murs : la maison de chaque tradition, avec ce qu'il faut au métier de ses gens. */
export type Kind = Core | 'ferme' | 'chasse' | 'forge' | 'potier' | 'tannerie' | 'tissage' | 'brasserie' | 'armurerie' | 'fonderie' | 'moulin' | 'marteaux' | 'mysteres' | 'vigne' | 'cuve' | TownKind | PostForm | LaterTrade | ModernHome | ModernHeart | MonumentForm | CityKind;
/** Les formes que chaque tradition décline (celles des villes renouvelées, dans city-shapes.ts, n'y sont pas encore). */
export const KINDS: Kind[] = ['camp', 'village', 'cite', 'grenier', 'temple', 'palais', 'rempart', 'ferme', 'chasse', 'forge', 'potier', 'tannerie', 'tissage', 'brasserie', 'armurerie', 'fonderie', 'moulin', 'marteaux', 'mysteres', 'vigne', 'cuve', ...TOWN_KINDS, ...POST_FORMS, ...MODERN_HOMES, ...MODERN_HEARTS, ...EDIFICE_IDS, ...LATER_TRADES, ...LATER_IDS];

/** Des cornes ou des perches croisées au bout d'un faîte. */
const horns = (s: Shape, x: number, y: number, z: number, size: number, tint = B) =>
  s.pole([x - size * 0.35, y - size * 0.35, z], [x + size * 0.45, y + size * 0.6, z], size * 0.07, tint).pole([x + size * 0.35, y - size * 0.35, z], [x - size * 0.45, y + size * 0.6, z], size * 0.07, tint);

/** Créneaux le long d'un mur droit tourné vers z. */
const crenels = (s: Shape, x0: number, x1: number, y: number, z: number, n: number, size: number, d: number, tint: Tint, mat: Mat) => {
  for (let k = 0; k < n; k++) s.box(x0 + ((k + 0.5) / n) * (x1 - x0), y, z, ((x1 - x0) / n) * 0.55, size, d, tint, mat);
  return s;
};

type Set = Record<Core, () => Shape>;

// --- Maisons rondes : terre et chaume, toits en cône (savanes, forêts claires) ---
const roundHouse = (r: number, wall: number, roof: number, band = true) => {
  const s = S().drum(0, 0, 0, r, wall, 14, W, Mat.Daub);
  if (band) s.ringBand(0, wall * 0.32, 0, r + 0.006, wall * 0.42, 14);
  s.door(0, 0, r - 0.015, 0.22, Math.min(0.46, wall * 0.92));
  return s.cone(0, wall - 0.02, 0, r * 1.26, roof, 14, R, Mat.Thatch).pole([0, wall + roof - 0.06, 0], [0, wall + roof + 0.12, 0], 0.02, T);
};
const ronde: Set = {
  camp: () => S().lathe(0, 0, 0, [[0.5, 0], [0.48, 0.24], [0.38, 0.5], [0.2, 0.68], [0, 0.76]], 12, R, Mat.Thatch).lathe(0, 0, 0, [[0.5, 0.22], [0.485, 0.27]], 12, B, Mat.Sticks).dome(0, 0, 0.4, 0.2, 0.42, 8, R, Mat.Thatch, 3).box(0, 0, 0.56, 0.2, 0.32, 0.05, D, Mat.Plain),
  village: () => roundHouse(0.43, 0.6, 0.6),
  cite: () => {
    const s = roundHouse(0.4, 0.92, 0.56).move(-0.08, 0, -0.06);
    s.add(roundHouse(0.21, 0.54, 0.32, false).move(0.38, 0, 0.16));
    s.box(0.18, 0, 0.36, 0.3, 0.26, 0.05, W, Mat.Daub);
    for (const a of [-0.9, -0.3, 0.9]) s.pole([-0.08 + Math.sin(a) * 0.38, 0.72, -0.06 + Math.cos(a) * 0.38], [-0.08 + Math.sin(a) * 0.5, 0.72, -0.06 + Math.cos(a) * 0.52], 0.018);
    return s;
  },
  grenier: () => {
    const silo = (h: number) => {
      const s = S();
      for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) s.box(x, 0, z, 0.09, 0.14, 0.09, P, Mat.Stone);
      s.lathe(0, 0.12, 0, [[0.2, 0], [0.3, h * 0.35], [0.29, h * 0.7], [0.2, h]], 12, W, Mat.Daub).ringBand(0, 0.12 + h * 0.4, 0, 0.306, h * 0.24, 12);
      return s.cone(0, 0.1 + h, 0, 0.38, 0.34, 12, R, Mat.Thatch).box(0, 0.12 + h * 0.72, 0.24, 0.12, 0.12, 0.06, D, Mat.Plain);
    };
    return silo(0.62).move(-0.24, 0, 0.02).add(silo(0.5).move(0.34, 0, -0.12, 0.92)).ladder([-0.24, 0, 0.62], [-0.24, 0.68, 0.32]);
  },
  temple: () => {
    const s = S().drum(0, 0, 0, 0.66, 0.08, 18, P, Mat.Stone).drum(0, 0.08, 0, 0.42, 0.5, 16, W, Mat.Daub).ringBand(0, 0.18, 0, 0.426, 0.26, 16).door(0, 0.08, 0.405, 0.2, 0.4, T);
    for (let k = 0; k < 10; k++) {
      const a = ((k + 0.5) / 10) * Math.PI * 2;
      s.pole([Math.sin(a) * 0.6, 0.08, Math.cos(a) * 0.6], [Math.sin(a) * 0.6, 0.5, Math.cos(a) * 0.6], 0.028, T);
    }
    s.lathe(0, 0.46, 0, [[0.7, 0], [0.74, 0.03], [0.34, 0.4]], 16, R, Mat.Thatch).lathe(0, 0.84, 0, [[0.3, 0], [0.3, 0.16]], 14, W, Mat.Motif0, true);
    s.cone(0, 0.98, 0, 0.48, 0.56, 16, R, Mat.Thatch).pole([0, 1.46, 0], [0, 1.72, 0], 0.022, O);
    return horns(s, 0, 1.62, 0, 0.22, O);
  },
  palais: () => {
    const s = roundHouse(0.34, 0.52, 0.62).move(0, 0, -0.02);
    s.add(roundHouse(0.22, 0.38, 0.4).move(-0.4, 0, 0.08)).add(roundHouse(0.22, 0.38, 0.4).move(0.4, 0, 0.08));
    for (const x of [-0.22, 0.22]) s.box(x, 0, 0.3, 0.2, 0.26, 0.05, W, Mat.Daub);
    return s.banner(-0.18, 0, 0.42, 0.72).banner(0.12, 0, 0.42, 0.72);
  },
  rempart: () => {
    const s = S().frustum(0, 0, 0, 1.06, 0.56, 0.36, 1.06, 0.2, W, Mat.Daub).frustum(0, 0.56, 0, 1.06, 0.07, 0.2, 1.06, 0.06, W, Mat.Daub);
    for (const [x, y] of [[-0.35, 0.42], [0, 0.42], [0.35, 0.42], [-0.18, 0.24], [0.18, 0.24]]) s.pole([x, y, -0.24], [x, y, 0.24], 0.02);
    return s;
  },
};

// --- Longues maisons : charpentes de bois, torchis et grands toits pentus (forêts tempérées) ---
const timbers = (s: Shape, w: number, d: number, y: number, h: number, tint = B) => {
  for (const x of [-1, 1]) for (const z of [-1, 0, 1]) s.pole([(x * w) / 2, y, (z * d) / 2], [(x * w) / 2, y + h, (z * d) / 2], 0.032, tint);
  for (const z of [-1, 1]) {
    s.pole([-w / 2, y + h * 0.96, (z * d) / 2], [w / 2, y + h * 0.96, (z * d) / 2], 0.028, tint);
    s.pole([-w / 2 + 0.02, y, (z * d) / 2], [-0.13, y + h, (z * d) / 2], 0.02, tint).pole([w / 2 - 0.02, y, (z * d) / 2], [0.13, y + h, (z * d) / 2], 0.02, tint);
  }
  for (const x of [-1, 1]) s.pole([(x * w) / 2, y + h * 0.5, -d / 2], [(x * w) / 2, y + h * 0.5, d / 2], 0.022, tint);
  return s;
};
const longue: Set = {
  camp: () => {
    const s = S().gable(0, 0.05, 0, 0.86, 1.0, 0.66, R, Mat.Sticks, { end: null, thick: 0.05 });
    s.poly([[-0.36, 0, -0.42], [0.36, 0, -0.42], [0, 0.62, -0.42]], [0, 0.2, 0], B, Mat.Sticks).poly([[-0.34, 0, 0.36], [0.34, 0, 0.36], [0, 0.58, 0.36]], [0, 0.2, 0], D, Mat.Plain);
    s.pole([0, 0.71, -0.58], [0, 0.71, 0.6], 0.024);
    return horns(horns(s, 0, 0.72, 0.49, 0.26), 0, 0.72, -0.49, 0.26);
  },
  village: () => {
    const s = timbers(S().box(0, 0, 0, 0.8, 0.56, 1.14, W, Mat.Daub), 0.8, 1.14, 0, 0.56);
    s.door(0, 0, 0.565, 0.22, 0.46, T).gable(0, 0.54, 0, 1.0, 1.3, 0.6, R, Mat.Thatch, { end: [W, Mat.Motif0], endInset: 0.1 });
    return horns(s, 0, 1.14, 0.63, 0.24);
  },
  cite: () => {
    const s = S().box(0, 0, 0, 0.76, 0.4, 1.08, P, Mat.Stone).door(0, 0, 0.535, 0.22, 0.38, B);
    timbers(s.box(0, 0.4, 0, 0.84, 0.42, 1.16, W, Mat.Daub), 0.84, 1.16, 0.4, 0.42);
    for (const x of [-0.24, 0.24]) s.door(x, 0.5, 0.578, 0.12, 0.18, T);
    s.gable(0, 0.8, 0, 1.0, 1.32, 0.62, R, Mat.Thatch, { end: [W, Mat.Motif0], endInset: 0.1 }).box(0.2, 1.0, -0.3, 0.12, 0.5, 0.12, P, Mat.Stone);
    return horns(s, 0, 1.42, 0.64, 0.2);
  },
  grenier: () => {
    const s = S();
    for (const x of [-0.34, 0.34]) for (const z of [-0.3, 0.3]) s.pole([x, 0, z], [x, 0.32, z], 0.045).box(x, 0.28, z, 0.2, 0.05, 0.2, P, Mat.Plain);
    s.box(0, 0.33, 0, 0.88, 0.05, 0.8, B, Mat.Planks).box(0, 0.38, 0, 0.78, 0.42, 0.7, B, Mat.Planks).door(0, 0.38, 0.35, 0.18, 0.3, T);
    return s.gable(0, 0.78, 0, 1.06, 1.0, 0.52, R, Mat.Thatch, { end: [B, Mat.Planks], endInset: 0.12 }).ladder([0, 0, 0.72], [0, 0.4, 0.42], 0.16);
  },
  temple: () => {
    const s = S().box(0, 0, 0, 1.0, 0.1, 1.24, P, Mat.Stone);
    for (const x of [-0.42, 0.42]) for (const z of [-0.52, -0.18, 0.18, 0.52]) s.pole([x, 0.1, z], [x, 0.44, z], 0.035, T);
    s.box(0, 0.1, 0, 0.62, 0.36, 0.86, B, Mat.Planks).door(0, 0.1, 0.43, 0.2, 0.32, T);
    // Trois toits l'un au-dessus de l'autre.
    for (const side of [-1, 1]) s.poly([[side * 0.6, 0.38, -0.68], [side * 0.6, 0.38, 0.68], [side * 0.26, 0.72, 0.5], [side * 0.26, 0.72, -0.5]], [0, 0.2, 0], R, Mat.Thatch).poly([[-0.6, 0.38, side * 0.68], [0.6, 0.38, side * 0.68], [0.26, 0.72, side * 0.5], [-0.26, 0.72, side * 0.5]], [0, 0.2, 0], R, Mat.Thatch);
    s.box(0, 0.6, 0, 0.5, 0.34, 0.76, B, Mat.Planks).gable(0, 0.92, 0, 0.74, 1.0, 0.44, R, Mat.Thatch, { end: [W, Mat.Motif0], endInset: 0.08 });
    s.box(0, 1.24, 0, 0.18, 0.2, 0.18, B, Mat.Planks).frustum(0, 1.42, 0, 0.3, 0.42, 0.3, 0.01, 0.01, R, Mat.Thatch, null);
    return horns(horns(s, 0, 1.36, 0.5, 0.3, T), 0, 1.36, -0.5, 0.3, T);
  },
  palais: () => {
    const s = timbers(S().box(0, 0, 0, 0.5, 0.42, 1.16, W, Mat.Daub), 0.5, 1.16, 0, 0.42, T);
    s.gable(0, 0.4, 0, 0.82, 1.4, 0.56, R, Mat.Thatch, { end: [W, Mat.Motif0], endInset: 0.12 });
    horns(horns(s, 0, 0.98, 0.68, 0.24, T), 0, 0.98, -0.68, 0.24, T).turn();
    // Le porche, au milieu de la longue façade, avec ses boucliers peints.
    s.box(0, 0, 0.36, 0.34, 0.42, 0.3, W, Mat.Daub).door(0, 0, 0.51, 0.18, 0.36, T).gable(0, 0.42, 0.38, 0.52, 0.46, 0.34, R, Mat.Thatch, { end: [W, Mat.Motif0] });
    for (const x of [-0.44, -0.28, 0.28, 0.44]) s.box(x, 0.18, 0.265, 0.1, 0.12, 0.03, C, Mat.Plain);
    return s;
  },
  rempart: () => {
    const s = S();
    for (let k = 0; k < 8; k++) {
      const x = -0.46 + k * 0.132, h = 0.62 + 0.1 * hash(k, 9);
      s.lathe(x, 0, 0, [[0.068, 0], [0.066, h], [0, h + 0.13]], 6, B, Mat.Planks);
    }
    return s.box(0, 0.4, 0.07, 1.06, 0.06, 0.05, B, Mat.Plain).box(0, 0.16, 0.07, 1.06, 0.06, 0.05, B, Mat.Plain);
  },
};

// --- Terrasses : cubes de terre crue à toit plat, empilés (garrigues, déserts) ---
const adobe = (w: number, h: number, d: number, band = false) => {
  const s = S().box(0, 0, 0, w, h, d, W, Mat.Adobe, [W, Mat.Daub]);
  const c: V3 = [0, 0, 0], y = h - 0.02, e = 0.035;
  if (band) {
    s.band([-w / 2, h * 0.62, d / 2 + 0.004], [w / 2, h * 0.62, d / 2 + 0.004], h * 0.26, c);
    for (const x of [-1, 1]) s.band([(x * w) / 2 + x * 0.004, h * 0.62, -d / 2], [(x * w) / 2 + x * 0.004, h * 0.62, d / 2], h * 0.26, c);
  }
  // L'acrotère : un petit mur tout autour du toit.
  for (const z of [-1, 1]) s.box(0, y, z * (d / 2 - e), w + 0.02, 0.1, e * 2, W, Mat.Daub);
  for (const x of [-1, 1]) s.box(x * (w / 2 - e), y, 0, e * 2, 0.1, d - e * 4, W, Mat.Daub);
  return s;
};
const beams = (s: Shape, w: number, y: number, z: number, n: number) => {
  for (let k = 0; k < n; k++) s.pole([-w / 2 + ((k + 0.5) / n) * w, y, z - 0.04], [-w / 2 + ((k + 0.5) / n) * w, y, z + 0.09], 0.022);
  return s;
};
const terrasse: Set = {
  camp: () => {
    // Une tente basse de peaux sombres, tendue entre deux mâts.
    const s = S();
    const pts: [number, number][] = [[-0.55, 0], [-0.24, 0.42], [0, 0.34], [0.24, 0.42], [0.55, 0]];
    for (let k = 0; k < 4; k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
      s.poly([[x0, y0, 0.3], [x1, y1, 0.3], [x1, y1 * 0.9, -0.12], [x0, y0 * 0.9, -0.12]], [0, 0, 0], W, Mat.Hide).poly([[x0, y0 * 0.9, -0.12], [x1, y1 * 0.9, -0.12], [x1 * 0.9, 0, -0.46], [x0 * 0.9, 0, -0.46]], [0, 0, 0], W, Mat.Hide);
    }
    s.poly([[-0.5, 0, 0.24], [0.5, 0, 0.24], [0.24, 0.38, 0.24], [-0.24, 0.38, 0.24]], [0, 0, 0], D, Mat.Plain);
    s.band([-0.5, 0.0, 0.31], [-0.14, 0.0, 0.31], 0.16, [0, 0, 0]).band([0.14, 0.0, 0.31], [0.5, 0.0, 0.31], 0.16, [0, 0, 0]);
    for (const x of [-0.24, 0.24]) s.pole([x, 0, 0.31], [x, 0.54, 0.31], 0.02).pole([x, 0.42, 0.31], [x * 1.5, 0, 0.62], 0.008, O);
    return s;
  },
  village: () => {
    const s = beams(adobe(0.92, 0.56, 0.84, true), 0.86, 0.5, 0.42, 5).door(0, 0, 0.42, 0.2, 0.4, B).door(0.3, 0.18, 0.42, 0.1, 0.12, null);
    return s.ladder([-0.3, 0, 0.66], [-0.3, 0.76, 0.4], 0.13).box(0.24, 0.56, -0.2, 0.2, 0.06, 0.16, R, Mat.Thatch);
  },
  cite: () => {
    const s = beams(adobe(0.98, 0.54, 0.9), 0.9, 0.46, 0.45, 5).door(-0.2, 0, 0.45, 0.2, 0.4, T).door(0.26, 0.2, 0.45, 0.12, 0.14, B);
    s.add(beams(adobe(0.58, 0.46, 0.56, true), 0.5, 0.4, 0.28, 3).door(0.1, 0, 0.28, 0.16, 0.32, B).move(-0.18, 0.54, -0.14));
    s.ladder([0.3, 0.54, 0.24], [0.13, 1.1, -0.1], 0.12);
    // Un auvent de tissu sur la terrasse.
    s.poly([[0.12, 0.92, -0.38], [0.46, 0.86, -0.38], [0.46, 0.84, -0.06], [0.12, 0.92, -0.06]], [0.3, 0, -0.2], C, Mat.Felt);
    for (const [x, z] of [[0.45, -0.37], [0.45, -0.07]]) s.pole([x, 0.54, z], [x, 0.86, z], 0.014);
    return s;
  },
  grenier: () => {
    const hive = (h: number) => S().lathe(0, 0, 0, [[0.3, 0], [0.31, h * 0.3], [0.25, h * 0.68], [0.12, h * 0.93], [0, h]], 12, W, Mat.Daub).ringBand(0, h * 0.12, 0, 0.316, 0.16, 12).box(0, h * 0.42, 0.24, 0.13, 0.14, 0.12, D, Mat.Plain);
    return hive(0.92).move(-0.26, 0, 0.06).add(hive(0.78).move(0.32, 0, 0.1)).add(hive(1.04).move(0.06, 0, -0.32)).ladder([-0.26, 0, 0.6], [-0.26, 0.56, 0.3]);
  },
  temple: () => {
    // Trois terrasses et un escalier jusqu'à la chapelle.
    const s = S();
    let y = 0;
    for (const [w, h] of [[1.2, 0.3], [0.9, 0.28], [0.62, 0.26]]) {
      s.frustum(0, y, 0, w, h, w * 0.92, w - 0.07, w * 0.92 - 0.07, W, Mat.Adobe, [W, Mat.Daub]);
      const z = (w * 0.92) / 2 - 0.004;
      s.band([-w / 2 + 0.03, y + h * 0.36, z], [w / 2 - 0.03, y + h * 0.36, z], h * 0.5, [0, y, 0]);
      for (const x of [-1, 1]) s.band([x * (w / 2 - 0.002), y + h * 0.36, -z + 0.03], [x * (w / 2 - 0.002), y + h * 0.36, z - 0.03], h * 0.5, [0, y, 0]);
      y += h;
    }
    s.box(0, y, -0.04, 0.4, 0.3, 0.34, O, Mat.Daub).door(0, y, 0.13, 0.14, 0.22, T).box(0, y + 0.3, -0.04, 0.44, 0.06, 0.38, W, Mat.Daub).band([-0.2, y + 0.24, 0.134], [0.2, y + 0.24, 0.134], 0.07, [0, y, 0]);
    for (let k = 0; k < 9; k++) s.box(0, 0, 0.84 - k * 0.072, 0.24, (k + 1) * (y / 9.4), 0.075, O, Mat.Daub);
    return s.banner(-0.24, 0, 0.72, 0.66).banner(0.24, 0, 0.72, 0.66);
  },
  palais: () => {
    const s = adobe(1.0, 0.56, 0.62, true).door(0, 0, 0.31, 0.24, 0.44, T);
    for (const x of [-0.46, 0.46]) for (const z of [-0.26, 0.26]) crenels(s.frustum(x, 0, z, 0.26, 0.84, 0.26, 0.21, 0.21, W, Mat.Adobe), x - 0.12, x + 0.12, 0.84, z, 2, 0.08, 0.2, W, Mat.Daub);
    s.add(adobe(0.46, 0.34, 0.36).move(0, 0.56, -0.06)).door(0, 0.58, 0.12, 0.12, 0.22, B);
    return s.banner(-0.17, 0, 0.38, 0.7).banner(0.17, 0, 0.38, 0.7);
  },
  rempart: () => {
    const s = S().frustum(0, 0, 0, 1.06, 0.62, 0.36, 1.06, 0.26, W, Mat.Adobe, [W, Mat.Daub]);
    s.frustum(0, 0, 0.18, 0.2, 0.56, 0.16, 0.16, 0.06, W, Mat.Adobe);
    return crenels(s, -0.53, 0.53, 0.62, 0.08, 4, 0.13, 0.1, W, Mat.Daub);
  },
};

// --- Pilotis : planchers relevés, toits de palmes en selle (forêts chaudes, rivages) ---
const stilts = (s: Shape, w: number, d: number, h: number, nz = 3) => {
  for (const x of [-1, 0, 1]) for (let k = 0; k < nz; k++) s.pole([(x * w) / 2, 0, -d / 2 + (k / (nz - 1)) * d], [(x * w) / 2, h, -d / 2 + (k / (nz - 1)) * d], 0.03);
  return s.box(0, h, 0, w + 0.14, 0.05, d + 0.16, B, Mat.Planks);
};
const pilotis: Set = {
  camp: () => {
    const s = S().box(0, 0, 0, 0.8, 0.06, 0.6, B, Mat.Sticks);
    for (const x of [-0.42, 0.42]) s.pole([x, 0, 0.32], [x, 0.66, 0.32], 0.024).pole([x, 0, -0.34], [x, 0.26, -0.34], 0.024);
    const roof = (dy: number): V3[] => [[-0.54, 0.7 + dy, 0.46], [0.54, 0.7 + dy, 0.46], [0.54, 0.14 + dy, -0.48], [-0.54, 0.14 + dy, -0.48]];
    return s.poly(roof(0), [0, 0, 0], R, Mat.Leaf).poly([roof(-0.06)[0], roof(-0.06)[1], roof(0)[1], roof(0)[0]], [0, 0, 0], R, Mat.Leaf).pole([-0.56, 0.68, 0.33], [0.56, 0.68, 0.33], 0.02);
  },
  village: () => {
    const s = stilts(S(), 0.72, 0.82, 0.32).box(0, 0.37, -0.05, 0.72, 0.4, 0.74, W, Mat.Planks).door(0, 0.37, 0.32, 0.2, 0.36, T);
    s.gable(0, 0.76, 0, 0.96, 0.98, 0.5, R, Mat.Leaf, { lift: 0.2, flare: 0.26, end: [W, Mat.Motif0], endInset: 0.14 });
    return s.ladder([0, 0, 0.76], [0, 0.37, 0.49], 0.16);
  },
  cite: () => {
    const s = stilts(S(), 0.8, 0.94, 0.34).box(0, 0.39, -0.03, 0.78, 0.36, 0.84, W, Mat.Planks).door(0, 0.39, 0.39, 0.2, 0.3, T).door(-0.26, 0.47, 0.39, 0.1, 0.14, B).door(0.26, 0.47, 0.39, 0.1, 0.14, B);
    for (const side of [-1, 1]) s.poly([[side * 0.58, 0.64, -0.62], [side * 0.58, 0.64, 0.62], [side * 0.26, 0.92, 0.5], [side * 0.26, 0.92, -0.5]], [0, 0.4, 0], R, Mat.Leaf).poly([[-0.58, 0.64, side * 0.62], [0.58, 0.64, side * 0.62], [0.26, 0.92, side * 0.5], [-0.26, 0.92, side * 0.5]], [0, 0.4, 0], R, Mat.Leaf);
    s.gable(0, 0.92, 0, 0.7, 1.0, 0.5, R, Mat.Leaf, { lift: 0.18, flare: 0.24, end: [W, Mat.Motif0], endInset: 0.12 });
    return s.ladder([0, 0, 0.84], [0, 0.39, 0.54], 0.18);
  },
  grenier: () => {
    const s = stilts(S(), 0.52, 0.52, 0.36, 2).box(0, 0.41, 0, 0.56, 0.38, 0.56, W, Mat.Planks).door(0, 0.45, 0.28, 0.16, 0.24, T);
    s.gable(0, 0.76, 0, 0.94, 0.9, 0.58, R, Mat.Leaf, { lift: 0.14, flare: 0.2, end: [W, Mat.Motif0], endInset: 0.12 });
    for (const x of [-0.26, 0.26]) for (const z of [-0.26, 0.26]) s.lathe(x, 0.28, z, [[0.09, 0], [0.09, 0.03], [0, 0.03]], 8, P, Mat.Plain);
    return s.ladder([0, 0, 0.6], [0, 0.41, 0.36], 0.14);
  },
  temple: () => {
    const s = S().box(0, 0, 0, 1.08, 0.14, 1.08, P, Mat.Stone).box(0, 0.14, 0, 0.9, 0.1, 0.9, P, Mat.Stone);
    for (const x of [-0.36, 0, 0.36]) for (const z of [-0.36, 0.36]) s.pole([x, 0.24, z], [x, 0.6, z], 0.03, T);
    s.box(0, 0.24, -0.04, 0.5, 0.34, 0.5, B, Mat.Planks).door(0, 0.24, 0.21, 0.16, 0.28, T);
    // Des toits de palmes de plus en plus petits.
    let y = 0.56;
    for (const w of [1.12, 0.84, 0.58, 0.36]) {
      s.frustum(0, y, 0, w, 0.22, w, w * 0.5, w * 0.5, R, Mat.Leaf).box(0, y + 0.2, 0, w * 0.42, 0.12, w * 0.42, T, Mat.Planks);
      y += 0.27;
    }
    s.pole([0, y, 0], [0, y + 0.24, 0], 0.02, O);
    for (let k = 0; k < 4; k++) s.box(0, 0, 0.74 - k * 0.07, 0.28, 0.06 * (k + 1), 0.08, P, Mat.Stone);
    return s;
  },
  palais: () => {
    const s = stilts(S(), 0.5, 1.12, 0.26, 4).box(0, 0.31, 0, 0.5, 0.34, 1.02, W, Mat.Planks);
    s.band([0.254, 0.42, -0.5], [0.254, 0.42, 0.5], 0.2, [0, 0.4, 0]).band([-0.254, 0.42, -0.5], [-0.254, 0.42, 0.5], 0.2, [0, 0.4, 0]);
    s.gable(0, 0.62, 0, 0.86, 1.2, 0.56, R, Mat.Leaf, { lift: 0.34, flare: 0.3, end: [W, Mat.Motif0], endInset: 0.16 }).turn();
    s.door(0, 0.31, 0.25, 0.2, 0.3, T).ladder([0, 0, 0.62], [0, 0.31, 0.32], 0.2);
    return s.banner(-0.34, 0, 0.42, 0.66).banner(0.24, 0, 0.42, 0.66);
  },
  rempart: () => {
    const s = S();
    for (let k = 0; k < 11; k++) s.pole([-0.48 + k * 0.096, 0, 0], [-0.48 + k * 0.096 + 0.02 * (hash(k, 5) - 0.5), 0.6 + 0.14 * hash(k, 4), 0], 0.036, R, Mat.Sticks);
    return s.pole([-0.53, 0.44, 0.05], [0.53, 0.44, 0.05], 0.022).pole([-0.53, 0.18, 0.05], [0.53, 0.18, 0.05], 0.022).pole([-0.4, 0, 0.3], [-0.4, 0.5, 0.04], 0.022).pole([0.2, 0, 0.3], [0.2, 0.5, 0.04], 0.022);
  },
};

// --- Feutre : grandes tentes rondes des herbages ---
const yurt = (r: number, wall: number, top: number, sides = 16) => {
  const s = S().lathe(0, 0, 0, [[r, 0], [r, wall]], sides, W, Mat.Felt).ringBand(0, wall * 0.62, 0, r + 0.006, wall * 0.34, sides);
  s.lathe(0, wall, 0, [[r * 1.04, -0.02], [r * 1.02, 0.02], [r * 0.66, top * 0.62], [r * 0.24, top]], sides, R, Mat.Felt);
  s.lathe(0, wall + top, 0, [[r * 0.26, -0.03], [r * 0.24, 0.04], [0, 0.05]], 10, B, Mat.Plain);
  // Sangles qui tiennent le feutre.
  for (const a of [0.5, 1.6, 2.7, 3.6, 4.7, 5.8]) s.pole([Math.sin(a) * r * 1.03, wall + 0.015, Math.cos(a) * r * 1.03], [Math.sin(a) * r * 0.26, wall + top + 0.01, Math.cos(a) * r * 0.26], 0.012, T);
  return s.box(0, 0, r - 0.01, 0.28, Math.min(0.44, wall * 1.02), 0.06, T, Mat.Planks).box(0, 0, r + 0.012, 0.2, Math.min(0.38, wall * 0.9), 0.05, D, Mat.Plain);
};
const feutre: Set = {
  camp: () => {
    const s = S().lathe(0, 0, 0, [[0.46, 0], [0.05, 0.92]], 11, W, Mat.Hide).lathe(0, 0, 0, [[0.468, 0.02], [0.395, 0.18]], 11, W, Mat.Motif0, true);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + 0.3;
      s.pole([Math.sin(a) * 0.05, 0.9, Math.cos(a) * 0.05], [-Math.sin(a) * 0.1, 1.14, -Math.cos(a) * 0.1], 0.012);
    }
    return s.poly([[-0.12, 0, 0.47], [0.12, 0, 0.47], [0, 0.46, 0.28]], [0, 0, 0], D, Mat.Plain);
  },
  village: () => yurt(0.46, 0.4, 0.32),
  cite: () => {
    // En ville, la tente devient maison : murs de brique crue, coupole de terre et porche.
    const s = S().box(0, 0, -0.03, 0.88, 0.5, 0.82, W, Mat.Adobe, [W, Mat.Daub]).band([-0.44, 0.32, 0.386], [0.44, 0.32, 0.386], 0.16, [0, 0, 0]);
    for (const x of [-1, 1]) s.band([x * 0.444, 0.32, -0.44], [x * 0.444, 0.32, 0.38], 0.16, [0, 0, 0]);
    s.lathe(0, 0.5, -0.03, [[0.36, 0], [0.36, 0.08], [0.33, 0.2], [0.24, 0.34], [0.12, 0.42], [0, 0.44]], 16, R, Mat.Felt).ringBand(0, 0.5, -0.03, 0.366, 0.09, 16);
    s.box(0, 0, 0.42, 0.34, 0.5, 0.14, W, Mat.Daub).door(0, 0, 0.49, 0.18, 0.38, T);
    return s.pole([0, 0.92, -0.03], [0, 1.1, -0.03], 0.016, O);
  },
  grenier: () => {
    const bin = (h: number) => S().drum(0, 0, 0, 0.27, 0.1, 10, P, Mat.Stone).lathe(0, 0.1, 0, [[0.24, 0], [0.31, h * 0.5], [0.27, h]], 12, B, Mat.Sticks).cone(0, 0.1 + h, 0, 0.37, 0.3, 12, R, Mat.Hide).ringBand(0, 0.1 + h * 0.42, 0, 0.318, 0.16, 12);
    return bin(0.56).move(-0.26, 0, 0.04).add(bin(0.48).move(0.32, 0, -0.06)).ladder([-0.26, 0, 0.62], [-0.26, 0.6, 0.34]);
  },
  temple: () => {
    // Une grande tente ronde au milieu d'un cercle de pierres levées et de mâts à rubans.
    const s = S().drum(0, 0, 0, 0.66, 0.06, 20, P, Mat.Stone).add(yurt(0.44, 0.5, 0.4, 18).move(0, 0.06, 0));
    s.pole([0, 1.0, 0], [0, 1.36, 0], 0.024, O);
    for (let k = 0; k < 9; k++) {
      const a = 0.35 + (k / 8) * (Math.PI * 2 - 0.7);
      s.frustum(Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62, 0.13, 0.34 + 0.14 * hash(k, 3), 0.1, 0.07, 0.06, P, Mat.Stone);
    }
    return s.banner(-0.26, 0, 0.64, 0.86, 0.16, 0.42).banner(0.2, 0, 0.64, 0.86, 0.16, 0.42);
  },
  palais: () => {
    const s = S().box(0, 0, 0, 1.24, 0.1, 0.78, P, Mat.Adobe).add(yurt(0.36, 0.44, 0.34).move(0, 0.1, -0.02));
    s.add(yurt(0.23, 0.3, 0.22, 12).move(-0.42, 0.1, 0.1)).add(yurt(0.23, 0.3, 0.22, 12).move(0.42, 0.1, 0.1));
    return s.box(0, 0, 0.42, 0.3, 0.05, 0.12, P, Mat.Stone).banner(-0.17, 0.1, 0.34, 0.8).banner(0.17, 0.1, 0.34, 0.8);
  },
  rempart: () => {
    const s = S().frustum(0, 0, 0, 1.06, 0.34, 0.62, 1.06, 0.2, W, Mat.Daub);
    for (let k = 0; k < 7; k++) s.pole([-0.45 + k * 0.15, 0.3, 0], [-0.45 + k * 0.15, 0.66 + 0.08 * hash(k, 6), 0.02], 0.03);
    return s.pole([-0.53, 0.52, 0.04], [0.53, 0.52, 0.04], 0.018, T);
  },
};

// --- Tertres : pierre sèche, rondins et toits d'herbe (pays froids, montagnes) ---
const tertre: Set = {
  camp: () => {
    // Un dôme de peaux sur une charpente d'os et de défenses.
    const s = S().dome(0, 0, 0, 0.48, 0.62, 12, W, Mat.Hide, 4);
    for (const a of [0.7, 1.7, 2.7, 3.6, 4.6, 5.6]) {
      let q: V3 = [Math.sin(a) * 0.52, 0, Math.cos(a) * 0.52];
      for (let k = 1; k <= 4; k++) {
        const t = (k / 4) * 1.35, p: V3 = [Math.sin(a) * 0.52 * Math.cos(t), 0.66 * Math.sin(t), Math.cos(a) * 0.52 * Math.cos(t)];
        s.pole(q, p, 0.026 - k * 0.003, O);
        q = p;
      }
    }
    s.box(0, 0, 0.44, 0.24, 0.38, 0.08, D, Mat.Plain).pole([-0.16, 0, 0.5], [-0.05, 0.5, 0.46], 0.026, O).pole([0.16, 0, 0.5], [0.05, 0.5, 0.46], 0.026, O);
    for (let k = 0; k < 7; k++) s.frustum(Math.sin(1 + k * 0.7) * 0.52, 0, Math.cos(1 + k * 0.7) * 0.52, 0.13, 0.09, 0.12, 0.08, 0.07, P, Mat.Stone);
    return s;
  },
  village: () => {
    const s = S().box(0, 0, 0, 0.84, 0.38, 1.0, B, Mat.Logs).door(0, 0, 0.5, 0.22, 0.42, T);
    s.gable(0, 0.36, 0, 1.08, 1.18, 0.42, R, Mat.Turf, { end: [B, Mat.Logs], endInset: 0.12, thick: 0.09 }).box(0, 0.7, -0.2, 0.16, 0.12, 0.16, P, Mat.Stone);
    for (const x of [-1, 1]) s.frustum(x * 0.5, 0, 0, 0.2, 0.2, 1.0, 0.06, 0.94, R, Mat.Turf);
    return s;
  },
  cite: () => {
    const s = S().box(0, 0, 0, 0.84, 0.54, 1.06, P, Mat.Stone).door(0, 0, 0.53, 0.2, 0.4, T).door(-0.28, 0.24, 0.53, 0.1, 0.14, B).door(0.28, 0.24, 0.53, 0.1, 0.14, B);
    // Pignons en gradins, plus hauts que le toit d'herbe.
    for (const z of [-0.5, 0.5]) for (let k = 0; k < 4; k++) s.box(0, 0.54 + k * 0.13, z, 0.86 - k * 0.22, 0.13, 0.1, P, Mat.Stone);
    s.gable(0, 0.52, 0, 0.98, 0.9, 0.46, R, Mat.Turf, { end: null, thick: 0.07 }).box(0.16, 0.76, -0.2, 0.14, 0.32, 0.14, P, Mat.Stone);
    return s.box(0, 0.42, 0.56, 0.36, 0.05, 0.12, P, Mat.Plain).band([-0.28, 0.56, 0.553], [0.28, 0.56, 0.553], 0.13, [0, 0, 0]);
  },
  grenier: () => {
    const s = S();
    for (const x of [-0.3, 0.3]) for (const z of [-0.28, 0.28]) s.frustum(x, 0, z, 0.16, 0.24, 0.16, 0.09, 0.09, B, Mat.Planks);
    s.box(0, 0.24, 0, 0.8, 0.46, 0.74, B, Mat.Logs).door(0, 0.28, 0.37, 0.18, 0.28, T);
    return s.gable(0, 0.68, 0, 1.04, 0.96, 0.36, R, Mat.Turf, { end: [B, Mat.Logs], thick: 0.08, endInset: 0.12 }).ladder([0, 0, 0.7], [0, 0.3, 0.42], 0.16);
  },
  temple: () => {
    // Un tertre à couloir ceint de grandes dalles, précédé de pierres levées.
    const s = S().lathe(0, 0, -0.06, [[0.62, 0], [0.62, 0.22]], 18, P, Mat.Stone).lathe(0, 0.2, -0.06, [[0.66, 0], [0.6, 0.12], [0.44, 0.34], [0.22, 0.48], [0, 0.52]], 18, R, Mat.Turf);
    s.box(0, 0, 0.5, 0.42, 0.46, 0.34, P, Mat.Stone).box(0, 0.44, 0.52, 0.58, 0.1, 0.4, P, Mat.Plain).box(0, 0, 0.672, 0.2, 0.36, 0.02, D, Mat.Plain);
    s.band([-0.2, 0.36, 0.676], [0.2, 0.36, 0.676], 0.09, [0, 0, 0]);
    for (const [x, z, h] of [[-0.42, 0.74, 0.62], [0.42, 0.74, 0.58], [-0.62, 0.5, 0.48], [0.62, 0.5, 0.5]]) s.frustum(x, 0, z, 0.15, h, 0.1, 0.09, 0.06, P, Mat.Stone);
    return s.frustum(0, 0.68, -0.06, 0.18, 0.46, 0.12, 0.1, 0.07, P, Mat.Stone).box(0, 0.84, 0.0, 0.12, 0.12, 0.04, T, Mat.Plain);
  },
  palais: () => {
    const s = S().box(0, 0, 0, 0.56, 0.4, 1.2, B, Mat.Logs);
    s.gable(0, 0.38, 0, 0.88, 1.4, 0.44, R, Mat.Turf, { end: [B, Mat.Logs], thick: 0.09, endInset: 0.12 }).turn();
    s.box(0, 0, 0.36, 0.42, 0.44, 0.3, P, Mat.Stone).door(0, 0, 0.51, 0.2, 0.38, T).gable(0, 0.44, 0.38, 0.6, 0.44, 0.34, R, Mat.Turf, { end: [B, Mat.Logs], thick: 0.07 });
    for (const x of [-0.42, 0.42]) s.pole([x, 0, 0.42], [x, 0.74, 0.42], 0.045, T).box(x, 0.74, 0.42, 0.14, 0.12, 0.12, O, Mat.Plain);
    return s.box(-0.36, 0.7, 0, 0.14, 0.2, 0.14, P, Mat.Stone);
  },
  rempart: () => {
    const s = S().frustum(0, 0, 0, 1.06, 0.54, 0.42, 1.06, 0.26, P, Mat.Stone, [R, Mat.Turf]);
    for (let k = 0; k < 5; k++) s.frustum(-0.42 + k * 0.21, 0.54, 0.04, 0.17, 0.06 + 0.08 * hash(k, 8), 0.16, 0.11, 0.1, P, Mat.Stone);
    return s;
  },
};

const SETS: Record<Tradition, Set> = { ronde, longue, terrasse, pilotis, feutre, tertre };

// --- Hors les murs : la maison du pays, et le lieu de travail à côté ---
/** De quoi couvrir un appentis, selon le pays. */
const COVER: Record<Tradition, Mat> = { ronde: Mat.Thatch, longue: Mat.Thatch, terrasse: Mat.Sticks, pilotis: Mat.Leaf, feutre: Mat.Hide, tertre: Mat.Turf };

/** La maison, un peu plus petite et poussée sur la gauche pour laisser une cour. */
const homestead = (t: Tradition, scale = 0.86) => SETS[t].village().move(-0.36, 0, -0.16, scale);
/** Un abri ouvert : des poteaux, un toit en pente vers l'arrière. */
const lean = (s: Shape, t: Tradition, x: number, z: number, w: number, d: number, h: number) => {
  for (const i of [-1, 1]) s.pole([x + (i * w) / 2, 0, z + d / 2], [x + (i * w) / 2, h, z + d / 2], 0.028).pole([x + (i * w) / 2, 0, z - d / 2], [x + (i * w) / 2, h * 0.72, z - d / 2], 0.028);
  const roof = (dy: number): V3[] => [[x - w * 0.6, h + 0.03 + dy, z + d * 0.62], [x + w * 0.6, h + 0.03 + dy, z + d * 0.62], [x + w * 0.6, h * 0.68 + dy, z - d * 0.62], [x - w * 0.6, h * 0.68 + dy, z - d * 0.62]];
  const [a, b, c, e] = roof(0), [a2, b2, c2, e2] = roof(-0.05), low: V3 = [x, 0, z];
  return s.poly([a, b, c, e], low, R, COVER[t]).poly([a2, b2, b, a], low, R, COVER[t]).poly([b2, c2, c, b], low, R, COVER[t]).poly([e2, a2, a, e], low, R, COVER[t]);
};
/** Une palissade basse qui suit quelques points. */
const fence = (s: Shape, pts: [number, number][]) => {
  for (let k = 0; k < pts.length; k++) {
    const [x, z] = pts[k];
    s.pole([x, 0, z], [x, 0.22 + 0.05 * hash(k, 41), z], 0.022);
    if (k) for (const y of [0.09, 0.17]) s.pole([pts[k - 1][0], y, pts[k - 1][1]], [x, y, z], 0.013);
  }
  return s;
};
/** Une peau tendue sur un cadre, à sécher. */
const hide = (s: Shape, x: number, z: number, turn = 0.1) => {
  const dx = 0.17, y = 0.46;
  s.pole([x - dx, 0, z], [x - dx, y, z + turn], 0.018).pole([x + dx, 0, z], [x + dx, y, z + turn], 0.018).pole([x - dx - 0.03, y - 0.02, z + turn], [x + dx + 0.03, y - 0.02, z + turn], 0.016);
  return s.poly([[x - dx * 0.8, 0.09, z + turn * 0.3], [x + dx * 0.72, 0.07, z + turn * 0.3], [x + dx * 0.82, y - 0.04, z + turn], [x - dx * 0.76, y - 0.04, z + turn]], [x, 0.2, z - 1], O, Mat.Hide);
};
/** Où brûle le feu d'un atelier (x, hauteur, z), et sa taille : la vue en relief y met une flamme et de la fumée. */
export const HEARTHS: Partial<Record<Kind, [number, number, number, number]>> = { forge: [0.5, 0.3, -0.12, 0.16], potier: [0.5, 0.12, 0.27, 0.12], brasserie: [0.52, 0.06, 0.2, 0.1], fonderie: [0.42, 0.14, -0.06, 0.15] };

const OUTER: Record<Exclude<Kind, Core | TownKind | PostForm | ModernHome | ModernHeart | MonumentForm | LaterTrade | CityKind>, (t: Tradition) => Shape> = {
  // La meule de paille, l'appentis des bêtes et des outils, la clôture de la cour.
  ferme: (t) => {
    const s = lean(homestead(t), t, 0.5, -0.36, 0.5, 0.4, 0.42);
    s.lathe(0.62, 0, 0.3, [[0.17, 0], [0.22, 0.14], [0.17, 0.34], [0, 0.5]], 10, t === 'feutre' || t === 'terrasse' ? B : R, Mat.Thatch).pole([0.62, 0.4, 0.3], [0.62, 0.6, 0.3], 0.014);
    return fence(s, [[0.16, 0.62], [0.42, 0.66], [0.68, 0.62], [0.9, 0.46], [0.94, 0.18], [0.92, -0.1]]);
  },
  // Des peaux qui sèchent, un gibier suspendu, des bois de cerf sur un mât.
  chasse: (t) => {
    const s = hide(hide(homestead(t, 0.74), 0.42, 0.34), 0.72, -0.1, -0.1);
    s.pole([0.28, 0, -0.42], [0.34, 0.6, -0.42], 0.022).pole([0.82, 0, -0.46], [0.76, 0.6, -0.42], 0.022).pole([0.28, 0.56, -0.42], [0.82, 0.56, -0.42], 0.018);
    for (const x of [0.42, 0.54, 0.66]) s.box(x, 0.28, -0.42, 0.07, 0.26, 0.05, R, Mat.Hide);
    return horns(s.pole([0.12, 0, 0.5], [0.12, 0.62, 0.5], 0.02), 0.12, 0.62, 0.5, 0.18, O);
  },
  // Un foyer de pierre sous un abri ouvert, l'enclume sur son billot, le tas de charbon de bois.
  forge: (t) => {
    const s = lean(homestead(t, 0.72), t, 0.5, -0.1, 0.74, 0.6, 0.6);
    s.box(0.5, 0, -0.2, 0.4, 0.26, 0.3, P, Mat.Stone).box(0.5, 0.26, -0.12, 0.2, 0.02, 0.14, D, Mat.Plain).frustum(0.5, 0.26, -0.32, 0.26, 0.72, 0.16, 0.14, 0.12, P, Mat.Stone);
    s.drum(0.4, 0, 0.34, 0.08, 0.17, 8, B, Mat.Plain).box(0.4, 0.17, 0.34, 0.2, 0.07, 0.09, D, Mat.Plain).drum(0.72, 0, 0.3, 0.08, 0.16, 9, B, Mat.Planks);
    return s.lathe(0.94, 0, 0.02, [[0.17, 0], [0.1, 0.12], [0, 0.17]], 8, D, Mat.Plain);
  },
  // Le four en dôme, sa bouche noircie, et les pots qui sèchent.
  potier: (t) => {
    const s = homestead(t, 0.74).lathe(0.5, 0, -0.04, [[0.3, 0], [0.31, 0.16], [0.25, 0.36], [0.12, 0.5], [0.09, 0.6]], 12, W, Mat.Daub).box(0.5, 0, 0.26, 0.24, 0.24, 0.1, P, Mat.Stone).box(0.5, 0, 0.3, 0.14, 0.17, 0.05, D, Mat.Plain);
    for (const [x, z, k] of [[0.1, 0.5, 1], [0.26, 0.58, 0.8], [0.42, 0.62, 1.1], [0.62, 0.6, 0.85], [0.8, 0.5, 1]]) s.lathe(x, 0, z, [[0.035 * k, 0], [0.065 * k, 0.07 * k], [0.03 * k, 0.13 * k], [0.042 * k, 0.15 * k]], 8, T, Mat.Plain);
    return s;
  },
  // La maison au bord de l'eau, sur un soubassement de pierre ; à droite, l'essieu de la roue (dessinée à part, car elle tourne), et des sacs devant la porte.
  moulin: (t) => {
    const s = SETS[t].village().move(-0.08, 0.1, 0, 0.84).add(S().box(-0.08, 0, 0, 0.92, 0.12, 1.0, P, Mat.Stone));
    s.box(0.41, 0, 0, 0.1, 0.3, 0.3, P, Mat.Stone);
    for (const z of [-0.42, 0.42]) s.pole([0.4, 0, z], [0.84, 0, z], 0.035).pole([0.8, 0, z], [0.8, 0.26, z], 0.03);
    s.pole([0.8, 0.26, -0.46], [0.8, 0.26, 0.46], 0.026);
    for (const [x, z, h] of [[-0.42, 0.62, 0.16], [-0.27, 0.66, 0.14], [-0.35, 0.76, 0.15]]) s.lathe(x, 0, z, [[0.07, 0], [0.085, h * 0.5], [0.035, h], [0, h]], 7, O, Mat.Plain);
    return s;
  },
  // Le même moulin, plus grand : un étage de plus, et un hangar où l'arbre de la roue soulève de gros marteaux.
  marteaux: (t) => {
    const s = OUTER.moulin(t).move(0, 0, 0).add(SETS[t].cite().move(-0.08, 0.34, 0, 0.84)).add(S().box(-0.08, 0.1, 0, 0.84, 0.28, 0.94, P, Mat.Stone));
    s.add(lean(S(), t, -0.86, 0.1, 0.56, 0.9, 0.5));
    for (const z of [-0.18, 0.08, 0.34]) s.pole([-1.06, 0.2, z], [-0.7, z ? 0.34 : 0.24, z], 0.026).box(-1.04, 0.1, z, 0.12, 0.16, 0.11, D, Mat.Plain).box(-1.04, 0, z, 0.17, 0.09, 0.17, P, Mat.Stone);
    return s.pole([-0.62, 0.28, -0.3], [-0.62, 0.28, 0.5], 0.05);
  },
  // Des rangs de vigne sur leurs piquets ; en treille haute là où l'on bâtit léger. Une cabane pour les outils.
  vigne: (t) => {
    const s = S(), high = t === 'pilotis' || t === 'feutre' || t === 'terrasse', h = high ? 0.3 : 0.19;
    for (let r = 0; r < 6; r++) {
      const z = -0.75 + r * 0.3, w = 0.95 - 0.09 * Math.abs(r - 2.5);
      for (let k = 0; k < 9; k++) {
        const x = (-1 + k * 0.25) * w, j = hash(r * 9 + k, 17);
        if (r === 5 && x > 0.35) continue;
        s.pole([x, 0, z], [x, h + 0.05, z], 0.01);
        s.dome(x + 0.03 * (j - 0.5), high ? h - 0.04 : 0.05, z, 0.075 + 0.03 * j, high ? 0.1 : 0.14 + 0.04 * j, 6, G, Mat.Plain, 2);
        if (j > 0.4) s.box(x + 0.05, high ? h - 0.07 : 0.07, z + 0.075, 0.026, 0.05, 0.026, D, Mat.Plain);
      }
      s.pole([-w, h, z], [r === 5 ? 0.3 : w, h, z], 0.006);
    }
    return s.add(SETS[t].camp().move(1.25, 0, 1.35, 0.5));
  },
  // La cuve où l'on foule : des douelles, un cercle clair, du raisin noir, une échelle.
  cuve: (t) => {
    const s = t === 'terrasse' || t === 'ronde' || t === 'feutre' ? S().box(0, 0, 0, 1.2, 0.34, 0.9, W, Mat.Adobe).box(0, 0.34, 0, 1.0, 0.012, 0.7, D, Mat.Plain) : S().lathe(0, 0, 0, [[0.5, 0], [0.58, 0.36], [0.54, 0.36], [0.52, 0.3]], 16, B, t === 'tertre' ? Mat.Logs : Mat.Planks).drum(0, 0.28, 0, 0.53, 0.03, 16, D, Mat.Plain).lathe(0, 0.1, 0, [[0.535, 0], [0.545, 0.03]], 16, O, Mat.Plain);
    for (const [x, z] of [[-0.2, 0.1], [0.1, -0.15], [0.24, 0.16]]) s.dome(x, 0.3, z, 0.07, 0.07, 6, G, Mat.Plain, 2);
    for (const [x, z] of [[0.86, 0.2], [-0.84, 0.34], [0.8, 0.52]]) s.lathe(x, 0, z, [[0.09, 0], [0.13, 0.15], [0, 0.16]], 8, B, t === 'pilotis' ? Mat.Leaf : Mat.Sticks).dome(x, 0.14, z, 0.11, 0.06, 7, D, Mat.Plain, 2);
    // Un abri du pays, pour ceux qui attendent leur tour.
    return s.ladder([0, 0, 0.86], [0, 0.36, 0.5], 0.18).add(SETS[t].camp().move(-1.35, 0, -0.5, 0.6));
  },
  // Deux chariots des guildes : le ciel peint d'étoiles sur l'un, la gueule de l'enfer sur l'autre.
  mysteres: (t) => {
    const s = S();
    for (const [x, tint] of [[-0.62, T], [0.62, R]] as const) {
      s.box(x, 0.24, 0, 0.92, 0.05, 0.6, B, Mat.Planks);
      for (const e of [-1, 1]) for (const z of [-0.33, 0.33]) s.poly(Array.from({ length: 10 }, (_, k) => [x + e * 0.29 + 0.14 * Math.cos(k * 0.628), 0.14 + 0.14 * Math.sin(k * 0.628), z] as [number, number, number]), [x, 0.14, 0], B, Mat.Planks);
      for (const e of [-1, 1]) for (const z of [-0.26, 0.26]) s.pole([x + e * 0.42, 0.29, z], [x + e * 0.42, 0.92, z], 0.02);
      s.box(x, 0.29, -0.27, 0.84, 0.56, 0.02, tint, Mat.Felt).box(x, 0.12, 0.35, 0.92, 0.13, 0.015, tint, Mat.Motif0);
      // Le ciel de toile a la forme des toits d'ici.
      if (t === 'ronde') s.cone(x, 0.92, 0, 0.5, 0.34, 12, tint, Mat.Thatch);
      else if (t === 'longue') s.gable(x, 0.92, 0, 0.94, 0.7, 0.3, tint, Mat.Felt);
      else if (t === 'terrasse') s.box(x, 0.9, 0, 0.98, 0.04, 0.7, tint, Mat.Felt).box(x, 0.94, 0.33, 0.98, 0.1, 0.03, O, Mat.Motif0);
      else if (t === 'pilotis') s.frustum(x, 0.9, 0, 1.06, 0.13, 0.8, 0.6, 0.4, tint, Mat.Leaf).frustum(x, 1.06, 0, 0.7, 0.16, 0.5, 0.3, 0.05, tint, Mat.Leaf);
      else if (t === 'feutre') s.frustum(x, 0.92, 0, 0.96, 0.06, 0.68, 0.7, 0.56, tint, Mat.Felt).dome(x, 0.98, 0, 0.3, 0.2, 12, tint, Mat.Felt);
      else s.frustum(x, 0.92, 0, 1.0, 0.24, 0.7, 0.2, 0.1, tint, Mat.Planks);
      for (const e of [-1, 1]) s.pole([x + e * 0.42, 0.92, 0.26], [x + e * 0.42, 1.24, 0.26], 0.012).poly([[x + e * 0.42, 1.22, 0.26], [x + e * 0.42 + 0.17, 1.17, 0.26], [x + e * 0.42, 1.1, 0.26]], [x, 1.1, -1], O, Mat.Plain);
    }
    for (let k = 0; k < 7; k++) s.box(-0.95 + k * 0.11, 0.48 + 0.26 * hash(k, 91), -0.25, 0.035, 0.035, 0.015, O, Mat.Plain);
    // La gueule : deux yeux, des dents, et du noir au fond.
    s.box(0.62, 0.29, -0.25, 0.48, 0.32, 0.02, D, Mat.Plain);
    for (let k = 0; k < 5; k++) s.frustum(0.44 + k * 0.09, 0.51, -0.235, 0.02, 0.1, 0.02, 0.07, 0.02, O, Mat.Plain);
    return s.dome(0.48, 0.68, -0.25, 0.05, 0.05, 7, O, Mat.Plain, 2).dome(0.76, 0.68, -0.25, 0.05, 0.05, 7, O, Mat.Plain, 2);
  },
  // Des cuves de pierre pour tremper les peaux, d'autres peaux sur leurs cadres.
  tannerie: (t) => {
    const s = homestead(t, 0.72);
    for (const [x, z, r] of [[0.32, 0.36, 0.14], [0.64, 0.42, 0.13], [0.5, 0.1, 0.13]]) s.drum(x, 0, z, r, 0.12, 10, P, Mat.Stone).lathe(x, 0.122, z, [[r * 0.76, 0], [0, 0.002]], 10, D, Mat.Plain);
    return hide(hide(hide(s, 0.3, -0.36), 0.7, -0.4), 0.9, 0.06, -0.1);
  },
  // Le métier sous l'auvent, son drap à moitié fait, et les pièces teintes qui sèchent sur des perches.
  tissage: (t) => {
    const s = lean(homestead(t, 0.8), t, 0.5, -0.16, 0.7, 0.56, 0.62);
    for (const x of [0.28, 0.72]) for (const z of [-0.3, 0.02]) s.pole([x, 0, z], [x, 0.36, z], 0.022);
    s.pole([0.26, 0.2, 0.02], [0.74, 0.2, 0.02], 0.034).pole([0.26, 0.2, -0.3], [0.74, 0.2, -0.3], 0.034).pole([0.26, 0.36, -0.14], [0.74, 0.36, -0.14], 0.018).box(0.5, 0.2, -0.14, 0.38, 0.015, 0.3, W, Mat.Plain).box(0.5, 0, 0.14, 0.4, 0.13, 0.1, B, Mat.Planks);
    s.pole([0.12, 0, 0.56], [0.12, 0.5, 0.56], 0.02).pole([0.98, 0, 0.4], [0.98, 0.5, 0.4], 0.02).pole([0.1, 0.48, 0.565], [1, 0.48, 0.395], 0.013);
    [T, O, W].forEach((tint, k) => {
      const a = 0.17 + k * 0.27, b = a + 0.21, z = (x: number) => 0.56 - ((x - 0.12) / 0.86) * 0.16, low = 0.13 + 0.05 * hash(k, 77);
      s.poly([[a, low, z(a) + 0.02], [b, low + 0.02, z(b) + 0.02], [b, 0.485, z(b)], [a, 0.485, z(a)]], [a, 0.2, -1], tint, Mat.Plain);
    });
    return s;
  },
  // La grande cuve sur son foyer, la cheminée, et les tonneaux qui attendent la charrette.
  brasserie: (t) => {
    const s = lean(homestead(t, 0.84), t, 0.52, -0.06, 0.66, 0.6, 0.72);
    s.drum(0.52, 0, 0, 0.23, 0.16, 12, P, Mat.Stone).box(0.52, 0, 0.21, 0.14, 0.12, 0.05, D, Mat.Plain).lathe(0.52, 0.16, 0, [[0.2, 0], [0.24, 0.1], [0.22, 0.2], [0.17, 0.2]], 14, B, Mat.Plain).lathe(0.52, 0.33, 0, [[0.17, 0], [0, 0.004]], 14, W, Mat.Plain);
    s.frustum(0.84, 0, -0.3, 0.2, 0.96, 0.2, 0.13, 0.13, P, Mat.Stone);
    for (const [x, z, h, k] of [[0.1, 0.52, 0, 1], [0.27, 0.6, 0, 1.08], [0.19, 0.55, 0.21, 0.9], [0.92, 0.36, 0, 1.1]]) s.lathe(x, h, z, [[0.07 * k, 0], [0.09 * k, 0.1 * k], [0.07 * k, 0.2 * k], [0, 0.2 * k]], 10, B, Mat.Planks);
    return s;
  },
  // L'enclume, la cotte de mailles sur sa croisée de bois, les boucliers et les épieux contre le mur.
  armurerie: (t) => {
    const s = lean(homestead(t, 0.82), t, 0.52, -0.16, 0.74, 0.56, 0.62);
    s.drum(0.36, 0, 0, 0.075, 0.16, 8, B, Mat.Plain).box(0.36, 0.16, 0, 0.19, 0.07, 0.09, D, Mat.Plain).box(0.62, 0, -0.3, 0.42, 0.22, 0.14, B, Mat.Planks);
    s.pole([0.66, 0, 0.42], [0.66, 0.52, 0.42], 0.02).lathe(0.66, 0.2, 0.42, [[0.12, 0], [0.09, 0.14], [0.115, 0.24], [0.045, 0.29], [0, 0.29]], 10, P, Mat.Plain).lathe(0.66, 0.49, 0.42, [[0.055, 0], [0.05, 0.05], [0, 0.1]], 9, D, Mat.Plain);
    for (const [x, z, tint] of [[0.2, 0.5, T], [0.4, 0.55, R]] as const) s.pole([x, 0, z], [x, 0.3, z - 0.06], 0.016).box(x, 0.08, z + 0.01, 0.15, 0.2, 0.025, tint, Mat.Planks);
    for (let k = 0; k < 4; k++) s.pole([0.82 + k * 0.05, 0, 0.16 - k * 0.03], [0.87 + k * 0.045, 0.66 + 0.05 * hash(k, 78), -0.1], 0.011);
    return s;
  },
  // Le four haut comme une maison, la cloche pendue à sa chèvre au-dessus de la fosse, et un canon qui refroidit.
  fonderie: (t) => {
    const s = homestead(t, 0.74).lathe(0.42, 0, -0.3, [[0.28, 0], [0.27, 0.3], [0.17, 0.66], [0.13, 1.02], [0.1, 1.02]], 12, P, Mat.Stone).box(0.42, 0, -0.04, 0.22, 0.26, 0.08, D, Mat.Plain);
    s.drum(0.74, 0, 0.3, 0.23, 0.05, 14, P, Mat.Stone).lathe(0.74, 0.052, 0.3, [[0.18, 0], [0, 0.002]], 14, D, Mat.Plain);
    for (const [x, z] of [[0.52, 0.12], [0.98, 0.14], [0.76, 0.6]]) s.pole([x, 0, z], [0.74, 0.76, 0.3], 0.022);
    s.pole([0.74, 0.5, 0.3], [0.74, 0.74, 0.3], 0.01).lathe(0.74, 0.24, 0.3, [[0.14, 0], [0.1, 0.08], [0.075, 0.2], [0.04, 0.26], [0, 0.27]], 12, R, Mat.Plain);
    return s.pole([0.12, 0.08, 0.66], [0.44, 0.1, 0.56], 0.05, D).pole([0.16, 0, 0.6], [0.2, 0.05, 0.7], 0.03).pole([0.36, 0, 0.52], [0.4, 0.05, 0.62], 0.03);
  },
};

/** Ce qu'il y a sur un toit avant que l'on sache cuire des tuiles. */
const STRAW: ReadonlySet<Mat> = new Set([Mat.Thatch, Mat.Leaf, Mat.Turf, Mat.Sticks, Mat.Hide, Mat.Planks]);
/** Le même bâtiment, entretenu : des tuiles à la place de la paille, des planches à la place des branches. */
const retiled = (faces: Face[]): Face[] => faces.map((f) => ((f.tint === R && STRAW.has(f.mat)) || f.mat === Mat.Leaf || f.mat === Mat.Thatch ? { ...f, mat: Mat.Tiles } : f.mat === Mat.Sticks ? { ...f, mat: Mat.Planks } : f));

const cache = new Map<string, Face[]>();
/** Les facettes d'un bâtiment (calculées une seule fois) ; `tiled` : avec un toit de tuiles. */
export function building(tradition: Tradition, kind: Kind, tiled = false): Face[] {
  const key = `${tradition}/${kind}${tiled ? '/tuiles' : ''}`;
  let f = cache.get(key);
  if (!f) cache.set(key, (f = tiled ? retiled(building(tradition, kind)) : (isModern(kind) ? modernShape(tradition, kind) : isLaterShape(kind) ? laterShape(tradition, kind) : isPost(kind) ? postShape(tradition, kind) : isCity(kind) ? cityShape(tradition, kind) : kind in SUBURB ? SUBURB[kind]() : kind in TOWN ? TOWN[kind as TownKind](tradition) : kind in MONUMENTS ? MONUMENTS[kind as MonumentForm]!() : kind in OUTER ? OUTER[kind as keyof typeof OUTER](tradition) : SETS[tradition][kind as Core]()).faces));
  return f;
}

/** Le bâtiment qui sert d'habitation à une tribu : abri de camp, maison de village, maison de cité. */
export const dwelling = (t: { village: boolean; city: string }): Kind => (t.city ? 'cite' : t.village ? 'village' : 'camp');

/** Celles à étages, et les hôtels des plus riches. */
export const TALL_HOMES: Record<Tradition, [string, string]> = {
  ronde: ['maisons-tours à terrasse', 'grandes maisons de terre à pilastres et à pointes'],
  longue: ['maisons à pans de bois, dont les étages avancent sur la rue', 'hôtels de pierre à tourelle'],
  terrasse: ['hautes maisons aux fenêtres de bois ajouré', 'demeures à cour, avec une tour qui attrape le vent'],
  pilotis: ['maisons à galeries, un toit par étage', 'demeures à portique et à lanternes'],
  feutre: ['maisons de brique à loggia', 'demeures à haute porte voûtée et à coupoles vernies'],
  tertre: ['hautes maisons de pierre à gradins', 'maisons-tours à échauguettes'],
};
const HOMES: Record<Tradition, [string, string, string]> = {
  ronde: ['huttes rondes de paille', 'maisons rondes de terre, à toit de chaume en cône', 'maisons-tours rondes, à toit de chaume'],
  longue: ['abris de branches à deux pentes', 'longues maisons de bois et de torchis', 'maisons à étage, en pierre et pans de bois'],
  terrasse: ['tentes basses de peaux', 'maisons de terre crue à toit plat', 'maisons de terre empilées en terrasses'],
  pilotis: ['auvents de palmes', 'maisons sur pilotis, à toit de palmes', 'hautes maisons sur pilotis, à double toit'],
  feutre: ['tentes en cône de peaux', 'grandes tentes rondes de feutre', 'maisons de brique à coupole'],
  tertre: ['dômes de peaux et d’os', 'maisons de rondins à toit d’herbe', 'maisons de pierre à pignons en gradins'],
};
/** Ses habitations, en mots. */
export const homeWords = (tradition: Tradition, kind: Kind) => HOMES[tradition][kind === 'cite' ? 2 : kind === 'village' ? 1 : 0];
