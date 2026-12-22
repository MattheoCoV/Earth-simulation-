import * as THREE from 'three';
import type { ClimateView } from '../climate/climate';
import { BIOMES, Biome } from '../world/biomes';
import type { World } from '../world/world';
import { LAKE_MIN, RIVER_MIN, computeRivers } from '../render/rivers';
import { Heights, hash } from './heights';

/**
 * Valeurs partagées par tous les matériaux qui montrent le jour et la nuit sur la planète
 * (terrain, mer, nuages) : où en est le soleil, et à quel point on montre la nuit.
 */
export const dayUniforms = {
  uSize: { value: new THREE.Vector2(512, 256) },
  /** Heure au bord ouest de la carte, en fraction de jour. */
  uHour: { value: 0 },
  uSinDec: { value: 0 },
  uCosDec: { value: 1 },
  /** Lumière déjà donnée par les lampes de la scène (réglées sur l'endroit regardé). */
  uGlobalDay: { value: 1 },
  /** 1 : on montre le jour et la nuit ; 0 : plein jour partout (vitesses rapides). */
  uShowNight: { value: 1 },
  uTime: { value: 0 },
  uSky: { value: new THREE.Color(0x9fc4e8) },
};

/** Lumière qui reste au cœur de la nuit (clair de lune). */
export const NIGHT_FLOOR = 0.1;

const DAY_GLSL = /* glsl */ `
uniform vec2 uSize;
uniform float uHour, uSinDec, uCosDec, uGlobalDay, uShowNight, uTime;
uniform vec3 uSky;
float dayAt(vec2 xz) {
  float lat = (0.5 - xz.y / uSize.y) * 3.14159265;
  float ha = (uHour + xz.x / uSize.x - 0.5) * 6.2831853;
  float sunH = sin(lat) * uSinDec + cos(lat) * uCosDec * cos(ha);
  return mix(${NIGHT_FLOOR.toFixed(3)}, 1.0, smoothstep(-0.12, 0.2, sunH));
}
vec3 applyDay(vec3 c, vec2 xz) {
  float m = mix(1.0, min(1.6, dayAt(xz) / uGlobalDay), uShowNight);
  vec3 lit = c * m;
  return mix(lit * vec3(0.7, 0.85, 1.25), lit, clamp(m, 0.0, 1.0));
}
float hash2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 srgb(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
// Normale d'une eau agitée de vaguelettes. Trois tailles de vagues (chacune de fréquence fixe, sinon des anneaux apparaissent),
// mêlées selon la distance : les fines de près, les grandes houles de loin ; lisse de très loin (sinon elle scintille).
vec2 waveSlope(vec2 q, float t) {
  return vec2(vnoise(q + vec2(t, t * 0.7)) - vnoise(q + vec2(0.31, 0.0) + vec2(t, t * 0.7)), vnoise(q * 1.7 - vec2(t * 0.8, t)) - vnoise(q * 1.7 + vec2(0.0, 0.31) - vec2(t * 0.8, t)));
}
vec3 waves(vec3 p, float strength) {
  float dist = length(cameraPosition - p);
  float t = uTime * 0.6;
  vec2 w = waveSlope(p.xz * 60.0, t * 1.3) * (1.0 - smoothstep(0.6, 2.5, dist))
         + waveSlope(p.xz * 9.0, t) * smoothstep(0.3, 1.5, dist) * (1.0 - smoothstep(10.0, 30.0, dist))
         + waveSlope(p.xz * 1.5, t * 0.5) * smoothstep(6.0, 20.0, dist);
  float calm = strength * (1.0 - smoothstep(30.0, 120.0, dist));
  return normalize(vec3(w.x, 0.0, w.y) * calm * 0.9 + vec3(0.0, 1.0, 0.0));
}
// Reflet du ciel, d'autant plus fort que l'on regarde l'eau de biais.
float fresnel(vec3 p) {
  vec3 vdir = normalize(cameraPosition - p);
  return pow(1.0 - clamp(vdir.y, 0.0, 1.0), 4.0);
}
`;

/** Ajoute à un matériau standard la position et la normale « monde » de chaque point, et le code commun. */
function patch(mat: THREE.Material, uniforms: Record<string, THREE.IUniform>, fragment: (src: string) => string): void {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, dayUniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vNrmW;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvNrmW = objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = fragment(shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nvarying vec3 vNrmW;\n${DAY_GLSL}`));
  };
}

const TERRAIN_COLOR = /* glsl */ `
#include <map_fragment>
{
  float dist = length(cameraPosition - vWPos);
  // Les limites entre milieux ondulent (elles ne suivent pas le quadrillage des cases).
  vec2 warp = (vec2(vnoise(vWPos.xz * 0.9), vnoise(vWPos.xz * 0.9 + 17.3)) - 0.5) * 1.5 + (vec2(vnoise(vWPos.xz * 4.1 + 5.0), vnoise(vWPos.xz * 4.1 + 31.0)) - 0.5) * 0.4;
  vec2 tuv = (vWPos.xz + warp) / uSize;
  vec4 alb = texture2D(tAlbedo, tuv);
  vec4 cd = texture2D(tData, tuv);
  vec3 col = alb.rgb;
  col *= 0.9 + 0.2 * vnoise(vWPos.xz * 9.0);
  // Taches de terre et d'herbe plus sèche.
  col = mix(col, col * vec3(1.22, 1.06, 0.78), smoothstep(0.45, 0.8, vnoise(vWPos.xz * 1.3 + 40.0)) * 0.5);
  // Forêts : le sol se couvre de houppiers sombres serrés les uns contre les autres.
  float cover = texture2D(tCover, tuv).r;
  float crowns = vnoise(vWPos.xz * 13.0 + 3.0) * 0.6 + vnoise(vWPos.xz * 29.0) * 0.4;
  float canopy = cover * smoothstep(0.62 - 0.45 * cover, 0.8 - 0.45 * cover, crowns) * (1.0 - smoothstep(60.0, 220.0, dist) * 0.6);
  col = mix(col, col * vec3(0.62, 0.7, 0.6), canopy);
  float h = vWPos.y;
  float ny = normalize(vNrmW).y;
  float n1 = vnoise(vWPos.xz * 2.3);
  float n2 = vnoise(vWPos.xz * 37.0);
  float n3 = vnoise(vWPos.xz * 410.0);
  float near2 = 1.0 - smoothstep(3.0, 40.0, dist);
  float near3 = 1.0 - smoothstep(0.4, 5.0, dist);
  // Herbe jaunie par le froid ou la sécheresse.
  col = mix(col, srgb(150.0, 120.0, 70.0), clamp(cd.g * (0.7 + 0.6 * n1), 0.0, 1.0) * 0.6);
  col *= 0.88 + 0.24 * n1;
  col *= 1.0 + (n2 - 0.5) * 0.3 * near2 + (n3 - 0.5) * 0.35 * near3;
  // Roche nue sur les pentes raides.
  float rock = smoothstep(0.86, 0.66, ny + (n2 - 0.5) * 0.12);
  col = mix(col, srgb(118.0, 108.0, 98.0) * (0.75 + 0.5 * n2), rock * 0.85);
  // Sable au bord de l'eau.
  // Sable sur une étroite bande au bord de l'eau (une dizaine de mètres d'altitude au plus).
  float sand = smoothstep(0.034, 0.024, h + (n2 - 0.5) * 0.006);
  col = mix(col, srgb(206.0, 192.0, 150.0), sand * (1.0 - rock * 0.6));
  // Brûlis, puis neige (qui tient moins sur les pentes).
  col = mix(col, srgb(38.0, 32.0, 28.0), cd.b * 0.8);
  float snow = clamp(cd.r * 1.35 - rock * 0.45 + (n2 - 0.5) * 0.35 * cd.r, 0.0, 1.0);
  col = mix(col, srgb(240.0, 243.0, 247.0), snow);
  // Des verts moins vifs, comme vus à travers l'air.
  col = mix(vec3(dot(col, vec3(0.3, 0.6, 0.1))), col, 0.82);
  // Fonds marins, de plus en plus sombres.
  if (h < 0.0) col = mix(srgb(86.0, 150.0, 150.0), srgb(8.0, 26.0, 60.0), pow(clamp(-h / 1.4, 0.0, 1.0), 0.55));
  // Territoires des tribus : un voile à leur couleur et une frontière nette au bord des cases
  // (pleine pour les terres de tous les jours, en tirets pour le pays parcouru de temps en temps).
  {
    vec2 cell = vWPos.xz;
    col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * 0.8, uVeil);
    vec2 base = floor(cell);
    vec2 f = cell - base;
    vec4 land = texture2D(tLand, (base + 0.5) / uSize);
    if (land.a > 0.05) {
      bool core = land.a > 0.7;
      vec4 lw = texture2D(tLand, (base + vec2(-0.5, 0.5)) / uSize);
      vec4 le = texture2D(tLand, (base + vec2(1.5, 0.5)) / uSize);
      vec4 ln = texture2D(tLand, (base + vec2(0.5, -0.5)) / uSize);
      vec4 ls = texture2D(tLand, (base + vec2(0.5, 1.5)) / uSize);
      float d = 9.0;
      float along = 0.0;
      if (distance(lw, land) > 0.02 && f.x < d) { d = f.x; along = cell.y; }
      if (distance(le, land) > 0.02 && 1.0 - f.x < d) { d = 1.0 - f.x; along = cell.y; }
      if (distance(ln, land) > 0.02 && f.y < d) { d = f.y; along = cell.x; }
      if (distance(ls, land) > 0.02 && 1.0 - f.y < d) { d = 1.0 - f.y; along = cell.x; }
      float edge = 1.0 - smoothstep(uEdgeW * 0.6, uEdgeW, d);
      if (!core) edge *= step(0.45, fract(along * 2.5));
      col = mix(col, land.rgb, min(0.8, (core ? 0.32 : 0.12) * uLand));
      col = mix(col, land.rgb, edge * uEdge * (core ? 0.95 : 0.6));
    }
  }
  diffuseColor.rgb = col;
}
`;

export interface TerrainOptions {
  /** Points de relief par case (1 ou 2). */
  res: number;
  shadows: boolean;
}

/** Le terrain en relief, la mer, les rivières et les lacs. */
export class Terrain3D {
  readonly group = new THREE.Group();
  readonly heights: Heights;
  private readonly albedo: THREE.DataTexture;
  private readonly data: THREE.DataTexture;
  private readonly landTex: THREE.DataTexture;
  /** Incendies : flammes (rouge) et braises (vert) par case ; lissé entre les cases, il éclaire le sol en douceur. */
  private readonly fireTex: THREE.DataTexture;
  private fireSet: number[] = [];
  private readonly uLand = { value: 0 };
  private readonly uEdge = { value: 0 };
  private readonly uEdgeW = { value: 0.1 };
  private readonly uVeil = { value: 0 };
  private readonly copies: THREE.Group[] = [];
  private readonly disposables: { dispose(): void }[] = [];
  readonly water: THREE.Mesh;

  constructor(
    private readonly world: World,
    opts: TerrainOptions,
  ) {
    const { width: W, height: H } = world;
    this.heights = new Heights(world, opts.res);
    dayUniforms.uSize.value.set(W, H);

    this.albedo = new THREE.DataTexture(albedoPixels(world), W, H, THREE.RGBAFormat);
    this.albedo.colorSpace = THREE.SRGBColorSpace;
    this.data = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H, THREE.RGBAFormat);
    this.landTex = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H, THREE.RGBAFormat);
    this.landTex.colorSpace = THREE.SRGBColorSpace;
    const cover = new THREE.DataTexture(coverPixels(world), W, H, THREE.RGBAFormat);
    this.fireTex = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H, THREE.RGBAFormat);
    for (const t of [this.albedo, this.data, this.landTex, cover, this.fireTex]) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      // Les territoires se lisent case par case (les frontières sont calculées dans le shader).
      t.magFilter = t.minFilter = t === this.landTex ? THREE.NearestFilter : THREE.LinearFilter;
      t.needsUpdate = true;
      this.disposables.push(t);
    }

    const ground = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
    patch(ground, { tAlbedo: { value: this.albedo }, tData: { value: this.data }, tLand: { value: this.landTex }, tCover: { value: cover }, tFire: { value: this.fireTex }, uLand: this.uLand, uEdge: this.uEdge, uEdgeW: this.uEdgeW, uVeil: this.uVeil }, (src) =>
      src
        .replace('#include <common>', '#include <common>\nuniform sampler2D tAlbedo, tData, tLand, tCover, tFire;\nuniform float uLand, uEdge, uEdgeW, uVeil;')
        .replace('#include <map_fragment>', TERRAIN_COLOR)
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `outgoingLight = applyDay(outgoingLight, vWPos.xz);
          {
            // Incendies : le sol rougeoie sous les flammes et les braises (même sur la face nocturne de la planète).
            vec4 fire = texture2D(tFire, vWPos.xz / uSize);
            float flick = 0.8 + 0.2 * sin(uTime * 9.0 + vWPos.x * 13.0) * sin(uTime * 5.3 + vWPos.z * 11.0);
            vec3 glow = vec3(1.0, 0.36, 0.08) * fire.r * flick + vec3(0.55, 0.07, 0.02) * fire.g;
            outgoingLight += glow * mix(0.45, 0.8, 1.0 - clamp(dayAt(vWPos.xz), 0.0, 1.0));
          }
          #include <opaque_fragment>`,
        ),
    );
    this.disposables.push(ground);

    // Le maillage, découpé en morceaux pour ne dessiner que ceux qu'on voit.
    const chunks = this.buildChunks();
    const riverGeo = this.buildRivers();
    // Rivières et lacs : une eau sombre qui reflète le ciel, et qui gèle sous la neige.
    const riverMat = new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    patch(riverMat, { tData: { value: this.data } }, (src) =>
      src
        .replace('#include <common>', '#include <common>\nuniform sampler2D tData;\nfloat gIce;')
        .replace(
          '#include <map_fragment>',
          /* glsl */ `#include <map_fragment>
          gIce = smoothstep(0.45, 0.8, texture2D(tData, vWPos.xz / uSize).r);
          diffuseColor.rgb = mix(srgb(34.0, 70.0, 80.0), srgb(214.0, 224.0, 234.0), gIce);`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.8, gIce);')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(waves(vWPos * 2.0, 0.5 * (1.0 - gIce)), 0.0)).xyz);')
        .replace(
          '#include <opaque_fragment>',
          'outgoingLight = mix(outgoingLight, uSky, fresnel(vWPos) * 0.7 * (1.0 - gIce));\noutgoingLight = applyDay(outgoingLight, vWPos.xz);\n#include <opaque_fragment>',
        ),
    );
    this.disposables.push(riverGeo, riverMat);
    for (let c = 0; c < 2; c++) {
      const g = new THREE.Group();
      for (const geo of chunks) {
        const m = new THREE.Mesh(geo, ground);
        m.receiveShadow = opts.shadows;
        m.castShadow = opts.shadows;
        g.add(m);
      }
      const rivers = new THREE.Mesh(riverGeo, riverMat);
      rivers.receiveShadow = opts.shadows;
      g.add(rivers);
      this.copies.push(g);
      this.group.add(g);
    }

    // La mer : une grande nappe, avec des vagues, la banquise et le reflet du ciel.
    const sea = new THREE.MeshStandardMaterial({ color: 0x2a6f95, roughness: 0.16, metalness: 0, transparent: true });
    patch(sea, { tAlbedo: { value: this.albedo }, tData: { value: this.data } }, (src) =>
      src
        .replace('#include <common>', '#include <common>\nuniform sampler2D tAlbedo, tData;\nfloat gIce;')
        .replace(
          '#include <map_fragment>',
          /* glsl */ `#include <map_fragment>
          {
            vec2 tuv = vWPos.xz / uSize;
            float depth = texture2D(tAlbedo, tuv).a;
            gIce = smoothstep(0.25, 0.6, texture2D(tData, tuv).a + (vnoise(vWPos.xz * 6.0) - 0.5) * 0.3);
            vec3 c = mix(srgb(64.0, 150.0, 160.0), srgb(14.0, 52.0, 96.0), smoothstep(0.0, 0.5, depth));
            diffuseColor.rgb = mix(c, srgb(232.0, 238.0, 244.0), gIce);
            diffuseColor.a = mix(mix(0.62, 0.93, smoothstep(0.0, 0.35, depth)), 1.0, gIce);
          }`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, gIce);')
        .replace(
          '#include <normal_fragment_begin>',
          /* glsl */ `#include <normal_fragment_begin>
          normal = normalize((viewMatrix * vec4(waves(vWPos, 1.0 - gIce), 0.0)).xyz);`,
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `{
            float fres = fresnel(vWPos) * (1.0 - gIce);
            outgoingLight = mix(outgoingLight, uSky, fres * 0.55);
            diffuseColor.a = mix(diffuseColor.a, 1.0, fres);
          }
          outgoingLight = applyDay(outgoingLight, vWPos.xz);
          #include <opaque_fragment>`,
        ),
    );
    const seaGeo = new THREE.PlaneGeometry(W * 5, H + 600);
    seaGeo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(seaGeo, sea);
    this.water.position.set(W / 2, 0, H / 2);
    this.water.receiveShadow = opts.shadows;
    this.water.renderOrder = 1;
    this.group.add(this.water);
    this.disposables.push(seaGeo, sea);
  }

  /** Place les deux copies du terrain autour de l'endroit regardé (la planète fait le tour). */
  place(cx: number): void {
    const W = this.world.width;
    this.copies[0].position.x = 0;
    this.copies[1].position.x = cx < W / 2 ? -W : W;
    this.water.position.x = cx;
  }

  /** Force des territoires à l'écran : le voile, la frontière et sa largeur (en cases). */
  setLandLook(fill: number, edge: number, width: number): void {
    this.uLand.value = fill;
    this.uEdge.value = edge;
    this.uEdgeW.value = width;
  }

  /** Cartes à thème : le paysage passe en gris sombre. */
  setVeil(v: number): void {
    this.uVeil.value = v;
  }

  /** Saisons : neige, herbe jaunie, brûlis, banquise. */
  setClimate(c: ClimateView, burnt?: Uint8Array): void {
    const { world } = this;
    const d = this.data.image.data as Uint8Array;
    const n = world.width * world.height;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      const lush = world.plants[i] / 255, p = c.plants[i] / 255;
      d[o] = c.snow[i];
      d[o + 1] = lush > 0.15 && p < 0.55 ? Math.min(255, (0.55 - p) * 1.8 * Math.min(1, lush * 1.5) * 255) : 0;
      d[o + 2] = burnt ? burnt[i] : 0;
      d[o + 3] = world.elevation[i] < 0 ? c.seaIce[i] : 0;
    }
    this.data.needsUpdate = true;
  }

  /** Lueur des incendies : liste (case, flammes, braises). */
  setFireGlow(list: number[]): void {
    if (!list.length && !this.fireSet.length) return;
    const d = this.fireTex.image.data as Uint8Array;
    for (const i of this.fireSet) d[i * 4] = d[i * 4 + 1] = 0;
    this.fireSet = [];
    for (let k = 0; k < list.length; k += 3) {
      const i = list[k];
      d[i * 4] = Math.max(d[i * 4], Math.min(255, list[k + 1] * 255));
      d[i * 4 + 1] = Math.max(d[i * 4 + 1], Math.min(255, list[k + 2] * 255));
      this.fireSet.push(i);
    }
    this.fireTex.needsUpdate = true;
  }

  /** Terres de chaque tribu (owner) et pays qu'elle parcourt (range), une tribu par case ou -1. */
  setTerritory(owner: Int16Array, tribes: { id: number; color: [number, number, number] }[], range?: Int16Array | null): void {
    const d = this.landTex.image.data as Uint8Array;
    d.fill(0);
    const colors = new Map(tribes.map((t) => [t.id, t.color]));
    for (let i = 0; i < owner.length; i++) {
      const core = owner[i] >= 0;
      const o = core ? owner[i] : range ? range[i] : -1;
      const c = o >= 0 ? colors.get(o) : undefined;
      if (!c) continue;
      d[i * 4] = c[0];
      d[i * 4 + 1] = c[1];
      d[i * 4 + 2] = c[2];
      d[i * 4 + 3] = core ? 255 : 110;
    }
    this.landTex.needsUpdate = true;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }

  private buildChunks(): THREE.BufferGeometry[] {
    const hs = this.heights;
    const { cols, rows, res, data } = hs;
    const pos = new Float32Array(cols * rows * 3);
    const nrm = new Float32Array(cols * rows * 3);
    const s = 1 / res;
    for (let j = 0; j < rows; j++) {
      const jm = Math.max(0, j - 1), jp = Math.min(rows - 1, j + 1);
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i, o = k * 3;
        pos[o] = hs.gx(i);
        pos[o + 1] = data[k];
        pos[o + 2] = hs.gy(j);
        // Pente : différences entre voisins (avec raccord est-ouest).
        const il = i === 0 ? cols - 2 : i - 1, ir = i === cols - 1 ? 1 : i + 1;
        const nx = -(data[j * cols + ir] - data[j * cols + il]) / (2 * s);
        const nz = -(data[jp * cols + i] - data[jm * cols + i]) / ((jp - jm) * s);
        const l = Math.hypot(nx, 1, nz);
        nrm[o] = nx / l;
        nrm[o + 1] = 1 / l;
        nrm[o + 2] = nz / l;
      }
    }
    const pAttr = new THREE.BufferAttribute(pos, 3), nAttr = new THREE.BufferAttribute(nrm, 3);
    const out: THREE.BufferGeometry[] = [];
    const CX = 16, CY = 8;
    for (let cy = 0; cy < CY; cy++) {
      const j0 = Math.floor(((rows - 1) * cy) / CY), j1 = Math.floor(((rows - 1) * (cy + 1)) / CY);
      for (let cx = 0; cx < CX; cx++) {
        const i0 = Math.floor(((cols - 1) * cx) / CX), i1 = Math.floor(((cols - 1) * (cx + 1)) / CX);
        const idx = new Uint32Array((i1 - i0) * (j1 - j0) * 6);
        let n = 0, lo = Infinity, hi = -Infinity;
        for (let j = j0; j < j1; j++)
          for (let i = i0; i < i1; i++) {
            const a = j * cols + i, b = a + 1, c = a + cols, e = c + 1;
            idx[n++] = a;
            idx[n++] = c;
            idx[n++] = b;
            idx[n++] = b;
            idx[n++] = c;
            idx[n++] = e;
            lo = Math.min(lo, data[a], data[e]);
            hi = Math.max(hi, data[a], data[e]);
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', pAttr);
        g.setAttribute('normal', nAttr);
        g.setIndex(new THREE.BufferAttribute(idx, 1));
        const box = new THREE.Box3(new THREE.Vector3(hs.gx(i0), lo - 0.5, hs.gy(j0)), new THREE.Vector3(hs.gx(i1), hi + 0.5, hs.gy(j1)));
        g.boundingBox = box;
        g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        out.push(g);
        this.disposables.push(g);
      }
    }
    return out;
  }

  /**
   * Eau douce par case : morceaux de rivière (x0, y0, x1, y1, demi-largeur) et lacs (x, y, rayon, 0, -1),
   * pour ne pas faire pousser d'arbres dedans.
   */
  private readonly wet = new Map<number, number[]>();

  /** Le point (x, y) est-il dans une rivière ou un lac (à `margin` près) ? */
  isWet(x: number, y: number, margin: number): boolean {
    const W = this.world.width;
    const list = this.wet.get(Math.floor(y) * W + (((Math.floor(x) % W) + W) % W));
    if (!list) return false;
    for (let k = 0; k < list.length; k += 5) {
      let dx = x - list[k];
      if (dx > W / 2) dx -= W;
      if (dx < -W / 2) dx += W;
      const dy = y - list[k + 1];
      if (list[k + 4] < 0) {
        if (Math.hypot(dx, dy) < list[k + 2] + margin) return true;
        continue;
      }
      // Distance au segment.
      const sx = list[k + 2] - list[k], sy = list[k + 3] - list[k + 1];
      const t = Math.max(0, Math.min(1, (dx * sx + dy * sy) / (sx * sx + sy * sy || 1)));
      if (Math.hypot(dx - sx * t, dy - sy * t) < list[k + 4] + margin) return true;
    }
    return false;
  }

  private markWet(x0: number, y0: number, x1: number, y1: number, r: number, entry: number[]): void {
    const { width: W, height: H } = this.world;
    const m = r + 0.08;
    for (let ty = Math.max(0, Math.floor(Math.min(y0, y1) - m)); ty <= Math.min(H - 1, Math.floor(Math.max(y0, y1) + m)); ty++)
      for (let tx = Math.floor(Math.min(x0, x1) - m); tx <= Math.floor(Math.max(x0, x1) + m); tx++) {
        const key = ty * W + (((tx % W) + W) % W);
        let list = this.wet.get(key);
        if (!list) this.wet.set(key, (list = []));
        list.push(...entry);
      }
  }

  /** Rivières (rubans qui suivent la pente en courbes douces) et lacs (nappes au fond des cuvettes). */
  private buildRivers(): THREE.BufferGeometry {
    const { world, heights } = this;
    const { width: W, height: H } = world;
    const { down, flow } = computeRivers(world);
    // Pour chaque case, l'affluent principal (celui qui apporte le plus d'eau) : la rivière en vient sans faire d'angle.
    const up = new Int32Array(W * H).fill(-1);
    for (let i = 0; i < W * H; i++) {
      const d = down[i];
      if (d >= 0 && flow[i] >= RIVER_MIN && (up[d] < 0 || flow[i] > flow[up[d]])) up[d] = i;
    }
    const px = (i: number) => (i % W) + 0.5 + (hash(i, 7001) - 0.5) * 0.55;
    const py = (i: number) => ((i / W) | 0) + 0.5 + (hash(i, 7002) - 0.5) * 0.55;
    const width = (i: number) => Math.min(0.14, 0.012 + 0.008 * Math.sqrt(flow[i]));
    const pos: number[] = [], idx: number[] = [];
    const LIFT = 0.006;
    for (let i = 0; i < W * H; i++) {
      // Pas de rivière sur la banquise ni sur les neiges éternelles.
      if (world.elevation[i] < 0 || world.biome[i] === Biome.Ice || world.biome[i] === Biome.Snow) continue;
      const d = down[i];
      if (d < 0) {
        // Cuvette sans issue : un lac, si assez d'eau y arrive.
        if (flow[i] >= LAKE_MIN) {
          const r = Math.min(0.8, 0.25 + 0.05 * Math.sqrt(flow[i])), y = heights.at(px(i), py(i)) + Math.min(0.05, r * 0.08);
          this.markWet(px(i) - r * 1.3, py(i) - r * 1.3, px(i) + r * 1.3, py(i) + r * 1.3, 0, [px(i), py(i), r * 1.28, 0, -1]);
          const base = pos.length / 3;
          pos.push(px(i), y, py(i));
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2, rr = r * (1 + 0.18 * Math.sin(a * 2 + hash(i, 80) * 6) + 0.1 * Math.sin(a * 3 + hash(i, 81) * 6));
            pos.push(px(i) + Math.cos(a) * rr, y, py(i) + Math.sin(a) * rr);
            idx.push(base, base + 1 + ((k + 1) % 16), base + 1 + k);
          }
        }
        continue;
      }
      if (flow[i] < RIVER_MIN) continue;
      const toSea = world.elevation[d] < 0;
      // Courbe de Catmull-Rom : de l'affluent principal (avant) à la case suivante (après).
      const near = (j: number, ref: number) => {
        let x = px(j);
        if (x - ref > W / 2) x -= W;
        if (ref - x > W / 2) x += W;
        return x;
      };
      const x0 = px(i), y0 = py(i), x1 = near(d, x0), y1 = py(d);
      const u = up[i], dd = toSea ? -1 : down[d];
      const xa = u >= 0 ? near(u, x0) : x0 - (x1 - x0), ya = u >= 0 ? py(u) : y0 - (y1 - y0);
      const xb = dd >= 0 ? near(dd, x0) : x1 + (x1 - x0), yb = dd >= 0 ? py(dd) : y1 + (y1 - y0);
      const curve = (t: number): [number, number] => {
        const t2 = t * t, t3 = t2 * t;
        const f = (a: number, b: number, c: number, e: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t2 + (3 * b - a - 3 * c + e) * t3);
        return [f(xa, x0, x1, xb), f(ya, y0, y1, yb)];
      };
      const w0 = width(i), w1 = toSea ? w0 * 1.6 : Math.max(w0, flow[d] >= RIVER_MIN ? width(d) : w0);
      const STEPS = 8;
      const base = pos.length / 3;
      let prev = curve(0);
      for (let s = 0; s <= STEPS; s++) {
        const t = s / STEPS;
        const [x, y] = curve(t);
        const [ex, ey] = curve(Math.min(1, t + 0.02)), [bx, by] = curve(Math.max(0, t - 0.02));
        let nx = -(ey - by), ny = ex - bx;
        const l = Math.hypot(nx, ny) || 1;
        nx /= l;
        ny /= l;
        const w = (w0 + (w1 - w0) * t) / 2;
        for (const side of [-1, 1]) {
          const qx = x + nx * w * side, qy = y + ny * w * side;
          pos.push(qx, Math.max(0.004, heights.at(qx, qy) + LIFT), qy);
        }
        if (s > 0) this.markWet(prev[0], prev[1], x, y, w, [prev[0], prev[1], x, y, w]);
        prev = [x, y];
        // Une rivière s'arrête au rivage (sinon un trait d'eau claire flotte sur la mer).
        if (s < STEPS && !(toSea && heights.at(x, y) < 0)) {
          const a = base + s * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
}

/** Couleur du sol de chaque case (et, dans le canal alpha, la profondeur de la mer). */
function albedoPixels(world: World): Uint8Array {
  const { width: W, height: H } = world;
  const out = new Uint8Array(W * H * 4);
  const land = (i: number) => world.elevation[i] >= 0;
  const color = (i: number): readonly number[] => {
    const b = world.biome[i] as Biome, e = world.elevation[i];
    if (b === Biome.Beach) return [196, 182, 140];
    let c: readonly number[] = BIOMES[b].color;
    if (e > 1200 && b !== Biome.Snow && b !== Biome.Ice) {
      const t = Math.min(0.6, (e - 1200) / 3000);
      c = [c[0] + (120 - c[0]) * t, c[1] + (108 - c[1]) * t, c[2] + (96 - c[2]) * t];
    }
    return c;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, o = i * 4;
      let c: readonly number[] = [206, 192, 150];
      if (land(i)) c = color(i);
      else {
        // Sous l'eau près des côtes : la couleur des terres voisines, pour un rivage sans liseré.
        let r = 0, g = 0, b = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const yy = y + dy;
            if (yy < 0 || yy >= H) continue;
            const j = yy * W + ((x + dx + W) % W);
            if (!land(j)) continue;
            const cj = color(j);
            r += cj[0];
            g += cj[1];
            b += cj[2];
            n++;
          }
        if (n) c = [r / n, g / n, b / n];
        out[o + 3] = Math.min(255, Math.sqrt(-world.elevation[i] / 4000) * 255);
      }
      out[o] = c[0];
      out[o + 1] = c[1];
      out[o + 2] = c[2];
    }
  return out;
}

/** Part du sol couverte d'arbres dans chaque case (mêmes règles que les arbres de la carte 2D). */
function coverPixels(world: World): Uint8Array {
  const COVER: Partial<Record<Biome, number>> = {
    [Biome.TemperateForest]: 0.78,
    [Biome.Rainforest]: 0.95,
    [Biome.TropicalForest]: 0.62,
    [Biome.Taiga]: 0.7,
    [Biome.Savanna]: 0.1,
    [Biome.Grassland]: 0.06,
    [Biome.Shrubland]: 0.24,
    [Biome.Tundra]: 0.14,
    [Biome.Mountain]: 0.08,
  };
  const n = world.width * world.height;
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    if (world.elevation[i] < 0) continue;
    const b = world.biome[i] as Biome;
    const jitter = world.wood[i] / 255 / Math.max(0.02, BIOMES[b].wood);
    out[i * 4] = Math.min(1, (COVER[b] ?? 0) * jitter * (0.8 + 0.4 * world.moisture[i])) * 255;
  }
  return out;
}
