import * as THREE from 'three';
import type { TribeView } from '../agents/people';
import { slinging, cannonade, THROW, type CampThing } from '../render/armies';
import { Gear, facingOf } from '../society/war';
import { dressOf } from '../render/modern-war';
import { Batch, merge, tint } from './batch';
import { fieldGun, hatOf, tankHull, tankTurret, wire } from './modern-war3d';
import { Heights, hash } from './heights';

const COATS: [number, number, number][] = [[112, 74, 46], [78, 54, 38], [150, 112, 74], [176, 164, 146]];

/** La guerre en relief : ce que portent les soldats, leurs chevaux, les tentes et les béliers d'un siège. */
export class Armies3D {
  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly spear: Batch;
  private readonly shield: Batch;
  private readonly helmet: Batch;
  private readonly heaume: Batch;
  private readonly ecu: Batch;
  private readonly housse: Batch;
  private readonly bow: Batch;
  private readonly car: Batch;
  private readonly pole: Batch;
  private readonly flag: Batch;
  private readonly horseBody: Batch;
  private readonly horseLeg: Batch;
  private readonly tent: Batch;
  private readonly ram: Batch;
  private readonly frame: Batch;
  private readonly beam: Batch;
  private readonly crate: Batch;
  private readonly stone: Batch;
  private readonly crossbow: Batch;
  private readonly pike: Batch;
  private readonly cannon: Batch;
  private readonly gabion: Batch;
  private readonly gun: Batch;
  private readonly musket: Batch;
  private readonly rest: Batch;
  private readonly pistol: Batch;
  private readonly morion: Batch;
  private readonly cape: Batch;
  private readonly panache: Batch;
  private readonly tip: Batch;
  private readonly beret: Batch;
  private readonly plume: Batch;
  private readonly trench: Batch;
  private readonly smoke: Batch;
  private readonly block: Batch;
  private readonly hats: Record<'habit' | 'capote' | 'treillis', Batch>;
  private readonly field: Batch;
  private readonly tank: Batch;
  private readonly turret: Batch;
  private readonly wire: Batch;
  private readonly hearth: Batch;
  private readonly flame: Batch;
  private readonly batches: Batch[];
  private readonly m = new THREE.Matrix4();
  private readonly t = new THREE.Matrix4();
  private readonly r = new THREE.Matrix4();

  constructor(private readonly heights: Heights, private readonly worldW: number, shadows: boolean) {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number]) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);
    const part = (g: THREE.BufferGeometry, n: number) => new Batch(g, this.mat, n, shadows);
    // Tout est à l'échelle d'un adulte de hauteur 1, tourné vers +z.
    this.spear = part(merge([tint(new THREE.CylinderGeometry(0.022, 0.022, 1.3, 5).translate(0, 0.1, 0), 122, 88, 52), tint(new THREE.ConeGeometry(0.05, 0.2, 4).translate(0, 0.84, 0), 206, 198, 184)]), 1500);
    this.shield = part(merge([tint(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 10).rotateX(Math.PI / 2), 255, 255, 255), tint(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 6).rotateX(Math.PI / 2).translate(0, 0, 0.02), 120, 100, 70)]), 1500);
    this.helmet = part(merge([tint(new THREE.SphereGeometry(0.125, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), 196, 160, 96), tint(new THREE.BoxGeometry(0.035, 0.09, 0.24).translate(0, 0.13, -0.02), 150, 48, 38)]).translate(0, 0.48, 0), 1500);
    // Le chevalier : un heaume d'acier, un long écu en pointe, une housse sur son cheval.
    this.heaume = part(merge([tint(new THREE.CylinderGeometry(0.125, 0.14, 0.27, 9).translate(0, 0.5, 0.01), 176, 178, 184), box(0.17, 0.028, 0.02, 0, 0.53, 0.137, [30, 28, 28]), box(0.025, 0.2, 0.02, 0, 0.48, 0.142, [206, 186, 120])]), 400);
    this.ecu = part(ecuShape(), 400);
    this.housse = part(housseShape(), 400);
    this.bow = part(merge([tint(new THREE.TorusGeometry(0.36, 0.018, 4, 9, Math.PI * 0.8).rotateZ(-Math.PI * 0.4).rotateY(-Math.PI / 2).translate(0, 0, -0.18), 128, 88, 48), tint(new THREE.CylinderGeometry(0.006, 0.006, 0.68, 3).translate(0, 0, -0.07), 232, 222, 200)]), 800);
    // Un char : une caisse ouverte derrière, un timon, deux roues à rayons.
    const car = [box(0.62, 0.05, 0.5, 0, 0.36, 0, [120, 86, 52]), box(0.62, 0.36, 0.05, 0, 0.54, 0.25, [255, 255, 255]), box(0.05, 0.28, 0.4, -0.3, 0.5, 0.05, [255, 255, 255]), box(0.05, 0.28, 0.4, 0.3, 0.5, 0.05, [255, 255, 255]), box(0.05, 0.05, 1.3, 0, 0.42, 0.85, [96, 68, 42])];
    for (const x of [-0.4, 0.4]) {
      car.push(tint(new THREE.TorusGeometry(0.28, 0.03, 4, 12).rotateY(Math.PI / 2).translate(x, 0.3, 0), 84, 60, 38));
      for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) car.push(tint(new THREE.BoxGeometry(0.03, 0.54, 0.03).rotateX(a).translate(x, 0.3, 0), 110, 80, 50));
    }
    this.car = part(merge(car), 120);
    this.pole = part(tint(new THREE.CylinderGeometry(0.025, 0.025, 2, 5).translate(0, 0.6, 0), 96, 70, 44), 64);
    this.flag = part(tint(new THREE.PlaneGeometry(0.7, 0.42, 3, 1).translate(0.36, 1.36, 0), 255, 255, 255), 64);
    this.horseBody = part(
      merge([
        tint(new THREE.CylinderGeometry(0.17, 0.19, 0.95, 7).rotateX(Math.PI / 2).translate(0, 0.62, 0), 255, 255, 255),
        tint(new THREE.CylinderGeometry(0.08, 0.14, 0.5, 6).rotateX(0.7).translate(0, 0.88, 0.6), 255, 255, 255),
        tint(new THREE.CylinderGeometry(0.055, 0.085, 0.34, 6).rotateX(1.9).translate(0, 1.02, 0.88), 255, 255, 255),
        tint(new THREE.BoxGeometry(0.03, 0.42, 0.12).rotateX(0.7).translate(0, 0.98, 0.52), 60, 46, 36),
        tint(new THREE.CylinderGeometry(0.03, 0.05, 0.45, 5).rotateX(-0.35).translate(0, 0.5, -0.58), 60, 46, 36),
      ]),
      400,
    );
    this.horseLeg = part(tint(new THREE.CylinderGeometry(0.055, 0.035, 0.56, 5).translate(0, -0.28, 0), 235, 235, 235), 1600);
    this.tent = part(tentShape(), 200);
    const ram = [box(0.12, 0.12, 1.3, 0, 0.3, 0.05, [128, 92, 56]), box(0.16, 0.16, 0.12, 0, 0.3, 0.72, [150, 144, 136])];
    for (const x of [-0.22, 0.22]) for (const z of [-0.4, 0.4]) ram.push(box(0.05, 0.62, 0.05, x, 0.31, z, [92, 66, 40]));
    ram.push(tint(new THREE.CylinderGeometry(0.02, 0.36, 0.22, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 1.9).translate(0, 0.72, 0), 142, 112, 78));
    this.ram = part(merge(ram), 32);
    this.block = part(cartShape(), 60);
    this.hats = { habit: part(hatOf('habit'), 900), capote: part(hatOf('capote'), 900), treillis: part(hatOf('treillis'), 900) };
    this.field = part(fieldGun(), 60);
    this.tank = part(tankHull(), 60);
    this.turret = part(tankTurret(), 60);
    this.wire = part(wire(), 400);
    // Un trébuchet de hauteur 1 : deux chevalets, un long bras qui tourne, une caisse de terre, une pierre.
    const frame: THREE.BufferGeometry[] = [];
    for (const x of [-0.17, 0.17]) {
      frame.push(box(0.07, 0.07, 1.25, x, 0.04, 0, [92, 66, 40]));
      for (const s of [-1, 1]) frame.push(tint(new THREE.BoxGeometry(0.055, 0.9, 0.055).translate(0, 0.45, 0).rotateX(-s * 0.46).translate(x, 0.02, s * 0.38), 128, 94, 58));
      frame.push(box(0.045, 0.045, 0.42, x, 0.42, 0, [112, 80, 48]));
    }
    frame.push(tint(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 6).rotateZ(Math.PI / 2).translate(0, 0.8, 0), 70, 60, 52), box(0.4, 0.05, 0.05, 0, 0.05, 0.55, [92, 66, 40]), box(0.4, 0.05, 0.05, 0, 0.05, -0.55, [92, 66, 40]));
    this.frame = part(merge(frame), 24);
    this.beam = part(merge([box(0.06, 0.07, 1.16, 0, 0, 0.32, [164, 126, 80]), box(0.075, 0.085, 0.06, 0, 0, 0.5, [70, 60, 52])]), 24);
    this.crate = part(merge([box(0.22, 0.24, 0.24, 0, -0.17, 0, [116, 84, 52]), box(0.2, 0.03, 0.22, 0, -0.045, 0, [96, 76, 52])]), 24);
    this.stone = part(tint(new THREE.IcosahedronGeometry(0.06, 0), 136, 132, 126), 24);
    this.crossbow = part(merge([box(0.045, 0.05, 0.5, 0, 0, 0.12, [116, 82, 48]), tint(new THREE.TorusGeometry(0.24, 0.02, 4, 7, Math.PI * 0.7).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.35 + Math.PI / 2 - Math.PI / 2).translate(0, 0, 0.1), 150, 150, 156), box(0.42, 0.008, 0.008, 0, 0.02, 0.2, [232, 222, 200])]), 800);
    this.pike = part(merge([tint(new THREE.CylinderGeometry(0.02, 0.026, 2.7, 5).translate(0, 0.75, 0), 132, 96, 58), tint(new THREE.ConeGeometry(0.045, 0.22, 4).translate(0, 2.2, 0), 206, 204, 200)]), 1500);
    // Un canon de bronze noirci sur son affût, des paniers de terre pour s'abriter, un bâton à feu, et la fumée.
    const tube = (r0: number, r1: number, l: number, z: number, c: [number, number, number]) => tint(new THREE.CylinderGeometry(r1, r0, l, 10).rotateX(Math.PI / 2 - 0.12).translate(0, 0.5 + z * 0.12, z), ...c);
    const cannon = [tube(0.17, 0.12, 1.25, 0.2, [74, 68, 62]), tube(0.19, 0.19, 0.1, -0.36, [104, 92, 70]), tube(0.165, 0.165, 0.08, 0.16, [104, 92, 70]), tube(0.15, 0.16, 0.12, 0.8, [104, 92, 70]), tint(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 8).rotateX(Math.PI / 2 - 0.12).translate(0, 0.604, 0.866), 12, 11, 10)];
    for (const x of [-0.17, 0.17]) cannon.push(tint(new THREE.BoxGeometry(0.09, 0.2, 1.3).rotateX(-0.28).translate(x, 0.3, -0.35), 120, 86, 52));
    for (const x of [-0.32, 0.32]) {
      cannon.push(tint(new THREE.TorusGeometry(0.3, 0.045, 5, 14).rotateY(Math.PI / 2).translate(x, 0.34, 0.05), 88, 62, 38), tint(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8).rotateZ(Math.PI / 2).translate(x, 0.34, 0.05), 66, 62, 60));
      for (let k = 0; k < 4; k++) cannon.push(tint(new THREE.BoxGeometry(0.04, 0.58, 0.05).rotateX((k * Math.PI) / 4).translate(x, 0.34, 0.05), 124, 90, 54));
    }
    this.cannon = part(merge(cannon), 40);
    this.gabion = part(merge([tint(new THREE.CylinderGeometry(0.2, 0.18, 0.5, 9).translate(0, 0.25, 0), 158, 122, 76), tint(new THREE.CylinderGeometry(0.205, 0.205, 0.04, 9).translate(0, 0.16, 0), 112, 82, 48), tint(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 9).translate(0, 0.36, 0), 112, 82, 48), tint(new THREE.SphereGeometry(0.17, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).translate(0, 0.49, 0), 98, 74, 50)]), 80);
    this.gun = part(merge([box(0.05, 0.05, 0.9, 0, 0, -0.05, [118, 84, 50]), tint(new THREE.CylinderGeometry(0.05, 0.045, 0.42, 7).rotateX(Math.PI / 2).translate(0, 0.02, 0.5), 74, 72, 74)]), 800);
    // L'arquebuse et le mousquet (le même, plus long, sur sa fourche), le pistolet, le morion et sa plume.
    this.musket = part(merge([tint(new THREE.BoxGeometry(0.06, 0.12, 0.3).rotateX(0.35).translate(0, -0.05, -0.32), 104, 66, 38), box(0.05, 0.055, 0.62, 0, -0.015, 0.05, [118, 78, 44]), tint(new THREE.CylinderGeometry(0.026, 0.032, 0.95, 7).rotateX(Math.PI / 2).translate(0, 0.03, 0.27), 78, 76, 80), box(0.03, 0.07, 0.05, 0.035, 0.03, -0.12, [150, 130, 84])]), 1200);
    this.rest = part(merge([tint(new THREE.CylinderGeometry(0.014, 0.02, 0.8, 5).translate(0, -0.42, 0), 96, 72, 46), box(0.12, 0.02, 0.02, 0, -0.02, 0, [150, 130, 84])]), 800);
    this.pistol = part(merge([tint(new THREE.BoxGeometry(0.045, 0.15, 0.06).rotateX(0.5).translate(0, -0.06, -0.06), 104, 66, 38), tint(new THREE.CylinderGeometry(0.02, 0.024, 0.32, 6).rotateX(Math.PI / 2).translate(0, 0.02, 0.12), 84, 82, 86)]), 300);
    this.morion = part(merge([tint(new THREE.SphereGeometry(0.128, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 0.52, 0), 164, 166, 172), tint(new THREE.CylinderGeometry(0.2, 0.15, 0.035, 10).scale(0.8, 1, 1.2).translate(0, 0.52, 0), 148, 150, 156), box(0.02, 0.09, 0.2, 0, 0.67, 0, [176, 178, 184])]), 1500);
    // La troupe que l'on reconnaît : une cape, un panache à bout blanc, ou un béret.
    this.cape = part(tint(new THREE.CylinderGeometry(0.14, 0.27, 0.62, 8, 1, true, Math.PI * 0.62, Math.PI * 0.76).rotateX(0.16).translate(0, 0.1, -0.03), 255, 255, 255), 400);
    this.panache = part(tint(new THREE.CylinderGeometry(0.055, 0.03, 0.36, 6).rotateX(-0.45).translate(0, 0.84, -0.12), 255, 255, 255), 400);
    this.tip = part(tint(new THREE.IcosahedronGeometry(0.055, 0).translate(0, 1.0, -0.2), 246, 240, 224), 400);
    this.beret = part(tint(new THREE.CylinderGeometry(0.17, 0.13, 0.07, 9).rotateZ(0.22).translate(0.03, 0.66, 0), 255, 255, 255), 400);
    this.plume = part(tint(new THREE.ConeGeometry(0.045, 0.3, 5).rotateX(-1.9).translate(0, 0.68, -0.16), 255, 255, 255), 1500);
    // Une tranchée : un trou sombre entre deux bourrelets de terre, longue de 1.
    this.trench = part(merge([box(1, 0.05, 0.3, 0, 0, 0, [58, 42, 30]), tint(new THREE.CylinderGeometry(0.16, 0.16, 1, 6).rotateZ(Math.PI / 2).scale(1, 0.9, 1).translate(0, 0.02, 0.26), 142, 112, 74), tint(new THREE.CylinderGeometry(0.1, 0.1, 1, 6).rotateZ(Math.PI / 2).translate(0, 0, -0.22), 126, 98, 64)]), 300);
    this.smoke = new Batch(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), 400);
    this.hearth = part(merge([0, 1, 2, 3, 4, 5].map((k) => tint(new THREE.IcosahedronGeometry(0.05, 0).translate(Math.cos(k * 1.05) * 0.16, 0.02, Math.sin(k * 1.05) * 0.16), 128, 122, 114))), 100);
    this.flame = new Batch(new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 200);
    this.batches = [...Object.values(this.hats), this.cape, this.panache, this.tip, this.beret, this.field, this.tank, this.turret, this.wire, this.spear, this.shield, this.helmet, this.heaume, this.ecu, this.housse, this.bow, this.car, this.pole, this.flag, this.horseBody, this.horseLeg, this.tent, this.ram, this.frame, this.beam, this.crate, this.stone, this.crossbow, this.pike, this.block, this.hearth, this.flame, this.cannon, this.gabion, this.gun, this.musket, this.rest, this.pistol, this.morion, this.plume, this.trench, this.smoke];
    for (const b of this.batches) this.group.add(b.mesh);
  }

  begin(): void {
    for (const b of this.batches) b.begin();
  }

  end(): void {
    for (const b of this.batches) b.end();
  }

  /**
   * Lance, bouclier, casque et enseigne d'un soldat.
   * @param torso repère du buste (origine aux hanches) ; `work` : son geste quand il se bat (-1..1), sinon null.
   */
  kit(torso: THREE.Matrix4, gear: number, color: [number, number, number], work: number | null, time: number, id: number): void {
    const { m, t, r } = this;
    if (work === null) m.copy(torso).multiply(t.makeTranslation(0.23, 0.1, 0.16));
    else m.copy(torso).multiply(t.makeTranslation(0.2, 0.26, 0.15 + work * 0.14)).multiply(r.makeRotationX(1.3));
    const dress = dressOf(gear, color);
    if (dress) this.hats[dress.sort].add(torso, ...dress.hat);
    if (gear & Gear.Gun) {
      const u = work === null ? 0.5 : (time / 5200 + hash(id, 17)) % 1, kick = u < 0.03 ? 0.06 : 0;
      const stocked = gear & (Gear.Musket | Gear.Morion);
      if (gear & Gear.Musket && work !== null && !dress) this.rest.add(m.copy(torso).multiply(t.makeTranslation(0.12, 0.25, 0.75)));
      (stocked ? this.musket : this.gun).add(m.copy(torso).multiply(t.makeTranslation(0.12, 0.26, 0.24 - kick)).multiply(r.makeRotationX(work === null ? -0.6 : -0.08)));
      if (work !== null && u < 0.3) {
        const s = u / 0.3;
        for (let k = 0; k < 3; k++) this.smoke.add(m.copy(torso).multiply(t.makeTranslation(0.12 + 0.1 * (k - 1) * s, 0.34 + 0.35 * s, 1.05 + 0.4 * s + 0.18 * k)).multiply(r.makeScale(0.16 + 0.4 * s * (1 - s * 0.6), 0.16 + 0.4 * s * (1 - s * 0.6), 0.16 + 0.4 * s * (1 - s * 0.6))), 226, 222, 214);
        if (s < 0.12) this.flame.add(m.copy(torso).multiply(t.makeTranslation(0.12, 0.3, 0.76)).multiply(r.makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(0.2, 0.5, 0.2)), 255, 190, 90);
      }
    } else if (gear & Gear.Pistol) {
      const u = work === null ? 0.5 : (time / 4200 + hash(id, 18)) % 1;
      this.pistol.add(m.copy(torso).multiply(t.makeTranslation(0.18, work === null ? 0.08 : 0.32, 0.36)).multiply(r.makeRotationX(work === null ? 0.7 : -0.05)));
      if (work !== null && u < 0.24) {
        const s = u / 0.24, k = 0.12 + 0.3 * s * (1 - s * 0.6);
        this.smoke.add(m.copy(torso).multiply(t.makeTranslation(0.18, 0.36 + 0.3 * s, 0.8 + 0.3 * s)).multiply(r.makeScale(k, k, k)), 226, 222, 214);
      }
    } else if (gear & Gear.Crossbow) {
      const load = work !== null && Math.sin(time * 0.0042 + id) < 0;
      this.crossbow.add(m.copy(torso).multiply(t.makeTranslation(0.05, load ? 0.05 : 0.33, 0.3)).multiply(r.makeRotationX(load ? 1.45 : work === null ? 0.5 : 0)));
    } else if (gear & Gear.Pike) {
      // Basse face aux chevaux, le talon en terre ; droite sinon.
      const brace = facingOf(gear) !== null ? 1.12 - 0.22 * hash(id, 12) + (work ?? 0) * 0.04 : 0;
      this.pike.add(m.copy(torso).multiply(t.makeTranslation(0.2, 0.08, 0.16)).multiply(r.makeRotationX(brace)));
    } else if (gear & Gear.Bow) this.bow.add(m.copy(torso).multiply(t.makeTranslation(-0.17, 0.3, 0.46)));
    else this.spear.add(m);
    if (gear & Gear.Shield) {
      m.copy(torso).multiply(t.makeTranslation(-0.13, 0.16, 0.21));
      (gear & Gear.Knight ? this.ecu : this.shield).add(m, ...color);
    }
    if (gear & Gear.Elite) {
      if (gear & Gear.Treillis) this.beret.add(torso, ...color);
      else this.panache.add(torso, ...color), this.tip.add(torso);
      if (!(gear & (Gear.Habit | Gear.Treillis))) this.cape.add(torso, ...(color.map((c) => Math.round(c * 0.8)) as [number, number, number]));
    }
    if (gear & Gear.Morion) this.morion.add(torso), this.plume.add(torso, ...color);
    else if (gear & Gear.Knight) this.heaume.add(torso);
    else if (gear & Gear.Helmet) this.helmet.add(torso);
    if (gear & Gear.Captain && dress?.sort !== 'treillis') {
      m.copy(torso).multiply(t.makeTranslation(0.05, 0, -0.17));
      this.pole.add(m);
      m.multiply(r.makeRotationY(Math.PI * 0.75 + Math.sin(time * 0.004 + id) * 0.25));
      this.flag.add(m, ...color);
    }
  }

  /** Un cheval, au repère de son cavalier posé au sol. */
  horse(ground: THREE.Matrix4, moving: boolean, time: number, id: number, cloth: [number, number, number] | null = null): void {
    const { m, t, r } = this;
    const c = COATS[Math.floor(hash(id, 41) * COATS.length)];
    this.horseBody.add(ground, ...c);
    if (cloth) this.housse.add(ground, ...cloth);
    for (let k = 0; k < 4; k++) {
      const step = moving ? Math.sin(time * 0.011 + id + (k === 0 || k === 3 ? 0 : Math.PI)) * 0.5 : 0;
      m.copy(ground).multiply(t.makeTranslation(k % 2 ? 0.1 : -0.1, 0.56, k < 2 ? 0.36 : -0.38)).multiply(r.makeRotationX(step));
      this.horseLeg.add(m, ...c);
    }
  }

  /** Un char et son attelage, au repère de celui qui le monte posé au sol. */
  chariot(ground: THREE.Matrix4, color: [number, number, number], moving: boolean, time: number, id: number): void {
    this.car.add(ground, 60 + color[0] * 0.7, 45 + color[1] * 0.7, 30 + color[2] * 0.7);
    const at = new THREE.Matrix4();
    for (const side of [-1, 1]) this.horse(at.copy(ground).multiply(this.t.makeTranslation(side * 0.24, 0, 1.25)), moving, time, id + side);
  }

  /** Les tentes, les feux et les béliers des armées qui campent. Les feux éclairent la nuit, comme les torches. */
  camps(things: CampThing[], tribes: TribeView[], cx: number, cy: number, dist: number, time: number, lights: THREE.Vector3[]): void {
    const range = Math.max(3, dist * 4);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const o of things) {
      const x = o.x - Math.round((o.x - cx) / this.worldW) * this.worldW;
      if (Math.abs(x - cx) > range || Math.abs(o.y - cy) > range) continue;
      const ground = Math.max(0.004, this.heights.at(x, o.y));
      p.set(x, ground, o.y);
      q.setFromAxisAngle(up, Math.atan2(Math.cos(o.angle), Math.sin(o.angle)));
      if (o.kind === 'tente') {
        s.setScalar(0.075 + 0.02 * hash(o.seed, 3));
        const c = tribes[o.tribe].color;
        this.tent.add(this.m.compose(p, q, s), 205 + c[0] * 0.2, 190 + c[1] * 0.2, 155 + c[2] * 0.2);
      } else if (o.kind === 'bélier') this.ram.add(this.m.compose(p, q, s.setScalar(0.11)));
      else if (o.kind === 'trébuchet') {
        const S = 0.17, { arm, stone } = slinging(time, o.seed), { m, t, r } = this;
        const base = new THREE.Matrix4().compose(p, q, s.setScalar(S));
        this.frame.add(base);
        // Le bras pointe vers l'arrière et le bas quand il est couché, vers le haut et l'avant quand il est dressé.
        const a = Math.PI * (1.17 - 0.75 * arm);
        this.beam.add(m.copy(base).multiply(t.makeTranslation(0, 0.8, 0)).multiply(r.makeRotationX(-a)));
        this.crate.add(m.copy(base).multiply(t.makeTranslation(0, 0.8 - Math.sin(a) * 0.24, -Math.cos(a) * 0.24)));
        if (stone >= 0) this.stone.add(m.copy(base).multiply(t.makeTranslation(0, (4 * stone * (1 - stone) * 0.16) / S + (1 - stone) * 1.6, (stone * THROW) / S)));
        else if (arm < 0.6) this.stone.add(m.copy(base).multiply(t.makeTranslation(0, Math.max(0.05, 0.8 + Math.sin(a) * 0.86 - 0.1), Math.cos(a) * 0.86 + 0.25)));
      } else if (o.kind === 'canon') {
        const S = 0.075, { flash, smoke, back, ball } = cannonade(time, o.seed), { m, t, r } = this;
        const base = new THREE.Matrix4().compose(p, q, s.setScalar(S));
        this.cannon.add(m.copy(base).multiply(t.makeTranslation(0, 0, -0.35 * back)));
        for (const side of [-0.52, 0.52]) this.gabion.add(m.copy(base).multiply(t.makeTranslation(side, 0, 0.75)));
        if (flash > 0) this.flame.add(m.copy(base).multiply(t.makeTranslation(0, 0.62, 0.95)).multiply(r.makeRotationX(Math.PI / 2 - 0.12)).multiply(new THREE.Matrix4().makeScale(0.5 * flash, 1.5 * flash, 0.5 * flash)), 255, 190, 90);
        if (smoke >= 0)
          for (let k = 0; k < 6; k++) {
            // Les nuages gonflent vite, montent, puis maigrissent (la transparence est la même pour tous).
            const puff = (0.3 + 1.1 * Math.sqrt(smoke)) * (1 - smoke ** 2) * (0.6 + 0.6 * hash(o.seed + k, 3));
            this.smoke.add(m.copy(base).multiply(t.makeTranslation((hash(o.seed + k, 2) - 0.5) * 1.6 * smoke, 0.65 + smoke * (0.8 + 0.5 * hash(o.seed + k, 4)), 1.1 + 0.35 * k + Math.sqrt(smoke) * 1.1)).multiply(r.makeScale(puff, puff * 0.85, puff)), 228, 224, 216);
          }
        if (ball >= 0) this.stone.add(m.copy(base).multiply(t.makeTranslation(0, 0.62, 1 + (ball * 0.22) / S)), 70, 68, 70);
      } else if (o.kind === 'obusier' || o.kind === 'char') {
        const { flash, smoke, back } = cannonade(time, o.seed), { m, t, r } = this, c = tribes[o.tribe].color, tank = o.kind === 'char', S = tank ? 0.075 : 0.07;
        const base = new THREE.Matrix4().compose(p, q, s.setScalar(S)), coat = (k: number): [number, number, number] => [c[0] * (1 - k) + 96 * k, c[1] * (1 - k) + 104 * k, c[2] * (1 - k) + 74 * k];
        const mouth = new THREE.Matrix4();
        if (tank) {
          this.tank.add(base, ...coat(0.76));
          mouth.copy(base).multiply(t.makeTranslation(0, 0.56, 0)).multiply(r.makeRotationY(0.3 * Math.sin(time / 2600 + o.seed)));
          this.turret.add(mouth, ...coat(0.7));
          mouth.multiply(t.makeTranslation(0, 0.2, 1.55));
        } else {
          this.field.add(m.copy(base).multiply(t.makeTranslation(0, 0, -0.16 * back)), ...coat(0.74));
          mouth.copy(base).multiply(t.makeTranslation(0, 0.74, 1.35));
        }
        if (flash > 0) this.flame.add(m.copy(mouth).multiply(r.makeRotationX(Math.PI / 2 - 0.12)).multiply(t.makeScale(0.4 * flash, 1.2 * flash, 0.4 * flash)), 255, 200, 110);
        if (smoke >= 0 && smoke < 0.6)
          for (let k = 0; k < 4; k++) {
            const a = smoke / 0.6, puff = (0.25 + 0.8 * Math.sqrt(a)) * (1 - a * a) * (0.7 + 0.5 * hash(o.seed + k, 3));
            this.smoke.add(m.copy(mouth).multiply(t.makeTranslation((hash(o.seed + k, 2) - 0.5) * a, 0.7 * a, 0.2 + 0.3 * k * Math.sqrt(a))).multiply(r.makeScale(puff, puff, puff)), 214, 210, 202);
          }
      } else if (o.kind === 'barbelés') {
        q.setFromAxisAngle(up, -o.angle);
        this.wire.add(this.m.compose(p, q, s.set(0.074, 0.05, 0.05)));
      } else if (o.kind === 'tranchée') {
        q.setFromAxisAngle(up, -o.angle);
        this.trench.add(this.m.compose(p, q, s.set(0.078, 0.05, 0.05)));
      } else if (o.kind === 'barricade') this.block.add(this.m.compose(p, q, s.setScalar(0.07)));
      else {
        this.hearth.add(this.m.compose(p, q, s.setScalar(0.07)));
        const f = 0.85 + 0.15 * Math.sin(time * 0.02 + o.seed);
        this.flame.add(this.m.compose(p, q, s.set(0.016, 0.034 * f, 0.016)), 255, 150, 50);
        lights.push(new THREE.Vector3(x, ground + 0.03, o.y));
      }
    }
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.mat.dispose();
  }
}

/** Un écu en pointe, barré de clair, tourné vers +z. */
function ecuShape(): THREE.BufferGeometry {
  const plate = (pts: [number, number][], z: number, c: [number, number, number]) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))).translate(0, 0, z);
    return tint(g, ...c);
  };
  const edge: [number, number][] = [[-0.17, 0.2], [0, 0.24], [0.17, 0.2], [0.16, -0.02], [0.09, -0.24], [0, -0.38], [-0.09, -0.24], [-0.16, -0.02]];
  return merge([plate(edge, 0, [255, 255, 255]), plate([[-0.168, 0.12], [-0.168, 0.02], [0.135, -0.15], [0.158, -0.05]], 0.008, [250, 246, 232]), plate(edge, -0.02, [90, 66, 44])]);
}

/** La housse d'un cheval de guerre : l'encolure, les flancs et la croupe, jusqu'aux genoux. */
function housseShape(): THREE.BufferGeometry {
  const white: [number, number, number] = [255, 255, 255], parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    parts.push(tint(new THREE.BoxGeometry(0.02, 0.52, 0.5).rotateZ(side * 0.1).translate(side * 0.21, 0.52, 0.32), ...white), tint(new THREE.BoxGeometry(0.02, 0.52, 0.5).rotateZ(side * 0.1).translate(side * 0.21, 0.52, -0.34), ...white));
    parts.push(tint(new THREE.BoxGeometry(0.025, 0.05, 1.18).rotateZ(side * 0.1).translate(side * 0.237, 0.28, -0.01), 246, 238, 218));
  }
  parts.push(tint(new THREE.CylinderGeometry(0.185, 0.205, 1.12, 9, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, 0.63, 0), ...white));
  parts.push(tint(new THREE.BoxGeometry(0.4, 0.5, 0.02).translate(0, 0.53, -0.6), ...white), tint(new THREE.BoxGeometry(0.4, 0.44, 0.02).translate(0, 0.52, 0.58), ...white));
  parts.push(tint(new THREE.CylinderGeometry(0.1, 0.17, 0.46, 7).rotateX(0.7).translate(0, 0.88, 0.6), ...white));
  return merge(parts);
}

/** Une charrette couchée sur le flanc, une roue en l'air, des planches et un sac contre elle : une rue barrée (longueur 1, le long de z). */
function cartShape(): THREE.BufferGeometry {
  const wood = (g: THREE.BufferGeometry, k: number) => tint(g, 128 * k, 92 * k, 56 * k), wheel = (z: number) => new THREE.CylinderGeometry(0.27, 0.27, 0.06, 10).rotateZ(Math.PI / 2 - 0.25).translate(-0.12, 0.5, z);
  return merge([
    wood(new THREE.BoxGeometry(0.08, 0.5, 0.95).rotateZ(0.12).translate(0, 0.25, 0), 1),
    wood(new THREE.BoxGeometry(0.26, 0.06, 0.95).translate(0.13, 0.5, 0), 0.85),
    wood(new THREE.BoxGeometry(0.05, 0.05, 0.7).rotateX(-0.6).translate(0, 0.55, 0.62), 0.7),
    wood(new THREE.BoxGeometry(0.05, 0.85, 0.09).rotateZ(-0.5).translate(0.24, 0.36, -0.3), 0.75),
    wood(new THREE.BoxGeometry(0.05, 0.8, 0.09).rotateZ(-0.62).translate(0.26, 0.32, -0.12), 1.1),
    wood(wheel(0.2), 0.62),
    tint(new THREE.IcosahedronGeometry(0.17, 0).scale(1, 0.7, 1.3).translate(-0.2, 0.1, -0.26), 194, 168, 122),
    tint(new THREE.IcosahedronGeometry(0.15, 0).scale(1, 0.7, 1.2).translate(-0.22, 0.09, 0.08), 180, 154, 108),
  ]);
}

/** Une toile tendue sur une perche : deux pans, un fond, et l'entrée sombre du côté +z. */
function tentShape(): THREE.BufferGeometry {
  const w = 0.42, h = 0.62, d = 0.5;
  const tri = (pts: number[], c: [number, number, number]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.computeVertexNormals();
    return tint(g, ...c);
  };
  const quad = (a: number[], b: number[], c: number[], e: number[], col: [number, number, number]) => tri([...a, ...b, ...c, ...a, ...c, ...e], col);
  const A = [-w, 0, d], B = [w, 0, d], T = [0, h, d], a = [-w, 0, -d], b = [w, 0, -d], t = [0, h, -d];
  return merge([
    quad(A, a, t, T, [255, 255, 255]),
    quad(B, T, t, b, [226, 226, 226]),
    tri([...b, ...t, ...a], [214, 214, 214]),
    tri([...A, ...T, ...B], [236, 236, 236]),
    tri([-w * 0.4, 0, d + 0.01, 0, h * 0.72, d + 0.01, w * 0.4, 0, d + 0.01], [58, 46, 38]),
    tint(new THREE.CylinderGeometry(0.02, 0.02, h * 1.2, 4).translate(0, h * 0.6, d), 104, 76, 48),
  ]);
}
