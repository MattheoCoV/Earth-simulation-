import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Sky } from './sky';

/**
 * La lumière volumétrique : l'air a une épaisseur. On avance le long de chaque regard, dans une brume basse,
 * et l'on demande à la carte d'ombre si le soleil éclaire ce point : entre les arbres et les toits, on voit les rayons.
 * Les feux font la même chose autour d'eux la nuit. Le calcul se fait en plus petit, puis il est lissé.
 */
const FIRES = 4;

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const march = (steps: number) => /* glsl */ `
  precision highp float;
  uniform highp sampler2D tDepth, tShadow;
  uniform sampler2D tMist;
  uniform mat4 uBack, uToShadow;
  uniform vec3 uSunDir, uSun, uAir;
  uniform vec4 uFires[${FIRES}];
  uniform float uBase, uTall, uFar, uThick, uTime, uPatch, uFire;
  varying vec2 vUv;
  vec3 unproject(float z) { vec4 p = uBack * vec4(vUv * 2.0 - 1.0, z, 1.0); return p.xyz / p.w; }
  float bayer(vec2 p) {
    // Seize départs différents dans chaque carré de quatre sur quatre : le lissage qui suit les fond ensemble.
    ivec2 q = ivec2(mod(floor(p), 4.0));
    int k = q.x ^ q.y;
    return (float(((k & 1) << 3) | ((q.y & 1) << 2) | (k & 2) | ((q.y & 2) >> 1)) + 0.5) / 16.0;
  }
  void main() {
    vec3 eye = unproject(-1.0), end = unproject(texture2D(tDepth, vUv).x * 2.0 - 1.0);
    vec3 d = end - eye;
    float len = length(d);
    d /= max(len, 1e-5);
    // On n'avance que dans la couche de brume.
    float top = uBase + uTall * 3.0, from = 0.0, to = min(len, uFar);
    if (eye.y > top) from = d.y < -1e-4 ? (top - eye.y) / d.y : to;
    else if (d.y > 1e-4) to = min(to, (top - eye.y) / d.y);
    vec3 glow = vec3(0.0);
    float pathLeft = max(0.0, to - from);
    if (pathLeft > 0.0) {
      float step_ = pathLeft / ${steps}.0, t = from + step_ * bayer(gl_FragCoord.xy), sun = 0.0, air = 0.0, through = 1.0;
      for (int i = 0; i < ${steps}; i++, t += step_) {
        vec3 p = eye + d * t;
        float mist = textureLod(tMist, p.xz / uPatch + vec2(uTime * 0.006, uTime * 0.002) + p.y * 0.21, 0.0).r * textureLod(tMist, p.xz / uPatch * 2.7 - uTime * 0.005, 0.0).r;
        float thick = uThick * exp(-max(0.0, p.y - uBase) / uTall) * (0.35 + 2.4 * mist) * step_;
        vec3 s = (uToShadow * vec4(p, 1.0)).xyz;
        float lit = 1.0;
        if (all(greaterThan(s, vec3(0.0))) && all(lessThan(s, vec3(1.0)))) lit = step(s.z - 0.0006, textureLod(tShadow, s.xy, 0.0).r);
        sun += lit * thick * through;
        air += thick * through;
        through *= exp(-thick);
      }
      // Plus vif quand on regarde vers le soleil.
      float toward = 0.5 + 0.5 * dot(d, uSunDir);
      glow = uSun * sun * (0.5 + 1.6 * toward * toward * toward * toward) + uAir * air;
    }
    for (int i = 0; i < ${FIRES}; i++) {
      if (uFires[i].w <= 0.0) continue;
      vec3 q = eye - uFires[i].xyz;
      float b = dot(d, q), s = 1.0 / sqrt(max(0.0, dot(q, q) - b * b) + 0.0012);
      glow += vec3(1.0, 0.46, 0.16) * uFires[i].w * uFire * max(0.0, s * (atan((len + b) * s) - atan(b * s)) - 2.5);
    }
    gl_FragColor = vec4(glow, len);
  }`;

const SMOOTH = /* glsl */ `
  precision highp float;
  uniform sampler2D tRaw;
  uniform vec2 uRes;
  uniform float uSharp;
  varying vec2 vUv;
  void main() {
    // Un carré de quatre sur quatre, sans mêler ce qui n'est pas à la même distance.
    float here = texture2D(tRaw, vUv).a, total = 0.0;
    vec3 sum = vec3(0.0);
    for (int j = 0; j < 4; j++)
      for (int i = 0; i < 4; i++) {
        vec4 c = texture2D(tRaw, vUv + (vec2(float(i), float(j)) - 1.5 + 0.5) / uRes);
        float w = 0.02 + exp(-abs(c.a - here) * uSharp);
        sum += c.rgb * w;
        total += w;
      }
    gl_FragColor = vec4(sum / total, 1.0);
  }`;

/** Comment la brume se pose sur l'image : elle voile un peu ce qu'elle éclaire. */
export const MIX_GLSL = /* glsl */ `
vec3 hazed(vec3 c, vec3 glow) { return c * (1.0 - min(0.5, max(glow.r, max(glow.g, glow.b)) * 0.45)) + glow; }
`;

export interface RaysFrame {
  camera: THREE.Camera;
  sky: Sky;
  depth: THREE.Texture;
  dist: number;
  /** Hauteur du sol regardé. */
  ground: number;
  time: number;
  night: number;
  rain: number;
  /** 0 : rien (vue de très loin, cartes à thème). */
  force: number;
  fires: readonly THREE.PointLight[];
}

/** Force de la brume selon la hauteur du soleil (sinus) : épaisse au ras de l'horizon, légère à midi. */
export const mistOf = (up: number, night: number, rain: number): number => {
  const low = Math.max(0, Math.min(1, 1 - (up - 0.12) / 0.55));
  return (0.22 + 0.78 * low * low) * (1 - 0.55 * night) * (1 + 0.5 * rain);
};

export class Rays {
  private readonly raw: THREE.WebGLRenderTarget;
  private readonly out: THREE.WebGLRenderTarget;
  private readonly marcher: THREE.ShaderMaterial;
  private readonly smoother: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();

  /** `scale` : taille du calcul par rapport à l'image. */
  constructor(private readonly scale: number, steps: number, private readonly mist: THREE.Texture) {
    const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.raw = new THREE.WebGLRenderTarget(1, 1, { ...half, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.out = new THREE.WebGLRenderTarget(1, 1, half);
    const plain = { vertexShader: VERTEX, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending };
    this.marcher = new THREE.ShaderMaterial({
      ...plain,
      fragmentShader: march(steps),
      uniforms: {
        tDepth: { value: null }, tShadow: { value: null }, tMist: { value: mist }, uBack: { value: new THREE.Matrix4() }, uToShadow: { value: new THREE.Matrix4() },
        uSunDir: { value: new THREE.Vector3() }, uSun: { value: new THREE.Color() }, uAir: { value: new THREE.Color() }, uFires: { value: Array.from({ length: FIRES }, () => new THREE.Vector4()) },
        uBase: { value: 0 }, uTall: { value: 1 }, uFar: { value: 1 }, uThick: { value: 0 }, uTime: { value: 0 }, uPatch: { value: 1 }, uFire: { value: 0 },
      },
    });
    this.smoother = new THREE.ShaderMaterial({ ...plain, fragmentShader: SMOOTH, uniforms: { tRaw: { value: this.raw.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uSharp: { value: 1 } } });
  }

  get texture(): THREE.Texture {
    return this.out.texture;
  }

  setSize(w: number, h: number): void {
    const x = Math.max(1, Math.round(w * this.scale)), y = Math.max(1, Math.round(h * this.scale));
    this.raw.setSize(x, y);
    this.out.setSize(x, y);
    this.smoother.uniforms.uRes.value.set(x, y);
  }

  /** Calcule les rayons de cette image ; faux s'il n'y a rien à montrer. */
  render(renderer: THREE.WebGLRenderer, f: RaysFrame): boolean {
    const { sun, dir } = f.sky, shadow = sun.shadow.map?.depthTexture;
    if (f.force <= 0.01 || !shadow) return false;
    const u = this.marcher.uniforms, force = f.force * mistOf(dir.y, f.night, f.rain);
    u.tDepth.value = f.depth;
    u.tShadow.value = shadow;
    u.uBack.value.multiplyMatrices(f.camera.matrixWorld, f.camera.projectionMatrixInverse);
    u.uToShadow.value.copy(sun.shadow.matrix);
    u.uSunDir.value.copy(dir);
    // Sous la pluie, le soleil ne perce plus : il ne reste que la brume.
    u.uSun.value.copy(sun.color).multiplyScalar(sun.intensity * 0.3 * (1 - 0.8 * f.rain));
    u.uAir.value.copy(f.sky.fog.color).multiplyScalar(0.12 + 0.2 * f.rain);
    // La brume est à l'échelle de ce que l'on regarde : une place, une ville, une vallée.
    const tall = Math.max(0.06, Math.min(2.2, f.dist * 0.13));
    u.uBase.value = Math.max(0, f.ground);
    u.uTall.value = tall;
    u.uFar.value = f.dist * 9;
    u.uThick.value = (force * 0.34) / tall;
    u.uTime.value = f.time;
    u.uPatch.value = Math.max(1, f.dist * 1.6);
    u.uFire.value = 0.02 * f.night * f.force;
    (u.uFires.value as THREE.Vector4[]).forEach((v, k) => {
      const l = f.fires[k];
      if (l?.intensity > 0) v.set(l.position.x, l.position.y, l.position.z, Math.min(1, l.intensity * 11));
      else v.w = 0;
    });
    this.smoother.uniforms.uSharp.value = 14 / f.dist;
    const was = renderer.getRenderTarget();
    this.draw(renderer, this.marcher, this.raw);
    this.draw(renderer, this.smoother, this.out);
    renderer.setRenderTarget(was);
    return true;
  }

  private draw(renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget): void {
    this.quad.material = mat;
    renderer.setRenderTarget(to);
    this.quad.render(renderer);
  }

  dispose(): void {
    this.raw.dispose();
    this.out.dispose();
    this.marcher.dispose();
    this.smoother.dispose();
    this.mist.dispose();
    this.quad.dispose();
  }
}

/** Dans la vue réaliste : pose les rayons sur l'image, avant le halo. */
export class RaysPass extends Pass {
  private readonly mat = new THREE.ShaderMaterial({
    vertexShader: VERTEX, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    uniforms: { tColor: { value: null }, tGlow: { value: null }, uOn: { value: 0 } },
    fragmentShader: `uniform sampler2D tColor, tGlow; uniform float uOn; varying vec2 vUv;${MIX_GLSL}
      void main() { vec4 c = texture2D(tColor, vUv); gl_FragColor = vec4(uOn > 0.5 ? hazed(c.rgb, texture2D(tGlow, vUv).rgb) : c.rgb, c.a); }`,
  });
  private readonly quad = new FullScreenQuad(this.mat);
  /** Ce qu'il faut savoir de l'image (sans sa profondeur, que cette passe a sous la main). */
  frame: Omit<RaysFrame, 'depth'> | null = null;

  constructor(private readonly rays: Rays) {
    super();
  }

  override setSize(w: number, h: number): void {
    this.rays.setSize(w, h);
  }

  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    const u = this.mat.uniforms;
    u.uOn.value = this.frame && read.depthTexture && this.rays.render(renderer, { ...this.frame, depth: read.depthTexture }) ? 1 : 0;
    u.tColor.value = read.texture;
    u.tGlow.value = this.rays.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.mat.dispose();
    this.quad.dispose();
  }
}
