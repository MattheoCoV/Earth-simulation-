import * as THREE from 'three';
import type { PeopleView, TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Line } from '../modern/lines';
import { flights, poseAt, trackOf, type Flight, type Rolling, type Track } from '../modern/tracks';
import { sizeOfMonument } from '../render/civic';
import type { Monument } from '../society/monuments';
import { BLADE, YARD_TURN, bladeTurn } from '../render/mills';
import { bursts, mushroom, warFlights } from '../modern/battlefield';
import { SCAR_YEARS } from '../modern/warfare';
import { CABLE, alive, cabins, paintOf, traffic } from '../render/modern-map';
import { TURBINES, ventsOf } from '../render/modern-shapes';
import { avenues, streetLamps } from '../render/avenues';
import { villagePlan } from '../render/village';
import type { Waterways } from '../world/waterways';
import { Batch, drapeGlow, merge, tint } from './batch';
import { radialTexture } from './camp3d';
import type { Heights } from './heights';
import { terrace } from './mills3d';

type RGB = [number, number, number];
/** Le profil d'une voie : des points serrés et la hauteur du tablier, qui passe les rivières sur des piles. */
interface Deck {
  d: number[];
  h: number[];
  /** Au-dessus de l'eau. */
  wet: boolean[];
}
const STEP = 0.045;

/**
 * Les temps modernes en relief : rails, ponts de fer, autoroutes, fils, trains, voitures et avions, fumées, pales des éoliennes,
 * et la lumière des villes la nuit. Les mêmes tracés et les mêmes horaires que sur la carte (voir modern/tracks.ts).
 */
export class Modern3D {
  readonly group = new THREE.Group();
  private readonly box: Batch;
  private readonly rod: Batch;
  private readonly rotor: Batch;
  private readonly halo: Batch;
  private readonly smoke: Batch;
  private readonly batches: Batch[];
  private readonly ribbons = new Map<string, { mesh: THREE.Object3D; used: number }>();
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  private readonly wireMat = new THREE.LineBasicMaterial({ color: 0x2c2826, transparent: true, opacity: 0.75 });
  private readonly glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  private readonly glows = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; key: string; used: number }>();
  private readonly scars = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; key: string; used: number }>();
  private readonly decks = new WeakMap<Track, Deck>();
  private frame = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly face = new THREE.Vector3(0, 0, 1);
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly W: number, private readonly heights: Heights, private readonly water: Waterways, shadows: boolean) {
    const solid = new THREE.MeshLambertMaterial({ vertexColors: true }), white = (g: THREE.BufferGeometry) => tint(g, 255, 255, 255);
    // Une caisse de côté 1 posée sur le sol, longue selon +x ; et un cylindre couché, du même gabarit.
    this.box = new Batch(white(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), solid, 9000, shadows);
    this.rod = new Batch(white(new THREE.CylinderGeometry(0.5, 0.5, 1, 10).rotateZ(Math.PI / 2).translate(0, 0.5, 0)), solid, 400, shadows);
    const blades = [0, 1, 2].map((k) => white(new THREE.BoxGeometry(BLADE, 0.034, 0.014).translate(BLADE / 2, 0, 0).rotateZ((k * Math.PI * 2) / 3)));
    this.rotor = new Batch(merge(blades), solid, 128, shadows);
    const soft = radialTexture();
    this.halo = new Batch(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, map: soft }), 3000);
    const smokeMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0x8a837c, map: soft });
    smokeMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= vColor.r;\ndiffuseColor.rgb *= vColor.g;');
    };
    this.smoke = new Batch(new THREE.PlaneGeometry(1, 1), smokeMat, 2600);
    this.halo.mesh.renderOrder = 5;
    this.smoke.mesh.renderOrder = 4;
    this.batches = [this.box, this.rod, this.rotor, this.halo, this.smoke];
    for (const b of this.batches) this.group.add(b.mesh);
  }

  /** Une caisse : longueur, hauteur, largeur, tournée vers (dx, dy). */
  private crate(x: number, h: number, y: number, dx: number, dy: number, L: number, H: number, w: number, c: RGB, along = 0, across = 0, batch = this.box): void {
    this.q.setFromAxisAngle(this.up, Math.atan2(-dy, dx));
    this.p.set(x + dx * along - dy * across, h, y + dy * along + dx * across);
    batch.add(this.m.compose(this.p, this.q, this.s.set(L, H, w)), ...c);
  }

  private deckOf(t: Track): Deck {
    let k = this.decks.get(t);
    if (k) return k;
    const n = Math.max(2, Math.ceil(t.len / STEP)), d: number[] = [], h: number[] = [], wet: boolean[] = [];
    for (let j = 0; j <= n; j++) {
      const at = (j / n) * t.len, p = poseAt(t, at);
      d.push(at);
      wet.push(this.water.isWet(p.x, p.y, 0.004) || this.water.inSea(p.x, p.y));
      h.push(Math.max(0.004, this.heights.at(p.x, p.y)));
    }
    // Au-dessus de l'eau, le tablier va d'une berge à l'autre.
    for (let j = 0; j <= n; j++) {
      if (!wet[j]) continue;
      let end = j;
      while (end <= n && wet[end]) end++;
      const a = h[Math.max(0, j - 1)], b = h[Math.min(n, end)];
      for (let i = j; i < end; i++) h[i] = Math.max(0.028, a + ((b - a) * (i - j + 1)) / (end - j + 1)) + 0.012;
      j = end;
    }
    // Une voie ne suit pas chaque bosse : on la lisse un peu, sans jamais passer sous l'herbe.
    const flat = h.map((v, j) => Math.max(v, (h[Math.max(0, j - 2)] + h[Math.max(0, j - 1)] + v + h[Math.min(n, j + 1)] + h[Math.min(n, j + 2)]) / 5));
    this.decks.set(t, (k = { d, h: flat, wet }));
    return k;
  }
  private height(t: Track, d: number): number {
    const k = this.deckOf(t), f = Math.max(0, Math.min(k.d.length - 1.001, (d / t.len) * (k.d.length - 1))), j = Math.floor(f);
    return k.h[j] + (k.h[j + 1] - k.h[j]) * (f - j);
  }

  /** Une vieille route qui longe la mer ou passe un gué : les voitures y roulent sur une digue de pierre. */
  private causeway(t: Track, wrap: (x: number) => number, near: (x: number, y: number) => boolean): void {
    const k = this.deckOf(t);
    k.wet.forEach((wet, j) => {
      if (!wet) return;
      const p = poseAt(t, k.d[j]);
      if (!near(p.x, p.y)) return;
      const x = wrap(p.x), L = (t.len / (k.d.length - 1)) * 1.06;
      this.crate(x, k.h[j] - 0.045, p.y, p.dx, p.dy, L, 0.048, 0.07, [146, 134, 116]);
      for (const e of [-0.5, 0.5]) this.crate(x, k.h[j] + 0.002, p.y, p.dx, p.dy, L, 0.009, 0.008, [172, 160, 140], 0, e * 0.07);
    });
  }

  /** Des rubans posés le long d'une voie : [écart au milieu, demi-largeur, hauteur, couleur]. */
  private ribbon(t: Track, bands: [number, number, number, RGB][], from: number, to: number): THREE.BufferGeometry {
    const k = this.deckOf(t), pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
    for (const [off, half, lift, rgb] of bands) {
      c.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
      let last = -1;
      for (let j = 0; j < k.d.length; j++) {
        if (k.d[j] < from || k.d[j] > to) continue;
        const p = poseAt(t, k.d[j]), v = pos.length / 3;
        for (const e of [-1, 1]) {
          const x = p.x - p.dy * (off + e * half), y = p.y + p.dx * (off + e * half);
          // Chaque bord touche le sol de son côté, sauf sur un pont.
          pos.push(x, (k.wet[j] ? k.h[j] : Math.max(k.h[j], this.heights.at(x, y))) + lift, y);
          col.push(c.r, c.g, c.b);
        }
        if (last >= 0) idx.push(last, last + 1, v, v, last + 1, v + 1);
        last = v;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }

  /** Les fils, d'un poteau à l'autre, avec leur ventre. */
  private wires(t: Track, to: number): THREE.BufferGeometry {
    const pos: number[] = [], n = Math.floor(to / POLE_GAP);
    for (let k = 0; k < n; k++)
      for (const e of [-0.014, 0.014]) {
        const at = (f: number): [number, number, number] => {
          const p = poseAt(t, (k + f) * POLE_GAP, false, e);
          const h0 = this.height(t, k * POLE_GAP), h1 = this.height(t, (k + 1) * POLE_GAP);
          return [p.x, h0 + (h1 - h0) * f + POLE * 0.9 - 0.1 * POLE_GAP * 4 * f * (1 - f), p.y];
        };
        for (let j = 0; j < 4; j++) pos.push(...at(j / 4), ...at((j + 1) / 4));
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeBoundingSphere();
    return g;
  }

  private lay(l: Line, t: Track): void {
    const done = Math.round(l.built * 20) / 20 * t.len, key = `${l.kind}/${l.a}-${l.b}/${t.len.toFixed(3)}/${t.path[0].map((v) => v.toFixed(2)).join()}/${done.toFixed(2)}/${l.cut}`;
    let r = this.ribbons.get(key);
    if (!r) {
      const parts = l.cut ? [[0, 0.42 * t.len], [0.58 * t.len, t.len]] : [[0, done]], group = new THREE.Group();
      for (const [a, b] of parts) {
        if (l.kind === 'fil') {
          if (!a) group.add(new THREE.LineSegments(this.wires(t, b), this.wireMat));
          continue;
        }
        const bands: [number, number, number, RGB][] = l.kind === 'rail'
          ? [[0, 0.03, 0.003, [126, 116, 104]], [-0.0105, 0.0024, 0.0085, [186, 188, 194]], [0.0105, 0.0024, 0.0085, [186, 188, 194]]]
          : [[0, 0.046, 0.003, [142, 140, 134]], [0, 0.04, 0.0045, [72, 72, 77]], [0, 0.004, 0.0065, [150, 152, 138]], [-0.0375, 0.0011, 0.006, [226, 224, 214]], [0.0375, 0.0011, 0.006, [226, 224, 214]]];
        group.add(new THREE.Mesh(this.ribbon(t, bands, a, b), this.mat));
      }
      for (const c of group.children) c.receiveShadow = l.kind !== 'fil';
      this.ribbons.set(key, (r = { mesh: group, used: 0 }));
      this.group.add(group);
    }
    r.used = this.frame;
    r.mesh.visible = true;
  }

  update(o: { v: PeopleView; waters: Waterways; cx: number; cy: number; dist: number; zoom: number; time: number; tick: number; night: number; facing: THREE.Quaternion }): void {
    const { v, cx, cy, W, time, night } = { ...o, W: this.W };
    this.frame++;
    for (const b of this.batches) b.begin();
    const reach = Math.max(5, o.dist * 2.6), wrap = (x: number) => x - Math.round((x - cx) / W) * W, near = (x: number, y: number, more = 0) => Math.abs(wrap(x) - cx) < reach + more && Math.abs(y - cy) < reach + more;
    const sprite = (b: Batch, x: number, h: number, y: number, size: number) => this.m.compose(this.p.set(x, h, y), o.facing, this.s.setScalar(size)) && b;
    const halo = (x: number, h: number, y: number, size: number, k: number, c: RGB = [255, 206, 130]) => sprite(this.halo, x, h, y, size).add(this.m, c[0] * k, c[1] * k, c[2] * k);
    const puff = (x: number, h: number, y: number, size: number, alpha: number, light: number) => sprite(this.smoke, x, h, y, size).addRaw(this.m, alpha, light, 0);

    // --- Les voies ---
    for (const l of v.lines) {
      if (l.kind === 'fibre' || !alive(l, v.tribes) || l.built < 0.03) continue;
      const A = v.tribes[l.a], B = v.tribes[l.b];
      if (o.dist > 40 || (!near(A.campX, A.campY, 12) && !near(B.campX, B.campY, 12))) continue;
      const t = trackOf(l, v.tribes, v.monuments, W, o.waters);
      this.lay(l, t);
      if (o.zoom < 34) continue;
      const close = Math.max(3, o.dist * 1.8), to = l.built * t.len, here = (x: number, y: number) => Math.abs(wrap(x) - cx) < close && Math.abs(y - cy) < close;
      if (l.kind === 'fil') {
        for (let d = 0; d <= to; d += POLE_GAP) {
          const p = poseAt(t, d);
          if (!here(p.x, p.y)) continue;
          const h = this.height(t, d), x = wrap(p.x);
          this.crate(x, h, p.y, p.dx, p.dy, 0.006, POLE, 0.006, [92, 70, 48]);
          this.crate(x, h + POLE * 0.86, p.y, p.dx, p.dy, 0.005, 0.005, 0.036, [92, 70, 48]);
        }
        continue;
      }
      const gap = l.kind === 'rail' ? 0.024 : 0.075, k = this.deckOf(t);
      for (let d = gap / 2; d < to; d += gap) {
        if (l.cut && Math.abs(d / t.len - 0.5) < 0.08) continue;
        const p = poseAt(t, d);
        if (!here(p.x, p.y)) continue;
        const h = this.height(t, d), x = wrap(p.x);
        if (l.kind === 'rail') this.crate(x, h + 0.003, p.y, p.dx, p.dy, 0.0095, 0.0035, 0.036, [88, 66, 46]);
        else for (const e of [-0.021, 0.021]) this.crate(x, h + 0.0045, p.y, p.dx, p.dy, 0.03, 0.002, 0.0022, [222, 220, 208], 0, e);
      }
      // Les ponts : un tablier, des piles, et une charpente de fer pour les trains.
      k.wet.forEach((wet, j) => {
        if (!wet || k.d[j] > to) return;
        const p = poseAt(t, k.d[j]), wide = l.kind === 'rail' ? 0.062 : 0.098, steel: RGB = l.kind === 'rail' ? [112, 70, 58] : [168, 166, 160];
        if (!here(p.x, p.y)) return;
        const x = wrap(p.x);
        this.crate(x, k.h[j] - 0.012, p.y, p.dx, p.dy, STEP * 1.05, 0.013, wide, steel);
        for (const e of [-0.5, 0.5]) {
          this.crate(x, k.h[j] + 0.03, p.y, p.dx, p.dy, STEP * 1.05, 0.005, 0.005, steel, 0, e * wide);
          this.crate(x, k.h[j], p.y, p.dx, p.dy, 0.005, 0.032, 0.005, steel, 0, e * wide);
        }
        if (j % 4 === 1) this.crate(x, k.h[j] - 0.1, p.y, p.dx, p.dy, 0.02, 0.09, wide * 0.8, [150, 142, 130]);
      });
    }
    // --- Ce qui roule ---
    if (o.zoom >= 26)
      for (const list of traffic(v, W, o.waters, time)) {
        if (list.old && list.length && list.track) this.causeway(list.track, wrap, near);
        for (const r of list) if (near(r.x, r.y)) this.vehicle(r, wrap(r.x), list.track ? this.height(list.track, r.d) + 0.004 : Math.max(0, this.heights.at(wrap(r.x), r.y)) + 0.004, time, night, puff, halo);
      }

    // --- Ce qui vole ---
    for (const f of flights(v.monuments, W, time)) if (near(f.x, f.y)) this.plane(f, wrap(f.x), f.jet ? [240, 240, 238] : paintOf(f.tone), f.jet ? [208, 212, 216] : [222, 204, 164], paintOf(f.tone), night, time, halo);

    // --- La guerre vue d'en haut : avions, drones, fusées, obus, et là où la bombe est tombée ---
    for (const f of warFlights(v, W, time, o.tick)) {
      if (!near(f.x, f.y)) continue;
      const x = wrap(f.x), h = Math.max(0, this.heights.at(x, f.y)) + 0.05 + f.alt;
      if (f.sort === 'avion' || f.sort === 'jet') {
        this.plane(f, x, f.paint, [f.paint[0] * 0.8, f.paint[1] * 0.8, f.paint[2] * 0.8], f.paint, night, time, halo);
      } else if (f.sort === 'drone') {
        for (const e of [-1, 1]) this.crate(x, h, f.y, (f.dx - e * f.dy) * 0.707, (f.dy + e * f.dx) * 0.707, 0.055, 0.005, 0.006, [52, 54, 58]);
        for (const a of [-1, 1]) for (const b of [-1, 1]) this.crate(x, h + 0.007, f.y, f.dx, f.dy, 0.024, 0.002, 0.024, [190, 194, 200], a * 0.02, b * 0.02);
        this.crate(x, h - 0.004, f.y, f.dx, f.dy, 0.022, 0.012, 0.014, f.paint);
        halo(x, h, f.y, 0.03, 0.4 + 0.5 * Math.max(0, Math.sin(time / 150)), [255, 80, 70]);
      } else {
        for (let k = 0; k < 9; k++) puff(x - f.dx * k * 0.06, h + k * 0.075, f.y - f.dy * k * 0.06, 0.05 + 0.02 * k, 0.5 * (1 - k / 9), 1.7);
        halo(x, h, f.y, 0.22, 1, [255, 200, 120]);
        this.crate(x, h, f.y, f.dx, f.dy, 0.03, 0.09, 0.03, f.paint, 0, 0, this.rod);
      }
    }
    if (o.dist < 30)
      for (const b of bursts(v, time, o.tick)) {
        if (!near(b.x, b.y)) continue;
        const x = wrap(b.x), h = Math.max(0, this.heights.at(x, b.y)), r = b.size;
        if (b.k < 0.2) halo(x, h + r * 0.4, b.y, r * (3.2 + 6 * b.k), 1 - b.k / 0.2, [255, 190, 110]);
        for (let k = 0; k < 7; k++) {
          const a = hash(k + Math.round(b.x * 99), 7) * 6.283, d = r * 0.8 * Math.sqrt(b.k) * hash(k, 8);
          puff(x + Math.cos(a) * d, h + r * (0.2 + 1.5 * b.k * (0.4 + 0.6 * hash(k, 9))), b.y + Math.sin(a) * d, r * (0.5 + 1.1 * b.k), 0.75 * (1 - b.k) ** 1.2, k % 2 ? 0.8 : 1.15);
        }
      }
    for (const b of v.blasts) {
      if (!near(b.x, b.y, 3)) continue;
      const x = wrap(b.x), base = Math.max(0, this.heights.at(x, b.y)), old = (o.tick - b.tick) / (360 * 24 * SCAR_YEARS), c = mushroom(o.tick - b.tick);
      if (old >= 0 && old < 1) this.scar(b.tick + b.tribe, x, b.y, 1.15, 0.8 * (1 - old) ** 1.5);
      if (!c) continue;
      const hot = Math.max(0, 1 - (o.tick - b.tick) / 9), turn = time / 9000, w = c.wide, top = base + c.height;
      for (let k = 0; k < 20; k++) puff(x + Math.cos(k * 0.314) * w * 0.95, base + 0.1, b.y + Math.sin(k * 0.314) * w * 0.95, w * 0.65, 0.5 * c.thick, 1.2);
      for (let k = 0; k < 16; k++) {
        const f = k / 16, h = base + c.height * f;
        puff(x + Math.sin(k * 2.1 + turn) * w * 0.06, h, b.y + Math.cos(k * 1.7 + turn) * w * 0.06, w * (0.62 - 0.22 * Math.sin(f * 3.14)), 0.85 * c.thick, 1.05 + 0.3 * f);
        if (hot > 0) halo(x, h, b.y, w * 0.5, 0.35 * hot, [255, 130, 60]);
      }
      for (let ring = 0; ring < 3; ring++)
        for (let k = 0; k < 18; k++) {
          const a = k * 0.349 + turn * (1 + ring * 0.3), r = w * [0.75, 0.5, 0.2][ring];
          puff(x + Math.cos(a) * r, top + w * [0, 0.2, 0.3][ring] + 0.05 * w * Math.sin(a * 3 + turn * 2), b.y + Math.sin(a) * r, w * 0.72, 0.7 * c.thick, 1.25 + 0.15 * ring);
        }
      if (hot > 0) halo(x, top + 0.1 * w, b.y, w * 2.4, 0.8 * hot, [255, 150, 80]);
      if (c.flash > 0) halo(x, base + 0.4, b.y, 14 * c.flash + 2, 1.6 * c.flash, [255, 250, 236]);
    }

    // --- Les bâtiments : fumée, pales, lumières de la cour ---
    if (o.dist < 22)
      for (const m of v.monuments) {
        if (!m.works || m.built < 0.02 || !near(m.x, m.y)) continue;
        const x = wrap(m.x), size = sizeOfMonument(m), { top: base, low } = terrace(this.heights, x, m.y, size), c = Math.cos(YARD_TURN), n = Math.sin(YARD_TURN), run = m.works.run;
        // La terre rapportée sous la cour, tenue par un mur.
        if (base - low > 0.006) this.crate(x, low - 0.01, m.y, c, -n, 1.9 * size, base - low + 0.009, 1.7 * size, [126, 108, 82]);
        if (m.built < 1 || m.ruin) continue;
        const spot = (px: number, pz: number): [number, number] => [x + (px * c + pz * n) * size, m.y + (pz * c - px * n) * size];
        if (m.works.id === 'eoliennes')
          TURBINES.forEach(([tx, ty, tz], k) => {
            const [px, py] = spot(tx * 0.9, (tz + 0.09) * 0.9);
            this.q.setFromAxisAngle(this.up, YARD_TURN).multiply(this.spin.setFromAxisAngle(this.face, bladeTurn(k, run < 0.05, time)));
            this.rotor.add(this.m.compose(this.p.set(px, base + ty * 0.9 * size, py), this.q, this.s.setScalar(size * 0.9)), 242, 244, 246);
          });
        if (m.works.id === 'echelle') {
          // Le câble de l'échelle du ciel : on n'en voit pas le bout.
          this.crate(x, base + 2.1 * size, m.y, 1, 0, 0.026, 3 * CABLE, 0.026, [236, 234, 226]);
          if (run >= 0.08) for (const a of cabins(time)) this.crate(x, base + 2.1 * size + a * CABLE, m.y, c, -n, 0.05, 0.08, 0.05, v.tribes[m.tribe].color);
        }
        if (run >= 0.08)
          ventsOf(m.culture.tradition, m.works.id).forEach(([px, h, pz, force], j) => {
            if (!force) return;
            const [vx, vy] = spot(px, pz), thick = force * Math.min(1, 0.35 + run), top = base + h * size, puffs = o.dist < 9 ? 12 : 7;
            for (let k = 0; k < puffs; k++) {
              const a = (time / 9000 + k / puffs + hash(j, 5) + m.x) % 1;
              puff(vx + (a * a * 1.7 + 0.05 * Math.sin(k * 2.1)) * size, top + (a * 1.35 - 0.35 * a * a) * size, vy + 0.05 * Math.cos(k * 1.7) * size, (0.1 + 0.6 * a) * size * (0.7 + 0.5 * thick), 0.62 * thick * (1 - a) * Math.min(1, a * 9), 0.62);
            }
          });
      }

    // --- Les villes ---
    for (const t of v.tribes) {
      const g = t.modern;
      if (t.population <= 0 || !g.open || !near(t.campX, t.campY, t.reach)) continue;
      const x = wrap(t.campX), y = t.campY;
      if (g.light > 0.04 && night > 0.05) {
        // De loin, une ville est une tache de lumière ; dans la rue, ce sont les réverbères qui éclairent, et l'on revoit la nuit entre eux.
        this.cityGlow(t, x, night * Math.min(1, g.light) * Math.min(1, 0.3 + o.dist / 14), g.electric);
        if (o.dist < 9) this.lamps(t, x, v.tribes, v.monuments, o.waters, night * Math.min(1, 0.3 + g.light), halo);
      }
      // La brume brune des villes à charbon.
      if (g.smog > 0.14 && o.dist < 26)
        for (let k = 0; k < 16; k++) {
          const a = hash(k, 81) * 6.28, r = Math.sqrt(hash(k, 82)) * (t.reach + 1), drift = Math.sin(time / 14000 + k) * 0.15;
          puff(x + 0.35 + Math.cos(a) * r + drift, 0.28 + this.heights.at(x, y) + 0.22 * hash(k, 83), y + Math.sin(a) * r * 0.86, 1.2 + 0.6 * hash(k, 84), Math.min(0.24, 0.3 * g.smog), 0.95);
        }
    }

    for (const b of this.batches) b.end();
    for (const [key, r] of this.ribbons) {
      if (r.used === this.frame) {
        const mesh = r.mesh.children[0] as THREE.Mesh | undefined, mid = mesh?.geometry.boundingSphere?.center.x ?? cx;
        r.mesh.position.x = Math.round((cx - mid) / W) * W;
        continue;
      }
      r.mesh.visible = false;
      if (this.frame - r.used < 600) continue;
      for (const c of r.mesh.children) (c as THREE.Mesh).geometry.dispose();
      this.group.remove(r.mesh);
      this.ribbons.delete(key);
    }
    for (const g of [...this.glows.values(), ...this.scars.values()]) if (g.used !== this.frame) g.mesh.visible = false;
  }

  /** Un avion : le fuselage, les ailes (deux étages avant les réacteurs), la dérive. */
  private plane(f: Flight, x: number, paint: RGB, wing: RGB, tail: RGB, night: number, time: number, halo: (x: number, h: number, y: number, size: number, k: number, c?: RGB) => void): void {
    const k = (f.jet ? 0.2 : 0.14) * (f.big ?? 1), h = Math.max(0, this.heights.at(x, f.y)) + 0.05 + f.alt;
    this.crate(x, h, f.y, f.dx, f.dy, k, k * 0.11, k * 0.11, paint, 0, 0, this.rod);
    if (f.jet) for (const e of [-1, 1]) for (const [a, b, L] of [[0.02, 0.12, 0.2], [-0.06, 0.26, 0.15], [-0.13, 0.4, 0.1]]) this.crate(x, h + k * 0.03, f.y, f.dx, f.dy, k * L, k * 0.02, k * 0.15, wing, a * k, e * b * k);
    else for (const y of [0, 0.13]) this.crate(x, h + y * k, f.y, f.dx, f.dy, k * 0.16, k * 0.018, k * 0.95, wing, 0.1 * k);
    this.crate(x, h + k * 0.05, f.y, f.dx, f.dy, k * 0.1, k * 0.018, k * 0.34, wing, -0.44 * k);
    this.crate(x, h + k * 0.05, f.y, f.dx, f.dy, k * 0.12, k * 0.17, k * 0.018, tail, -0.43 * k);
    if (night > 0.3) halo(x, h, f.y, 0.05, Math.sin(time / 220) > 0 ? 0.9 : 0.15, [255, 90, 80]);
  }

  /** La terre brûlée, posée sur le relief. */
  private scar(id: number, x: number, y: number, r: number, dark: number): void {
    const key = `${x.toFixed(2)},${y.toFixed(2)}`;
    let g = this.scars.get(id);
    if (!g) {
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, color: 0x241e1c, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= min(1.0, 2.2 * vColor.r);');
      };
      this.scars.set(id, (g = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), mat), mat, key: '', used: 0 }));
      g.mesh.renderOrder = 2;
      this.group.add(g.mesh);
    }
    if (g.key !== key) {
      g.mesh.geometry.dispose();
      g.mesh.geometry = drapeGlow(this.heights, x, y, r);
      g.key = key;
    }
    g.mat.opacity = dark;
    g.used = this.frame;
    g.mesh.visible = true;
  }

  /** Le halo d'une ville éclairée, posé sur le sol. */
  private cityGlow(t: TribeView, x: number, force: number, electric: boolean): void {
    const r = t.reach + 0.55, key = `${x.toFixed(2)},${t.campY.toFixed(2)},${r.toFixed(1)}`;
    let g = this.glows.get(t.id);
    if (!g) {
      const mat = this.glowMat.clone();
      this.glows.set(t.id, (g = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), mat), mat, key: '', used: 0 }));
      g.mesh.renderOrder = 3;
      this.group.add(g.mesh);
    }
    if (g.key !== key) {
      g.mesh.geometry.dispose();
      g.mesh.geometry = drapeGlow(this.heights, x, t.campY, r);
      g.key = key;
    }
    g.mat.color.setRGB(0.5 * force, (electric ? 0.36 : 0.28) * force, (electric ? 0.18 : 0.09) * force, THREE.SRGBColorSpace);
    g.used = this.frame;
    g.mesh.visible = true;
  }

  /** Un réverbère de loin en loin, le long des rues. */
  private lamps(t: TribeView, x: number, tribes: TribeView[], monuments: Monument[], waters: Waterways, force: number, halo: (x: number, h: number, y: number, size: number, k: number, c?: RGB) => void): void {
    const warm: RGB = t.modern.electric ? [255, 196, 118] : [255, 166, 80], at: [number, number][] = [];
    villagePlan(t, waters).lanes.forEach((l, k) => k % 2 === 0 && l.pts.length > 1 && at.push(l.pts[1]));
    for (const [a, b] of [...at, ...streetLamps(avenues(t, tribes, monuments, waters))]) {
      const px = x + a, py = t.campY + b, h = this.heights.at(px, py);
      this.crate(px, h, py, 1, 0, 0.004, 0.062, 0.004, [46, 46, 50]);
      this.crate(px, h + 0.06, py, 1, 0, 0.009, 0.01, 0.009, [255, 226, 160]);
      halo(px, h + 0.064, py, 0.12, 0.5 * force, warm);
    }
  }

  /** Un wagon, une locomotive, une voiture, en quelques caisses. */
  private vehicle(r: Rolling, x: number, h: number, time: number, night: number, puff: (x: number, h: number, y: number, size: number, alpha: number, light: number) => void, halo: (x: number, h: number, y: number, size: number, k: number, c?: RGB) => void): void {
    const { y, dx, dy, tone } = r, put = (L: number, H: number, w: number, c: RGB, lift = 0, along = 0, batch = this.box) => this.crate(x, h + lift, y, dx, dy, L, H, w, c, along, 0, batch);
    const lamp = (at: number, size = 0.07) => night > 0.15 && !r.still && halo(x + dx * at, h + 0.02, y + dy * at, size, 0.9 * night, [255, 240, 205]);
    switch (r.kind) {
      case 'auto':
        put(0.036, 0.009, 0.017, paintOf(tone), 0.004);
        put(0.02, 0.008, 0.015, [86, 108, 120], 0.013, -0.002);
        for (const a of [-0.011, 0.011]) put(0.008, 0.008, 0.019, [30, 30, 32], 0, a);
        return void lamp(0.03);
      case 'camion':
        put(0.04, 0.022, 0.02, [228, 224, 214], 0.006, -0.008);
        put(0.014, 0.018, 0.019, paintOf(tone), 0.004, 0.022);
        for (const a of [-0.022, -0.012, 0.022]) put(0.009, 0.009, 0.021, [30, 30, 32], 0, a);
        return void lamp(0.036);
      case 'loco': {
        put(0.068, 0.008, 0.024, [150, 50, 42], 0.008);
        put(0.044, 0.02, 0.02, [44, 44, 48], 0.014, 0.01, this.rod);
        put(0.02, 0.03, 0.026, [44, 44, 48], 0.014, -0.022);
        put(0.024, 0.004, 0.03, [96, 34, 30], 0.044, -0.022);
        put(0.007, 0.018, 0.007, [30, 30, 32], 0.03, 0.026);
        put(0.007, 0.007, 0.007, [206, 168, 74], 0.032, 0.006);
        for (const a of [-0.02, -0.004, 0.012, 0.027]) put(0.012, 0.013, 0.027, [58, 40, 38], 0, a);
        lamp(0.044, 0.1);
        for (let k = 0; k < 12; k++) {
          const a = (time / 2200 + k / 12) % 1, d = a * 0.5;
          puff(x + dx * (0.026 - d), h + 0.05 + a * 0.16, y + dy * (0.026 - d), 0.024 + 0.1 * a, 0.7 * (1 - a) * Math.min(1, a * 9), 1.45);
        }
        return;
      }
      case 'wagon':
        put(0.066, 0.026, 0.026, tone < 0.5 ? [122, 68, 50] : [80, 96, 78], 0.01);
        put(0.067, 0.007, 0.0265, [48, 46, 48], 0.022);
        put(0.068, 0.004, 0.028, [92, 88, 86], 0.036);
        for (const a of [-0.022, 0.022]) put(0.014, 0.01, 0.024, [38, 36, 38], 0, a);
        return;
      default:
        put(0.071, 0.03, 0.026, tone < 0.5 ? [212, 214, 216] : [62, 102, 134], 0.006);
        put(0.072, 0.008, 0.0265, [48, 56, 70], 0.022);
        if (r.kind === 'motrice') put(0.02, 0.017, 0.022, tone < 0.5 ? [212, 214, 216] : [62, 102, 134], 0.005, 0.043), lamp(0.054, 0.1);
        if (night > 0.2) put(0.07, 0.006, 0.0268, [255, 222, 150], 0.023);
    }
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    for (const r of this.ribbons.values()) for (const c of r.mesh.children) (c as THREE.Mesh).geometry.dispose();
    for (const g of this.glows.values()) g.mesh.geometry.dispose(), g.mat.dispose();
    this.mat.dispose();
    this.wireMat.dispose();
    this.glowMat.dispose();
  }
}
/** Hauteur d'un poteau de télégraphe, et écart entre deux. */
const POLE = 0.085, POLE_GAP = 0.17;
