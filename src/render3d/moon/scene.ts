import * as THREE from 'three';
import type { MoonBaseView } from '../../moon/view';
import type { ModuleId } from '../../moon/modules';
import type { Tradition } from '../../society/culture';
import { ISO, makePixelPass, type Look, type Quality } from '../view3d';
import { clearGroup, Kit, palette, type Palette } from './kit';
import { dice, makePatch, RADIUS, type Patch } from './ground';
import { dish, dweller, flame, lander, LINKS, PAD, PLACES, rover, shape, tunnel, walker, yard, type Spot } from './models';
import { makeEarth, makeStars, type City } from './sky';

/**
 * Une base, posée sur son morceau de Lune, avec la vraie planète dans le ciel.
 * Tout ce que l'on voit vient de la simulation : les modules, ceux qui sont dehors, la fusée qui arrive. Le reste (les pas, le rover, la lumière qui
 * tourne) se passe au rythme de l'écran, et ne change rien à la partie.
 */
export type Picked = { kind: 'module'; id: ModuleId } | { kind: 'person'; who: number } | { kind: 'earth' } | null;
export interface Inset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface Shown {
  base: MoonBaseView;
  color: [number, number, number];
  tradition: Tradition;
  seed: number;
  /** La fusée est-elle posée ici ? */
  rocket: boolean;
}
/** Un jour de la Lune, en heures ; et la part où il fait jour (un peu plus que la vraie : c'est de jour que l'on y voit). */
const MOONDAY = 709, LIT = 0.7;
const TAU = Math.PI * 2;

interface Figure {
  who: number;
  body: THREE.Object3D;
  mode: 'dehors' | 'serre' | 'coupole';
  path: [number, number][];
  x: number;
  z: number;
  rest: number;
  step: number;
  small: boolean;
  home: Spot;
  seed: number;
}

export class MoonScene {
  readonly canvas = document.createElement('canvas');
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 160);
  private readonly pixel: ReturnType<typeof makePixelPass> | null;
  private readonly sun = new THREE.DirectionalLight(0xfff4e2, 4.2);
  private readonly shine = new THREE.HemisphereLight(0x8fa6cc, 0x6a6462, 0.42);
  private readonly lamps: THREE.PointLight[] = [];
  private readonly earth: ReturnType<typeof makeEarth>;
  private readonly stars: THREE.Points;
  private world = new THREE.Group();
  private built = new THREE.Group();
  private patch: Patch | null = null;
  private pal: Palette | null = null;
  private key = '';
  private ground = '';
  private shown: Shown | null = null;
  private figures: Figure[] = [];
  private car: { body: THREE.Object3D; path: [number, number][]; x: number; z: number; turn: number; rest: number } | null = null;
  private ship: { body: THREE.Object3D; fire: THREE.Mesh; h: number; dust: THREE.Points } | null = null;
  private crate: THREE.Object3D | null = null;
  private plate: THREE.Object3D | null = null;
  private machines: { body: THREE.Object3D; spot: Spot }[] = [];
  private phase = -1;
  private tick = 0;
  private last = 0;
  private yaw = 0;
  private yawTo = 0;
  private zoom = 1;
  private zoomTo = 1;
  private w = 1;
  private h = 1;
  private px = 1;
  private inset: Inset = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Celui que l'on regarde : son nom flotte au-dessus de sa tête. */
  chosen = -1;

  constructor(private readonly host: HTMLElement, private readonly look: Look, private readonly quality: Quality, map: HTMLCanvasElement | null, cities: City[]) {
    this.canvas.className = 'moon-canvas';
    host.prepend(this.canvas);
    const fine = quality === 'high', flat = look !== 'real';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !flat && fine, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = fine ? THREE.PCFShadowMap : THREE.BasicShadowMap;
    this.pixel = flat ? makePixelPass(ISO[look as '32'], look === '64' && fine ? 4 : 0) : null;
    this.scene.background = new THREE.Color(0x05070d);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(fine ? 2048 : 1024);
    const s = this.sun.shadow.camera;
    (s.left = s.bottom = -16), (s.right = s.top = 16), (s.near = 1), (s.far = 80);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target, this.shine, this.world, this.cam);
    for (let k = 0; k < (fine ? 3 : 2); k++) {
      const l = new THREE.PointLight(0xffb968, 0, 9, 1.6);
      this.lamps.push(l);
      this.scene.add(l);
    }
    this.earth = makeEarth(map, cities, fine);
    this.stars = makeStars(fine ? 1500 : 800);
    this.cam.add(this.earth.mesh, this.earth.halo, this.stars);
    this.world.add(this.built);
  }

  /** Une autre base, ou la même qui a grandi. */
  show(s: Shown): void {
    this.shown = s;
    const b = s.base, ground = `${b.site}:${b.ground}`, key = `${b.id}:${s.color.join()}:${s.tradition}:${b.parts.map((x) => `${x.id}${x.built >= 1 ? '' : Math.floor(x.built * 8)}`).join()}`;
    if (key !== this.key) {
      const other = !this.key.startsWith(`${b.id}:`);
      this.raise(s, ground);
      if (other) (this.figures.forEach((f) => clearGroup(f.body)), (this.figures = []), (this.phase = -1), this.settleShip(s.rocket ? 0 : 1));
      this.key = key;
    }
    this.gather(s);
  }

  private spots(b: MoonBaseView): { id: ModuleId; n: number; built: number; spot: Spot }[] {
    const seen: Partial<Record<ModuleId, number>> = {};
    return b.parts.flatMap((x) => {
      const n = (seen[x.id] = (seen[x.id] ?? 0) + 1) - 1, spot = PLACES[x.id][n];
      return spot ? [{ id: x.id, n, built: x.built, spot }] : [];
    });
  }

  private raise(s: Shown, ground: string): void {
    const b = s.base, list = this.spots(b), fine = this.quality === 'high', seed = Math.imul(s.seed ^ (b.site + 1), 0x9e3779b1) >>> 0;
    clearGroup(this.built);
    this.pal?.dispose();
    this.pal = palette(s.color);
    this.built = new THREE.Group();
    this.world.add(this.built);
    const solid = list.map((x) => x.spot), tracks = trails(list.filter((x) => x.id !== 'sas').map((x) => [x.spot, !['mine', 'glace', 'panneaux', 'pile', 'catapulte', 'oreille', 'moisson'].includes(x.id)]), solid);
    const paint = `${ground}|${list.map((x) => x.id).join()}`;
    if (paint !== this.ground) {
      this.patch?.dispose();
      this.patch = makePatch(seed, b.ground, [...Object.values(PLACES).flat(), PAD].map((q) => [q.x, q.z, q.r] as [number, number, number]), tracks, true, fine);
      this.world.add(this.patch.mesh, this.patch.rocks, this.patch.skirt);
      this.ground = paint;
    }
    const put = (k: Kit, spot: Spot, id: ModuleId | null, upTo = Infinity) => {
      const g = k.build(this.pal!, true, upTo);
      g.position.set(spot.x, this.height(spot.x, spot.z), spot.z);
      g.rotation.y = spot.turn;
      if (id) g.userData.module = id;
      this.built.add(g);
      return g;
    };
    this.machines = [];
    this.plate = this.crate = null;
    for (const x of list) {
      const k = shape(x.id, s.tradition, x.n);
      if (x.built < 1) {
        put(k, x.spot, x.id, k.tall() * x.built);
        put(yard(x.spot.r), x.spot, x.id);
        continue;
      }
      const g = put(k, x.spot, x.id);
      if (x.id === 'moisson') this.machines.push({ body: g, spot: x.spot });
      if (x.id === 'oreille') {
        this.plate = dish().build(this.pal, true);
        const tilt = new THREE.Group();
        tilt.add(this.plate);
        tilt.position.set(0, 1.55, 0);
        g.add(tilt);
        this.plate.rotation.x = 0.75;
        this.plate = tilt;
      }
      if (x.id === 'catapulte') {
        this.crate = new Kit().box('or', 0.4, 0.34, 0.36, [0, 0.06, 0]).box('ville', 0.42, 0.07, 0.38, [0, 0.2, 0]).build(this.pal, true);
        g.add(this.crate);
      }
    }
    const done = (id: ModuleId, n: number) => list.find((x) => x.id === id && x.n === n && x.built >= 1);
    for (const [a, i, c, j] of LINKS) {
      const A = done(a, i), C = done(c, j);
      if (!A || !C) continue;
      const g = tunnel([A.spot.x, A.spot.z], [C.spot.x, C.spot.z]).build(this.pal, true);
      this.built.add(g);
    }
    // La place où l'on se pose : un rond, quatre lampes, et des caisses vides.
    const pad = new Kit();
    pad.tube('brique', 1.62, 1.55, 0.08, [0, 0, 0], [0, 0, 0], 22).ring('ville', 1.3, 0.045, [0, 0.09, 0], [Math.PI / 2, 0, 0], 26);
    for (let j = 0; j < 4; j++) pad.tube('metal', 0.05, 0.05, 0.24, [Math.cos(j * 1.57) * 1.58, 0, Math.sin(j * 1.57) * 1.58]).ball('lampe', 0.07, [Math.cos(j * 1.57) * 1.58, 0.28, Math.sin(j * 1.57) * 1.58], 6);
    for (let j = 0; j < Math.min(5, b.parts.length); j++) pad.box(j % 2 ? 'metal' : 'or', 0.34, 0.3, 0.34, [1.9 + 0.36 * (j % 2), 0.3 * Math.floor(j / 2), -0.8 + 0.4 * Math.floor(j / 2)], [0, j, 0]);
    put(pad, PAD, null);
    const body = rover().build(this.pal, true), was = this.car;
    this.built.add(body);
    this.car = { body, path: [], x: was?.x ?? 1.9, z: was?.z ?? 1.9, turn: was?.turn ?? 0, rest: 1 };
    const h = this.ship?.h ?? (s.rocket ? 0 : 1), hull = lander().build(this.pal, true), fire = flame();
    fire.position.y = 0.3;
    hull.add(fire);
    this.built.add(hull);
    this.ship = { body: hull, fire, h, dust: puff() };
    this.built.add(this.ship.dust);
    // Les figures d'avant avaient l'ancienne palette.
    for (const f of this.figures) clearGroup(f.body);
    this.figures = [];
    const lit = [PLACES.sas[0], done('coupole', 0)?.spot ?? done('chambres', 0)?.spot, done('atelier', 0)?.spot ?? done('serre', 0)?.spot];
    this.lamps.forEach((l, k) => {
      const q = lit[k];
      l.visible = !!q;
      if (q) l.position.set(q.x + q.r * 0.75, 1.7, q.z + q.r * 0.75);
    });
  }
  private settleShip(h: number): void {
    if (this.ship) this.ship.h = h;
  }
  private height(x: number, z: number): number {
    return this.patch ? this.patch.height(x, z) : 0;
  }

  /** Qui est dehors, qui est au jardin, qui est sous le pommier. */
  private gather(s: Shown): void {
    const list = this.spots(s.base).filter((x) => x.built >= 1), greens = list.filter((x) => x.id === 'serre'), bubble = list.find((x) => x.id === 'coupole'), want = new Map<number, Figure['mode']>();
    let out = 0;
    for (const c of s.base.crew) {
      if (/^dort/.test(c.doing)) continue;
      if (c.role === 'jardinier' && greens.length) want.set(c.who, 'serre');
      else if ((c.role === 'enfant' || c.role === 'ancien' || c.role === 'maitre') && bubble) want.set(c.who, 'coupole');
      else if (c.role !== 'enfant' && out < 12) (want.set(c.who, 'dehors'), out++);
    }
    this.figures = this.figures.filter((f) => {
      if (want.get(f.who) === f.mode) return want.delete(f.who), true;
      clearGroup(f.body);
      return false;
    });
    for (const [who, mode] of want) {
      const small = s.base.crew.find((c) => c.who === who)!.role === 'enfant', body = (mode === 'dehors' ? walker(small) : dweller(small)).build(this.pal!, true);
      body.userData.person = who;
      const home = mode === 'serre' ? greens[who % greens.length].spot : mode === 'coupole' ? bubble!.spot : PLACES.sas[0], a = (who * 2.4) % TAU;
      this.built.add(body);
      this.figures.push({ who, body, mode, path: [], x: home.x + Math.cos(a) * home.r * 1.15, z: home.z + Math.sin(a) * home.r * 1.15, rest: (who % 7) * 0.4, step: 0, small, home, seed: who * 97 + 13 });
    }
  }

  setInset(i: Inset): void {
    this.inset = i;
  }
  resize(): void {
    this.w = Math.max(1, this.host.clientWidth);
    this.h = Math.max(1, this.host.clientHeight);
    const dpr = window.devicePixelRatio || 1, most = this.quality === 'high' ? 2 : 1.5;
    if (this.pixel) {
      const { lines } = ISO[this.look as '32'];
      this.px = lines ? Math.max(1, Math.round((Math.min(this.w, this.h) * dpr) / lines)) / dpr : 1 / Math.min(dpr, most);
      this.renderer.setPixelRatio(1 / this.px);
      this.renderer.setSize(this.w, this.h, false);
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      this.pixel.target.setSize(size.x, size.y);
      this.pixel.mat.uniforms.uRes.value.copy(size);
      this.canvas.style.imageRendering = lines ? 'pixelated' : 'auto';
      return;
    }
    this.px = 1 / Math.min(dpr, most);
    this.renderer.setPixelRatio(Math.min(dpr, most));
    this.renderer.setSize(this.w, this.h, false);
  }
  turnBy(dx: number): void {
    this.yawTo -= dx * 0.006;
  }
  zoomBy(k: number): void {
    this.zoomTo = Math.max(0.85, Math.min(3.2, this.zoomTo * k));
  }

  frame(now: number, tick: number, lively: boolean): void {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.tick = tick;
    if (!this.shown || !this.patch) return;
    this.yaw += (this.yawTo - this.yaw) * Math.min(1, dt * 8);
    this.zoom += (this.zoomTo - this.zoom) * Math.min(1, dt * 8);
    this.light(dt);
    this.move(now / 1000, lively ? dt : 0);
    this.aim();
    if (!this.pixel) return this.renderer.render(this.scene, this.cam);
    const u = this.pixel.mat.uniforms, z = this.scale();
    u.uRange.value = this.cam.far - this.cam.near;
    u.uEdge.value = (6 * Math.max(1, this.px)) / z;
    u.uTexel.value = this.px / z;
    u.uExposure.value = 1.15;
    this.renderer.setRenderTarget(this.pixel.target);
    this.renderer.render(this.scene, this.cam);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.pixel.scene, this.pixel.cam);
  }

  /** Points par unité. */
  private scale(): number {
    const w = this.w - this.inset.left - this.inset.right, h = this.h - this.inset.top - this.inset.bottom;
    return Math.max(8, Math.min(w / (2 * RADIUS - (w < 600 ? 1.4 : -1.2)), h / (RADIUS + 7.5))) * this.zoom;
  }
  private aim(): void {
    const z = this.scale(), c = this.cam, i = this.inset, a = Math.PI / 4 + this.yaw, pitch = Math.PI / 6;
    // Le milieu de la scène est au milieu de ce qui reste d'écran, un peu plus bas pour laisser le ciel.
    const cx = (i.left - i.right) / 2 / z, cy = ((i.bottom - i.top) / 2 - this.h * 0.03) / z - 0.6;
    (c.left = -this.w / 2 / z - cx), (c.right = this.w / 2 / z - cx), (c.top = this.h / 2 / z - cy), (c.bottom = -this.h / 2 / z - cy);
    c.updateProjectionMatrix();
    c.position.set(Math.sin(a) * Math.cos(pitch) * 60, Math.sin(pitch) * 60, Math.cos(a) * Math.cos(pitch) * 60);
    c.lookAt(0, 0, 0);
    c.updateMatrixWorld();
    // La Terre ne bouge jamais de sa place dans le ciel.
    const wide = this.w - i.left - i.right > this.h - i.top - i.bottom, R = wide ? 3.1 : 2.7, top = c.top - i.top / z, right = c.right - i.right / z;
    this.earth.place(Math.min(right - R * 1.25, wide ? 13 : 8), Math.min(top - R * 1.25, wide ? 14 : 15), -140, R);
    this.stars.position.set((c.left + c.right) / 2, (c.top + c.bottom) / 2, -150);
    const span = Math.max(c.right - c.left, c.top - c.bottom) * 0.5;
    this.stars.scale.set(span, span, 1);
    (this.stars.material as THREE.PointsMaterial).size = Math.max(this.pixel ? 1 : 1.6, 1.2 / this.px / 1.4);
  }

  private light(dt: number): void {
    const target = (this.tick % MOONDAY) / MOONDAY;
    if (this.phase < 0) this.phase = target;
    let d = target - this.phase;
    if (d < -0.5) d += 1;
    if (d > 0.5) d -= 1;
    this.phase = (this.phase + d * Math.min(1, dt * 1.6) + 1) % 1;
    const k = this.phase / LIT, up = Math.sin(Math.PI * Math.min(1, Math.max(0, k))), day = k < 1 ? Math.min(1, up * 5) : 0;
    // Il reste toujours un peu de côté : là-haut, tout se lit dans les ombres, longues et nettes.
    const a = Math.PI * (0.25 + 0.52 - 0.34 * Math.min(1, k)), el = 0.15 + 0.45 * up;
    const dir = new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
    this.sun.position.copy(dir).multiplyScalar(40);
    this.sun.intensity = 5.4 * day;
    this.sun.visible = day > 0.01;
    this.shine.intensity = 0.34 + 0.75 * (1 - day);
    this.shine.color.set(0x8fa6cc);
    const out = this.shown!.base.dark || !this.shown!.base.crew.length, night = 1 - day, flick = out ? 0 : 0.22 + 0.78 * night;
    this.pal!.glow(this.shown!.base.dark ? 0.04 : flick);
    for (const l of this.lamps) l.intensity = out ? 0 : 9 * night;
    // La Terre est pleine quand il fait nuit ici, et mince quand il fait jour.
    const e = 0.55 * Math.cos(Math.PI * Math.min(1, k));
    this.earth.sun(0.95 * day + 0.3 * night, 0.22, (0.05 + e) * day + night);
    this.earth.turn(this.tick / 24);
  }

  private move(t: number, dt: number): void {
    const solid = this.shown ? this.spots(this.shown.base).map((x) => x.spot) : [], all = [...solid, PAD];
    for (const f of this.figures) {
      if (f.mode !== 'dehors') {
        // À l'intérieur : un petit tour sur place ; les enfants sautent, et mettent longtemps à redescendre.
        const a = f.seed + t * (f.small ? 0.55 : 0.12), r = f.home.r * (f.mode === 'serre' ? 0.32 : 0.52), hop = f.small ? 0.75 * Math.abs(Math.sin(t * 1.15 + f.seed)) : 0;
        f.body.position.set(f.home.x + Math.cos(a) * r * (f.mode === 'serre' ? 1.9 : 1), (f.mode === 'serre' ? 0.3 : 0.46) + hop, f.home.z + Math.sin(a) * r * (f.mode === 'serre' ? 0.3 : 1));
        f.body.rotation.y = -a - Math.PI / 2;
        continue;
      }
      if (f.rest > 0) {
        f.rest -= dt;
        f.step += dt;
        f.body.position.set(f.x, this.height(f.x, f.z) + 0.02 * Math.sin(f.step * 2), f.z);
        continue;
      }
      if (!f.path.length) {
        f.seed = (f.seed * 16807 + 11) % 2147483647;
        const to = all[f.seed % all.length], a = dice(f.seed, 1) * TAU, r = to.r + 0.35;
        f.path = around({ x: f.x, z: f.z, r: 0, turn: 0 }, { x: to.x + Math.cos(a) * r, z: to.z + Math.sin(a) * r, r: 0, turn: 0 }, solid).slice(1);
        if (!f.path.length) f.rest = 1;
        continue;
      }
      const [tx, tz] = f.path[0], dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), go = 0.85 * dt;
      if (d < go || d < 0.02) {
        f.path.shift();
        if (!f.path.length) f.rest = 2.5 + 6 * dice(f.seed, 2);
        continue;
      }
      f.x += (dx / d) * go;
      f.z += (dz / d) * go;
      f.step += dt;
      // On marche en sautant, comme dans un rêve.
      f.body.position.set(f.x, this.height(f.x, f.z) + 0.17 * Math.abs(Math.sin(f.step * 3.1)), f.z);
      f.body.rotation.set(0, Math.atan2(-dz, dx), 0.08);
    }
    const c = this.car;
    if (c) {
      if (c.rest > 0) c.rest -= dt;
      else if (!c.path.length) {
        const far = all.filter((q) => Math.hypot(q.x - c.x, q.z - c.z) > 4), n = Math.floor(t * 7) % Math.max(1, far.length), to = far[n] ?? PAD, a = Math.atan2(c.z - to.z, c.x - to.x), r = to.r + 0.7;
        c.path = around({ x: c.x, z: c.z, r: 0, turn: 0 }, { x: to.x + Math.cos(a) * r, z: to.z + Math.sin(a) * r, r: 0, turn: 0 }, all, 0.55).slice(1);
        if (!c.path.length) c.rest = 2;
      } else {
        const [tx, tz] = c.path[0], dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz), aim = Math.atan2(-dz, dx);
        let turn = aim - c.turn;
        while (turn > Math.PI) turn -= TAU;
        while (turn < -Math.PI) turn += TAU;
        c.turn += Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
        const go = 1.7 * dt * Math.max(0.12, Math.cos(turn));
        if (d < 0.25) {
          c.path.shift();
          if (!c.path.length) c.rest = 4;
        } else (c.x += (dx / d) * go), (c.z += (dz / d) * go);
      }
      c.body.position.set(c.x, this.height(c.x, c.z), c.z);
      c.body.rotation.y = c.turn;
    }
    for (const m of this.machines) {
      const s = Math.sin(t * 0.09 + m.spot.x), away = 1.5 * s, turn = m.spot.turn + (Math.cos(t * 0.09 + m.spot.x) > 0 ? 0 : Math.PI);
      const x = m.spot.x + Math.cos(m.spot.turn) * away, z = m.spot.z - Math.sin(m.spot.turn) * away;
      m.body.position.set(x, this.height(x, z), z);
      m.body.rotation.y += ((turn - m.body.rotation.y + 3 * Math.PI) % TAU - Math.PI) * Math.min(1, dt * 1.2);
    }
    if (this.plate) this.plate.rotation.y = t * 0.05;
    if (this.crate) {
      // Une caisse de temps en temps : elle prend son élan, et ne retombe pas.
      const q = (t % 16) / 16, run = q < 0.35 ? 0 : (q - 0.35) / 0.65, s = Math.min(1, run * 2.6) ** 2.2, over = Math.max(0, run - 1 / 2.6) * 34, y = 0.3 + 2.6 * Math.max(0, s - 0.45) ** 2 * 3.3;
      this.crate.position.set(-4.2 + 8.4 * s + over * 0.82, y + over * 0.8, 0);
      this.crate.rotation.z = s * 0.7;
      this.crate.visible = over < 16;
    }
    const v = this.ship;
    if (v) {
      const goal = this.shown!.rocket ? 0 : 1;
      if (v.h !== goal) v.h = goal > v.h ? Math.min(1, v.h + (dt / 5) * (0.25 + 2.4 * v.h)) : Math.max(0, v.h - (dt / 4.5) * (0.16 + 2.2 * v.h));
      const y = 22 * v.h ** 1.35, fly = v.h !== goal && v.h < 0.99;
      v.body.visible = v.h < 0.99;
      v.body.position.set(PAD.x, this.height(PAD.x, PAD.z) + 0.08 + y, PAD.z);
      v.fire.visible = fly;
      v.fire.scale.set(1, 0.85 + 0.25 * Math.sin(t * 40), 1);
      v.dust.visible = fly && y < 3.4;
      if (v.dust.visible) blow(v.dust, t, 1 - y / 3.4, this.height(PAD.x, PAD.z));
    }
  }

  /** Où est cette personne à l'écran ? */
  whereIs(who: number): { x: number; y: number } | null {
    const f = this.figures.find((q) => q.who === who);
    if (!f) return null;
    const v = f.body.position.clone();
    v.y += f.small ? 0.7 : 0.95;
    return this.onScreen(v);
  }
  private onScreen(v: THREE.Vector3): { x: number; y: number } {
    v.project(this.cam);
    return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h };
  }
  pick(x: number, y: number): Picked {
    let best = -1, near = 26;
    for (const f of this.figures) {
      const at = this.onScreen(f.body.position.clone().setY(f.body.position.y + 0.35)), d = Math.hypot(at.x - x, at.y - y);
      if (d < near) (near = d), (best = f.who);
    }
    if (best >= 0) return { kind: 'person', who: best };
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.cam);
    for (const hit of ray.intersectObjects(this.built.children, true)) {
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.module) o = o.parent;
      if (o) return { kind: 'module', id: o.userData.module as ModuleId };
    }
    return this.earth.at(x, y, (v) => this.onScreen(v)) ? { kind: 'earth' } : null;
  }

  dispose(): void {
    this.patch?.dispose();
    clearGroup(this.built);
    this.pal?.dispose();
    this.earth.dispose();
    this.stars.geometry.dispose();
    (this.stars.material as THREE.Material).dispose();
    if (this.pixel) {
      this.pixel.target.depthTexture?.dispose();
      this.pixel.target.dispose();
      this.pixel.mat.dispose();
    }
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}

/** Les chemins que l'on finit par faire : chacun part de ce qui est déjà tout près, et rejoint l'abri de proche en proche. */
function trails(to: [Spot, boolean][], solid: Spot[]): { pts: [number, number][]; feet: boolean }[] {
  const joined: Spot[] = [PLACES.sas[0]], left: [Spot, boolean][] = [[PAD, false], ...to], out: { pts: [number, number][]; feet: boolean }[] = [];
  while (left.length) {
    let best = [0, 0], near = Infinity;
    left.forEach(([s], i) => joined.forEach((j, k) => {
      const d = Math.hypot(s.x - j.x, s.z - j.z) - s.r - j.r;
      if (d < near) (near = d), (best = [i, k]);
    }));
    const [[s, feet]] = left.splice(best[0], 1);
    out.push({ pts: around(joined[best[1]], s, solid), feet });
    joined.push(s);
  }
  return out;
}

/** Un chemin d'un endroit à l'autre, qui contourne ce que l'on a bâti. */
export function around(a: Spot, b: Spot, solid: Spot[], wide = 0.3): [number, number][] {
  const out: [number, number][] = [[a.x, a.z]];
  let [x, z] = out[0];
  for (let guard = 0; guard < 6; guard++) {
    const dx = b.x - x, dz = b.z - z, l = Math.hypot(dx, dz);
    if (l < 0.01) break;
    let first: Spot | null = null, soon = l;
    for (const s of solid) {
      if (Math.hypot(s.x - b.x, s.z - b.z) < s.r + wide * 0.9 || Math.hypot(s.x - x, s.z - z) < s.r + wide * 0.9) continue;
      const t = ((s.x - x) * dx + (s.z - z) * dz) / l, off = Math.abs((s.x - x) * dz - (s.z - z) * dx) / l;
      if (t > 0 && t < soon && off < s.r + wide * 0.8) (soon = t), (first = s);
    }
    if (!first) break;
    const side = (first.x - x) * dz - (first.z - z) * dx > 0 ? 1 : -1, r = first.r + wide * 1.5;
    x = first.x - (dz / l) * r * side;
    z = first.z + (dx / l) * r * side;
    out.push([x, z]);
  }
  out.push([b.x, b.z]);
  return out;
}

const PUFFS = 70;
function puff(): THREE.Points {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xb9b1a4, size: 5, sizeAttenuation: false, transparent: true, opacity: 0.6, depthWrite: false }));
  p.frustumCulled = false;
  p.visible = false;
  return p;
}
/** La poussière file à plat, sans tourbillon : il n'y a pas d'air pour la porter. */
function blow(p: THREE.Points, t: number, k: number, ground: number): void {
  const at = p.geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < PUFFS; i++) {
    const a = i * 2.399, q = (t * 0.9 + dice(i, 4)) % 1, d = 0.8 + q * 5.5;
    at.setXYZ(i, PAD.x + Math.cos(a) * d, ground + 0.1 + 0.9 * q * (1 - q) * dice(i, 5) * 2, PAD.z + Math.sin(a) * d);
  }
  at.needsUpdate = true;
  (p.material as THREE.PointsMaterial).opacity = 0.65 * k;
}
