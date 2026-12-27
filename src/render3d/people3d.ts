import * as THREE from 'three';
import { dressOf } from '../render/modern-war';
import { Action, type PeopleView } from '../agents/people';
import { Batch, linear } from './batch';
import { inSight } from './crowd';
import { Heights, hash } from './heights';
import { Gear, facingOf } from '../society/war';
import { bodyColor } from '../render/civic';
import { MONK_LOOK } from '../society/bondage';
import type { Armies3D } from './armies3d';
import { RED_HAIR, redHaired } from '../render/looks';
import { greying, wearOf } from '../render/wear';

/** Taille d'un adulte, en cases (comme sur la carte 2D). */
export const PERSON_HEIGHT = 0.05;

const SKIN: [number, number, number][] = [[214, 170, 128], [190, 140, 100], [160, 112, 76], [128, 88, 60], [100, 68, 46]];
const HAIR: [number, number, number][] = [[36, 28, 22], [58, 40, 26], [24, 20, 18], [92, 62, 36]];

/** Au-delà de ce déplacement (cases entre deux états), un combattant charge, et un soldat regarde où il marche. */
const CHARGE = 0.012;
/** Les points que l'on voit de loin : un par personne, même quand la planète en compte dix mille. */
const DOTS = 16000;
/** Un dormeur qui se déplace plus vite que cela rentre encore chez lui. */
const HOMEWARD = 0.008;

type Pose = 'stand' | 'walk' | 'run' | 'sit' | 'bend' | 'kneel' | 'lie';

function poseOf(action: Action, speed: number): Pose {
  if (action === Action.Fallen) return 'lie';
  // En ville, la journée est finie avant d'être rentré (voir streets.ts) : on marche jusqu'à son lit, on n'y glisse pas couché.
  if (action === Action.Sleep) return speed > HOMEWARD ? 'walk' : 'lie';
  if (action === Action.Flee) return 'run';
  // On charge en courant ; dans la mêlée, on se bat sur place.
  if (action === Action.Fight) return speed > CHARGE ? 'run' : 'stand';
  if (speed > 0.002) return 'walk';
  switch (action) {
    case Action.Idle:
    case Action.EatProvisions:
    case Action.TakeStore:
    case Action.Share:
    case Action.WarmByFire:
    case Action.Knap:
    case Action.Work:
    case Action.MakeClothes:
    case Action.Socialize:
    case Action.Shelter:
    case Action.Assemble:
      return 'sit';
    case Action.Gather:
    case Action.Drink:
    case Action.Sow:
    case Action.Toil:
    case Action.Plant:
    case Action.Harvest:
    case Action.Scavenge:
    case Action.Store:
    case Action.TakeFire:
      return 'bend';
    case Action.FeedFire:
    case Action.MakeFire:
      return 'kneel';
    default:
      return 'stand';
  }
}

export interface PeopleFrame {
  v: PeopleView;
  /** Positions affichées (fluides) et déplacement en cours. */
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  cx: number;
  cy: number;
  /** Pixels par case à l'endroit regardé. */
  zoom: number;
  dist: number;
  time: number;
  selectedId: number;
  pixelRatio: number;
  /** Cet endroit est-il à l'écran ? (voir sight.ts) */
  sees: (x: number, y: number, r: number) => boolean;
}

/**
 * Les habitants en 3D : de petits personnages articulés (jambes, bras, buste, tête) dont la pose
 * dit ce qu'ils font, comme sur la carte 2D. De loin, un point de la couleur de la tribu.
 */
export class People3D {
  readonly group = new THREE.Group();
  private readonly torso: Batch;
  private readonly skirt: Batch;
  private readonly head: Batch;
  private readonly hair: Batch;
  private readonly hat: Batch;
  /** Une robe jusqu'aux genoux, à étirer jusqu'aux chevilles. */
  private readonly gown: Batch;
  private readonly arm: Batch;
  private readonly leg: Batch;
  private readonly flame: Batch;
  /** Ombre au sol sous chacun, en mode léger (sans vraies ombres). */
  private readonly shade: Batch | null;
  private readonly ring: THREE.Mesh;
  private readonly dots: THREE.Points;
  private readonly dotPos: Float32Array;
  private readonly dotCol: Float32Array;
  private readonly batches: Batch[];
  /** Direction du regard de chacun, gardée d'une image à l'autre (on ne se retourne pas d'un coup). */
  private readonly heading = new Map<number, number>();
  /** Lumières des torches (position et force), pour la nuit. */
  readonly torches: THREE.Vector3[] = [];
  /** Ce que portent les soldats (lances, boucliers, chevaux). */
  arms: Armies3D | null = null;

  constructor(
    private readonly heights: Heights,
    private readonly worldW: number,
    shadows: boolean,
    private readonly capacity = 1500,
  ) {
    const mat = new THREE.MeshLambertMaterial();
    const part = (g: THREE.BufferGeometry, n = capacity) => new Batch(g, mat, n, shadows);
    // Formes d'un personnage de hauteur 1, chacune avec son articulation à l'origine.
    this.torso = part(new THREE.CylinderGeometry(0.14, 0.11, 0.36, 6).scale(1, 1, 0.62).translate(0, 0.18, 0));
    this.skirt = part(new THREE.CylinderGeometry(0.118, 0.15, 0.17, 6).scale(1, 1, 0.7).translate(0, -0.06, 0));
    this.head = part(new THREE.IcosahedronGeometry(0.1, 1).translate(0, 0.47, 0));
    this.hair = part(new THREE.SphereGeometry(0.108, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(-0.35).translate(0, 0.475, 0));
    this.hat = part(new THREE.CylinderGeometry(0.1, 0.125, 0.07, 8).translate(0, 0.565, 0.015));
    this.gown = part(new THREE.CylinderGeometry(0.115, 0.2, 0.24, 7).scale(1, 1, 0.8).translate(0, -0.1, 0));
    this.arm = part(new THREE.CylinderGeometry(0.042, 0.034, 0.36, 5).translate(0, -0.18, 0), capacity * 2);
    this.leg = part(new THREE.CylinderGeometry(0.058, 0.044, 0.46, 5).translate(0, -0.23, 0), capacity * 2);
    this.flame = new Batch(new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 200);
    this.shade = shadows ? null : new Batch(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a0c06, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), capacity);
    this.batches = [this.torso, this.skirt, this.gown, this.head, this.hair, this.hat, this.arm, this.leg, this.flame];
    if (this.shade) {
      this.shade.mesh.renderOrder = 3;
      this.batches.push(this.shade);
    }
    for (const b of this.batches) this.group.add(b.mesh);

    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe2a64b, transparent: true, opacity: 0.95, depthTest: false, fog: false }));
    this.ring.renderOrder = 8;
    this.ring.visible = false;
    this.group.add(this.ring);

    this.dotPos = new Float32Array(DOTS * 3);
    this.dotCol = new Float32Array(DOTS * 3);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dotPos, 3).setUsage(THREE.DynamicDrawUsage));
    dg.setAttribute('color', new THREE.BufferAttribute(this.dotCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.dots = new THREE.Points(dg, new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, vertexColors: true, transparent: true, map: discTexture(), alphaTest: 0.05, fog: false, depthWrite: false }));
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 6;
    this.group.add(this.dots);
  }

  update(f: PeopleFrame): void {
    const { v, cx, zoom } = f;
    const W = this.worldW;
    const figures = zoom >= 22;
    const dotAlpha = zoom < 10 ? 0 : zoom < 70 ? 1 : Math.max(0, 1 - (zoom - 70) / 50);
    for (const b of this.batches) b.begin();
    this.torches.length = 0;
    this.ring.visible = false;
    const range = Math.max(3, f.dist * 5);
    let dots = 0;
    const B = new THREE.Matrix4(), Hf = new THREE.Matrix4(), T = new THREE.Matrix4(), M = new THREE.Matrix4(), R = new THREE.Matrix4(), X = new THREE.Matrix4();
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const seen = new Set<number>();
    const wrapped = (k: number) => {
      const dx = f.x[k] - cx;
      return cx + (dx > W / 2 ? dx - W : dx < -W / 2 ? dx + W : dx);
    };
    const sizeOf = (k: number) => PERSON_HEIGHT * (v.age[k] < 16 ? 0.45 + 0.55 * (v.age[k] / 16) : 1) * (v.sex[k] ? 1 : 0.95);
    // De près, des silhouettes, les plus proches d'abord ; de loin, un point par personne, et tout le monde a le sien.
    const crowd = figures ? inSight(v, f.x, f.y, cx, f.cy, range, W, this.capacity, f.sees) : [];
    for (const k of dotAlpha > 0 ? inSight(v, f.x, f.y, cx, f.cy, range, W, DOTS, f.sees) : crowd) {
      const x = wrapped(k), y = f.y[k], ground = Math.max(0.004, this.heights.at(x, y)), size = sizeOf(k);
      if (dotAlpha > 0) {
        const c = v.tribes[v.tribe[k]].color;
        this.dotPos.set([x, ground + size * 1.2, y], dots * 3);
        this.dotCol.set([linear(c[0]), linear(c[1]), linear(c[2])], dots * 3);
        dots++;
      }
      if (v.id[k] === f.selectedId) {
        this.ring.visible = true;
        this.ring.position.set(x, ground + 0.002, y);
        this.ring.scale.setScalar(Math.max(size * 0.9, (f.dist / 60) * 1));
      }
    }
    for (const k of crowd) {
      const x = wrapped(k), y = f.y[k], gear = v.gear[k], id = v.id[k];
      const ground = Math.max(0.004, this.heights.at(x, y));
      const tribe = v.tribes[v.tribe[k]], rank = Math.max(tribe.ageRank, tribe.modern.era);
      const age = v.age[k], size = sizeOf(k);
      seen.add(id);

      const speed = Math.hypot(f.vx[k], f.vy[k]);
      const moving = speed > 0.002;
      const act = v.action[k] as Action;
      const pose = act === Action.Assemble && !moving && v.leaders[v.tribe[k]] === v.id[k] ? 'stand' : act === Action.Work && gear & Gear.Mounted && !moving ? 'stand' : poseOf(act, speed);
      // Regard : dans le sens de la marche ; sinon vers le feu du camp s'il est tout près ; sinon une direction à soi.
      let want = this.heading.get(id) ?? hash(id, 5) * Math.PI * 2;
      const front = facingOf(gear);
      if (front !== null && (act === Action.Fight || speed <= CHARGE)) want = Math.atan2(Math.cos(front), Math.sin(front));
      else if (moving) want = Math.atan2(f.vx[k], f.vy[k]);
      else if (pose === 'sit' || pose === 'kneel') {
        let cdx = tribe.campX - f.x[k];
        if (cdx > W / 2) cdx -= W;
        if (cdx < -W / 2) cdx += W;
        const cdy = tribe.campY - y;
        if (Math.hypot(cdx, cdy) < 0.3 && Math.hypot(cdx, cdy) > 0.01) want = Math.atan2(cdx, cdy);
      }
      let cur = this.heading.get(id) ?? want;
      let da = want - cur;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      cur += da * 0.2;
      this.heading.set(id, cur);

      // Pose : hauteur des hanches, buste penché, jambes, bras.
      const ph = f.time * 0.009 + hash(id, 9) * 6;
      const work = Math.sin(f.time * 0.006 + hash(id, 3) * 6);
      let hip = 0.46, lean = 0.04, l1 = 0, l2 = 0, a1 = 0.06, a2 = -0.06, roll = 0;
      if (pose === 'walk') {
        l1 = Math.sin(ph) * 0.6;
        l2 = -l1;
        a1 = -l1 * 0.8;
        a2 = l1 * 0.8;
        lean = 0.1;
        hip += Math.abs(Math.cos(ph)) * 0.015;
      } else if (pose === 'run') {
        l1 = Math.sin(ph * 1.7) * 1.0;
        l2 = -l1;
        a1 = -l1;
        a2 = l1;
        lean = 0.3;
      } else if (pose === 'sit') {
        hip = 0.07;
        l1 = -1.42;
        l2 = -1.3;
        lean = 0.16;
        a1 = -0.7 + work * 0.12;
        a2 = -0.6 - work * 0.12;
      } else if (pose === 'bend') {
        lean = 1.0 + work * 0.12;
        a1 = -lean - 0.25 + work * 0.3;
        a2 = -lean - 0.25 - work * 0.3;
      } else if (pose === 'kneel') {
        hip = 0.26;
        l1 = l2 = 1.45;
        lean = 0.4 + work * 0.08;
        a1 = -1.1 + work * 0.25;
        a2 = -1.1 - work * 0.25;
      } else if (pose === 'lie') {
        hip = 0.07;
        roll = -Math.PI / 2;
        a1 = 0.1;
        a2 = -0.1;
      }
      const fighting = act === Action.Fight && pose === 'stand';
      const rides = (gear & Gear.Mounted) > 0 && pose !== 'lie';
      if (gear && pose !== 'lie') {
        // Le bouclier devant soi, la lance droite, ou pointée quand on se bat.
        a1 = -1.1;
        a2 = fighting ? -1.25 + work * 0.3 : -0.75;
        if (fighting) {
          // Une jambe devant, l'autre derrière : on se fend pour frapper.
          lean = 0.22 + work * 0.08;
          l1 = -0.4 - work * 0.15;
          l2 = 0.35 + work * 0.12;
        }
      }
      if (rides) {
        l1 = l2 = -0.5;
        lean = 0.08;
      }

      if (this.shade) {
        p.set(x + size * 0.12, ground + 0.0015, y);
        s.set(size * (pose === 'lie' ? 0.5 : 0.3), 1, size * 0.26);
        this.shade.add(M.compose(p, q.identity(), s));
      }
      // Dans la mêlée, chacun avance d'un pas pour frapper, puis recule.
      const step = fighting ? work * size * 0.1 : 0;
      p.set(x + Math.sin(cur) * step, ground, y + Math.cos(cur) * step);
      q.setFromAxisAngle(up, cur);
      s.setScalar(size);
      B.compose(p, q, s);
      const tc = bodyColor(v.bound[k], tribe);
      if (rides) {
        this.arms?.horse(B, moving, f.time, id, gear & Gear.Knight ? tc : null);
        B.multiply(T.makeTranslation(0, 0.42, 0));
      } else if (gear & Gear.Chariot && pose !== 'lie') {
        this.arms?.chariot(B, tc, moving, f.time, id);
        B.multiply(T.makeTranslation(0, 0.38, 0));
      }
      Hf.copy(B).multiply(T.makeTranslation(0, hip, 0));
      if (roll) Hf.multiply(R.makeRotationX(roll));

      const skin = SKIN[Math.floor(hash(v.tribe[k] * 7 + 1, 2) * 3 + hash(id, 1) * 2.99) % SKIN.length];
      const hair = greying(id, age, rank) ? ([176, 172, 166] as const) : redHaired(id) ? RED_HAIR : HAIR[Math.floor(hash(id, 6) * HAIR.length)];
      const dress = gear ? dressOf(gear, tribe.color) : null, mail = (gear & (Gear.Knight | Gear.Mail)) > 0;
      const wear = dress || mail || v.bound[k] ? null : wearOf(id, rank, v.sex[k] === 0, age, !!v.clothes[k], tribe.color);
      if (wear?.gown) this.gown.add(wear.gown === 2 ? M.copy(Hf).multiply(T.makeScale(1.05, 1.7, 1.05)) : Hf, ...wear.coat);
      else if (wear) this.skirt.add(Hf, ...(wear.legs ?? wear.coat));
      else if (dress) this.skirt.add(Hf, ...dress.coat);
      else if (v.bound[k] >= MONK_LOOK) this.skirt.add(Hf, tc[0] * 0.92, tc[1] * 0.92, tc[2] * 0.92);
      else this.skirt.add(Hf, 96 + tc[0] * 0.3, 70 + tc[1] * 0.3, 44 + tc[2] * 0.3);
      for (const side of [-1, 1]) {
        M.copy(Hf).multiply(T.makeTranslation(side * 0.07, 0, 0)).multiply(R.makeRotationX(side < 0 ? l1 : l2));
        if (wear?.legs) this.leg.add(M, ...wear.legs);
        else if (dress) this.leg.add(M, ...dress.legs);
        else if (mail) this.leg.add(M, 142, 144, 150);
        else this.leg.add(M, skin[0], skin[1], skin[2]);
      }
      X.copy(Hf).multiply(R.makeRotationX(lean));
      if (wear) this.torso.add(X, ...wear.coat);
      else if (dress) this.torso.add(X, ...dress.coat);
      else if (mail || v.bound[k] >= MONK_LOOK) this.torso.add(X, tc[0], tc[1], tc[2]);
      else if (v.clothes[k]) this.torso.add(X, 150 + 30 * hash(id, 7), 112 + 20 * hash(id, 8), 76);
      else this.torso.add(X, skin[0], skin[1], skin[2]);
      if (gear && pose !== 'lie') this.arms?.kit(X, gear, tc, fighting ? work : null, f.time, id);
      this.head.add(X, skin[0], skin[1], skin[2]);
      if (!(gear & Gear.Knight)) this.hair.add(X, hair[0], hair[1], hair[2]);
      if (wear?.hat) this.hat.add(X, ...wear.hat);
      for (const side of [-1, 1]) {
        // Une torche se tient levée.
        const a = side > 0 && v.torch[k] ? -1.9 : side < 0 ? a1 : a2;
        M.copy(X).multiply(T.makeTranslation(side * 0.175, 0.33, 0)).multiply(R.makeRotationX(a));
        if (wear?.sleeves) this.arm.add(M, ...wear.sleeves);
        else if (dress) this.arm.add(M, ...dress.coat);
        else if (mail) this.arm.add(M, 150, 152, 158);
        else this.arm.add(M, skin[0], skin[1], skin[2]);
        if (side > 0 && v.torch[k]) {
          const flick = 0.85 + 0.15 * Math.sin(f.time * 0.02 + id);
          M.multiply(T.makeTranslation(0, -0.4, 0)).multiply(R.makeRotationX(Math.PI - 0.3)).multiply(T.makeScale(0.12, 0.3 * flick, 0.12));
          this.flame.add(M, 255, 150, 50);
          this.torches.push(new THREE.Vector3(x, ground + size * 1.3, y));
        }
      }
    }
    for (const b of this.batches) b.end();
    if (this.heading.size > crowd.length * 3 + 200) for (const id of this.heading.keys()) if (!seen.has(id)) this.heading.delete(id);

    const g = this.dots.geometry;
    g.setDrawRange(0, dots);
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('color').needsUpdate = true;
    const dm = this.dots.material as THREE.PointsMaterial;
    dm.opacity = dotAlpha;
    dm.size = 7 * f.pixelRatio;
    this.dots.visible = dotAlpha > 0.01 && dots > 0;
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.ring.geometry.dispose();
    this.dots.geometry.dispose();
  }
}

/** Un petit disque net, cerclé de sombre, pour les points des habitants vus de loin. */
function discTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(16, 16, 12, 0, Math.PI * 2);
  g.fillStyle = '#fff';
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(10,14,28,0.9)';
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
