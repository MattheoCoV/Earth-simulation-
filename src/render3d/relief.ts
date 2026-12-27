import * as THREE from 'three';
import { hash } from '../core/hash';
import { Mat, MAT_COUNT, TEX, TEX_ONE, textures } from '../render/materials';

/**
 * Le relief des matières. Un bruit calculé (rien n'est téléchargé) donne une hauteur à chaque point ; on en tire
 * une carte de relief (de quel côté penche la surface) et une carte de rugosité (mate comme la terre, luisante comme la vitre).
 * Les cartes se répètent sans raccord. Quatre canaux : pente en x, pente en y, rugosité, hauteur.
 */

/** Les sols, dans l'ordre de la texture. */
export enum Ground {
  Grass,
  Soil,
  Rock,
  Sand,
  Snow,
}
export const GROUND_COUNT = 5;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const wrap = (i: number, n: number) => ((i % n) + n) % n;

/** Bruit de gradient (Perlin), de -1 à 1, qui se répète tous les `n` pas. */
export function perlin(u: number, v: number, n: number, seed: number): number {
  const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const corner = (i: number, j: number) => {
    const a = hash(wrap(x0 + i, n) + wrap(y0 + j, n) * 997, seed) * Math.PI * 2;
    return Math.cos(a) * (fx - i) + Math.sin(a) * (fy - j);
  };
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = corner(0, 0), b = corner(1, 0), c = corner(0, 1), d = corner(1, 1);
  return (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * 1.5;
}

/** Plusieurs bruits de plus en plus fins, additionnés. `ridged` : des crêtes au lieu de bosses. */
function layers(u: number, v: number, n: number, octaves: number, seed: number, ridged = false): number {
  let sum = 0, amp = 0.5;
  for (let k = 0; k < octaves; k++, n *= 2, amp *= 0.5) {
    const p = perlin(u, v, n, seed + k);
    sum += amp * (ridged ? 1 - 2 * Math.abs(p) : p);
  }
  return sum;
}

/** Cailloux ou dalles : distances aux deux graines les plus proches, et numéro de la plus proche (0..1). */
function cells(u: number, v: number, n: number, seed: number): [number, number, number] {
  const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y);
  let near = 9, next = 9, id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const k = wrap(x0 + i, n) + wrap(y0 + j, n) * 997, d = Math.hypot(x0 + i + hash(k, seed) - x, y0 + j + hash(k, seed + 1) - y);
      if (d < near) (next = near), (near = d), (id = hash(k, seed + 2));
      else if (d < next) next = d;
    }
  return [near, next, id];
}

/** Hauteur (0..1 environ) et rugosité d'un point de sol. */
function groundAt(g: Ground, u: number, v: number): [number, number] {
  switch (g) {
    case Ground.Grass: {
      // Des touffes serrées, et des brins couchés par le vent.
      const tuft = cells(u, v, 22, 301), blades = perlin(u * 1, v * 1, 64, 302);
      const h = 0.5 + 0.35 * layers(u, v, 5, 3, 303) + 0.3 * (0.5 - tuft[0]) + 0.16 * blades;
      return [h, 0.86 + 0.1 * (1 - h)];
    }
    case Ground.Soil: {
      // De la terre : des mottes, et quelques cailloux plus lisses.
      const stone = cells(u, v, 17, 311), pebble = stone[2] > 0.72 ? smooth(0.42, 0.12, stone[0]) : 0;
      const h = 0.42 + 0.42 * layers(u, v, 6, 5, 313) + 0.4 * pebble;
      return [h, 0.95 - 0.3 * pebble];
    }
    case Ground.Rock: {
      // Des strates et des fissures : le bruit est tordu par un autre bruit, puis fendu en blocs.
      const wx = u + 0.05 * layers(u, v, 4, 3, 321), wy = v + 0.05 * layers(u, v, 4, 3, 325), c = cells(wx, wy, 7, 327);
      const crack = smooth(0.0, 0.14, c[1] - c[0]);
      const h = (0.34 + 0.3 * layers(wx, wy, 4, 5, 330, true) + 0.26 * c[2]) * (0.55 + 0.45 * crack);
      return [h, 0.66 + 0.28 * (1 - crack) + 0.08 * layers(u, v, 24, 2, 336)];
    }
    case Ground.Sand: {
      // Les rides du vent, qui se rejoignent et se séparent, et le grain.
      const bend = 0.09 * layers(u, v, 3, 3, 341), ripple = 0.5 + 0.5 * Math.sin((v + bend) * Math.PI * 2 * 14);
      const h = 0.4 + 0.32 * ripple * (0.65 + 0.7 * layers(u, v, 4, 2, 345)) + 0.08 * perlin(u, v, 64, 347);
      return [h, 0.84 - 0.1 * ripple];
    }
    default: {
      // Une neige soufflée : de longues bosses douces, et des grains qui brillent.
      const h = 0.5 + 0.5 * layers(u, v, 3, 4, 351);
      return [h, 0.5 + 0.2 * hash(Math.floor(u * 128) + Math.floor(v * 128) * 997, 356)];
    }
  }
}

/** Force du relief de chaque sol. */
const DEPTH = [0.045, 0.05, 0.085, 0.03, 0.035];

/** Écrit une carte (pente, rugosité, hauteur) à partir des hauteurs ; `depth` : la hauteur en côtés de texture. */
function emboss(out: Uint8Array, at: number, size: number, h: Float32Array, rough: Float32Array, depth: number): void {
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = y * size + x, dx = (h[y * size + ((x + 1) % size)] - h[y * size + wrap(x - 1, size)]) * 0.5 * size * depth, dy = (h[((y + 1) % size) * size + x] - h[wrap(y - 1, size) * size + x]) * 0.5 * size * depth;
      const l = Math.hypot(dx, dy, 1), o = at + k * 4;
      out[o] = Math.round((0.5 - (0.5 * dx) / l) * 255);
      out[o + 1] = Math.round((0.5 - (0.5 * dy) / l) * 255);
      out[o + 2] = Math.round(clamp01(rough[k]) * 255);
      out[o + 3] = Math.round(clamp01(h[k]) * 255);
    }
}

/** Les cartes de tous les sols, à la suite. */
export function groundReliefs(size: number): Uint8Array {
  const out = new Uint8Array(size * size * 4 * GROUND_COUNT), h = new Float32Array(size * size), r = new Float32Array(size * size);
  for (let g = 0; g < GROUND_COUNT; g++) {
    for (let k = 0; k < h.length; k++) [h[k], r[k]] = groundAt(g, ((k % size) + 0.5) / size, (Math.floor(k / size) + 0.5) / size);
    emboss(out, g * size * size * 4, size, h, r, DEPTH[g]);
  }
  return out;
}

/** Rugosité et force du relief de chaque matière de bâtiment (la vitre, elle, est lisse : voir plus bas). */
const FINISH: Record<number, [number, number]> = {
  [Mat.Plain]: [0.82, 0.02], [Mat.Thatch]: [0.95, 0.05], [Mat.Daub]: [0.92, 0.035], [Mat.Adobe]: [0.93, 0.04], [Mat.Logs]: [0.8, 0.055], [Mat.Planks]: [0.76, 0.035],
  [Mat.Stone]: [0.78, 0.045], [Mat.Turf]: [0.95, 0.05], [Mat.Leaf]: [0.7, 0.05], [Mat.Hide]: [0.72, 0.03], [Mat.Felt]: [0.96, 0.02], [Mat.Sticks]: [0.84, 0.055],
  [Mat.Brick]: [0.84, 0.03], [Mat.Sheet]: [0.42, 0.04], [Mat.Slab]: [0.8, 0.02], [Mat.Facade]: [0.82, 0.03], [Mat.Curtain]: [0.5, 0.02], [Mat.Cells]: [0.4, 0.012], [Mat.Tiles]: [0.52, 0.05],
};

let built: Uint8Array | null = null;
/** Le relief des bâtiments, tiré de leurs propres textures (voir materials.ts) : les joints se creusent, les tuiles bombent. */
export function buildingReliefs(): Uint8Array {
  if (built) return built;
  const src = textures(), out = new Uint8Array(src.length), n = TEX * TEX, h = new Float32Array(n), r = new Float32Array(n);
  for (let m = 0; m < MAT_COUNT; m++) {
    const [rough, depth] = FINISH[m] ?? FINISH[Mat.Daub], glazed = m === Mat.Facade || m === Mat.Curtain;
    for (let k = 0; k < n; k++) {
      const o = (m * n + k) * 4, light = src[o + 1] / TEX_ONE, glass = glazed && src[o + 3] > 127;
      // Le clair ressort et le sombre se creuse, sauf pour la brique, dont les joints sont clairs. Une vitre est en retrait, et plane.
      h[k] = glass ? 0.2 : m === Mat.Brick ? (light > 1.16 ? 0.25 : 0.4 + 0.4 * light) : clamp01(light * 0.72);
      const grain = perlin((k % TEX) / TEX, Math.floor(k / TEX) / TEX, 32, m + 400);
      r[k] = glass ? 0.1 : rough + 0.08 * grain + 0.1 * (0.72 - h[k]);
    }
    emboss(out, m * n * 4, TEX, h, r, depth);
  }
  return (built = out);
}

function stack(data: Uint8Array, size: number, count: number): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, size, size, count);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
const grounds = new Map<number, Uint8Array>();
export function groundTexture(size: number): THREE.DataArrayTexture {
  let data = grounds.get(size);
  if (!data) grounds.set(size, (data = groundReliefs(size)));
  return stack(data, size, GROUND_COUNT);
}
export const buildingTexture = (): THREE.DataArrayTexture => stack(buildingReliefs(), TEX, MAT_COUNT);

/** Penche une normale de l'écran selon une carte posée à plat sur le monde (x vers l'est, y vers le sud). */
export const RELIEF_GLSL = /* glsl */ `
precision highp sampler2DArray;
vec3 lean(vec3 n, vec2 s) {
  vec3 t = (viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz, b = (viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;
  t = normalize(t - n * dot(n, t));
  b = normalize(b - n * dot(n, b));
  return normalize(n + t * s.x + b * s.y);
}
`;

/** Le relief partagé par une vue : les cartes du sol, et l'eau de pluie qui le fait luire. */
export class Relief {
  readonly tex: { value: THREE.DataArrayTexture };
  /** 0 : sec ; 1 : il pleut depuis un moment. */
  readonly wet = { value: 0 };

  /** `fine` : deux tailles de détail au lieu d'une, et des cartes plus nettes. */
  constructor(readonly fine: boolean) {
    this.tex = { value: groundTexture(fine ? 256 : 128) };
  }

  /** Donne le relief d'un sol à ce qui est posé dessus (champ, chemin, place). Une carte de `size` cases de côté. */
  lay(mat: THREE.Material, ground: Ground, size: number, force: number): void {
    const before = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      before.call(mat, sh, r);
      sh.uniforms.tGround = this.tex;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLaid;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLaid = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vLaid;\n${RELIEF_GLSL}\nuniform sampler2DArray tGround;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{\n  vec4 g = texture(tGround, vec3(vLaid * ${(1 / size).toFixed(4)}, ${ground}.0));\n  normal = lean(normal, (g.xy * 2.0 - 1.0) * ${force.toFixed(2)});\n  diffuseColor.rgb *= 0.8 + 0.4 * g.a;\n}`);
    };
    mat.customProgramCacheKey = () => `sol/${ground}/${size}/${force}`;
  }

  dispose(): void {
    this.tex.value.dispose();
  }
}

/** Un nuage de bruit qui se répète, pour les nappes de brume (voir rays.ts). */
export function mistTexture(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let k = 0; k < size * size; k++) data.fill(Math.round(clamp01(0.5 + 0.8 * layers(((k % size) + 0.5) / size, (Math.floor(k / size) + 0.5) / size, 4, 4, 361)) * 255), k * 4, k * 4 + 4);
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
