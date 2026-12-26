import * as THREE from 'three';
import { building, type Kind } from '../render/buildings';
import { BAYS, FIXED, FLOORS, Mat, MAT_COUNT, TEX, TEX_ONE, TINT_COUNT, isTiled, textures, type Palette, Tint } from '../render/materials';
import type { Tradition } from '../society/culture';

/** Teintes qui changent d'une tribu à l'autre (les autres, ouvertures et os, sont les mêmes partout). */
const TINTS = [Tint.Wall, Tint.Roof, Tint.Wood, Tint.Stone, Tint.Trim, Tint.Cloth];

/** Où voyage la part de fenêtres allumées. */
const LIT = TINTS.indexOf(Tint.Cloth);
/** Une couleur fixe, en lumière linéaire, pour le shader. */
const linear = (c: readonly number[]) => `vec3(${c.map((v) => ((v / 255) ** 2.2).toFixed(4)).join(', ')})`;

/** Une forme de bâtiment, et tous ses exemplaires à l'écran (un seul appel de dessin). */
class Buildings {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly colors: THREE.InstancedBufferAttribute[];

  constructor(tradition: Tradition, kind: Kind, tiled: boolean, mat: THREE.Material, private readonly capacity: number, shadows: boolean, before?: Buildings) {
    const geo = geometry(tradition, kind, tiled);
    this.colors = TINTS.map((t) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(`iTint${t}`, a);
      return a;
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = shadows;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (!before) return;
    // On reprend ceux qui sont déjà posés, dans une forme où il y a plus de place.
    (this.mesh.instanceMatrix.array as Float32Array).set(before.mesh.instanceMatrix.array as Float32Array);
    this.colors.forEach((a, k) => (a.array as Float32Array).set(before.colors[k].array as Float32Array));
    this.n = before.n;
  }
  get full(): boolean {
    return this.n >= this.capacity;
  }
  /** La même forme, avec trois fois plus de place. */
  larger(tradition: Tradition, kind: Kind, tiled: boolean, mat: THREE.Material, shadows: boolean): Buildings {
    return new Buildings(tradition, kind, tiled, mat, this.capacity * 3, shadows, this);
  }
  begin(): void {
    this.n = 0;
  }
  add(m: THREE.Matrix4, colors: Float32Array, light: number, lit: number): void {
    this.mesh.setMatrixAt(this.n, m);
    this.colors.forEach((a, k) => a.setXYZW(this.n, colors[k * 4] * light, colors[k * 4 + 1] * light, colors[k * 4 + 2] * light, colors[k * 4 + 3]));
    // Avec la couleur des tissus voyage la lumière aux fenêtres (0 : pas l'électricité).
    this.colors[LIT].setW(this.n, lit);
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const a of this.colors) a.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

/** Les facettes du bâtiment, en triangles. */
function geometry(tradition: Tradition, kind: Kind, tiled: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], info: number[] = [];
  for (const f of building(tradition, kind, tiled))
    for (const tri of f.v.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]])
      for (const k of tri) {
        pos.push(...f.v[k]);
        nrm.push(...(f.n[k] ?? f.n[0]));
        // Place dans la texture, puis texture et teinte.
        info.push(f.uv[k][0], f.uv[k][1], f.mat, f.tint);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  return g;
}

/**
 * Tous les bâtiments de la vue en relief. Chaque tradition a ses formes ; chaque tribu, ses couleurs et son motif.
 * Les formes ne sont préparées que lorsqu'une tribu de cette tradition passe à l'écran.
 */
export class Buildings3D {
  readonly group = new THREE.Group();
  private readonly sets = new Map<string, Buildings>();
  private readonly mat: THREE.MeshLambertMaterial;
  /** À quel point il fait nuit (0..1) : les fenêtres électriques s'allument. */
  readonly night = { value: 0 };
  private readonly tex: THREE.DataArrayTexture;
  private readonly packed = new Map<Palette, Float32Array>();

  constructor(private readonly shadows: boolean) {
    this.tex = new THREE.DataArrayTexture(textures(), TEX, TEX, MAT_COUNT);
    this.tex.format = THREE.RGBAFormat;
    this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping;
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tex.generateMipmaps = true;
    this.tex.anisotropy = 4;
    this.tex.needsUpdate = true;
    this.mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    this.mat.onBeforeCompile = (sh) => {
      sh.uniforms.tMat = { value: this.tex };
      sh.uniforms.uNight = this.night;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec4 aInfo;\n${TINTS.map((t) => `attribute vec4 iTint${t};`).join('\n')}\nvarying vec3 vTint, vTrim;\nvarying vec2 vTex;\nflat varying float vMat, vLit, vSeed;\nvarying float vFoot;`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float slot = aInfo.w;
          vTint = slot < 0.5 ? iTint0.rgb : slot < 1.5 ? iTint1.rgb : slot < 2.5 ? iTint2.rgb : slot < 3.5 ? iTint3.rgb : slot < 4.5 ? iTint4.rgb : slot < 5.5 ? iTint5.rgb : ${FIXED.map(([t, c], k) => (k === FIXED.length - 1 ? linear(c) : `slot < ${t}.5 ? ${linear(c)}`)).join(' : ')};
          bool glass = aInfo.z == ${Mat.Facade}.0 || aInfo.z == ${Mat.Curtain}.0;
          vTrim = glass ? ${linear(FIXED.find(([t]) => t === Tint.Glass)![1])} : iTint${Tint.Trim}.rgb;
          // Ce qui peut s'allumer : les vitres d'une façade, et les ouvertures sombres des maisons.
          vLit = glass ? iTint${Tint.Cloth}.w : slot > 5.5 && slot < 6.5 ? -iTint${Tint.Cloth}.w : 0.0;
          vSeed = fract(instanceMatrix[3].x * 91.7 + instanceMatrix[3].z * 57.3);
          vTex = aInfo.xy;
          // Le motif est celui de la tribu.
          vMat = aInfo.z >= ${Mat.Motif0}.0 ? ${Mat.Motif0}.0 + iTint${Tint.Wall}.w : aInfo.z;
          vFoot = position.y;`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray tMat;\nvarying vec3 vTint, vTrim;\nvarying vec2 vTex;\nflat varying float vMat, vLit, vSeed;\nvarying float vFoot;\nuniform float uNight;')
        .replace(
          '#include <color_fragment>',
          `vec4 grain = texture(tMat, vec3(vTex, vMat));
          diffuseColor.rgb = mix(vTint, vTrim, grain.a) * pow(grain.rgb * ${(255 / TEX_ONE).toFixed(4)}, vec3(1.6));
          // Le pied des murs, sali et dans l'ombre.
          diffuseColor.rgb *= 0.6 + 0.28 * smoothstep(0.0, 0.22, vFoot);`,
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
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1.5;')
        // Signale les bâtiments aux styles 32 et 64 bits, qui éclairent leurs arêtes (voir makePixelPass).
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 0.0;');
    };
  }

  /** Couleurs de la tribu en lumière linéaire, prêtes pour la carte graphique (le motif voyage avec la couleur du mur). */
  private pack(p: Palette, motif: number): Float32Array {
    let a = this.packed.get(p);
    if (a) return a;
    if (this.packed.size > 200) this.packed.clear();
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
  add(tradition: Tradition, kind: Kind, m: THREE.Matrix4, palette: Palette, motif: number, light = 1, lit = 0): void {
    const tiled = isTiled(palette), key = `${tradition}/${kind}${tiled ? '/tuiles' : ''}`;
    let b = this.sets.get(key);
    if (!b || b.full) {
      const next = b ? b.larger(tradition, kind, tiled, this.mat, this.shadows) : new Buildings(tradition, kind, tiled, this.mat, 48, this.shadows);
      if (b) this.group.remove(b.mesh), b.dispose();
      this.sets.set(key, (b = next));
      this.group.add(b.mesh);
    }
    b.add(m, this.pack(palette, motif), light, lit);
  }
  end(): void {
    for (const b of this.sets.values()) b.end();
  }
  dispose(): void {
    for (const b of this.sets.values()) b.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
}

// Une teinte ajoutée sans prévoir sa place dans le shader se verrait tout de suite.
if (TINT_COUNT !== TINTS.length + FIXED.length) throw new Error('teintes et shader des bâtiments désaccordés');
