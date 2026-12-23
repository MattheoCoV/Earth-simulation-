import * as THREE from 'three';
import type { TribeView } from '../agents/people';
import { ARCHES, aqueductPath, ditchColor, ditches } from '../render/canals';
import type { FieldPlan } from '../render/fields';
import { Batch, merge, tint } from './batch';
import type { Heights } from './heights';

/** Hauteur de l'aqueduc et distance entre deux piles, en cases. */
const TALL = 0.075, STEP = 0.06;
/** Au ras du sol, la rigole couverte dépasse à peine. */
const LOW = 0.006;

/** Les canaux posés sur le relief, et les arches des aqueducs (voir render/canals.ts). */
export class Canals3D {
  readonly group = new THREE.Group();
  private readonly water = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private readonly stone = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly sheets = new Map<number, { key: string; mesh: THREE.Mesh }>();
  private readonly pier: Batch;
  private readonly deck: Batch;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly width: number, private readonly heights: Heights, shadows: boolean) {
    // Une pile, hauteur 1 ; puis une travée d'une pile à l'autre (le long de x), avec son arc dessous et l'eau dessus.
    this.pier = new Batch(merge([tint(new THREE.BoxGeometry(0.016, 1, 0.026).translate(0, 0.5, 0), 178, 164, 136)]), this.stone, 1024, shadows);
    const arc: THREE.BufferGeometry[] = [tint(new THREE.BoxGeometry(1, 0.014, 0.03).translate(0, 0.004, 0), 196, 182, 152), tint(new THREE.BoxGeometry(1, 0.003, 0.012).translate(0, 0.0125, 0), 92, 150, 176)];
    for (const x of [-0.36, 0.36]) arc.push(tint(new THREE.BoxGeometry(0.16, 0.012, 0.024).translate(x, -0.008, 0), 168, 154, 126));
    this.deck = new Batch(merge(arc), this.stone, 1024, shadows);
    this.group.add(this.pier.mesh, this.deck.mesh);
  }

  /** @param farmed les villages dont les champs sont visibles, avec leur plan. */
  update(farmed: [TribeView, FieldPlan][], tribes: TribeView[], cx: number, cy: number, dist: number): void {
    const seen = new Set<number>();
    for (const [t, plan] of farmed) {
      if (t.id < 0 || t.water.canal < 0.05) continue;
      const list = ditches(t, plan);
      if (!list.length) continue;
      seen.add(t.id);
      const key = `${plan.key}/${t.water.from}/${Math.ceil(t.water.canal * 10)}/${t.water.flowing}`;
      let sheet = this.sheets.get(t.id);
      if (sheet?.key !== key) {
        this.drop(t.id);
        sheet = { key, mesh: new THREE.Mesh(this.ribbons(t, plan), this.water) };
        sheet.mesh.frustumCulled = false;
        this.sheets.set(t.id, sheet);
        this.group.add(sheet.mesh);
      }
      sheet.mesh.position.x = Math.round((cx - t.campX) / this.width) * this.width;
    }
    for (const id of [...this.sheets.keys()]) if (!seen.has(id)) this.drop(id);

    this.pier.begin();
    this.deck.begin();
    if (dist < 40)
      for (const t of tribes) {
        if (!t.population || t.water.aqueduct < 0.03) continue;
        const x = t.campX - Math.round((t.campX - cx) / this.width) * this.width, far = Math.max(9, dist * 2.5);
        if (Math.abs(x - cx) > far || Math.abs(t.campY - cy) > far) continue;
        this.arches(t, x, t.campY);
      }
    this.pier.end();
    this.deck.end();
  }

  /**
   * L'eau ne remonte jamais : en partant de la ville, le canal est posé sur ses arches, puis rejoint le sol dès que la colline
   * monte assez. Il ne repasse sur des arches que pour franchir un creux.
   */
  private arches(t: TribeView, x: number, y: number): void {
    const path = aqueductPath(t), spots: { px: number; py: number; a: number }[] = [];
    let left = 0;
    for (let k = 0; k + 1 < path.length; k++) {
      const [ax, ay] = path[k], [bx, by] = path[k + 1], len = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax);
      for (; left < len; left += STEP) spots.push({ px: x + ax + ((bx - ax) * left) / len, py: y + ay + ((by - ay) * left) / len, a });
      left -= len;
    }
    let deck = -1;
    for (let k = spots.length - 1; k >= 0; k--) {
      const { px, py, a } = spots[k], h = Math.max(0, this.heights.at(px, py)), far = Math.hypot(px - x, py - y) - t.reach;
      // Loin de la ville, rien n'oblige à rester haut : le canal redescend doucement jusqu'à toucher terre.
      deck = deck < 0 ? h + TALL : Math.max(h + LOW, Math.min(h + TALL * 1.7, far > ARCHES ? deck - 0.006 : deck));
      if (far < ARCHES * 0.7) deck = Math.max(deck, h + TALL * 0.8);
      this.q.setFromAxisAngle(this.up, -a);
      if (deck - h > 0.022) this.pier.add(this.m.compose(this.p.set(px, h - 0.01, py), this.q, this.s.set(1, deck - h + 0.01, 1)));
      this.deck.add(this.m.compose(this.p.set(px, deck, py), this.q, this.s.set(STEP * 1.1, 1, 1)));
    }
  }

  private ribbons(t: TribeView, plan: FieldPlan): THREE.BufferGeometry {
    const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
    const [r, g, b] = ditchColor(t);
    // Les bords de terre d'abord, l'eau par-dessus.
    for (const [wide, lift, color] of [[1.9, 0.002, [112, 92, 62]], [1, 0.0035, [r, g, b]]] as [number, number, number[]][]) {
      c.setRGB(color[0] / 255, color[1] / 255, color[2] / 255, THREE.SRGBColorSpace);
      for (const d of ditches(t, plan)) {
        const start = pos.length / 3;
        d.path.forEach(([x, y], k) => {
          const [ax, ay] = d.path[Math.max(0, k - 1)], [bx, by] = d.path[Math.min(d.path.length - 1, k + 1)], l = Math.hypot(bx - ax, by - ay) || 1;
          const w = Math.max(0.009, d.w0 + ((d.w1 - d.w0) * k) / d.path.length) * wide * 0.5, nx = (-(by - ay) / l) * w, ny = ((bx - ax) / l) * w;
          for (const s of [-1, 1]) {
            const px = t.campX + x + nx * s, py = t.campY + y + ny * s;
            pos.push(px, Math.max(0, this.heights.at(px, py)) + lift, py);
            col.push(c.r, c.g, c.b);
          }
          const i = start + k * 2;
          if (k) idx.push(i - 2, i - 1, i, i, i - 1, i + 1);
        });
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  private drop(id: number): void {
    const sheet = this.sheets.get(id);
    if (!sheet) return;
    this.group.remove(sheet.mesh);
    sheet.mesh.geometry.dispose();
    this.sheets.delete(id);
  }

  dispose(): void {
    for (const id of [...this.sheets.keys()]) this.drop(id);
    this.pier.dispose();
    this.deck.dispose();
    this.water.dispose();
    this.stone.dispose();
  }
}
