import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * De quoi bâtir sur la Lune : quelques matières, des formes simples, et une façon de les coller ensemble.
 * Chaque bâtiment est décrit pièce par pièce, puis fondu en une seule forme par matière : un téléphone en dessine vingt sans peiner.
 */
export type Stuff3 = 'coque' | 'creme' | 'poussiere' | 'or' | 'metal' | 'noir' | 'panneau' | 'vitre' | 'serre' | 'feuille' | 'terre' | 'brique' | 'glace' | 'ville' | 'lampe' | 'bois' | 'pomme' | 'roche' | 'toile' | 'bulle';

export interface Palette {
  mats: Record<Stuff3, THREE.Material>;
  /** Les fenêtres, et les lampes : de 0 (éteintes) à 1. */
  glow(k: number): void;
  dispose(): void;
}

/** Les arêtes vives s'annoncent par une transparence nulle (voir makePixelPass, dans view3d.ts). */
const edged = <M extends THREE.Material>(m: M): M => {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 0.0;');
  };
  return m;
};

export function palette(color: [number, number, number]): Palette {
  const town = new THREE.Color(`rgb(${color.join(',')})`), paint = (c: number, more: THREE.MeshLambertMaterialParameters = {}) => edged(new THREE.MeshLambertMaterial({ color: c, ...more }));
  const vitre = new THREE.MeshLambertMaterial({ color: 0x4a5a66, emissive: 0xffb95e, emissiveIntensity: 0 }), lampe = new THREE.MeshLambertMaterial({ color: 0x9a4a34, emissive: 0xff6a3a, emissiveIntensity: 0.6 });
  const serre = new THREE.MeshLambertMaterial({ color: 0xd8efe0, transparent: true, opacity: 0.24, emissive: 0xd49cff, emissiveIntensity: 0, depthWrite: false });
  const bulle = new THREE.MeshLambertMaterial({ color: 0xdcecf4, transparent: true, opacity: 0.2, emissive: 0xffd9a0, emissiveIntensity: 0, depthWrite: false });
  const mats: Record<Stuff3, THREE.Material> = {
    coque: paint(0xe8e2d4), creme: paint(0xc9c0ac), poussiere: new THREE.MeshLambertMaterial({ color: 0x928d85 }), or: paint(0xc8953a), metal: paint(0x8d939a), noir: paint(0x2b2e35),
    panneau: paint(0x24406e, { emissive: 0x0a1a38, emissiveIntensity: 0.6 }), vitre, serre, bulle, feuille: new THREE.MeshLambertMaterial({ color: 0x5d8d44, emissive: 0x24401a, emissiveIntensity: 0.5 }), terre: new THREE.MeshLambertMaterial({ color: 0x5f4632 }), brique: paint(0x5d5955),
    glace: new THREE.MeshLambertMaterial({ color: 0xbfe4f2, emissive: 0x2a5a70, emissiveIntensity: 0.55 }), ville: edged(new THREE.MeshLambertMaterial({ color: town.clone().lerp(new THREE.Color(0xffffff), 0.12), emissive: town, emissiveIntensity: 0.08 })), lampe,
    bois: paint(0x7d5b3c), pomme: new THREE.MeshLambertMaterial({ color: 0xc0392b, emissive: 0x5a140e, emissiveIntensity: 0.6 }), roche: new THREE.MeshLambertMaterial({ color: 0x7c7871 }), toile: paint(0xd9cba8),
  };
  return {
    mats,
    glow: (k) => {
      vitre.emissiveIntensity = 2.6 * k;
      lampe.emissiveIntensity = 0.5 + 2.4 * k;
      serre.emissiveIntensity = 0.42 * k;
      bulle.emissiveIntensity = 0.32 * k;
    },
    dispose: () => Object.values(mats).forEach((m) => m.dispose()),
  };
}

type V3 = [number, number, number];
/** Un bâtiment en cours d'assemblage. */
export class Kit {
  private readonly bits = new Map<Stuff3, THREE.BufferGeometry[]>();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  add(g: THREE.BufferGeometry, stuff: Stuff3, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: V3 | number = 1): this {
    const s: V3 = typeof scale === 'number' ? [scale, scale, scale] : scale, flat = g.index ? g.toNonIndexed() : g;
    flat.applyMatrix4(this.m.compose(new THREE.Vector3(...at), this.q.setFromEuler(this.e.set(...turn)), new THREE.Vector3(...s)));
    if (flat !== g) g.dispose();
    const list = this.bits.get(stuff) ?? [];
    list.push(flat);
    this.bits.set(stuff, list);
    return this;
  }
  box(stuff: Stuff3, w: number, h: number, d: number, at: V3, turn: V3 = [0, 0, 0]): this {
    return this.add(new THREE.BoxGeometry(w, h, d), stuff, [at[0], at[1] + h / 2, at[2]], turn);
  }
  /** Un cylindre debout, posé à cette hauteur. */
  tube(stuff: Stuff3, r0: number, r1: number, h: number, at: V3, turn: V3 = [0, 0, 0], seg = 14): this {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, seg), stuff, [at[0], at[1] + (turn[0] || turn[2] ? 0 : h / 2), at[2]], turn);
  }
  /** Une demi-boule. */
  dome(stuff: Stuff3, r: number, at: V3, tall = 1, seg = 18, part = 0.5): this {
    return this.add(new THREE.SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, Math.PI * part), stuff, at, [0, 0, 0], [1, tall, 1]);
  }
  ball(stuff: Stuff3, r: number, at: V3, seg = 8): this {
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(5, seg - 2)), stuff, at);
  }
  ring(stuff: Stuff3, r: number, thick: number, at: V3, turn: V3 = [Math.PI / 2, 0, 0], seg = 24): this {
    return this.add(new THREE.TorusGeometry(r, thick, 5, seg), stuff, at, turn);
  }
  /** Une assiette creuse, que l'on voit des deux côtés. */
  bowl(stuff: Stuff3, r: number, part: number, at: V3, turn: V3): this {
    for (const inside of [false, true]) {
      const g = new THREE.SphereGeometry(inside ? r * 0.985 : r, 24, 6, 0, Math.PI * 2, 0, Math.PI * part).toNonIndexed();
      if (inside) for (const name of ['position', 'normal', 'uv'] as const) {
        const a = g.getAttribute(name), n = a.itemSize, v = a.array as Float32Array;
        for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) [v[(i + 1) * n + k], v[(i + 2) * n + k]] = [v[(i + 2) * n + k], v[(i + 1) * n + k]];
        if (name === 'normal') for (let i = 0; i < v.length; i++) v[i] = -v[i];
      }
      this.add(g, stuff, at, turn);
    }
    return this;
  }
  /** Un tuyau d'un point à l'autre. */
  pipe(stuff: Stuff3, r: number, a: V3, b: V3, seg = 7): this {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg).toNonIndexed();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(g, stuff, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }

  /** Jusqu'où cela monte. */
  tall(): number {
    let top = 0;
    for (const list of this.bits.values()) for (const g of list) {
      const at = g.getAttribute('position');
      for (let i = 0; i < at.count; i++) top = Math.max(top, at.getY(i));
    }
    return top;
  }

  /** `upTo` : un chantier ne montre que ce qui est déjà monté, du bas vers le haut. */
  build(p: Palette, shadows: boolean, upTo = Infinity): THREE.Group {
    const out = new THREE.Group();
    for (const [stuff, list] of this.bits) {
      let g = mergeGeometries(list)!;
      for (const x of list) x.dispose();
      if (upTo < Infinity) g = below(g, upTo);
      const mesh = new THREE.Mesh(g, p.mats[stuff]), clear = stuff === 'serre' || stuff === 'bulle';
      mesh.castShadow = shadows && !clear;
      mesh.receiveShadow = shadows && !clear;
      if (clear) mesh.renderOrder = 3;
      out.add(mesh);
    }
    return out;
  }
}
/** Les seuls triangles qui commencent sous cette hauteur. */
function below(g: THREE.BufferGeometry, h: number): THREE.BufferGeometry {
  const keep: number[] = [], pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i += 3) if (Math.max(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)) <= h + 0.05) keep.push(i, i + 1, i + 2);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal'] as const) {
    const from = g.getAttribute(name), to = new Float32Array(keep.length * 3);
    keep.forEach((i, k) => to.set([from.getX(i), from.getY(i), from.getZ(i)], 3 * k));
    out.setAttribute(name, new THREE.BufferAttribute(to, 3));
  }
  g.dispose();
  return out;
}
export function clearGroup(g: THREE.Object3D): void {
  g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  g.removeFromParent();
}
