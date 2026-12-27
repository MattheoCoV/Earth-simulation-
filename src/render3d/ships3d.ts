import * as THREE from 'three';
import type { TribeView } from '../agents/people';
import { QUAY, lengthOf, quays, ships, type Rig, type Ship } from '../render/ships';
import type { World } from '../world/world';
import { CRATES, FUNNELS, isSteamer, type Steamer } from '../render/steamers';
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
  private readonly tall: Record<Rig, { hull: Batch; cloth: Batch; colors: Batch; furled: Batch }>;
  private readonly iron: Record<Steamer, { hull: Batch; colors: Batch }>;
  private readonly smoke: Batch;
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
    this.tall = { caravelle: this.rigged(false, shadows), galion: this.rigged(true, shadows) };
    this.iron = { vapeur: this.steamer('vapeur', shadows), cargo: this.steamer('cargo', shadows), cuirassé: this.steamer('cuirassé', shadows), porteavions: this.steamer('porteavions', shadows), sousmarin: this.steamer('sousmarin', shadows) };
    this.smoke = new Batch(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.4, depthWrite: false }), 900);
    this.batches = [...Object.values(this.tall).flatMap((t) => Object.values(t)), ...Object.values(this.iron).flatMap((t) => Object.values(t)), this.smoke, this.hull, this.sail, this.band, this.furled, this.canoe, this.galley, this.shields, this.foam, this.crew, this.plank];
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
        const L = lengthOf(s) * grow;
        const down = s.down ?? 0;
        if (down > 0) this.foam.add(this.at(near(s.x), 0.004, s.y, yaw, 0, L * (1 + down), 1, L * (0.6 + down)));
        // Un navire qui coule se couche sur le flanc, l'avant sous l'eau.
        this.at(near(s.x), 0.002 - 0.55 * L * down, s.y, yaw, s.roll * 0.06 + 1.1 * down, L, L, L, -0.5 * down);
        if (isSteamer(s.rig)) {
          const t = this.iron[s.rig];
          t.hull.add(this.m);
          t.colors.add(this.m, ...s.color);
          if (s.sail !== 'roulée' && !down)
            for (const [a, top] of FUNNELS[s.rig])
              for (let k = 0; k < 7; k++) {
                const age = (k + ((time * 3) % 1)) / 7, d = (a - 0.75 * age) * L, r = (0.05 + 0.2 * age) * (1 - 0.6 * age * age) * L, soot = s.rig === 'cargo' ? 150 : 96;
                this.smoke.add(this.at(near(s.x) + s.dx * d, (top + 0.03 + 0.34 * age) * L, s.y + s.dy * d, 0, 0, r, r, r), soot, soot - 4, soot - 8);
              }
          continue;
        }
        if (s.rig) {
          const t = this.tall[s.rig];
          t.hull.add(this.m);
          if (s.sail === 'hissée') t.cloth.add(this.m, 238, 228, 204), t.colors.add(this.m, ...s.color);
          else t.furled.add(this.m, ...s.color);
          continue;
        }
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

  /** Un navire de haute mer : la caravelle (deux mâts, voiles en triangle) ou le galion (trois mâts, deux étages de voiles, des sabords). */
  private rigged(big: boolean, shadows: boolean) {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number]) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);
    const wood: [number, number, number] = big ? [112, 70, 38] : [122, 82, 46], pole: [number, number, number] = [88, 62, 38], deck: [number, number, number] = [172, 134, 86];
    const masts: [number, number][] = big ? [[-0.28, 0.62], [0, 0.9], [0.28, 0.74]] : [[-0.2, 0.62], [0.1, 0.8]];
    const hull = [hullShape(0.3, 0.26, ...wood), box(0.6, 0.02, 0.24, 0, 0.13, 0, deck), box(0.24, big ? 0.2 : 0.13, 0.22, -0.36, big ? 0.24 : 0.2, 0, wood), box(0.26, 0.015, 0.24, -0.36, big ? 0.345 : 0.27, 0, deck), box(0.14, 0.08, 0.16, 0.34, 0.2, 0, wood)];
    for (const [x, h] of masts) hull.push(box(0.028, h, 0.028, x, h / 2 + 0.05, 0, pole));
    hull.push(tint(new THREE.BoxGeometry(0.3, 0.02, 0.02).rotateZ(0.45).translate(0.56, 0.26, 0), ...pole));
    if (big) {
      for (const side of [-1, 1]) for (let k = 0; k < 6; k++) hull.push(box(0.035, 0.035, 0.02, -0.3 + k * 0.11, 0.075, side * (0.148 - 0.012 * Math.abs(k - 2.5)), [26, 18, 12]));
      // Les fenêtres dorées du château arrière.
      for (const z of [-0.07, 0, 0.07]) hull.push(box(0.01, 0.05, 0.04, -0.483, 0.27, z, [246, 208, 122]));
      hull.push(box(0.25, 0.014, 0.23, -0.36, 0.2, 0, [214, 170, 84]));
    }
    const cloth: THREE.BufferGeometry[] = [], colors: THREE.BufferGeometry[] = [], furled: THREE.BufferGeometry[] = [];
    masts.forEach(([x, h], k) => {
      furled.push(tint(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 5).rotateX(Math.PI / 2).translate(x, h - 0.04, 0), 255, 255, 255));
      if (!big || k === 0) {
        const s = lateen(x, h);
        (k % 2 ? colors : cloth).push(s);
      } else {
        (k === 1 ? colors : cloth).push(square(x, 0.22, h * 0.6, 0.42));
        cloth.push(square(x, h * 0.64, h, 0.32));
      }
      // La flamme, en haut du mât.
      if (k === 1) colors.push(tint(new THREE.BoxGeometry(0.16, 0.035, 0.006).translate(x - 0.08, h + 0.05, 0), 255, 255, 255));
    });
    return { hull: new Batch(merge(hull), this.mat, 256, shadows), cloth: new Batch(merge(cloth), this.mat, 256, shadows), colors: new Batch(merge(colors), this.mat, 256, shadows), furled: new Batch(merge(furled), this.mat, 256) };
  }

  /** Un navire de fer : une coque droite, des cheminées aux couleurs du pays, et selon le siècle des hublots, des tourelles ou des boîtes. */
  private steamer(kind: Steamer, shadows: boolean) {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number]) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);
    if (kind === 'sousmarin') return this.submarine(shadows);
    const deck = kind === 'porteavions', war = kind === 'cuirassé' || deck, beam = kind === 'cargo' ? 0.19 : 0.17, side: [number, number, number] = war ? [112, 118, 122] : kind === 'cargo' ? [40, 60, 74] : [42, 40, 44];
    const mast: [number, number, number] = war ? [98, 102, 104] : [92, 68, 44], pipe: [number, number, number] = war ? [116, 120, 124] : [46, 42, 42];
    const parts = [ironHull(beam, 0.1, side), ironHull(beam * 0.98, 0.03, [136, 52, 42]), box(0.8, 0.012, beam * 0.86, -0.03, 0.1, 0, war ? [150, 154, 156] : [176, 146, 104])], colors: THREE.BufferGeometry[] = [];
    if (kind === 'cargo') {
      for (let k = 0; k < 7; k++) for (const z of [-0.052, 0, 0.052]) for (let h = 0; h < 2 + ((k * 5 + (z > 0 ? 1 : 0)) % 2); h++) parts.push(box(0.088, 0.052, 0.049, -0.2 + k * 0.095, 0.132 + h * 0.055, z, CRATES[(k * 3 + h * 2 + (z > 0 ? 1 : z < 0 ? 4 : 0)) % CRATES.length]));
      parts.push(box(0.12, 0.2, 0.16, -0.38, 0.2, 0, [236, 234, 228]), box(0.124, 0.03, 0.17, -0.38, 0.27, 0, [62, 76, 90]));
    } else if (deck) {
      // Une piste qui dépasse de partout, un îlot sur le côté, et des avions aux ailes repliées.
      parts.push(box(0.8, 0.05, 0.16, 0, 0.13, 0, [98, 104, 108]), box(1.04, 0.022, 0.25, 0.005, 0.166, 0, [72, 74, 78]), box(0.94, 0.003, 0.008, 0, 0.179, -0.03, [214, 206, 180]), box(0.15, 0.12, 0.045, 0.03, 0.235, 0.09, [138, 144, 148]), box(0.12, 0.028, 0.048, 0.03, 0.262, 0.09, [54, 64, 72]));
      for (const [x, z] of [[-0.42, -0.07], [-0.33, 0.06], [-0.24, -0.07], [-0.15, 0.06], [0.22, 0.07], [0.32, -0.08], [0.41, 0.07]]) parts.push(box(0.075, 0.016, 0.014, x, 0.19, z, [172, 178, 170]), box(0.022, 0.006, 0.075, x + 0.008, 0.193, z, [160, 166, 158])), colors.push(tint(new THREE.BoxGeometry(0.014, 0.024, 0.004).translate(x - 0.032, 0.206, z), 255, 255, 255));
    } else {
      parts.push(box(war ? 0.44 : 0.56, 0.07, 0.1, war ? -0.02 : 0.02, 0.14, 0, war ? [158, 162, 164] : [238, 232, 216]));
      if (!war) for (const z of [-0.052, 0.052]) for (let k = 0; k < 8; k++) parts.push(box(0.03, 0.022, 0.003, -0.22 + k * 0.067, 0.145, z, [62, 58, 56]));
      for (const x of war ? [-0.14, 0.2] : [-0.34, 0.36]) parts.push(tint(new THREE.CylinderGeometry(0.007, 0.01, 0.36, 5).translate(x, 0.28, 0), ...mast));
      if (war) for (const [x, d] of [[0.31, 1], [-0.33, -1]]) {
        parts.push(tint(new THREE.CylinderGeometry(0.05, 0.055, 0.05, 10).translate(x, 0.13, 0), 124, 128, 132));
        for (const z of [-0.018, 0.018]) parts.push(tint(new THREE.CylinderGeometry(0.008, 0.01, 0.15, 6).rotateZ(Math.PI / 2 - 0.08 * d).translate(x + 0.1 * d, 0.143, z), 70, 74, 78));
      }
    }
    for (const [x, top] of FUNNELS[kind]) {
      const z = deck ? 0.09 : 0;
      parts.push(tint(new THREE.CylinderGeometry(0.027, 0.03, top - 0.12, 9).translate(x, (top + 0.12) / 2, z), ...pipe));
      colors.push(tint(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 9).translate(x, top - 0.06, z), 255, 255, 255));
    }
    colors.push(tint(new THREE.BoxGeometry(0.07, 0.045, 0.004).translate(-0.47, 0.2, 0), 255, 255, 255), tint(new THREE.CylinderGeometry(0.004, 0.004, 0.13, 4).translate(-0.435, 0.16, 0), 235, 230, 220));
    return { hull: new Batch(merge(parts), this.mat, 256, shadows), colors: new Batch(merge(colors), this.mat, 256) };
  }

  /** Un cigare d'acier dont on ne voit que le dos, et son kiosque aux couleurs du pays. */
  private submarine(shadows: boolean) {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number]) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);
    const parts = [tint(new THREE.SphereGeometry(0.5, 14, 8).scale(1, 0.12, 0.13), 62, 72, 78), box(0.8, 0.012, 0.05, -0.02, 0.058, 0, [112, 124, 128]), box(0.16, 0.1, 0.05, 0.01, 0.105, 0, [78, 90, 96]), box(0.13, 0.014, 0.014, 0.25, 0.082, 0, [48, 56, 60])];
    for (const [x, h] of [[0.02, 0.1], [0.05, 0.07]]) parts.push(tint(new THREE.CylinderGeometry(0.006, 0.006, h, 5).translate(x, 0.155 + h / 2, 0), 120, 130, 134));
    return { hull: new Batch(merge(parts), this.mat, 256, shadows), colors: new Batch(tint(new THREE.BoxGeometry(0.162, 0.024, 0.052).translate(0.01, 0.145, 0), 255, 255, 255), this.mat, 256) };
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

/** Une coque de fer : des flancs droits, une étrave qui tombe à pic. */
function ironHull(beam: number, top: number, c: [number, number, number]): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const half = beam / 2;
  shape.moveTo(-0.48, -half * 0.75);
  shape.lineTo(-0.42, -half);
  shape.lineTo(0.28, -half);
  shape.quadraticCurveTo(0.42, -half * 0.8, 0.5, 0);
  shape.quadraticCurveTo(0.42, half * 0.8, 0.28, half);
  shape.lineTo(-0.42, half);
  shape.lineTo(-0.48, half * 0.75);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: top + 0.06, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2).translate(0, -0.06, 0), out = tint(g, ...c);
  out.computeVertexNormals();
  return out;
}

/** Une voile en triangle, tendue le long du navire sur sa longue vergue. */
function lateen(x: number, h: number): THREE.BufferGeometry {
  const pos = [x + 0.24, 0.2, 0.02, x - 0.14, h + 0.06, 0.02, x - 0.2, 0.2, 0.02, x - 0.02, 0.36, 0.09], geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex([0, 1, 3, 1, 2, 3, 2, 0, 3]);
  const out = tint(geo, 255, 255, 255);
  out.computeVertexNormals();
  return out;
}
function square(x: number, y0: number, y1: number, wide: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(wide, y1 - y0, 4, 3).rotateY(Math.PI / 2).translate(x, (y0 + y1) / 2, 0), p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let k = 0; k < p.count; k++) {
    const u = p.getZ(k) / (wide / 2), v = (2 * p.getY(k) - y0 - y1) / (y1 - y0);
    p.setX(k, x + 0.02 + 0.09 * (1 - u * u) * (1 - v * v));
  }
  const out = tint(g, 255, 255, 255);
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
