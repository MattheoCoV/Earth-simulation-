import { BIOMES, Biome } from '../world/biomes';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { LAKE_MIN, RIVER_MIN, computeRivers, type Rivers } from './rivers';
import { makeSprites, type Sprite, type SpriteKind } from './sprites';

/**
 * Les détails du paysage quand on zoome : arbres (feuillus, conifères, acacias), buissons,
 * touffes d'herbe, rochers, dunes, rivières et lacs. Plus on s'approche, plus il y en a.
 *
 * Tout est placé au hasard mais toujours au même endroit (hasard tiré de l'indice de la case),
 * avec une densité qui varie en douceur d'une case à l'autre (pas de lisière carrée) et des clairières.
 * Les saisons (neige, herbe jaunie, brûlis) sont posées par-dessus par le calque du climat.
 *
 * Technique : la carte est découpée en morceaux de 256×256 pixels, dessinés une seule fois
 * pour chaque niveau de zoom et gardés en mémoire ; à chaque image, on ne fait que les recopier.
 */

/** Zoom (pixels par case) à partir duquel les détails apparaissent, et où ils sont complètement visibles. */
export const DETAIL_FROM = 22;
const DETAIL_FULL = 36;
/** Taille d'un morceau (pixels) et niveaux de détail (pixels par case dans les morceaux). */
const CHUNK = 256;
const LODS = [24, 48, 96, 192, 384, 768];
const MAX_CACHE = 140;
/** Temps maximum passé à préparer de nouveaux morceaux à chaque image (ms) : le reste attend l'image suivante. */
const BUDGET_MS = 7;

interface Flora {
  /** Arbres : image, rayon de la couronne (cases), part du sol couverte au maximum. */
  tree?: SpriteKind;
  r?: number;
  cover?: number;
  /** Touffes d'herbe par case. */
  grass?: SpriteKind;
  grassN?: number;
  /** Rochers par case (multiplié par la pierre de la case). */
  rocks?: number;
  dunes?: boolean;
}

const FLORA: Partial<Record<Biome, Flora>> = {
  [Biome.TemperateForest]: { tree: 'broadleaf', r: 0.038, cover: 0.78, grass: 'grass', grassN: 6, rocks: 3 },
  [Biome.Rainforest]: { tree: 'rainforest', r: 0.05, cover: 0.95, rocks: 1 },
  [Biome.TropicalForest]: { tree: 'dryforest', r: 0.042, cover: 0.62, grass: 'grass', grassN: 12, rocks: 2 },
  [Biome.Taiga]: { tree: 'conifer', r: 0.032, cover: 0.7, rocks: 4 },
  [Biome.Savanna]: { tree: 'acacia', r: 0.05, cover: 0.1, grass: 'drygrass', grassN: 40, rocks: 2 },
  [Biome.Grassland]: { tree: 'broadleaf', r: 0.036, cover: 0.06, grass: 'grass', grassN: 50, rocks: 2 },
  [Biome.Shrubland]: { tree: 'bush', r: 0.022, cover: 0.24, grass: 'drygrass', grassN: 18, rocks: 5 },
  [Biome.Tundra]: { tree: 'tundra', r: 0.016, cover: 0.14, grass: 'drygrass', grassN: 14, rocks: 8 },
  [Biome.Desert]: { tree: 'bush', r: 0.014, cover: 0.015, rocks: 5, dunes: true },
  [Biome.Mountain]: { tree: 'conifer', r: 0.028, cover: 0.08, rocks: 18 },
  [Biome.Beach]: { rocks: 1 },
};

const KINDS: SpriteKind[] = ['broadleaf', 'rainforest', 'dryforest', 'conifer', 'acacia', 'bush', 'tundra', 'grass', 'drygrass', 'rock'];

export class DetailLayer {
  /** Vrai s'il reste des morceaux à préparer (il faut redessiner à l'image suivante). */
  pending = false;
  private world: World | null = null;
  private rivers: Rivers | null = null;
  private sprites: Record<SpriteKind, Sprite[]> | null = null;
  private cache = new Map<number, { c: HTMLCanvasElement; used: number }>();
  /**
   * Morceaux libérés, réutilisés au lieu d'en créer de nouveaux : Safari limite la mémoire
   * totale des canvas et ne libère les anciens que tard ; au-delà, plus rien ne se dessine.
   */
  private spare: HTMLCanvasElement[] = [];
  private frameNo = 0;
  // Par case : couverture d'arbres (et maximum autour), type d'arbre, rayon, herbe, rochers, désert.
  private cover = new Float32Array(0);
  private coverMax = new Float32Array(0);
  private treeKind = new Int8Array(0);
  private treeR = new Float32Array(0);
  private grassN = new Float32Array(0);
  private grassKind = new Int8Array(0);
  private rockN = new Float32Array(0);
  private dunes = new Uint8Array(0);
  /** Point (légèrement décalé du centre) par lequel passe la rivière de chaque case. */
  private riverPt = new Float32Array(0);
  private noisePeriod = 1;

  setWorld(world: World): void {
    this.world = world;
    for (const e of this.cache.values()) this.spare.push(e.c);
    this.cache.clear();
    this.rivers = computeRivers(world);
    const { width: W, height: H } = world;
    const n = W * H;
    this.cover = new Float32Array(n);
    this.coverMax = new Float32Array(n);
    this.treeKind = new Int8Array(n).fill(-1);
    this.treeR = new Float32Array(n);
    this.grassN = new Float32Array(n);
    this.grassKind = new Int8Array(n).fill(-1);
    this.rockN = new Float32Array(n);
    this.dunes = new Uint8Array(n);
    this.riverPt = new Float32Array(n * 2);
    this.noisePeriod = Math.round(W * 2.5);
    for (let i = 0; i < n; i++) {
      const x = i % W, y = (i / W) | 0;
      this.riverPt[i * 2] = x + 0.5 + (hash(i, 7001) - 0.5) * 0.55;
      this.riverPt[i * 2 + 1] = y + 0.5 + (hash(i, 7002) - 0.5) * 0.55;
      if (world.elevation[i] < 0) continue;
      const f = FLORA[world.biome[i] as Biome];
      if (!f) continue;
      if (f.tree) {
        // Plus de bois = forêt plus dense ; un peu plus dense là où il pleut plus.
        const jitter = world.wood[i] / 255 / Math.max(0.02, BIOMES[world.biome[i] as Biome].wood);
        this.cover[i] = Math.min(1, (f.cover ?? 0) * jitter * (0.8 + 0.4 * world.moisture[i]));
        this.treeKind[i] = KINDS.indexOf(f.tree);
        this.treeR[i] = f.r ?? 0.04;
      }
      if (f.grass) {
        this.grassN[i] = f.grassN ?? 0;
        this.grassKind[i] = KINDS.indexOf(f.grass);
      }
      this.rockN[i] = (f.rocks ?? 0) * (world.stone[i] / 255);
      this.dunes[i] = f.dunes ? 1 : 0;
    }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let m = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) m = Math.max(m, this.cover[yy * W + ((x + dx + W) % W)]);
        }
        this.coverMax[y * W + x] = m;
      }
  }

  /** Recopie (et prépare au besoin) les morceaux visibles. */
  draw(ctx: CanvasRenderingContext2D, cam: Camera, dpr: number): void {
    this.pending = false;
    const world = this.world;
    if (!world || cam.zoom < DETAIL_FROM) return;
    if (!this.sprites) this.sprites = makeSprites();
    const W = world.width, H = world.height;
    const z = cam.zoom;
    const want = z * dpr;
    // Le niveau de détail le plus proche de la résolution de l'écran.
    let lod = LODS[0];
    for (const l of LODS) if (Math.abs(Math.log(l / want)) < Math.abs(Math.log(lod / want))) lod = l;
    const cs = CHUNK / lod;
    const nX = Math.round(W / cs), nY = Math.ceil(H / cs);
    const x0 = cam.cx - cam.viewW / 2 / z, x1 = cam.cx + cam.viewW / 2 / z;
    const y0 = Math.max(0, cam.cy - cam.viewH / 2 / z), y1 = Math.min(H, cam.cy + cam.viewH / 2 / z);
    const list: [number, number, number][] = [];
    for (let cy = Math.floor(y0 / cs); cy <= Math.min(nY - 1, Math.floor(y1 / cs)); cy++)
      for (let cx = Math.floor(x0 / cs); cx <= Math.floor(x1 / cs); cx++)
        list.push([cx, cy, Math.hypot((cx + 0.5) * cs - cam.cx, (cy + 0.5) * cs - cam.cy)]);
    // Les morceaux proches du centre de l'écran sont préparés en premier.
    list.sort((a, b) => a[2] - b[2]);

    this.frameNo++;
    const t0 = performance.now();
    ctx.save();
    ctx.globalAlpha = smooth(Math.min(1, (z - DETAIL_FROM) / (DETAIL_FULL - DETAIL_FROM)));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Positions arrondies au pixel de l'écran : pas de fente entre deux morceaux.
    const px = (v: number) => Math.round(v * dpr) / dpr;
    for (const [cx, cy] of list) {
      const wcx = ((cx % nX) + nX) % nX;
      const key = (LODS.indexOf(lod) * 4096 + cy) * 65536 + wcx;
      let e = this.cache.get(key);
      if (!e && performance.now() - t0 < BUDGET_MS) {
        e = { c: this.renderChunk(lod, wcx, cy), used: 0 };
        this.cache.set(key, e);
      }
      const sx = px(cam.viewW / 2 + (cx * cs - cam.cx) * z), sy = px(cam.viewH / 2 + (cy * cs - cam.cy) * z);
      const ex = px(cam.viewW / 2 + ((cx + 1) * cs - cam.cx) * z), ey = px(cam.viewH / 2 + ((cy + 1) * cs - cam.cy) * z);
      if (e) {
        e.used = this.frameNo;
        ctx.drawImage(e.c, sx, sy, ex - sx, ey - sy);
        continue;
      }
      this.pending = true;
      // En attendant : le même endroit à un autre niveau de détail, s'il est prêt.
      const li = LODS.indexOf(lod);
      const p = li > 0 ? this.cache.get(((li - 1) * 4096 + (cy >> 1)) * 65536 + (wcx >> 1)) : undefined;
      if (p) {
        p.used = this.frameNo;
        const half = CHUNK / 2;
        ctx.drawImage(p.c, (wcx & 1) * half, (cy & 1) * half, half, half, sx, sy, ex - sx, ey - sy);
      } else if (li < LODS.length - 1) {
        const kids = [0, 1, 2, 3].map((q) => this.cache.get(((li + 1) * 4096 + cy * 2 + (q >> 1)) * 65536 + wcx * 2 + (q & 1)));
        if (kids.every((c) => c)) {
          const mx = (sx + ex) / 2, my = (sy + ey) / 2;
          kids.forEach((c, q) => {
            c!.used = this.frameNo;
            ctx.drawImage(c!.c, q & 1 ? mx : sx, q >> 1 ? my : sy, (ex - sx) / 2, (ey - sy) / 2);
          });
        }
      }
    }
    ctx.restore();

    if (this.cache.size > MAX_CACHE) {
      const old = [...this.cache.entries()].filter(([, v]) => v.used < this.frameNo).sort((a, b) => a[1].used - b[1].used);
      for (let k = 0; k < old.length && this.cache.size > MAX_CACHE * 0.8; k++) {
        this.spare.push(old[k][1].c);
        this.cache.delete(old[k][0]);
      }
    }
  }

  /** Dessine un morceau : la zone [X0, X0 + cs[ × [Y0, Y0 + cs[ de la carte, à `lod` pixels par case. */
  private renderChunk(lod: number, wcx: number, cy: number): HTMLCanvasElement {
    const world = this.world!;
    const W = world.width, H = world.height;
    const cs = CHUNK / lod;
    const X0 = wcx * cs, Y0 = cy * cs, X1 = X0 + cs, Y1 = Y0 + cs;
    let c = this.spare.pop();
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = CHUNK;
    }
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.lineCap = 'butt';
    g.lineJoin = 'miter';
    g.clearRect(0, 0, CHUNK, CHUNK);
    g.setTransform(lod, 0, 0, lod, -X0 * lod, -Y0 * lod);
    const minR = 3.2 / lod; // rien de plus petit que ~3 pixels
    const inside = (x: number, y: number, r: number) => x + r > X0 && x - r < X1 && y + r > Y0 && y - r < Y1;
    const sprites = this.sprites!;
    const stamp = (s: Sprite, x: number, y: number, r: number) => {
      const k = r / s.unit;
      g.drawImage(s.img, x - s.ax * k, y - s.ay * k, s.img.width * k, s.img.height * k);
    };
    const tiles = (margin: number, f: (i: number, tx: number, ty: number) => void) => {
      for (let ty = Math.max(0, Math.floor(Y0 - margin)); ty <= Math.min(H - 1, Math.floor(Y1 + margin)); ty++)
        for (let tx = Math.floor(X0 - margin); tx <= Math.floor(X1 + margin); tx++) f(ty * W + (((tx % W) + W) % W), tx, ty);
    };

    // 1. Rivières et lacs.
    this.drawWater(g, lod, X0, Y0, X1, Y1);

    // 2. Dunes (seulement d'assez près).
    if (lod >= 96) {
      g.lineCap = 'round';
      tiles(0.4, (i, tx, ty) => {
        if (!this.dunes[i]) return;
        for (let k = 0; k < 4; k++) {
          const x = tx + hash(i, 100 + k), y = ty + hash(i, 200 + k), w = 0.12 + hash(i, 300 + k) * 0.14;
          if (!inside(x, y, w) || this.elevAt(x, y) < 14) continue;
          g.lineWidth = Math.max(1.2 / lod, 0.012);
          g.strokeStyle = 'rgba(255,238,200,0.45)';
          g.beginPath();
          g.ellipse(x, y, w, w * 0.45, -0.3, Math.PI * 1.1, Math.PI * 1.9);
          g.stroke();
          g.strokeStyle = 'rgba(130,96,56,0.28)';
          g.beginPath();
          g.ellipse(x + 0.012, y + 0.016, w, w * 0.45, -0.3, Math.PI * 1.1, Math.PI * 1.9);
          g.stroke();
        }
      });
    }

    // 3. Rochers (là où il y a de la pierre ; beaucoup en montagne).
    if (lod >= 48) {
      tiles(0.1, (i, tx, ty) => {
        const n = this.rockN[i];
        if (n <= 0) return;
        const count = Math.floor(n + hash(i, 400));
        for (let k = 0; k < count; k++) {
          const x = tx + hash(i, 500 + k), y = ty + hash(i, 600 + k);
          const r = Math.max(minR * 0.8, 0.012 + hash(i, 700 + k) * 0.022);
          if (!inside(x, y, r * 1.6) || this.elevAt(x, y) < 3) continue;
          const set = sprites.rock;
          stamp(set[(hash(i, 800 + k) * set.length) | 0], x, y, r);
        }
      });
    }

    // 4. Touffes d'herbe (seulement de près : sinon ce ne serait que du bruit).
    if (lod >= 192) {
      tiles(0.05, (i, tx, ty) => {
        const n = this.grassN[i];
        if (n <= 0 || this.grassKind[i] < 0) return;
        const set = sprites[KINDS[this.grassKind[i]]];
        const count = Math.floor(n * (lod >= 384 ? 1 : 0.5));
        for (let k = 0; k < count; k++) {
          const x = tx + hash(i, 900 + k), y = ty + hash(i, 1900 + k);
          const r = 0.011 + hash(i, 2900 + k) * 0.006;
          if (!inside(x, y, r * 2.5) || this.elevAt(x, y) < 14) continue;
          stamp(set[(hash(i, 3900 + k) * set.length) | 0], x, y, r);
        }
      });
    }

    // 5. Arbres et buissons : densité lissée entre les cases, avec des clairières.
    tiles(0.15, (i, tx, ty) => {
      const cmax = this.coverMax[i];
      if (cmax <= 0.004) return;
      let kind = this.treeKind[i];
      let baseR = this.treeR[i];
      if (kind < 0) {
        // Case sans arbres (plage…) au bord d'une forêt : on prend le type de la voisine.
        const j = this.bestNeighbour(i);
        if (j < 0) return;
        kind = this.treeKind[j];
        baseR = this.treeR[j];
      }
      const R = Math.max(baseR, minR);
      const count = Math.min(400, Math.ceil(cmax / (Math.PI * R * R)));
      const set = sprites[KINDS[kind]];
      for (let k = 0; k < count; k++) {
        const x = tx + hash(i, 5000 + k), y = ty + hash(i, 15000 + k);
        const r = R * (0.75 + hash(i, 25000 + k) * 0.5);
        if (!inside(x, y, r * 1.7)) continue;
        const want = this.coverAt(x, y) * (0.45 + 1.1 * this.noise(x * 2.5, y * 2.5));
        if (hash(i, 35000 + k) * cmax >= want || this.elevAt(x, y) < 16) continue;
        stamp(set[(hash(i, 45000 + k) * set.length) | 0], x, y, r);
      }
    });
    return c;
  }

  /** Rivières (courbes qui s'élargissent vers l'aval) et lacs dans les cuvettes. */
  private drawWater(g: CanvasRenderingContext2D, lod: number, X0: number, Y0: number, X1: number, Y1: number): void {
    const world = this.world!, rv = this.rivers!;
    const W = world.width, H = world.height;
    const P = this.riverPt;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const minW = 1.1 / lod;
    // Coordonnées « dépliées » d'un point de case, près de la case de référence tx.
    const pt = (j: number, tx: number): [number, number] => {
      let x = P[j * 2];
      while (x - tx > W / 2) x -= W;
      while (tx - x > W / 2) x += W;
      return [x, P[j * 2 + 1]];
    };
    const width = (flow: number) => Math.max(minW, Math.min(0.11, 0.008 + 0.0045 * Math.sqrt(flow)));
    const strokes: { w: number; path: () => void }[] = [];
    const lakes: [number, number, number, number][] = [];
    for (let ty = Math.max(0, Math.floor(Y0) - 2); ty <= Math.min(H - 1, Math.floor(Y1) + 2); ty++) {
      for (let tx = Math.floor(X0) - 2; tx <= Math.floor(X1) + 2; tx++) {
        const i = ty * W + (((tx % W) + W) % W);
        const f = rv.flow[i];
        if (world.elevation[i] < 0) continue;
        const d = rv.down[i];
        if (d < 0) {
          if (f >= LAKE_MIN) lakes.push([...pt(i, tx), Math.min(0.42, 0.1 + 0.03 * Math.sqrt(f - LAKE_MIN + 1)), i]);
          continue;
        }
        if (f < RIVER_MIN) continue;
        const [ax, ay] = pt(i, tx);
        const [bx, by] = pt(d, tx);
        const w = width(f);
        if (world.elevation[d] < 0) {
          // Embouchure : jusqu'à la côte, puis un peu dans la mer.
          const e0 = world.elevation[i], e1 = world.elevation[d];
          const t = Math.min(1, e0 / Math.max(1, e0 - e1) + 0.25);
          strokes.push({ w, path: () => (g.moveTo((ax + bx) / 2, (ay + by) / 2), g.lineTo(ax + (bx - ax) * t, ay + (by - ay) * t)) });
        } else {
          const dd = rv.down[d];
          // De la mi-distance avec l'aval à la mi-distance avec l'aval de l'aval, en courbe autour du point aval.
          if (dd >= 0 && world.elevation[dd] >= 0 && rv.flow[d] >= RIVER_MIN) {
            const [cx2, cy2] = pt(dd, tx);
            strokes.push({ w, path: () => (g.moveTo((ax + bx) / 2, (ay + by) / 2), g.quadraticCurveTo(bx, by, (bx + cx2) / 2, (by + cy2) / 2)) });
          } else strokes.push({ w, path: () => (g.moveTo((ax + bx) / 2, (ay + by) / 2), g.lineTo(bx, by)) });
        }
        // Source : la rivière commence au point de la case.
        if (!this.hasUpstream(i, tx)) strokes.push({ w: w * 0.8, path: () => (g.moveTo(ax, ay), g.lineTo((ax + bx) / 2, (ay + by) / 2)) });
      }
    }
    // Berges un peu plus sombres, puis l'eau.
    for (const pass of [0, 1]) {
      g.strokeStyle = pass ? 'rgba(66,124,164,0.95)' : 'rgba(40,70,60,0.35)';
      for (const s of strokes) {
        g.lineWidth = s.w * (pass ? 1 : 1.6);
        g.beginPath();
        s.path();
        g.stroke();
      }
    }
    for (const [x, y, r, i] of lakes) {
      if (x + r < X0 || x - r > X1 || y + r < Y0 || y - r > Y1) continue;
      g.fillStyle = 'rgba(40,70,60,0.35)';
      blob(g, x, y, r * 1.1, i);
      g.fill();
      g.fillStyle = 'rgba(62,118,160,0.96)';
      blob(g, x, y, r, i);
      g.fill();
    }
  }

  /** Une case reçoit-elle une rivière de l'amont ? */
  private hasUpstream(i: number, tx: number): boolean {
    const world = this.world!, rv = this.rivers!;
    const W = world.width, H = world.height;
    const y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const j = yy * W + ((((tx + dx) % W) + W) % W);
        if (j !== i && rv.down[j] === i && rv.flow[j] >= RIVER_MIN) return true;
      }
    }
    return false;
  }

  private bestNeighbour(i: number): number {
    const world = this.world!;
    const W = world.width, H = world.height;
    const x = i % W, y = (i / W) | 0;
    let best = -1, bc = 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const j = yy * W + ((x + dx + W) % W);
        if (this.treeKind[j] >= 0 && this.cover[j] > bc) (bc = this.cover[j]), (best = j);
      }
    }
    return best;
  }

  /** Valeur d'un champ par case, lissée entre les centres des cases (comme l'image du terrain). */
  private sample(a: ArrayLike<number>, x: number, y: number): number {
    const world = this.world!;
    const W = world.width, H = world.height;
    const fx = x - 0.5, fy = y - 0.5;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = smooth(fx - x0), ty = smooth(fy - y0);
    const ya = Math.max(0, Math.min(H - 1, y0)), yb = Math.max(0, Math.min(H - 1, y0 + 1));
    const xa = ((x0 % W) + W) % W, xb = (xa + 1) % W;
    const v00 = a[ya * W + xa], v10 = a[ya * W + xb], v01 = a[yb * W + xa], v11 = a[yb * W + xb];
    return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
  }
  private elevAt(x: number, y: number): number {
    return this.sample(this.world!.elevation, x, y);
  }
  private coverAt(x: number, y: number): number {
    return this.sample(this.cover, x, y);
  }

  /** Bruit doux (0..1) qui fait des clairières et des bosquets ; il se raccorde à l'est et à l'ouest. */
  private noise(x: number, y: number): number {
    const P = this.noisePeriod;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const tx = smooth(x - x0), ty = smooth(y - y0);
    const h = (a: number, b: number) => hash((((a % P) + P) % P) + 1, b + 99991);
    return (h(x0, y0) * (1 - tx) + h(x0 + 1, y0) * tx) * (1 - ty) + (h(x0, y0 + 1) * (1 - tx) + h(x0 + 1, y0 + 1) * tx) * ty;
  }
}

/** Contour irrégulier d'un lac. */
function blob(g: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number) {
  g.beginPath();
  const n = 12;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2;
    const rr = r * (0.75 + 0.35 * hash(seed, 8000 + (k % n)));
    const px = x + Math.cos(a) * rr * 1.25, py = y + Math.sin(a) * rr * 0.85;
    if (k === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Hasard reproductible : toujours le même nombre (0..1) pour le même couple (a, b). */
export function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b + 0x632be5ab) | 0, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
