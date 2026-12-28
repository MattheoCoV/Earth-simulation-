import * as THREE from 'three';
import { hash } from '../core/hash';
import type { Armies3D } from '../render3d/armies3d';
import { Batch, merge, tint } from '../render3d/batch';
import type { Heights } from '../render3d/heights';
import type { Layer3D } from '../render3d/view3d';
import { Act, Order, type Battle, type Missile } from './battle';
import { FIELD, type Field } from './field';
import { falling, motionOf, newMotion } from './motion';
import type { Age } from './units';

type RGB = [number, number, number];
/** Taille d'un soldat, en cases, et couleur de chaque camp. */
const TALL = 0.05;
export const COLORS: [RGB, RGB] = [[60, 102, 178], [182, 56, 44]];
const SKIN: RGB[] = [[222, 178, 138], [196, 148, 108], [166, 118, 82], [128, 88, 60]];
/** Un corps reste là quelques secondes, puis la terre le reprend. */
const REST = 14, SINK = 2.5;

type PuffSort = 'fumée' | 'terre' | 'motte' | 'éclat';
interface Puff {
  sort: PuffSort;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  at: number;
  life: number;
  size: number;
  grow: number;
  color: RGB;
}

/** Un trait planté : dans la terre, ou dans le bouclier de quelqu'un. */
interface Stuck {
  x: number;
  y: number;
  angle: number;
  tilt: number;
  at: number;
}

/**
 * Les deux armées, dans le paysage de la vue en relief. Rien n'est inventé ici : chaque flèche, chaque coup et chaque chute
 * est celui que le combat (rts/battle.ts) vient de calculer.
 */
export class Troops3D implements Layer3D {
  readonly group = new THREE.Group();
  readonly meadow: [number, number, number];
  readonly woods;
  selected = new Set<number>();
  /** Entre deux pas du combat, où en est-on (0..1) ? */
  blend = 1;
  /** Secousse de l'image, en cases ; `calm` la supprime. */
  shake = 0;
  calm = false;
  /** Combien de soldats étaient à l'écran à la dernière image. */
  drawn = 0;
  private heights!: Heights;
  private armies: Armies3D | null = null;
  private batches: Batch[] = [];
  private mats: THREE.Material[] = [];
  private torso!: Batch;
  private skirt!: Batch;
  private head!: Batch;
  private hood!: Batch;
  private arm!: Batch;
  private leg!: Batch;
  private bow!: Batch;
  private cord!: Batch;
  private arrow!: Batch;
  private streak!: Batch;
  private saber!: Batch;
  private shade: Batch | null = null;
  private puff!: Batch;
  private clod!: Batch;
  private glow!: Batch;
  private ring!: Batch;
  private bar!: Batch;
  private scar!: Batch;
  private readonly shown: Float32Array;
  private readonly gait: Float32Array;
  private puffs: Puff[] = [];
  private flashes: { x: number; h: number; y: number; at: number; long: number; size: number; color: RGB }[] = [];
  private stuck: Stuck[] = [];
  private scars: { x: number; y: number; r: number; at: number }[] = [];
  private marks: { x: number; y: number; at: number; color: RGB; r: number }[] = [];
  private seed = 1;
  private readonly m = new THREE.Matrix4();
  private readonly t = new THREE.Matrix4();
  private readonly r = new THREE.Matrix4();
  private readonly foot = new THREE.Matrix4();
  private readonly hips = new THREE.Matrix4();
  private readonly bust = new THREE.Matrix4();
  private readonly hand = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly side = new THREE.Vector3(1, 0, 0);
  private readonly motion = newMotion();

  constructor(private readonly battle: Battle, private readonly age: Age, field: Field) {
    this.meadow = [field.cx, field.cy, (FIELD / 2) * 1.42];
    this.woods = field.woods;
    this.shown = Float32Array.from(battle.facing);
    this.gait = Float32Array.from(battle.facing, (_, i) => hash(i, 9) * 6);
  }

  build({ heights, armies, shadows }: { heights: Heights; armies: Armies3D; shadows: boolean }): void {
    this.heights = heights;
    this.armies = armies;
    const plain = new THREE.MeshLambertMaterial(), inked = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const veil = (o: number, more: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false, fog: false, ...more });
    const soft = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.4, depthWrite: false });
    const flat = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    const shine = veil(1, { blending: THREE.AdditiveBlending, map: halo(), toneMapped: false }), rings = veil(0.95, flat), dark = veil(0.32, { ...flat, color: 0x0a0c06 }), bars = veil(1, { depthTest: false, toneMapped: false }), trail = veil(0.3), burnt = veil(0.42, { ...flat, color: 0x1c140c });
    this.mats = [plain, inked, soft, shine, rings, dark, bars, trail, burnt];
    const N = 700;
    const part = (g: THREE.BufferGeometry, n = N, mat: THREE.Material = plain, cast = shadows) => {
      const b = new Batch(g, mat, n, cast);
      this.batches.push(b);
      this.group.add(b.mesh);
      return b;
    };
    // Les mêmes proportions que les habitants (render3d/people3d.ts) : un corps de hauteur 1, tourné vers +z.
    this.torso = part(new THREE.CylinderGeometry(0.145, 0.115, 0.36, 6).scale(1, 1, 0.64).translate(0, 0.18, 0));
    this.skirt = part(new THREE.CylinderGeometry(0.12, 0.17, 0.2, 6).scale(1, 1, 0.74).translate(0, -0.07, 0));
    this.head = part(new THREE.IcosahedronGeometry(0.1, 1).translate(0, 0.47, 0));
    this.hood = part(new THREE.SphereGeometry(0.116, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.58).rotateX(-0.35).translate(0, 0.475, 0));
    this.arm = part(new THREE.CylinderGeometry(0.045, 0.036, 0.36, 5).translate(0, -0.18, 0), N * 2);
    this.leg = part(new THREE.CylinderGeometry(0.058, 0.046, 0.46, 5).translate(0, -0.23, 0), N * 2);
    // Un arc tenu à la verticale, le ventre vers +z ; la corde est faite de deux brins, tendus de chaque pointe à la main.
    this.bow = part(tint(new THREE.TorusGeometry(0.36, 0.021, 4, 9, Math.PI * 0.8).rotateZ(-Math.PI * 0.4).rotateY(-Math.PI / 2).translate(0, 0, -0.33), 138, 92, 50), 300, inked);
    this.cord = part(new THREE.CylinderGeometry(0.009, 0.009, 1, 3).translate(0, 0.5, 0), 600, plain, false);
    // Une flèche de longueur 1, la pointe vers +z : hampe claire, empennage, fer.
    this.arrow = part(merge([
      tint(new THREE.BoxGeometry(0.04, 0.04, 0.9).translate(0, 0, -0.03), 206, 176, 124),
      tint(new THREE.ConeGeometry(0.05, 0.13, 4).rotateX(Math.PI / 2).translate(0, 0, 0.44), 92, 94, 104),
      tint(new THREE.BoxGeometry(0.11, 0.015, 0.16).translate(0, 0, -0.4), 246, 244, 236),
      tint(new THREE.BoxGeometry(0.015, 0.11, 0.16).translate(0, 0, -0.4), 246, 244, 236),
    ]), 900, inked, false);
    this.streak = part(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5), 400, trail, false);
    this.saber = part(merge([tint(new THREE.BoxGeometry(0.03, 0.05, 0.62).translate(0, 0, 0.36), 208, 212, 220), tint(new THREE.BoxGeometry(0.12, 0.03, 0.03).translate(0, 0, 0.05), 176, 140, 70)]), 300, inked);
    this.shade = shadows ? null : part(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), N * 2, dark, false);
    this.scar = part(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), 90, burnt, false);
    this.ring = part(new THREE.RingGeometry(0.8, 1, 20).rotateX(-Math.PI / 2), 900, rings, false);
    this.clod = part(new THREE.IcosahedronGeometry(0.5, 0), 500, plain, false);
    this.puff = part(new THREE.IcosahedronGeometry(0.5, 1), 700, soft, false);
    this.glow = part(new THREE.PlaneGeometry(1, 1), 160, shine, false);
    this.bar = part(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), 1400, bars, false);
    if (this.shade) this.shade.mesh.renderOrder = 3;
    this.scar.mesh.renderOrder = 2;
    this.ring.mesh.renderOrder = 4;
    this.puff.mesh.renderOrder = 6;
    this.glow.mesh.renderOrder = 7;
    this.bar.mesh.renderOrder = 8;
  }

  dispose(): void {
    for (const b of this.batches) b.dispose(), this.group.remove(b.mesh);
    for (const m of this.mats) (m as THREE.MeshBasicMaterial).map?.dispose(), m.dispose();
    this.batches = [];
    this.mats = [];
    this.armies = null;
  }

  private rand(): number {
    return hash(this.seed++, 77);
  }

  private ground(x: number, y: number): number {
    return Math.max(0.004, this.heights.at(x, y));
  }

  /** Un ordre vient d'être donné là : un cercle se referme sur l'endroit. */
  mark(x: number, y: number, sort: 'move' | 'sweep' | 'attack', r = 0.07): void {
    this.marks.push({ x, y, at: this.battle.time, r, color: sort === 'move' ? [150, 226, 120] : sort === 'sweep' ? [240, 170, 70] : [236, 84, 62] });
  }

  /** Les nouvelles du combat deviennent de la fumée, de la terre, des éclats et des chutes. À appeler après chaque pas. */
  hear(): void {
    const b = this.battle, now = b.time;
    for (const n of b.news) {
      if (n.kind === 'shot') this.fired(n.missile, now);
      else if (n.kind === 'land') this.landed(n.missile, n.hit, now);
      else if (n.kind === 'blow' || n.kind === 'charge') {
        const x = (b.x[n.id] + b.x[n.target]) / 2, y = (b.y[n.id] + b.y[n.target]) / 2, h = this.ground(x, y) + TALL * 0.62;
        const clash = n.kind === 'blow' ? n.parried : true;
        if (clash) for (let k = 0; k < (n.kind === 'charge' ? 6 : 3); k++) this.throw('éclat', x, h, y, 0.09, 0.09, 0.22, 0.004, 0, [255, 226, 150], now);
        if (n.kind === 'charge') this.dust(x, y, 6, 0.02, now);
      } else this.dust(b.x[n.id], b.y[n.id], b.of(n.id).role === 'cheval' ? 7 : 3, 0.014, now + 0.35);
    }
    if (this.puffs.length > 900) this.puffs.splice(0, this.puffs.length - 900);
  }

  private throw(sort: PuffSort, x: number, h: number, y: number, out: number, up: number, life: number, size: number, grow: number, color: RGB, at: number): void {
    const a = this.rand() * Math.PI * 2, v = out * (0.3 + 0.7 * this.rand());
    this.puffs.push({ sort, x, y, z: h, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: up * (0.5 + 0.5 * this.rand()), at, life: life * (0.7 + 0.6 * this.rand()), size: size * (0.7 + 0.6 * this.rand()), grow, color });
  }

  private dust(x: number, y: number, n: number, size: number, at: number): void {
    const h = this.ground(x, y) + 0.004;
    for (let k = 0; k < n; k++) this.throw('terre', x, h, y, 0.05, 0.03, 0.9, size, size * 1.6, [186, 164, 126], at);
  }

  private fired(m: Missile, now: number): void {
    const a = Math.atan2(m.y1 - m.y0, m.x1 - m.x0), c = Math.cos(a), s = Math.sin(a);
    if (m.sort === 'balle' || m.sort === 'boulet') {
      const big = m.sort === 'boulet', reach = big ? 0.055 : 0.03, h = this.ground(m.x0, m.y0) + (big ? 0.04 : TALL * 0.8);
      this.flashes.push({ x: m.x0 + c * reach, h, y: m.y0 + s * reach, at: now, long: big ? 0.16 : 0.1, size: big ? 0.19 : 0.075, color: [255, 196, 96] });
      for (let k = 0; k < (big ? 13 : 6); k++) {
        const go = (big ? 0.24 : 0.13) * (0.3 + 0.7 * this.rand()), w = (this.rand() - 0.5) * (big ? 0.09 : 0.03);
        this.puffs.push({ sort: 'fumée', x: m.x0 + c * reach, y: m.y0 + s * reach, z: h, vx: c * go - s * w, vy: s * go + c * w, vz: 0.02 + 0.03 * this.rand(), at: now, life: (big ? 2.8 : 1.9) * (0.7 + 0.6 * this.rand()), size: big ? 0.02 : 0.008, grow: big ? 0.06 : 0.032, color: [232, 228, 218] });
      }
      if (big) this.shake = Math.max(this.shake, 0.006);
    } else if (m.sort === 'pierre') this.dust(m.x0, m.y0, 6, 0.018, now);
  }

  private landed(m: Missile, hit: 'corps' | 'bouclier' | 'terre', now: number): void {
    const x = m.x1, y = m.y1, h = this.ground(x, y);
    if (m.sort === 'fleche') {
      if (hit === 'terre') {
        this.stuck.push({ x, y, angle: Math.atan2(m.y1 - m.y0, m.x1 - m.x0), tilt: 0.75 + 0.3 * this.rand(), at: now });
        if (this.stuck.length > 260) this.stuck.shift();
        this.throw('terre', x, h, y, 0.02, 0.03, 0.4, 0.005, 0.008, [176, 152, 112], now);
      } else for (let k = 0; k < 2; k++) this.throw('éclat', x, h + TALL * 0.55, y, 0.06, 0.06, 0.2, 0.0032, 0, hit === 'bouclier' ? [226, 200, 150] : [250, 244, 230], now);
    } else if (m.sort === 'balle') {
      for (let k = 0; k < 3; k++) this.throw(hit === 'terre' ? 'terre' : 'éclat', x, h + (hit === 'terre' ? 0 : TALL * 0.55), y, 0.05, 0.05, 0.35, 0.005, hit === 'terre' ? 0.012 : 0, hit === 'terre' ? [176, 152, 112] : [250, 240, 220], now);
    } else {
      const big = m.sort === 'pierre', size = big ? 1 : 0.6;
      this.scars.push({ x, y, r: 0.052 * size, at: now });
      if (this.scars.length > 80) this.scars.shift();
      for (let k = 0; k < 14 * size; k++) this.throw('motte', x, h + 0.004, y, 0.2 * size, 0.34 * size, 0.85, 0.011 * size, 0, k % 3 ? [112, 84, 54] : [134, 116, 74], now);
      for (let k = 0; k < 9 * size; k++) this.throw('terre', x, h + 0.006, y, 0.13 * size, 0.09 * size, 1.7, 0.03 * size, 0.06 * size, [170, 144, 104], now);
      this.shake = Math.max(this.shake, big ? 0.011 : 0.005);
    }
  }

  draw(f: Parameters<Layer3D['draw']>[0]): void {
    const { battle: b, armies } = this;
    if (!armies) return;
    const now = b.time - (1 - this.blend) * 0.05, dt = f.dt / 1000;
    for (const o of this.batches) o.begin();
    this.drawn = 0;
    const turn = Math.min(1, dt * 11);
    for (let i = 0; i < b.n; i++) {
      const x = b.px[i] + (b.x[i] - b.px[i]) * this.blend, y = b.py[i] + (b.y[i] - b.py[i]) * this.blend;
      const v = Math.hypot(b.vx[i], b.vy[i]), a = b.facing[i] - this.shown[i];
      this.shown[i] += Math.atan2(Math.sin(a), Math.cos(a)) * turn;
      // Les pieds suivent le chemin parcouru : personne ne patine.
      this.gait[i] = (this.gait[i] + (v * dt) / (TALL * (b.of(i).role === 'cheval' ? 0.3 : 0.17))) % (Math.PI * 200);
      if (!f.sees(x, y, 0.16)) continue;
      const dead = b.diedAt[i] < 0 ? -1 : now - b.diedAt[i];
      if (dead > REST + SINK) continue;
      if (dead < 0) this.drawn++;
      if (b.of(i).role === 'siege') this.engine(i, x, y, dead, now, f.time);
      else this.soldier(i, x, y, v, dead, now, f.time);
    }
    this.flights(now);
    this.air(now, f.facing, f.sees);
    this.signs(now, f.facing);
    for (const o of this.batches) o.end();
    this.shake = Math.max(0, this.shake - dt * 0.03);
  }

  /** Couché sur la pente : ce qui est peint au sol ne s'y enfonce pas. */
  private slope(x: number, y: number): THREE.Quaternion {
    const e = 0.03, g = this.heights;
    return this.q.setFromUnitVectors(this.up, this.s.set(g.at(x - e, y) - g.at(x + e, y), 2 * e, g.at(x, y - e) - g.at(x, y + e)).normalize());
  }

  /** Repère posé au sol, tourné comme lui. */
  private stand(out: THREE.Matrix4, x: number, h: number, y: number, angle: number, size: number): THREE.Matrix4 {
    this.q.setFromAxisAngle(this.up, Math.atan2(Math.cos(angle), Math.sin(angle)));
    return out.compose(this.p.set(x, h, y), this.q, this.s.setScalar(size));
  }

  /** `from`, décalé, puis penché autour de l'axe des épaules. */
  private limb(out: THREE.Matrix4, from: THREE.Matrix4, x: number, y: number, z: number, bend = 0, long = 1): THREE.Matrix4 {
    out.copy(from).multiply(this.t.makeTranslation(x, y, z));
    if (bend) out.multiply(this.r.makeRotationX(bend));
    if (long !== 1) out.multiply(this.r.makeScale(1, long, 1));
    return out;
  }

  private soldier(i: number, x: number, y: number, v: number, dead: number, now: number, time: number): void {
    const b = this.battle, armies = this.armies!, k = b.of(i), color = COLORS[b.side[i]], { m, foot, hips, bust, hand } = this, rides = k.role === 'cheval';
    const act = b.act[i] as Act, at = b.actFor[i] > 0 ? (now - b.actAt[i]) / b.actFor[i] : 1;
    const size = TALL * (0.95 + 0.1 * hash(i, 4)), moving = v > k.speed * 0.12, speed = moving ? Math.max(0.35, Math.min(2, v / 0.062)) : 0;
    const go = motionOf(k.id, dead < 0 ? act : Act.None, at, this.gait[i], dead < 0 ? speed : 0, time * 0.0018 + i, this.motion);
    // Debout, renversé (et il se relève), ou tombé pour de bon.
    let fall = 0;
    if (dead >= 0) fall = falling(dead, rides ? 0.7 : 0.5);
    else if (act === Act.Down) fall = at < 0.3 ? falling(at, 0.3) : 1 - Math.min(1, Math.max(0, (at - 0.68) / 0.32));
    const sunk = dead > REST ? ((dead - REST) / SINK) * TALL * 0.5 : 0, h = this.ground(x, y) - sunk;
    const hurt = Math.max(0, 1 - (now - b.hurtAt[i]) / 0.16), guard = Math.max(0, 1 - (now - b.guardAt[i]) / 0.35);
    // Un coup reçu éclaircit la silhouette un instant.
    const lit = (c: readonly number[], dim = 1): RGB => [c[0] * dim + (255 - c[0] * dim) * hurt * 0.75, c[1] * dim + (255 - c[1] * dim) * hurt * 0.75, c[2] * dim + (255 - c[2] * dim) * hurt * 0.75];
    this.stand(foot, x, h, y, this.shown[i], size);
    if (this.shade && sunk === 0) {
      const w = size * (rides ? 0.62 : 0.32) * (1 + fall * 0.6);
      this.shade.add(this.m.compose(this.p.set(x + size * 0.1, h + 0.0015, y), this.q.identity(), this.s.set(w, 1, w * 0.8)));
    }
    if (rides) {
      if (fall) foot.multiply(this.t.makeTranslation((hash(i, 6) - 0.5) * 0.2 * fall, 0.12 * fall, 0)).multiply(this.r.makeRotationZ((hash(i, 5) < 0.5 ? 1 : -1) * fall * 1.45));
      armies.horse(foot, dead < 0 && moving, this.gait[i] / 0.011 - i / 0.011, i, lit(color) as RGB);
      foot.multiply(this.t.makeTranslation(0, 0.42, 0));
      go.legL = go.legR = -0.5;
      go.hip = 0.46;
      go.lean = 0.06 + 0.22 * b.rush[i];
      if (b.rush[i] > 0.35 && act !== Act.Strike) (go.level = 1), (go.thrust = 0.1);
    }
    hips.copy(foot);
    if (fall && !rides) {
      // Il bascule autour de ses pieds, sur le dos ou sur le côté.
      const way = hash(i, 12);
      hips.multiply(this.t.makeTranslation(0, 0.07 * fall, 0)).multiply(way < 0.65 ? this.r.makeRotationX(-fall * 1.5) : this.r.makeRotationZ((way < 0.82 ? 1 : -1) * fall * 1.5));
      go.armL = go.armL * (1 - fall) - 0.4 * fall;
      go.armR = go.armR * (1 - fall) + (way - 0.4) * 2 * fall;
    }
    hips.multiply(this.t.makeTranslation(0, go.hip, -hurt * 0.05));
    const mail = k.id === 'cavalier' || k.id === 'piquier', skin = SKIN[Math.floor(hash(i, 1) * SKIN.length)], cloth = lit(color), pale = lit(color, 0.72);
    const hose = lit(mail ? [140, 142, 150] : k.id === 'archer' ? [104, 84, 58] : k.id === 'mousquetaire' ? [88, 74, 58] : [122, 100, 74]), sleeve = lit(k.id === 'lancier' || mail ? [152, 154, 162] : color, 1);
    this.leg.add(this.limb(m, hips, -0.07, 0, 0, go.legL), ...hose);
    this.leg.add(this.limb(m, hips, 0.07, 0, 0, go.legR), ...hose);
    this.skirt.add(hips, ...pale);
    bust.copy(hips).multiply(this.r.makeRotationX(go.lean - hurt * 0.25));
    this.torso.add(bust, ...cloth);
    this.head.add(bust, ...lit(skin));
    if (guard && k.block) go.armL -= guard * 0.4;
    this.arm.add(this.limb(m, bust, -0.18, 0.33, 0, go.armL), ...sleeve);
    this.arm.add(this.limb(hand, bust, 0.18, 0.33, 0, go.armR, go.foldR), ...sleeve);
    if (k.id === 'archer') this.archer(dead, go.level, go.draw, go.nocked, cloth);
    else if (k.id === 'mousquetaire') {
      armies.morion.add(bust);
      armies.plume.add(bust, ...color);
      if (dead < 0.2) {
        if (go.level > 0.6) armies.rest.add(this.limb(m, bust, 0.12, 0.25, 0.75));
        m.copy(bust).multiply(this.t.makeTranslation(0.12, 0.2 + 0.08 * go.level, 0.2 + 0.05 * go.level + go.thrust)).multiply(this.r.makeRotationX(-0.95 + 0.9 * go.level));
        armies.musket.add(m);
      }
    } else {
      const pike = k.id === 'piquier', knight = rides && this.age === 'moyenage';
      if (knight) armies.heaume.add(bust);
      else if (rides || pike) armies.morion.add(bust), armies.plume.add(bust, ...color);
      else armies.helmet.add(bust);
      if (dead < 0.2) {
        if (rides && !knight) {
          // Le cavalier de l'âge de la poudre charge au sabre.
          const cut = act === Act.Strike ? Math.sin(Math.min(1, at) * Math.PI) : 0;
          m.copy(bust).multiply(this.t.makeTranslation(0.2, 0.28 + 0.2 * cut, 0.3)).multiply(this.r.makeRotationX(-0.9 - 0.6 * cut + go.level * 1.2 * (1 - cut)));
          this.saber.add(m);
        } else {
          // Haute quand rien ne presse ; pointée quand on se bat, ou calée en terre devant une charge.
          const braced = pike && b.target[i] >= 0 && go.level === 0 ? 0.9 : 0, down = Math.max(go.level * (pike ? 1.42 : 1.4), braced);
          m.copy(bust).multiply(this.t.makeTranslation(0.2, 0.1 + 0.16 * go.level, 0.16 + go.thrust)).multiply(this.r.makeRotationX(down + (moving && !go.level ? 0.12 : 0)));
          (pike ? armies.pike : armies.spear).add(m);
        }
      }
      if (k.block) {
        m.copy(bust).multiply(this.t.makeTranslation(-0.13, 0.16 + 0.14 * guard, 0.21 + 0.08 * guard));
        (knight ? armies.ecu : armies.shield).add(m, ...lit(color));
      }
    }
  }

  /** L'arc, sa corde et la flèche encochée. */
  private archer(dead: number, level: number, draw: number, nocked: boolean, cloth: RGB): void {
    const { bust, hand, m } = this;
    this.hood.add(bust, cloth[0] * 0.62, cloth[1] * 0.62, cloth[2] * 0.62);
    if (dead >= 0.2) return;
    // Au repos l'arc pend contre la jambe ; il se dresse devant le visage pour tirer, un peu vers le ciel.
    hand.copy(bust).multiply(this.t.makeTranslation(-0.17 + 0.1 * level, 0.12 + 0.25 * level, 0.28 + 0.1 * level)).multiply(this.r.makeRotationX(0.75 * (1 - level) - 0.3 * level));
    this.bow.add(hand);
    const pull = -0.225 - 0.22 * draw, tips = -0.221;
    for (const up of [1, -1]) {
      // De la pointe (y = ±0,342) jusqu'aux doigts.
      const dz = pull - tips, long = Math.hypot(0.342, dz);
      m.copy(hand).multiply(this.t.makeTranslation(0, up * 0.342, tips)).multiply(this.r.makeRotationX(up > 0 ? Math.PI - Math.atan2(dz, 0.342) : Math.atan2(dz, 0.342))).multiply(this.t.makeScale(1, long, 1));
      this.cord.add(m, 236, 228, 206);
    }
    if (nocked) this.arrow.add(m.copy(hand).multiply(this.t.makeTranslation(0, 0, pull + 0.3)).multiply(this.r.makeScale(0.62, 0.62, 0.62)));
  }

  /** Un trébuchet ou un canon, avec ses deux servants. */
  private engine(i: number, x: number, y: number, dead: number, now: number, time: number): void {
    const b = this.battle, armies = this.armies!, k = b.of(i), act = b.act[i] as Act, at = b.actFor[i] > 0 ? Math.min(1, (now - b.actAt[i]) / b.actFor[i]) : 1, { m } = this, color = COLORS[b.side[i]];
    const angle = this.shown[i], h = this.ground(x, y) - (dead > 0 ? Math.min(1, dead / 1.2) * 0.035 + Math.max(0, dead - REST) * 0.03 : 0), base = new THREE.Matrix4();
    const crumble = dead > 0 ? Math.min(1, dead / 1.2) : 0;
    if (k.id === 'trebuchet') {
      const S = 0.16;
      this.stand(base, x, h, y, angle, S);
      if (crumble) base.multiply(this.r.makeRotationZ(0.35 * crumble));
      armies.frame.add(base);
      // Le bras part en deux temps : lent quand on lâche le contrepoids, puis d'un coup. On le redescend au treuil.
      const arm = act === Act.Aim ? Math.max(0, (at - 0.62) / 0.38) ** 2.4 : act === Act.Reload ? 1 + 0.06 * Math.sin(at * 60) * Math.exp(-at * 26) - Math.min(1, Math.max(0, (at - 0.12) / 0.7)) : 0;
      const a = Math.PI * (1.17 - 0.75 * arm);
      armies.beam.add(m.copy(base).multiply(this.t.makeTranslation(0, 0.8, 0)).multiply(this.r.makeRotationX(-a)));
      armies.crate.add(m.copy(base).multiply(this.t.makeTranslation(0, 0.8 - Math.sin(a) * 0.24, -Math.cos(a) * 0.24)));
      if (dead < 0 && act !== Act.Reload) armies.stone.add(m.copy(base).multiply(this.t.makeTranslation(0, Math.max(0.05, 0.8 + Math.sin(a) * 0.86 - 0.1), Math.cos(a) * 0.86 + 0.25 * (1 - arm))));
    } else {
      const S = 0.085, back = act === Act.Reload ? (at < 0.03 ? at / 0.03 : Math.max(0, 1 - (at - 0.25) / 0.5)) * 0.5 : 0;
      this.stand(base, x, h, y, angle, S);
      if (crumble) base.multiply(this.r.makeRotationZ(0.5 * crumble));
      armies.cannon.add(m.copy(base).multiply(this.t.makeTranslation(0, 0, -Math.min(0.5, back))));
      // La mèche s'approche, une étincelle avant le coup.
      if (act === Act.Aim && at > 0.5) this.glow.add(m.makeTranslation(x, h + 0.05, y).multiply(this.r.makeScale(0.02, 0.02, 0.02)), 255, 180, 90);
    }
    if (this.shade) this.shade.add(m.compose(this.p.set(x, h + 0.0015, y), this.q.identity(), this.s.set(0.07, 1, 0.06)));
    // Les servants.
    for (const side of [-1, 1]) {
      const c = Math.cos(angle), s = Math.sin(angle), out = side * (k.id === 'canon' ? 0.045 : 0.052), back = k.id === 'canon' ? 0.02 : 0.045, fall = dead >= 0 ? falling(dead - 0.15 * side - 0.15) : 0;
      const sx = x - s * out - c * back, sy = y + c * out - s * back, busy = act === Act.Reload && at > 0.12 && at < 0.9 ? Math.sin(time * 0.011 + side) : 0, moving = Math.hypot(b.vx[i], b.vy[i]) > 0.004;
      this.stand(this.hips, sx, this.ground(sx, sy) - Math.max(0, dead - REST) * 0.02, sy, angle - side * (moving ? 0 : 0.8), TALL * 0.97);
      if (fall) this.hips.multiply(this.r.makeRotationX(-fall * 1.5));
      const step = moving ? Math.sin(this.gait[i] * 1.4 + side) * 0.6 : 0;
      this.hips.multiply(this.t.makeTranslation(0, 0.46, 0));
      this.leg.add(this.limb(m, this.hips, -0.07, 0, 0, step), 104, 86, 62);
      this.leg.add(this.limb(m, this.hips, 0.07, 0, 0, -step), 104, 86, 62);
      this.skirt.add(this.hips, color[0] * 0.72, color[1] * 0.72, color[2] * 0.72);
      this.bust.copy(this.hips).multiply(this.r.makeRotationX(0.18 + busy * 0.25));
      this.torso.add(this.bust, ...color);
      this.head.add(this.bust, ...SKIN[(i + side + 4) % SKIN.length]);
      this.hood.add(this.bust, 92, 72, 50);
      for (const w of [-0.18, 0.18]) this.arm.add(this.limb(m, this.bust, w, 0.33, 0, -0.9 - busy * 0.5), ...color);
    }
  }

  /** Tout ce qui vole, et les flèches plantées. */
  private flights(now: number): void {
    const { m, p, q, s } = this, dir = new THREE.Vector3(), forward = new THREE.Vector3(0, 0, 1);
    for (const o of this.battle.missiles) {
      const t = (now - o.t0) / (o.t1 - o.t0);
      if (t < 0 || t > 1) continue;
      const lift = o.sort === 'fleche' ? TALL * 0.85 : o.sort === 'balle' ? TALL * 0.75 : o.sort === 'pierre' ? 0.24 : o.bounces === 2 ? 0.045 : 0.006, land = o.sort === 'fleche' || o.sort === 'balle' ? TALL * 0.4 : 0.004;
      const h0 = this.ground(o.x0, o.y0) + lift, h1 = this.ground(o.x1, o.y1) + land;
      const x = o.x0 + (o.x1 - o.x0) * t, y = o.y0 + (o.y1 - o.y0) * t, h = h0 + (h1 - h0) * t + 4 * o.arc * t * (1 - t);
      dir.set(o.x1 - o.x0, h1 - h0 + 4 * o.arc * (1 - 2 * t), o.y1 - o.y0).normalize();
      q.setFromUnitVectors(forward, dir);
      p.set(x, h, y);
      if (o.sort === 'fleche') {
        this.arrow.add(m.compose(p, q, s.setScalar(0.046)));
        this.streak.add(m.compose(p, q, s.set(0.0026, 0.0026, Math.min(0.09, t * 0.4))), 255, 252, 240);
      } else if (o.sort === 'balle') this.streak.add(m.compose(p, q, s.set(0.0034, 0.0034, 0.12)), 255, 226, 160);
      else {
        // (La même pierre pour les deux, teintée par le lancer.)
        this.armies!.stone.add(m.compose(p, q, s.setScalar(o.sort === 'pierre' ? 0.2 : 0.13)), ...((o.sort === 'pierre' ? [255, 255, 255] : [70, 68, 70]) as RGB));
        this.streak.add(m.compose(p, q, s.set(0.008, 0.008, 0.1)), 220, 214, 200);
        if (this.shade) this.shade.add(m.compose(p.set(x, this.ground(x, y) + 0.002, y), q.identity(), s.set(0.013, 1, 0.011)));
      }
    }
    this.stuck = this.stuck.filter((o) => now - o.at < 32);
    for (const o of this.stuck) {
      const age = now - o.at, shiver = Math.sin(age * 55) * Math.exp(-age * 9) * 0.16, down = o.tilt + shiver;
      dir.set(Math.cos(o.angle) * Math.cos(down), -Math.sin(down), Math.sin(o.angle) * Math.cos(down));
      q.setFromUnitVectors(forward, dir);
      p.set(o.x, this.ground(o.x, o.y) + 0.012 - Math.max(0, age - 30) * 0.02, o.y);
      this.arrow.add(m.compose(p, q, s.setScalar(0.036)));
    }
  }

  /** Fumée, poussière, mottes, éclats et lueurs. */
  private air(now: number, facing: THREE.Quaternion, sees: (x: number, y: number, r: number) => boolean): void {
    const { m, p, q, s } = this;
    this.puffs = this.puffs.filter((o) => now - o.at < o.life);
    for (const o of this.puffs) {
      const age = now - o.at, t = age / o.life;
      if (age < 0) continue;
      if (o.sort === 'motte' || o.sort === 'éclat') {
        const h = Math.max(this.ground(o.x + o.vx * age, o.y + o.vy * age), o.z + o.vz * age - 0.45 * age * age);
        p.set(o.x + o.vx * age, h, o.y + o.vy * age);
        s.setScalar(o.size * (1 - t * t));
        q.setFromAxisAngle(this.side, age * 9 + o.x);
        this.clod.add(m.compose(p, q, s), ...o.color);
        continue;
      }
      // L'air freine vite ce qui est léger.
      const slow = (1 - Math.exp(-age * 2.4)) / 2.4, puff = (o.size + o.grow * Math.sqrt(t)) * (1 - t ** 3) * Math.min(1, age * 14 + 0.3);
      p.set(o.x + o.vx * slow, o.z + o.vz * age * (o.sort === 'fumée' ? 1 : 1 - t * 0.6), o.y + o.vy * slow);
      this.puff.add(m.compose(p, q.identity(), s.set(puff, puff * 0.8, puff)), ...o.color);
    }
    this.flashes = this.flashes.filter((o) => now - o.at < o.long);
    for (const o of this.flashes) {
      const k = 1 - Math.max(0, now - o.at) / o.long;
      this.glow.add(m.compose(p.set(o.x, o.h, o.y), facing, s.setScalar(o.size * (0.6 + 0.4 * k))), o.color[0] * k, o.color[1] * k, o.color[2] * k);
    }
    this.scars = this.scars.filter((o) => now - o.at < 90);
    for (const o of this.scars) if (sees(o.x, o.y, 0.1)) this.scar.add(m.compose(p.set(o.x, this.ground(o.x, o.y) + 0.0024, o.y), this.slope(o.x, o.y), s.setScalar(o.r * Math.min(1, (90 - now + o.at) / 10))));
  }

  /** Les cercles sous ceux que l'on commande, les ordres donnés, et la vie de ceux qui souffrent. */
  private signs(now: number, facing: THREE.Quaternion): void {
    const b = this.battle, { m, p, q, q2, s } = this;
    q.identity();
    q2.copy(facing);
    const hunted = new Set<number>();
    for (const i of this.selected) if (b.alive(i) && b.order[i] === Order.Attack && b.target[i] >= 0) hunted.add(b.target[i]);
    for (let i = 0; i < b.n; i++) {
      if (!b.alive(i)) continue;
      const mine = this.selected.has(i), k = b.of(i);
      if (!mine && !hunted.has(i) && now - b.hurtAt[i] > 2.5) continue;
      const x = b.px[i] + (b.x[i] - b.px[i]) * this.blend, y = b.py[i] + (b.y[i] - b.py[i]) * this.blend, h = this.ground(x, y);
      if (mine || hunted.has(i)) this.ring.add(m.compose(p.set(x, h + 0.0025, y), q, s.setScalar(k.radius * 1.55)), ...((mine ? [246, 240, 214] : [240, 80, 56]) as RGB));
      const wide = Math.max(0.026, k.radius * 1.5), part = b.hp[i] / k.hp;
      if (part >= (mine ? 0.8 : 0.95)) continue;
      // Une barre de vie : son fond, puis ce qu'il en reste, face à la caméra.
      const right = this.side.set(1, 0, 0).applyQuaternion(q2), high = h + TALL * (k.role === 'cheval' ? 1.75 : k.role === 'siege' ? 3 : 1.4);
      p.set(x - (right.x * wide) / 2, high, y - (right.z * wide) / 2);
      this.bar.add(m.compose(p, q2, s.set(wide, 0.0062, 1)), 28, 22, 16);
      this.bar.add(m.compose(p, q2, s.set(wide * part, 0.0042, 1)), ...((part > 0.55 ? [126, 200, 92] : part > 0.28 ? [232, 176, 66] : [224, 80, 56]) as RGB));
      this.side.set(1, 0, 0);
    }
    this.marks = this.marks.filter((o) => now - o.at < 0.8);
    for (const o of this.marks) {
      const t = Math.max(0, now - o.at) / 0.8, h = this.ground(o.x, o.y) + 0.003;
      this.slope(o.x, o.y);
      this.ring.add(m.compose(p.set(o.x, h, o.y), q, s.setScalar(o.r * (1 - t * 0.75))), ...o.color);
      this.ring.add(m.compose(p.set(o.x, h, o.y), q, s.setScalar(o.r * 0.45 * (1 - t))), ...o.color);
    }
  }
}

/** Une lueur ronde, forte au centre. */
function halo(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.18, 'rgba(255,255,255,0.7)');
  fade.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
