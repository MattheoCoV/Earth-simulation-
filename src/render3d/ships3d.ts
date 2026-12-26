import * as THREE from 'three';
import type { TribeView } from '../agents/people';
import { CANOE, QUAY, SHIP, quays, ships, type Ship } from '../render/ships';
import type { World } from '../world/world';
import { Batch, merge, tint } from './batch';

/** Les pontons des ports et les navires, en relief (mêmes positions que sur la carte 2D, voir render/ships.ts). */
export class Ships3D {
  readonly group = new THREE.Group();
  private readonly hull: Batch;
  private readonly sail: Batch;
  private readonly band: Batch;
  private readonly furled: Batch;
  private readonly canoe: Batch;
  private readonly galley: Batch;
  private readonly shields: Batch;
  private readonly foam: Batch;
  private readonly crew: Batch;
  private readonly plank: Batch;
  private readonly batches: Batch[];
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly world: World, shadows: boolean) {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number]) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);
    // La proue est du côté +x ; longueur 1.
    this.hull = new Batch(merge([hullShape(0.3, 0.2, 118, 78, 44), box(0.05, 0.86, 0.05, 0, 0.45, 0, [92, 66, 40]), box(0.05, 0.05, 0.62, 0, 0.82, 0, [92, 66, 40]), box(0.1, 0.05, 0.27, -0.24, 0.14, 0, [150, 112, 70]), box(0.1, 0.05, 0.27, 0.2, 0.14, 0, [150, 112, 70])]), this.mat, 256, shadows);
    this.sail = new Batch(sailShape(0.24, 0.8, 0), this.mat, 256, shadows);
    this.band = new Batch(sailShape(0.44, 0.6, 0.012), this.mat, 256);
    this.furled = new Batch(tint(new THREE.CylinderGeometry(0.05, 0.05, 0.56, 6).rotateX(Math.PI / 2).translate(0, 0.8, 0), 255, 255, 255), this.mat, 256, shadows);
    // Navire de guerre : plus bas, plus étroit, un éperon à l'avant, des rames de chaque côté et des boucliers au bord.
    const oars = [-1, 1].flatMap((side) => Array.from({ length: 8 }, (_, k) => tint(new THREE.BoxGeometry(0.012, 0.012, 0.2).rotateX(side * 0.55).translate(-0.3 + k * 0.085, 0.03, side * 0.17), 150, 116, 74)));
    this.galley = new Batch(merge([hullShape(0.22, 0.16, 96, 62, 38), box(0.2, 0.035, 0.05, 0.56, 0.02, 0, [196, 150, 74]), box(0.05, 0.7, 0.05, 0, 0.4, 0, [92, 66, 40]), box(0.05, 0.05, 0.56, 0, 0.8, 0, [92, 66, 40]), ...oars]), this.mat, 256, shadows);
    this.shields = new Batch(merge([-1, 1].flatMap((side) => Array.from({ length: 6 }, (_, k) => tint(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 8).rotateX(Math.PI / 2).translate(-0.27 + k * 0.105, 0.1, side * 0.108), 255, 255, 255)))), this.mat, 256);
    this.foam = new Batch(tint(new THREE.RingGeometry(0.34, 0.5, 20).rotateX(-Math.PI / 2), 236, 243, 246), this.mat, 64);
    this.canoe = new Batch(hullShape(0.2, 0.14, 104, 74, 46), this.mat, 256, shadows);
    this.crew = new Batch(merge([-0.18, 0.14].flatMap((x) => [tint(new THREE.ConeGeometry(0.09, 0.26, 5).translate(x, 0.22, 0), 255, 255, 255), tint(new THREE.IcosahedronGeometry(0.06, 0).translate(x, 0.38, 0), 120, 84, 60)])), this.mat, 256, shadows);
    // Un mètre de ponton (longueur 1 selon x) : planches et pieux.
    const plank = [box(1, 0.16, 1, 0, 0.42, 0, [146, 112, 72])];
    for (const x of [-0.3, 0.3]) for (const z of [-0.5, 0.5]) plank.push(box(0.12, 1.1, 0.12, x, 0.2, z, [88, 62, 38]));
    this.plank = new Batch(merge(plank), this.mat, 1024, shadows);
    this.batches = [this.hull, this.sail, this.band, this.furled, this.canoe, this.galley, this.shields, this.foam, this.crew, this.plank];
    for (const b of this.batches) this.group.add(b.mesh);
  }

  update(tribes: TribeView[], cx: number, cy: number, dist: number, time: number, fleet: Ship[] = []): void {
    const { world } = this, W = world.width;
    for (const b of this.batches) b.begin();
    if (fleet.length || tribes.some((t) => t.population && (t.sea.port > 0 || t.sea.lanes.length))) {
      const near = (x: number) => x - Math.round((x - cx) / W) * W;
      const reach = Math.max(6, dist * 2.5);
      const seen = (x: number, y: number) => Math.abs(near(x) - cx) < reach && Math.abs(y - cy) < reach;
      for (const q of quays(world, tribes)) {
        if (!seen(q.x, q.y)) continue;
        const w = 0.03, step = w * 1.02, n = Math.round((QUAY * Math.min(1, q.built)) / step);
        const yaw = Math.atan2(-q.dy, q.dx);
        for (let k = -5; k < n; k++) this.plank.add(this.at(near(q.x) + q.dx * step * (k + 0.5), 0, q.y + q.dy * step * (k + 0.5), yaw, 0, w, w, w));
        // Une plate-forme au bout, où l'on charge les navires.
        if (q.built >= 1) for (const s of [-1, 1]) this.plank.add(this.at(near(q.x) + q.dx * step * (n - 0.5) - q.dy * w * s, 0, q.y + q.dy * step * (n - 0.5) + q.dx * w * s, yaw, 0, w, w, w));
      }
      // De loin, un navire à sa vraie taille ne serait qu'un point.
      const grow = Math.max(1, Math.min(4, dist / 6));
      for (const s of [...ships(world, tribes, time), ...fleet]) {
        if (!seen(s.x, s.y)) continue;
        const yaw = Math.atan2(-s.dy, s.dx);
        const L = (s.sail ? SHIP : CANOE) * grow;
        const down = s.down ?? 0;
        if (down > 0) this.foam.add(this.at(near(s.x), 0.004, s.y, yaw, 0, L * (1 + down), 1, L * (0.6 + down)));
        // Un navire qui coule se couche sur le flanc, l'avant sous l'eau.
        this.at(near(s.x), 0.002 - 0.55 * L * down, s.y, yaw, s.roll * 0.06 + 1.1 * down, L, L, L, -0.5 * down);
        if (s.war) {
          this.galley.add(this.m);
          this.shields.add(this.m, ...s.color);
          if (s.sail === 'hissée') this.sail.add(this.m, 236, 224, 196), this.band.add(this.m, ...s.color);
          else if (s.sail) this.furled.add(this.m, ...s.color);
          continue;
        }
        if (!s.sail) {
          this.canoe.add(this.m);
          this.crew.add(this.m, ...s.color);
          continue;
        }
        this.hull.add(this.m);
        if (s.sail === 'hissée') {
          this.sail.add(this.m, 236, 224, 196);
          this.band.add(this.m, ...s.color);
        } else this.furled.add(this.m, ...s.color);
      }
    }
    for (const b of this.batches) b.end();
  }

  private at(x: number, y: number, z: number, yaw: number, roll: number, sx: number, sy: number, sz: number, pitch = 0): THREE.Matrix4 {
    this.q.setFromEuler(this.e.set(roll, yaw, pitch));
    return this.m.compose(this.p.set(x, y, z), this.q, this.s.set(sx, sy, sz));
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.mat.dispose();
  }
}

/** Une coque relevée à la proue et à la poupe, longue de 1 selon x. */
function hullShape(beam: number, depth: number, r: number, g: number, b: number): THREE.BufferGeometry {
  const N = 8;
  const pos: number[] = [], idx: number[] = [];
  for (let k = 0; k <= N; k++) {
    const u = (k / N) * 2 - 1;
    const half = (beam / 2) * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.4));
    const top = depth * 0.6 + 0.16 * Math.abs(u) ** 3, keel = -depth * 0.4 * (1 - u * u) + 0.06 * Math.abs(u) ** 3;
    pos.push(u / 2, top, -half, u / 2, keel, 0, u / 2, top, half, u / 2, top * 0.55, 0);
  }
  for (let k = 0; k < N; k++) {
    const a = k * 4, c = a + 4;
    for (const [p, q] of [[0, 1], [1, 2], [2, 3], [3, 0]]) idx.push(a + p, a + q, c + p, c + p, a + q, c + q);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const out = tint(geo, r, g, b);
  out.computeVertexNormals();
  return out;
}

/** Une voile carrée gonflée vers l'avant, entre deux hauteurs. */
function sailShape(y0: number, y1: number, ahead: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(0.58, y1 - y0, 4, 3).rotateY(Math.PI / 2).translate(0, (y0 + y1) / 2, 0);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let k = 0; k < p.count; k++) {
    const u = p.getZ(k) / 0.29, v = (p.getY(k) - 0.52) / 0.28;
    p.setX(k, 0.03 + ahead + 0.14 * (1 - u * u) * Math.max(0, 1 - v * v));
  }
  const out = tint(g, 255, 255, 255);
  out.computeVertexNormals();
  return out;
}
