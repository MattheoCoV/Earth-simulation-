import * as THREE from 'three';
import { HOURS_PER_DAY } from '../core/time';
import { declination, localHour } from '../climate/sun';
import { softRadius } from './soft';
import { NIGHT_FLOOR, dayUniforms } from './terrain3d';

const DEG = Math.PI / 180;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const DAY_SKY = new THREE.Color(0x8fbbe6), DAY_ZENITH = new THREE.Color(0x3d78c4);
const DUSK_SKY = new THREE.Color(0xe8a070), DUSK_ZENITH = new THREE.Color(0x4a5a94);
const NIGHT_SKY = new THREE.Color(0x0b1322), NIGHT_ZENITH = new THREE.Color(0x03060d);
const RAIN_SKY = new THREE.Color(0x8a939c);
const SUN_WHITE = new THREE.Color(0xfff4e0), SUN_LOW = new THREE.Color(0xffa860), MOON = new THREE.Color(0x7f9cd0);

/**
 * Le ciel et la lumière : un soleil qui suit l'heure et la saison du lieu regardé
 * (même calcul que la simulation), un clair de lune la nuit, un ciel en dégradé, des étoiles, des nuages vus de haut.
 */
export class Sky {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6b5a45, 1);
  readonly fog = new THREE.Fog(0x8fbbe6, 10, 100);
  /** Direction vers le soleil (ou la lune). */
  readonly dir = new THREE.Vector3(0.4, 0.8, 0.3);
  /** Cartes à thème : le ciel se dégage (1) pour laisser lire la carte. */
  veil = 0;
  /** Lumière du jour à l'endroit regardé, de NIGHT_FLOOR à 1. */
  day = 1;
  private readonly dome: THREE.Mesh;
  private readonly domeU = { uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uSunGlow: { value: new THREE.Color() } };
  private readonly stars: THREE.Points;
  private readonly clouds: THREE.Mesh | null;
  private readonly cloudU = { uFade: { value: 1 } };
  private readonly horizon = new THREE.Color();
  private readonly zenith = new THREE.Color();

  constructor(
    private readonly worldW: number,
    private readonly worldH: number,
    opts: { shadows: boolean; shadowSize?: number; clouds: boolean; octaves: number },
  ) {
    this.sun.castShadow = opts.shadows;
    if (opts.shadows) {
      this.sun.shadow.mapSize.setScalar(opts.shadowSize ?? 2048);
      this.sun.shadow.bias = -0.0004;
    }
    this.group.add(this.sun, this.sun.target, this.hemi);

    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        uniforms: this.domeU,
        vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform vec3 uHorizon, uZenith, uSunDir, uSunGlow;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            vec3 c = mix(uHorizon, uZenith, pow(clamp(d.y, 0.0, 1.0), 0.6));
            float s = max(0.0, dot(d, uSunDir));
            c += uSunGlow * (pow(s, 12.0) * 0.35 + pow(s, 900.0) * 6.0);
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // Étoiles : des points fixes sur la voûte, visibles la nuit.
    const n = 900, p = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const u = Math.random(), a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      p[k * 3] = r * Math.cos(a);
      p[k * 3 + 1] = u;
      p[k * 3 + 2] = r * Math.sin(a);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, depthTest: false, fog: false }));
    this.stars.renderOrder = -9;
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // Nuages vus de haut : une nappe au-dessus des montagnes, qui s'efface quand on descend.
    this.clouds = null;
    if (opts.clouds) {
      const geo = new THREE.PlaneGeometry(worldW * 3, worldH);
      geo.rotateX(-Math.PI / 2);
      this.clouds = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: { ...dayUniforms, ...this.cloudU },
          vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `
            uniform vec2 uSize;
            uniform float uHour, uSinDec, uCosDec, uShowNight, uTime, uFade;
            varying vec3 vW;
            float hash2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
            float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
              return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y); }
            void main() {
              // Le motif se répète tous les tours de planète (64 est un diviseur de la largeur).
              vec2 p = vec2(vW.x / uSize.x * 24.0, vW.z / uSize.x * 40.0) + vec2(uTime * 0.004, 0.0);
              // Les nuages sont étirés et tordus par le vent.
              p += 1.6 * vec2(vnoise(p * 0.7 + 3.1), vnoise(p * 0.7 + 9.7));
              float f = 0.0, a = 0.5;
              for (int k = 0; k < ${opts.octaves + 2}; k++) { f += a * vnoise(p); p = p * 2.07 + 7.1; a *= 0.52; }
              float lat = abs(vW.z / uSize.y - 0.5) * 2.0;
              // Plus de nuages près de l'équateur et vers 55° ; moins sous les tropiques.
              float cover = 0.6 + 0.07 * cos(lat * 9.0) - 0.04 * lat;
              float alpha = smoothstep(cover, cover + 0.24, f) * 0.6 * uFade;
              alpha *= smoothstep(0.0, 0.06, vW.z / uSize.y) * smoothstep(1.0, 0.94, vW.z / uSize.y);
              float la = (0.5 - vW.z / uSize.y) * 3.14159265;
              float ha = (uHour + vW.x / uSize.x - 0.5) * 6.2831853;
              float sunH = sin(la) * uSinDec + cos(la) * uCosDec * cos(ha);
              float day = mix(1.0, mix(0.05, 1.0, smoothstep(-0.12, 0.2, sunH)), uShowNight);
              gl_FragColor = vec4(vec3(0.96, 0.97, 1.0) * day * (0.8 + 0.2 * f), alpha);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`,
        }),
      );
      this.clouds.position.set(worldW / 2, 7.5, worldH / 2);
      this.clouds.renderOrder = 5;
      this.group.add(this.clouds);
    }
  }

  /**
   * @param tick heure de jeu affichée ; (cx, cy) endroit regardé ; dist distance de la caméra
   * @param showNight 0..1 : montre-t-on le jour et la nuit (non aux vitesses rapides)
   * @param rain 0..1 : averse en cours sur l'endroit regardé
   */
  update(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, tick: number, cx: number, cy: number, targetY: number, dist: number, showNight: number, rain: number): void {
    const { worldW: W, worldH: H } = this;
    const dec = declination(tick);
    const lat = (90 - (cy / H) * 180) * DEG;
    const ha = (localHour(tick, cx, W) / HOURS_PER_DAY - 0.5) * Math.PI * 2;
    // Soleil dans le repère du lieu : est, haut, nord.
    let e = -Math.cos(dec) * Math.sin(ha);
    let u = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha);
    let n = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha);
    // Aux vitesses rapides : un soleil fixe d'après-midi.
    e = e * showNight + -0.45 * (1 - showNight);
    u = u * showNight + 0.72 * (1 - showNight);
    n = n * showNight + (lat > 0 ? -0.5 : 0.5) * (1 - showNight);
    const sunUp = smooth(-0.12, 0.2, u);
    const localDay = NIGHT_FLOOR + (1 - NIGHT_FLOOR) * sunUp;
    // De très loin, la scène est éclairée en plein jour et c'est le terrain qui dessine la nuit sur la planète.
    const far = smooth(40, 110, dist);
    const day = localDay + (1 - localDay) * far;
    this.day = day;
    const night = 1 - smooth(NIGHT_FLOOR, 0.5, day);
    const low = (1 - smooth(0.05, 0.45, u)) * (1 - far) * smooth(-0.2, 0.0, u);

    // Direction de la lumière : le soleil (jamais rasant), ou la lune la nuit.
    if (u > -0.05 || far > 0.5) this.dir.set(e, Math.max(u, 0.16), -n).normalize();
    else this.dir.set(0.35, 0.8, 0.45).normalize();
    if (far > 0) this.dir.lerp(new THREE.Vector3(-0.62, 0.62, 0.3).normalize(), far).normalize();

    const overcast = 1 - 0.5 * rain;
    this.sun.color.copy(SUN_WHITE).lerp(SUN_LOW, low).lerp(MOON, night);
    this.sun.intensity = (0.7 + 2.0 * smooth(NIGHT_FLOOR, 1, day)) * overcast;
    this.hemi.intensity = (0.45 + 0.6 * smooth(NIGHT_FLOOR, 1, day)) * (1 + 0.5 * rain);
    this.hemi.color.set(0xbfd8ff).lerp(MOON, night);
    const span = Math.max(1.2, Math.min(70, dist * 1.3));
    this.sun.target.position.set(cx, targetY, cy);
    const size = this.sun.shadow.mapSize.x;
    if (this.sun.castShadow) this.steady(this.sun.target.position, (2 * span) / size);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, span * 3);
    if (this.sun.castShadow) {
      const sc = this.sun.shadow.camera;
      sc.left = sc.bottom = -span;
      sc.right = sc.top = span;
      sc.near = span * 0.2;
      sc.far = span * 6;
      sc.updateProjectionMatrix();
      this.sun.shadow.normalBias = (span * 2 * 2.5) / size;
      // Un ciel couvert étale les ombres.
      this.sun.shadow.radius = softRadius(0.07 + 0.12 * rain, size, sc.far - sc.near, 2 * span);
    }

    // Couleurs du ciel.
    this.horizon.copy(NIGHT_SKY).lerp(DAY_SKY, smooth(NIGHT_FLOOR, 0.7, day)).lerp(DUSK_SKY, low * 0.8).lerp(RAIN_SKY, rain * 0.7 * day);
    this.zenith.copy(NIGHT_ZENITH).lerp(DAY_ZENITH, smooth(NIGHT_FLOOR, 0.7, day)).lerp(DUSK_ZENITH, low * 0.6).lerp(RAIN_SKY, rain * 0.6 * day);
    this.domeU.uHorizon.value.copy(this.horizon);
    this.domeU.uZenith.value.copy(this.zenith);
    this.domeU.uSunDir.value.set(e, u, -n).normalize();
    this.domeU.uSunGlow.value.copy(SUN_WHITE).lerp(SUN_LOW, low).multiplyScalar(sunUp * (1 - far) * (1 - rain));
    this.fog.color.copy(this.horizon);
    dayUniforms.uSky.value.copy(this.horizon).lerp(this.zenith, 0.35);
    dayUniforms.uGlobalDay.value = day;
    dayUniforms.uShowNight.value = showNight;
    dayUniforms.uHour.value = (((tick / HOURS_PER_DAY) % 1) + 1) % 1;
    dayUniforms.uSinDec.value = Math.sin(dec);
    dayUniforms.uCosDec.value = Math.cos(dec);

    this.dome.position.copy(camera.position);
    this.dome.scale.setScalar(camera.far * 0.5);
    this.stars.position.copy(camera.position);
    this.stars.scale.setScalar(camera.far * 0.5);
    (this.stars.material as THREE.PointsMaterial).opacity = night * (1 - rain);
    this.stars.visible = night > 0.02;
    if (this.clouds) {
      // Les nuages ne gênent pas la vue de près.
      this.cloudU.uFade.value = smooth(22, 70, dist) * (1 - this.veil);
      this.clouds.visible = this.cloudU.uFade.value > 0.01;
      this.clouds.position.x = cx;
    }
  }

  private readonly side = new THREE.Vector3();
  private readonly rise = new THREE.Vector3();
  /** La carte d'ombre avance d'un point entier à la fois : le bord des ombres ne grouille pas quand on se déplace. */
  private steady(at: THREE.Vector3, step: number): void {
    this.side.set(this.dir.z, 0, -this.dir.x).normalize();
    this.rise.crossVectors(this.dir, this.side);
    for (const axis of [this.side, this.rise]) {
      const d = at.dot(axis);
      at.addScaledVector(axis, Math.round(d / step) * step - d);
    }
  }

  dispose(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
    this.sun.shadow.map?.dispose();
  }
}
