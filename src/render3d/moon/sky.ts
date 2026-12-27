import * as THREE from 'three';

/** La Terre vue de la Lune : la vraie planète de la partie, ses nuages, et ses villes allumées du côté de la nuit. */
export interface City {
  /** De 0 à 1, sur la carte. */
  u: number;
  v: number;
  size: number;
}
export function makeEarth(map: HTMLCanvasElement | null, cities: City[], fine: boolean) {
  const day = new THREE.CanvasTexture(map ?? plain()), night = new THREE.CanvasTexture(lights(cities)), sky = new THREE.CanvasTexture(clouds());
  day.colorSpace = THREE.SRGBColorSpace;
  for (const t of [day, night, sky]) (t.wrapS = THREE.RepeatWrapping), (t.anisotropy = 4);
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDay: { value: day }, tNight: { value: night }, tSky: { value: sky }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uTurn: { value: 0 }, uDrift: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec2 vUv; void main() { vN = normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDay, tNight, tSky; uniform vec3 uSun; uniform float uTurn, uDrift; varying vec3 vN; varying vec2 vUv;
      void main() {
        vec3 n = normalize(vN);
        vec2 uv = vec2(fract(vUv.x + uTurn), vUv.y);
        float d = dot(n, uSun), lit = smoothstep(-0.08, 0.32, d), rim = pow(1.0 - max(0.0, n.z), 3.0);
        float c = texture2D(tSky, vec2(fract(vUv.x + uTurn * 1.0 + uDrift), vUv.y)).r;
        vec3 land = texture2D(tDay, uv).rgb;
        vec3 col = mix(land * 1.05, vec3(0.92, 0.95, 1.0), c * 0.82) * (0.012 + 1.25 * lit);
        col += texture2D(tNight, uv).rgb * vec3(1.6, 1.05, 0.5) * (1.0 - smoothstep(-0.12, 0.12, d)) * (1.0 - 0.6 * c);
        col += vec3(0.16, 0.42, 0.95) * rim * (0.05 + 0.9 * lit);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, fine ? 48 : 32, fine ? 32 : 22), mat);
  // L'air, vu de loin : un mince trait bleu.
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.16, 64, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uSun: mat.uniforms.uSun },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uSun; varying vec2 vP; void main() { float r = length(vP), k = pow(max(0.0, 1.0 - (r - 0.98) / 0.18), 2.6); float l = 0.18 + 0.82 * smoothstep(-0.5, 0.7, dot(vP / r, uSun.xy) + 0.35 * uSun.z); gl_FragColor = vec4(vec3(0.2, 0.46, 1.0) * k * l * 0.7, 1.0); }',
  }));
  mesh.frustumCulled = halo.frustumCulled = false;
  let R = 1;
  return {
    mesh, halo,
    place(x: number, y: number, z: number, r: number): void {
      R = r;
      mesh.position.set(x, y, z);
      halo.position.set(x, y, z - 1);
      mesh.scale.setScalar(r);
      halo.scale.setScalar(r);
    },
    sun: (x: number, y: number, z: number) => void mat.uniforms.uSun.value.set(x, y, z).normalize(),
    turn: (days: number) => void ((mat.uniforms.uTurn.value = -(days % 1)), (mat.uniforms.uDrift.value = (days * 0.013) % 1)),
    at(x: number, y: number, seen: (v: THREE.Vector3) => { x: number; y: number }): boolean {
      const c = seen(mesh.getWorldPosition(new THREE.Vector3())), e = seen(mesh.localToWorld(new THREE.Vector3(1, 0, 0)));
      return R > 0 && Math.hypot(c.x - x, c.y - y) < Math.hypot(e.x - c.x, e.y - c.y);
    },
    dispose(): void {
      for (const t of [day, night, sky]) t.dispose();
      for (const m of [mesh, halo]) (m.geometry.dispose(), m.material.dispose());
    },
  };
}
function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  (c.width = w), (c.height = h);
  return [c, c.getContext('2d')!];
}
function plain(): HTMLCanvasElement {
  const [c, g] = sheet(8, 4);
  g.fillStyle = '#2f5f86';
  g.fillRect(0, 0, 8, 4);
  return c;
}
function lights(cities: City[]): HTMLCanvasElement {
  const [c, g] = sheet(1024, 512);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 512);
  g.globalCompositeOperation = 'lighter';
  for (const t of cities) {
    const r = 3 + 7 * t.size, x = t.u * 1024, y = t.v * 512, f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, `rgba(255,255,255,${0.5 + 0.5 * t.size})`);
    f.addColorStop(0.35, `rgba(255,255,255,${0.16 + 0.2 * t.size})`);
    f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = f;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  return c;
}
/** Des nuages en bandes et en virgules. */
function clouds(): HTMLCanvasElement {
  const [c, g] = sheet(512, 256);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 256);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 46; k++) {
    const lat = (r() + r()) / 2, y = 20 + 216 * (r() < 0.5 ? 0.18 + lat * 0.25 : 0.6 + lat * 0.28);
    let x = r() * 512, h = y;
    const n = 14 + Math.floor(r() * 26), bend = (r() - 0.5) * 0.9, a = 0.05 + 0.09 * r();
    for (let j = 0; j < n; j++) {
      const q = (4 + 9 * r()) * (1 - Math.abs(j / n - 0.4));
      for (const o of [-512, 0, 512]) {
        g.fillStyle = `rgba(255,255,255,${a})`;
        g.beginPath();
        g.ellipse(x + o + (r() - 0.5) * 6, h + (r() - 0.5) * 6, q * 1.7, q * 0.7, bend, 0, 7);
        g.fill();
      }
      x += 5 + 3 * r();
      h += bend * 4 * Math.sin((j / n) * 3);
    }
  }
  return c;
}

export function makeStars(n: number): THREE.Points {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let s = 91;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    // Une bande plus serrée, en travers du ciel.
    const band = i % 3 === 0, x = r() * 2 - 1, y = band ? 0.5 * x + 0.28 + (r() + r() - 1) * 0.24 : r() * 2 - 1, b = band ? 0.12 + 0.3 * r() : 0.14 + 0.9 * r() ** 5, w = r();
    pos.set([x, y, 0], 3 * i);
    col.set([b * (0.82 + 0.18 * w), b * 0.9, b * (1.06 - 0.24 * w)], 3 * i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  p.frustumCulled = false;
  return p;
}
