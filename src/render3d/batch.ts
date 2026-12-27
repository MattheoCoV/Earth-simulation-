import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Plot } from '../render/fields';
import type { Park } from '../render/pavement';
import { FLAT, type Lane } from '../render/village';
import type { Heights } from './heights';

/** Beaucoup d'exemplaires d'une même forme (un seul appel de dessin), replacés à chaque image. */
/** Les couleurs de l'écran, converties d'avance pour la lumière : des milliers de fois par image, le calcul exact coûtait cher. */
const LIGHT = Float32Array.from({ length: 4081 }, (_, k) => new THREE.Color().setRGB(k / 4080, 0, 0, THREE.SRGBColorSpace).r);
export const linear = (v: number): number => (v <= 255 ? LIGHT[Math.max(0, Math.round(v * 16))] : ((v / 255 + 0.055) / 1.055) ** 2.4);

export class Batch {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly color = new THREE.Color();
  /** Montré même vide pendant les premières images : ses matériaux se préparent tout de suite, pas au moment où il sert. */
  private young = 3;

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, private readonly capacity: number, shadows = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = shadows;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Crée tout de suite le tableau des couleurs (sinon le matériau est recompilé à la première couleur).
    this.mesh.setColorAt(0, this.color.setRGB(1, 1, 1));
  }

  begin(): void {
    this.n = 0;
  }

  /** Couleur donnée en sRGB 0..255. */
  add(m: THREE.Matrix4, r = 255, g = 255, b = 255): void {
    if (this.n >= this.capacity) return;
    this.mesh.setMatrixAt(this.n, m);
    this.mesh.setColorAt(this.n, this.color.setRGB(linear(r), linear(g), linear(b)));
    this.n++;
  }

  /** Valeurs passées telles quelles au matériau (pas des couleurs : par exemple une transparence). */
  addRaw(m: THREE.Matrix4, a: number, b: number, c: number): void {
    if (this.n >= this.capacity) return;
    this.mesh.setMatrixAt(this.n, m);
    this.mesh.setColorAt(this.n, this.color.setRGB(a, b, c));
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0 || this.young-- > 0;
    if (!this.n) return;
    // On n'envoie que ce qui sert, pas toute la place réservée.
    for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor]) if (a) a.clearUpdateRanges(), a.addUpdateRange(0, this.n * a.itemSize), (a.needsUpdate = true);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

/** Donne une couleur (sRGB 0..255) à tous les sommets d'une forme. */
export function tint(g: THREE.BufferGeometry, r: number, gr: number, b: number): THREE.BufferGeometry {
  const g2 = g.index ? g.toNonIndexed() : g;
  const n = g2.getAttribute('position').count;
  const c = new THREE.Color().setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace);
  const a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) a.set([c.r, c.g, c.b], k * 3);
  g2.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g2.deleteAttribute('uv');
  return g2;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  g.computeVertexNormals();
  return g;
}

/**
 * Une tache posée sur le sol, qui épouse le relief (clairière d'un camp, champ) :
 * disque ou rectangle, dont le bord peut s'estomper.
 */
export function drape(heights: Heights, cx: number, cy: number, hw: number, hh: number, round: boolean, rgb: [number, number, number], fadeEdge: boolean): THREE.BufferGeometry {
  const N = 10;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      let u = (i / N) * 2 - 1, v = (j / N) * 2 - 1;
      let edge = Math.max(Math.abs(u), Math.abs(v));
      if (round) {
        // Carré → disque.
        const l = Math.hypot(u, v) || 1;
        u = (u / l) * edge;
        v = (v / l) * edge;
      }
      const x = cx + u * hw, y = cy + v * hh;
      pos.push(x, heights.at(x, y) + 0.0015, y);
      edge = fadeEdge ? Math.min(1, (1 - edge) * 2.2) : 1;
      col.push(c.r, c.g, c.b, edge);
    }
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Une forme posée sur le sol, avec une couleur (sRGB 0..255) et une transparence par sommet. */
function laid(pos: number[], col: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Les parcelles d'un village, chacune de sa couleur. */
export function drapePlots(heights: Heights, cx: number, cy: number, plots: Plot[], color: (p: Plot) => [number, number, number], smooth: (p: Plot) => boolean = () => false): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
  for (const p of plots) {
    const first = pos.length / 3, [r, g, b] = color(p);
    c.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    for (let k = 0; k < p.verts.length; k += 2) {
      const x = cx + p.verts[k], y = cy + p.verts[k + 1];
      pos.push(x, heights.at(x, y) + 0.002, y);
      col.push(c.r, c.g, c.b, 1);
    }
    for (let k = 0; k < p.quads.length; k += 4) {
      const [q, s, t, u] = [0, 1, 2, 3].map((n) => first + p.quads[k + n]);
      idx.push(q, u, s, s, u, t);
    }
    if (smooth(p)) continue;
    // Les sillons, un trait sombre entre les rangs.
    const across = [-Math.sin(p.angle) * 0.006, Math.cos(p.angle) * 0.006], shift = 0.018 / 0.006;
    for (let k = 0; k < p.furrows.length; k += 4) {
      const [ax, ay, bx, by] = p.furrows.subarray(k, k + 4), cuts = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.08));
      for (let n = 0; n <= cuts; n++) {
        for (const side of [shift - 1, shift + 1]) {
          const x = cx + ax + ((bx - ax) * n) / cuts + across[0] * side, y = cy + ay + ((by - ay) * n) / cuts + across[1] * side;
          pos.push(x, heights.at(x, y) + 0.0024, y);
          col.push(c.r * 0.55, c.g * 0.5, c.b * 0.5, 0.8);
        }
        const v = pos.length / 3;
        if (n) idx.push(v - 4, v - 3, v - 2, v - 2, v - 3, v - 1);
      }
    }
  }
  return laid(pos, col, idx);
}

/** Des rues ou des sentiers : un ruban par tronçon, avec un bout arrondi là où ils se rejoignent. */
export function drapeLanes(heights: Heights, cx: number, cy: number, lanes: Lane[], rgb: [number, number, number]): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  const put = (x: number, y: number) => {
    pos.push(cx + x, heights.at(cx + x, cy + y) + 0.003, cy + y);
    col.push(c.r, c.g, c.b, 1);
    return pos.length / 3 - 1;
  };
  for (const { pts, w } of lanes)
    for (let k = 0; k < pts.length; k++) {
      const [x, y] = pts[k], r = w[k] / 2;
      const mid = put(x, y), ring = Array.from({ length: 8 }, (_, n) => put(x + Math.cos((n * Math.PI) / 4) * r, y + Math.sin((n * Math.PI) / 4) * r));
      for (let n = 0; n < 8; n++) idx.push(mid, ring[(n + 1) % 8], ring[n]);
      if (!k) continue;
      const [ax, ay] = pts[k - 1], l = Math.hypot(x - ax, y - ay);
      if (l < 1e-6) continue;
      const nx = -(y - ay) / l, ny = (x - ax) / l, s = w[k - 1] / 2, cuts = Math.max(1, Math.ceil(l / 0.06));
      let a = put(ax + nx * s, ay + ny * s), b = put(ax - nx * s, ay - ny * s);
      for (let n = 1; n <= cuts; n++) {
        const f = n / cuts, h = s + (r - s) * f, px = ax + (x - ax) * f, py = ay + (y - ay) * f;
        const d = put(px + nx * h, py + ny * h), e = put(px - nx * h, py - ny * h);
        idx.push(a, d, b, b, d, e);
        (a = d), (b = e);
      }
    }
  return laid(pos, col, idx);
}

/** Des jardins : une haie, une pelouse, des allées, parfois un bassin (voir render/pavement.ts). */
export function drapeParks(heights: Heights, cx: number, cy: number, parks: Park[]): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
  const put = (x: number, y: number) => (pos.push(cx + x, heights.at(cx + x, cy + y) + 0.0025, cy + y), col.push(c.r, c.g, c.b, 1), pos.length / 3 - 1);
  const oval = (x: number, y: number, r: number, flat: number, rgb: [number, number, number]) => {
    c.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
    const N = 18, mid = put(x, y), rings = [0.5, 1].map((d) => Array.from({ length: N }, (_, n) => put(x + Math.cos((n * 2 * Math.PI) / N) * r * d, y + Math.sin((n * 2 * Math.PI) / N) * r * d * flat)));
    for (let n = 0; n < N; n++) {
      const m = (n + 1) % N, [a, b] = rings;
      idx.push(mid, a[m], a[n], a[n], a[m], b[n], b[n], a[m], b[m]);
    }
  };
  for (const { x, y, r, pond, turns } of parks) {
    oval(x, y, r, FLAT, [70, 92, 44]);
    oval(x, y, r - 0.006, FLAT, [104, 136, 66]);
    c.setRGB(186 / 255, 172 / 255, 140 / 255, THREE.SRGBColorSpace);
    for (const a of turns) {
      const ux = Math.cos(a), uy = Math.sin(a) * FLAT, l = Math.hypot(ux, uy), nx = (-uy / l) * 0.005, ny = (ux / l) * 0.005;
      for (let k = 0, e = 0, f = 0; k <= 8; k++) {
        const d = ((k / 8) * 2 - 1) * r, g = put(x + ux * d + nx, y + uy * d + ny), h = put(x + ux * d - nx, y + uy * d - ny);
        if (k) idx.push(e, g, f, f, g, h);
        (e = g), (f = h);
      }
    }
    if (pond) oval(x + 0.18 * r, y + 0.1 * r, 0.36 * r, 0.7, [86, 130, 150]);
  }
  return laid(pos, col, idx);
}

/** Une toile peinte (le sol d'une ville, voir render/townground.ts) posée sur le relief, de `half` cases autour de son centre. */
export function drapeCanvas(heights: Heights, cx: number, cy: number, half: number): THREE.BufferGeometry {
  const N = 40, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N, x = cx + (2 * u - 1) * half, y = cy + (2 * v - 1) * half;
      pos.push(x, heights.at(x, y) + 0.0022, y), uv.push(u, 1 - v);
    }
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Un sol foulé, sans bord net : des taches (x, y, rayon) qui s'ajoutent les unes aux autres. */
export function drapeSoil(heights: Heights, cx: number, cy: number, spots: [number, number, number][], rgb: [number, number, number], force = 1): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  for (const [x, y, r] of spots) {
    const first = pos.length / 3;
    for (const [d, a] of [[0, 0.5], [0.55, 0.32], [1, 0]])
      for (let n = 0; n < (d ? 10 : 1); n++) {
        const u = cx + x + Math.cos((n * Math.PI) / 5) * d * r, v = cy + y + Math.sin((n * Math.PI) / 5) * d * r;
        pos.push(u, heights.at(u, v) + 0.0014, v), col.push(c.r, c.g, c.b, Math.min(1, a * force));
      }
    for (let n = 0; n < 10; n++) {
      const a = first + 1 + n, b = first + 1 + ((n + 1) % 10);
      idx.push(first, b, a, a, b, a + 10, a + 10, b, b + 10);
    }
  }
  return laid(pos, col, idx);
}

/**
 * Lueur ronde d'un feu, posée sur le relief comme `drape` (elle suit la pente au lieu de s'y enfoncer).
 * La couleur des sommets donne la force de la lueur : 1 au centre, 0 au bord.
 */
export function drapeGlow(heights: Heights, cx: number, cy: number, r: number): THREE.BufferGeometry {
  const N = 14;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      let u = (i / N) * 2 - 1, v = (j / N) * 2 - 1;
      const edge = Math.max(Math.abs(u), Math.abs(v));
      const l = Math.hypot(u, v) || 1;
      u = (u / l) * edge;
      v = (v / l) * edge;
      const x = cx + u * r, y = cy + v * r;
      pos.push(x, heights.at(x, y) + 0.002, y);
      const f = (1 - edge) * (1 - edge);
      col.push(f, f, f);
    }
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
