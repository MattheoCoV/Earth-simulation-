import { BIOMES, Biome } from '../world/biomes';
import type { World } from '../world/world';

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * Fabrique l'image de la carte (vue satellite) en haute résolution :
 * - couleurs des biomes mélangées en douceur entre les cases ;
 * - océans colorés selon la profondeur ;
 * - relief ombré (lumière venant du nord-ouest), qui fait ressortir montagnes et vallées.
 * Calculé une seule fois par planète, dans le worker.
 */
export function renderTerrain(world: World, scale: number): RgbaImage {
  const { width: W, height: H } = world;
  const w = W * scale, h = H * scale;
  const out = new Uint8ClampedArray(w * h * 4);

  const idx = (x: number, y: number) => {
    const yy = y < 0 ? 0 : y >= H ? H - 1 : y;
    return yy * W + (((x % W) + W) % W);
  };

  // Couleur de chaque case (avant ombrage).
  const tileColor = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const e = world.elevation[i];
    const b = world.biome[i] as Biome;
    let c: readonly number[];
    if (b === Biome.Beach) {
      c = mix3(SAND, BIOMES[Biome.Shrubland].color, 0.6);
    } else {
      c = BIOMES[b].color;
      // Les hautes terres virent au brun-gris, comme sur une vue satellite.
      if (e > 1200 && b !== Biome.Snow && b !== Biome.Ice) c = mix3(c, [120, 108, 96], Math.min(0.6, (e - 1200) / 3000));
    }
    tileColor[i * 3] = c[0];
    tileColor[i * 3 + 1] = c[1];
    tileColor[i * 3 + 2] = c[2];
  }

  // Altitude interpolée sur la grille des pixels : elle donne des côtes lisses
  // (au lieu de suivre le contour carré des cases) et sert à l'ombrage du relief.
  const ew = w + 2, eh = h + 2;
  const elevPx = new Float32Array(ew * eh);
  const signedPx = new Float32Array(ew * eh);
  for (let py = -1; py <= h; py++) {
    const fy = (py + 0.5) / scale - 0.5;
    const y0 = Math.floor(fy), ty = smooth(fy - y0);
    for (let px = -1; px <= w; px++) {
      const fx = (px + 0.5) / scale - 0.5;
      const x0 = Math.floor(fx), tx = smooth(fx - x0);
      const a = raw(x0, y0), b = raw(x0 + 1, y0), c = raw(x0, y0 + 1), d = raw(x0 + 1, y0 + 1);
      const v = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
      signedPx[(py + 1) * ew + px + 1] = v;
      elevPx[(py + 1) * ew + px + 1] = Math.max(0, v);
    }
  }
  function raw(x: number, y: number) {
    return world.elevation[idx(x, y)];
  }
  const isIce = (i: number) => world.biome[i] === Biome.Ice;
  const isWaterTile = (i: number) => world.elevation[i] < 0;

  // Mètres par pixel (environ) pour un ombrage indépendant de l'échelle.
  const shadeK = 0.0007 * scale;
  for (let py = 0; py < h; py++) {
    const fy = (py + 0.5) / scale - 0.5;
    const y0 = Math.floor(fy), ty = smooth(fy - y0);
    for (let px = 0; px < w; px++) {
      const fx = (px + 0.5) / scale - 0.5;
      const x0 = Math.floor(fx), tx = smooth(fx - x0);
      const t = [idx(x0, y0), idx(x0 + 1, y0), idx(x0, y0 + 1), idx(x0 + 1, y0 + 1)];
      const wt = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
      const e = (py + 1) * ew + px + 1;
      const height = signedPx[e];
      const o = (py * w + px) * 4;

      // Part de banquise autour de ce pixel.
      let ice = 0;
      for (let k = 0; k < 4; k++) if (isIce(t[k])) ice += wt[k];

      let r: number, g: number, b: number;
      if (height < 0) {
        // Mer : couleur selon la profondeur, plus claire près des côtes.
        const c = mix3(SHALLOW, DEEP, Math.pow(Math.min(1, -height / 4000), 0.6));
        [r, g, b] = mix3(c, BIOMES[Biome.Ice].color, smooth(Math.min(1, ice * 1.4)));
      } else {
        // Terre : on ne mélange que les couleurs des cases terrestres voisines.
        let sum = 0;
        r = g = b = 0;
        for (let k = 0; k < 4; k++) {
          if (isWaterTile(t[k]) && !isIce(t[k])) continue;
          const c = t[k] * 3;
          r += tileColor[c] * wt[k];
          g += tileColor[c + 1] * wt[k];
          b += tileColor[c + 2] * wt[k];
          sum += wt[k];
        }
        if (sum > 0) {
          r /= sum;
          g /= sum;
          b /= sum;
        } else [r, g, b] = SAND;
        // Fin liseré de sable au bord de l'eau.
        if (height < 12) [r, g, b] = mix3([r, g, b], SAND, 1 - height / 12);
        const dzdx = elevPx[e + 1] - elevPx[e - 1];
        const dzdy = elevPx[e + ew] - elevPx[e - ew];
        const shade = 1 + 0.4 * Math.tanh((-dzdx - dzdy) * shadeK);
        r *= shade;
        g *= shade;
        b *= shade;
      }
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = 255;
    }
  }
  return { width: w, height: h, data: out };
}

const SAND = [206, 192, 150];
const SHALLOW = [54, 122, 160];
const DEEP = [12, 34, 72];
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix3 = (a: readonly number[], b: readonly number[], t: number) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
