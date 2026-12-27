import { BIOMES, Biome } from '../world/biomes';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { LAKE_POINTS, RIVER_STEPS, lakeRadius, waterways, type Lake } from '../world/waterways';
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

/** En dessous de cette différence de bois (sur 255), on ne redessine pas. */
const WOOD_STEP = 18;
const KINDS: SpriteKind[] = ['broadleaf', 'rainforest', 'dryforest', 'conifer', 'acacia', 'bush', 'tundra', 'grass', 'drygrass', 'rock'];

export class DetailLayer {
  /** Vrai s'il reste des morceaux à préparer (il faut redessiner à l'image suivante). */
  pending = false;
  /** Combien de morceaux une vue a demandés, ces derniers temps. */
  private crowd = 0;
  private world: World | null = null;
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
  /** La couverture d'avant les haches, et le bois debout quand on a dessiné chaque case. */
  private coverOld = new Float32Array(0);
  private drawnWood = new Uint8Array(0);
  private treeKind = new Int8Array(0);
  private treeR = new Float32Array(0);
  private grassN = new Float32Array(0);
  private grassKind = new Int8Array(0);
  private rockN = new Float32Array(0);
  private dunes = new Uint8Array(0);
  private noisePeriod = 1;

  setWorld(world: World): void {
    this.world = world;
    for (const e of this.cache.values()) this.spare.push(e.c);
    this.cache.clear();
    const { width: W, height: H } = world;
    const n = W * H;
    this.cover = new Float32Array(n);
    this.coverMax = new Float32Array(n);
    this.coverOld = new Float32Array(n);
    this.drawnWood = world.wood.slice();
    this.treeKind = new Int8Array(n).fill(-1);
    this.treeR = new Float32Array(n);
    this.grassN = new Float32Array(n);
    this.grassKind = new Int8Array(n).fill(-1);
    this.rockN = new Float32Array(n);
    this.dunes = new Uint8Array(n);
    this.noisePeriod = Math.round(W * 2.5);
    for (let i = 0; i < n; i++) {
      if (world.elevation[i] < 0) continue;
      const f = FLORA[world.biome[i] as Biome];
      if (!f) continue;
      if (f.tree) {
        this.coverOld[i] = this.coverOf(i, (world.forest ?? world.wood)[i]);
        this.cover[i] = this.coverOf(i, world.wood[i]);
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
          for (let dx = -1; dx <= 1; dx++) m = Math.max(m, this.coverOld[yy * W + ((x + dx + W) % W)]);
        }
        this.coverMax[y * W + x] = m;
      }
  }

  /** Plus de bois = forêt plus dense ; un peu plus dense là où il pleut plus. */
  private coverOf(i: number, wood: number): number {
    const world = this.world!, biome = world.biome[i] as Biome;
    return Math.min(1, ((FLORA[biome]?.cover ?? 0) * (wood / 255 / Math.max(0.02, BIOMES[biome].wood))) * (0.8 + 0.4 * world.moisture[i]));
  }

  /** On a coupé des arbres, ou ils ont repoussé : les morceaux de carte où cela se voit sont à redessiner. Répond s'il y en a. */
  setWood(): boolean {
    const world = this.world;
    if (!world) return false;
    const W = world.width, stale: [number, number][] = [];
    for (let i = 0; i < world.wood.length; i++) {
      if (Math.abs(world.wood[i] - this.drawnWood[i]) < WOOD_STEP) continue;
      this.drawnWood[i] = world.wood[i];
      this.cover[i] = this.coverOf(i, world.wood[i]);
      stale.push([i % W, (i / W) | 0]);
    }
    if (!stale.length) return false;
    for (const [key, e] of this.cache) {
      const wcx = key % 65536, rest = (key - wcx) / 65536, cy = rest % 4096, cs = CHUNK / LODS[(rest - cy) / 4096];
      // Une case déborde sur ses voisines, dont les arbres se clairsement aussi.
      const near = stale.some(([x, y]) => y + 1.7 > cy * cs && y - 0.7 < (cy + 1) * cs && [-W, 0, W].some((s) => x + s + 1.7 > wcx * cs && x + s - 0.7 < (wcx + 1) * cs));
      if (near) this.spare.push(e.c), this.cache.delete(key);
    }
    return true;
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

    // (Un grand écran très fin en montre plus de cent à lui seul : il lui en faut davantage en mémoire.)
    this.crowd = Math.max(list.length, 0.98 * this.crowd);
    const most = Math.max(MAX_CACHE, 1.4 * this.crowd);
    if (this.cache.size > most) {
      const old = [...this.cache.entries()].filter(([, v]) => v.used < this.frameNo).sort((a, b) => a[1].used - b[1].used);
      for (let k = 0; k < old.length && this.cache.size > most * 0.8; k++) {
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

    // Rien ne pousse au milieu de l'eau.
    const water = waterways(world);

    // 1. Rivières et lacs.
    this.drawWater(g, lod, X0, Y0, X1, Y1);

    // 2. Dunes (seulement d'assez près).
    if (lod >= 96) {
      g.lineCap = 'round';
      tiles(0.4, (i, tx, ty) => {
        if (!this.dunes[i]) return;
        for (let k = 0; k < 4; k++) {
          const x = tx + hash(i, 100 + k), y = ty + hash(i, 200 + k), w = 0.12 + hash(i, 300 + k) * 0.14;
          if (!inside(x, y, w) || this.elevAt(x, y) < 14 || water.isWet(x, y, 0.03)) continue;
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
          if (!inside(x, y, r * 1.6) || this.elevAt(x, y) < 3 || water.isWet(x, y, r * 0.4)) continue;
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
          if (!inside(x, y, r * 2.5) || this.elevAt(x, y) < 14 || water.isWet(x, y, r * 0.4)) continue;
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
        const draw = hash(i, 35000 + k) * cmax;
        if (draw >= want) {
          // Un arbre se dressait ici : il n'en reste parfois que la souche.
          if (lod >= 96 && draw < this.sample(this.coverOld, x, y) * (0.45 + 1.1 * this.noise(x * 2.5, y * 2.5)) && hash(i, 55000 + k) < 0.4 && this.elevAt(x, y) >= 16 && !water.isWet(x, y, r * 0.4)) stump(g, x, y, r * 0.2);
          continue;
        }
        if (this.elevAt(x, y) < 16 || water.isWet(x, y, r * 0.4)) continue;
        stamp(set[(hash(i, 45000 + k) * set.length) | 0], x, y, r);
      }
    });
    return c;
  }

  /** Rivières (courbes qui s'élargissent vers l'aval) et lacs dans les cuvettes : les mêmes qu'en 3D. */
  private drawWater(g: CanvasRenderingContext2D, lod: number, X0: number, Y0: number, X1: number, Y1: number): void {
    const W = this.world!.width;
    const { rivers, lakes } = waterways(this.world!);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const minW = 1.1 / lod;
    const cx = (X0 + X1) / 2;
    /** Décalage (un tour de planète ou rien) qui amène x près du morceau de carte dessiné. */
    const shift = (x: number) => Math.round((cx - x) / W) * W;
    const seen = rivers.filter((r) => {
      const x = r.points[0] + shift(r.points[0]), y = r.points[1];
      return x > X0 - 3 && x < X1 + 3 && y > Y0 - 3 && y < Y1 + 3;
    });
    // Berges un peu plus sombres, puis l'eau.
    for (const pass of [0, 1]) {
      g.strokeStyle = pass ? 'rgba(66,124,164,0.95)' : 'rgba(40,70,60,0.35)';
      for (const r of seen) {
        const dx = shift(r.points[0]);
        // L'embouchure s'arrête peu après la côte.
        const end = r.toSea ? Math.ceil(RIVER_STEPS * 0.75) : RIVER_STEPS;
        g.lineWidth = Math.max(minW, Math.min(0.11, r.w0 * 0.6)) * (pass ? 1 : 1.6);
        g.beginPath();
        g.moveTo(r.points[0] + dx, r.points[1]);
        for (let s = 1; s <= end; s++) g.lineTo(r.points[s * 2] + dx, r.points[s * 2 + 1]);
        g.stroke();
      }
    }
    for (const lake of lakes) {
      const x = lake.x + shift(lake.x), m = lake.r * 1.4;
      if (x + m < X0 || x - m > X1 || lake.y + m < Y0 || lake.y - m > Y1) continue;
      g.fillStyle = 'rgba(40,70,60,0.35)';
      lakeShape(g, lake, x, 1);
      g.fill();
      g.fillStyle = 'rgba(62,118,160,0.96)';
      lakeShape(g, lake, x, 0.92);
      g.fill();
    }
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
        if (this.treeKind[j] >= 0 && this.coverOld[j] > bc) (bc = this.coverOld[j]), (best = j);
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

/** Une souche : le bois clair de la coupe, l'écorce autour, un peu d'ombre. */
function stump(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (const [dx, k, color] of [[0.35, 1.25, 'rgba(24,20,12,0.35)'], [0, 1.1, 'rgb(92,70,46)'], [0, 0.72, 'rgb(186,150,102)']] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x + dx * r, y + dx * r, r * k, r * k * 0.85, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** Contour irrégulier d'un lac (réduit d'un facteur `k`). */
function lakeShape(g: CanvasRenderingContext2D, lake: Lake, x: number, k: number) {
  g.beginPath();
  for (let p = 0; p < LAKE_POINTS; p++) {
    const a = (p / LAKE_POINTS) * Math.PI * 2, r = lakeRadius(lake, a) * k;
    g.lineTo(x + Math.cos(a) * r, lake.y + Math.sin(a) * r);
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
