import * as THREE from 'three';
import type { ClimateView } from '../climate/climate';
import type { FireView } from '../climate/fire';
import type { TribeView } from '../agents/people';
import { Biome } from '../world/biomes';
import type { World } from '../world/world';
import { Batch, drape, drapeGlow, merge, tint } from './batch';
import { waterways } from '../world/waterways';
import { Heights, hash } from './heights';
import { STELE, STELE_HEIGHT } from '../render/civic';
import { GRANARY, HALL, WELL, outerHuts, wallSpots } from '../render/village';

/** Disposition du camp (en cases, par rapport à son centre) : la même que sur la carte 2D. */
function hutSpots(t: TribeView): [number, number][] {
  if (t.shelter < 0.12) return [];
  const n = Math.max(1, Math.min(8, Math.ceil(t.population / 5)));
  const out: [number, number][] = [...outerHuts(t)];
  for (let k = 0; k < n; k++) {
    const a = 0.9 + ((k + 0.5) / n) * (Math.PI * 2 - 1.8) + (hash2(t.id * 31 + k, 3) - 0.5) * 0.3;
    const r = 0.16 + hash2(t.id * 31 + k, 4) * 0.04;
    out.push([Math.cos(a) * r, Math.sin(a) * r * 0.8]);
  }
  return out;
}
const hash2 = hash;
const RACK: [number, number] = [-0.085, 0.065];
const PILE: [number, number] = [-0.07, 0.06];
const BASKETS: [number, number] = [0.07, 0.085];
export function fieldRect(t: TribeView): [number, number, number] {
  const size = 0.4 * Math.min(1, 0.4 + t.field / Math.max(1, t.population));
  return [0.4, -size / 2, size];
}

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
  private readonly pit: Batch;
  private readonly hut: Batch;
  private readonly rack: Batch;
  private readonly pile: Batch;
  private readonly basket: Batch;
  private readonly granary: Batch;
  private readonly well: Batch;
  private readonly house: Batch;
  private readonly rampart: Batch;
  private readonly temple: Batch;
  private readonly stele: Batch;
  private readonly palace: Batch;
  private readonly frameWork: Batch;
  private readonly sprout: Batch;
  private readonly beastUp: Batch;
  private readonly beastDown: Batch;
  private readonly flame: Batch;
  private readonly smoke: Batch;
  private readonly batches: Batch[];
  private readonly lights: THREE.PointLight[] = [];
  private readonly decals = new Map<string, { mesh: THREE.Mesh; key: string; used: number }>();
  private readonly decalMat: THREE.MeshLambertMaterial;
  /** Lueur de chaque feu de camp sur le sol, posée sur le relief (une par camp, avec sa propre force). */
  private readonly glows = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; key: string; used: number }>();
  private frame = 0;
  /** Flammes d'incendie vues récemment (elles ne durent qu'un instant en accéléré : on garde leur lueur 1,5 s). */
  private readonly burning = new Map<number, { t: number; f: number }>();

  constructor(
    private readonly world: World,
    private readonly heights: Heights,
    shadows: boolean,
    lightCount: number,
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

    // Hutte : un dôme de branches (diamètre 1), entrée sombre du côté +z.
    const profile = [0.5, 0.49, 0.44, 0.34, 0.18, 0.02].map((r, k) => new THREE.Vector2(r, (k / 5) * 0.78));
    const hut = [tint(new THREE.LatheGeometry(profile, 9), 255, 255, 255), tint(new THREE.SphereGeometry(0.15, 6, 4).scale(1, 1.5, 0.5).translate(0, 0.1, 0.44), 26, 18, 12)];
    this.hut = new Batch(merge(hut), solid, 1500, shadows);

    // Séchoir à viande, tas de nourriture, panier de grain.
    const rack = [-0.5, 0.5].map((x) => tint(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 4).translate(x, 0.35, 0), 96, 70, 42));
    rack.push(tint(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 4).rotateZ(Math.PI / 2).translate(0, 0.7, 0), 96, 70, 42));
    for (let k = 0; k < 6; k++) rack.push(tint(new THREE.BoxGeometry(0.07, 0.3 + 0.1 * hash(k, 1), 0.02).translate(-0.4 + k * 0.16, 0.52, 0), 128, 52, 36));
    this.rack = new Batch(merge(rack), solid, 64, shadows);
    const pile = [tint(new THREE.SphereGeometry(0.5, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), 104, 96, 52)];
    for (let k = 0; k < 6; k++) pile.push(tint(new THREE.IcosahedronGeometry(0.09, 0).translate((hash(k, 7) - 0.5) * 0.6, 0.18 + hash(k, 8) * 0.14, (hash(k, 9) - 0.5) * 0.6), k % 2 ? 150 : 140, k % 2 ? 40 : 80, 50));
    this.pile = new Batch(merge(pile), solid, 64, shadows);
    this.basket = new Batch(merge([tint(new THREE.CylinderGeometry(0.5, 0.38, 0.8, 8).translate(0, 0.4, 0), 188, 160, 104), tint(new THREE.CircleGeometry(0.46, 8).rotateX(-Math.PI / 2).translate(0, 0.78, 0), 224, 196, 108)]), solid, 400, shadows);
    // Grenier sur pilotis, temple, maison du chef (largeur 1), et la charpente nue d'un chantier.
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, r: number, g: number, b: number) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), r, g, b);
    const gable = (w: number, h: number, d: number, y: number, r: number, g: number, b: number) =>
      tint(new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1).rotateX(Math.PI / 2).rotateY(Math.PI / 2).rotateX(Math.PI).scale(w, h, d).translate(0, y + h * 0.25, 0), r, g, b);
    const legs = [-0.4, 0.4].flatMap((x) => [-0.28, 0.28].map((z) => box(0.07, 0.3, 0.07, x, 0, z, 92, 66, 40)));
    this.granary = new Batch(merge([...legs, box(1.08, 0.06, 0.8, 0, 0.3, 0, 104, 76, 46), box(0.92, 0.42, 0.64, 0, 0.36, 0, 190, 158, 112), box(0.2, 0.3, 0.02, 0, 0.36, 0.33, 40, 26, 16), gable(1.2, 0.5, 1, 0.78, 168, 138, 78)]), solid, 64, shadows);
    this.house = new Batch(merge([box(1, 0.56, 0.8, 0, 0, 0, 255, 255, 255), box(1.04, 0.06, 0.84, 0, 0.56, 0, 225, 225, 225), box(0.86, 0.02, 0.66, 0, 0.61, 0, 170, 165, 160), box(0.2, 0.36, 0.02, 0, 0, 0.4, 48, 32, 22), box(0.12, 0.12, 0.02, 0.3, 0.3, 0.4, 48, 32, 22)]), solid, 1500, shadows);
    // Un pan de rempart (longueur 1), avec ses créneaux.
    this.rampart = new Batch(merge([box(1.04, 0.62, 0.3, 0, 0, 0, 158, 132, 100), box(0.3, 0.16, 0.3, -0.3, 0.62, 0, 176, 150, 116), box(0.3, 0.16, 0.3, 0.25, 0.62, 0, 176, 150, 116)]), solid, 1500, shadows);
    this.well = new Batch(merge([tint(new THREE.CylinderGeometry(0.5, 0.54, 0.4, 10).translate(0, 0.2, 0), 128, 122, 114), tint(new THREE.CircleGeometry(0.38, 10).rotateX(-Math.PI / 2).translate(0, 0.41, 0), 34, 58, 74), box(0.08, 1.2, 0.08, -0.5, 0, 0, 92, 66, 40), box(0.7, 0.06, 0.06, -0.2, 1.14, 0, 92, 66, 40)]), solid, 64, shadows);
    const columns = [-0.42, -0.2, 0.2, 0.42].map((x) => box(0.06, 0.46, 0.06, x, 0.1, 0.36, 176, 92, 60));
    // La pierre des lois : un socle, une dalle sombre au sommet arrondi, des lignes de signes.
    const signs = [0.8, 0.7, 0.6, 0.5, 0.4, 0.3].map((y) => box(0.3, 0.03, 0.01, 0, y, 0.07, 224, 212, 186));
    this.stele = new Batch(merge([box(0.62, 0.1, 0.34, 0, 0, 0, 172, 160, 138), box(0.42, 0.7, 0.12, 0, 0.1, 0, 78, 76, 78), tint(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 14).rotateX(Math.PI / 2).translate(0, 0.8, 0), 78, 76, 78), ...signs]), solid, 32, shadows);
    this.temple = new Batch(merge([box(1.16, 0.06, 0.96, 0, 0, 0, 150, 138, 118), box(1.06, 0.05, 0.86, 0, 0.05, 0, 170, 158, 136), box(0.94, 0.46, 0.6, 0, 0.1, -0.03, 214, 200, 172), box(0.18, 0.32, 0.02, 0, 0.1, 0.28, 38, 26, 18), ...columns, box(1.06, 0.08, 0.84, 0, 0.56, 0, 150, 120, 80)]), solid, 64, shadows);
    this.palace = new Batch(merge([box(1, 0.34, 0.46, 0, 0, 0, 138, 100, 64), box(0.16, 0.26, 0.02, 0, 0, 0.24, 38, 26, 18), gable(1.12, 0.46, 0.76, 0.34, 150, 122, 70)]), solid, 64, shadows);
    const posts = [-0.45, 0, 0.45].flatMap((x) => [-0.28, 0.28].map((z) => box(0.05, 0.6, 0.05, x, 0, z, 110, 80, 48)));
    this.frameWork = new Batch(merge([...posts, box(1, 0.05, 0.05, 0, 0.55, -0.28, 110, 80, 48), box(1, 0.05, 0.05, 0, 0.55, 0.28, 110, 80, 48)]), solid, 128, shadows);
    this.sprout = new Batch(tint(new THREE.ConeGeometry(0.28, 1, 4).translate(0, 0.5, 0), 255, 255, 255), solid, 6000);
    this.beastUp = new Batch(tint(beastShape(false), 255, 255, 255), solid, 1500, shadows);
    this.beastDown = new Batch(tint(beastShape(true), 255, 255, 255), solid, 1500, shadows);
    this.flame = new Batch(new THREE.PlaneGeometry(1, 1).translate(0, 0.42, 0), tongueMat, 3000);
    fireMat.dispose();
    this.smoke = new Batch(new THREE.PlaneGeometry(1, 1), smokeMat, 800);
    this.batches = [this.pit, this.hut, this.rack, this.pile, this.basket, this.granary, this.well, this.house, this.rampart, this.temple, this.stele, this.palace, this.frameWork, this.sprout, this.beastUp, this.beastDown, this.flame, this.smoke];
    for (const b of this.batches) this.group.add(b.mesh);
    this.flame.mesh.renderOrder = 4;
    this.smoke.mesh.renderOrder = 4;

    this.decalMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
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
    return this.burning.size > 0;
  }

  private decal(id: string, key: string, make: () => THREE.BufferGeometry): void {
    let d = this.decals.get(id);
    if (!d) {
      d = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), this.decalMat), key: '', used: 0 };
      d.mesh.renderOrder = 2;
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
    climate: ClimateView | null;
    fire: FireView | null;
    cx: number;
    cy: number;
    dist: number;
    zoom: number;
    time: number;
    herdTime: number;
    now: number;
    night: number;
    torches: THREE.Vector3[];
    /** Orientation de la caméra : flammes et fumée lui font face. */
    facing: THREE.Quaternion;
  }): void {
    const { world, heights } = this;
    const W = world.width, H = world.height;
    const { cx, cy, time } = o;
    this.frame++;
    for (const b of this.batches) b.begin();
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
    const near = o.zoom >= 14;
    for (const t of o.tribes) {
      if (t.population <= 0) continue;
      const x = wrap(t.campX), y = t.campY;
      const d = Math.hypot(x - cx, y - cy);
      if (!near || d > Math.max(4, o.dist * 5)) continue;
      const pos = `${t.campX.toFixed(2)},${t.campY.toFixed(2)},${x < 0 ? -1 : x >= W ? 1 : 0}`;
      this.decal(`c${t.id}`, pos, () => drape(heights, x, y, 0.36, 0.36, true, [124, 106, 76], true));
      if (t.field > 0.01) {
        const [fx, fy, size] = fieldRect(t);
        const ripe = Math.min(1, t.crop);
        this.decal(`f${t.id}`, `${pos},${size.toFixed(2)}`, () => drape(heights, x + fx + size / 2, y + fy + size / 2, size / 2, size / 2, false, [112, 82, 52], false));
        if (o.zoom >= 40 && t.crop > 0.02) {
          const rows = Math.max(4, Math.round(size / 0.035)), per = Math.max(5, Math.round(size / 0.025));
          const hgt = 0.006 + 0.014 * ripe;
          for (let r = 0; r < rows; r++)
            for (let k = 0; k < per; k++) {
              const px = x + fx + ((k + 0.5 + (hash(r, k) - 0.5) * 0.4) / per) * size, py = y + fy + ((r + 0.5) / rows) * size;
              place(this.sprout, px, py, hgt * 0.6, hgt, hgt * 0.6, hash(r, k + 50) * 3, 90 + 120 * ripe * ripe, 150 + 30 * ripe, 70 - 20 * ripe);
            }
        }
      }
      // Plantes nées des graines jetées autour du camp.
      if (o.zoom >= 60 && t.volunteer > 0.03)
        for (let k = 0; k < Math.round(t.volunteer * 40); k++) {
          const a = hash(t.id, 100 + k) * Math.PI * 2, dd = 0.08 + hash(t.id, 200 + k) * 0.16;
          place(this.sprout, x + Math.cos(a) * dd, y + Math.sin(a) * dd * 0.85, 0.005, 0.009, 0.005, k, 110, 158, 70);
        }
      const R = 0.024;
      place(this.pit, x, y, R, R, R, t.id);
      const k = 0.6 + 0.4 * Math.min(1, t.shelter);
      for (const [hx, hy] of hutSpots(t)) {
        const w = (t.village ? 0.085 : 0.075) * k * 1.15;
        const c: [number, number, number] = t.village ? [176, 150, 92] : [112, 84, 52];
        const v = 0.9 + 0.2 * hash(t.id * 13 + Math.round(hx * 1000), 1);
        if (t.city) {
          place(this.house, x + hx, y + hy, w, w, w, Math.atan2(-hx, -hy), 206 * v, 172 * v, 128 * v);
          continue;
        }
        place(this.hut, x + hx, y + hy, w, w * (t.village ? 1.05 : 0.98), w, Math.atan2(-hx, -hy), c[0] * v, c[1] * v, c[2] * v);
      }
      if (t.food > 0.05 && t.dries) place(this.rack, x + RACK[0], y + RACK[1], 0.05, 0.05, 0.05, 0.4);
      else if (t.food > 0.05) {
        const w = Math.min(0.05, 0.02 + 0.03 * (t.food / Math.max(1, t.population)));
        place(this.pile, x + PILE[0], y + PILE[1], w, w, w, 1);
      }
      if (t.grain > 0.05) {
        const n = Math.max(1, Math.min(6, Math.round((t.grain / Math.max(1, t.population)) * 6)));
        for (let b = 0; b < n; b++) place(this.basket, x + BASKETS[0] + (b % 3) * 0.021, y + BASKETS[1] + Math.floor(b / 3) * 0.02, 0.018, 0.018, 0.018, b);
      }
      if (t.wall > 0.02) for (const [wx, wy, a] of wallSpots(t.wall)) place(this.rampart, x + wx, y + wy, 0.056, 0.056, 0.056, -a);
      if (t.well) place(this.well, x + WELL[0], y + WELL[1], 0.034, 0.034, 0.034, 0.6);
      if (t.polity.laws.length) place(this.stele, x + STELE[0], y + STELE[1], STELE_HEIGHT, STELE_HEIGHT, STELE_HEIGHT, -0.35);
      if (t.granary > 0.02) place(t.granary < 0.7 ? this.frameWork : this.granary, x + GRANARY[0], y + GRANARY[1], 0.1, 0.1, 0.1, -0.5);
      if (t.hall > 0.02) {
        const w = t.hallKind === 'temple' ? 0.16 : 0.19;
        place(t.hall < 0.7 ? this.frameWork : t.hallKind === 'temple' ? this.temple : this.palace, x + HALL[0], y + HALL[1], w, w, w, -0.7);
      }
      // Les bêtes gardées paissent au sud-ouest du camp.
      for (let b = 0; b < Math.min(12, Math.round(t.herd)); b++) {
        const drift = Math.sin(time / 4000 + hash(t.id * 97 + b, 2) * 6) * 0.015;
        const bx = -0.2 + hash(t.id * 97 + b, 0) * 0.17 + drift, by = 0.2 + hash(t.id * 97 + b, 1) * 0.1;
        const grazing = Math.sin(time / 2600 + b * 1.7) > 0;
        place(grazing ? this.beastDown : this.beastUp, x + bx, y + by, 0.03, 0.03, 0.03, hash(t.id * 97 + b, 3) * 6.28, 214, 200, 176);
      }
      if (t.campFire > 0) {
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
    this.groundGlow.length = 0;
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
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    for (const [, d] of this.decals) d.mesh.geometry.dispose();
    for (const [, g] of this.glows) {
      g.mesh.geometry.dispose();
      g.mat.dispose();
    }
    this.decalMat.dispose();
  }
}

/** Une tache ronde qui s'estompe vers le bord (volute de fumée). */
function radialTexture(): THREE.Texture {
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
