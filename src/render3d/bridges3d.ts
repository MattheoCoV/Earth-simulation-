import * as THREE from 'three';
import { BRIDGE_WIDTH, GAP, bridgeLength } from '../render/bridges';
import type { BridgeView } from '../society/bridges';
import { Batch, merge, tint } from './batch';
import type { Heights } from './heights';

const PLANKS = 14;

/** Les ponts en relief : des planches sur des piles, ou une arche de pierre (mêmes positions que sur la carte 2D). */
export class Bridges3D {
  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly plank: Batch;
  private readonly pile: Batch;
  private readonly arch: Batch;
  private readonly half: Batch;
  private readonly batches: Batch[];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly heights: Heights, shadows: boolean) {
    this.plank = new Batch(merge([box(0.9, 0.14, 1, 0, 0, 0, 255), box(1.05, 0.12, 0.07, 0, 0.42, -0.47, 190), box(1.05, 0.12, 0.07, 0, 0.42, 0.47, 190), box(0.1, 0.42, 0.07, 0, 0.2, -0.47, 190), box(0.1, 0.42, 0.07, 0, 0.2, 0.47, 190)]), this.mat, 1024, shadows);
    this.pile = new Batch(box(1, 1, 1, 0, -0.5, 0, 255), this.mat, 512, shadows);
    this.arch = new Batch(merge([wall(-0.5, 0.5, 0, 1, false), wall(-0.5, 0.5, -0.46, 0.09, true), wall(-0.5, 0.5, 0.46, 0.09, true)]), this.mat, 64, shadows);
    this.half = new Batch(merge([wall(-0.5, -GAP / 2, 0, 1, false), wall(-0.5, -GAP / 2, -0.46, 0.09, true), wall(-0.5, -GAP / 2, 0.46, 0.09, true)]), this.mat, 128, shadows);
    this.batches = [this.plank, this.pile, this.arch, this.half];
    for (const b of this.batches) this.group.add(b.mesh);
  }

  update(bridges: BridgeView[], W: number, cx: number, cy: number, dist: number): void {
    for (const b of this.batches) b.begin();
    const reach = Math.max(6, dist * 2.5);
    for (const b of dist < 30 ? bridges : []) {
      const x = b.x - Math.round((b.x - cx) / W) * W;
      if (Math.abs(x - cx) > reach || Math.abs(b.y - cy) > reach) continue;
      const L = bridgeLength(b), yaw = Math.atan2(-b.dy, b.dx), at = (k: number) => this.heights.at(x + b.dx * k, b.y + b.dy * k);
      const y = Math.max((at(-L / 2) + at(L / 2)) / 2, at(0)) + 0.006;
      const done = b.cut ? 1 - GAP : b.built;
      if (b.stone) {
        const w = BRIDGE_WIDTH * 1.15, h = Math.min(0.16, 0.5 * L);
        if (done >= 1) this.arch.add(this.at(x, y, b.y, yaw, L, h, w), 190, 181, 163);
        else {
          const k = b.cut ? 1 : 0.35 + 0.65 * done;
          for (const turn of [0, Math.PI]) this.half.add(this.at(x, y, b.y, yaw + turn, L, h * k, w), 182, 172, 154);
        }
        continue;
      }
      const step = L / PLANKS;
      for (let k = 0; k < PLANKS; k++) {
        const u = (k + 0.5) / PLANKS - 0.5;
        if (0.5 - Math.abs(u) > done / 2) continue;
        const burnt = b.cut && 0.5 - Math.abs(u) > done / 2 - 0.09, c = burnt ? 52 : 150 + 14 * ((k * 7) % 3);
        this.plank.add(this.at(x + b.dx * u * L, y + 0.006 + (burnt ? -0.004 : 0), b.y + b.dy * u * L, yaw, step, step * 0.9 + 0.006, BRIDGE_WIDTH), c, c * 0.77, c * 0.5);
      }
      for (const u of [-0.24, 0, 0.24])
        for (const s of [-1, 1]) this.pile.add(this.at(x + b.dx * u * L - b.dy * s * BRIDGE_WIDTH * 0.42, y + 0.008, b.y + b.dy * u * L + b.dx * s * BRIDGE_WIDTH * 0.42, yaw, 0.007, 0.05, 0.007), 96, 72, 48);
    }
    for (const b of this.batches) b.end();
  }

  private at(x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number): THREE.Matrix4 {
    return this.m.compose(this.p.set(x, y, z), this.q.setFromAxisAngle(this.up, yaw), this.s.set(sx, sy, sz));
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.mat.dispose();
  }
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, c, c);

/** Un pan de l'arche, de `a` à `b` le long du pont (longueur, hauteur et largeur 1) ; ou son parapet, plus haut et plein. */
function wall(a: number, b: number, z: number, thick: number, rail: boolean): THREE.BufferGeometry {
  const top = (x: number) => 0.34 * (1 - (2 * x) ** 2) + (rail ? 0.13 : 0);
  // Le dessous : une voûte ronde au milieu, la pile pleine au bord.
  const under = (x: number) => (rail ? top(x) - 0.2 : Math.abs(x) < 0.33 ? -0.36 + 0.5 * Math.sqrt(1 - (x / 0.33) ** 2) : -0.4);
  const N = 18, shape = new THREE.Shape(), xs = Array.from({ length: N + 1 }, (_, k) => a + ((b - a) * k) / N);
  xs.forEach((x, k) => (k ? shape.lineTo(x, top(x)) : shape.moveTo(x, top(x))));
  for (const x of xs.reverse()) shape.lineTo(x, under(x));
  shape.closePath();
  const c = rail ? 255 : 226;
  return tint(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, z - thick / 2), c, c, c);
}
