import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Heights } from './heights';

/** Beaucoup d'exemplaires d'une même forme (un seul appel de dessin), replacés à chaque image. */
export class Batch {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly color = new THREE.Color();

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, private readonly capacity: number, shadows = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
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
    this.mesh.setColorAt(this.n, this.color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace));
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
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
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
