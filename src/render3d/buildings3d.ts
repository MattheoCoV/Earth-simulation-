import * as THREE from 'three';
import { building, type Kind } from '../render/buildings';
import { BAYS, COVER, FIXED, FLOORS, Mat, MAT_COUNT, TEX, TEX_ONE, SNOW, TINT_COUNT, isTiled, textures, type Palette, Tint } from '../render/materials';
import type { Tradition } from '../society/culture';
import { isCity } from '../render/city-shapes';
import type { Face } from '../render/shape';
import { buildingTexture } from './relief';

/** Trop petits pour que leur ombre se voie : on ne la calcule pas. */
const SMALL = /^(tas|jarres|peaux|outils|armes|charrette|tonneaux|caisses|buches|linge|potager|lanterne|filets|passerelle|porteur|futs|massif|banc)/;
/** Les formes d'une ville renouvelée qui servent souvent ; les autres n'ont que quelques exemplaires. */
const HOUSES = { petite: 1, galerie: 1, jumelle: 1, equerre: 1, etagee: 1, palissade: 1 };

/** Teintes qui changent d'une tribu à l'autre (les autres, ouvertures et os, sont les mêmes partout). */
const TINTS = [Tint.Wall, Tint.Roof, Tint.Wood, Tint.Stone, Tint.Trim, Tint.Cloth];

/** Où voyage la part de fenêtres allumées. */
const LIT = TINTS.indexOf(Tint.Cloth);
/** Et la neige sur le toit. */
const WHITE = TINTS.indexOf(Tint.Roof);
/** Une couleur fixe, en lumière linéaire, pour le shader. */
const linear = (c: readonly number[]) => `vec3(${c.map((v) => ((v / 255) ** 2.2).toFixed(4)).join(', ')})`;

/** Une forme de bâtiment, et tous ses exemplaires à l'écran (un seul appel de dessin). */
class Buildings {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  /** Combien de points on dessine à chaque niveau de détail et le niveau du moment. */
  private readonly counts: number[];
  private level = 0;
  private readonly colors: THREE.InstancedBufferAttribute[];

  constructor(private readonly of: { tradition: Tradition; kind: Kind; tiled: boolean }, mat: THREE.Material, private readonly capacity: number, shadows: boolean, before?: Buildings) {
    const { geo, counts, shade } = geometry(of.tradition, of.kind, of.tiled);
    this.counts = counts;
    this.colors = TINTS.map((t) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(`iTint${t}`, a);
      return a;
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows && !SMALL.test(of.kind);
    this.mesh.receiveShadow = shadows;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Une ombre n'a pas besoin des barreaux ni des poteries : les murs et les toits suffisent.
    this.mesh.onBeforeShadow = () => geo.setDrawRange(0, Math.min(counts[this.level], shade));
    this.mesh.onAfterShadow = () => geo.setDrawRange(0, counts[this.level]);
    if (!before) return;
    this.level = before.level;
    // On reprend ceux qui sont déjà posés, dans une forme où il y a plus de place.
    (this.mesh.instanceMatrix.array as Float32Array).set(before.mesh.instanceMatrix.array as Float32Array);
    this.colors.forEach((a, k) => (a.array as Float32Array).set(before.colors[k].array as Float32Array));
    this.n = before.n;
  }
  get full(): boolean {
    return this.n >= this.capacity;
  }
  /** La même forme, avec trois fois plus de place. */
  larger(mat: THREE.Material, shadows: boolean): Buildings {
    return new Buildings(this.of, mat, this.capacity * 3, shadows, this);
  }
  /** Ce que la carte graphique a déjà : on ne lui renvoie une forme que si quelque chose y a bougé. */
  private readonly had: { at: THREE.Matrix4 | null; colors: Float32Array | null; light: number; lit: number; snow: number }[] = [];
  private moved = true;
  begin(): void {
    this.n = 0;
    this.level = LEAST.length - 1;
  }
  add(m: THREE.Matrix4, colors: Float32Array, light: number, lit: number, level: number, snow: number, fixed: boolean): void {
    this.level = Math.min(this.level, level);
    const had = (this.had[this.n] ??= { at: null, colors: null, light: 0, lit: 0, snow: 0 }), at = this.mesh.instanceMatrix.array, e = m.elements, from = this.n * 16;
    if (had.colors === colors && had.light === light && had.lit === lit && had.snow === snow) {
      if (fixed && had.at === m) return void this.n++;
      had.at = fixed ? m : null;
      let k = 0;
      while (k < 16 && at[from + k] === Math.fround(e[k])) k++;
      if (k === 16) return void this.n++;
    }
    (had.at = fixed ? m : null), (had.colors = colors), (had.light = light), (had.lit = lit), (had.snow = snow), (this.moved = true);
    this.mesh.setMatrixAt(this.n, m);
    this.colors.forEach((a, k) => a.setXYZW(this.n, colors[k * 4] * light, colors[k * 4 + 1] * light, colors[k * 4 + 2] * light, colors[k * 4 + 3]));
    // Avec la couleur des tissus voyage la lumière aux fenêtres (0 : pas l'électricité).
    this.colors[LIT].setW(this.n, lit);
    this.colors[WHITE].setW(this.n, snow);
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.mesh.geometry.setDrawRange(0, this.counts[this.level]);
    if (!this.n || !this.moved) return;
    this.moved = false;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const a of this.colors) a.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

/** Surface de la plus petite facette que l'on dessine, du plus près au plus loin : les barreaux et les poteries s'effacent avant les murs. */
const LEAST = [-1, 0.003, 0.006, 0.012, 0.022];
/** Le détail qui convient à une forme large de `px` pixels : une facette de moins de `least` pixels carrés ne se voit pas. */
export function levelFor(px: number, least: number): number {
  let level = 0;
  while (level + 1 < LEAST.length && LEAST[level + 1] * px * px <= least) level++;
  return level;
}
/** Pour une forme qui n'est pas de ville : tout, ou seulement ses murs et ses toits (ses facettes ne sont rangées qu'en deux paquets, voir geometry). */
export const plainFor = (px: number, least: number): number => (LEAST[LEAST.length - 1] * px * px <= least ? LEAST.length - 1 : 0);
const areaOf = (f: Face): number => {
  const [a, b, c] = f.v, d = f.v[3] ?? c, u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
  return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
};
/** Les facettes du bâtiment, en triangles. */
function geometry(tradition: Tradition, kind: Kind, tiled: boolean): { geo: THREE.BufferGeometry; counts: number[]; shade: number } {
  const pos: number[] = [], nrm: number[] = [], info: number[] = [], city = isCity(kind), shape = building(tradition, kind, tiled);
  // Des plus grandes facettes aux plus petites, pour s'arrêter en route : à chaque niveau de détail pour les formes d'une ville renouvelée,
  // pour les seules ombres pour les autres (le reste de leur ordre ne change pas).
  const least = LEAST[LEAST.length - 1], rank = (a: number) => (city ? a : a > least ? 1 : 0);
  const faces = shape.map((f) => ({ f, a: areaOf(f) })).sort((p, q) => rank(q.a) - rank(p.a));
  const points = (f: Face) => (f.v.length === 4 ? 6 : 3), counts = LEAST.map((least) => faces.reduce((m, { f, a }) => (a > least ? m + points(f) : m), 0));
  for (const { f } of faces)
    for (const tri of f.v.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]])
      for (const k of tri) {
        pos.push(...f.v[k]);
        nrm.push(...(f.n[k] ?? f.n[0]));
        // Place dans la texture, puis texture et teinte.
        // (Cent de plus : les formes d'une ville renouvelée, dont les pans à l'ombre gardent davantage de couleur.)
        info.push(f.uv[k][0], f.uv[k][1], f.mat, f.tint + (city ? 100 : 0));
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  // (Une forme toute en petites facettes, comme un gradin rond, garde son ombre entière.)
  const area = faces.reduce((m, { a }) => m + a, 0), kept = faces.reduce((m, { a }) => (a > least ? m + a : m), 0);
  return { geo: g, counts, shade: kept > 0.7 * area ? counts[counts.length - 1] : counts[0] };
}

/**
 * Tous les bâtiments de la vue en relief. Chaque tradition a ses formes ; chaque tribu, ses couleurs et son motif.
 * Les formes ne sont préparées que lorsqu'une tribu de cette tradition passe à l'écran.
 */
export class Buildings3D {
  readonly group = new THREE.Group();
  private readonly sets = new Map<string, Buildings>();
  private readonly mat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
  private readonly bump: THREE.DataArrayTexture | null;
  /** À quel point il fait nuit (0..1) : les fenêtres électriques s'allument. */
  readonly night = { value: 0 };
  private readonly tex: THREE.DataArrayTexture;
  private readonly packed = new WeakMap<Palette, Float32Array>();
  /** Le niveau de neige à cet endroit (voir snowLevel). */
  snowAt: (x: number, y: number) => number = () => 0;

  /** `relief` : les murs et les toits ont leur relief et leur rugosité (voir relief.ts). */
  constructor(private readonly shadows: boolean, relief = false) {
    this.tex = new THREE.DataArrayTexture(textures(), TEX, TEX, MAT_COUNT);
    this.tex.format = THREE.RGBAFormat;
    this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping;
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tex.generateMipmaps = true;
    this.tex.anisotropy = 4;
    this.tex.needsUpdate = true;
    this.bump = relief ? buildingTexture() : null;
    this.mat = relief ? new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 0, roughness: 0.85 }) : new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    this.mat.onBeforeCompile = (sh) => {
      sh.uniforms.tMat = { value: this.tex };
      sh.uniforms.uNight = this.night;
      sh.uniforms.tBump = { value: this.bump };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec4 aInfo;\n${TINTS.map((t) => `attribute vec4 iTint${t};`).join('\n')}\nvarying vec3 vTint, vTrim;\nvarying vec2 vTex;\nflat varying float vMat, vLit, vSeed, vShade;\nvarying float vFoot, vSnow;`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float slot = mod(aInfo.w, 100.0);
          vShade = aInfo.w > 99.0 ? 2.5 : 1.5;
          vTint = slot < 0.5 ? iTint0.rgb : slot < 1.5 ? iTint1.rgb : slot < 2.5 ? iTint2.rgb : slot < 3.5 ? iTint3.rgb : slot < 4.5 ? iTint4.rgb : slot < 5.5 ? iTint5.rgb : ${FIXED.map(([t, c], k) => (k === FIXED.length - 1 ? linear(c) : `slot < ${t}.5 ? ${linear(c)}`)).join(' : ')};
          bool glass = aInfo.z == ${Mat.Facade}.0 || aInfo.z == ${Mat.Curtain}.0;
          vTrim = glass ? ${linear(FIXED.find(([t]) => t === Tint.Glass)![1])} : iTint${Tint.Trim}.rgb;
          // Ce qui peut s'allumer : les vitres d'une façade, et les ouvertures sombres des maisons.
          vLit = glass ? iTint${Tint.Cloth}.w : slot > 5.5 && slot < 6.5 ? -iTint${Tint.Cloth}.w : 0.0;
          vSeed = fract(instanceMatrix[3].x * 91.7 + instanceMatrix[3].z * 57.3);
          vTex = aInfo.xy;
          // Le motif est celui de la tribu.
          vMat = aInfo.z >= ${Mat.Motif0}.0 ? ${Mat.Motif0}.0 + iTint${Tint.Wall}.w : aInfo.z;
          vFoot = position.y;
          vSnow = iTint${Tint.Roof}.w * smoothstep(0.22, 0.52, normalize(mat3(instanceMatrix) * normal).y);`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray tMat;\n' + (relief ? '#define USE_BUMP_STACK\nuniform sampler2DArray tBump;\n' : '') + 'varying vec3 vTint, vTrim;\nvarying vec2 vTex;\nflat varying float vMat, vLit, vSeed, vShade;\nvarying float vFoot, vSnow;\nuniform float uNight;')
        .replace(
          '#include <color_fragment>',
          `vec4 grain = texture(tMat, vec3(vTex, vMat));
          diffuseColor.rgb = mix(vTint, vTrim, grain.a) * pow(grain.rgb * ${(255 / TEX_ONE).toFixed(4)}, vec3(1.6));
          // Le pied des murs, sali et dans l'ombre.
          diffuseColor.rgb *= 0.6 + 0.28 * smoothstep(0.0, 0.22, vFoot);
          // La neige sur ce qui regarde le ciel ; mince, elle laisse voir les creux.
          if (vSnow > 0.01) {
            float patchy = vSnow < ${COVER[1] + 0.01} ? 0.9 * (fract(sin(dot(floor(vTex * vec2(9.0, 7.0)), vec2(12.99, 78.23))) * 43758.5) - 0.5) : 0.0;
            diffuseColor.rgb = mix(diffuseColor.rgb, ${linear(SNOW)}, clamp(vSnow * (0.55 + 0.6 * grain.r * ${(255 / TEX_ONE).toFixed(4)} + patchy), 0.0, 1.0));
          }`,
        )
        // La nuit, là où passe le courant : une fenêtre sur deux ou trois, jamais les mêmes.
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          if (uNight > 0.01 && vLit != 0.0) {
            vec2 pane = floor(vTex * vec2(${BAYS}.0, ${FLOORS}.0));
            float who = fract(sin(dot(pane, vec2(12.9898, 78.233)) + vSeed * 43.7) * 43758.5453);
            float on = vLit > 0.0 ? grain.a * step(who, vLit * 0.62) : step(fract(vSeed * 7.13), -vLit * 0.8);
            totalEmissiveRadiance += vec3(1.0, 0.66, 0.3) * on * uNight * 0.9;
          }`,
        )
        // Les pans de toit à l'ombre reçoivent un peu de la lumière renvoyée par le sol et les murs voisins.
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vShade;')
        // Le relief de la matière : vers où penche chaque tuile, chaque pierre, et si elle luit.
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec4 bump = texture(tBump, vec3(vTex, vMat));\nroughnessFactor = mix(bump.b, 0.6, min(1.0, vSnow * 1.2));')
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          #ifdef USE_BUMP_STACK
          {
            vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), across = cross(q1, normal), along = cross(normal, q0);
            vec2 s0 = dFdx(vTex), s1 = dFdy(vTex);
            vec3 t = across * s0.x + along * s1.x, b = across * s0.y + along * s1.y;
            float big = max(dot(t, t), dot(b, b)), unit = big > 0.0 ? faceDirection / sqrt(big) : 0.0;
            vec2 s = (bump.xy * 2.0 - 1.0) * (1.0 - 0.7 * vSnow);
            normal = normalize(normal + (t * s.x + b * s.y) * unit * 1.1);
          }
          #endif`,
        )
        // Signale les bâtiments aux styles 32 et 64 bits, qui éclairent leurs arêtes (voir makePixelPass).
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 0.0;');
    };
  }

  /** Couleurs de la tribu en lumière linéaire, prêtes pour la carte graphique (le motif voyage avec la couleur du mur). */
  private pack(p: Palette, motif: number): Float32Array {
    let a = this.packed.get(p);
    if (a) return a;
    a = new Float32Array(TINTS.length * 4);
    const c = new THREE.Color();
    TINTS.forEach((t, k) => {
      c.setRGB(p[t][0] / 255, p[t][1] / 255, p[t][2] / 255, THREE.SRGBColorSpace);
      a!.set([c.r, c.g, c.b, motif], k * 4);
    });
    this.packed.set(p, a);
    return a;
  }

  begin(): void {
    for (const b of this.sets.values()) b.begin();
  }
  /** `level` : le détail (voir levelFor) ; 0, tout. `fixed` : cette matrice n'est qu'à cette chose et ne change jamais. */
  add(tradition: Tradition, kind: Kind, m: THREE.Matrix4, palette: Palette, motif: number, light = 1, lit = 0, level = 0, fixed = false): void {
    const tiled = isTiled(palette), key = `${tradition}/${kind}${tiled ? '/tuiles' : ''}`;
    let b = this.sets.get(key);
    if (!b || b.full) {
      const next = b ? b.larger(this.mat, this.shadows) : new Buildings({ tradition, kind, tiled }, this.mat, isCity(kind) && !(kind in HOUSES) ? 12 : 48, this.shadows);
      if (b) this.group.remove(b.mesh), b.dispose();
      this.sets.set(key, (b = next));
      this.group.add(b.mesh);
    }
    b.add(m, this.pack(palette, motif), light, lit, level, COVER[this.snowAt(m.elements[12], m.elements[14])], fixed);
  }
  end(): void {
    for (const b of this.sets.values()) b.end();
  }
  dispose(): void {
    for (const b of this.sets.values()) b.dispose();
    this.mat.dispose();
    this.tex.dispose();
    this.bump?.dispose();
  }
}

// Une teinte ajoutée sans prévoir sa place dans le shader se verrait tout de suite.
if (TINT_COUNT !== TINTS.length + FIXED.length) throw new Error('teintes et shader des bâtiments désaccordés');
