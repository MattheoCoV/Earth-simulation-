import { hash } from '../core/hash';
import type { Tradition } from '../society/culture';
import { Mat, Tint } from './materials';
import { B, C, D, F, G, H, K, O, P, R, S, T, W, Y, type Shape, type V3 } from './shape';

/**
 * De quoi assembler les villes renouvelées (voir city-shapes.ts et city-homes.ts), et la façon de bâtir de chaque pays : ses murs, ses toits,
 * ses fenêtres. Un même atelier, décrit une fois, devient ainsi une halle de palmes, un appentis de chaume ou une terrasse de terre.
 */
export type Skin = [Tint, Mat];
export interface RoofLook {
  lift?: number;
  flare?: number;
  horn?: number;
  tint?: Tint;
  ridge?: Tint;
  end?: Skin | null;
  /** Posé sur de vrais murs (sinon : sur des poteaux). */
  solid?: boolean;
}
export interface Kit {
  tradition: Tradition;
  wall: Skin;
  /** Un mur enduit ou bien appareillé, et un socle. */
  fine: Skin;
  base: Skin;
  body(s: Shape, x: number, y: number, z: number, w: number, h: number, d: number, skin?: Skin): Shape;
  /** Un toit au-dessus d'un rectangle, le faîte le long de z. */
  roof(x: number, y: number, z: number, w: number, d: number, h: number, o: RoofLook): Shape;
  /** Un petit toit qui descend de tous les côtés : guette, pilier, grue. */
  hip(s: Shape, x: number, y: number, z: number, w: number, h: number, d: number): Shape;
  window(s: Shape, x: number, y: number, z: number, w: number, h: number): Shape;
}

// --- Les façons de bâtir ---

/** Un pinacle de terre, au coin d'un toit ou au bout d'un pilastre. */
export const pinnacle = (s: Shape, x: number, y: number, z: number, w = 0.09, h = 0.15) => s.frustum(x, y, z, w, h * 0.55, w, w * 0.72, w * 0.72, W, Mat.Daub).frustum(x, y + h * 0.55, z, w * 0.72, h * 0.45, w * 0.72, 0, 0, W, Mat.Daub, null);
/** Le bord d'un toit plat : un petit mur tout autour. */
export const parapet = (s: Shape, x: number, y: number, z: number, w: number, d: number, h = 0.09, skin: Skin = [W, Mat.Daub], thick = 0.055) => {
  for (const e of [-1, 1]) s.box(x, y, z + e * (d / 2 - thick / 2), w, h, thick, skin[0], skin[1]).box(x + e * (w / 2 - thick / 2), y, z, thick, h, d - thick * 2, skin[0], skin[1]);
  return s;
};
/** Des bouts de poutres qui dépassent d'un mur tourné vers +z. */
export const spurs = (s: Shape, x: number, y: number, z: number, w: number, n: number, out = 0.09, r = 0.018) => {
  for (let k = 0; k < n; k++) s.box(x + ((k + 0.5) / n - 0.5) * w, y, z + out / 2, r * 2, r * 2, out, B, Mat.Plain);
  return s;
};
/** Des créneaux tout autour d'un toit. */
export const teeth = (s: Shape, x: number, y: number, z: number, w: number, d: number, skin: Skin, size = 0.09, h = 0.08) => {
  const nx = Math.max(2, Math.round(w / (size * 1.8))), nz = Math.max(2, Math.round(d / (size * 1.8)));
  for (const e of [-1, 1]) {
    for (let k = 0; k < nx; k++) s.box(x - w / 2 + ((k + 0.5) / nx) * w, y, z + e * (d / 2 - 0.025), size, h, 0.05, skin[0], skin[1]);
    for (let k = 0; k < nz; k++) s.box(x + e * (w / 2 - 0.025), y, z - d / 2 + ((k + 0.5) / nz) * d, 0.05, h, size, skin[0], skin[1]);
  }
  return s;
};
/** Les bois d'un mur de torchis : poteaux, sablières, écharpes. */
export const timbered = (s: Shape, x: number, y: number, z: number, w: number, h: number, d: number, n = 3) => {
  const e = 0.03;
  for (const f of [-1, 1]) {
    const zz = z + f * (d / 2 + 0.004), xx = x + f * (w / 2 + 0.004);
    for (let k = 0; k <= n; k++) s.box(x + (k / n - 0.5) * (w - e), y, zz, e, h, 0.022, B, Mat.Plain);
    s.box(x, y, zz, w, e, 0.024, B, Mat.Plain).box(x, y + h - e, zz, w + 0.02, e * 1.2, 0.026, B, Mat.Plain);
    s.pole([x - w / 2 + 0.02, y + 0.02, zz], [x - w / 2 + w / n - 0.02, y + h - 0.03, zz], 0.011).pole([x + w / 2 - 0.02, y + 0.02, zz], [x + w / 2 - w / n + 0.02, y + h - 0.03, zz], 0.011);
    for (const k of [-0.5, 0, 0.5]) s.box(xx, y, z + k * (d - e), 0.022, h, e, B, Mat.Plain);
    s.box(xx, y + h * 0.5, z, 0.024, e, d, B, Mat.Plain).box(xx, y + h - e, z, 0.024, e * 1.2, d, B, Mat.Plain);
  }
  return s;
};
/** Un pignon en gradins, posé contre le bout d'un toit. */
export const crow = (s: Shape, x: number, y: number, z: number, w: number, h: number, n = 5, skin: Skin = [P, Mat.Stone], thick = 0.075) => {
  for (let k = 0; k < n; k++) s.box(x, y + (k * h) / n, z, w * (1 - k / n) + 0.03, h / n + 0.012, thick, skin[0], skin[1]);
  return s;
};
/** Une coupole sur son tambour, avec sa pointe. */
export const cupola = (s: Shape, x: number, y: number, z: number, r: number, h: number, tint: Tint = R, mat: Mat = Mat.Felt, drum = 0.08, tip: Tint = Y) =>
  s.lathe(x, y, z, [[r, 0], [r, drum]], 14, W, Mat.Motif0, true).lathe(x, y + drum, z, [[r * 1.02, 0], [r * 1.05, h * 0.22], [r * 0.86, h * 0.55], [r * 0.45, h * 0.86], [0, h]], 14, tint, mat).pole([x, y + drum + h - 0.02, z], [x, y + drum + h + r * 0.5, z], 0.012, tip);
/** Une ouverture en arc : un creux sombre dans un encadrement. */
export const arch = (s: Shape, x: number, y: number, z: number, w: number, h: number, frame: Tint | null = O) => {
  if (frame !== null) s.box(x, y, z, w + 0.06, h * 0.78, 0.024, frame, Mat.Plain).frustum(x, y + h * 0.78, z, w + 0.06, h * 0.3, 0.024, 0.03, 0.024, frame, Mat.Plain, null);
  return s.box(x, y, z + 0.008, w, h * 0.74, 0.026, D, Mat.Plain).frustum(x, y + h * 0.74, z + 0.008, w, h * 0.24, 0.026, 0.02, 0.026, D, Mat.Plain, null);
};

const palms = (x: number, y: number, z: number, w: number, d: number, h: number, o: RoofLook): Shape => {
  const { lift = 0.1, flare = 0.14, horn = 0.12, tint = R, ridge = O, end = [W, Mat.Motif0] } = o, s = S();
  s.gable(x, y, z, w, d, h, tint, tint === R ? Mat.Leaf : Mat.Tiles, { lift, flare, end, endInset: 0.12, thick: 0.055 });
  const at = (f: number): V3 => [x, y + h + lift * (2 * f - 1) ** 2 + 0.012, z + (f - 0.5) * (d + flare)];
  for (const [a, b] of lift ? [[0, 0.2], [0.2, 0.8], [0.8, 1]] : [[0, 1]]) s.pole(at(a), at(b), 0.026, ridge);
  if (horn) for (const f of [0, 1]) {
    const [hx, hy, hz] = at(f), e = f ? 1 : -1;
    for (const side of [-1, 1]) s.pole([hx + side * w * 0.12, hy - h * 0.24, hz], [hx - side * horn * 0.45, hy + horn, hz + e * 0.02], 0.02, T);
  }
  return s;
};

export const KITS: Record<Tradition, Kit> = {
  pilotis: {
    tradition: 'pilotis', wall: [W, Mat.Planks], fine: [H, Mat.Daub], base: [P, Mat.Stone],
    body: (s, x, y, z, w, h, d, skin = [W, Mat.Planks]) => {
      s.box(x, y, z, w, h, d, skin[0], skin[1]);
      for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(x + (a * w) / 2, y, z + (b * d) / 2, 0.045, h + 0.02, 0.045, B, Mat.Plain);
      return s;
    },
    roof: palms,
    hip: (s, x, y, z, w, h, d) => s.frustum(x, y, z, w, h, d, w * 0.14, d * 0.14, R, Mat.Leaf),
    window: (s, x, y, z, w, h) => shutters(s, x, y, z, w, h),
  },
  // Terre battue, pilastres et pointes ; du chaume sur ce qui reste ouvert.
  ronde: {
    tradition: 'ronde', wall: [W, Mat.Daub], fine: [W, Mat.Daub], base: [W, Mat.Adobe],
    body: (s, x, y, z, w, h, d, skin = [W, Mat.Daub]) => {
      s.frustum(x, y, z, w, h, d, w * 0.95, d * 0.95, skin[0], skin[1]);
      for (const e of [-1, 1]) s.frustum(x + e * w * 0.47, y, z + d * 0.48, 0.11, h * 1.02, 0.1, 0.07, 0.05, W, Mat.Daub);
      return s.band([x - w * 0.42, y + h * 0.66, z + d * 0.493], [x + w * 0.42, y + h * 0.66, z + d * 0.493], Math.min(0.13, h * 0.24), [x, y + h / 2, z]);
    },
    roof: (x, y, z, w, d, h, { solid }) => {
      const s = S();
      if (!solid) return s.frustum(x, y - 0.04, z, w, 0.07, d, w * 1.02, d * 1.02, R, Mat.Thatch).frustum(x, y + 0.03, z, w * 1.02, h * 0.62, d * 1.02, w * 0.5, d * 0.62, R, Mat.Thatch).frustum(x, y + 0.03 + h * 0.62, z, w * 0.5, h * 0.38, d * 0.62, 0.05, d * 0.36, R, Mat.Thatch).pole([x, y + h + 0.03, z - d * 0.2], [x, y + h + 0.03, z + d * 0.2], 0.022, B);
      const ww = w - 0.12, dd = d - 0.12;
      s.box(x, y - 0.02, z, ww, 0.05, dd, W, Mat.Daub), parapet(s, x, y + 0.02, z, ww + 0.02, dd + 0.02, 0.09);
      for (const a of [-1, 1]) for (const b of [-1, 1]) pinnacle(s, x + (a * (ww - 0.04)) / 2, y + 0.09, z + (b * (dd - 0.04)) / 2);
      for (const a of [-1, 1]) pinnacle(s, x + (a * (ww - 0.04)) / 2, y + 0.09, z, 0.07, 0.12), pinnacle(s, x, y + 0.09, z + (a * (dd - 0.04)) / 2, 0.07, 0.12);
      for (const e of [-1, 1]) for (let k = 0; k < 4; k++) s.box(x + e * (ww / 2 + 0.03), y - 0.09, z + ((k + 0.5) / 4 - 0.5) * dd, 0.1, 0.034, 0.034, B, Mat.Plain).box(x + ((k + 0.5) / 4 - 0.5) * ww, y - 0.09, z + e * (dd / 2 + 0.03), 0.034, 0.034, 0.1, B, Mat.Plain);
      return s;
    },
    hip: (s, x, y, z, w, h, d) => s.cone(x, y, z, Math.max(w, d) * 0.56, h * 1.25, 12, R, Mat.Thatch).pole([x, y + h * 1.2, z], [x, y + h * 1.25 + 0.09, z], 0.016, T),
    window: (s, x, y, z, w, h) => s.box(x, y - 0.012, z, w * 0.84, 0.022, 0.05, W, Mat.Daub).box(x, y, z, w * 0.62, h * 0.7, 0.03, D, Mat.Plain).frustum(x, y + h * 0.7, z, w * 0.62, h * 0.3, 0.03, 0.01, 0.03, D, Mat.Plain, null),
  },
  // Pans de bois et torchis clair, toits raides.
  longue: {
    tradition: 'longue', wall: [W, Mat.Daub], fine: [H, Mat.Daub], base: [P, Mat.Stone],
    body: (s, x, y, z, w, h, d, skin = [W, Mat.Daub]) => timbered(s.box(x, y, z, w, h, d, skin[0], skin[1]), x, y, z, w, h, d, Math.max(2, Math.round(w / 0.24))),
    roof: (x, y, z, w, d, h, { tint = R, horn = 0.1, end = [W, Mat.Motif0] }) => {
      const s = S(), rise = h * 1.5;
      s.gable(x, y, z, w, d, rise, tint, tint === R ? Mat.Thatch : Mat.Tiles, { end, endInset: 0.05, thick: 0.065 }).pole([x, y + rise + 0.005, z - d / 2], [x, y + rise + 0.005, z + d / 2], 0.026, B);
      // Les rives de bois, croisées au faîte.
      if (horn) for (const f of [-1, 1]) for (const e of [-1, 1]) s.pole([x + e * w * 0.5, y - 0.02, z + (f * d) / 2], [x - e * horn * 0.4, y + rise + horn * 0.62, z + (f * d) / 2], 0.018, B);
      return s;
    },
    hip: (s, x, y, z, w, h, d) => s.frustum(x, y, z, w, 0.05, d, w * 0.96, d * 0.96, R, Mat.Thatch).frustum(x, y + 0.05, z, w * 0.96, h * 1.7, d * 0.96, 0.03, 0.03, R, Mat.Thatch).pole([x, y + h * 1.65, z], [x, y + h * 1.7 + 0.16, z], 0.014, O),
    window: (s, x, y, z, w, h) => shutters(s.box(x, y - 0.02, z, w * 1.1, h + 0.05, 0.02, O, Mat.Plain), x, y, z + 0.004, w, h, T).box(x, y, z + 0.022, 0.014, h, 0.012, O, Mat.Plain),
  },
  // Des cubes de terre crue, des terrasses où l'on vit, des toiles pour l'ombre.
  terrasse: {
    tradition: 'terrasse', wall: [W, Mat.Adobe], fine: [H, Mat.Daub], base: [P, Mat.Stone],
    body: (s, x, y, z, w, h, d, skin = [W, Mat.Adobe]) => {
      s.box(x, y, z, w, h, d, skin[0], skin[1]);
      return spurs(s, x, y + h - 0.075, z + d / 2, w * 0.9, Math.max(3, Math.round(w / 0.16)), 0.07);
    },
    roof: (x, y, z, w, d, _h, { solid, horn = 0.1 }) => {
      const s = S(), ww = w - 0.14, dd = d - 0.14;
      if (!solid) {
        // Un plancher de roseaux sur ses poutres, et une toile au-dessus.
        s.box(x, y, z, ww, 0.045, dd, B, Mat.Sticks).box(x, y + 0.045, z, ww - 0.03, 0.03, dd - 0.03, W, Mat.Daub);
        for (let k = 0; k < 4; k++) s.box(x + ((k + 0.5) / 4 - 0.5) * ww, y - 0.03, z, 0.035, 0.035, dd + 0.12, B, Mat.Plain);
        return s;
      }
      s.box(x, y - 0.02, z, ww, 0.04, dd, W, Mat.Daub), parapet(s, x, y + 0.02, z, ww + 0.03, dd + 0.03, 0.09, [W, Mat.Daub]);
      if (horn) for (const a of [-1, 1]) for (const b of [-1, 1]) for (let k = 0; k < 2; k++) s.box(x + a * (ww / 2 - 0.02), y + 0.11 + k * 0.035, z + b * (dd / 2 - 0.02), 0.1 - k * 0.045, 0.035, 0.1 - k * 0.045, O, Mat.Daub);
      return s;
    },
    hip: (s, x, y, z, w, _h, d) => teeth(s.box(x, y, z, w * 0.86, 0.06, d * 0.86, W, Mat.Daub), x, y + 0.06, z, w * 0.86, d * 0.86, [W, Mat.Daub], 0.1, 0.1),
    window: (s, x, y, z, w, h) => s.box(x, y - 0.012, z, w + 0.05, h + 0.03, 0.02, O, Mat.Plain).box(x, y, z + 0.004, w, h, 0.026, D, Mat.Plain).box(x, y, z + 0.018, w * 0.34, h, 0.012, B, Mat.Sticks),
  },
  // De la brique et des coupoles, avec du feutre tendu partout où l'on s'abrite.
  feutre: {
    tradition: 'feutre', wall: [W, Mat.Adobe], fine: [W, Mat.Adobe], base: [W, Mat.Adobe],
    body: (s, x, y, z, w, h, d, skin = [W, Mat.Adobe]) => {
      s.box(x, y, z, w, h, d, skin[0], skin[1]);
      const c: V3 = [x, y + h / 2, z], b = Math.min(0.12, h * 0.24), yy = y + h - b - 0.02;
      return s.band([x - w / 2, yy, z + d / 2 + 0.004], [x + w / 2, yy, z + d / 2 + 0.004], b, c).band([x - w / 2 - 0.004, yy, z - d / 2], [x - w / 2 - 0.004, yy, z + d / 2], b, c).band([x + w / 2 + 0.004, yy, z - d / 2], [x + w / 2 + 0.004, yy, z + d / 2], b, c);
    },
    roof: (x, y, z, w, d, h, { solid }) => {
      const s = S();
      if (!solid) {
        // Une grande toile de feutre, creusée comme une tente, bordée à la couleur de la tribu.
        s.frustum(x, y - 0.05, z, w * 1.0, 0.055, d * 1.0, w, d, C, Mat.Felt).frustum(x, y, z, w, h * 0.42, d, w * 0.52, d * 0.58, R, Mat.Felt).frustum(x, y + h * 0.42, z, w * 0.52, h * 0.66, d * 0.58, 0.07, d * 0.26, R, Mat.Felt);
        return s.pole([x, y + h, z], [x, y + h + 0.16, z], 0.014, B);
      }
      const ww = w - 0.14, dd = d - 0.14, long = Math.max(ww, dd), short = Math.min(ww, dd), n = Math.max(1, Math.round(long / short / 1.15)), r = Math.min(short * 0.42, (long / n) * 0.44);
      s.box(x, y - 0.02, z, ww + 0.05, 0.06, dd + 0.05, O, Mat.Daub);
      for (let k = 0; k < n; k++) {
        const at = ((k + 0.5) / n - 0.5) * long;
        cupola(s, x + (ww > dd ? at : 0), y + 0.04, z + (ww > dd ? 0 : at), r, r * 1.1, R, Mat.Felt, 0.06);
      }
      return s;
    },
    hip: (s, x, y, z, w, h, d) => s.frustum(x, y - 0.03, z, w, 0.04, d, w, d, C, Mat.Felt).frustum(x, y + 0.01, z, w, h * 0.6, d, w * 0.46, d * 0.46, R, Mat.Felt).frustum(x, y + 0.01 + h * 0.6, z, w * 0.46, h * 0.8, d * 0.46, 0.03, 0.03, R, Mat.Felt).pole([x, y + h * 1.35, z], [x, y + h * 1.4 + 0.14, z], 0.013, Y),
    window: (s, x, y, z, w, h) => arch(s, x, y, z, w * 0.8, h * 1.08, T),
  },
  // Grosses pierres, herbe ou ardoise, pignons à gradins.
  tertre: {
    tradition: 'tertre', wall: [P, Mat.Stone], fine: [P, Mat.Stone], base: [P, Mat.Stone],
    body: (s, x, y, z, w, h, d, skin = [P, Mat.Stone]) => {
      s.box(x, y, z, w, h, d, skin[0], skin[1]);
      for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(x + a * (w / 2 - 0.035), y, z + b * (d / 2 - 0.035), 0.1, h, 0.1, O, Mat.Stone);
      return s;
    },
    roof: (x, y, z, w, d, h, { solid, tint = R, end = [P, Mat.Stone] }) => {
      const s = S(), rise = h * 1.15;
      s.gable(x, y, z, w, d - (solid ? 0.06 : 0), rise, tint, tint === R ? Mat.Turf : Mat.Tiles, { end: solid ? end : [B, Mat.Planks], endInset: 0.05, thick: 0.09 });
      if (solid) for (const e of [-1, 1]) crow(s, x, y - 0.04, z + e * (d / 2 - 0.045), w * 0.96, rise + 0.1);
      else s.pole([x, y + rise + 0.01, z - d / 2], [x, y + rise + 0.01, z + d / 2], 0.03, B);
      return s;
    },
    hip: (s, x, y, z, w, h, d) => s.frustum(x, y, z, w, 0.05, d, w * 0.98, d * 0.98, B, Mat.Planks).frustum(x, y + 0.05, z, w * 0.98, h * 1.5, d * 0.98, 0.04, 0.04, R, Mat.Turf).pole([x, y + h * 1.45, z], [x, y + h * 1.5 + 0.14, z], 0.014, O),
    window: (s, x, y, z, w, h) => s.box(x, y - 0.015, z, w * 0.9, h + 0.04, 0.02, O, Mat.Stone).box(x, y, z + 0.006, w * 0.62, h, 0.024, D, Mat.Plain),
  },
};

/** Le pays pour lequel on bâtit en ce moment (voir cityShape dans city-shapes.ts) : une forme se décrit sans avoir à le répéter à chaque pièce. */
let now: Kit = KITS.pilotis;
export const kit = () => now;
export function within<A>(t: Tradition, make: () => A): A {
  const before = now;
  now = KITS[t];
  const out = make();
  now = before;
  return out;
}
/** Un toit à la façon du pays, le faîte le long de z. */
export const roof = (x: number, y: number, z: number, w: number, d: number, h: number, o: RoofLook = {}): Shape => now.roof(x, y, z, w, d, h, o);
export const hip = (s: Shape, x: number, y: number, z: number, w: number, h: number, d: number): Shape => now.hip(s, x, y, z, w, h, d);
/** Un corps de bâtiment, à la façon du pays. */
export const body = (s: Shape, x: number, y: number, z: number, w: number, h: number, d: number, skin?: Skin): Shape => now.body(s, x, y, z, w, h, d, skin);
/** Un mur tout simple : enduit, ou comme le pays sait le monter. */
export const wall = (s: Shape, x: number, y: number, z: number, w: number, h: number, d: number): Shape => s.box(x, y, z, w, h, d, now.fine[0], now.fine[1]);
export const pane = (s: Shape, x: number, y: number, z: number, w = 0.1, h = 0.14): Shape => now.window(s, x, y, z, w, h);

// --- De quoi assembler ---

/** Des pilotis sur leurs pierres, un plancher. */
export const raised = (s: Shape, w: number, d: number, h: number, nx = 2, nz = 3, x0 = 0, z0 = 0) => {
  // (Ailleurs que sur pilotis, un socle.)
  if (now.tradition !== 'pilotis') return s.box(x0, 0, z0, w, h + 0.05, d, now.base[0], now.base[1]);
  for (let i = 0; i < nx; i++)
    for (let k = 0; k < nz; k++) {
      const x = x0 + (i / (nx - 1) - 0.5) * w * 0.88, z = z0 + (k / (nz - 1) - 0.5) * d * 0.9;
      s.box(x, 0, z, 0.1, 0.05, 0.1, P, Mat.Stone).box(x, 0.05, z, 0.055, h - 0.05, 0.055, B, Mat.Plain);
    }
  return s.box(x0, h, z0, w, 0.05, d, B, Mat.Planks);
};
/** Une fenêtre et ses deux volets ouverts, sur une façade tournée vers +z. */
export const shutters = (s: Shape, x: number, y: number, z: number, w = 0.12, h = 0.15, tint = T) =>
  s.box(x, y, z, w, h, 0.03, D, Mat.Plain).box(x - w * 0.86, y - 0.005, z + 0.012, w * 0.62, h + 0.01, 0.018, tint, Mat.Planks).box(x + w * 0.86, y - 0.005, z + 0.012, w * 0.62, h + 0.01, 0.018, tint, Mat.Planks);
/** Une porte : son cadre clair, un vantail à la couleur de la tribu, l'autre ouvert. */
export const entry = (s: Shape, x: number, y: number, z: number, w = 0.17, h = 0.28, leaf: Tint = C, frame: Tint = B) =>
  s.box(x, y, z, w + 0.07, h + 0.045, 0.035, frame, Mat.Plain).box(x, y, z + 0.012, w, h, 0.03, D, Mat.Plain).box(x - w * 0.24, y, z + 0.026, w * 0.5, h, 0.022, leaf, Mat.Planks);
/** Une balustrade entre deux points, à la hauteur y. */
export const rail = (s: Shape, a: [number, number], b: [number, number], y: number, n = 4, h = 0.13) => {
  for (let k = 0; k <= n; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n;
    s.box(x, y, z, 0.022, h, 0.022, B, Mat.Plain);
  }
  return s.pole([a[0], y + h, a[1]], [b[0], y + h, b[1]], 0.016);
};
/** Un escalier de bois qui descend vers +z. */
export const steps = (s: Shape, x: number, y: number, z: number, w: number, n = 4) => {
  for (let k = 0; k < n; k++) s.box(x, (y * (n - k - 1)) / n, z + 0.045 + k * 0.075, w, y / n, 0.08, B, Mat.Planks);
  return s;
};
/** Ce que l'on pose sur un appentis. */
const STRAW: Record<Tradition, Mat> = { pilotis: Mat.Leaf, ronde: Mat.Thatch, longue: Mat.Thatch, terrasse: Mat.Sticks, feutre: Mat.Felt, tertre: Mat.Turf };
/** Un appentis : un pan de toit posé sur deux poteaux, qui descend vers +z. */
export const lean = (s: Shape, x: number, z0: number, z1: number, y0: number, y1: number, w: number, tint: Tint = R, mat: Mat = STRAW[now.tradition], posts = true) => {
  const top: V3[] = [[x - w / 2, y0, z0], [x + w / 2, y0, z0], [x + w / 2, y1, z1], [x - w / 2, y1, z1]], low = top.map(([a, b, c]): V3 => [a, b - 0.04, c]), inside: V3 = [x, 0, (z0 + z1) / 2];
  s.poly(top, inside, tint, mat).poly([low[2], low[3], top[3], top[2]], inside, tint, mat).poly([low[1], low[2], top[2], top[1]], inside, tint, mat).poly([low[3], low[0], top[0], top[3]], inside, tint, mat);
  if (posts) for (const e of [-1, 1]) s.box(x + e * w * 0.43, 0, z1 - 0.05, 0.045, y1 - 0.03, 0.045, B, Mat.Plain);
  return s;
};
export const barrel = (s: Shape, x: number, z: number, r = 0.07, h = 0.17, y = 0) =>
  s.lathe(x, y, z, [[r * 0.82, 0], [r, h * 0.5], [r * 0.82, h], [0, h]], 8, B, Mat.Planks).lathe(x, y, z, [[r * 0.97, h * 0.24], [r * 0.99, h * 0.32]], 8, D, Mat.Plain).lathe(x, y, z, [[r * 0.99, h * 0.68], [r * 0.97, h * 0.76]], 8, D, Mat.Plain);
export const crate = (s: Shape, x: number, z: number, a = 0.13, y = 0, tint = W) => s.box(x, y, z, a, a * 0.86, a, tint, Mat.Planks).box(x, y + a * 0.38, z, a * 1.04, a * 0.1, a * 1.04, B, Mat.Plain);
export const sack = (s: Shape, x: number, z: number, r = 0.06, y = 0, tint = O) => s.lathe(x, y, z, [[r * 0.9, 0], [r, r * 0.7], [r * 0.6, r * 1.5], [r * 0.25, r * 1.7], [r * 0.4, r * 2.05], [0, r * 2.05]], 6, tint, Mat.Felt);
export const jar = (s: Shape, x: number, z: number, r = 0.055, y = 0, tint = K) => s.lathe(x, y, z, [[r * 0.55, 0], [r, r * 1.1], [r * 0.8, r * 1.9], [r * 0.45, r * 2.3], [r * 0.62, r * 2.6]], 7, tint, Mat.Plain).lathe(x, y + r * 2.45, z, [[r * 0.5, 0], [0, 0.002]], 7, D, Mat.Plain);
/** Une bûche couchée le long de z, son bout clair vers nous. */
export const log = (s: Shape, x: number, y: number, z0: number, z1: number, r: number, tint = B) => {
  const at = (k: number, z: number): V3 => [x + Math.cos((k * Math.PI) / 3) * r, y + Math.sin((k * Math.PI) / 3) * r, z];
  for (let k = 0; k < 6; k++) s.poly([at(k, z0), at(k + 1, z0), at(k + 1, z1), at(k, z1)], [x, y, (z0 + z1) / 2], tint, Mat.Logs);
  return s.poly([at(0, z1), at(1, z1), at(2, z1), at(3, z1)], [x, y, z0], O, Mat.Plain).poly([at(3, z1), at(4, z1), at(5, z1), at(0, z1)], [x, y, z0], O, Mat.Plain);
};
/** Un caillou : une pyramide trapue. */
export const lump = (s: Shape, x: number, y: number, z: number, r: number, tint: Tint, mat: Mat = Mat.Stone) => s.lathe(x, y, z, [[r, 0], [r * 0.86, r * 0.6], [0, r * 1.05]], 5, tint, mat);
/** Une roue pleine, dans un plan parallèle à z. */
export const wheel = (s: Shape, x: number, y: number, z: number, r: number) => {
  const at = (k: number, q: number, e: number): V3 => [x + e, y + Math.sin((k * Math.PI) / 4) * q, z + Math.cos((k * Math.PI) / 4) * q];
  for (let k = 0; k < 8; k++) {
    for (const e of [-0.02, 0.02]) s.poly([at(k, r, e), at(k + 1, r, e), at(k + 1, r * 0.76, e), at(k, r * 0.76, e)], [x, y, z], B, Mat.Plain);
    s.poly([at(k, r, -0.02), at(k + 1, r, -0.02), at(k + 1, r, 0.02), at(k, r, 0.02)], [x, y, z], D, Mat.Plain);
  }
  for (const k of [0, 2, 1, 3]) s.pole(at(k, r * 0.8, 0), at(k + 4, r * 0.8, 0), 0.014);
  return s;
};
/** Une toile tendue entre deux perches, rayée à la couleur de la tribu. */
export const awning = (s: Shape, x: number, z: number, w: number, d: number, y: number, tint: Tint = C, stripes = 5) => {
  for (let k = 0; k < stripes; k++) {
    const a = x + (k / stripes - 0.5) * w, b = a + w / stripes, c = k % 2 ? O : tint;
    s.poly([[a, y + 0.1, z - d / 2], [b, y + 0.1, z - d / 2], [b, y, z + d / 2], [a, y, z + d / 2]], [x, 0, z], c, Mat.Felt).poly([[a, y, z + d / 2], [b, y, z + d / 2], [b, y - 0.045, z + d / 2 + 0.004], [a, y - 0.045, z + d / 2 + 0.004]], [x, 0, z - 1], c, Mat.Felt);
  }
  for (const e of [-1, 1]) s.box(x + e * w * 0.47, 0, z + d * 0.46, 0.028, y, 0.028, B, Mat.Plain).box(x + e * w * 0.47, 0, z - d * 0.46, 0.028, y + 0.09, 0.028, B, Mat.Plain);
  return s;
};
/** Une clôture basse. */
export const fence = (s: Shape, pts: [number, number][], h = 0.18) => {
  pts.forEach(([x, z], k) => {
    s.box(x, 0, z, 0.03, h + 0.03 * hash(k, 41), 0.03, B, Mat.Plain);
    if (k) for (const y of [0.4, 0.82]) s.pole([pts[k - 1][0], y * h, pts[k - 1][1]], [x, y * h, z], 0.013);
  });
  return s;
};
export const bush = (s: Shape, x: number, z: number, r: number, h = r * 1.2, y = 0) => s.dome(x, y, z, r, h, 6, G, Mat.Turf, 2);
/** Des planches en croix : l'atelier est fermé. */
export const shut = (s: Shape, x: number, y: number, z: number, w: number, h: number) => s.box(x, y, z, w, h, 0.03, B, Mat.Planks).pole([x - w * 0.5, y + h * 0.12, z + 0.03], [x + w * 0.5, y + h * 0.9, z + 0.03], 0.022, O).pole([x - w * 0.5, y + h * 0.9, z + 0.03], [x + w * 0.5, y + h * 0.12, z + 0.03], 0.022, O);
/** Une braise dans son foyer. */
export const ember = (s: Shape, x: number, y: number, z: number, w: number, h: number, on: boolean) => {
  s.box(x, y, z, w, h, 0.03, D, Mat.Plain);
  return on ? s.box(x, y, z + 0.012, w * 0.78, h * 0.62, 0.03, F, Mat.Plain).box(x, y, z + 0.024, w * 0.46, h * 0.36, 0.03, Y, Mat.Plain) : s;
};
/** Une cheminée de pierre. */
export const chimney = (s: Shape, x: number, z: number, w: number, h: number, tint: Tint = P, mat: Mat = Mat.Stone) => s.frustum(x, 0, z, w, h * 0.45, w, w * 0.7, w * 0.7, tint, mat).box(x, h * 0.45, z, w * 0.66, h * 0.55, w * 0.66, tint, mat).box(x, h, z, w * 0.82, 0.06, w * 0.82, tint, mat).box(x, h + 0.06, z, w * 0.44, 0.012, w * 0.44, D, Mat.Plain);
