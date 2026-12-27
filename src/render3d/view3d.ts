import { namedAbove } from '../render/figures';
import { drawTribeMarks, type TribeMark } from '../render/tribeMarks';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { PeopleView } from '../agents/people';
import type { ClimateView } from '../climate/climate';
import { Gear } from '../society/war';
import type { TribeView } from '../agents/people';
import type { FireView } from '../climate/fire';
import type { Camera } from '../render/camera';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { farmsteadNow, fieldsNow, type FieldPlan, keepBare } from '../render/fields';
import { avenues, type Avenues } from '../render/avenues';
import { gardens, type Gardens } from '../render/pavement';
import { villagePlan } from '../render/village';
import { Camp3D } from './camp3d';
import { HAMLET_RADIUS, farmPlan } from '../render/hamlets';
import { POST_RADIUS } from '../render/veins';
import { POST_YARD, bareGround } from '../render/posts';
import { Bridges3D } from './bridges3d';
import { Roads3D } from './roads3d';
import { Canals3D } from './canals3d';
import { Mills3D } from './mills3d';
import { Modern3D } from './modern3d';
import { Market3D } from './market3d';
import { voyageShips } from '../render/chart';
import { convoyFires, convoyPacks, convoyShips } from '../render/convoys';
import { fleets } from '../render/seafight';
import { Ships3D } from './ships3d';
import { Armies3D } from './armies3d';
import type { ArmyTracker } from '../render/armies';
import { yardOf } from '../modern/edifices';
import { PET_ZOOM, pets } from '../render/companions';
import { Flora3D } from './flora3d';
import { PERSON_HEIGHT, People3D } from './people3d';
import { MIX_GLSL, Rays, RaysPass } from './rays';
import { Relief, mistTexture } from './relief';
import { Sight } from './sight';
import { Sky } from './sky';
import { installSoftShadows } from './soft';
import { NIGHT_FLOOR, Terrain3D, dayUniforms } from './terrain3d';

export type Quality = 'low' | 'high';
/**
 * Style de la vue. Les trois premiers sont isométriques :
 * - '16' : gros pixels, palette réduite et contours noirs, comme une console 16 bits ;
 * - '32' : pixels deux fois plus fins, 32 768 couleurs, contours teintés et arêtes éclairées ;
 * - '64' : image nette et lissée, textures fines, lumière douce, sans pixels visibles ;
 * - 'real' : vue réaliste en perspective, inclinable.
 */
export type Look = '16' | '32' | '64' | 'real';

/** Réglages des styles isométriques. */
export const ISO = {
  /** Lignes visées sur le petit côté de l'écran, niveaux par couleur, tramage, force et noirceur des contours, arêtes claires des bâtiments, saturation. */
  '16': { lines: 260, levels: 14, dither: 0.55, edge: 0.85, ink: 0.22, ridge: 0, sat: 1.18 },
  '32': { lines: 440, levels: 31, dither: 0.5, edge: 0.7, ink: 0.36, ridge: 0.45, sat: 1.14 },
  '64': { lines: 0, levels: 0, dither: 0, edge: 0.3, ink: 0.45, ridge: 0.2, sat: 1.1 },
} as const;

/** Réglages de chaque qualité : légère (téléphone) ou haute (PC). */
const QUALITY = {
  low: { bloom: false, res: 1, pixelRatio: 1.5, shadows: false, trees: 5000, grass: 2500, detail: 0, lights: 2, octaves: 3, antialias: false, drops: 500 },
  high: { bloom: true, res: 2, pixelRatio: 2, shadows: true, trees: 14000, grass: 10000, detail: 1, lights: 6, octaves: 5, antialias: true, drops: 1400 },
} as const;

/** Les effets de matière et de lumière, chacun au choix. */
export interface Effects {
  /** Relief et rugosité des sols et des murs. */
  relief: boolean;
  /** Ombres portées, douces. */
  shadows: boolean;
  /** Rayons du soleil et des feux dans la brume (ils ont besoin des ombres). */
  rays: boolean;
}
/** Sans choix de l'utilisateur : tout sur un ordinateur, le relief seul sur un téléphone. */
export const effectsFor = (q: Quality): Effects => (q === 'high' ? { relief: true, shadows: true, rays: true } : { relief: true, shadows: false, rays: false });

const FOV = 38;
const DEG = Math.PI / 180;
/** Vue isométrique : inclinaison de la vue (30° donne des cases deux fois plus larges que hautes, comme dans les jeux isométriques). */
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
  /** Heures écoulées depuis le dernier instantané. */
  lag: number;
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
  canvas!: HTMLCanvasElement;
  private readonly scene = new THREE.Scene();
  private readonly persp = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1000);
  /** Vue isométrique : vue sans perspective (les lignes parallèles restent parallèles). */
  private readonly ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  private camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = this.persp;
  /** Styles isométriques : l'image est rendue en petit, puis agrandie sans lissage (taille d'un gros pixel, en pixels CSS). */
  private px = 3;
  private pixel: { target: THREE.WebGLRenderTarget; scene: THREE.Scene; cam: THREE.OrthographicCamera; mat: THREE.ShaderMaterial } | null = null;
  /** Rotation affichée : en style pixel, elle tourne par quarts de tour, en douceur. */
  private shownYaw = NaN;
  private readonly ray = new THREE.Raycaster();
  private rays: Rays | null = null;
  private raysPass: RaysPass | null = null;
  private relief: Relief | null = null;
  private wet = 0;
  private terrain: Terrain3D | null = null;
  private sky: Sky | null = null;
  private flora: Flora3D | null = null;
  private people: People3D | null = null;
  private camp: Camp3D | null = null;
  private sight: Sight | null = null;
  private roads: Roads3D | null = null;
  private bridges: Bridges3D | null = null;
  private ships: Ships3D | null = null;
  private market: Market3D | null = null;
  private mills: Mills3D | null = null;
  private modern: Modern3D | null = null;
  private canals: Canals3D | null = null;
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
    public look: Look = '32',
    public effects: Effects = effectsFor(quality),
  ) {
    installSoftShadows();
    this.createRenderer();
  }

  /** Vue isométrique (tous les styles sauf le réaliste) ? */
  private get iso(): boolean {
    return this.look !== 'real';
  }

  private get q() {
    const { rays, shadows } = this.effects;
    return { ...QUALITY[this.quality], shadows: shadows || rays, rays };
  }

  private createRenderer(): void {
    const pixel = this.iso;
    this.canvas = document.createElement('canvas');
    // Les gros pixels restent nets quand le navigateur agrandit l'image.
    if (pixel && this.look !== '64') this.canvas.style.imageRendering = 'pixelated';
    this.host.append(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: this.q.antialias && !pixel, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = this.q.shadows;
    this.renderer.shadowMap.type = THREE.BasicShadowMap; // (adoucie par soft.ts)
    this.camera = pixel ? this.ortho : this.persp;
    this.composer = null;
    this.bloom = null;
    this.pixel = this.look !== 'real' ? makePixelPass(ISO[this.look], this.look === '64' && this.q.antialias ? 4 : 0) : null;
    // En gros pixels, l'image est déjà petite ; sinon, les rayons se calculent en deux fois plus petit.
    const high = this.quality === 'high';
    this.rays = this.q.rays ? new Rays(pixel && this.look !== '64' ? 1 : 0.5, high ? 24 : 12, mistTexture()) : null;
    this.raysPass = null;
    if ((this.q.bloom || this.rays) && !pixel) {
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.q.antialias ? 4 : 0, depthTexture: this.rays ? new THREE.DepthTexture(1, 1, THREE.FloatType) : null });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      if (this.rays) this.composer.addPass((this.raysPass = new RaysPass(this.rays)));
      if (this.q.bloom) this.composer.addPass((this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 1)));
      this.composer.addPass(new OutputPass());
    }
    this.resize();
  }

  /** Change de qualité ou de style : tout est reconstruit (le relief n'a pas la même finesse). */
  setLook(quality: Quality, look: Look, effects: Effects = effectsFor(quality)): void {
    const same = effects.relief === this.effects.relief && effects.shadows === this.effects.shadows && effects.rays === this.effects.rays;
    if (quality === this.quality && look === this.look && same) return;
    this.clearWorld();
    for (const p of this.composer?.passes ?? []) p.dispose();
    this.composer?.dispose();
    this.rays?.dispose();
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
    this.effects = effects;
    this.shownYaw = NaN;
    this.createRenderer();
    if (this.world) this.setWorld(this.world);
  }

  resize(): void {
    this.viewW = Math.max(1, this.host.clientWidth);
    this.viewH = Math.max(1, this.host.clientHeight);
    if (this.pixel) {
      const { lines } = ISO[this.look as '16'], dpr = window.devicePixelRatio || 1;
      // Chaque gros pixel couvre un nombre entier de vrais pixels, pour rester bien carré.
      // Une console 16 bits affichait 224 lignes, une 32 bits jusqu'à 480.
      this.px = lines ? Math.max(1, Math.round((Math.min(this.viewW, this.viewH) * dpr) / lines)) / dpr : 1 / Math.min(dpr, this.q.pixelRatio);
      this.renderer.setPixelRatio(1 / this.px);
      this.renderer.setSize(this.viewW, this.viewH, false);
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      this.pixel.target.setSize(size.x, size.y);
      this.pixel.mat.uniforms.uRes.value.copy(size);
      this.rays?.setSize(size.x, size.y);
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
    this.sight = null;
    this.relief?.dispose();
    this.relief = null;
    this.terrain?.dispose();
    this.sky?.dispose();
    this.flora?.dispose();
    this.people?.dispose();
    this.camp?.dispose();
    this.roads?.dispose();
    this.bridges?.dispose();
    this.ships?.dispose();
    this.market?.dispose();
    this.mills?.dispose();
    this.modern?.dispose();
    this.canals?.dispose();
    this.armies?.dispose();
    for (const o of [this.rain, this.snow, this.selection]) {
      o?.geometry.dispose();
      (o?.material as THREE.Material | undefined)?.dispose();
    }
    this.scene.clear();
    this.terrain = this.sky = this.flora = this.people = this.camp = this.roads = this.bridges = this.ships = this.market = this.modern = this.mills = this.canals = this.armies = null;
    this.rain = this.snow = this.selection = null;
    this.selectionKey = '';
  }

  setWorld(world: World): void {
    this.clearWorld();
    this.world = world;
    const q = this.q;
    const relief = (this.relief = this.effects.relief ? new Relief(this.quality === 'high') : null) ?? undefined;
    this.terrain = new Terrain3D(world, { res: q.res, shadows: q.shadows, relief });
    this.sky = new Sky(world.width, world.height, { shadows: q.shadows, shadowSize: this.quality === 'high' ? 2048 : 1024, clouds: true, octaves: q.octaves });
    const terrain = this.terrain;
    this.flora = new Flora3D(world, terrain.heights, (x, y, m) => terrain.isWet(x, y, m), q.trees, q.shadows, q.detail, q.grass, this.look === '32' || this.look === '64' || (this.look === 'real' && !!relief));
    this.people = new People3D(this.terrain.heights, world.width, q.shadows);
    this.camp = new Camp3D(world, this.terrain.heights, q.shadows, q.lights, q.detail > 0, relief);
    this.bridges = new Bridges3D(terrain.heights, q.shadows);
    this.roads = new Roads3D(terrain.heights, (x, y) => terrain.isWet(x, y, 0), waterways(world), relief);
    this.ships = new Ships3D(world, q.shadows);
    this.market = new Market3D(world, terrain.heights, q.shadows);
    this.mills = new Mills3D(world.width, terrain.heights, q.shadows);
    this.modern = new Modern3D(world.width, terrain.heights, waterways(world), q.shadows);
    this.canals = new Canals3D(world.width, terrain.heights, q.shadows);
    this.armies = new Armies3D(this.terrain.heights, world.width, q.shadows);
    this.people.arms = this.armies;
    this.scene.add(this.terrain.group, this.roads.group, this.bridges.group, this.ships.group, this.market.group, this.mills.group, this.modern.group, this.canals.group, this.armies.group, this.sky.group, this.flora.group, this.camp.group, this.people.group);
    this.scene.fog = this.sky.fog;
    if (this.iso) {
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

  /** Les forêts ont reculé ou repoussé. */
  setWood(): void {
    this.terrain?.setWood();
    this.flora?.setWood();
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

  /** Vue isométrique : la vue est-elle en train de tourner d'un quart de tour ? */
  private turning = false;

  /** Rotation visée : celle de l'utilisateur, ou en style pixel le quart de tour le plus proche (en diagonale, de près). */
  private yawGoal(cam: Camera): number {
    if (!this.iso) return this.yaw;
    const quarter = Math.PI / 2;
    return Math.round(this.yaw / quarter) * quarter + (Math.PI / 4) * this.isoNear(cam);
  }

  /** Vue isométrique : 0 de très loin (planète vue d'en haut, nord en haut), 1 de près (vue isométrique). */
  private isoNear(cam: Camera): number {
    return smooth(Math.log(5), Math.log(24), Math.log(cam.zoom));
  }

  /** Distance de la caméra à l'endroit regardé, pour que le zoom (pixels par case) soit le même qu'en 2D. */
  private distOf(cam: Camera): number {
    return this.viewH / (cam.zoom * 2 * Math.tan((FOV * DEG) / 2));
  }

  /** Inclinaison de la vue au-dessus de l'horizon : presque à la verticale de loin, penchée de près. */
  private pitchOf(cam: Camera): number {
    if (this.iso) return (ISO_PITCH + (78 - ISO_PITCH) * (1 - this.isoNear(cam))) * DEG;
    // De très près, on se met presque à hauteur d'homme.
    const auto = 80 - 48 * smooth(Math.log(3), Math.log(90), Math.log(cam.zoom)) - 10 * smooth(Math.log(300), Math.log(2500), Math.log(cam.zoom));
    return Math.max(10, Math.min(88, auto + this.tilt / DEG)) * DEG;
  }

  /** Le point du sol qui paraît à tant de pixels sous le centre de l'écran, une fois arrivé à ce zoom : de combien il est à côté. */
  below(zoom: number, px: number): [number, number] {
    const at = { zoom } as Camera, far = px / (zoom * Math.sin(this.pitchOf(at))), yaw = this.yawGoal(at);
    return [Math.sin(yaw) * far, Math.cos(yaw) * far];
  }

  private placeCamera(cam: Camera): number {
    const heights = this.terrain!.heights;
    const dist = this.distOf(cam);
    const ground = Math.max(0, heights.at(cam.cx, cam.cy));
    // La hauteur visée suit le sol en douceur (pas de saut en passant une crête).
    this.targetY = Number.isNaN(this.targetY) ? ground : this.targetY + (ground - this.targetY) * 0.2;
    const pitch = this.pitchOf(cam);
    const yaw = this.shownYaw;
    if (this.iso) return this.placeOrtho(cam, pitch, yaw, dist);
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
   * Vue isométrique : vue isométrique sans perspective. La caméra avance par pas d'un gros pixel,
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
    // Vue isométrique : la vue tourne d'un quart de tour en douceur.
    const goal = this.yawGoal(cam);
    if (Number.isNaN(this.shownYaw) || !this.iso) this.shownYaw = goal;
    else this.shownYaw += (goal - this.shownYaw) * Math.min(1, f.dt / 120);
    this.turning = Math.abs(goal - this.shownYaw) > 0.002;
    if (!this.turning) this.shownYaw = goal;
    const dist = this.placeCamera(cam), { sees } = (this.sight ??= new Sight(terrain.heights, world.width));
    this.sight.aim(this.camera, cam.cx);
    terrain.place(cam.cx);
    // Les territoires restent lisibles à tous les zooms : un voile plus fort de loin ; de près, on voit le vrai sol et une frontière fine.
    terrain.setVeil(this.veil);
    if (this.veil > 0) terrain.setLandLook(1.9, 1, Math.min(0.45, Math.max(0.05, 8 / cam.zoom)));
    else terrain.setLandLook(Math.min(1, Math.max(0.06, 1 - (0.94 * (cam.zoom - 20)) / 85)), 1, Math.min(0.45, Math.max(0.03, 6 / cam.zoom)));

    // Le jour et la nuit apparaissent et disparaissent en douceur.
    this.showNight += ((f.daylight ? 1 : 0) - this.showNight) * Math.min(1, f.dt / 400);
    this.updateWeather(f, dist);
    sky.veil = this.veil > 0 ? 1 : 0;
    sky.update(this.camera, f.tick, cam.cx, cam.cy, this.targetY, dist, this.showNight, this.rainLevel * (this.snowy ? 0.5 : 1));
    if (this.look === '32' || this.look === '64') {
      // Des ombres plus claires, pour lire les façades et les textures.
      sky.hemi.intensity *= 1.7;
      sky.sun.intensity *= 0.94;
    }
    if (!this.iso) {
      sky.fog.near = dist * 2.5;
      sky.fog.far = dist * 18 + 30;
    }
    dayUniforms.uTime.value = f.time / 1000;
    dayUniforms.uDist.value = this.iso ? dist : 0;
    const night = 1 - smooth(NIGHT_FLOOR, 0.5, sky.day);

    const tribes = f.people?.tribes ?? [];
    const clearings: [number, number, number][] = [], waters = waterways(this.world!);
    const farmed: [TribeView, FieldPlan][] = [], paved: { t: TribeView; plan: Avenues }[] = [], green: { t: TribeView; g: Gardens }[] = [];
    if (f.people) keepBare(bareGround(f.people));
    /** Le village sous la caméra : son centre, et jusqu'où l'on efface les arbres devant lui. */
    let around: [number, number, number] | null = null;
    const camped = (f.people?.armies ?? []).filter((a) => a.state === 'siège' || (a.state === 'bataille' && a.target !== a.tribe));
    for (const t of tribes) {
      if (t.population <= 0) continue;
      for (const h of t.hamlets) clearings.push([h.x, h.y, HAMLET_RADIUS]);
      t.farms.forEach((h, k) => {
        clearings.push([h.x, h.y, farmPlan(t, h, waters).yard]);
        if (dist < 34 && Math.hypot(h.x - cam.cx, h.y - cam.cy) < Math.max(4, dist * 5)) {
          const site = farmsteadNow(t, k, tribes, waters, f.people?.monuments);
          farmed.push([site, fieldsNow(site, tribes, waters, f.people?.monuments)]);
        }
      });
      const { radius } = villagePlan(t, waters);
      clearings.push([t.campX, t.campY, t.village ? radius + 0.04 : radius - 0.04]);
      // Pendant un siège, on veut aussi voir ceux qui sont dehors.
      const wide = radius + (camped.some((a) => a.target === t.id) ? 0.6 : 0);
      if (t.village && Math.hypot(t.campX - cam.cx, t.campY - cam.cy) < wide) around = [t.campX, t.campY, wide + 0.16];
      // La place du marché, devant la porte.
      if (t.money.market >= 0.08) clearings.push([t.campX, t.campY + radius * 0.86 + (t.town.fair ? 0.2 : 0.12), t.town.fair ? 0.38 : 0.2]);
      // Loin de la vue, les champs ne se voient pas : inutile de les tracer.
      if ((t.tilled > 0 || t.village) && dist < 34 && Math.hypot(t.campX - cam.cx, t.campY - cam.cy) < Math.max(5, dist * 5)) {
        farmed.push([t, fieldsNow(t, tribes, waters, f.people?.monuments)]);
        const plan = avenues(t, tribes, f.people?.monuments ?? [], waters);
        if (plan.lanes.length) paved.push({ t, plan });
        const g = gardens(t, villagePlan(t, waters));
        if (g.trees.length) green.push({ t, g });
      }
    }
    // Autour d'une mine, tout le bois est parti en étais.
    for (const v of f.people?.lodes.veins ?? []) if (v.owner >= 0) clearings.push([v.x, v.y, POST_RADIUS + 0.03]);
    // On coupe les arbres autour d'une tour : sinon, on ne voit rien, et l'on est vu.
    for (const o of f.people?.posts ?? []) if (o.built > 0.02 && o.ruin < 20) clearings.push([o.x, o.y, POST_YARD[o.rank] + (o.rank > 1 ? 0.12 : 0.06)]);
    // Une armée qui assiège abat les arbres pour ses feux et ses tentes ; on se bat en terrain dégagé.
    for (const a of camped) clearings.push([a.x, a.y, a.engine ? 0.55 : 0.36]);
    for (const b of f.people?.battles ?? []) if (b.end < 0) clearings.push([b.x, b.y, 0.36]);
    for (const m of f.people?.monuments ?? []) if (m.built > 0.02) clearings.push([m.x, m.y, Math.max(0.3, yardOf(m) + (m.works ? 0.04 : 0.1))]);
    flora.setCamps(clearings);
    flora.setFields(farmed.map(([, p]) => p.key).join('|'), () => paved.flatMap(({ t, plan }) => plan.lanes.flatMap((l) => l.pts.map(([x, y]): [number, number] => [t.campX + x, t.campY + y]))).concat(farmed.flatMap(([t, p]) => p.plots.flatMap((f) => points(f.verts, t)).concat(p.lanes.flatMap((l) => l.pts.map(([x, y]): [number, number] => [t.campX + x, t.campY + y])))
      .concat(p.outskirts.flatMap((o) => [-0.07, 0, 0.07].flatMap((dx) => [-0.07, 0, 0.07].map((dy): [number, number] => [t.campX + o.x + dx, t.campY + o.y + dy])))))));
    const cleared = this.roads?.update(tribes, world.width, cam.cx);
    if (cleared) flora.setRoads(cleared);
    flora.setGroves(tribes, paved.filter(({ t }) => t.modern.era >= 11), green);
    this.bridges?.update(f.people?.bridges ?? [], world.width, cam.cx, cam.cy, dist);
    this.ships?.update(tribes, cam.cx, cam.cy, dist, f.herdTime, [...voyageShips(f.people?.voyages ?? [], tribes, f.herdTime, f.lag), ...convoyShips(f.people?.convoys ?? [], tribes, f.herdTime, f.lag), ...(f.war?.ships(tribes, f.herdTime) ?? []), ...(f.people ? fleets(f.people.seaFights, tribes, f.tick, f.herdTime) : [])]);
    this.market?.update(tribes, cam.cx, cam.cy, dist, f.herdTime, convoyPacks(f.people?.convoys ?? [], tribes, f.lag));
    this.mills?.update(tribes, f.people?.monuments ?? [], cam.cx, cam.cy, dist, f.time);
    if (f.people) this.modern?.update({ v: f.people, waters, cx: cam.cx, cy: cam.cy, dist, zoom: cam.zoom, time: f.time, tick: f.tick, night, facing: this.camera.quaternion });
    this.canals?.update(farmed, tribes, cam.cx, cam.cy, dist);
    this.armies?.begin();
    flora.update(cam.cx, cam.cy, dist, f.now);
    // Sur une carte à thème, les arbres cacheraient les territoires.
    if (this.veil > 0) flora.group.visible = false;
    if (this.iso) {
      // Vue isométrique : seuls les arbres juste devant l'endroit regardé peuvent le cacher (ou juste devant le village entier).
      const [x, y, r] = around ?? [cam.cx, cam.cy, 0.06 + 0.25 * Math.min(dist, 1.2)];
      const away = around ? 0.3 : 0.6, a = this.shownYaw;
      flora.setSight(x + Math.sin(a) * away, y + Math.cos(a) * away, x, y, dist < 8 ? r : 0);
    } else flora.setSight(this.camera.position.x, this.camera.position.z, cam.cx, cam.cy, dist < 8 ? 0.06 + 0.25 * dist : 0);
    if (f.people && f.x.length === f.people.id.length) {
      people.group.visible = true;
      people.update({ v: f.people, x: f.x, y: f.y, vx: f.vx, vy: f.vy, cx: cam.cx, cy: cam.cy, zoom: cam.zoom, dist, time: f.time, selectedId: f.selectedPerson, pixelRatio: this.renderer.getPixelRatio(), sees });
      this.armies?.camps([...(f.war?.camps(tribes, (x, y) => waters.inSea(x, y)) ?? []), ...convoyFires(f.people?.convoys ?? [])], tribes, cam.cx, cam.cy, dist, f.time, people.torches);
    } else people.group.visible = false;
    this.armies?.end();
    const seen = (x: number, y: number) => Math.abs(y - cam.cy) < 3 && Math.abs(x - cam.cx - Math.round((x - cam.cx) / world.width) * world.width) < 3;
    const beasts = f.people && f.x.length === f.people.id.length && cam.zoom >= PET_ZOOM ? pets({ v: f.people, x: f.x, y: f.y, vx: f.vx, vy: f.vy, waters, time: f.time, tick: f.tick, worldW: world.width }, seen) : [];
    camp.update({ tribes, monuments: f.people?.monuments ?? [], veins: f.people?.lodes.veins ?? [], posts: f.people?.posts ?? [], climate: f.climate, tick: f.tick, fire: f.fire, cx: cam.cx, cy: cam.cy, dist, zoom: cam.zoom, time: f.time, herdTime: f.herdTime, now: f.now, night, pets: beasts, torches: people.group.visible ? people.torches : [], facing: this.camera.quaternion, sees });
    terrain.setFireGlow(camp.groundGlow);
    this.updateSelection(f.selected, cam.cx);
    // Le sol se mouille vite et sèche lentement.
    const pour = this.snowy ? 0 : this.rainLevel;
    this.wet += (pour - this.wet) * Math.min(1, f.dt / (pour > this.wet ? 4000 : 25000));
    if (this.relief) this.relief.wet.value = this.wet;
    const mist = this.rays && {
      camera: this.camera, sky, dist, ground: this.targetY, time: f.time / 1000, night, rain: this.rainLevel, fires: camp.lights,
      force: this.veil > 0 ? 0 : (1 - smooth(26, 70, dist)) * (0.35 + 0.65 * this.showNight),
    };
    if (this.pixel) {
      // Rendu en petit, puis palette réduite, contours et agrandissement en gros pixels.
      const px = this.pixel;
      this.renderer.setRenderTarget(px.target);
      this.renderer.render(this.scene, this.camera);
      const u = px.mat.uniforms;
      u.uGlow.value = this.rays && mist && this.rays.render(this.renderer, { ...mist, depth: px.target.depthTexture! }) ? 1 : 0;
      u.tGlow.value = this.rays?.texture ?? null;
      this.renderer.setRenderTarget(null);
      u.uRange.value = this.ortho.far - this.ortho.near;
      u.uEdge.value = (8 * Math.max(1, this.px)) / cam.zoom;
      u.uTexel.value = this.px / cam.zoom;
      // Les nuits des jeux de l'époque restent lisibles : on éclaircit l'image quand il fait sombre.
      u.uExposure.value = 1.3 * (1 + 1.6 * night);
      this.renderer.render(px.scene, px.cam);
    } else if (this.composer) {
      if (this.raysPass) this.raysPass.frame = mist;
      // Le halo est discret le jour (reflets du soleil sur la neige ou l'eau) et marqué la nuit autour des feux.
      if (this.bloom) {
        this.bloom.strength = 0.12 + 0.75 * night;
        this.bloom.threshold = 1.5 - 1.1 * night;
      }
      this.composer.render();
    } else this.renderer.render(this.scene, this.camera);
  }

  /** Averses et neige au-dessus de l'endroit regardé (même règle que sur la carte 2D). */
  private updateWeather(f: Frame3D, dist: number): void {
    const { world, rain, snow } = this;
    if (!world || !rain || !snow) return;
    const cam = f.cam;
    let target = 0;
    // Vue de haut, la pluie ne se lit pas : elle s'installe en descendant.
    const near = smooth(22, 60, cam.zoom);
    if (f.climate && near > 0 && this.veil === 0) {
      const W = world.width;
      const i = Math.max(0, Math.min(world.height - 1, Math.floor(cam.cy))) * W + (((Math.floor(cam.cx) % W) + W) % W);
      if (world.elevation[i] >= 0) {
        const r = f.climate.rain[i] / 255;
        this.snowy = f.climate.temperature[i] - 64 < 1;
        const hour = f.tick + i * 7.3;
        const phase = 0.5 + 0.25 * Math.sin(hour * 0.21) + 0.25 * Math.sin(hour * 0.057 + 1.3);
        if (r > 0.2 && phase < r * 0.9) target = Math.min(1, (r - 0.1) * 1.4) * near * (f.daylight ? 1 : 0.45); // en accéléré, dix averses par seconde ne sont plus qu'une bruine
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
  /** (`reach` : jusqu'à combien de pixels du doigt on cherche quelqu'un.) */
  pick(sx: number, sy: number, f: { cam: Camera; people: PeopleView | null; x: Float32Array; y: Float32Array }, reach = 20): Hit3D {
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
      let best = -1, bestD = reach;
      for (let k = 0; k < v.id.length; k++) {
        // On ne touche que ceux que l'on voit (voir crowd.ts).
        if (v.gear[k] & (Gear.Aboard | Gear.Indoors)) continue;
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
  screenOf(x: number, y: number, lift = 0): [number, number] | null {
    if (!this.terrain) return null;
    const pt = { x: 0, y: 0 };
    return this.project(x, Math.max(0, this.terrain.heights.at(x, y)) + lift, y, pt) ? [pt.x, pt.y] : null;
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
    const text = (s: string, x: number, y: number, size: number) => {
      ctx.font = `600 ${size}px 'Familjen Grotesk', system-ui, sans-serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(16,13,9,0.85)';
      ctx.strokeText(s, x, y);
      ctx.fillStyle = '#f1e6d2';
      ctx.fillText(s, x, y);
    };
    const marks: TribeMark[] = [];
    // De plus près, les noms sont ceux de la carte à plat (render/quarters.ts).
    if (z < PEOPLE_ZOOM || always)
      for (const t of v.tribes) {
        if (t.population <= 0) continue;
        const x = this.wrapX(t.campX, f.cam.cx);
        if (!this.project(x, Math.max(0, hs.at(x, t.campY)), t.campY, pt)) continue;
        if (pt.x < -80 || pt.y < -40 || pt.x > this.viewW + 80 || pt.y > this.viewH + 40) continue;
        marks.push({ x: pt.x, y: pt.y, text: tag(t), color: t.color, weight: t.population, first: t.id === focus });
      }
    drawTribeMarks(ctx, marks);
    if (f.selectedPerson >= 0 && z >= PEOPLE_ZOOM && !namedAbove(v.figures, z).has(f.selectedPerson)) {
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
      const middle = g && this.groundAt(cam.viewW / 2, cam.viewH / 2);
      const before = cam.zoom;
      cam.zoomAt(factor, cam.viewW / 2, cam.viewH / 2);
      const k = 1 - before / cam.zoom;
      if (g && middle && Math.abs(k) > 1e-6) {
        // Le point visé reste (à peu près) sous le curseur. On le compare au sol du milieu de l'écran, pas à cam.cx :
        // zoomer au milieu ne dérive donc jamais, même si l'image affichée a un peu de retard.
        cam.cx += (g[0] - middle[0]) * k;
        cam.cy += (g[1] - middle[1]) * k;
        cam.panBy(0, 0);
      }
    };
    // En style pixel, l'inclinaison est fixe (vue isométrique).
    const clampTilt = () => (this.tilt = this.iso ? 0 : Math.max(-70 * DEG, Math.min(70 * DEG, this.tilt)));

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
 * Styles isométriques : la scène est rendue dans une image (petite, en gros pixels) avec sa profondeur,
 * puis recopiée à l'écran avec la palette du style (et un tramage régulier, comme sur les consoles),
 * un contour autour de ce qui se détache devant le fond et, en 32 et 64 bits, un filet de lumière sur les arêtes.
 */
export function makePixelPass(style: (typeof ISO)[keyof typeof ISO], samples: number) {
  const depth = new THREE.DepthTexture(1, 1);
  // En simple précision, les arêtes du 32 et du 64 bits seraient noyées dans les arrondis.
  depth.type = THREE.FloatType;
  const filter = style.levels ? THREE.NearestFilter : THREE.LinearFilter;
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: filter, magFilter: filter, depthTexture: depth, samples });
  const mat = new THREE.ShaderMaterial({
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: { value: target.texture },
      tDepth: { value: depth },
      tGlow: { value: null },
      uGlow: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uRange: { value: 100 },
      uEdge: { value: 0.05 },
      uTexel: { value: 0.01 },
      uExposure: { value: 1.3 },
      uSat: { value: style.sat },
      uLevels: { value: style.levels },
      uDither: { value: style.dither },
      uInk: { value: new THREE.Vector2(style.edge, style.ink) },
      uRidge: { value: style.ridge },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      precision highp float;
      uniform sampler2D tColor, tGlow;
      uniform float uGlow;
      ${MIX_GLSL}
      uniform highp sampler2D tDepth;
      uniform vec2 uRes, uInk;
      uniform float uRange, uEdge, uTexel, uExposure, uLevels, uSat, uDither, uRidge;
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
      float depthAt(vec2 d) { return texture2D(tDepth, vUv + d / uRes).x * uRange; }
      void main() {
        vec4 texel = texture2D(tColor, vUv);
        vec3 c = uGlow > 0.5 ? hazed(texel.rgb, texture2D(tGlow, vUv).rgb) : texel.rgb;
        float d = depthAt(vec2(0.0));
        float r = depthAt(vec2(1.0, 0.0)), l = depthAt(vec2(-1.0, 0.0)), u = depthAt(vec2(0.0, 1.0)), b = depthAt(vec2(0.0, -1.0));
        float edge = step(uEdge, d - min(min(r, l), min(u, b)));
        c = toSRGB(aces(c * uExposure));
        // Couleurs un peu plus franches, comme les palettes des jeux de l'époque.
        c = clamp(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, uSat), 0.0, 1.0);
        if (uRidge > 0.0) {
          // Sans perspective, la profondeur d'une face plane est une droite : là où elle se casse vers le fond, c'est une arête
          // (seuls les bâtiments en ont : ils l'annoncent par une transparence nulle, voir buildings3d.ts).
          float bend = max(r + l - 2.0 * d, u + b - 2.0 * d) / uTexel;
          float far = max(max(r, l), max(u, b)) - d;
          float ridge = (1.0 - min(1.0, texel.a)) * smoothstep(0.5, 1.6, bend) * (1.0 - step(uEdge, far)) * (1.0 - edge);
          c += ridge * uRidge * (0.25 + c) * 0.6;
        }
        // Le contour est l'ombre de la couleur qu'il entoure (presque noir en 16 bits).
        c = mix(c, c * vec3(uInk.y, uInk.y * 0.92, uInk.y * 1.08), edge * uInk.x);
        // Palette réduite : chaque couleur est arrondie à quelques niveaux, avec un tramage régulier entre deux
        // (il ne touche que les couleurs à mi-chemin entre deux niveaux : de grands aplats, comme sur une console).
        if (uLevels > 0.0) c = floor(c * uLevels + 0.5 + (bayer(gl_FragCoord.xy) - 0.5) * uDither) / uLevels;
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  return { target, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mat };
}

/** Les sommets d'une parcelle, en cases de la planète. */
function points(verts: Float32Array, t: TribeView): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < verts.length; k += 2) out.push([t.campX + verts[k], t.campY + verts[k + 1]]);
  return out;
}
