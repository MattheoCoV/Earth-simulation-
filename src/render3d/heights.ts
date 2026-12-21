import type { World } from '../world/world';

/** Hauteur (en cases) d'un mètre d'altitude : le relief est exagéré pour se lire de loin comme de près. */
export const HEIGHT_PER_METER = 0.0011;
/** Petit saut au niveau de la mer, pour un rivage net. */
const SHORE_STEP = 0.02;

/** Hasard reproductible (0..1) à partir de deux entiers. */
export function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * Le relief en 3D : une grille de hauteurs tirée des altitudes de la carte
 * (`res` points par case : 1 en mode léger, 2 en haute qualité, lissés entre les cases).
 * La même grille sert au maillage du terrain et à poser les arbres, les camps et les habitants dessus.
 */
export class Heights {
  /** Colonnes (une de plus que la largeur, pour le raccord est-ouest) et lignes (une de marge en haut et en bas). */
  readonly cols: number;
  readonly rows: number;
  readonly data: Float32Array;
  readonly W: number;
  readonly H: number;

  constructor(
    readonly world: World,
    readonly res: number,
  ) {
    const { width: W, height: H } = world;
    this.W = W;
    this.H = H;
    this.cols = W * res + 1;
    this.rows = H * res + 2;
    this.data = new Float32Array(this.cols * this.rows);
    const elev = (x: number, y: number) => {
      const yy = y < 0 ? 0 : y >= H ? H - 1 : y;
      return toHeight(world.elevation[yy * W + (((x % W) + W) % W)]);
    };
    for (let j = 0; j < this.rows; j++) {
      // Position du point en cases (les altitudes sont connues au centre des cases).
      const fy = (j - 1 + 0.5) / res - 0.5;
      const y0 = Math.floor(fy), ty = fy - y0;
      for (let i = 0; i < this.cols; i++) {
        const fx = (i + 0.5) / res - 0.5;
        const x0 = Math.floor(fx), tx = fx - x0;
        let h: number;
        if (res === 1) h = elev(x0, y0);
        else {
          // Lissage de Catmull-Rom entre les 16 cases voisines.
          const row = (y: number) => cubic(elev(x0 - 1, y), elev(x0, y), elev(x0 + 1, y), elev(x0 + 2, y), tx);
          // Comme sur la carte 2D, c'est l'altitude lissée qui décide où passe la côte : elle n'a plus la forme des cases.
          h = cubic(row(y0 - 1), row(y0), row(y0 + 1), row(y0 + 2), ty);
        }
        this.data[j * this.cols + i] = h;
      }
    }
  }

  /** Position (en cases) du point de grille (i, j). */
  gx(i: number): number {
    return (i + 0.5) / this.res;
  }
  gy(j: number): number {
    return (j - 0.5) / this.res;
  }

  /** Hauteur du sol au point (x, y) de la carte, exactement sur les triangles du maillage. */
  at(x: number, y: number): number {
    const { res, cols, rows, W } = this;
    let u = (((x % W) + W) % W) * res - 0.5;
    if (u < 0) u += W * res;
    let v = y * res + 0.5;
    if (v < 0) v = 0;
    if (v > rows - 1.001) v = rows - 1.001;
    const i = Math.min(cols - 2, Math.floor(u)), j = Math.floor(v);
    const fx = u - i, fy = v - j;
    const d = this.data;
    const a = d[j * cols + i], b = d[j * cols + i + 1], c = d[(j + 1) * cols + i], e = d[(j + 1) * cols + i + 1];
    return fx + fy < 1 ? a + (b - a) * fx + (c - a) * fy : e + (c - e) * (1 - fx) + (b - e) * (1 - fy);
  }
}

export function toHeight(elevation: number): number {
  return elevation >= 0 ? SHORE_STEP + elevation * HEIGHT_PER_METER : -SHORE_STEP + elevation * HEIGHT_PER_METER;
}

function cubic(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}
