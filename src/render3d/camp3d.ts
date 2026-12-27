import { stageOf } from '../society/roamers';
import { raising } from '../society/homes';
import { type HamletHome, farmPlan, hamletHomes } from '../render/hamlets';
import * as THREE from 'three';
import type { Monument } from '../society/monuments';
import type { ClimateView } from '../climate/climate';
import type { FireView } from '../climate/fire';
import type { TribeView } from '../agents/people';
import { Biome } from '../world/biomes';
import { Batch, drape, drapeCanvas, drapeGlow, drapeLanes, drapeParks, drapePlots, drapeSoil, merge, tint } from './batch';
import { waterways } from '../world/waterways';
import { Heights, hash } from './heights';
import { Ground as Soil, type Relief } from './relief';
import { HEARTHS, type Kind } from '../render/buildings';
import { isModern } from '../render/modern-shapes';
import { avenues } from '../render/avenues';
import { FLUES, asphalt, greenOf, groundOf, lookNow, millSeed, slabOf, spotSeed, tiledLand, urban } from '../render/ages';
import { gardens } from '../render/pavement';
import { homeKind } from '../render/town-shapes';
import { isLater } from '../modern/later';
import { snowLevel, tribePalette } from '../render/materials';
import { PORTER, porters } from '../render/porters';
import { localHour } from '../climate/sun';
import { townGround, type Ground } from '../render/townground';
import { AFAR, isCity } from '../render/city-shapes';
import { candles, grazing as grazes, townscape, type Townscape } from '../render/townscape';
import { blazeOf, blazing, burningHomes, hasTiles } from '../render/cityfire';
import { CAT, DOG, type Pet } from '../render/companions';
import { salted } from '../render/canals';
import { heap, postParts } from '../render/veins';
import { BEACON, DISH_Y } from '../render/post-shapes';
import { DISH_SIZE, FORM_OF, POST_SIZE, dishTurn, postHuts, postTurn, rubble } from '../render/posts';
import type { PostView } from '../borders/view';
import { VEINS } from '../veins/kinds';
import type { VeinView } from '../veins/view';
import { amble, grassOf, grazers, headDown, isMeadow } from '../render/meadows';
import { farmsteadNow, fieldsNow, isSown, plotColor } from '../render/fields';
import { SQUARE, STATUES, granaryLook, hallLook, hasSquare, streetColor, villagePlan, wallParts } from '../render/village';
import { MILL_SIZE } from '../render/mills';
import { sizeOfMonument, STELE, STELE_HEIGHT } from '../render/civic';
import { Buildings3D, levelFor, plainFor } from './buildings3d';
import { terrace } from './mills3d';
import { tileIndex, type World } from '../world/world';

/** Séchoir, tas de nourriture et paniers, près du feu (en cases, par rapport à son centre) : comme sur la carte 2D. */
/** Les arbres d'une ville : aussi sombres que ceux des bois. */
const LEAFY = /^(arbre|palmier|sapin|acacia|cypres|bouleau)/;
const RACK: [number, number] = [-0.085, 0.065];
const PILE: [number, number] = [-0.07, 0.06];
const BASKETS: [number, number] = [0.07, 0.085];

/** Ce qui se pose au sol, du dessous vers le dessus, selon la première lettre de son nom : le sol de la ville, les bourgs, les champs, les sentiers, les rues. */
const LAYER: Record<string, number> = { g: 1.6, c: 1.7, v: 1.7, p: 1.78, f: 1.8, k: 1.85, s: 1.9, w: 2, r: 2, a: 2 };
/** Terre battue des rues et des sentiers. */
const STREET: [number, number, number] = [176, 148, 108];

/** Taille d'une habitation, en cases. */
const HOME_SIZE: Record<string, number> = { camp: 0.088, village: 0.098, cite: 0.098 };

type Species = { body: [number, number, number]; size: number };
const SPECIES: Partial<Record<Biome, Species>> = {
  [Biome.Savanna]: { body: [196, 156, 96], size: 1 },
  [Biome.Grassland]: { body: [92, 64, 42], size: 1.35 },
  [Biome.Shrubland]: { body: [176, 152, 118], size: 0.85 },
  [Biome.Desert]: { body: [190, 160, 120], size: 0.85 },
  [Biome.Tundra]: { body: [138, 120, 98], size: 1.1 },
  [Biome.Taiga]: { body: [126, 100, 78], size: 1.15 },
  [Biome.Mountain]: { body: [146, 136, 124], size: 0.9 },
  [Biome.TemperateForest]: { body: [152, 94, 56], size: 1 },
  [Biome.TropicalForest]: { body: [140, 96, 60], size: 0.9 },
  [Biome.Rainforest]: { body: [96, 70, 50], size: 0.9 },
  [Biome.Beach]: { body: [150, 120, 90], size: 0.8 },
};

/** Un chien ou un chat, debout ou couché, tourné vers +x, longueur 1. */
function petShape(cat: boolean, lying: boolean): THREE.BufferGeometry {
  const up = lying ? 0.12 : 0.42, parts: THREE.BufferGeometry[] = [new THREE.IcosahedronGeometry(0.5, 1).scale(0.9, lying ? 0.3 : 0.36, 0.34).translate(0, up + 0.06, 0)];
  if (!lying) for (const [lx, lz] of [[-0.3, -0.09], [-0.3, 0.09], [0.3, -0.09], [0.3, 0.09]]) parts.push(new THREE.CylinderGeometry(0.05, 0.04, 0.4, 4).translate(lx, 0.2, lz));
  const hy = up + (lying ? 0.12 : 0.34), hx = 0.52;
  parts.push(new THREE.IcosahedronGeometry(0.17, 1).translate(hx, hy, 0));
  if (!cat) parts.push(new THREE.BoxGeometry(0.2, 0.11, 0.13).translate(hx + 0.2, hy - 0.04, 0));
  for (const z of [-0.1, 0.1]) parts.push(cat ? new THREE.ConeGeometry(0.06, 0.16, 4).translate(hx, hy + 0.2, z) : new THREE.BoxGeometry(0.08, 0.16, 0.04).translate(hx - 0.05, hy + 0.02, z * 1.6));
  parts.push(new THREE.CylinderGeometry(0.035, 0.03, cat ? 0.55 : 0.36, 4).translate(0, 0.2, 0).rotateZ(cat ? 1.1 : 0.7).translate(-0.42, up + 0.06, 0));
  return merge(parts);
}

/** Une bête de longueur 1, tête levée ou en train de brouter. */
function beastShape(grazing: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(new THREE.IcosahedronGeometry(0.5, 1).scale(0.84, 0.44, 0.36).translate(0, 0.5, 0));
  for (const [lx, lz] of [[-0.3, -0.1], [-0.3, 0.1], [0.3, -0.1], [0.3, 0.1]]) parts.push(new THREE.CylinderGeometry(0.04, 0.03, 0.4, 4).translate(lx, 0.2, lz));
  const neck = new THREE.CylinderGeometry(0.07, 0.09, 0.36, 5).translate(0, 0.18, 0);
  const head = new THREE.IcosahedronGeometry(0.1, 0).scale(1.5, 1, 1);
  if (grazing) {
    parts.push(neck.rotateZ(-2.2).translate(0.36, 0.5, 0));
    parts.push(head.translate(0.62, 0.22, 0));
  } else {
    parts.push(neck.rotateZ(-0.6).translate(0.36, 0.56, 0));
    parts.push(head.translate(0.6, 0.9, 0));
  }
  return merge(parts);
}

/**
 * Les camps (clairière, foyer et flammes, huttes, réserves, champ, bêtes gardées),
 * le gibier sauvage et les incendies, vus de près. Tout est replacé à chaque image
 * à partir de l'état des tribus : rien n'est gardé d'une planète à l'autre.
 */
export class Camp3D {
  readonly group = new THREE.Group();
  private readonly mouth: Batch;
  private readonly rock: Batch;
  private readonly flag: Batch;
  private readonly mast: Batch;
  private readonly pit: Batch;
  private readonly rack: Batch;
  private readonly pile: Batch;
  private readonly basket: Batch;
  private readonly well: Batch;
  private readonly stele: Batch;
  private readonly frameWork: Batch;
  private readonly sprout: Batch;
  private readonly beastUp: Batch;
  private readonly beastDown: Batch;
  /** Chien debout, chien couché, chat debout, chat couché. */
  private readonly pets: Batch[];
  private readonly flame: Batch;
  private readonly smoke: Batch;
  private readonly batches: Batch[];
  private readonly buildings: Buildings3D;
  readonly lights: THREE.PointLight[] = [];
  private readonly decals = new Map<string, { mesh: THREE.Mesh; key: string; used: number }>();
  private readonly decalMat: THREE.MeshLambertMaterial;
  /** Lueur de chaque feu de camp sur le sol, posée sur le relief (une par camp, avec sa propre force). */
  private readonly glows = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; key: string; used: number }>();
  /** Le sol peint des villes renouvelées, un par ville. */
  private readonly floors = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; key: string; used: number }>();
  private frame = 0;
  /** Flammes d'incendie vues récemment (elles ne durent qu'un instant en accéléré : on garde leur lueur 1,5 s). */
  private readonly burning = new Map<number, { t: number; f: number }>();

  constructor(
    private readonly world: World,
    private readonly heights: Heights,
    shadows: boolean,
    lightCount: number,
    /** Assez de force pour les petits détails (sinon : la qualité légère du téléphone). */
    private readonly fine = true,
    private readonly relief?: Relief,
  ) {
    const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
    const fireMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    // Fumée : des volutes floues toujours tournées vers nous ; la couleur de chaque volute donne sa transparence (rouge) et sa clarté (vert).
    const smokeMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0x9a948e, map: radialTexture() });
    smokeMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= vColor.r;\ndiffuseColor.rgb *= vColor.g;');
    };
    // Flammes : des langues de feu floues (image), additionnées les unes aux autres.
    const tongueMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, map: flameTexture() });

    // Foyer : pierres en cercle et deux bûches croisées (rayon 1).
    const pit: THREE.BufferGeometry[] = [tint(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2).translate(0, 0.02, 0), 44, 36, 30)];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      pit.push(tint(new THREE.IcosahedronGeometry(0.22, 0).scale(1, 0.7, 1).translate(Math.cos(a), 0.08, Math.sin(a)), 128, 122, 114));
    }
    for (const r of [0.5, -0.5]) pit.push(tint(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 5).rotateZ(Math.PI / 2).rotateY(r).translate(0, 0.14, 0), 90, 62, 36));
    this.pit = new Batch(merge(pit), solid, 64, shadows);

    // Séchoir à viande, tas de nourriture, panier de grain.
    const rack = [-0.5, 0.5].map((x) => tint(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 4).translate(x, 0.35, 0), 96, 70, 42));
    rack.push(tint(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 4).rotateZ(Math.PI / 2).translate(0, 0.7, 0), 96, 70, 42));
    for (let k = 0; k < 6; k++) rack.push(tint(new THREE.BoxGeometry(0.07, 0.3 + 0.1 * hash(k, 1), 0.02).translate(-0.4 + k * 0.16, 0.52, 0), 128, 52, 36));
    this.rack = new Batch(merge(rack), solid, 64, shadows);
    const pile = [tint(new THREE.SphereGeometry(0.5, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), 104, 96, 52)];
    for (let k = 0; k < 6; k++) pile.push(tint(new THREE.IcosahedronGeometry(0.09, 0).translate((hash(k, 7) - 0.5) * 0.6, 0.18 + hash(k, 8) * 0.14, (hash(k, 9) - 0.5) * 0.6), k % 2 ? 150 : 140, k % 2 ? 40 : 80, 50));
    this.pile = new Batch(merge(pile), solid, 64, shadows);
    this.basket = new Batch(merge([tint(new THREE.CylinderGeometry(0.5, 0.38, 0.8, 8).translate(0, 0.4, 0), 188, 160, 104), tint(new THREE.CircleGeometry(0.46, 8).rotateX(-Math.PI / 2).translate(0, 0.78, 0), 224, 196, 108)]), solid, 400, shadows);
    // Le puits, et la charpente nue d'un chantier.
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, r: number, g: number, b: number) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), r, g, b);
    this.well = new Batch(merge([tint(new THREE.CylinderGeometry(0.5, 0.54, 0.4, 10).translate(0, 0.2, 0), 128, 122, 114), tint(new THREE.CircleGeometry(0.38, 10).rotateX(-Math.PI / 2).translate(0, 0.41, 0), 34, 58, 74), box(0.08, 1.2, 0.08, -0.5, 0, 0, 92, 66, 40), box(0.7, 0.06, 0.06, -0.2, 1.14, 0, 92, 66, 40)]), solid, 64, shadows);
    // La pierre des lois : un socle, une dalle sombre au sommet arrondi, des lignes de signes.
    const signs = [0.8, 0.7, 0.6, 0.5, 0.4, 0.3].map((y) => box(0.3, 0.03, 0.01, 0, y, 0.07, 224, 212, 186));
    this.stele = new Batch(merge([box(0.62, 0.1, 0.34, 0, 0, 0, 172, 160, 138), box(0.42, 0.7, 0.12, 0, 0.1, 0, 78, 76, 78), tint(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 14).rotateX(Math.PI / 2).translate(0, 0.8, 0), 78, 76, 78), ...signs]), solid, 32, shadows);
    const posts = [-0.45, 0, 0.45].flatMap((x) => [-0.28, 0.28].map((z) => box(0.05, 0.6, 0.05, x, 0, z, 110, 80, 48)));
    this.frameWork = new Batch(merge([...posts, box(1, 0.05, 0.05, 0, 0.55, -0.28, 110, 80, 48), box(1, 0.05, 0.05, 0, 0.55, 0.28, 110, 80, 48)]), solid, 128, shadows);
    this.sprout = new Batch(tint(new THREE.ConeGeometry(0.28, 1, 4).translate(0, 0.5, 0), 255, 255, 255), solid, 16000);
    this.beastUp = new Batch(tint(beastShape(false), 255, 255, 255), solid, 1500, shadows);
    this.beastDown = new Batch(tint(beastShape(true), 255, 255, 255), solid, 1500, shadows);
    this.pets = [false, true].flatMap((cat) => [false, true].map((lying) => new Batch(tint(petShape(cat, lying), 255, 255, 255), solid, 300, shadows)));
    this.flame = new Batch(new THREE.PlaneGeometry(1, 1).translate(0, 0.42, 0), tongueMat, 3000);
    fireMat.dispose();
    this.smoke = new Batch(new THREE.PlaneGeometry(1, 1), smokeMat, 800);
    // Un grand gisement : la bouche de la mine sous son cadre de bois, et les cailloux que l'on a remontés.
    this.mouth = new Batch(merge([tint(new THREE.CylinderGeometry(0.62, 0.8, 0.16, 9).translate(0, 0.05, 0), 112, 94, 72), tint(new THREE.CircleGeometry(0.46, 9).rotateX(-Math.PI / 2).translate(0, 0.14, 0), 24, 20, 17), box(0.08, 1, 0.08, -0.44, 0, 0, 104, 76, 46), box(0.08, 1, 0.08, 0.44, 0, 0, 104, 76, 46), box(1.1, 0.09, 0.09, 0, 1, 0, 104, 76, 46), box(0.03, 0.7, 0.03, 0, 0.3, 0, 60, 48, 36)]), solid, 64, shadows);
    this.rock = new Batch(tint(new THREE.IcosahedronGeometry(1, 0), 255, 255, 255), solid, 700, shadows);
    this.flag = new Batch(tint(new THREE.BoxGeometry(0.6, 0.38, 0.03).translate(0.33, 0.8, 0), 255, 255, 255), solid, 64, shadows);
    this.mast = new Batch(box(0.05, 1, 0.05, 0, 0, 0, 86, 62, 40), solid, 64, shadows);
    this.batches = [this.mouth, this.rock, this.flag, this.mast, this.pit, this.rack, this.pile, this.basket, this.well, this.stele, this.frameWork, this.sprout, this.beastUp, this.beastDown, ...this.pets, this.flame, this.smoke];
    for (const b of this.batches) this.group.add(b.mesh);
    this.buildings = new Buildings3D(shadows, !!relief);
    this.group.add(this.buildings.group);
    this.flame.mesh.renderOrder = 4;
    this.smoke.mesh.renderOrder = 4;

    this.decalMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    relief?.lay(this.decalMat, Soil.Soil, 0.4, 1);
    for (let k = 0; k < lightCount; k++) {
      const l = new THREE.PointLight(0xff9a48, 0, 2.2, 1.6);
      this.lights.push(l);
      this.group.add(l);
    }
  }

  /** Nouvel état des incendies reçu de la simulation. */
  setFire(fire: FireView, now: number): void {
    for (let k = 0; k < fire.tiles.length; k++) if (fire.flame[k] > 0) this.burning.set(fire.tiles[k], { t: now, f: fire.flame[k] / 255 });
  }

  /** Lueur des incendies sur le sol, case par case (indice, flammes 0..1, braises 0..1), refaite à chaque image. */
  readonly groundGlow: number[] = [];

  get glowing(): boolean {
    return this.burning.size > 0 || blazing();
  }

  private decal(id: string, key: string, make: () => THREE.BufferGeometry): void {
    let d = this.decals.get(id);
    if (!d) {
      d = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), this.decalMat), key: '', used: 0 };
      d.mesh.renderOrder = LAYER[id[0]] ?? 2;
      d.mesh.receiveShadow = true;
      this.decals.set(id, d);
      this.group.add(d.mesh);
    }
    if (d.key !== key) {
      d.mesh.geometry.dispose();
      d.mesh.geometry = make();
      d.key = key;
    }
    d.used = this.frame;
    d.mesh.visible = true;
  }

  /** Où se dresse chaque chose d'une ville renouvelée, sur le relief. */
  private readonly seats = new WeakMap<Townscape, { x: number; y: number; at: THREE.Matrix4[] }>();
  private seated(scape: Townscape, x: number, y: number): THREE.Matrix4[] {
    const old = this.seats.get(scape);
    if (old && old.x === x && old.y === y) return old.at;
    const spot = new THREE.Vector3(), turn = new THREE.Quaternion(), big = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), hs = this.heights;
    const at = scape.things.map((h) => {
      const bx = x + h.x, by = y + h.y, half = h.size * 0.4, corners = [hs.at(bx, by), hs.at(bx - half, by - half), hs.at(bx + half, by - half), hs.at(bx - half, by + half), hs.at(bx + half, by + half)];
      // Au ras du sol le plus bas sous lui ; un quai, lui, reste au-dessus de l'eau.
      spot.set(bx, h.afloat ? Math.max(0.004, ...corners) : Math.max(0.003, Math.min(...corners)), by);
      return new THREE.Matrix4().compose(spot, turn.setFromAxisAngle(up, h.rot), big.set(h.size, h.size * h.tall, h.size));
    });
    this.seats.set(scape, { x, y, at });
    return at;
  }

  /** Le sol peint d'une ville (voir render/townground.ts), posé sur le relief. */
  private floor(id: number, pos: string, x: number, y: number, ground: Ground): void {
    let f = this.floors.get(id);
    if (!f) {
      const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      this.relief?.lay(mat, Soil.Soil, 0.36, 0.8);
      f = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), mat), mat, key: '', used: 0 };
      f.mesh.renderOrder = LAYER.c;
      f.mesh.receiveShadow = true;
      this.floors.set(id, f);
      this.group.add(f.mesh);
    }
    const key = `${pos},${ground.key}`;
    if (f.key !== key) {
      f.mesh.geometry.dispose();
      f.mesh.geometry = drapeCanvas(this.heights, x, y, ground.half);
      f.mat.map?.dispose();
      const map = new THREE.CanvasTexture(ground.canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      f.mat.map = map;
      f.mat.needsUpdate = true;
      f.key = key;
    }
    f.used = this.frame;
    f.mesh.visible = true;
  }

  /** La lueur du feu d'un camp, plus ou moins forte (force 0..1). */
  private glowAt(id: number, key: string, x: number, y: number, force: number): void {
    let g = this.glows.get(id);
    if (!g) {
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      g = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), mat), mat, key: '', used: 0 };
      g.mesh.renderOrder = 3;
      this.glows.set(id, g);
      this.group.add(g.mesh);
    }
    if (g.key !== key) {
      g.mesh.geometry.dispose();
      g.mesh.geometry = drapeGlow(this.heights, x, y, 0.24);
      g.key = key;
    }
    g.mat.color.setRGB((150 / 255) * force, (80 / 255) * force, (30 / 255) * force, THREE.SRGBColorSpace);
    g.used = this.frame;
    g.mesh.visible = true;
  }

  update(o: {
    tribes: TribeView[];
    monuments: Monument[];
    veins: VeinView[];
    posts: PostView[];
    climate: ClimateView | null;
    /** L'heure de la partie. */
    tick: number;
    fire: FireView | null;
    cx: number;
    cy: number;
    dist: number;
    zoom: number;
    time: number;
    herdTime: number;
    now: number;
    night: number;
    pets: Pet[];
    torches: THREE.Vector3[];
    /** Orientation de la caméra : flammes et fumée lui font face. */
    facing: THREE.Quaternion;
    /** Cet endroit est-il à l’écran ? (voir sight.ts) */
    sees: (x: number, y: number, r: number) => boolean;
  }): void {
    const { world, heights } = this;
    const W = world.width, H = world.height;
    const { cx, cy, time } = o;
    this.frame++;
    for (const b of this.batches) b.begin();
    const fallen = o.climate?.snow;
    this.buildings.snowAt = fallen ? (x, y) => snowLevel(fallen[tileIndex(world, x, y)]) : () => 0;
    this.buildings.begin();
    this.buildings.night.value = o.night;
    this.groundGlow.length = 0;
    const M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const place = (b: Batch, x: number, y: number, sx: number, sy: number, sz: number, rot: number, r = 255, g = 255, bl = 255, lift = 0) => {
      p.set(x, Math.max(0.003, heights.at(x, y)) + lift, y);
      q.setFromAxisAngle(up, rot);
      s.set(sx, sy, sz);
      M.compose(p, q, s);
      b.add(M, r, g, bl);
    };
    const wrap = (x: number) => {
      let dx = x - cx;
      if (dx > W / 2) dx -= W;
      if (dx < -W / 2) dx += W;
      return cx + dx;
    };
    const fires: { x: number; y: number; h: number; power: number; d: number }[] = [];
    /** Un feu : plusieurs langues de flamme qui dansent chacune à son rythme, autour d'un cœur plus clair. */
    const flameAt = (x: number, y: number, size: number, seed: number, lift = 0, tongues = 4) => {
      const base = Math.max(0.003, heights.at(x, y)) + lift;
      for (let k = 0; k <= tongues; k++) {
        const core = k === tongues;
        const ph = time * (0.011 + 0.004 * hash(seed * 7 + k, 1)) + hash(seed * 7 + k, 2) * 6.28;
        const flick = 0.75 + 0.25 * Math.sin(ph) * Math.sin(ph * 1.7 + 1);
        const a = hash(seed * 7 + k, 3) * 6.28, r = core ? 0 : size * 0.18 * hash(seed * 7 + k, 4);
        const h = size * (core ? 0.7 : 0.55 + 0.45 * hash(seed * 7 + k, 5)) * flick;
        p.set(x + Math.cos(a) * r, base, y + Math.sin(a) * r);
        s.set(h * 0.62, h, 1);
        M.compose(p, o.facing, s);
        if (core) this.flame.add(M, 255, 236, 170);
        else this.flame.add(M, 255, 120 + 60 * hash(seed + k, 6), 40);
      }
    };
    /** Une volute de fumée (transparence et clarté 0..1). */
    const puff = (x: number, h: number, y: number, size: number, alpha: number, light: number) => {
      p.set(x, h, y);
      s.set(size, size, size);
      M.compose(p, o.facing, s);
      this.smoke.addRaw(M, alpha, light, 0);
    };

    // --- Les camps ---
    // Une facette de moins de `least` pixels carrés ne se dessine pas.
    const near = o.zoom >= 14, waters = waterways(world), least = this.fine ? 7 : 14;
    for (const m of o.monuments) {
      const x = wrap(m.x), y = m.y;
      if (!near || m.built < 0.02 || Math.hypot(x - cx, y - cy) > Math.max(4, o.dist * 5)) continue;
      const size = sizeOfMonument(m), h = size * 0.7;
      if (!o.sees(m.x, y, 3 * size + 0.5)) continue;
      const low = Math.min(heights.at(x, y), heights.at(x - h, y - h), heights.at(x + h, y - h), heights.at(x - h, y + h), heights.at(x + h, y + h));
      p.set(x, m.works ? terrace(heights, x, y, size).top : Math.max(0.003, low), y);
      q.setFromAxisAngle(up, 0.35);
      if (m.kind === 'lices') {
        // Un pré clos suit la pente : à plat, sa barrière disparaîtrait dans l'herbe.
        const e = size / 2, n = new THREE.Vector3(heights.at(x - e, y) - heights.at(x + e, y), 2 * e, heights.at(x, y - e) - heights.at(x, y + e)).normalize();
        q.premultiply(new THREE.Quaternion().setFromUnitVectors(up, n));
        p.y = Math.max(0.003, (heights.at(x, y) + heights.at(x - e, y) + heights.at(x + e, y) + heights.at(x, y - e) + heights.at(x, y + e)) / 5) + 0.004;
      }
      // Un chantier monte peu à peu ; une ruine est plus basse et plus sombre.
      s.set(size, size * (m.ruin ? 0.8 : 1) * Math.max(0.05, m.built), size);
      M.compose(p, q, s);
      // Le courant arrive partout où l'on vit encore, jusque dans les vieilles pierres.
      const own = o.tribes[m.tribe], lit = m.ruin || m.built < 1 || (m.works && m.works.run <= 0.04) ? 0 : own.modern.light;
      this.buildings.add(m.culture.tradition, m.form, M, tribePalette({ culture: m.culture, color: own.color }, world.biome[tileIndex(world, m.x, m.y)] as Biome, !!m.works || (!m.ruin && tiledLand(own))), m.culture.motif, m.ruin ? 0.72 : 1, lit);
      if (m.kind === 'repaire' && !m.ruin && o.zoom >= 40) flameAt(x + (m.form === 'grotte' ? -0.3 * size : 0), y + (m.form === 'grotte' ? 0.52 * size : 0), 0.022, 700 + m.tribe, 0.05 * size, 3);
      if (m.kind === 'phare' && !isLater(m.form) && m.built >= 1 && !m.ruin && o.zoom >= 40) flameAt(x, y, 0.03, 900 + m.tribe, 1.42 * size, 3);
    }
    // Les hameaux et les fermes, loin de leur village.
    const cluster = (t: TribeView, h: { x: number; y: number }, houses: HamletHome[]) => {
      const x = wrap(h.x), y = h.y, colors = tribePalette(t, world.biome[tileIndex(world, h.x, h.y)] as Biome, tiledLand(t));
      for (const b of houses) {
        const bx = x + b.x, by = y + b.y, half = b.size * 0.4;
        p.set(bx, Math.max(0.003, Math.min(heights.at(bx, by), heights.at(bx - half, by - half), heights.at(bx + half, by - half), heights.at(bx - half, by + half), heights.at(bx + half, by + half))), by);
        q.setFromAxisAngle(up, b.rot);
        s.set(b.size, b.size, b.size);
        M.compose(p, q, s);
        const kind = lookNow(t, b.kind, spotSeed(h.x + b.x, h.y + b.y));
        this.buildings.add(t.culture.tradition, kind, M, colors, t.culture.motif, 1, t.modern.light, isCity(kind) ? levelFor(b.size * o.zoom, least) : plainFor(b.size * o.zoom, least));
      }
    };
    const seen = (h: { x: number; y: number }, r = 2) => near && Math.hypot(wrap(h.x) - cx, h.y - cy) <= Math.max(4, o.dist * 5) && o.sees(h.x, h.y, r);
    /** Les champs d'un village ou d'une ferme, et leurs sentiers. */
    const farmland = (t: TribeView) => {
      const x = wrap(t.campX), y = t.campY, pos = `${t.campX.toFixed(2)},${t.campY.toFixed(2)},${x < 0 ? -1 : x >= W ? 1 : 0}`;
      const fields = fieldsNow(t, o.tribes, waters, o.monuments);
      if (fields.lanes.length) this.decal(`s${t.id}`, `${pos},${fields.key}`, () => drapeLanes(heights, x, y, fields.lanes, STREET));
      if (fields.plots.length) {
        const ripe = Math.min(1, t.crop), sown = fields.plots.filter((f) => isSown(t, f)).length, { meadow } = t.modern;
        this.decal(`f${t.id}`, `${pos},${fields.key},${sown},${Math.round(ripe * 10)},${Math.round(t.water.salt * 12)},${meadow}`, () => drapePlots(heights, x, y, fields.plots, (f) => salted(isMeadow(t, f) ? grassOf(f) : plotColor(f, isSown(t, f), ripe * 0.74), t.water.salt), (f) => isMeadow(t, f)));
        if (meadow && o.zoom >= 34)
          for (const g of grazers(t, fields)) {
            const [gx, gy] = amble(g, time);
            place(headDown(g, time) ? this.beastDown : this.beastUp, x + gx, y + gy, 0.034, 0.034, 0.034, g.turn, ...g.coat);
          }
        if (o.zoom >= 40 && t.crop > 0.02) {
          const hgt = 0.006 + 0.014 * ripe;
          // De loin, une plante sur deux ou trois suffit : la terre dessous a déjà leur couleur.
          const step = o.zoom >= 90 ? 2 : o.zoom >= 60 ? 4 : 6, wide = Math.max(1.5, o.dist * 1.6);
          for (const f of fields.plots) {
            if (!isSown(t, f) || isMeadow(t, f) || Math.hypot(x + f.verts[0] - cx, y + f.verts[1] - cy) > wide) continue;
            const dx = f.tone * 24 - 12;
            for (let k = 0; k < f.plants.length; k += step)
              place(this.sprout, x + f.plants[k], y + f.plants[k + 1], hgt * 0.9, hgt, hgt * 0.9, hash(k, 50) * 3, 100 + 140 * ripe * ripe + dx, 160 + 42 * ripe + dx, 70 - 20 * ripe);
          }
        }
      }
    };
    for (const v of o.veins) {
      if (!seen(v)) continue;
      const x = wrap(v.x), [r, g, b] = VEINS[v.kind].color.map((c, n) => 0.6 * c + 0.4 * [120, 110, 98][n]);
      place(this.mouth, x, v.y, 0.05, 0.05, 0.05, hash(v.id, 3) * 3);
      if (v.left > 0) heap(v).forEach(([dx, dy, s], k) => { const c = 0.75 + 0.35 * hash(v.id, 400 + k); place(this.rock, x + dx * 1.35, v.y + dy * 1.35, s, s * 0.85, s, k, r * c, g * c, b * c, s * 0.3); });
      const t = o.tribes[v.owner];
      if (!t) continue;
      cluster(t, v, postParts(v, t, waters));
      place(this.mast, x + 0.085, v.y + 0.05, 0.11, 0.11, 0.11, 0);
      place(this.flag, x + 0.085, v.y + 0.05, 0.11, 0.11, 0.11, 0.25 * Math.sin(time / 700 + v.id), ...t.color);
    }
    // Les tours des frontières (voir render/posts.ts).
    for (const v of o.posts) {
      if (v.built < 0.02 || !seen(v)) continue;
      const t = o.tribes[v.tribe], x = wrap(v.x), y = v.y, size = POST_SIZE[v.rank], turn = postTurn(v, t, W), ruin = v.ruin >= 0, h = size * 0.45;
      const colors = tribePalette(t, world.biome[tileIndex(world, v.x, v.y)] as Biome, v.rank > 0 && tiledLand(t)), around = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].map(([a, b]) => Math.max(0.003, heights.at(x + a * h, y + b * h)));
      // Une tour s'enfonce un peu dans la pente ; une redoute, large et basse, se pose sur de la terre rapportée.
      const least = Math.min(...around), low = v.rank < 2 ? least : least + 0.62 * (Math.max(...around) - least);
      const stand = (kind: Kind, dx: number, lift: number, dy: number, rot: number, big: number, tall = 1) => {
        p.set(x + dx, low + lift, y + dy);
        q.setFromAxisAngle(up, rot);
        s.set(big, big * tall, big);
        M.compose(p, q, s);
        this.buildings.add(t.culture.tradition, kind, M, colors, t.culture.motif, ruin ? 0.72 : 1, ruin || v.built < 1 ? 0 : t.modern.light);
      };
      if (v.rank > 1 && low - least > 0.004) stand('posteassise', 0, 0, 0, turn, v.rank === 4 ? 0.82 * size : size);
      stand(FORM_OF[v.rank], 0, 0, 0, turn, size, ruin ? (v.rank < 2 ? 0.45 : 0.75) : Math.max(0.05, v.built));
      if (v.rank === 4 && v.built >= 1 && !ruin) stand('posteantenne', -0.1 * Math.sin(turn) * size, DISH_Y * size, -0.1 * Math.cos(turn) * size, dishTurn(v, time), DISH_SIZE * size);
      cluster(t, v, postHuts(v, turn, waters));
      if (ruin) rubble(v).forEach(([dx, dy, r], k) => place(this.rock, x + dx, y + dy, r, r * 0.8, r, k, 122, 114, 100, r * 0.3));
      if (v.lit <= 0) continue;
      const [bx, by, bz] = BEACON[v.rank], fx = x + (bx * Math.cos(turn) + bz * Math.sin(turn)) * size, fy = y + (bz * Math.cos(turn) - bx * Math.sin(turn)) * size;
      const floor = low + by * size - Math.max(0.003, heights.at(fx, fy));
      if (v.rank < 3) {
        flameAt(fx, fy, 0.06, 1300 + v.id, floor, 5);
        for (let k = 0; k < 10; k++) {
          const u = (time / 5200 + k / 10) % 1;
          puff(fx + 0.05 * u + 0.015 * Math.sin(time / 900 + k * 2), low + by * size + 0.05 + 0.6 * u, fy, 0.05 + 0.13 * u, 0.55 * (1 - u) * v.lit, 0.3 + 0.35 * u);
        }
      } else if (Math.sin(time / 240) > 0) flameAt(fx, fy, 0.022, 1300 + v.id, floor, 2);
    }
    for (const t of o.tribes) {
      for (const h of t.hamlets) if (seen(h)) cluster(t, h, hamletHomes(t, h, waters));
      t.farms.forEach((f, k) => {
        if (!seen(f)) return;
        farmland(farmsteadNow(t, k, o.tribes, waters, o.monuments));
        const plan = farmPlan(t, f, waters);
        cluster(t, f, plan.homes);
        if (!plan.lanes.length) return;
        // Un petit village : la terre battue entre les maisons, et ses ruelles.
        const x = wrap(f.x), pos = `${f.x.toFixed(2)},${f.y.toFixed(2)},${x < 0 ? -1 : x >= W ? 1 : 0},${plan.homes.length}`, paved = asphalt(t) ? 2 : Math.round(t.better.paved * 3) / 5, soil = greenOf(t);
        this.decal(`v${t.id}.${k}`, `${pos},${soil[0]}`, () => drape(heights, x, f.y, plan.yard, plan.yard, true, soil, true));
        this.decal(`w${t.id}.${k}`, `${pos},${paved}`, () => drapeLanes(heights, x, f.y, plan.lanes, streetColor(STREET, paved)));
      });
    }
    for (const t of o.tribes) {
      if (t.population <= 0) continue;
      const x = wrap(t.campX), y = t.campY;
      const d = Math.hypot(x - cx, y - cy);
      if (!near || d > Math.max(4, o.dist * 5) || !o.sees(t.campX, y, 5)) continue;
      const pos = `${t.campX.toFixed(2)},${t.campY.toFixed(2)},${x < 0 ? -1 : x >= W ? 1 : 0}`;
      const plan = villagePlan(t, waters), ground = plan.radius - 0.04;
      const country = world.biome[tileIndex(world, t.campX, t.campY)] as Biome, painted = townGround(t, plan, country, tribePalette(t, country), this.fine, this.buildings.snowAt(t.campX, t.campY));
      if (painted) this.floor(t.id, pos, x, y, painted);
      else this.decal(`c${t.id}`, `${pos},${ground.toFixed(2)},${groundOf(t)[0]}`, () => drape(heights, x, y, ground, ground, true, groundOf(t), true));
      const green = gardens(t, plan);
      if (!painted && green.floor.length && urban(t) > 0) this.decal(`p${t.id}`, `${pos},${green.key},${slabOf(t)[0]},${urban(t)}`, () => drapeSoil(heights, x, y, green.floor.map(([a, b, r]): [number, number, number] => [a, b, 1.5 * r]), slabOf(t), 1.7 * urban(t)));
      if (!painted && green.parks.length) this.decal(`k${t.id}`, `${pos},${green.key}`, () => drapeParks(heights, x, y, green.parks));
      if (plan.lanes.length && !painted) this.decal(`r${t.id}`, `${pos},${plan.homes.length},${plan.radius.toFixed(2)},${asphalt(t) ? 'a' : Math.round(t.better.paved * 6)}`, () => drapeLanes(heights, x, y, plan.lanes, streetColor(STREET, asphalt(t) ? 2 : Math.round(t.better.paved * 6) / 6)));
      farmland(t);
      // Les rues hors du bourg, et le sol foulé autour d'elles (voir render/avenues.ts).
      const town = avenues(t, o.tribes, o.monuments, waters);
      if (town.lanes.length) {
        const stone = asphalt(t) ? 2 : Math.round(t.better.paved * 6) / 6, soil = groundOf(t);
        if (t.modern.era >= 11)
          this.decal(`g${t.id}`, `${pos},${town.serial},${soil[0]}`, () => drapeSoil(heights, x, y, [...town.lanes.flatMap((l) => l.pts.filter((_, k) => k % 2 === 0).map(([a, b]): [number, number, number] => [a, b, 0.24])), ...town.yards.map(([a, b, r]): [number, number, number] => [a, b, 1.35 * r])], soil));
        this.decal(`a${t.id}`, `${pos},${town.serial},${stone}`, () => drapeLanes(heights, x, y, town.lanes, streetColor(STREET, stone)));
      }
      // Plantes nées des graines jetées autour du camp.
      if (o.zoom >= 60 && t.volunteer > 0.03)
        for (let k = 0; k < Math.round(t.volunteer * 40); k++) {
          const a = hash(t.id, 100 + k) * Math.PI * 2, dd = 0.08 + hash(t.id, 200 + k) * 0.16;
          place(this.sprout, x + Math.cos(a) * dd, y + Math.sin(a) * dd * 0.85, 0.005, 0.009, 0.005, k, 110, 158, 70);
        }
      const R = 0.024;
      place(this.pit, x, y, R, R, R, t.id);
      const { tradition, motif } = t.culture;
      const land = world.biome[tileIndex(world, t.campX, t.campY)] as Biome, colors = tribePalette(t, land), tiles = t.tiles > 0 ? tribePalette(t, land, true) : colors, tiled = t.tiles > 0 || t.modern.open || tiledLand(t) ? tribePalette(t, land, true) : colors;
      const build = (kind: Kind, bx: number, by: number, size: number, rot: number, tall = 1, light = 1, look = colors, lit = 0) => {
        // Une maison posée sur une pente s'enfonce un peu, pour qu'aucun coin ne flotte. L'eau d'un fossé, elle, doit rester au-dessus de l'herbe.
        const half = size * 0.4;
        const low = (kind === 'douve' ? Math.max : Math.min)(heights.at(bx, by), heights.at(bx - half, by - half), heights.at(bx + half, by - half), heights.at(bx - half, by + half), heights.at(bx + half, by + half));
        p.set(bx, Math.max(0.003, low), by);
        q.setFromAxisAngle(up, rot);
        s.set(size, size * tall, size);
        M.compose(p, q, s);
        this.buildings.add(tradition, kind, M, look, motif, light, lit, isCity(kind) ? levelFor(size * o.zoom, least) : plainFor(size * o.zoom, least));
      };
      const size = HOME_SIZE[t.village ? 'village' : 'camp'];
      // Une ville renouvelée : tout ce qui s'y dresse est décrit une fois pour les deux vues (voir render/townscape.ts).
      const scape = townscape(t, plan, land, colors, tiled), lamp = Math.max(t.modern.light, t.modern.light < 0.04 ? candles(localHour(o.tick, t.campX, W)) : 0);
      if (scape) {
        const alightNow = blazing() ? blazeOf(t, o.now) : 0, burning = alightNow > 0 ? new Set(burningHomes(t, plan, alightNow)) : null;
        // Chaque chose garde sa place tant que la ville ne change pas ; seul le détail suit le zoom, le même pour toutes celles d'une même forme.
        const { things } = scape, spots = this.seated(scape, x, y), ways = new Map<Kind, { level: number; dim: number }>(), tiny = (this.fine ? 6 : 8) / o.zoom, far = (this.fine ? 24 : 32) / o.zoom;
        for (let n = 0; n < things.length; n++) {
          const h = things[n];
          // (De loin, un banc ou un tonneau n'est plus qu'un point, et un arbre sa seule silhouette.)
          if (h.small && h.size < tiny) continue;
          const kind = (h.size < far && AFAR[h.kind]) || h.kind;
          let way = ways.get(kind);
          if (!way) ways.set(kind, (way = { level: kind === h.kind ? levelFor(h.size * o.zoom, least) : 0, dim: LEAFY.test(kind) ? 0.74 : 1 }));
          this.buildings.add(tradition, kind, spots[n], h.look, motif, h.light * way.dim * (burning && h.home && burning.has(h.home) ? 0.4 : 1), h.about === 'maison' || h.about === 'centre' ? lamp : 0, way.level, true);
        }
        if (o.zoom >= (this.fine ? 110 : 170)) for (const h of porters(t, plan, time, o.tick, W)) build(h.kind, x + h.x, y + h.y, PORTER, h.rot);
        if (o.zoom >= 30) {
          for (const [n, f] of scape.fires.entries()) flameAt(x + f.x, y + f.y, f.size, t.id * 5.3 + n, f.h, 2);
          for (const [n, f] of scape.smokes.entries())
            for (let j = 0; j < 6; j++) {
              const age = (time / 5200 + j / 6 + hash(n, 45)) % 1;
              puff(x + f.x + age * age * 0.12, heights.at(x + f.x, y + f.y) + f.h + age * 0.2, y + f.y, 0.022 + 0.07 * age, 0.4 * (1 - age) * Math.min(1, age * 6), 0.66);
            }
        }
        if (o.night > 0.2) for (const [lx, ly] of scape.lights) if (fires.length < 60) fires.push({ x: x + lx, y: y + ly, h: heights.at(x + lx, y + ly) + 0.03, power: 0.35, d: Math.hypot(x + lx - cx, y + ly - cy) + 0.2 });
      }
      if (!scape && plan.next && raising(t)) place(this.frameWork, x + plan.next.x, y + plan.next.y, size, size, size, plan.next.rot);
      // Une maison en flammes noircit.
      const blaze = blazing() ? blazeOf(t, o.now) : 0, alight = blaze > 0 ? burningHomes(t, plan, blaze) : [];
      if (!scape) plan.homes.forEach((h, n) => {
        // Pas deux maisons tout à fait pareilles : un peu plus haute ou plus claire.
        const v = hash(t.id * 13 + n, 1), v2 = hash(t.id * 13 + n, 2);
        build(homeKind(t, n), x + h.x, y + h.y, size * h.size, h.rot, 0.94 + 0.16 * v2, (0.88 + 0.22 * v) * (alight.includes(h) ? 0.4 : 1), hasTiles(t, n) || tiledLand(t) || isModern(homeKind(t, n)) ? tiled : colors, t.modern.light);
      });
      // La ville brûle : des flammes sur les toits, un panache que le vent couche, le sol qui rougeoie.
      if (blaze > 0) {
        this.groundGlow.push(tileIndex(world, t.campX, t.campY), 0.35 + 0.5 * blaze, 0);
        alight.forEach((h, n) => {
          const hx = x + h.x, hy = y + h.y, top = heights.at(hx, hy);
          if (o.zoom >= 30) for (let k = 0; k < 4; k++) flameAt(hx + (hash(n * 5 + k, 31) - 0.5) * 0.07, hy + 0.02 + (hash(n * 5 + k, 32) - 0.5) * 0.05, (0.1 + 0.09 * hash(n * 5 + k, 33)) * (0.7 + 0.5 * blaze), n * 3.7 + k * 1.3 + t.id, 0.055 * h.size, 4);
          if (n % 2 === 0)
            for (let j = 0; j < 6; j++) {
              const ph = (o.now / 5200 + j / 6 + hash(n, 41)) % 1;
              puff(hx + ph * ph * 0.7, top + 0.08 + ph * 0.8, hy + Math.cos(j * 1.7 + n) * 0.03, 0.08 + 0.34 * ph, 0.5 * Math.min(1, ph * 6) * (1 - ph) * (0.4 + 0.6 * blaze), 0.4 - 0.12 * ph);
            }
          if (n < 3) fires.push({ x: hx, y: hy, h: top + 0.1, power: 1.3 * blaze + 0.3, d });
        });
      }
      // Hors les murs : fermes, chasseurs, forge, tannerie, four.
      fieldsNow(t, o.tribes, waters, o.monuments).outskirts.forEach((h, n) => {
        const v = hash(t.id * 13 + n, 4), big = (h.kind === 'moulin' ? MILL_SIZE : size) * h.size, mill = h.kind === 'moulin';
        const kind = lookNow(t, mill && t.better.hammers ? 'marteaux' : h.kind, mill ? millSeed(t) : spotSeed(h.x, h.y)), fire = HEARTHS[kind], flue = FLUES[kind];
        build(kind, x + h.x, y + h.y, big, h.rot, (mill ? 1 : 0.96 + 0.1 * v) * (h.built ?? 1), 0.88 + 0.2 * v, tiledLand(t) ? tiled : colors, t.modern.light);
        if (!(fire || flue) || o.zoom < 30 || (h.built ?? 1) < 1) return;
        // Le feu de l'atelier, et sa fumée : la raison pour laquelle il est à l'écart.
        const [fx, fy, fz] = (fire ?? flue)!, c = Math.cos(h.rot), sn = Math.sin(h.rot);
        const hx = x + h.x + (fx * c + fz * sn) * big, hy = y + h.y + (fz * c - fx * sn) * big;
        if (fire) flameAt(hx, hy, fire[3] * big, t.id * 5.3 + n, fy * big, 2);
        for (let j = 0; j < 5; j++) {
          const age = (time / 5200 + j / 5 + v) % 1;
          puff(hx + age * 0.05, heights.at(hx, hy) + big * ((flue ? fy : 1) + age * 1.6), hy, 0.02 + 0.05 * age, 0.34 * (1 - age) * Math.min(1, age * 6), 0.75);
        }
      });
      // (Une ville moderne ne laisse plus sa viande ni son grain dehors, à côté du feu.)
      const outside = !hasSquare(t);
      if (outside && t.food > 0.05 && t.dries) place(this.rack, x + RACK[0], y + RACK[1], 0.05, 0.05, 0.05, 0.4);
      else if (outside && t.food > 0.05) {
        const w = Math.min(0.05, 0.02 + 0.03 * (t.food / Math.max(1, t.population)));
        place(this.pile, x + PILE[0], y + PILE[1], w, w, w, 1);
      }
      if (outside && !scape && t.grain > 0.05) {
        const n = Math.max(1, Math.min(6, Math.round((t.grain / Math.max(1, t.population)) * 6)));
        for (let b = 0; b < n; b++) place(this.basket, x + BASKETS[0] + (b % 3) * 0.021, y + BASKETS[1] + Math.floor(b / 3) * 0.02, 0.018, 0.018, 0.018, b);
      }
      if (t.table.picking) build('cuve', x + stageOf(t)[0], y + stageOf(t)[1], size * 0.8, 0);
      if (t.roam.play) {
        const [px, py] = stageOf(t);
        build('mysteres', x + px, y + py, size * 1.5, 0);
      }
      if (!scape) for (const [bx, by] of STATUES.slice(0, t.patrons.statues)) if (plan.dry(bx, by, 0.02)) build('statue', x + bx, y + by, 0.045, -0.3);
      for (const w of wallParts(t, plan)) build(w.kind, x + w.x, y + w.y, w.size, w.rot);
      if (t.well && outside && !scape) place(this.well, x + plan.well[0], y + plan.well[1], 0.034, 0.034, 0.034, 0.6);
      if (scape) void 0;
      else if (t.granary >= 0.7) build(granaryLook(t)[0], x + plan.granary[0], y + plan.granary[1], granaryLook(t)[2], -0.5, 1, 1, outside ? colors : tiles);
      else if (t.granary > 0.02) place(this.frameWork, x + plan.granary[0], y + plan.granary[1], 0.1, 0.1, 0.1, -0.5);
      if (t.polity.laws.length) place(this.stele, x + STELE[0], y + STELE[1], STELE_HEIGHT, STELE_HEIGHT, STELE_HEIGHT, -0.35);
      if (!scape && t.hall > 0.02) {
        const [kind, , wide] = hallLook(t);
        if (t.hall >= 0.7) build(kind, x + plan.hall[0], y + plan.hall[1], wide, -0.7, 1, 1, t.tiles > 0.2 || !outside ? tiles : colors);
        else place(this.frameWork, x + plan.hall[0], y + plan.hall[1], 0.16, 0.16, 0.16, -0.7);
      }
      // Les bêtes gardées paissent au sud-ouest du camp (une ville moderne les laisse aux fermes).
      for (let b = 0; outside && b < Math.min(12, Math.round(t.herd)); b++) {
        const drift = Math.sin(time / 4000 + hash(t.id * 97 + b, 2) * 6) * 0.015;
        const [px, py] = scape ? grazes(scape, t.id, b) : [-0.2 + hash(t.id * 97 + b, 0) * 0.17, 0.2 + hash(t.id * 97 + b, 1) * 0.1], bx = px + drift * (scape ? 0.5 : 1), by = py;
        const grazing = Math.sin(time / 2600 + b * 1.7) > 0;
        place(grazing ? this.beastDown : this.beastUp, x + bx, y + by, 0.03, 0.03, 0.03, hash(t.id * 97 + b, 3) * 6.28, 214, 200, 176);
      }
      if (hasSquare(t)) build('fontaine', x, y, SQUARE, 0);
      else if (t.campFire > 0) {
        const h = heights.at(x, y);
        // Un feu de camp monte à peu près à la ceinture d'un adulte.
        flameAt(x, y, R * (0.9 + 0.8 * t.campFire), t.id * 3.1, R * 0.12, 5);
        this.glowAt(t.id, pos, x, y, (0.6 + 0.4 * t.campFire) * (0.25 + 0.75 * o.night));
        fires.push({ x, y, h: h + 0.03, power: 0.6 + 0.4 * t.campFire, d });
        // Fumée qui monte et se disperse.
        if (o.zoom >= 30)
          for (let j = 0; j < 10; j++) {
            const ph = (time / 6000 + j / 10 + t.id * 0.37) % 1;
            const drift = ph * ph;
            puff(x + drift * 0.14 + Math.sin(j * 2.3 + t.id + time / 3000) * 0.012 * ph, h + 0.035 + ph * 0.3, y + Math.cos(j * 1.9) * 0.012 * ph, 0.02 + 0.09 * ph, 0.5 * Math.min(1, ph * 6) * (1 - ph), 0.9 - 0.3 * ph);
          }
      }
    }
    for (const [, d] of this.decals) if (d.used !== this.frame) d.mesh.visible = false;
    for (const [, g] of this.glows) if (g.used !== this.frame) g.mesh.visible = false;
    for (const [, f] of this.floors) if (f.used !== this.frame) f.mesh.visible = false;

    // --- Chiens et chats ---
    for (const a of o.pets) {
      const L = a.cat ? CAT : DOG, beat = a.pose === 'marche' ? 0.0012 * Math.abs(Math.sin(time * 0.012 + a.phase)) : 0;
      place(this.pets[(a.cat ? 2 : 0) + (a.pose === 'couché' ? 1 : 0)], wrap(a.x), a.y, L, L, L, -a.look, ...a.coat, beat);
    }

    // --- Le gibier : de petits troupeaux qui tournent lentement dans leur case ---
    if (o.climate && o.zoom >= 60) {
      const range = Math.min(5, Math.max(2, o.dist * 2.5));
      const th = o.herdTime;
      for (let ty = Math.max(0, Math.floor(cy - range)); ty <= Math.min(H - 1, Math.ceil(cy + range)); ty++)
        for (let tx = Math.floor(cx - range); tx <= Math.ceil(cx + range); tx++) {
          const i = ty * W + (((tx % W) + W) % W);
          if (world.elevation[i] < 0) continue;
          const sp = SPECIES[world.biome[i] as Biome];
          if (!sp) continue;
          const count = Math.floor((o.climate.game[i] / 255) * 9 + hash(i, 1));
          if (count <= 0) continue;
          const w1 = 0.12 + hash(i, 2) * 0.08, w2 = 0.1 + hash(i, 3) * 0.08, p1 = hash(i, 4) * 6.28, p2 = hash(i, 5) * 6.28;
          const hx = tx + 0.5 + Math.sin(th * w1 + p1) * 0.26, hy = ty + 0.5 + Math.cos(th * w2 + p2) * 0.26;
          const head = Math.atan2(-Math.sin(th * w2 + p2) * w2, Math.cos(th * w1 + p1) * w1) ;
          for (let k = 0; k < count; k++) {
            const ax = hx + (hash(i, 10 + k) - 0.5) * 0.16 + Math.sin(th * 0.6 + k * 2.1) * 0.008, ay = hy + (hash(i, 30 + k) - 0.5) * 0.11;
            if (heights.at(ax, ay) < 0.03 || waterways(world).lakeDistance(ax, ay) < 0.02) continue;
            const grazing = Math.sin(th * 0.9 + k * 1.7 + p2) > 0.1;
            const L = 0.03 * sp.size * (0.85 + hash(i, 50 + k) * 0.3);
            place(grazing ? this.beastDown : this.beastUp, ax, ay, L, L, L, -head + (hash(i, 70 + k) - 0.5) * 1.2, sp.body[0], sp.body[1], sp.body[2]);
          }
        }
    }

    // --- Les incendies : lueur sur chaque case qui brûle (posée sur le relief par le terrain), flammes et fumée de près, braises ---
    const FADE = 1500;
    for (const [i, g] of this.burning) {
      const age = o.now - g.t;
      if (age > FADE) {
        this.burning.delete(i);
        continue;
      }
      const fade = age < 100 ? 1 : 1 - (age - 100) / (FADE - 100);
      const x = wrap((i % W) + 0.5), y = ((i / W) | 0) + 0.5;
      this.groundGlow.push(i, fade * (0.5 + 0.5 * g.f), 0);
      const d = Math.hypot(x - cx, y - cy);
      if (o.zoom >= 30 && d < 6) {
        const n = Math.round(5 + 14 * g.f);
        for (let k = 0; k < n; k++) flameAt(x + (hash(i, 131 + k) - 0.5) * 0.95, y + (hash(i, 71 + k) - 0.5) * 0.95, (0.04 + 0.07 * hash(i, 977 + k)) * (0.5 + g.f) * fade, i + k * 1.9, 0, 3);
        // Un grand panache sombre, poussé par le vent.
        for (let j = 0; j < 9; j++) {
          const ph = (o.now / 5000 + j / 9 + (i % 7) / 7) % 1;
          puff(x + ph * ph * 0.8 + Math.sin(j * 2.3 + i) * 0.2, heights.at(x, y) + 0.08 + ph * 1.1, y + Math.cos(j * 1.7 + i) * 0.2, 0.3 + 0.8 * ph, 0.55 * fade * Math.min(1, ph * 5) * (1 - ph), 0.45 - 0.15 * ph);
        }
        fires.push({ x, y, h: heights.at(x, y) + 0.1, power: 1.5 * fade * g.f, d });
      }
    }
    if (o.fire)
      for (let k = 0; k < o.fire.tiles.length; k++) {
        const e = o.fire.ember[k] / 255;
        if (o.fire.flame[k] > 0 || e <= 0.05) continue;
        this.groundGlow.push(o.fire.tiles[k], 0, e);
      }
    for (const t of o.torches) fires.push({ x: t.x, y: t.z, h: t.y, power: 0.3, d: Math.hypot(t.x - cx, t.z - cy) });

    // Les lampes vont aux feux les plus proches de l'endroit regardé.
    fires.sort((a, b) => a.d - b.d);
    this.lights.forEach((l, k) => {
      const f = fires[k];
      if (!f || f.d > Math.max(3, o.dist * 4)) {
        l.intensity = 0;
        return;
      }
      l.position.set(f.x, f.h, f.y);
      const flick = 0.9 + 0.1 * Math.sin(time * 0.017 + k * 2.1) * Math.sin(time * 0.031 + k);
      l.intensity = 0.09 * f.power * flick * (0.35 + 0.65 * o.night);
    });
    for (const b of this.batches) b.end();
    this.buildings.end();
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.buildings.dispose();
    for (const [, d] of this.decals) d.mesh.geometry.dispose();
    for (const [, g] of this.glows) {
      g.mesh.geometry.dispose();
      g.mat.dispose();
    }
    for (const [, f] of this.floors) {
      f.mesh.geometry.dispose();
      f.mat.map?.dispose();
      f.mat.dispose();
    }
    this.decalMat.dispose();
  }
}

/** Une tache ronde qui s'estompe vers le bord (volute de fumée). */
export function radialTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Une langue de feu floue : blanc-jaune au cœur, orange puis rouge sur les bords, transparente autour. */
function flameTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d')!;
  // Des gouttes de plus en plus petites et claires, posées les unes sur les autres : bords doux sans flou.
  const N = 14;
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1);
    const w = 30 * (1 - 0.75 * t), h = 118 * (1 - 0.55 * t), cy = 120 - 6 * t;
    g.beginPath();
    g.moveTo(32, cy - h);
    g.bezierCurveTo(32 + w * 0.35, cy - h * 0.6, 32 + w, cy - h * 0.32, 32 + w * 0.85, cy - w * 0.6);
    g.bezierCurveTo(32 + w * 0.7, cy, 32 - w * 0.7, cy, 32 - w * 0.85, cy - w * 0.6);
    g.bezierCurveTo(32 - w, cy - h * 0.32, 32 - w * 0.35, cy - h * 0.6, 32, cy - h);
    g.closePath();
    const r = Math.round(255), gg = Math.round(60 + 190 * t * t), b = Math.round(20 + 200 * Math.pow(t, 4));
    g.fillStyle = `rgba(${r},${gg},${b},${0.1 + 0.1 * t})`;
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
