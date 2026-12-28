import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ClimateView } from '../climate/climate';
import { BIOMES, Biome } from '../world/biomes';
import type { TribeView } from '../agents/people';
import type { Avenues } from '../render/avenues';
import type { Gardens } from '../render/pavement';
import { type Sapling, saplings } from '../render/groves';
import type { World } from '../world/world';
import { Heights, hash } from './heights';

type Shape = 'broadleaf' | 'conifer' | 'acacia' | 'bush' | 'rock' | 'grass' | 'shadow' | 'stump';
interface Flora {
  shape: Shape;
  /** Rayon de la couronne (cases), part du sol couverte, couleur du feuillage, hauteur par rapport au rayon. */
  r: number;
  cover: number;
  color: [number, number, number];
  tall: number;
  evergreen?: boolean;
}

/** Mêmes essences et mêmes densités que la carte 2D. */
const FLORA: Partial<Record<Biome, Flora>> = {
  [Biome.TemperateForest]: { shape: 'broadleaf', r: 0.038, cover: 0.78, color: [70, 112, 52], tall: 1 },
  [Biome.Rainforest]: { shape: 'broadleaf', r: 0.05, cover: 0.95, color: [36, 92, 40], tall: 1.25, evergreen: true },
  [Biome.TropicalForest]: { shape: 'broadleaf', r: 0.042, cover: 0.62, color: [92, 124, 52], tall: 0.95 },
  [Biome.Taiga]: { shape: 'conifer', r: 0.032, cover: 0.7, color: [48, 84, 60], tall: 1, evergreen: true },
  [Biome.Savanna]: { shape: 'acacia', r: 0.05, cover: 0.1, color: [112, 128, 60], tall: 1 },
  [Biome.Grassland]: { shape: 'broadleaf', r: 0.036, cover: 0.06, color: [84, 124, 56], tall: 1 },
  [Biome.Shrubland]: { shape: 'bush', r: 0.022, cover: 0.24, color: [108, 120, 70], tall: 1 },
  [Biome.Tundra]: { shape: 'bush', r: 0.016, cover: 0.14, color: [116, 118, 84], tall: 0.7 },
  [Biome.Desert]: { shape: 'bush', r: 0.014, cover: 0.015, color: [140, 136, 86], tall: 0.8 },
  [Biome.Mountain]: { shape: 'conifer', r: 0.028, cover: 0.08, color: [58, 88, 62], tall: 1, evergreen: true },
};
const ROCKS: Partial<Record<Biome, number>> = {
  [Biome.Mountain]: 18,
  [Biome.Tundra]: 8,
  [Biome.Shrubland]: 5,
  [Biome.Desert]: 5,
  [Biome.Taiga]: 4,
  [Biome.TemperateForest]: 3,
  [Biome.Savanna]: 2,
  [Biome.Grassland]: 2,
};

const SHAPES: Shape[] = ['broadleaf', 'conifer', 'acacia', 'bush', 'rock', 'grass', 'shadow', 'stump'];
const GRASS = 5, SHADOW = 6, STUMP = 7;
/** Herbe : densité (0..1) et couleur selon le milieu. */
const TURF: Partial<Record<Biome, [number, [number, number, number]]>> = {
  [Biome.Grassland]: [1, [132, 160, 84]],
  [Biome.Savanna]: [0.9, [176, 164, 92]],
  [Biome.TemperateForest]: [0.5, [84, 128, 60]],
  [Biome.TropicalForest]: [0.5, [100, 134, 60]],
  [Biome.Rainforest]: [0.35, [52, 110, 50]],
  [Biome.Shrubland]: [0.5, [152, 148, 96]],
  [Biome.Tundra]: [0.4, [150, 150, 118]],
  [Biome.Taiga]: [0.3, [80, 108, 72]],
  [Biome.Mountain]: [0.15, [128, 128, 100]],
  [Biome.Beach]: [0.06, [170, 170, 110]],
  [Biome.Desert]: [0.04, [170, 156, 100]],
};

/** Colore tous les sommets d'une forme ; `shade` assombrit le bas (ombre sous le feuillage) ; `leaf` : c'est du feuillage. */
function paint(g: THREE.BufferGeometry, r: number, gr: number, b: number, shade = 0, leaf = shade > 0): THREE.BufferGeometry {
  const g2 = g.index ? g.toNonIndexed() : g;
  const p = g2.getAttribute('position');
  g2.computeBoundingBox();
  const y0 = g2.boundingBox!.min.y, y1 = g2.boundingBox!.max.y;
  const c = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) {
    const t = y1 > y0 ? (p.getY(k) - y0) / (y1 - y0) : 1;
    const s = 1 - shade * (1 - t);
    c[k * 3] = r * s;
    c[k * 3 + 1] = gr * s;
    c[k * 3 + 2] = b * s;
  }
  g2.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g2.setAttribute('leaf', new THREE.BufferAttribute(new Float32Array(p.count).fill(leaf ? 1 : 0), 1));
  g2.deleteAttribute('uv');
  return g2;
}

/** Une boule cabossée (feuillage, buisson, rocher). */
function blob(seed: number, detail: number, bump: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position');
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
    // Même bosse pour les sommets confondus (sinon la boule s'ouvre).
    const s = 1 + (hash(Math.round(x * 50) * 131 + Math.round(y * 50) * 17 + Math.round(z * 50), seed) - 0.5) * bump;
    p.setXYZ(k, x * s, y * s, z * s);
  }
  // Normales arrondies (celles d'une sphère) : le feuillage paraît lisse même avec peu de facettes.
  const nrm = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) {
    const l = Math.hypot(p.getX(k), p.getY(k), p.getZ(k)) || 1;
    nrm.set([p.getX(k) / l, p.getY(k) / l, p.getZ(k) / l], k * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return g;
}

const TRUNK: [number, number, number] = [0.42, 0.32, 0.24];

/** Formes d'arbres de taille 1 (rayon de couronne = 1), pied à l'origine. Le feuillage est blanc : sa couleur vient de chaque arbre. */
function makeShape(shape: Shape, detail: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const sides = detail ? 7 : 5;
  if (shape === 'broadleaf') {
    parts.push(paint(new THREE.CylinderGeometry(0.11, 0.17, 1.5, sides).translate(0, 0.75, 0), ...TRUNK));
    parts.push(paint(blob(1, detail, 0.3).scale(0.95, 0.8, 0.95).translate(0, 2.05, 0), 1, 1, 1, 0.5));
    parts.push(paint(blob(2, 0, 0.3).scale(0.72, 0.6, 0.72).translate(0.55, 1.6, 0.25), 0.9, 0.92, 0.9, 0.45));
    parts.push(paint(blob(3, 0, 0.3).scale(0.68, 0.56, 0.68).translate(-0.5, 1.65, -0.35), 0.95, 0.96, 0.93, 0.45));
    parts.push(paint(blob(7, 0, 0.3).scale(0.6, 0.5, 0.6).translate(-0.15, 1.5, 0.55), 0.86, 0.9, 0.86, 0.45));
  } else if (shape === 'conifer') {
    parts.push(paint(new THREE.CylinderGeometry(0.08, 0.13, 1.0, sides).translate(0, 0.5, 0), ...TRUNK));
    for (let k = 0; k < 3; k++) parts.push(paint(new THREE.ConeGeometry(0.85 - k * 0.22, 1.5 - k * 0.2, sides + 2).translate(0, 1.2 + k * 0.85, 0), 1, 1, 1, 0.5));
  } else if (shape === 'acacia') {
    parts.push(paint(new THREE.CylinderGeometry(0.07, 0.11, 1.3, sides).translate(0, 0.65, 0), ...TRUNK));
    parts.push(paint(blob(4, detail, 0.3).scale(1.05, 0.3, 1.05).translate(0, 1.45, 0), 1, 1, 1, 0.5));
  } else if (shape === 'bush') {
    parts.push(paint(blob(5, detail, 0.45).scale(1, 0.7, 1).translate(0, 0.5, 0), 1, 1, 1, 0.5));
  } else if (shape === 'rock') {
    const r = blob(6, 0, 0.5).scale(1, 0.6, 1).translate(0, 0.3, 0);
    r.computeVertexNormals();
    parts.push(paint(r, 1, 1, 1, 0.3, false));
  } else if (shape === 'stump') {
    // L'écorce, puis la coupe claire.
    parts.push(paint(new THREE.CylinderGeometry(0.2, 0.27, 0.34, sides).translate(0, 0.17, 0), ...TRUNK));
    parts.push(paint(new THREE.CylinderGeometry(0.17, 0.17, 0.02, sides).translate(0, 0.35, 0), 0.5, 0.36, 0.22));
  } else if (shape === 'grass') {
    // Une touffe : quelques brins fins, éclairés comme le sol (normales vers le haut).
    const pos: number[] = [], nrm: number[] = [], col: number[] = [];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + hash(k, 21), d = 0.45 * hash(k, 22), lean = 0.5 * (hash(k, 23) - 0.3), hgt = 0.7 + 0.5 * hash(k, 24), w = 0.09;
      const bx = Math.cos(a) * d, bz = Math.sin(a) * d, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      const tx = bx + Math.cos(a) * lean, tz = bz + Math.sin(a) * lean;
      // Les deux faces du brin, toutes deux éclairées par le haut.
      pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, tx, hgt, tz, bx + px, 0, bz + pz, bx - px, 0, bz - pz, tx, hgt, tz);
      for (let v = 0; v < 6; v++) nrm.push(0, 1, 0);
      for (let v = 0; v < 2; v++) col.push(0.62, 0.62, 0.62, 0.62, 0.62, 0.62, 1.1, 1.1, 1.0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  } else {
    // Ombre au sol (mode léger, sans vraies ombres) : un disque sombre.
    // Décalé d'un quart vers l'est (soleil oblique), mais l'instance reste au pied de l'arbre.
    const g = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2).translate(0.25, 0, 0).toNonIndexed();
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return g;
  }
  const whole = mergeGeometries(parts);
  if (shape !== 'broadleaf') return whole;
  // Sa forme pour la seule ombre, plus simple, à la suite de la vraie : une forêt en jette des milliers, et rien ne s'y voit de ses branches (voir shadeOf).
  const crown = paint(blob(1, 0, 0.3).scale(1, 0.84, 1).translate(0, 2.05, 0), 1, 1, 1), skirt = paint(blob(2, 0, 0.3).scale(1, 0.62, 0.96).translate(0, 1.58, 0), 1, 1, 1);
  const n = whole.getAttribute('position').count, both = mergeGeometries([whole, crown, skirt]);
  both.setDrawRange(0, n);
  return both;
}
/** Ne dessine, dans l'ombre, que la forme simple d'un arbre quand il en a une. */
function shadeOf(m: THREE.InstancedMesh): void {
  const g = m.geometry, n = g.drawRange.count, all = g.getAttribute('position').count;
  if (n >= all) return;
  m.onBeforeShadow = () => g.setDrawRange(n, all - n);
  m.onAfterShadow = () => g.setDrawRange(0, n);
}

/** Repérage des chemins dégagés, sur une grille de 14 points par case. */
const ROAD_GRID = 14;
/** Hauteur sur largeur d'un arbre planté : aucun arbre des bois n'est aussi élancé, et le shader les reconnaît à cela (voir addSight). */
const SLIM = 1.5;
const roadCell = (x: number, y: number, W: number) => Math.floor(y * ROAD_GRID) * W * ROAD_GRID + (((Math.floor(x * ROAD_GRID) % (W * ROAD_GRID)) + W * ROAD_GRID) % (W * ROAD_GRID));

/**
 * Arbres, buissons et rochers en 3D autour de l'endroit regardé, quand on s'approche.
 * Placés au hasard mais toujours au même endroit (hasard tiré du numéro de la case) ; leur nombre
 * est plafonné selon la qualité choisie : s'il y en a trop à l'écran, on en plante moins par case.
 */
export class Flora3D {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly material: THREE.MeshLambertMaterial;
  /** Ligne de vue (caméra → endroit regardé, au sol) et largeur du couloir dégagé. */
  private readonly sight = { value: new THREE.Vector4() };
  private readonly sightR = { value: 0 };
  private readonly grassMat: THREE.MeshLambertMaterial;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private builtX = NaN;
  private builtY = NaN;
  private builtR = 0;
  private stale = true;
  private lastBuild = 0;
  private climate: ClimateView | null = null;
  private burnt: Uint8Array | undefined;
  /** Clairières (centres et rayons des camps), sans arbres. */
  private camps: [number, number, number][] = [];
  private readonly roadCells = new Set<number>();
  private readonly fieldCells = new Set<number>();
  private fieldKey = '';
  private campKey = '';
  private groveKey = '';
  /** `town` : planté le long d'une rue ou dans un jardin, donc plus petit, et rien ne l'en chasse. */
  private groves: (Sapling & { town?: boolean })[] = [];

  constructor(
    private readonly world: World,
    private readonly heights: Heights,
    /** Le point est-il dans l'eau douce (rivière, lac) ? */
    private readonly isWet: (x: number, y: number, margin: number) => boolean,
    private readonly budget: number,
    private readonly shadows: boolean,
    detail: number,
    private readonly grassBudget: number,
    /** Feuillage en touffes, au bord irrégulier (styles 32 et 64 bits). */
    leafy = false,
  ) {
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    // Feuillage moucheté (taches claires et sombres), pour ne pas ressembler à du plastique.
    this.material.onBeforeCompile = (shader) => {
      this.addSight(shader);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float leaf;\nvarying vec3 vLeaf;\nvarying float vLeafy;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = (instanceMatrix * vec4(transformed, 1.0)).xyz;\nvLeafy = leaf;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vLeaf;
          varying float vLeafy;
          float leafHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float leafNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(leafHash(i), leafHash(i + vec3(1, 0, 0)), f.x), mix(leafHash(i + vec3(0, 1, 0)), leafHash(i + vec3(1, 1, 0)), f.x), f.y),
                       mix(mix(leafHash(i + vec3(0, 0, 1)), leafHash(i + vec3(1, 0, 1)), f.x), mix(leafHash(i + vec3(0, 1, 1)), leafHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`,
        )
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.62 + 0.5 * leafNoise(vLeaf * 110.0) + 0.3 * leafNoise(vLeaf * 37.0);\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.72) * 0.9;');
      if (leafy)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (vLeafy > 0.5) {
            // Des touffes de feuilles : le relief du feuillage penche la lumière, et le bord de la couronne est découpé.
            vec3 q = vLeaf * 120.0;
            float n0 = leafNoise(q), fine = leafNoise(vLeaf * 330.0);
            vec3 bump = vec3(leafNoise(q + vec3(0.4, 0.0, 0.0)), leafNoise(q + vec3(0.0, 0.4, 0.0)), leafNoise(q + vec3(0.0, 0.0, 0.4))) - n0;
            float rim = isOrthographic ? normal.z : dot(normal, normalize(vViewPosition));
            if (rim < 0.4 * fine + 0.14 * n0) discard;
            normal = normalize(normal - 1.5 * mat3(viewMatrix) * bump);
            diffuseColor.rgb *= 0.86 + 0.22 * n0 + 0.3 * (fine - 0.5);
          }`,
        );
    };
    this.grassMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.shadowMat = new THREE.MeshBasicMaterial({ color: 0x0a1206, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // L'ombre d'un arbre effacé s'efface avec lui.
    this.shadowMat.onBeforeCompile = (shader) => this.addSight(shader);
    for (const s of SHAPES) {
      const cap = s === 'grass' ? grassBudget : s === 'shadow' ? (shadows ? 1 : budget) : budget;
      const m = new THREE.InstancedMesh(makeShape(s, detail), s === 'grass' ? this.grassMat : s === 'shadow' ? this.shadowMat : this.material, cap);
      m.count = 0;
      m.castShadow = shadows && s !== 'grass' && s !== 'shadow';
      if (m.castShadow) shadeOf(m);
      m.receiveShadow = shadows && s !== 'shadow';
      if (s === 'shadow') m.renderOrder = 2;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.push(m);
      this.group.add(m);
    }
  }

  setClimate(c: ClimateView, burnt?: Uint8Array): void {
    this.climate = c;
    this.burnt = burnt;
    this.stale = true;
  }

  /** Des arbres sont tombés, ou ont repoussé. */
  setWood(): void {
    this.stale = true;
  }

  /** Les chemins restent dégagés : ni arbre ni herbe haute sur leurs points (en cases). */
  /** Les jeunes arbres plantés par les villages. */
  setGroves(tribes: TribeView[], streets: { t: TribeView; plan: Avenues }[], green: { t: TribeView; g: Gardens }[]): void {
    const key = streets.map((s) => s.plan.serial).join() + '/' + green.map(({ t, g }) => `${g.key}@${t.campX.toFixed(2)},${t.campY.toFixed(2)}`).join() + tribes.map((t) => (t.population && t.grove ? `${t.grove.x.toFixed(2)},${t.grove.y.toFixed(2)},${t.grove.n >> 2}` : '')).join('|');
    if (key === this.groveKey) return;
    this.groveKey = key;
    // Et ceux des trottoirs, taillés tous à peu près pareils.
    this.groves = saplings(tribes).concat(streets.flatMap(({ t, plan }) => plan.trees.map(([x, y], k) => ({ x: t.campX + x, y: t.campY + y, size: 0.75 + 0.35 * hash(plan.serial, k), seed: k, town: true }))), green.flatMap(({ t, g }) => g.trees.map(([x, y, size], k) => ({ x: t.campX + x, y: t.campY + y, size: 0.62 * size, seed: k + 7, town: true }))));
    this.stale = true;
  }

  setRoads(points: [number, number][]): void {
    this.roadCells.clear();
    for (const [x, y] of points) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) this.roadCells.add(roadCell(x + dx / ROAD_GRID, y + dy / ROAD_GRID, this.world.width));
    this.stale = true;
  }

  /** Les champs et leurs sentiers sont défrichés. */
  setFields(key: string, points: () => [number, number][]): void {
    if (key === this.fieldKey) return;
    this.fieldKey = key;
    this.fieldCells.clear();
    for (const [x, y] of points()) this.fieldCells.add(roadCell(x, y, this.world.width));
    this.stale = true;
  }

  setCamps(camps: [number, number, number][]): void {
    const key = camps.map((c) => `${c[0].toFixed(1)},${c[1].toFixed(1)},${c[2].toFixed(1)}`).join('|');
    if (key === this.campKey) return;
    this.campKey = key;
    this.camps = camps;
    this.stale = true;
  }

  /** Un champ de bataille (voir rts/field.ts) : l'herbe et les pierres restent, les arbres ne poussent que dans les bosquets (x, y, rayon). */
  setMeadow(meadow: [number, number, number] | null, woods: { x: number; y: number; r: number }[]): void {
    this.meadow = meadow;
    this.woods = woods;
    this.stale = true;
  }
  private meadow: [number, number, number] | null = null;
  private woods: { x: number; y: number; r: number }[] = [];

  /** Ajoute au shader l'effacement des arbres qui cachent l'endroit regardé. */
  private addSight(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.uniforms.uSight = this.sight;
    shader.uniforms.uSightR = this.sightR;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRoot;\nvarying float vSlim;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoot = instanceMatrix[3].xz;\nvSlim = length(instanceMatrix[1].xyz) / length(instanceMatrix[0].xyz);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRoot;\nvarying float vSlim;\nuniform vec4 uSight;\nuniform float uSightR;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        {
          // Les arbres entre la caméra et l'endroit regardé s'effacent, pour qu'on voie toujours ce qu'on regarde.
          vec2 ct = uSight.zw - uSight.xy;
          float t = dot(vRoot - uSight.xy, ct) / max(1e-6, dot(ct, ct));
          float side = length(vRoot - uSight.xy - ct * clamp(t, 0.0, 1.0));
          float hide = (1.0 - smoothstep(uSightR * 0.6, uSightR, side)) * (1.0 - smoothstep(0.75, 0.9, t)) * (1.0 - step(1.46, vSlim)); // (Les arbres plantés en ville, plus élancés que ceux des bois, restent.)
          // Chaque arbre a son seuil : sur les bords du couloir, il est entier ou absent (le pointillé ne sert qu'au passage).
          float seuil = fract(sin(dot(floor(vRoot * 64.0), vec2(12.9898, 78.233))) * 43758.5453);
          float fondu = clamp((hide * 1.2 - seuil) * 6.0, 0.0, 1.0);
          float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (ign < fondu) discard;
        }`,
      );
  }

  /** Dégage la vue entre la caméra (camX, camZ) et l'endroit regardé, sur une bande de `radius` cases de chaque côté. */
  setSight(camX: number, camZ: number, cx: number, cy: number, radius: number): void {
    this.sight.value.set(camX, camZ, cx, cy);
    this.sightR.value = radius;
  }

  /** À chaque image : replante si on a bougé, zoomé, ou si la saison a changé. */
  update(cx: number, cy: number, dist: number, now: number): void {
    const SHOW = 34;
    if (dist > SHOW) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    const radius = this.radiusFor(cx, cy, dist);
    const moved = Math.hypot(cx - this.builtX, cy - this.builtY);
    const grassR = dist < 4 ? Math.min(1.2, dist * 0.9) : 0;
    const must = !(moved < Math.min(radius * 0.15, grassR > 0 ? grassR * 0.3 : 99)) || Math.abs(radius - this.builtR) > this.builtR * 0.2;
    if (!must && !(this.stale && now - this.lastBuild > 1500)) return;
    this.lastBuild = now;
    this.stale = false;
    this.builtX = cx;
    this.builtY = cy;
    this.builtR = radius;
    this.build(cx, cy, radius, 1 - Math.max(0, Math.min(1, (dist - SHOW * 0.6) / (SHOW * 0.4))), grassR);
  }

  /** Combien d'arbres voudrait-on dans une case ? */
  private want(i: number, f: Flora, wood = this.world.wood): number {
    const { world } = this;
    const jitter = wood[i] / 255 / Math.max(0.02, BIOMES[world.biome[i] as Biome].wood);
    const cover = Math.min(1, f.cover * jitter * (0.8 + 0.4 * world.moisture[i]));
    return (cover * 0.62) / (Math.PI * f.r * f.r);
  }

  private wanted(cx: number, cy: number, radius: number): number {
    const { world } = this;
    const { width: W, height: H } = world;
    let total = 0;
    for (let ty = Math.max(0, Math.floor(cy - radius)); ty <= Math.min(H - 1, Math.ceil(cy + radius)); ty++)
      for (let tx = Math.floor(cx - radius); tx <= Math.ceil(cx + radius); tx++) {
        const i = ty * W + (((tx % W) + W) % W);
        const f = world.elevation[i] >= 0 ? FLORA[world.biome[i] as Biome] : undefined;
        if (f) total += this.want(i, f);
      }
    return total * 0.75;
  }

  /** Rayon planté : aussi loin que la vue porte, mais pas au point de devoir trop éclaircir la forêt. */
  private radiusFor(cx: number, cy: number, dist: number): number {
    let radius = Math.max(2, Math.min(11, dist * 3.2));
    const thin = (this.budget * 0.8) / Math.max(1, this.wanted(cx, cy, radius));
    if (thin < 0.6) radius = Math.max(Math.min(radius, Math.max(2, dist * 1.7)), radius * Math.sqrt(thin / 0.6));
    return Math.round(radius * 4) / 4;
  }

  private build(cx: number, cy: number, radius: number, fade: number, grassR: number): void {
    const { world, heights, climate, burnt } = this;
    const { width: W, height: H } = world;
    const x0 = Math.floor(cx - radius), x1 = Math.ceil(cx + radius);
    const y0 = Math.max(0, Math.floor(cy - radius)), y1 = Math.min(H - 1, Math.ceil(cy + radius));
    // S'il y a trop d'arbres à montrer, on éclaircit partout pareil.
    const want = (i: number, f: Flora) => this.want(i, f);
    const thin = Math.min(1, (this.budget * 0.8) / Math.max(1, this.wanted(cx, cy, radius)));
    // Trop d'arbres à montrer (vue large) : ils rentrent dans le sol, et c'est le terrain qui dessine la forêt.
    const t = Math.max(0, Math.min(1, (thin - 0.2) / 0.2));
    fade *= t * t * (3 - 2 * t);
    const counts = SHAPES.map(() => 0);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    const put = (shape: number, x: number, y: number, size: number, tall: number, r: number, g: number, b: number, seed: number, planted = false) => {
      if (counts[shape] >= (shape === GRASS ? this.grassBudget : this.budget)) return;
      // Plus petits vers le bord de la zone plantée, pour ne pas apparaître d'un coup.
      const d = Math.hypot(x - cx, y - cy) / (shape === GRASS ? grassR : radius);
      if (d >= 1) return;
      const edge = Math.min(1, (1 - d) * 4) * fade;
      const h = heights.at(x, y);
      if (h < 0.035) return;
      if (shape !== GRASS && this.isWet(x, y, size * (shape === 4 ? 0.3 : 0.6))) return;
      if (shape === GRASS && this.isWet(x, y, 0)) return;
      // (Un arbre planté l'est au bord d'une rue ou dans un jardin : il n'a pas à s'en écarter.)
      if (!planted && this.roadCells.size + this.fieldCells.size) {
        const cell = roadCell(x, y, W);
        if (this.roadCells.has(cell) || this.fieldCells.has(cell)) return;
      }
      if (!planted) for (const c of this.camps) {
        let dx = Math.abs(c[0] - x);
        if (dx > W / 2) dx = W - dx;
        if (dx < c[2] && Math.hypot(dx, c[1] - y) < c[2]) return;
      }
      const mead = this.meadow;
      if (mead && !planted && shape !== GRASS && shape !== 4 && Math.hypot(mead[0] - x, mead[1] - y) < mead[2]) return;
      const s = size * edge;
      pos.set(x, h - s * 0.05, y);
      q.setFromAxisAngle(up, seed * 6.283);
      scl.set(s, s * tall, s);
      m4.compose(pos, q, scl);
      const mesh = this.meshes[shape];
      mesh.setMatrixAt(counts[shape], m4);
      mesh.setColorAt(counts[shape], col.setRGB(Math.min(1, r / 255), Math.min(1, g / 255), Math.min(1, b / 255), THREE.SRGBColorSpace));
      counts[shape]++;
      // Sans vraies ombres : un disque sombre sous chaque arbre, couché sur la pente.
      if (!this.shadows && shape < 4 && counts[SHADOW] < this.budget) {
        const e = 0.02;
        nrm.set(heights.at(x - e, y) - heights.at(x + e, y), 2 * e, heights.at(x, y - e) - heights.at(x, y + e)).normalize();
        q.setFromUnitVectors(up, nrm);
        const sr = s * (shape === 3 ? 1.1 : 1.25);
        pos.set(x, heights.at(x, y) + 0.0012, y);
        scl.set(sr, sr, sr);
        m4.compose(pos, q, scl);
        this.meshes[SHADOW].setMatrixAt(counts[SHADOW]++, m4);
      }
    };
    const nrm = new THREE.Vector3();
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        const i = ty * W + (((tx % W) + W) % W);
        if (world.elevation[i] < 0) continue;
        const biome = world.biome[i] as Biome;
        const snow = climate ? climate.snow[i] / 255 : 0;
        const ash = burnt ? burnt[i] / 255 : 0;
        const f = FLORA[biome];
        if (f) {
          const n = want(i, f) * thin;
          const count = Math.floor(n + hash(i, 11));
          // Feuillage jauni ou tombé quand la végétation souffre (froid, sécheresse) ; noirci après un incendie.
          const lush = world.plants[i] / 255, p = climate ? climate.plants[i] / 255 : lush;
          const dry = f.evergreen ? 0 : lush > 0.15 && p < 0.55 ? Math.min(1, (0.55 - p) * 2.4) : 0;
          for (let k = 0; k < count; k++) {
            const hx = hash(i, 100 + k * 3), hy = hash(i, 101 + k * 3), hv = hash(i, 102 + k * 3);
            const size = f.r * (0.7 + 0.6 * hv) * (1 - 0.35 * ash);
            const lum = 1.05 + 0.3 * hv;
            let r = f.color[0] * lum * (0.9 + 0.3 * hx), g = f.color[1] * lum * (0.92 + 0.16 * hy), b = f.color[2] * lum * (0.85 + 0.2 * hv);
            const dk = dry * (0.6 + 0.4 * hy);
            r += (158 - r) * dk;
            g += (118 - g) * dk;
            b += (58 - b) * dk;
            const sk = Math.min(1, snow * 1.2) * (0.55 + 0.3 * hx);
            r += (236 - r) * sk;
            g += (240 - g) * sk;
            b += (245 - b) * sk;
            const ak = Math.min(1, ash * 1.3);
            r += (40 - r) * ak;
            g += (34 - g) * ak;
            b += (30 - b) * ak;
            put(SHAPES.indexOf(f.shape), tx + hx, ty + hy, size, f.tall * (0.85 + 0.3 * hy), r, g, b, hv);
          }
        }
        // Les souches de ceux que l'on a coupés.
        if (f && world.forest && world.wood[i] < world.forest[i] && f.shape !== 'bush') {
          const from = Math.floor(want(i, f) * thin + hash(i, 11)), to = Math.floor(this.want(i, f, world.forest) * thin + hash(i, 11));
          for (let k = from; k < to; k++) {
            if (hash(i, 7001 + k) > 0.45) continue;
            const hv = hash(i, 102 + k * 3);
            put(STUMP, tx + hash(i, 100 + k * 3), ty + hash(i, 101 + k * 3), f.r * (0.65 + 0.4 * hv), 1, 210, 190, 170, hv);
          }
        }
        // Touffes d'herbe, tout près seulement.
        const turf = grassR > 0 ? TURF[biome] : undefined;
        if (turf && tx + 1 > cx - grassR && tx < cx + grassR && ty + 1 > cy - grassR && ty < cy + grassR) {
          const lush = world.plants[i] / 255, p = climate ? climate.plants[i] / 255 : lush;
          const dry = lush > 0.15 && p < 0.55 ? Math.min(1, (0.55 - p) * 2.4) : 0;
          // La touffe d'herbe est placée cellule par cellule (16 × 16 par case), pour ne parcourir que celles qui sont proches.
          const perTile = (this.grassBudget / (Math.PI * grassR * grassR)) * 1.15 * turf[0] * (1 - 0.8 * Math.min(1, snow * 1.5)) * (1 - Math.min(1, ash));
          const G = 16, perCell = perTile / (G * G);
          const gx0 = Math.max(0, Math.floor((cx - grassR - tx) * G)), gx1 = Math.min(G - 1, Math.floor((cx + grassR - tx) * G));
          const gy0 = Math.max(0, Math.floor((cy - grassR - ty) * G)), gy1 = Math.min(G - 1, Math.floor((cy + grassR - ty) * G));
          for (let gy = gy0; gy <= gy1; gy++)
            for (let gx = gx0; gx <= gx1; gx++) {
              const cid = i * 256 + gy * G + gx;
              const n = Math.floor(perCell + hash(cid, 1));
              for (let k = 0; k < n; k++) {
                const hx = hash(cid, 900 + k * 3), hy = hash(cid, 901 + k * 3), hv = hash(cid, 902 + k * 3);
                let r = turf[1][0] * (0.85 + 0.3 * hv), g = turf[1][1] * (0.88 + 0.24 * hx), b = turf[1][2] * (0.85 + 0.3 * hy);
                r += (176 - r) * dry * 0.8;
                g += (150 - g) * dry * 0.8;
                b += (84 - b) * dry * 0.8;
                put(GRASS, tx + (gx + hx) / G, ty + (gy + hy) / G, 0.007 + 0.008 * hv, 0.8 + 0.8 * hy, r, g, b, hv);
              }
            }
        }
        const rocks = (ROCKS[biome] ?? 0) * (world.stone[i] / 255) * Math.min(1, thin * 2);
        const rn = Math.floor(rocks + hash(i, 12));
        for (let k = 0; k < rn; k++) {
          const hx = hash(i, 500 + k * 3), hy = hash(i, 501 + k * 3), hv = hash(i, 502 + k * 3);
          const shade = 96 + 50 * hv + 110 * Math.min(1, snow) * 0.6;
          put(4, tx + hx, ty + hy, 0.008 + 0.022 * hv * hv, 0.7 + 0.6 * hx, shade, shade * 0.95, shade * 0.9, hv);
        }
      }
    if (radius < 40)
      for (const s of this.groves) {
        const x = s.x - Math.round((s.x - cx) / W) * W;
        if (Math.abs(x - cx) > radius || Math.abs(s.y - cy) > radius) continue;
        put(0, x, s.y, (s.town ? 0.026 : 0.03) * s.size + 0.008, s.town ? SLIM : 1.4, 96 + 30 * hash(s.seed, 4), 146 + 30 * hash(s.seed, 3), 66, hash(s.seed, 5), s.town);
      }
    for (const w of this.woods) {
      if (Math.hypot(w.x - cx, w.y - cy) > radius + w.r) continue;
      const i = Math.floor(w.y) * W + (((Math.floor(w.x) % W) + W) % W), kind = FLORA[world.biome[i] as Biome], f = kind && kind.shape !== 'bush' ? kind : FLORA[Biome.TemperateForest]!;
      const n = Math.round((w.r * w.r) / (f.r * f.r * 0.75)), id = Math.round(w.x * 997 + w.y * 7919);
      for (let k = 0; k < n; k++) {
        // En tournesol : serrés, sans rangs, et jamais l'un dans l'autre.
        const a = k * 2.39996, d = w.r * Math.sqrt((k + 0.5) / n), hx = hash(id, k * 3), hy = hash(id, k * 3 + 1), hv = hash(id, k * 3 + 2), lum = 0.95 + 0.3 * hv;
        put(SHAPES.indexOf(f.shape), w.x + Math.cos(a) * d + (hx - 0.5) * f.r * 0.6, w.y + Math.sin(a) * d + (hy - 0.5) * f.r * 0.6, f.r * (0.75 + 0.5 * hv), f.tall * (0.85 + 0.3 * hy), f.color[0] * lum * (0.9 + 0.3 * hx), f.color[1] * lum * (0.92 + 0.16 * hy), f.color[2] * lum, hv, true);
      }
    }
    this.meshes.forEach((m, k) => {
      m.count = counts[k];
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.dispose();
    }
    this.material.dispose();
    this.grassMat.dispose();
    this.shadowMat.dispose();
  }
}
