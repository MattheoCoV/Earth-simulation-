import * as THREE from 'three';
import type { GroundId } from '../../moon/ground';

/**
 * Un morceau de Lune, rond comme une assiette, posé dans le ciel noir. Le relief et les cratères viennent du numéro de l'endroit :
 * la même base a toujours les mêmes collines.
 */
export const RADIUS = 13;
const TAU = Math.PI * 2;

export function dice(seed: number, k: number): number {
  let h = Math.imul(seed ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function noise(seed: number, x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), d = (a: number, b: number) => dice(seed + a * 7919, b + 5000);
  return (d(i, j) * (1 - u) + d(i + 1, j) * u) * (1 - v) + (d(i, j + 1) * (1 - u) + d(i + 1, j + 1) * u) * v;
}

export interface Crater {
  x: number;
  z: number;
  r: number;
  deep: number;
}
export interface Patch {
  height(x: number, z: number): number;
  craters: Crater[];
  mesh: THREE.Mesh;
  rocks: THREE.InstancedMesh;
  skirt: THREE.Mesh;
  paint: THREE.CanvasTexture;
  dispose(): void;
}
const TONE: Record<GroundId, [number, number, number]> = { glace: [140, 142, 148], mer: [116, 115, 118], plateau: [170, 161, 146], crete: [178, 172, 158], tunnel: [146, 137, 128] };

/** `flat` : les places où l'on bâtit, et leur rayon. `tracks` : les chemins que l'on a faits à force d'y passer. */
export function makePatch(seed: number, ground: GroundId, flat: [number, number, number][], tracks: { pts: [number, number][]; feet: boolean }[], shadows: boolean, fine: boolean): Patch {
  const craters: Crater[] = [];
  const clear = (x: number, z: number, r: number) => flat.every(([fx, fz, fr]) => Math.hypot(fx - x, fz - z) > fr + r * 0.9);
  // Le grand trou d'où l'on tire la glace, toujours à la même place (voir PLACES dans models.ts).
  if (ground === 'glace') craters.push({ x: -8, z: -4.4, r: 3.1, deep: 1.5 });
  for (let k = 0; k < 60 && craters.length < (ground === 'mer' ? 13 : 22); k++) {
    const a = TAU * dice(seed, 100 + k * 3), d = 3 + (RADIUS - 3.4) * Math.sqrt(dice(seed, 101 + k * 3)), r = 0.25 + 1.5 * dice(seed, 102 + k * 3) ** 3, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (clear(x, z, r) && craters.every((c) => Math.hypot(c.x - x, c.z - z) > c.r * 0.8 + r)) craters.push({ x, z, r, deep: r * 0.42 });
  }
  const rough = ground === 'mer' ? 0.55 : ground === 'plateau' ? 1.5 : 0.9;
  const height = (x: number, z: number): number => {
    const d = Math.hypot(x, z);
    let h = rough * (noise(seed, x * 0.24 + 40, z * 0.24 + 40) - 0.45) + 0.22 * rough * (noise(seed + 1, x * 0.8 + 40, z * 0.8 + 40) - 0.5);
    // Des collines au fond : une crête, un pays de pierres, ou le flanc d'une vieille coulée.
    if (ground === 'crete') h += 2.3 * smooth(6.2, 11, -z * 0.8 + x * 0.35 + 1.2 * noise(seed + 2, x * 0.5 + 9, 3));
    else if (ground === 'plateau') h += 1.5 * smooth(7.5, 12, d) * noise(seed + 2, x * 0.36 + 20, z * 0.36 + 20) * (z < 2 ? 1 : 0.25);
    else if (ground === 'tunnel') h += 2 * smooth(6.6, 9.4, -z + 0.5 * x);
    for (const [fx, fz, fr] of flat) h *= 1 - smooth(fr * 1.5, fr * 0.8, Math.hypot(fx - x, fz - z));
    for (const c of craters) {
      const q = Math.hypot(c.x - x, c.z - z) / c.r;
      if (q < 1.7) h += q < 1 ? c.deep * (q * q * 1.25 - 1) : c.deep * 0.25 * (1 - smooth(1, 1.7, q));
    }
    return h;
  };

  const rings = fine ? 64 : 44, seg = fine ? 160 : 112, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  pos.push(0, height(0, 0), 0);
  uv.push(0.5, 0.5);
  const edge = (a: number) => RADIUS * (0.965 + 0.05 * noise(seed + 3, 30 + Math.cos(a) * 3, 30 + Math.sin(a) * 3));
  for (let i = 1; i <= rings; i++) for (let j = 0; j < seg; j++) {
    const a = (j / seg) * TAU, d = (i / rings) * edge(a), x = Math.cos(a) * d, z = Math.sin(a) * d;
    pos.push(x, height(x, z), z);
    uv.push(0.5 + x / (2 * RADIUS * 1.02), 0.5 + z / (2 * RADIUS * 1.02));
    const at = (r: number, s: number) => (r === 0 ? 0 : 1 + (r - 1) * seg + (s % seg));
    if (i === 1) idx.push(0, at(1, j + 1), at(1, j));
    else idx.push(at(i - 1, j), at(i - 1, j + 1), at(i, j), at(i - 1, j + 1), at(i, j + 1), at(i, j));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const paint = new THREE.CanvasTexture(paintGround(seed, ground, craters, tracks, fine ? 1536 : 1024));
  paint.colorSpace = THREE.SRGBColorSpace;
  paint.flipY = false;
  paint.anisotropy = 4;
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: paint }));
  mesh.receiveShadow = shadows;
  mesh.castShadow = shadows;

  // La tranche : de la roche en couches, de plus en plus étroite vers le bas.
  const sp: number[] = [], si: number[] = [], sc: number[] = [], [tr, tg, tb] = TONE[ground].map((v) => (v / 255) ** 2.2), levels = 7;
  for (let l = 0; l <= levels; l++) for (let j = 0; j <= seg; j++) {
    const a = ((j % seg) / seg) * TAU, top = edge(a), k = l / levels, d = top * (1 - 0.72 * k ** 1.5) * (1 - 0.05 * noise(seed + 9, (j % seg) * 0.55, l * 1.7) * (l ? 1 : 0)), x = Math.cos(a) * d, z = Math.sin(a) * d;
    sp.push(x, l ? -0.35 - k * 6.4 - 0.9 * noise(seed + 10, (j % seg) * 0.4, l) : height(Math.cos(a) * top, Math.sin(a) * top), z);
    const shade = (l % 2 ? 0.5 : 0.66) * (1 - 0.5 * k);
    sc.push(tr * shade, tg * shade, tb * shade);
    if (l && j) {
      const n = seg + 1, q = l * n + j;
      si.push(q - n - 1, q - n, q - 1, q - n, q, q - 1);
    }
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  sg.setIndex(si);
  sg.computeVertexNormals();
  const skirt = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }));

  const count = (ground === 'plateau' ? 210 : ground === 'mer' ? 70 : 130) * (fine ? 1 : 0.6), rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: new THREE.Color(`rgb(${TONE[ground].map((v) => Math.round(v * 0.86)).join(',')})`), flatShading: true }), Math.round(count));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let placed = 0;
  for (let k = 0; placed < rocks.count && k < rocks.count * 4; k++) {
    const a = TAU * dice(seed, 900 + k * 4), d = (RADIUS - 0.5) * Math.sqrt(dice(seed, 901 + k * 4)), x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.05 + 0.34 * dice(seed, 902 + k * 4) ** 4;
    if (!clear(x, z, s)) continue;
    e.set(dice(seed, 903 + k * 4) * 6, k, k * 1.7);
    m.compose(new THREE.Vector3(x, height(x, z) + s * 0.25, z), q.setFromEuler(e), new THREE.Vector3(s, s * 0.75, s * 0.9));
    rocks.setMatrixAt(placed++, m);
  }
  rocks.count = placed;
  rocks.castShadow = rocks.receiveShadow = shadows;
  return {
    height, craters, mesh, rocks, skirt, paint,
    dispose: () => {
      for (const o of [mesh, rocks, skirt]) (o.geometry.dispose(), (o.material as THREE.Material).dispose(), o.removeFromParent());
      rocks.dispose();
      paint.dispose();
    },
  };
}

/** La poussière garde tout : les cratères, les traces de roues et les pas. */
function paintGround(seed: number, ground: GroundId, craters: Crater[], tracks: { pts: [number, number][]; feet: boolean }[], size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!, [r, gr, b] = TONE[ground], S = size / (2 * RADIUS * 1.02), X = (x: number) => size / 2 + x * S;
  const img = g.createImageData(size, size);
  // (Le grain se calcule quatre fois plus gros, et s'étire : c'est de la poussière.)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i - size / 2) / S, z = (j - size / 2) / S, n = 0.8 + 0.22 * noise(seed + 4, x * 0.5 + 50, z * 0.5 + 50) + 0.1 * noise(seed + 5, x * 2.4 + 50, z * 2.4 + 50) + 0.05 * (((i * 7 + j * 13) ^ (i * j)) & 7) / 7, k = 4 * (j * size + i);
    (img.data[k] = r * n), (img.data[k + 1] = gr * n), (img.data[k + 2] = b * n), (img.data[k + 3] = 255);
  }
  g.putImageData(img, 0, 0);
  for (const q of craters) {
    const fade = g.createRadialGradient(X(q.x), X(q.z), 0, X(q.x), X(q.z), q.r * 2.3 * S);
    fade.addColorStop(0, ground === 'glace' && q.r > 2.5 ? 'rgba(120,170,200,0.55)' : 'rgba(40,38,40,0.34)');
    fade.addColorStop(0.36, 'rgba(50,48,50,0.2)');
    fade.addColorStop(0.45, 'rgba(255,250,238,0.3)');
    fade.addColorStop(1, 'rgba(255,250,238,0)');
    g.fillStyle = fade;
    g.fillRect(X(q.x) - q.r * 2.4 * S, X(q.z) - q.r * 2.4 * S, q.r * 4.8 * S, q.r * 4.8 * S);
  }
  g.lineCap = g.lineJoin = 'round';
  for (const t of tracks) {
    if (t.pts.length < 2) continue;
    const off = t.feet ? 0.07 : 0.24;
    for (const side of [-1, 1]) {
      g.beginPath();
      t.pts.forEach(([x, z], k) => {
        const [ax, az] = t.pts[Math.max(0, k - 1)], [bx, bz] = t.pts[Math.min(t.pts.length - 1, k + 1)], l = Math.hypot(bx - ax, bz - az) || 1, px = x - ((bz - az) / l) * off * side, pz = z + ((bx - ax) / l) * off * side;
        k ? g.lineTo(X(px), X(pz)) : g.moveTo(X(px), X(pz));
      });
      g.setLineDash(t.feet ? [0.1 * S, 0.24 * S] : []);
      g.lineDashOffset = side > 0 ? 0.17 * S : 0;
      g.strokeStyle = 'rgba(38,35,36,0.42)';
      g.lineWidth = (t.feet ? 0.09 : 0.13) * S;
      g.stroke();
    }
  }
  g.setLineDash([]);
  return c;
}
