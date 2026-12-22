import { drawTribeMarks, type TribeMark } from '../render/tribeMarks';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { PeopleView } from '../agents/people';
import type { ClimateView } from '../climate/climate';
import type { TribeView } from '../agents/people';
import type { FireView } from '../climate/fire';
import type { Camera } from '../render/camera';
import type { World } from '../world/world';
import { Roads3D } from './roads3d';
import { Ships3D } from './ships3d';
import { Armies3D } from './armies3d';
import type { ArmyTracker } from '../render/armies';
import { Camp3D, fieldRect } from './camp3d';
import { Flora3D } from './flora3d';
import { PERSON_HEIGHT, People3D } from './people3d';
import { Sky } from './sky';
import { NIGHT_FLOOR, Terrain3D, dayUniforms } from './terrain3d';

export type Quality = 'low' | 'high';
/** Style de la vue : isométrique en gros pixels (façon jeu 16 bits) ou réaliste. */
export type Look = 'pixel' | 'real';

/** Réglages de chaque qualité : légère (téléphone) ou haute (PC). */
const QUALITY = {
  low: { bloom: false, res: 1, pixelRatio: 1.5, shadows: false, trees: 5000, grass: 2500, detail: 0, lights: 2, octaves: 3, antialias: false, drops: 500 },
  high: { bloom: true, res: 2, pixelRatio: 2, shadows: true, trees: 14000, grass: 10000, detail: 1, lights: 6, octaves: 5, antialias: true, drops: 1400 },
} as const;

const FOV = 38;
const DEG = Math.PI / 180;
/** Style pixel : inclinaison de la vue (30° donne des cases deux fois plus larges que hautes, comme dans les jeux isométriques). */
const ISO_PITCH = 30;
/** En dessous de ce zoom (pixels par case), on montre les tribus ; au-dessus, chaque habitant (comme en 2D). */
const PEOPLE_ZOOM = 10;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Ce qu'il faut pour dessiner une image. */
export interface Frame3D {
  cam: Camera;
  people: PeopleView | null;
  /** Positions affichées (fluides) des habitants, et leur déplacement. */
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  /** Heure de jeu affichée. */
  tick: number;
  /** Montre-t-on le jour et la nuit (non aux vitesses rapides) ? */
  daylight: boolean;
  /** Temps d'animation (ms, arrêté en pause), temps des troupeaux, horloge réelle, durée de l'image. */
  time: number;
  herdTime: number;
  now: number;
  dt: number;
  selected: [number, number] | null;
  selectedPerson: number;
  climate: ClimateView | null;
  fire: FireView | null;
  /** Les armées en campagne. */
  war: ArmyTracker | null;
}

export type Hit3D = { kind: 'person'; k: number } | { kind: 'tribe'; id: number } | { kind: 'tile'; x: number; y: number } | null;

/**
 * La vue 3D : même simulation, même caméra que la carte 2D (endroit regardé + zoom), mais le monde
 * est dessiné en relief avec WebGL (Three.js) : terrain, mer, ciel, lumière du soleil selon l'heure,
 * arbres, camps et habitants quand on s'approche.
 */
export class View3D {
  /** Rotation autour de l'endroit regardé (0 : nord en haut) et inclinaison ajoutée par l'utilisateur, en radians. */
  yaw = 0;
  tilt = 0;
  private renderer!: THREE.WebGLRenderer;
  /** Haute qualité : rendu en plusieurs passes, pour le halo des feux et du soleil. */
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private canvas!: HTMLCanvasElement;
  private readonly scene = new THREE.Scene();
  private readonly persp = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1000);
  /** Style pixel : vue sans perspective (les lignes parallèles restent parallèles). */
  private readonly ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  private camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = this.persp;
  /** Style pixel : l'image est rendue en petit, puis agrandie sans lissage (taille d'un gros pixel, en pixels CSS). */
  private px = 3;
  private pixel: { target: THREE.WebGLRenderTarget; scene: THREE.Scene; cam: THREE.OrthographicCamera; mat: THREE.ShaderMaterial } | null = null;
  /** Rotation affichée : en style pixel, elle tourne par quarts de tour, en douceur. */
  private shownYaw = NaN;
  private readonly ray = new THREE.Raycaster();
  private terrain: Terrain3D | null = null;
  private sky: Sky | null = null;
  private flora: Flora3D | null = null;
  private people: People3D | null = null;
  private camp: Camp3D | null = null;
  private roads: Roads3D | null = null;
  private ships: Ships3D | null = null;
  private armies: Armies3D | null = null;
  private world: World | null = null;
  private climate: ClimateView | null = null;
  private burnt: Uint8Array | undefined;
  private land: { owner: Int16Array; tribes: { id: number; color: [number, number, number] }[]; range?: Int16Array | null } | null = null;
  private targetY = 0;
  private showNight = 1;
  private rainLevel = 0;
  private snowy = false;
  private rain: THREE.LineSegments | null = null;
  private snow: THREE.Points | null = null;
  private dropSeeds = new Float32Array(0);
  private selection: THREE.LineLoop | null = null;
  private selectionKey = '';
  private viewW = 1;
  private viewH = 1;
  private lastCam: Camera | null = null;

  constructor(
    private readonly host: HTMLElement,
    public quality: Quality,
    public look: Look = 'pixel',
  ) {
    this.createRenderer();
  }

  private get q() {
    return QUALITY[this.quality];
  }

  private createRenderer(): void {
    const pixel = this.look === 'pixel';
    this.canvas = document.createElement('canvas');
    // Les gros pixels restent nets quand le navigateur agrandit l'image.
    if (pixel) this.canvas.style.imageRendering = 'pixelated';
    this.host.append(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: this.q.antialias && !pixel, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = this.q.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = pixel ? this.ortho : this.persp;
    this.composer = null;
    this.bloom = null;
    this.pixel = pixel ? makePixelPass() : null;
    if (this.q.bloom && !pixel) {
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 1);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.resize();
  }

  /** Change de qualité ou de style : tout est reconstruit (le relief n'a pas la même finesse). */
  setLook(quality: Quality, look: Look): void {
    if (quality === this.quality && look === this.look) return;
    this.clearWorld();
    this.composer?.dispose();
    if (this.pixel) {
      this.pixel.target.dispose();
      this.pixel.target.depthTexture?.dispose();
      this.pixel.mat.dispose();
      (this.pixel.scene.children[0] as THREE.Mesh).geometry.dispose();
    }
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.quality = quality;
    this.look = look;
    this.shownYaw = NaN;
    this.createRenderer();
    if (this.world) this.setWorld(this.world);
  }

  resize(): void {
    this.viewW = Math.max(1, this.host.clientWidth);
    this.viewH = Math.max(1, this.host.clientHeight);
    if (this.pixel) {
      // Environ 260 gros pixels sur le petit côté de l'écran (une console 16 bits en affichait 224).
      this.px = Math.max(2, Math.min(5, Math.round(Math.min(this.viewW, this.viewH) / 260)));
      this.renderer.setPixelRatio(1 / this.px);
      this.renderer.setSize(this.viewW, this.viewH, false);
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      this.pixel.target.setSize(size.x, size.y);
      this.pixel.mat.uniforms.uRes.value.copy(size);
      return;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.pixelRatio));
    this.renderer.setSize(this.viewW, this.viewH, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(this.viewW, this.viewH);
    }
    this.persp.aspect = this.viewW / this.viewH;
    this.persp.updateProjectionMatrix();
  }

  private clearWorld(): void {
    this.terrain?.dispose();
    this.sky?.dispose();
    this.flora?.dispose();
    this.people?.dispose();
    this.camp?.dispose();
    this.roads?.dispose();
    this.ships?.dispose();
    this.armies?.dispose();
    for (const o of [this.rain, this.snow, this.selection]) {
      o?.geometry.dispose();
      (o?.material as THREE.Material | undefined)?.dispose();
    }
    this.scene.clear();
    this.terrain = this.sky = this.flora = this.people = this.camp = this.roads = this.ships = this.armies = null;
    this.rain = this.snow = this.selection = null;
    this.selectionKey = '';
  }

  setWorld(world: World): void {
    this.clearWorld();
    this.world = world;
    const q = this.q;
    this.terrain = new Terrain3D(world, { res: q.res, shadows: q.shadows });
    this.sky = new Sky(world.width, world.height, { shadows: q.shadows, clouds: true, octaves: q.octaves });
    const terrain = this.terrain;
    this.flora = new Flora3D(world, terrain.heights, (x, y, m) => terrain.isWet(x, y, m), q.trees, q.shadows, q.detail, q.grass);
    this.people = new People3D(this.terrain.heights, world.width, q.shadows);
    this.camp = new Camp3D(world, this.terrain.heights, q.shadows, q.lights);
    this.roads = new Roads3D(terrain.heights, (x, y) => terrain.isWet(x, y, 0));
    this.ships = new Ships3D(world, q.shadows);
    this.armies = new Armies3D(this.terrain.heights, world.width, q.shadows);
    this.people.arms = this.armies;
    this.scene.add(this.terrain.group, this.roads.group, this.ships.group, this.armies.group, this.sky.group, this.flora.group, this.camp.group, this.people.group);
    this.scene.fog = this.sky.fog;
    if (this.look === 'pixel') {
      // Sans perspective, pas de brume au loin : tout est à la même distance.
      this.sky.fog.near = 1e5;
      this.sky.fog.far = 2e5;
    }

    // Pluie (traits) et neige (flocons) autour de l'endroit regardé.
    const n = q.drops;
    this.dropSeeds = new Float32Array(n * 4);
    for (let k = 0; k < n * 4; k++) this.dropSeeds[k] = Math.random();
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xc8d7e6, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xf5f8ff, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    for (const o of [this.rain, this.snow]) {
      o.frustumCulled = false;
      o.visible = false;
      o.renderOrder = 7;
      this.scene.add(o);
    }
    this.selection = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.95, fog: false }));
    this.selection.renderOrder = 9;
    this.selection.frustumCulled = false;
    this.selection.visible = false;
    this.scene.add(this.selection);

    this.targetY = NaN;
    if (this.climate && this.climate.snow.length === world.width * world.height) this.setClimate(this.climate, this.burnt);
    if (this.land) this.terrain.setTerritory(this.land.owner, this.land.tribes, this.land.range);
  }

  /** Nouvelle planète : on oublie les saisons et les territoires de l'ancienne. */
  forget(): void {
    this.climate = null;
    this.burnt = undefined;
    this.land = null;
  }

  setClimate(c: ClimateView, burnt?: Uint8Array): void {
    this.climate = c;
    this.burnt = burnt;
    this.terrain?.setClimate(c, burnt);
    this.flora?.setClimate(c, burnt);
  }

  setTerritory(owner: Int16Array, tribes: { id: number; color: [number, number, number] }[], range?: Int16Array | null): void {
    this.land = { owner, tribes, range };
    this.terrain?.setTerritory(owner, tribes, range);
  }

  setFire(fire: FireView, now: number): void {
    this.camp?.setFire(fire, now);
  }

  /** Faut-il continuer d'animer même si rien d'autre ne bouge (incendie qui s'estompe, averse) ? */
  get animating(): boolean {
    return !!this.camp?.glowing || this.rainLevel > 0.02 || this.turning;
  }

  /** Style pixel : la vue est-elle en train de tourner d'un quart de tour ? */
  private turning = false;

  /** Rotation visée : celle de l'utilisateur, ou en style pixel le quart de tour le plus proche (en diagonale, de près). */
  private yawGoal(cam: Camera): number {
    if (this.look !== 'pixel') return this.yaw;
    const quarter = Math.PI / 2;
    return Math.round(this.yaw / quarter) * quarter + (Math.PI / 4) * this.isoNear(cam);
  }

  /** Style pixel : 0 de très loin (planète vue d'en haut, nord en haut), 1 de près (vue isométrique). */
  private isoNear(cam: Camera): number {
    return smooth(Math.log(5), Math.log(24), Math.log(cam.zoom));
  }

  /** Distance de la caméra à l'endroit regardé, pour que le zoom (pixels par case) soit le même qu'en 2D. */
  private distOf(cam: Camera): number {
    return this.viewH / (cam.zoom * 2 * Math.tan((FOV * DEG) / 2));
  }

  /** Inclinaison de la vue au-dessus de l'horizon : presque à la verticale de loin, penchée de près. */
  private pitchOf(cam: Camera): number {
    if (this.look === 'pixel') return (ISO_PITCH + (78 - ISO_PITCH) * (1 - this.isoNear(cam))) * DEG;
    // De très près, on se met presque à hauteur d'homme.
    const auto = 80 - 48 * smooth(Math.log(3), Math.log(90), Math.log(cam.zoom)) - 10 * smooth(Math.log(300), Math.log(2500), Math.log(cam.zoom));
    return Math.max(10, Math.min(88, auto + this.tilt / DEG)) * DEG;
  }

  private placeCamera(cam: Camera): number {
    const heights = this.terrain!.heights;
    const dist = this.distOf(cam);
    const ground = Math.max(0, heights.at(cam.cx, cam.cy));
    // La hauteur visée suit le sol en douceur (pas de saut en passant une crête).
    this.targetY = Number.isNaN(this.targetY) ? ground : this.targetY + (ground - this.targetY) * 0.2;
    const pitch = this.pitchOf(cam);
    const yaw = this.shownYaw;
    if (this.look === 'pixel') return this.placeOrtho(cam, pitch, yaw, dist);
    const c = this.persp;
    c.position.set(cam.cx + Math.sin(yaw) * Math.cos(pitch) * dist, this.targetY + Math.sin(pitch) * dist, cam.cy + Math.cos(yaw) * Math.cos(pitch) * dist);
    // Jamais sous le relief.
    const floor = Math.max(0, heights.at(c.position.x, c.position.z)) + Math.max(0.02, dist * 0.06);
    if (c.position.y < floor) c.position.y = floor;
    c.up.set(0, 1, 0);
    c.lookAt(cam.cx, this.targetY, cam.cy);
    c.near = Math.max(0.004, dist * 0.03);
    c.far = dist * 30 + 300;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    return dist;
  }

  /**
   * Style pixel : vue isométrique sans perspective. La caméra avance par pas d'un gros pixel,
   * pour que l'image ne scintille pas quand on se déplace.
   */
  private placeOrtho(cam: Camera, pitch: number, yaw: number, dist: number): number {
    const c = this.ortho;
    const halfW = this.viewW / cam.zoom / 2, halfH = this.viewH / cam.zoom / 2;
    const back = halfH * 2.2 + 30;
    c.left = -halfW;
    c.right = halfW;
    c.top = halfH;
    c.bottom = -halfH;
    c.near = 0.1;
    c.far = back + halfH * 2.2 + 60;
    c.position.set(cam.cx + Math.sin(yaw) * Math.cos(pitch) * back, this.targetY + Math.sin(pitch) * back, cam.cy + Math.cos(yaw) * Math.cos(pitch) * back);
    c.up.set(0, 1, 0);
    c.lookAt(cam.cx, this.targetY, cam.cy);
    c.updateMatrixWorld();
    const step = (halfW * 2) / Math.max(1, this.pixel!.target.width);
    const right = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1);
    const r = c.position.dot(right), u = c.position.dot(up);
    c.position.addScaledVector(right, Math.round(r / step) * step - r).addScaledVector(up, Math.round(u / step) * step - u);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    return dist;
  }

  render(f: Frame3D): void {
    const { world, terrain, sky, flora, people, camp } = this;
    if (!world || !terrain || !sky || !flora || !people || !camp) return;
    const cam = f.cam;
    this.lastCam = cam;
    // Style pixel : la vue tourne d'un quart de tour en douceur.
    const goal = this.yawGoal(cam);
    if (Number.isNaN(this.shownYaw) || this.look !== 'pixel') this.shownYaw = goal;
    else this.shownYaw += (goal - this.shownYaw) * Math.min(1, f.dt / 120);
    this.turning = Math.abs(goal - this.shownYaw) > 0.002;
    if (!this.turning) this.shownYaw = goal;
    const dist = this.placeCamera(cam);
    terrain.place(cam.cx);
    // Les territoires restent lisibles à tous les zooms : un voile plus fort de loin, une frontière fine de près.
    terrain.setVeil(this.veil);
    if (this.veil > 0) terrain.setLandLook(1.9, 1, Math.min(0.45, Math.max(0.05, 8 / cam.zoom)));
    else terrain.setLandLook(cam.zoom < 20 ? 1 : cam.zoom < 80 ? 1 - (0.6 * (cam.zoom - 20)) / 60 : 0.4, 1, Math.min(0.45, Math.max(0.03, 6 / cam.zoom)));

    // Le jour et la nuit apparaissent et disparaissent en douceur.
    this.showNight += ((f.daylight ? 1 : 0) - this.showNight) * Math.min(1, f.dt / 400);
    this.updateWeather(f, dist);
    sky.update(this.camera, f.tick, cam.cx, cam.cy, this.targetY, dist, this.showNight, this.rainLevel * (this.snowy ? 0.5 : 1));
    if (this.look !== 'pixel') {
      sky.fog.near = dist * 2.5;
      sky.fog.far = dist * 18 + 30;
    }
    dayUniforms.uTime.value = f.time / 1000;
    const night = 1 - smooth(NIGHT_FLOOR, 0.5, sky.day);

    const tribes = f.people?.tribes ?? [];
    const clearings: [number, number][] = [];
    for (const t of tribes) {
      if (t.population <= 0) continue;
      clearings.push([t.campX, t.campY]);
      if (t.field > 0.01) {
        const [fx, , size] = fieldRect(t);
        clearings.push([t.campX + fx + size / 2, t.campY]);
      }
    }
    // Une armée qui assiège abat les arbres pour ses feux et ses tentes ; on se bat en terrain dégagé.
    for (const a of f.people?.armies ?? []) if (a.state === 'siège') clearings.push([a.x, a.y]);
    for (const b of f.people?.battles ?? []) if (b.end < 0) clearings.push([b.x, b.y]);
    // Sur une carte à thème, les arbres cacheraient les territoires.
    flora.group.visible = this.veil === 0;
    flora.setCamps(clearings);
    const cleared = this.roads?.update(tribes, world.width, cam.cx);
    if (cleared) flora.setRoads(cleared);
    this.ships?.update(tribes, cam.cx, cam.cy, dist, f.herdTime, f.war?.ships(tribes, f.herdTime));
    this.armies?.begin();
    flora.update(cam.cx, cam.cy, dist, f.now);
    if (this.look === 'pixel') {
      // Vue isométrique : seuls les arbres juste devant l'endroit regardé peuvent le cacher.
      const a = this.shownYaw;
      flora.setSight(cam.cx + Math.sin(a) * 0.6, cam.cy + Math.cos(a) * 0.6, cam.cx, cam.cy, Math.min(dist, 1.2));
    } else flora.setSight(this.camera.position.x, this.camera.position.z, cam.cx, cam.cy, dist);
    if (f.people && f.x.length === f.people.id.length) {
      people.group.visible = true;
      people.update({ v: f.people, x: f.x, y: f.y, vx: f.vx, vy: f.vy, cx: cam.cx, cy: cam.cy, zoom: cam.zoom, dist, time: f.time, selectedId: f.selectedPerson, pixelRatio: this.renderer.getPixelRatio() });
      this.armies?.camps(f.war?.camps(tribes) ?? [], tribes, cam.cx, cam.cy, dist, f.time, people.torches);
    } else people.group.visible = false;
    this.armies?.end();
    camp.update({ tribes, climate: f.climate, fire: f.fire, cx: cam.cx, cy: cam.cy, dist, zoom: cam.zoom, time: f.time, herdTime: f.herdTime, now: f.now, night, torches: people.group.visible ? people.torches : [], facing: this.camera.quaternion });
    terrain.setFireGlow(camp.groundGlow);
    this.updateSelection(f.selected, cam.cx);
    if (this.pixel) {
      // Rendu en petit, puis palette réduite, contours et agrandissement en gros pixels.
      const px = this.pixel;
      this.renderer.setRenderTarget(px.target);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(null);
      const u = px.mat.uniforms;
      u.uRange.value = this.ortho.far - this.ortho.near;
      u.uEdge.value = (8 * this.px) / cam.zoom;
      // Les nuits des jeux de l'époque restent lisibles : on éclaircit l'image quand il fait sombre.
      u.uExposure.value = 1.3 * (1 + 1.6 * night);
      this.renderer.render(px.scene, px.cam);
    } else if (this.composer && this.bloom) {
      // Le halo est discret le jour (reflets du soleil sur la neige ou l'eau) et marqué la nuit autour des feux.
      this.bloom.strength = 0.12 + 0.75 * night;
      this.bloom.threshold = 1.5 - 1.1 * night;
      this.composer.render();
    } else this.renderer.render(this.scene, this.camera);
  }

  /** Averses et neige au-dessus de l'endroit regardé (même règle que sur la carte 2D). */
  private updateWeather(f: Frame3D, dist: number): void {
    const { world, rain, snow } = this;
    if (!world || !rain || !snow) return;
    const cam = f.cam;
    let target = 0;
    if (f.climate && cam.zoom >= 14) {
      const W = world.width;
      const i = Math.max(0, Math.min(world.height - 1, Math.floor(cam.cy))) * W + (((Math.floor(cam.cx) % W) + W) % W);
      if (world.elevation[i] >= 0) {
        const r = f.climate.rain[i] / 255;
        this.snowy = f.climate.temperature[i] - 64 < 1;
        const hour = f.tick + i * 7.3;
        const phase = 0.5 + 0.25 * Math.sin(hour * 0.21) + 0.25 * Math.sin(hour * 0.057 + 1.3);
        if (r > 0.2 && phase < r * 0.9) target = Math.min(1, (r - 0.1) * 1.4);
      }
    }
    this.rainLevel += (target - this.rainLevel) * Math.min(1, f.dt / 900);
    const on = this.rainLevel > 0.02;
    rain.visible = on && !this.snowy;
    snow.visible = on && this.snowy;
    if (!on) return;
    const n = Math.round((this.dropSeeds.length / 4) * this.rainLevel);
    const box = dist * 1.5, t = f.now / 1000, s = this.dropSeeds;
    const ox = cam.cx, oy = this.targetY, oz = cam.cy;
    if (this.snowy) {
      const p = snow.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < n; k++) {
        const fall = (s[k * 4 + 1] + t * (0.05 + 0.05 * s[k * 4 + 3])) % 1;
        const sway = Math.sin(t * (0.6 + s[k * 4 + 3]) + k) * 0.02;
        p.setXYZ(k, ox + (((s[k * 4] + sway + t * 0.01) % 1) - 0.5) * box, oy + (1 - fall) * box * 0.8, oz + (s[k * 4 + 2] - 0.5) * box);
      }
      p.needsUpdate = true;
      snow.geometry.setDrawRange(0, n);
      (snow.material as THREE.PointsMaterial).size = Math.max(1, 2.5 * this.renderer.getPixelRatio());
    } else {
      const p = rain.geometry.getAttribute('position') as THREE.BufferAttribute;
      const len = box * 0.022;
      (rain.material as THREE.LineBasicMaterial).opacity = (0.1 + 0.16 * (this.sky?.day ?? 1)) * (1 - 0.6 * smooth(3, 12, dist));
      for (let k = 0; k < n; k++) {
        const fall = (s[k * 4 + 1] + t * (0.9 + 0.5 * s[k * 4 + 3])) % 1;
        const x = ox + (s[k * 4] - 0.5) * box, y = oy + (1 - fall) * box * 0.8, z = oz + (s[k * 4 + 2] - 0.5) * box;
        p.setXYZ(k * 2, x, y, z);
        p.setXYZ(k * 2 + 1, x + len * 0.2, y + len, z);
      }
      p.needsUpdate = true;
      rain.geometry.setDrawRange(0, n * 2);
    }
  }

  /** Le cadre de la case choisie, posé sur le relief. */
  private updateSelection(selected: [number, number] | null, cx: number): void {
    const sel = this.selection!;
    if (!selected || !this.terrain || !this.world) {
      sel.visible = false;
      return;
    }
    const W = this.world.width;
    let x0 = selected[0];
    if (x0 + 0.5 - cx > W / 2) x0 -= W;
    if (cx - x0 - 0.5 > W / 2) x0 += W;
    const key = `${x0},${selected[1]}`;
    if (key !== this.selectionKey) {
      this.selectionKey = key;
      const pts: number[] = [];
      const N = 6, hs = this.terrain.heights;
      const edge = (ax: number, ay: number, bx: number, by: number) => {
        for (let k = 0; k < N; k++) {
          const x = ax + ((bx - ax) * k) / N, y = ay + ((by - ay) * k) / N;
          pts.push(x, Math.max(0, hs.at(x, y)) + 0.01, y);
        }
      };
      const y0 = selected[1];
      edge(x0, y0, x0 + 1, y0);
      edge(x0 + 1, y0, x0 + 1, y0 + 1);
      edge(x0 + 1, y0 + 1, x0, y0 + 1);
      edge(x0, y0 + 1, x0, y0);
      sel.geometry.dispose();
      sel.geometry = new THREE.BufferGeometry();
      sel.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    }
    sel.visible = true;
  }

  /** Position à l'écran (pixels CSS) d'un point du monde ; null s'il est derrière la caméra. */
  private project(x: number, h: number, y: number, out: { x: number; y: number }): boolean {
    const v = this.tmp.set(x, h, y).project(this.camera);
    if (v.z > 1 || v.z < -1) return false;
    out.x = (v.x * 0.5 + 0.5) * this.viewW;
    out.y = (-v.y * 0.5 + 0.5) * this.viewH;
    return true;
  }
  private readonly tmp = new THREE.Vector3();

  private wrapX(x: number, cx: number): number {
    const W = this.world!.width;
    let dx = x - cx;
    if (dx > W / 2) dx -= W;
    if (dx < -W / 2) dx += W;
    return cx + dx;
  }

  /** Point du sol (en cases) sous un pixel de l'écran : on avance le long du rayon jusqu'à toucher le relief ou la mer. */
  groundAt(sx: number, sy: number): [number, number] | null {
    if (!this.terrain) return null;
    const hs = this.terrain.heights;
    this.ray.setFromCamera(new THREE.Vector2((sx / this.viewW) * 2 - 1, -(sy / this.viewH) * 2 + 1), this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    let t = 0;
    const max = this.camera.far;
    for (let k = 0; k < 400 && t < max; k++) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      const gap = y - Math.max(0, hs.at(x, z));
      if (gap <= 0.001) return [x, z];
      if (d.y >= 0 && gap > 12) return null;
      t += Math.max(0.004, gap * 0.45);
    }
    return null;
  }

  /** Ce qui se trouve sous le doigt : un habitant, une tribu, sinon une case. */
  pick(sx: number, sy: number, f: { cam: Camera; people: PeopleView | null; x: Float32Array; y: Float32Array }): Hit3D {
    if (!this.terrain || !this.world) return null;
    const hs = this.terrain.heights;
    const pt = { x: 0, y: 0 };
    const v = f.people;
    if (v && f.cam.zoom < PEOPLE_ZOOM) {
      let best = -1, bestD = 24;
      for (const t of v.tribes) {
        if (t.population <= 0) continue;
        const x = this.wrapX(t.campX, f.cam.cx);
        if (!this.project(x, Math.max(0, hs.at(x, t.campY)), t.campY, pt)) continue;
        const d = Math.hypot(pt.x - sx, pt.y - sy);
        if (d < bestD) (bestD = d), (best = t.id);
      }
      if (best >= 0) return { kind: 'tribe', id: best };
    } else if (v && f.x.length === v.id.length) {
      let best = -1, bestD = 20;
      for (let k = 0; k < v.id.length; k++) {
        const x = this.wrapX(f.x[k], f.cam.cx);
        if (Math.abs(x - f.cam.cx) > 40 || Math.abs(f.y[k] - f.cam.cy) > 40) continue;
        if (!this.project(x, Math.max(0, hs.at(x, f.y[k])) + PERSON_HEIGHT * 0.5, f.y[k], pt)) continue;
        const d = Math.hypot(pt.x - sx, pt.y - sy);
        if (d < bestD) (bestD = d), (best = k);
      }
      if (best >= 0) return { kind: 'person', k: best };
    }
    const g = this.groundAt(sx, sy);
    if (!g || g[1] < 0 || g[1] >= this.world.height) return null;
    const W = this.world.width;
    return { kind: 'tile', x: ((Math.floor(g[0]) % W) + W) % W, y: Math.floor(g[1]) };
  }

  /** Où tombe un point du sol à l'écran (null : derrière la caméra). */
  screenOf(x: number, y: number): [number, number] | null {
    if (!this.terrain) return null;
    const pt = { x: 0, y: 0 };
    return this.project(x, Math.max(0, this.terrain.heights.at(x, y)), y, pt) ? [pt.x, pt.y] : null;
  }

  /** Cartes à thème : le paysage s'efface (0 : normal, 1 : gris sombre) sous des territoires plus francs. */
  veil = 0;

  /** Noms des tribus (et de la personne choisie) par-dessus la vue, sur le calque 2D. */
  drawLabels(ctx: CanvasRenderingContext2D, f: Frame3D, tag: (t: TribeView) => string = (t) => `${t.name} · ${t.population}`, focus = -1, always = false): void {
    const v = f.people;
    if (!v || !this.terrain) return;
    const hs = this.terrain.heights;
    const z = f.cam.zoom;
    const pt = { x: 0, y: 0 };
    ctx.save();
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    const text = (s: string, x: number, y: number, size: number, alpha = 1) => {
      ctx.font = `600 ${size}px 'Familjen Grotesk', system-ui, sans-serif`;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(16,13,9,0.85)';
      ctx.strokeText(s, x, y);
      ctx.fillStyle = '#f1e6d2';
      ctx.fillText(s, x, y);
      ctx.globalAlpha = 1;
    };
    const marks: TribeMark[] = [];
    const alpha = z < 70 || always ? 1 : Math.max(0, 1 - (z - 70) / 60);
    if (alpha > 0)
      for (const t of v.tribes) {
        if (t.population <= 0) continue;
        const x = this.wrapX(t.campX, f.cam.cx);
        if (!this.project(x, Math.max(0, hs.at(x, t.campY)), t.campY, pt)) continue;
        if (pt.x < -80 || pt.y < -40 || pt.x > this.viewW + 80 || pt.y > this.viewH + 40) continue;
        if (z < PEOPLE_ZOOM || always) marks.push({ x: pt.x, y: pt.y, text: tag(t), color: t.color, weight: t.population, first: t.id === focus });
        else text(tag(t), pt.x, pt.y - Math.min(60, 0.5 * z + 14), 13, alpha);
      }
    drawTribeMarks(ctx, marks);
    if (f.selectedPerson >= 0 && z >= PEOPLE_ZOOM) {
      const k = v.id.indexOf(f.selectedPerson);
      if (k >= 0 && k < f.x.length) {
        const x = this.wrapX(f.x[k], f.cam.cx);
        if (this.project(x, Math.max(0, hs.at(x, f.y[k])) + PERSON_HEIGHT * 1.5, f.y[k], pt)) text(v.names[k], pt.x, pt.y - 6, 13);
      }
    }
    ctx.restore();
  }

  /**
   * Gestes sur la vue : glisser pour se déplacer, pincer ou molette pour zoomer,
   * tourner deux doigts (ou clic droit + glisser) pour pivoter, glisser deux doigts vers le haut ou le bas pour incliner.
   */
  attachInput(getCam: () => Camera | null, onTap: (sx: number, sy: number) => void, onChange: () => void): void {
    const el = this.host;
    const pointers = new Map<number, { x: number; y: number }>();
    let downAt = 0, moved = 0, orbit = false;
    const pos = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const two = () => {
      const [a, b] = [...pointers.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };
    const pan = (cam: Camera, dx: number, dy: number) => {
      const dy2 = dy / Math.max(0.35, Math.sin(this.pitchOf(cam)));
      const yaw = Number.isNaN(this.shownYaw) ? this.yaw : this.shownYaw;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      cam.panBy(c * dx + s * dy2, -s * dx + c * dy2);
    };
    const zoomAt = (cam: Camera, factor: number, sx: number, sy: number) => {
      const g = this.lastCam ? this.groundAt(sx, sy) : null;
      const before = cam.zoom;
      cam.zoomAt(factor, cam.viewW / 2, cam.viewH / 2);
      const k = 1 - before / cam.zoom;
      if (g && Math.abs(k) > 1e-6) {
        // Le point visé reste (à peu près) sous le curseur.
        cam.cx += (g[0] - cam.cx) * k;
        cam.cy += (g[1] - cam.cy) * k;
        cam.panBy(0, 0);
      }
    };
    // En style pixel, l'inclinaison est fixe (vue isométrique).
    const clampTilt = () => (this.tilt = this.look === 'pixel' ? 0 : Math.max(-70 * DEG, Math.min(70 * DEG, this.tilt)));

    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, pos(e));
      orbit = e.pointerType === 'mouse' && (e.button === 2 || e.button === 1 || e.shiftKey);
      if (pointers.size === 1) {
        downAt = performance.now();
        moved = orbit ? Infinity : 0;
      } else moved = Infinity;
    });
    el.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      const cam = getCam();
      if (!prev || !cam) return;
      const p = pos(e);
      if (pointers.size === 1) {
        if (orbit) {
          this.yaw -= (p.x - prev.x) * 0.006;
          this.tilt += (p.y - prev.y) * 0.005;
          clampTilt();
        } else {
          pan(cam, p.x - prev.x, p.y - prev.y);
          moved += Math.hypot(p.x - prev.x, p.y - prev.y);
        }
        pointers.set(e.pointerId, p);
      } else if (pointers.size === 2) {
        const before = two();
        pointers.set(e.pointerId, p);
        const after = two();
        if (before.d > 0) zoomAt(cam, after.d / before.d, after.mx, after.my);
        let da = after.a - before.a;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        this.yaw += da;
        this.tilt += (after.my - before.my) * 0.006;
        clampTilt();
      }
      onChange();
    });
    el.addEventListener('pointerup', (e) => {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (p && pointers.size === 0 && moved < 8 && performance.now() - downAt < 500) onTap(p.x, p.y);
    });
    el.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const cam = getCam();
        if (!cam) return;
        const p = pos(e);
        zoomAt(cam, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.x, p.y);
        onChange();
      },
      { passive: false },
    );
    // Safari sur Mac : pincement et rotation du pavé tactile arrivent en « gesture ».
    let gScale = 1, gRot = 0;
    const gesture = (e: Event & { scale?: number; rotation?: number; clientX?: number; clientY?: number }) => {
      e.preventDefault();
      const cam = getCam();
      const scale = e.scale ?? 1, rot = e.rotation ?? 0;
      if (e.type === 'gesturestart') (gScale = scale), (gRot = rot);
      else if (cam && gScale > 0 && scale > 0) {
        const r = el.getBoundingClientRect();
        zoomAt(cam, scale / gScale, (e.clientX ?? r.left + r.width / 2) - r.left, (e.clientY ?? r.top + r.height / 2) - r.top);
        this.yaw -= (rot - gRot) * DEG;
        gScale = scale;
        gRot = rot;
        onChange();
      }
    };
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) el.addEventListener(t, gesture as EventListener, { passive: false });
  }
}

/**
 * Style pixel : la scène est rendue dans une petite image (avec sa profondeur), puis recopiée à l'écran
 * avec une palette réduite (et un léger tramage ordonné, comme sur les consoles 16 bits)
 * et un contour sombre autour de ce qui se détache devant le fond.
 */
function makePixelPass() {
  const depth = new THREE.DepthTexture(1, 1);
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth });
  const mat = new THREE.ShaderMaterial({
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: { value: target.texture },
      tDepth: { value: depth },
      uRes: { value: new THREE.Vector2(1, 1) },
      uRange: { value: 100 },
      uEdge: { value: 0.05 },
      uExposure: { value: 1.3 },
      uSat: { value: 1.18 },
      uLevels: { value: 14 },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform vec2 uRes;
      uniform float uRange, uEdge, uExposure, uLevels, uSat;
      varying vec2 vUv;
      vec3 rrtOdt(vec3 v) { return (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); }
      vec3 aces(vec3 c) {
        const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
        const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
        return clamp(outM * rrtOdt(inM * (c / 0.6)), 0.0, 1.0);
      }
      vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
      float bayer(vec2 p) { vec2 q = mod(floor(p), 4.0); return (B[int(q.y) * 4 + int(q.x)] + 0.5) / 16.0; }
      void main() {
        vec2 px = 1.0 / uRes;
        vec3 c = texture2D(tColor, vUv).rgb;
        float d = texture2D(tDepth, vUv).x;
        float n = max(max(d - texture2D(tDepth, vUv + vec2(px.x, 0.0)).x, d - texture2D(tDepth, vUv - vec2(px.x, 0.0)).x),
                      max(d - texture2D(tDepth, vUv + vec2(0.0, px.y)).x, d - texture2D(tDepth, vUv - vec2(0.0, px.y)).x));
        float edge = step(uEdge, n * uRange);
        c = toSRGB(aces(c * uExposure));
        // Couleurs un peu plus franches, comme les palettes des jeux de l'époque.
        c = clamp(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, uSat), 0.0, 1.0);
        // Palette réduite : chaque couleur est arrondie à quelques niveaux, avec un tramage régulier entre deux.
        // (le tramage ne touche que les couleurs à mi-chemin entre deux niveaux : de grands aplats, comme sur une console).
        c = clamp(floor(c * uLevels + 0.5 + (bayer(gl_FragCoord.xy) - 0.5) * 0.55) / uLevels, 0.0, 1.0);
        c = mix(c, c * vec3(0.22, 0.2, 0.24), edge * 0.85);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  return { target, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mat };
}
