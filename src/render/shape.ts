import { Mat, Tint } from './materials';

/**
 * De quoi assembler un bâtiment en facettes texturées (voir buildings.ts et monument-shapes.ts).
 * Repère : x vers la droite, y vers le haut, z vers la porte.
 */
export type V3 = [number, number, number];
export interface Face {
  /** Trois ou quatre sommets, et leur place dans la texture. */
  v: V3[];
  uv: [number, number][];
  /** Normale de la facette, ou une par sommet (formes rondes). */
  n: V3[];
  tint: Tint;
  mat: Mat;
}

/** Taille d'un carreau de texture, en largeur de maison. */
const TILE = 0.62;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Une forme que l'on assemble morceau par morceau. */
export class Shape {
  readonly faces: Face[] = [];

  /** Une facette plate ; `inside` est un point à l'intérieur du volume (pour savoir de quel côté est le dehors). */
  poly(v: V3[], inside: V3, tint: Tint, mat: Mat, uv?: [number, number][]): this {
    let n = unit(cross(sub(v[1], v[0]), sub(v[2], v[0])));
    if (v.length === 4 && Math.hypot(...cross(sub(v[1], v[0]), sub(v[2], v[0]))) < 1e-6) n = unit(cross(sub(v[2], v[0]), sub(v[3], v[0])));
    if (dot(n, sub(v[0], inside)) < 0) n = [-n[0], -n[1], -n[2]];
    if (!uv) {
      // Texture posée à plat : u à l'horizontale, v le long de la pente.
      const flat = Math.abs(n[1]) > 0.98;
      const u: V3 = flat ? [1, 0, 0] : unit([n[2], 0, -n[0]]);
      const w: V3 = flat ? [0, 0, -1] : unit(cross(n, u));
      uv = v.map((p) => [dot(p, u) / TILE, dot(p, w) / TILE]);
    }
    this.faces.push({ v, uv, n: [n], tint, mat });
    return this;
  }

  /** Un tronc de pyramide droit (boîte si le haut a la taille du bas), base centrée en (x, z) à la hauteur y. */
  frustum(x: number, y: number, z: number, w: number, h: number, d: number, w2: number, d2: number, tint: Tint, mat: Mat, top: [Tint, Mat] | null = [tint, mat]): this {
    const c: V3 = [x, y + h / 2, z];
    const lo = (sx: number, sz: number): V3 => [x + (sx * w) / 2, y, z + (sz * d) / 2];
    const hi = (sx: number, sz: number): V3 => [x + (sx * w2) / 2, y + h, z + (sz * d2) / 2];
    for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) this.poly([lo(ax, az), lo(bx, bz), hi(bx, bz), hi(ax, az)], c, tint, mat);
    if (top && w2 > 0.01 && d2 > 0.01) this.poly([hi(-1, 1), hi(1, 1), hi(1, -1), hi(-1, -1)], c, top[0], top[1]);
    return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: Tint, mat: Mat, top?: [Tint, Mat]): this {
    return this.frustum(x, y, z, w, h, d, w, d, tint, mat, top);
  }

  /** Une forme ronde tournée autour d'un axe vertical : profil [rayon, hauteur] de bas en haut. */
  lathe(x: number, y: number, z: number, profile: [number, number][], sides: number, tint: Tint, mat: Mat, band = false): this {
    let len = 0;
    const rMax = Math.max(...profile.map((p) => p[0]));
    // Un nombre entier de carreaux autour, pour que la texture se referme.
    const turns = Math.max(1, Math.round((Math.PI * 2 * rMax) / TILE));
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, h0] = profile[k], [r1, h1] = profile[k + 1];
      const step = Math.hypot(r1 - r0, h1 - h0);
      if (step < 1e-6) continue;
      const v0 = band ? 0 : len / TILE, v1 = band ? 1 : (len + step) / TILE;
      len += step;
      const ny = (r0 - r1) / step, nr = (h1 - h0) / step;
      for (let s = 0; s < sides; s++) {
        const a0 = (s / sides) * Math.PI * 2, a1 = ((s + 1) / sides) * Math.PI * 2;
        const at = (a: number, r: number, h: number): V3 => [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r];
        const nn = (a: number): V3 => [Math.sin(a) * nr, ny, Math.cos(a) * nr];
        const u0 = (s / sides) * turns, u1 = ((s + 1) / sides) * turns;
        const v: V3[] = [], uv: [number, number][] = [], n: V3[] = [];
        const push = (p: V3, q: [number, number], m: V3) => (v.push(p), uv.push(q), n.push(m));
        if (r0 > 1e-4) push(at(a0, r0, h0), [u0, v0], nn(a0)), push(at(a1, r0, h0), [u1, v0], nn(a1));
        else push(at(a0, 0, h0), [(u0 + u1) / 2, v0], nn((a0 + a1) / 2));
        if (r1 > 1e-4) push(at(a1, r1, h1), [u1, v1], nn(a1)), push(at(a0, r1, h1), [u0, v1], nn(a0));
        else push(at(a0, 0, h1), [(u0 + u1) / 2, v1], nn((a0 + a1) / 2));
        this.faces.push({ v, uv, n, tint, mat });
      }
    }
    return this;
  }
  drum(x: number, y: number, z: number, r: number, h: number, sides: number, tint: Tint, mat: Mat): this {
    return this.lathe(x, y, z, [[r, 0], [r, h], [0, h]], sides, tint, mat);
  }
  /** Un toit conique, avec son épaisseur de paille au bord. */
  cone(x: number, y: number, z: number, r: number, h: number, sides: number, tint: Tint, mat: Mat, edge = 0.05): this {
    return this.lathe(x, y - edge, z, [[r * 0.94, 0], [r, edge * 0.6], [r * 0.52, edge + h * 0.44], [0.015, edge + h]], sides, tint, mat);
  }
  dome(x: number, y: number, z: number, r: number, h: number, sides: number, tint: Tint, mat: Mat, rings = 5): this {
    const p: [number, number][] = [];
    for (let k = 0; k <= rings; k++) p.push([k === rings ? 0 : r * Math.cos((k / rings) * (Math.PI / 2)), h * Math.sin((k / rings) * (Math.PI / 2))]);
    return this.lathe(x, y, z, p, sides, tint, mat);
  }
  /** Une bande peinte autour d'un mur rond. */
  ringBand(x: number, y: number, z: number, r: number, h: number, sides: number): this {
    return this.lathe(x, y, z, [[r, 0], [r, h]], sides, Tint.Wall, Mat.Motif0, true);
  }

  /** Une bande peinte sur une face plane : du point a au point b, sur une hauteur h. */
  band(a: V3, b: V3, h: number, inside: V3): this {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const reps = Math.max(1, Math.round(len / (h * 2)));
    return this.poly([a, b, [b[0], b[1] + h, b[2]], [a[0], a[1] + h, a[2]]], inside, Tint.Wall, Mat.Motif0, [[0, 0], [reps, 0], [reps, 1], [0, 1]]);
  }

  /** Un poteau ou une perche, d'un point à un autre. */
  pole(a: V3, b: V3, r: number, tint: Tint = Tint.Wood, mat: Mat = Mat.Plain): this {
    const d = unit(sub(b, a));
    const s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(d, s);
    const at = (p: V3, i: number, j: number): V3 => [p[0] + (s[0] * i + t[0] * j) * r, p[1] + (s[1] * i + t[1] * j) * r, p[2] + (s[2] * i + t[2] * j) * r];
    const c: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    for (const [i, j, k, l] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) this.poly([at(a, i, j), at(a, k, l), at(b, k, l), at(b, i, j)], c, tint, mat);
    return this.poly([at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1)], c, tint, mat);
  }

  /**
   * Un toit à deux pentes, faîte le long de z : largeur w, longueur d, hauteur h au-dessus de y.
   * `lift` relève les bouts du faîte (toits en selle), `flare` allonge le faîte par rapport au bord.
   */
  gable(x: number, y: number, z: number, w: number, d: number, h: number, tint: Tint, mat: Mat, o: { lift?: number; flare?: number; end?: [Tint, Mat] | null; thick?: number; endInset?: number } = {}): this {
    const { lift = 0, flare = 0, end = [Tint.Wall, Mat.Daub], thick = 0.05, endInset = 0.06 } = o;
    const seg = lift ? 6 : 1;
    const c: V3 = [x, y - 0.2, z];
    const ridge = (s: number, dy = 0): V3 => [x, y + h + lift * (2 * s - 1) ** 2 + dy, z + (s - 0.5) * (d + flare)];
    const eave = (side: number, s: number, dy = 0): V3 => [x + (side * w) / 2, y + dy + lift * 0.25 * (2 * s - 1) ** 2, z + (s - 0.5) * d];
    for (const side of [-1, 1]) {
      const slope = Math.hypot(w / 2, h);
      for (let k = 0; k < seg; k++) {
        const s0 = k / seg, s1 = (k + 1) / seg;
        const uv: [number, number][] = [[(s0 * d) / TILE, 0], [(s1 * d) / TILE, 0], [(s1 * d) / TILE, slope / TILE], [(s0 * d) / TILE, slope / TILE]];
        this.poly([eave(side, s0), eave(side, s1), ridge(s1), ridge(s0)], c, tint, mat, uv);
        // L'épaisseur du toit, au bord.
        this.poly([eave(side, s0, -thick), eave(side, s1, -thick), eave(side, s1), eave(side, s0)], c, tint, mat);
      }
      for (const s of [0, 1]) this.poly([eave(side, s, -thick), ridge(s, -thick), ridge(s), eave(side, s)], [x, y, z], tint, mat);
    }
    if (end)
      for (const s of [0, 1]) {
        const zz = z + (s - 0.5) * (d - endInset * 2), k = 0.92;
        this.poly([[x - (w / 2) * k, y - thick * 0.5, zz], [x + (w / 2) * k, y - thick * 0.5, zz], [x, y + h * k, zz]], [x, y, z], end[0], end[1]);
      }
    return this;
  }

  /** Une porte (ou une fenêtre) sombre, avec son cadre, sur une façade tournée vers +z. */
  door(x: number, y: number, z: number, w: number, h: number, frame: Tint | null = Tint.Wood): this {
    if (frame !== null) this.box(x, y, z, w + 0.09, h + 0.05, 0.035, frame, Mat.Plain);
    return this.box(x, y + (y > 0.01 ? 0.03 : 0), z + 0.012, w, h - (y > 0.01 ? 0.01 : 0), 0.04, Tint.Dark, Mat.Plain);
  }

  /** Une échelle : deux montants et des barreaux. */
  ladder(a: V3, b: V3, w = 0.12): this {
    const n = 5;
    for (const s of [-1, 1]) this.pole([a[0] + (s * w) / 2, a[1], a[2]], [b[0] + (s * w) / 2, b[1], b[2]], 0.014);
    for (let k = 1; k < n; k++) {
      const t = k / n, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, x = a[0] + (b[0] - a[0]) * t;
      this.pole([x - w / 2, y, z], [x + w / 2, y, z], 0.012);
    }
    return this;
  }
  /** Un mât avec une bannière à la couleur de la tribu. */
  banner(x: number, y: number, z: number, h: number, w = 0.14, drop = 0.3): this {
    this.pole([x, y, z], [x, y + h, z], 0.016);
    this.poly([[x, y + h - 0.02, z], [x + w, y + h - 0.02, z + 0.02], [x + w * 0.85, y + h - drop, z + 0.03], [x, y + h - drop, z]], [x, y, z - 1], Tint.Cloth, Mat.Felt);
    return this;
  }

  /** Déplace et redimensionne tout ce qui a été assemblé jusqu'ici. */
  move(dx: number, dy: number, dz: number, scale = 1): this {
    for (const f of this.faces) f.v = f.v.map((p) => [p[0] * scale + dx, p[1] * scale + dy, p[2] * scale + dz]);
    return this;
  }
  add(o: Shape): this {
    this.faces.push(...o.faces);
    return this;
  }
  /** Quart de tour (la façade passe de +z à +x). */
  turn(): this {
    const t = (p: V3): V3 => [p[2], p[1], -p[0]];
    for (const f of this.faces) (f.v = f.v.map(t)), (f.n = f.n.map(t));
    return this;
  }
}

export const S = () => new Shape();
export const W = Tint.Wall, R = Tint.Roof, B = Tint.Wood, P = Tint.Stone, T = Tint.Trim, C = Tint.Cloth, D = Tint.Dark, O = Tint.Pale, G = Tint.Green, E = Tint.Water;
export const K = Tint.Brick, L = Tint.Slate, M = Tint.Steel, N = Tint.Concrete, X = Tint.Glass, H = Tint.White, F = Tint.Red, Y = Tint.Yellow, A = Tint.Asphalt, V = Tint.Copper;
