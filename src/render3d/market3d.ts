import * as THREE from 'three';
import type { TribeView } from '../agents/people';
import { PACK, STALL, type Pack, caravans, stalls } from '../render/market';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { Batch, merge, tint } from './batch';
import type { Heights } from './heights';

type Rgb = [number, number, number];
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: Rgb = [255, 255, 255]) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);

/** Un âne ou un bœuf sans charge : la tête du côté +x, longueur 1. */
export function beastShape(what: 'ane' | 'boeuf'): THREE.BufferGeometry {
  const hide: Rgb = what === 'ane' ? [128, 114, 98] : [142, 98, 64], horn: Rgb = [226, 214, 186];
  const legs = [-0.25, 0.25].flatMap((x) => [-0.08, 0.08].map((z) => box(0.07, 0.4, 0.07, x, 0.2, z, hide)));
  return merge(
    what === 'ane'
      ? [box(0.66, 0.28, 0.24, 0, 0.5, 0, hide), ...legs, box(0.14, 0.38, 0.14, 0.36, 0.72, 0, hide), box(0.28, 0.15, 0.14, 0.45, 0.9, 0, hide), box(0.04, 0.18, 0.03, 0.36, 1.04, 0.05, hide), box(0.04, 0.18, 0.03, 0.36, 1.04, -0.05, hide)]
      : [box(0.72, 0.36, 0.32, 0, 0.54, 0, hide), ...legs, box(0.26, 0.22, 0.2, 0.46, 0.62, 0, hide), box(0.04, 0.05, 0.4, 0.42, 0.76, 0, horn), box(0.04, 0.12, 0.04, 0.42, 0.82, 0.19, horn), box(0.04, 0.12, 0.04, 0.42, 0.82, -0.19, horn)],
  );
}

/** Les étals du marché et les caravanes, en relief (mêmes positions que sur la carte 2D, voir render/market.ts). */
export class Market3D {
  readonly group = new THREE.Group();
  private readonly frame: Batch;
  private readonly cloth: Batch;
  private readonly stripe: Batch;
  private readonly goods: Batch;
  private readonly tent: Batch;
  private readonly tentBands: Batch;
  private readonly donkey: Batch;
  private readonly ox: Batch;
  private readonly cart: Batch;
  private readonly cartWheels: Batch;
  private readonly strap: Batch;
  private readonly robe: Batch;
  private readonly head: Batch;
  private readonly hat: Batch;
  private readonly batches: Batch[];
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly roll = new THREE.Quaternion();
  private readonly axle = new THREE.Vector3(0, 0, 1);
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly world: World, private readonly heights: Heights, shadows: boolean) {
    const slope = (g: THREE.BufferGeometry) => g.rotateX(0.38).translate(0, 0.86, 0.02);
    const wood: [number, number, number] = [110, 80, 50];
    // Un étal regarde vers le sud (+z) ; largeur 1.
    this.frame = new Batch(merge([...[-0.44, 0.44].flatMap((x) => [box(0.06, 1, 0.06, x, 0.5, -0.3, wood), box(0.06, 0.72, 0.06, x, 0.36, 0.34, wood)]), box(0.86, 0.06, 0.4, 0, 0.36, 0.08, [146, 112, 72])]), this.mat, 128, shadows);
    this.cloth = new Batch(slope(tint(new THREE.BoxGeometry(1.08, 0.035, 0.86), 255, 255, 255)), this.mat, 128, shadows);
    this.stripe = new Batch(merge([-0.32, 0, 0.32].map((x) => slope(tint(new THREE.BoxGeometry(0.15, 0.045, 0.87).translate(x, 0.004, 0), 255, 255, 255)))), this.mat, 128);
    this.goods = new Batch(merge([-0.28, 0, 0.28].map((x) => tint(new THREE.IcosahedronGeometry(0.1, 0).translate(x, 0.45, 0.08), 255, 255, 255))), this.mat, 128);
    // Une tente de foire : huit pans, un sur deux à la couleur du marchand.
    const panel = (k: number, r = 0.5) => {
      const a = (k / 8) * Math.PI * 2, b = ((k + 1) / 8) * Math.PI * 2, g = new THREE.BufferGeometry();
      const A = [Math.cos(a) * r, 0, Math.sin(a) * r], B = [Math.cos(b) * r, 0, Math.sin(b) * r], C = [B[0] * 1.12, 0.55, B[2] * 1.12], D = [A[0] * 1.12, 0.55, A[2] * 1.12], T = [0, 1.25, 0];
      g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...C, ...B, ...A, ...D, ...C, ...D, ...T, ...C], 3));
      g.computeVertexNormals();
      return tint(g, 255, 255, 255);
    };
    this.tent = new Batch(merge([0, 2, 4, 6].map((k) => panel(k))), this.mat, 256, shadows);
    this.tentBands = new Batch(merge([...[1, 3, 5, 7].map((k) => panel(k))]), this.mat, 256, shadows);
    // Un âne et ses deux ballots.
    this.donkey = new Batch(
      merge([beastShape('ane'), box(0.36, 0.26, 0.17, -0.04, 0.58, 0.2, [198, 166, 112]), box(0.36, 0.26, 0.17, -0.04, 0.58, -0.2, [198, 166, 112])]),
      this.mat, 512, shadows,
    );
    // La charrette : timon vers l'avant (+x), caisse et sacs ; les deux roues pleines tournent à part autour de leur essieu.
    this.ox = new Batch(beastShape('boeuf'), this.mat, 256, shadows);
    const sack: Rgb = [198, 166, 112];
    this.cart = new Batch(
      merge([box(0.84, 0.06, 0.44, 0, 0.36, 0, [134, 98, 60]), ...[-0.21, 0.21].map((z) => box(0.84, 0.18, 0.04, 0, 0.46, z, [120, 86, 52])), box(0.75, 0.05, 0.05, 0.75, 0.42, 0, wood), ...[-0.25, 0, 0.24].map((x) => tint(new THREE.IcosahedronGeometry(0.17, 0).translate(x, 0.52, 0), ...sack))]),
      this.mat, 256, shadows,
    );
    this.cartWheels = new Batch(
      merge([-0.28, 0.28].flatMap((z) => [tint(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 12).rotateX(Math.PI / 2).translate(0, 0, z), 96, 68, 42), box(0.44, 0.03, 0.07, 0, 0.1, z, [58, 40, 24]), box(0.44, 0.03, 0.07, 0, -0.1, z, [58, 40, 24])])),
      this.mat, 256, shadows,
    );
    this.strap = new Batch(box(0.1, 0.3, 0.6, -0.04, 0.6, 0), this.mat, 512);
    this.robe = new Batch(tint(new THREE.ConeGeometry(0.22, 0.8, 6).translate(0, 0.4, 0), 255, 255, 255), this.mat, 256, shadows);
    this.head = new Batch(merge([tint(new THREE.IcosahedronGeometry(0.13, 0).translate(0, 0.86, 0), 122, 86, 62), box(0.04, 1, 0.04, 0.26, 0.5, 0.05, wood)]), this.mat, 256, shadows);
    // Le grand chapeau d'un pèlerin, et sa besace.
    this.hat = new Batch(merge([tint(new THREE.CylinderGeometry(0.12, 0.27, 0.07, 8).translate(0, 0.98, 0), 92, 68, 46), box(0.12, 0.16, 0.16, -0.12, 0.45, 0.16, [104, 78, 52])]), this.mat, 256, shadows);
    this.batches = [this.hat, this.frame, this.cloth, this.stripe, this.goods, this.tent, this.tentBands, this.donkey, this.ox, this.cart, this.cartWheels, this.strap, this.robe, this.head];
    for (const b of this.batches) this.group.add(b.mesh);
  }

  update(tribes: TribeView[], cx: number, cy: number, dist: number, time: number, more: Pack[] = []): void {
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
          if (s.tent) {
            this.tent.add(m, ...s.cloth);
            this.tentBands.add(m, 236, 227, 204);
            continue;
          }
          this.frame.add(m);
          this.cloth.add(m, ...s.cloth);
          this.stripe.add(m, 232, 222, 198);
          this.goods.add(m, ...s.goods);
        }
      }
      for (const p of [...caravans(tribes, W, time, waters), ...more]) {
        if (!seen(p.x, p.y)) continue;
        const m = this.at(near(p.x), p.y, Math.atan2(-p.dy, p.dx), PACK);
        if (p.what === 'marchand') this.robe.add(m, ...p.color), this.head.add(m);
        else if (p.what === 'pelerin') this.robe.add(m, ...p.color), this.head.add(m), this.hat.add(m);
        else if (p.what === 'boeuf') this.ox.add(m);
        else if (p.what === 'charrette') {
          this.cart.add(m);
          this.p.y += 0.26 * PACK;
          this.q.multiply(this.roll.setFromAxisAngle(this.axle, -p.gone / (0.26 * PACK)));
          this.cartWheels.add(this.m.compose(this.p, this.q, this.s));
        } else this.donkey.add(m), this.strap.add(m, ...p.color);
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
