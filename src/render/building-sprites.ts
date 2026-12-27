import { building, type Kind } from './buildings';
import { isCity } from './city-shapes';
import type { V3 } from './shape';
import { COVER, Mat, SNOW, TEX, TEX_ONE, Tint, bareOf, isTiled, snowOf, textures, type Palette } from './materials';
import type { Culture } from '../society/culture';

/**
 * Les bâtiments sur la carte 2D : les mêmes formes que dans la vue en relief, dessinées une fois en petites images
 * (vues de trois quarts, depuis le sud) puis recopiées sur la carte.
 */

/** Pixels pour une largeur de maison, et taille de l'image. */
const UNIT = 84;
const SIZE = 208;
/** Les finesses d'image, en pixels pour une largeur de maison : de loin on ne paie pas des détails que l'on ne verra pas. */
const FINE = [22, 44, 88, 176], PLAIN = [21, 42, UNIT];
/** La taille à l'écran au-delà de laquelle il faut la finesse suivante. */
const STEPS = [23, 46, 96];
/** Inclinaison de la vue, lumière venant du nord-ouest comme pour le reste de la carte. */
const PITCH = 0.62;
const LIGHT: V3 = [-0.52, 0.76, 0.39];
/** De combien l'ombre d'une ville renouvelée s'allonge par unité de hauteur : vers l'est, un peu vers nous. */
const CAST: [number, number] = [0.5, 0.13];
/** Orientations dessinées (les portes regardent dans seize directions : chaque maison est tournée un peu à sa façon). */
const TURNS = 16;
/** Ce que l'on garde d'images, en pixels : celles qui servent, et celles d'avant, que l'on jette ensemble quand la place manque (environ 85 Mo en tout). */
const MOST = 250 * SIZE * SIZE;

/** Une image et l'endroit du pied du bâtiment dedans. */
interface Sprite {
  img: HTMLCanvasElement;
  unit: number;
  footX: number;
  footY: number;
}
let cache = new Map<string, Sprite>(), older = new Map<string, Sprite>(), kept = 0;
const paletteIds = new WeakMap<Palette, number>();
let nextId = 1;

/** Le temps que l'on s'accorde pour préparer de nouvelles images de bâtiments (ms), et s'il en a manqué une. */
const allowed = { left: Infinity, late: false };
/** Il manquait des bâtiments à ce passage, à celui d'avant (la carte et la lunette alternent) : tant qu'il en manque, on n'en affine aucun. */
let bare = false, lacking = false, lacked = false;
/**
 * Dessine sans jamais arrêter le jeu : une ville que l'on découvre demande des dizaines d'images d'un coup.
 * Celles qui n'ont pas eu le temps d'être prêtes attendent le passage suivant ; renvoie vrai quand il n'en manque aucune.
 */
export function unhurried(ms: number, paint: () => void): boolean {
  allowed.left = ms;
  allowed.late = false;
  bare = lacking || lacked;
  lacked = lacking;
  lacking = false;
  try {
    paint();
  } finally {
    allowed.left = Infinity;
  }
  return !allowed.late;
}

/**
 * Le temps à donner aux bâtiments (ms), selon ce que dure une image de l'écran. Un tiers pour les affiner ;
 * mais tant qu'il en manque, la moitié : une ville qui se montre en une seconde vaut bien quelques images plus lentes.
 */
export const buildTime = (frame: number): number => Math.max(24, Math.min(lacking ? 160 : 60, frame * (lacking ? 0.5 : 0.3)));

/** Une image plus fine reste à faire : à la carte de se redessiner (voir main.ts). */
export const sharper = { ask: () => {} };
/** On n'affine que quelques images à la fois, pour ne pas figer l'écran en zoomant. */
let started = 0, spent = 0, budget = 9;

/** Une image déjà faite, et remise parmi celles qui servent. */
function have(key: string): Sprite | undefined {
  const s = cache.get(key) ?? older.get(key);
  return s && !cache.has(key) ? keep(key, s) : s;
}
function keep(key: string, s: Sprite): Sprite {
  if (kept > MOST) (older = cache), (cache = new Map()), (kept = 0);
  kept += s.img.width * s.img.height;
  cache.set(key, s);
  return s;
}

function sprite(culture: Culture, kind: Kind, palette: Palette, turn: number, size: number): Sprite | null {
  const own = bareOf(palette), snow = snowOf(palette);
  let id = paletteIds.get(own);
  if (!id) paletteIds.set(own, (id = nextId++));
  const city = isCity(kind), units = city ? FINE : PLAIN, base = `${culture.tradition}/${kind}/${culture.motif}/${id}/${turn}`;
  const name = (level: number, white: number) => `${base}/n${white}/${level}`;
  // En attendant mieux, une maison à peine tournée (un seizième de tour) suffit : deux fois moins d'images à faire avant que toute la ville soit là.
  const rough = `${culture.tradition}/${kind}/${culture.motif}/${id}/${turn & ~1}/n${snow}/0`;
  const make = (key: string, turn: number, level: number) => {
    const from = performance.now(), out = keep(key, draw(culture, kind, palette, (turn / TURNS) * Math.PI * 2, units[level], city)), took = performance.now() - from;
    spent += took;
    allowed.left -= took;
    return out;
  };
  let level = 0;
  while (level < units.length - 1 && size > STEPS[level]) level++;
  const known = have(name(level, snow));
  if (known) return known;
  const now = performance.now();
  // (Sur un appareil lent, où une image dure plus longtemps, on en prépare davantage à chaque fois.)
  if (now - started > 14) (budget = now - started < 500 ? Math.max(9, Math.min(30, (now - started) * 0.2)) : 9), (started = now), (spent = 0);
  if (level || turn & 1 || spent > budget || allowed.left <= 0) {
    const wait = bare || spent > budget || allowed.left <= 0;
    // Le temps manque : une autre finesse en attendant, ou la neige d'avant (elle tombe et fond toit après toit).
    let near: Sprite | undefined;
    for (let far = 1; far < units.length && !near; far++) near = (level + far < units.length ? have(name(level + far, snow)) : undefined) ?? (level >= far ? have(name(level - far, snow)) : undefined);
    for (let other = 0; other < 3 && !near; other++) near = other !== snow ? have(name(level, other)) : undefined;
    near ??= have(rough);
    if (near && wait) return sharper.ask(), (allowed.late = true), near;
    if (!near) {
      // Rien encore : d'abord l'image la plus simple, qui se dessine en un instant. Toute la ville est là tout de suite, et s'affine ensuite.
      lacking = true;
      if (allowed.left <= 0) return (allowed.late = true), null;
      if (level || turn & 1) return sharper.ask(), (allowed.late = true), make(rough, turn & ~1, 0);
    }
  }
  return make(name(level, snow), turn, level);
}

/** Dessine les facettes une à une, pixel par pixel, en ne gardant que ce qui est devant. */
function draw(culture: Culture, kind: Kind, palette: Palette, yaw: number, unit: number, city: boolean): Sprite {
  const cos = Math.cos(yaw), sin = Math.sin(yaw), up = Math.cos(PITCH), over = Math.sin(PITCH);
  const spin = (p: V3): V3 => [p[0] * cos + p[2] * sin, p[1], -p[0] * sin + p[2] * cos];
  const faces = building(culture.tradition, kind, isTiled(palette)), side = Math.round((SIZE * unit) / UNIT);
  let footX = side / 2, footY = side * 0.7, width = side, height = side;
  if (city) {
    // L'image est taillée à la mesure de la forme et de son ombre.
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (const f of faces) for (const v of f.v) {
      const [x, y, z] = spin(v), h = Math.max(0, y);
      (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x + CAST[0] * h)), (y0 = Math.min(y0, z * over - y * up)), (y1 = Math.max(y1, z * over - y * up, (z + CAST[1] * h) * over));
    }
    (footX = Math.ceil(-x0 * unit) + 2), (footY = Math.ceil(-y0 * unit) + 2), (width = footX + Math.ceil(x1 * unit) + 2), (height = footY + Math.ceil(y1 * unit) + 2);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(width, height);
  const px = image.data, depth = new Float32Array(width * height).fill(-1e9), tex = textures();
  for (const f of faces) {
    const w = f.v.map(spin);
    // À l'écran : x, y vers le bas, puis la proximité.
    const s = w.map((p) => [footX + p[0] * unit, footY - (p[1] * up - p[2] * over) * unit, p[2] * up + p[1] * over]);
    const n = spin(f.n.length > 1 ? (f.n.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]) as V3).map((c) => c / f.n.length) as V3 : f.n[0]);
    const lit = 0.5 + 0.62 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    const base = palette[f.tint], trim = palette[f.mat === Mat.Facade || f.mat === Mat.Curtain ? Tint.Glass : Tint.Trim];
    const thin = snowOf(palette) === 1, white = COVER[snowOf(palette)] * Math.max(0, Math.min(1, (n[1] - 0.22) / 0.3));
    const layer = (f.mat >= Mat.Motif0 ? Mat.Motif0 + culture.motif : f.mat) * TEX * TEX * 4;
    for (const [a, b, c] of s.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]) {
      const A = s[a], B = s[b], C = s[c];
      const area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
      if (Math.abs(area) < 0.01) continue;
      const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(width - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(height - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const qx = x + 0.5, qy = y + 0.5;
          const kb = ((qx - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (qy - A[1])) / area;
          const kc = ((B[0] - A[0]) * (qy - A[1]) - (qx - A[0]) * (B[1] - A[1])) / area;
          const ka = 1 - kb - kc;
          if (ka < -0.001 || kb < -0.001 || kc < -0.001) continue;
          const z = ka * A[2] + kb * B[2] + kc * C[2], i = y * width + x;
          if (z <= depth[i]) continue;
          depth[i] = z;
          const u = ka * f.uv[a][0] + kb * f.uv[b][0] + kc * f.uv[c][0], v = ka * f.uv[a][1] + kb * f.uv[b][1] + kc * f.uv[c][1];
          const t = layer + ((Math.floor((v - Math.floor(v)) * TEX) % TEX) * TEX + (Math.floor((u - Math.floor(u)) * TEX) % TEX)) * 4;
          const paint = tex[t + 3] / 255, foot = ka * w[a][1] + kb * w[b][1] + kc * w[c][1];
          const shade = lit * (foot < 0.2 ? 0.75 + 1.25 * Math.max(0, foot) : 1);
          // Une couche mince est posée par plaques, et laisse voir les creux entre les tuiles.
          const patch = Math.sin(Math.floor(u * 9) * 12.99 + Math.floor(v * 7) * 78.23) * 43758.5, cover = white && Math.max(0, Math.min(1, white * (0.55 + 0.6 * (tex[t] / TEX_ONE)) + (thin ? 0.9 * white * (patch - Math.floor(patch) - 0.5) : 0)));
          for (let k = 0; k < 3; k++) px[i * 4 + k] = ((base[k] + (trim[k] - base[k]) * paint) * (tex[t + k] / TEX_ONE) * (1 - cover) + SNOW[k] * 0.92 * cover) * shade;
          px[i * 4 + 3] = 255;
        }
    }
  }
  ctx.putImageData(image, 0, 0);
  // Ce qui est en l'air ne fait pas d'ombre ici.
  if (kind === 'posteantenne') return { img: canvas, unit, footX, footY };
  // Son ombre au sol, vers le sud-est, sur la même image : une ville a mille maisons, et une ombre à part coûte plus cher que la maison.
  ctx.globalCompositeOperation = 'destination-over';
  if (city) return drawShade(ctx, faces.map((f) => f.v.map(spin)), footX, footY, unit, over), { img: canvas, unit, footX, footY };
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath();
  ctx.ellipse(footX + unit * 0.12, footY + unit * 0.05, unit * 0.6, unit * 0.4, 0.25, 0, Math.PI * 2);
  ctx.fill();
  return { img: canvas, unit, footX, footY };
}

/** L'ombre portée, à la forme exacte du bâtiment : chaque facette couchée sur le sol, dans le sens du soleil. */
function drawShade(ctx: CanvasRenderingContext2D, faces: V3[][], footX: number, footY: number, unit: number, over: number): void {
  ctx.fillStyle = 'rgba(22,18,10,0.34)';
  ctx.beginPath();
  for (const f of faces) {
    const at = f.map(([x, y, z]) => [footX + (x + CAST[0] * Math.max(0, y)) * unit, footY + (z + CAST[1] * Math.max(0, y)) * over * unit]);
    // Toutes tournées du même côté : sans cela, deux facettes opposées s'effaceraient l'une l'autre.
    let area = 0;
    for (let k = 0; k < at.length; k++) area += at[k][0] * at[(k + 1) % at.length][1] - at[(k + 1) % at.length][0] * at[k][1];
    if (area < 0) at.reverse();
    at.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  // (Un seul tracé, rempli d'un coup : là où deux facettes se recouvrent, l'ombre n'est pas plus noire.)
  ctx.fill();
}

/**
 * Pose un bâtiment sur la carte : pied en (x, y), `size` pixels pour une largeur de maison,
 * porte tournée vers `rot` (0 : le sud).
 */
export function drawBuilding(ctx: CanvasRenderingContext2D, culture: Culture, kind: Kind, palette: Palette, x: number, y: number, size: number, rot: number, built = 1): void {
  const turn = ((Math.round((rot / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;
  // Ce que la maison occupe vraiment sur l'écran, en pixels : c'est ce qui dit quelle finesse prendre.
  const made = sprite(culture, kind, palette, turn, size * ctx.getTransform().a);
  if (!made) return;
  const { img, unit, footX, footY } = made, k = size / unit, w = img.width, h = img.height;
  if (built >= 1) return void ctx.drawImage(img, x - footX * k, y - footY * k, w * k, h * k);
  // En chantier : on ne voit que ce qui est déjà monté, du pied vers le haut.
  const top = footY * (1 - built) * 0.75;
  ctx.drawImage(img, 0, top, w, h - top, x - footX * k, y - (footY - top) * k, w * k, (h - top) * k);
}
