import * as THREE from 'three';
import type { TribeView } from '../agents/people';
import { PACK, STALL, caravans, stalls } from '../render/market';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { Batch, merge, tint } from './batch';
import type { Heights } from './heights';

/** Les étals du marché et les caravanes, en relief (mêmes positions que sur la carte 2D, voir render/market.ts). */
export class Market3D {
  readonly group = new THREE.Group();
  private readonly frame: Batch;
  private readonly cloth: Batch;
  private readonly stripe: Batch;
  private readonly goods: Batch;
  private readonly donkey: Batch;
  private readonly strap: Batch;
  private readonly robe: Batch;
  private readonly head: Batch;
  private readonly batches: Batch[];
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly world: World, private readonly heights: Heights, shadows: boolean) {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number] = [255, 255, 255]) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);
    const slope = (g: THREE.BufferGeometry) => g.rotateX(0.38).translate(0, 0.86, 0.02);
    const wood: [number, number, number] = [110, 80, 50];
    // Un étal regarde vers le sud (+z) ; largeur 1.
    this.frame = new Batch(merge([...[-0.44, 0.44].flatMap((x) => [box(0.06, 1, 0.06, x, 0.5, -0.3, wood), box(0.06, 0.72, 0.06, x, 0.36, 0.34, wood)]), box(0.86, 0.06, 0.4, 0, 0.36, 0.08, [146, 112, 72])]), this.mat, 128, shadows);
    this.cloth = new Batch(slope(tint(new THREE.BoxGeometry(1.08, 0.035, 0.86), 255, 255, 255)), this.mat, 128, shadows);
    this.stripe = new Batch(merge([-0.32, 0, 0.32].map((x) => slope(tint(new THREE.BoxGeometry(0.15, 0.045, 0.87).translate(x, 0.004, 0), 255, 255, 255)))), this.mat, 128);
    this.goods = new Batch(merge([-0.28, 0, 0.28].map((x) => tint(new THREE.IcosahedronGeometry(0.1, 0).translate(x, 0.45, 0.08), 255, 255, 255))), this.mat, 128);
    // Un âne chargé : la tête du côté +x, longueur 1.
    const hide: [number, number, number] = [128, 114, 98];
    this.donkey = new Batch(
      merge([box(0.66, 0.28, 0.24, 0, 0.5, 0, hide), ...[-0.25, 0.25].flatMap((x) => [-0.08, 0.08].map((z) => box(0.07, 0.4, 0.07, x, 0.2, z, hide))), box(0.14, 0.38, 0.14, 0.36, 0.72, 0, hide), box(0.28, 0.15, 0.14, 0.45, 0.9, 0, hide), box(0.04, 0.18, 0.03, 0.36, 1.04, 0.05, hide), box(0.04, 0.18, 0.03, 0.36, 1.04, -0.05, hide), box(0.36, 0.26, 0.17, -0.04, 0.58, 0.2, [198, 166, 112]), box(0.36, 0.26, 0.17, -0.04, 0.58, -0.2, [198, 166, 112])]),
      this.mat, 512, shadows,
    );
    this.strap = new Batch(box(0.1, 0.3, 0.6, -0.04, 0.6, 0), this.mat, 512);
    this.robe = new Batch(tint(new THREE.ConeGeometry(0.22, 0.8, 6).translate(0, 0.4, 0), 255, 255, 255), this.mat, 256, shadows);
    this.head = new Batch(merge([tint(new THREE.IcosahedronGeometry(0.13, 0).translate(0, 0.86, 0), 122, 86, 62), box(0.04, 1, 0.04, 0.26, 0.5, 0.05, wood)]), this.mat, 256, shadows);
    this.batches = [this.frame, this.cloth, this.stripe, this.goods, this.donkey, this.strap, this.robe, this.head];
    for (const b of this.batches) this.group.add(b.mesh);
  }

  update(tribes: TribeView[], cx: number, cy: number, dist: number, time: number): void {
    const W = this.world.width, waters = waterways(this.world);
    for (const b of this.batches) b.begin();
    if (dist < 14) {
      const near = (x: number) => x - Math.round((x - cx) / W) * W;
      const reach = Math.max(4, dist * 2.5);
      const seen = (x: number, y: number) => Math.abs(near(x) - cx) < reach && Math.abs(y - cy) < reach;
      for (const t of tribes) {
        if (!t.population || !t.village || !seen(t.campX, t.campY)) continue;
        for (const s of stalls(t, waters)) {
          const m = this.at(near(t.campX) + s.x, t.campY + s.y, 0, STALL);
          this.frame.add(m);
          this.cloth.add(m, ...s.cloth);
          this.stripe.add(m, 232, 222, 198);
          this.goods.add(m, ...s.goods);
        }
      }
      for (const p of caravans(tribes, W, time)) {
        if (!seen(p.x, p.y)) continue;
        const m = this.at(near(p.x), p.y, Math.atan2(-p.dy, p.dx), PACK);
        if (p.lead) this.robe.add(m, ...p.color), this.head.add(m);
        else this.donkey.add(m), this.strap.add(m, ...p.color);
      }
    }
    for (const b of this.batches) b.end();
  }

  private at(x: number, z: number, yaw: number, size: number): THREE.Matrix4 {
    this.q.setFromAxisAngle(this.up, yaw);
    return this.m.compose(this.p.set(x, this.heights.at(x, z), z), this.q, this.s.setScalar(size));
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.mat.dispose();
  }
}
