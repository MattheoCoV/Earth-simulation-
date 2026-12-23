import * as THREE from 'three';
import type { TribeView } from '../agents/people';
import { BEAST_MILL, BEAST_RING, BEAST_SIZE, MILL_SIZE, WHEEL, beastTurn, wheelSpot, wheelTurn } from '../render/mills';
import { Batch, merge, tint } from './batch';
import type { Heights } from './heights';
import { beastShape } from './market3d';

/** La roue des moulins à eau et la meule à âne, en relief (voir render/mills.ts). La maison du moulin, elle, est un bâtiment comme un autre. */
export class Mills3D {
  readonly group = new THREE.Group();
  private readonly wheel: Batch;
  private readonly stone: Batch;
  private readonly beam: Batch;
  private readonly ass: Batch;
  private readonly batches: Batch[];
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly axle = new THREE.Vector3(1, 0, 0);
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly width: number, private readonly heights: Heights, shadows: boolean) {
    const wood = (g: THREE.BufferGeometry, k = 1) => tint(g, 124 * k, 90 * k, 56 * k);
    const { r, w, paddles } = WHEEL, parts: THREE.BufferGeometry[] = [wood(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6).rotateZ(Math.PI / 2).translate(-0.12, 0, 0), 0.8)];
    for (const x of [-w / 2, w / 2]) parts.push(wood(new THREE.TorusGeometry(r * 0.86, 0.022, 4, 20).rotateY(Math.PI / 2).translate(x, 0, 0), 0.85));
    for (let k = 0; k < paddles; k++) {
      const a = (k / paddles) * Math.PI * 2;
      parts.push(wood(new THREE.BoxGeometry(w, r * 0.34, 0.018).translate(0, r * 0.9, 0).rotateX(a), 1.15));
      for (const x of [-w / 2, w / 2]) parts.push(wood(new THREE.BoxGeometry(0.02, r * 0.86, 0.026).translate(x, r * 0.43, 0).rotateX(a)));
    }
    this.wheel = new Batch(merge(parts), this.mat, 64, shadows);
    // Le cône fixe, et la meule en sablier posée dessus ; hauteur 1.
    const cone = (r0: number, r1: number, y0: number, y1: number, c: number) => tint(new THREE.CylinderGeometry(r1, r0, y1 - y0, 12).translate(0, (y0 + y1) / 2, 0), 116 * c, 109 * c, 101 * c);
    this.stone = new Batch(merge([cone(0.46, 0.44, 0, 0.22, 1.1), cone(0.37, 0.19, 0.22, 0.6, 0.8), cone(0.19, 0.35, 0.6, 1, 0.95)]), this.mat, 64, shadows);
    // Le bras va du centre vers la bête (+x), longueur 1.
    this.beam = new Batch(wood(new THREE.BoxGeometry(1.3, 0.06, 0.06).translate(0.35, 0, 0)), this.mat, 64, shadows);
    this.ass = new Batch(beastShape('ane'), this.mat, 64, shadows);
    this.batches = [this.wheel, this.stone, this.beam, this.ass];
    for (const b of this.batches) this.group.add(b.mesh);
  }

  update(tribes: TribeView[], cx: number, cy: number, dist: number, time: number): void {
    for (const b of this.batches) b.begin();
    if (dist < 14)
      for (const t of tribes) {
        const x = t.campX - Math.round((t.campX - cx) / this.width) * this.width, y = t.campY, reach = Math.max(4, dist * 2.5);
        if (!t.population || Math.abs(x - cx) > reach || Math.abs(y - cy) > reach) continue;
        const { mill } = t;
        if (mill.built >= 0.7) {
          const [wx, wy] = wheelSpot(mill.rot, MILL_SIZE), hx = x + mill.x, hy = y + mill.y;
          this.q.setFromAxisAngle(this.up, mill.rot).multiply(this.spin.setFromAxisAngle(this.axle, wheelTurn(t, time)));
          // À la hauteur de la maison, pas du lit de la rivière.
          this.p.set(hx + wx, Math.max(0.003, this.heights.at(hx, hy)) + WHEEL.y * MILL_SIZE, hy + wy);
          this.wheel.add(this.m.compose(this.p, this.q, this.s.setScalar(MILL_SIZE)));
        }
        if (mill.beast) {
          const mx = x + BEAST_MILL[0], my = y + BEAST_MILL[1], a = beastTurn(t, time), h = this.heights.at(mx, my), L = BEAST_SIZE;
          this.stone.add(this.m.compose(this.p.set(mx, h, my), this.q.identity(), this.s.setScalar(L)));
          this.q.setFromAxisAngle(this.up, -a);
          this.beam.add(this.m.compose(this.p.set(mx, h + L * 0.62, my), this.q, this.s.set(BEAST_RING, L, L)));
          // Il avance dans le sens où l'angle grandit.
          this.q.setFromAxisAngle(this.up, -a - Math.PI / 2);
          this.p.set(mx + Math.cos(a) * BEAST_RING, 0, my + Math.sin(a) * BEAST_RING);
          this.p.y = this.heights.at(this.p.x, this.p.z);
          this.ass.add(this.m.compose(this.p, this.q, this.s.setScalar(L)));
        }
      }
    for (const b of this.batches) b.end();
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.mat.dispose();
  }
}
