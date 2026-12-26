import * as THREE from 'three';
import { beastTurns, hasWheel } from '../render/ages';
import type { PeopleView, TribeView } from '../agents/people';
import { sizeOfMonument } from '../render/civic';
import { BEAST_MILL, BEAST_RING, BEAST_SIZE, MILL_SIZE, SAILS, WHEEL, YARD_TURN, beastTurn, hasSails, sailTurn, wheelSpot, wheelTurn } from '../render/mills';
import { Batch, merge, tint } from './batch';
import type { Heights } from './heights';
import { beastShape } from './market3d';

/** Le pied d'un grand bâtiment : le coin le plus bas, pour qu'aucun ne flotte. */
export function groundUnder(heights: Heights, x: number, y: number, size: number): number {
  const h = size * 0.7;
  return Math.max(0.003, Math.min(heights.at(x, y), heights.at(x - h, y - h), heights.at(x + h, y - h), heights.at(x - h, y + h), heights.at(x + h, y + h)));
}

/** Une usine ne suit pas la pente : on lui fait une terrasse. Le niveau de sa cour, et le point le plus bas du terrain autour. */
export function terrace(heights: Heights, x: number, y: number, size: number): { top: number; low: number } {
  let top = 0.003, low = Infinity;
  for (const a of [-0.9, 0, 0.9])
    for (const b of [-0.8, 0, 0.8]) {
      const h = heights.at(x + (a * Math.cos(YARD_TURN) + b * Math.sin(YARD_TURN)) * size, y + (b * Math.cos(YARD_TURN) - a * Math.sin(YARD_TURN)) * size);
      (top = Math.max(top, h)), (low = Math.min(low, h));
    }
  // À mi-pente : le haut est creusé dans la colline, le bas tenu par un mur.
  return { top: low + (top - low) * 0.5 + 0.002, low };
}

/** La roue des moulins à eau et la meule à âne, en relief (voir render/mills.ts). La maison du moulin, elle, est un bâtiment comme un autre. */
export class Mills3D {
  readonly group = new THREE.Group();
  private readonly wheel: Batch;
  private readonly stone: Batch;
  private readonly beam: Batch;
  private readonly ass: Batch;
  private readonly sails: Batch;
  private readonly mats: Batch;
  private readonly batches: Batch[];
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly axle = new THREE.Vector3(1, 0, 0);
  private readonly face = new THREE.Vector3(0, 0, 1);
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
    // Quatre ailes de toile sur leurs lattes, face à +z ; et six nattes debout autour d'un axe.
    const cloth = (g: THREE.BufferGeometry) => tint(g, 236, 226, 202), R = SAILS.moulinpivot.r, arms: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2, turned = (g: THREE.BufferGeometry) => arms.push(g.rotateZ(a));
      turned(cloth(new THREE.BoxGeometry(R - 0.2, 0.18, 0.012).translate((R + 0.2) / 2, 0.1, 0)));
      turned(wood(new THREE.BoxGeometry(R, 0.035, 0.035).translate(R / 2, 0, 0.012), 0.8));
      for (const x of [0.2, 0.4, 0.6, R]) turned(wood(new THREE.BoxGeometry(0.018, 0.2, 0.024).translate(x, 0.1, 0.006), 0.8));
    }
    this.sails = new Batch(merge(arms), this.mat, 64, shadows);
    const r2 = SAILS.moulinperse.r, reed: THREE.BufferGeometry[] = [wood(new THREE.CylinderGeometry(0.025, 0.025, 0.74, 6).translate(0, 0.36, 0))];
    for (let k = 0; k < 6; k++) reed.push(tint(new THREE.BoxGeometry(r2 * 0.85, 0.62, 0.02).translate(r2 * 0.575, 0.31, 0).rotateY((k / 6) * Math.PI * 2), 206, 178, 120));
    this.mats = new Batch(merge(reed), this.mat, 32, shadows);
    this.batches = [this.wheel, this.stone, this.beam, this.ass, this.sails, this.mats];
    for (const b of this.batches) this.group.add(b.mesh);
  }

  /** `low` : la hauteur du sol sous un monument, la même que pour ses murs. */
  update(tribes: TribeView[], monuments: PeopleView['monuments'], cx: number, cy: number, dist: number, time: number): void {
    for (const b of this.batches) b.begin();
    if (dist < 14)
      for (const m of monuments) {
        if (!hasSails(m.form) || m.built < 1 || m.ruin) continue;
        const x = m.x - Math.round((m.x - cx) / this.width) * this.width, reach = Math.max(4, dist * 2.5);
        if (Math.abs(x - cx) > reach || Math.abs(m.y - cy) > reach) continue;
        const S = SAILS[m.form], size = sizeOfMonument(m), turn = sailTurn(m.x, tribes[m.tribe].besieged >= 0, time);
        this.q.setFromAxisAngle(this.up, YARD_TURN);
        this.p.set(x + Math.sin(YARD_TURN) * S.z * size, groundUnder(this.heights, x, m.y, size) + S.y * size, m.y + Math.cos(YARD_TURN) * S.z * size);
        this.q.multiply(this.spin.setFromAxisAngle(S.upright ? this.up : this.face, S.upright ? -turn : turn));
        (S.upright ? this.mats : this.sails).add(this.m.compose(this.p, this.q, this.s.setScalar(size)));
      }
    if (dist < 14)
      for (const t of tribes) {
        const x = t.campX - Math.round((t.campX - cx) / this.width) * this.width, y = t.campY, reach = Math.max(4, dist * 2.5);
        if (!t.population || Math.abs(x - cx) > reach || Math.abs(y - cy) > reach) continue;
        const { mill } = t;
        if (mill.built >= 0.7 && hasWheel(t)) {
          const [wx, wy] = wheelSpot(mill.rot, MILL_SIZE), hx = x + mill.x, hy = y + mill.y;
          this.q.setFromAxisAngle(this.up, mill.rot).multiply(this.spin.setFromAxisAngle(this.axle, wheelTurn(t, time)));
          // À la hauteur de la maison, pas du lit de la rivière.
          this.p.set(hx + wx, Math.max(0.003, this.heights.at(hx, hy)) + WHEEL.y * MILL_SIZE, hy + wy);
          this.wheel.add(this.m.compose(this.p, this.q, this.s.setScalar(MILL_SIZE)));
        }
        if (beastTurns(t)) {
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
