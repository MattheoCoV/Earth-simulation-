import { building, type Kind } from './buildings';
import type { V3 } from './shape';
import { Mat, TEX, TEX_ONE, Tint, isTiled, textures, type Palette } from './materials';
import type { Culture } from '../society/culture';

/**
 * Les bâtiments sur la carte 2D : les mêmes formes que dans la vue en relief, dessinées une fois en petites images
 * (vues de trois quarts, depuis le sud) puis recopiées sur la carte.
 */

/** Pixels pour une largeur de maison, et taille de l'image. */
const UNIT = 84;
const SIZE = 208;
/** Pied du bâtiment dans l'image. */
const FOOT_X = SIZE / 2;
const FOOT_Y = SIZE * 0.7;
/** Inclinaison de la vue, lumière venant du nord-ouest comme pour le reste de la carte. */
const PITCH = 0.62;
const LIGHT: V3 = [-0.52, 0.76, 0.39];
/** Orientations dessinées (les portes regardent dans seize directions : chaque maison est tournée un peu à sa façon). */
const TURNS = 16;
/** Images gardées : celles qui servent, et celles d'avant, que l'on jette ensemble quand la place manque (une ville tient largement dans la moitié). */
const MAX = 260;

let cache = new Map<string, HTMLCanvasElement>(), older = new Map<string, HTMLCanvasElement>();
const paletteIds = new WeakMap<Palette, number>();
let nextId = 1;

/** Le temps que l'on s'accorde pour préparer de nouvelles images de bâtiments (ms), et s'il en a manqué une. */
const bench = { left: Infinity, late: false };
/**
 * Dessine sans jamais arrêter le jeu : une ville que l'on découvre demande des dizaines d'images d'un coup.
 * Celles qui n'ont pas eu le temps d'être prêtes attendent le passage suivant ; renvoie vrai quand il n'en manque aucune.
 */
export function unhurried(ms: number, paint: () => void): boolean {
  bench.left = ms;
  bench.late = false;
  try {
    paint();
  } finally {
    bench.left = Infinity;
  }
  return !bench.late;
}

function sprite(culture: Culture, kind: Kind, palette: Palette, turn: number): HTMLCanvasElement | null {
  let id = paletteIds.get(palette);
  if (!id) paletteIds.set(palette, (id = nextId++));
  const key = `${culture.tradition}/${kind}/${culture.motif}/${id}/${turn}`;
  let img = cache.get(key);
  if (!img) {
    img = older.get(key);
    if (!img) {
      if (bench.left <= 0) return (bench.late = true), null;
      const start = performance.now();
      img = draw(culture, kind, palette, (turn / TURNS) * Math.PI * 2);
      bench.left -= performance.now() - start;
    }
    if (cache.size >= MAX) (older = cache), (cache = new Map());
    cache.set(key, img);
  }
  return img;
}

/** Dessine les facettes une à une, pixel par pixel, en ne gardant que ce qui est devant. */
function draw(culture: Culture, kind: Kind, palette: Palette, yaw: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(SIZE, SIZE);
  const px = image.data, depth = new Float32Array(SIZE * SIZE).fill(-1e9), tex = textures();
  const cos = Math.cos(yaw), sin = Math.sin(yaw), up = Math.cos(PITCH), over = Math.sin(PITCH);
  const spin = (p: V3): V3 => [p[0] * cos + p[2] * sin, p[1], -p[0] * sin + p[2] * cos];
  for (const f of building(culture.tradition, kind, isTiled(palette))) {
    const w = f.v.map(spin);
    // À l'écran : x, y vers le bas, puis la proximité.
    const s = w.map((p) => [FOOT_X + p[0] * UNIT, FOOT_Y - (p[1] * up - p[2] * over) * UNIT, p[2] * up + p[1] * over]);
    const n = spin(f.n.length > 1 ? (f.n.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]) as V3).map((c) => c / f.n.length) as V3 : f.n[0]);
    const lit = 0.5 + 0.62 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    const base = palette[f.tint], trim = palette[f.mat === Mat.Facade || f.mat === Mat.Curtain ? Tint.Glass : Tint.Trim];
    const layer = (f.mat >= Mat.Motif0 ? Mat.Motif0 + culture.motif : f.mat) * TEX * TEX * 4;
    for (const [a, b, c] of s.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]) {
      const A = s[a], B = s[b], C = s[c];
      const area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
      if (Math.abs(area) < 0.01) continue;
      const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(SIZE - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(SIZE - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const qx = x + 0.5, qy = y + 0.5;
          const kb = ((qx - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (qy - A[1])) / area;
          const kc = ((B[0] - A[0]) * (qy - A[1]) - (qx - A[0]) * (B[1] - A[1])) / area;
          const ka = 1 - kb - kc;
          if (ka < -0.001 || kb < -0.001 || kc < -0.001) continue;
          const z = ka * A[2] + kb * B[2] + kc * C[2], i = y * SIZE + x;
          if (z <= depth[i]) continue;
          depth[i] = z;
          const u = ka * f.uv[a][0] + kb * f.uv[b][0] + kc * f.uv[c][0], v = ka * f.uv[a][1] + kb * f.uv[b][1] + kc * f.uv[c][1];
          const t = layer + ((Math.floor((v - Math.floor(v)) * TEX) % TEX) * TEX + (Math.floor((u - Math.floor(u)) * TEX) % TEX)) * 4;
          const paint = tex[t + 3] / 255, foot = ka * w[a][1] + kb * w[b][1] + kc * w[c][1];
          const shade = lit * (foot < 0.2 ? 0.75 + 1.25 * Math.max(0, foot) : 1);
          for (let k = 0; k < 3; k++) px[i * 4 + k] = (base[k] + (trim[k] - base[k]) * paint) * (tex[t + k] / TEX_ONE) * shade;
          px[i * 4 + 3] = 255;
        }
    }
  }
  ctx.putImageData(image, 0, 0);
  // Ce qui est en l'air ne fait pas d'ombre ici.
  if (kind === 'posteantenne') return canvas;
  // Son ombre au sol, vers le sud-est, sur la même image : une ville a mille maisons, et une ombre à part coûte plus cher que la maison.
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath();
  ctx.ellipse(FOOT_X + UNIT * 0.12, FOOT_Y + UNIT * 0.05, UNIT * 0.6, UNIT * 0.4, 0.25, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

/**
 * Pose un bâtiment sur la carte : pied en (x, y), `size` pixels pour une largeur de maison,
 * porte tournée vers `rot` (0 : le sud).
 */
export function drawBuilding(ctx: CanvasRenderingContext2D, culture: Culture, kind: Kind, palette: Palette, x: number, y: number, size: number, rot: number, built = 1): void {
  const turn = ((Math.round((rot / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;
  const k = size / UNIT;
  const img = sprite(culture, kind, palette, turn);
  if (!img) return;
  if (built >= 1) return void ctx.drawImage(img, x - FOOT_X * k, y - FOOT_Y * k, SIZE * k, SIZE * k);
  // En chantier : on ne voit que ce qui est déjà monté, du pied vers le haut.
  const top = FOOT_Y * (1 - built) * 0.75;
  ctx.drawImage(img, 0, top, SIZE, SIZE - top, x - FOOT_X * k, y - (FOOT_Y - top) * k, SIZE * k, (SIZE - top) * k);
}
