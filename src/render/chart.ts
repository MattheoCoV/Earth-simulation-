import type { FarLand, VoyageView } from '../society/voyages';
import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { elide } from '../core/french';
import { Biome } from '../world/biomes';
import type { World } from '../world/world';
import type { Camera } from './camera';
import type { Project } from './politics';
import type { Ship } from './ships';

/**
 * La mer inconnue, telle que les marins la voient :
 * - la carte « Monde connu » : un parchemin où n'apparaît que ce que l'on a vu et raconté, avec les noms donnés aux terres et la route
 *   des navires. Le reste est vide, et le vide se remplit de monstres ;
 * - sur la carte ordinaire : les expéditions en route, et le nom des terres nommées.
 */

export interface Atlas {
  tribe: number;
  seen: Uint8Array;
}
/** Pixels de parchemin par case du monde. */
const INK = 4;
/** Une case de la carte des marins fait tant de cases du monde (voir society/voyages.ts). */
const CELL = 4;
type Rgb = [number, number, number];
const PAPER: Rgb = [226, 205, 162];
const SEA: Rgb = [170, 186, 172];
const DEEP: Rgb = [150, 172, 164];
const LINE: Rgb = [84, 56, 34];
const LAND: Partial<Record<Biome, Rgb>> = {
  [Biome.Ice]: [236, 230, 214], [Biome.Snow]: [238, 232, 216], [Biome.Tundra]: [212, 200, 164], [Biome.Taiga]: [168, 170, 120], [Biome.TemperateForest]: [170, 174, 112], [Biome.Grassland]: [204, 194, 128],
  [Biome.Shrubland]: [210, 188, 122], [Biome.Desert]: [230, 200, 132], [Biome.Savanna]: [218, 190, 112], [Biome.TropicalForest]: [160, 172, 104], [Biome.Rainforest]: [140, 160, 100], [Biome.Mountain]: [186, 154, 112],
};

/** Ce que voit la tribu choisie, ou ce que toutes ensemble ont dessiné. */
export function seenBy(atlases: Atlas[], focus: number): Uint8Array | null {
  const own = atlases.find((a) => a.tribe === focus);
  if (own) return own.seen;
  if (!atlases.length) return null;
  const out = new Uint8Array(atlases[0].seen.length);
  for (const { seen } of atlases) for (let i = 0; i < out.length; i++) if (seen[i] === 1 || (seen[i] === 2 && !out[i])) out[i] = seen[i];
  return out;
}

/** Ce qu'il faut cadrer pour voir tout ce qui est dessiné : le centre et la taille, en cases (la planète fait le tour). */
export function knownFrame(atlases: Atlas[], focus: number, W: number): { x: number; y: number; w: number; h: number } | null {
  const seen = seenBy(atlases, focus), cw = Math.ceil(W / CELL);
  if (!seen) return null;
  let top = Infinity, bottom = -1;
  const col = new Uint8Array(cw);
  for (let i = 0; i < seen.length; i++) if (seen[i]) (col[i % cw] = 1), (top = Math.min(top, Math.floor(i / cw))), (bottom = Math.floor(i / cw));
  // Le plus grand vide, d'est en ouest, est ce que l'on laisse hors du cadre.
  let gap = 0, after = 0;
  for (let i = 0, run = 0; i < 2 * cw; i++) {
    run = col[i % cw] ? 0 : run + 1;
    if (run > gap && run <= cw) (gap = run), (after = (i + 1) % cw);
  }
  const w = cw - gap;
  return bottom < 0 ? null : { x: ((after + w / 2) * CELL) % W, y: ((top + bottom + 1) / 2) * CELL, w: w * CELL, h: (bottom + 1 - top) * CELL };
}

export class Chart {
  private canvas: HTMLCanvasElement | null = null;
  private world: World | null = null;
  private key = '';

  /** Le parchemin est coûteux à dessiner : seulement quand la carte a changé. */
  private image(world: World, seen: Uint8Array): HTMLCanvasElement {
    let h = 0;
    for (let i = 0; i < seen.length; i++) if (seen[i]) h = (Math.imul(h, 31) + i * 3 + seen[i]) | 0;
    const key = `${h}`;
    if (this.canvas && this.world === world && key === this.key) return this.canvas;
    this.world = world;
    this.key = key;
    const { width: W, height: H, elevation, biome } = world, w = W * INK, ht = H * INK, cw = Math.ceil(W / CELL), ch = Math.ceil(H / CELL);
    const canvas = (this.canvas ??= document.createElement('canvas'));
    canvas.width = w;
    canvas.height = ht;
    const ctx = canvas.getContext('2d')!, img = ctx.createImageData(w, ht), d = img.data;
    const cell = (i: number, j: number) => (seen[Math.max(0, Math.min(ch - 1, j)) * cw + ((i + cw) % cw)] ? 1 : 0);
    const high = (x: number, y: number) => elevation[Math.max(0, Math.min(H - 1, y)) * W + ((x + W) % W)];
    const row = new Float32Array(w);
    for (let py = 0; py < ht; py++) {
      const y = (py + 0.5) / INK, gy = y / CELL - 0.5, j = Math.floor(gy), fy = gy - j, ty = Math.floor(y - 0.5), uy = y - 0.5 - ty, r = Math.floor(y) * W;
      for (let px = 0; px < w; px++) {
        const x = (px + 0.5) / INK, gx = x / CELL - 0.5, i = Math.floor(gx), fx = gx - i;
        const known = (cell(i, j) * (1 - fx) + cell(i + 1, j) * fx) * (1 - fy) + (cell(i, j + 1) * (1 - fx) + cell(i + 1, j + 1) * fx) * fy;
        const grain = hash(px, py), stain = Math.sin(x * 0.11 + Math.sin(y * 0.09) * 2) * Math.sin(y * 0.13 + 1.3);
        let R = PAPER[0] + 8 * stain + (grain - 0.5) * 9, G = PAPER[1] + 9 * stain + (grain - 0.5) * 9, B = PAPER[2] + 10 * stain + (grain - 0.5) * 9;
        // Le bord de ce que l'on connaît tremble un peu, comme une encre qui s'arrête.
        const k = Math.max(0, Math.min(1, (known - 0.4 + (hash(px >> 1, py >> 1) - 0.5) * 0.22) * 4));
        const tx = Math.floor(x - 0.5), ux = x - 0.5 - tx, e = k > 0 || row[px] ? (high(tx, ty) * (1 - ux) + high(tx + 1, ty) * ux) * (1 - uy) + (high(tx, ty + 1) * (1 - ux) + high(tx + 1, ty + 1) * ux) * uy : 0;
        if (k > 0) {
          const c = e >= 0 ? (LAND[biome[r + Math.floor(x)] as Biome] ?? [214, 190, 128]) : e < -1500 ? DEEP : SEA, a = 0.82 * k;
          R += (c[0] - R) * a;
          G += (c[1] - G) * a;
          B += (c[2] - B) * a;
          // Le trait de côte, et les hachures de la mer tout près.
          const west = px ? row[px - 1] : e, coast = (px > 0 && west < 0 !== e < 0) || (py > 0 && row[px] < 0 !== e < 0);
          if (coast || (e < 0 && e > -90 && py % 3 === 0)) {
            const s = coast ? 0.9 * k : 0.3 * k;
            R += (LINE[0] - R) * s;
            G += (LINE[1] - G) * s;
            B += (LINE[2] - B) * s;
          }
        }
        row[px] = e;
        const o = 4 * (py * w + px);
        d[o] = R;
        d[o + 1] = G;
        d[o + 2] = B;
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // Les montagnes et les forêts, à la plume.
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    for (let y = 1; y < H - 1; y += 2)
      for (let x = (y >> 1) % 2; x < W; x += 3) {
        const i = y * W + x;
        if (!seen[Math.floor(y / CELL) * cw + Math.floor(x / CELL)] || elevation[i] < 0) continue;
        const px = (x + 0.5 + 0.8 * (hash(x, y) - 0.5)) * INK, py = (y + 0.5 + 0.6 * (hash(y, x) - 0.5)) * INK, b = biome[i] as Biome;
        if (b === Biome.Mountain || b === Biome.Snow || elevation[i] > 1900) {
          const s = 5 + 4 * hash(x, y + 9);
          ctx.fillStyle = 'rgba(244,228,190,0.75)';
          ctx.strokeStyle = 'rgba(84,56,34,0.8)';
          ctx.beginPath();
          ctx.moveTo(px - s, py + 3);
          ctx.quadraticCurveTo(px - s * 0.4, py - s * 0.6, px, py - s);
          ctx.quadraticCurveTo(px + s * 0.4, py - s * 0.4, px + s, py + 3);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          for (const q of [0.25, 0.5, 0.75]) ctx.moveTo(px + s * q * 0.7, py - s * (1 - q)), ctx.lineTo(px + s * q * 0.35, py + 2);
          ctx.stroke();
        } else if ((b === Biome.TemperateForest || b === Biome.Taiga || b === Biome.Rainforest || b === Biome.TropicalForest) && hash(x + 5, y) < 0.42) {
          ctx.strokeStyle = 'rgba(74,72,36,0.55)';
          ctx.beginPath();
          ctx.moveTo(px, py + 3);
          ctx.lineTo(px, py);
          ctx.arc(px, py - 1.6, 1.8, Math.PI / 2, Math.PI * 2.5);
          ctx.stroke();
        }
      }
    return canvas;
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera, world: World, atlases: Atlas[], focus: number, tribes: TribeView[], lands: FarLand[], voyages: VoyageView[], time: number): void {
    const seen = seenBy(atlases, focus), { width: W, height: H } = world, z = cam.zoom, vw = cam.viewW, vh = cam.viewH;
    worldW = W;
    ctx.save();
    ctx.fillStyle = 'rgb(58,42,28)';
    ctx.fillRect(0, 0, vw, vh);
    if (!seen) return ctx.restore();
    const at = flatWrap(cam, W), cw = Math.ceil(W / CELL), isSeen = (x: number, y: number) => seen[Math.max(0, Math.floor(y / CELL)) * cw + Math.floor((((x % W) + W) % W) / CELL)] > 0;
    const img = this.image(world, seen), y0 = vh / 2 - cam.cy * z;
    ctx.imageSmoothingEnabled = true;
    for (let k = Math.floor((cam.cx - vw / 2 / z) / W); k <= Math.floor((cam.cx + vw / 2 / z) / W); k++) ctx.drawImage(img, vw / 2 + (k * W - cam.cx) * z, y0, W * z + 1, H * z);
    ctx.beginPath();
    ctx.rect(0, y0, vw, H * z);
    ctx.clip();
    rhumbs(ctx, at, world, seen, z, vw, vh, isSeen, time);

    // Les routes des navires, puis les noms.
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const v of voyages) {
      if (focus >= 0 && atlases.some((a) => a.tribe === focus) && v.tribe !== focus) continue;
      const pts: [number, number][] = [];
      for (let k = 0; k < v.wake.length; k += 2) pts.push([v.wake[k], v.wake[k + 1]]);
      pts.push([v.x, v.y]);
      wake(ctx, pts, cam, 'rgba(158,44,28,0.85)', 2);
      const [x, y] = at(v.x, v.y);
      boat(ctx, x, y, 11, tribes[v.tribe]?.color ?? [158, 44, 28], v.dx < 0 ? -1 : 1);
    }
    const taken: [number, number, number, number][] = [];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of lands) if (isSeen(l.x, l.y)) write(ctx, at(l.x, l.y), 14, elide(l.name.replace(/^la /, '').replace(/^./, (c) => c.toUpperCase())), 15, true, taken);
    for (const t of [...tribes].sort((a, b) => b.population - a.population)) {
      if (!t.population || !isSeen(t.campX, t.campY)) continue;
      const [x, y] = at(t.campX, t.campY);
      if (x < -60 || y < -30 || x > vw + 60 || y > vh + 30) continue;
      ctx.fillStyle = `rgb(${t.color.join(',')})`;
      ctx.strokeStyle = 'rgb(62,40,24)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, t.id === focus ? 6 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (z > 5 || t.id === focus || t.sea.port >= 0.7) write(ctx, [x, y], -13, t.city || t.name, 12, false, taken);
    }
    for (const t of tribes)
      for (const q of t.population ? (t.exchange.company?.posts ?? []) : []) {
        const [x, y] = at(q.x, q.y);
        ctx.strokeStyle = 'rgb(62,40,24)';
        ctx.fillStyle = `rgb(${t.color.join(',')})`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - 15);
        ctx.stroke();
        ctx.fillRect(x, y - 15, 10, 6);
        ctx.strokeRect(x, y - 15, 10, 6);
      }
    ctx.restore();
  }
}

/** Le point de l'écran le plus proche du centre (la planète fait le tour). */
const flatWrap = (cam: Camera, W: number) => (x: number, y: number): [number, number] => [cam.viewW / 2 + (x - cam.cx - Math.round((x - cam.cx) / W) * W) * cam.zoom, cam.viewH / 2 + (y - cam.cy) * cam.zoom];

/** Les lignes des vents, la rose, et ce que l'on dessine quand on ne sait pas. */
function rhumbs(ctx: CanvasRenderingContext2D, at: (x: number, y: number) => [number, number], world: World, seen: Uint8Array, z: number, vw: number, vh: number, isSeen: (x: number, y: number) => boolean, time: number): void {
  const { width: W, height: H } = world;
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = 'rgba(110,70,40,0.2)';
  for (const [rx, ry] of [[W * 0.2, H * 0.32], [W * 0.62, H * 0.66]]) {
    const [cx, cy] = at(rx, ry), far = W * z;
    ctx.beginPath();
    for (let k = 0; k < 16; k++) ctx.moveTo(cx, cy), ctx.lineTo(cx + Math.cos((k * Math.PI) / 8) * far, cy + Math.sin((k * Math.PI) / 8) * far);
    ctx.stroke();
    const r = 26;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 - Math.PI / 2, l = k % 2 ? r * 0.62 : r;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l);
        ctx.lineTo(cx + Math.cos(a + (s * Math.PI) / 8) * r * 0.24, cy + Math.sin(a + (s * Math.PI) / 8) * r * 0.24);
        ctx.closePath();
        ctx.fillStyle = s < 0 ? 'rgba(134,54,34,0.75)' : 'rgba(238,220,180,0.95)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(84,56,34,0.6)';
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(110,70,40,0.2)';
  }
  // Dans le vide : des monstres, et un aveu.
  let left = 0;
  for (const v of seen) if (!v) left++;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (left / seen.length < 0.06) return;
  const drawn: [number, number][] = [];
  for (let k = 0; k < 40; k++) {
    const x = hash(k, 71) * W, y = (0.12 + 0.76 * hash(k, 72)) * H;
    let blank = true;
    for (let q = 0; q < 8; q++) blank &&= !isSeen(x + Math.cos(q * 0.785) * 16, Math.max(0, Math.min(H - 1, y + Math.sin(q * 0.785) * 11)));
    if (!blank || drawn.some(([a, b]) => Math.hypot(Math.min(Math.abs(a - x), W - Math.abs(a - x)), b - y) < 34)) continue;
    drawn.push([x, y]);
    const [px, py] = at(x, y);
    if (px < -90 || py < -60 || px > vw + 90 || py > vh + 60) continue;
    if (k % 3 === 2) {
      ctx.font = `italic ${Math.min(20, 11 + z)}px Georgia, "Times New Roman", serif`;
      ctx.fillStyle = 'rgba(110,70,40,0.55)';
      ctx.fillText(k % 2 ? 'mer sans fin' : 'on ne sait pas', px, py);
    } else (k % 3 ? serpent : whale)(ctx, px, py, Math.min(34, 15 + 2.2 * z), Math.sin(time * 0.4 + k));
  }
}

function serpent(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, wave: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.strokeStyle = 'rgba(96,60,36,0.7)';
  ctx.fillStyle = 'rgba(150,140,96,0.4)';
  // Trois boucles hors de l'eau, un cou, une tête à crête.
  for (const [k, r] of [[-0.95, 0.2], [-0.45, 0.27], [0.12, 0.3]]) {
    ctx.beginPath();
    ctx.arc(k * s, 0, r * s, Math.PI, 0);
    ctx.arc(k * s, 0, r * s * 0.5, 0, Math.PI, true);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0.55 * s, 0);
  ctx.quadraticCurveTo(0.5 * s, -0.5 * s, 0.78 * s, (-0.62 + 0.03 * wave) * s);
  ctx.quadraticCurveTo(1.05 * s, -0.68 * s, 1.12 * s, (-0.48 + 0.03 * wave) * s);
  ctx.lineTo(0.9 * s, -0.44 * s);
  ctx.quadraticCurveTo(0.72 * s, -0.4 * s, 0.76 * s, 0);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  for (let k = -1.2; k < 1; k += 0.3) ctx.moveTo(k * s, 0.1 * s), ctx.quadraticCurveTo((k + 0.07) * s, 0.02 * s, (k + 0.15) * s, 0.1 * s);
  ctx.stroke();
  ctx.restore();
}

function whale(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, wave: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.strokeStyle = 'rgba(96,60,36,0.7)';
  ctx.fillStyle = 'rgba(140,140,110,0.4)';
  ctx.beginPath();
  ctx.moveTo(-0.8 * s, 0.05 * s);
  ctx.quadraticCurveTo(-0.75 * s, -0.5 * s, -0.1 * s, -0.42 * s);
  ctx.quadraticCurveTo(0.5 * s, -0.3 * s, 0.75 * s, -0.5 * s);
  ctx.quadraticCurveTo(0.95 * s, -0.75 * s, 1.1 * s, -0.55 * s);
  ctx.quadraticCurveTo(0.9 * s, -0.5 * s, 1.05 * s, -0.28 * s);
  ctx.quadraticCurveTo(0.7 * s, 0.1 * s, 0, 0.12 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Une gueule pleine de dents, un œil rond, deux jets.
  ctx.beginPath();
  for (let k = 0; k < 5; k++) ctx.moveTo((-0.74 + k * 0.1) * s, -0.02 * s), ctx.lineTo((-0.69 + k * 0.1) * s, 0.06 * s), ctx.lineTo((-0.64 + k * 0.1) * s, -0.02 * s);
  ctx.moveTo(-0.44 * s, -0.24 * s);
  ctx.arc(-0.48 * s, -0.24 * s, 0.04 * s, 0, Math.PI * 2);
  for (const q of [-1, 1]) ctx.moveTo(-0.3 * s, -0.44 * s), ctx.quadraticCurveTo(-0.3 * s, (-0.8 - 0.05 * wave) * s, (-0.3 + 0.2 * q) * s, -0.68 * s);
  ctx.stroke();
  ctx.restore();
}

function write(ctx: CanvasRenderingContext2D, [x, y]: [number, number], dy: number, text: string, size: number, italic: boolean, taken: [number, number, number, number][]): void {
  ctx.font = `${italic ? 'italic ' : ''}600 ${size}px Georgia, "Times New Roman", serif`;
  const w = ctx.measureText(text).width, box: [number, number, number, number] = [x - w / 2 - 2, y + dy - size / 2 - 1, x + w / 2 + 2, y + dy + size / 2 + 1];
  if (taken.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) return;
  taken.push(box);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(232,214,172,0.85)';
  ctx.strokeText(text, x, y + dy);
  ctx.fillStyle = italic ? 'rgb(126,38,24)' : 'rgb(54,34,20)';
  ctx.fillText(text, x, y + dy);
}

/** Le chemin déjà fait, en pointillés ; coupé là où la planète fait le tour. */
function wake(ctx: CanvasRenderingContext2D, pts: [number, number][], cam: Camera, color: string, width: number): void {
  // Les abscisses se suivent : on décale tout le chemin d'un coup, à partir du navire.
  const [lx] = pts[pts.length - 1];
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  pts.forEach(([x, y], k) => {
    const px = cam.viewW / 2 + (x - lx) * cam.zoom + shiftOf(cam, lx), py = cam.viewH / 2 + (y - cam.cy) * cam.zoom;
    if (k) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  });
  ctx.stroke();
  ctx.setLineDash([]);
}
let worldW = 512;
const shiftOf = (cam: Camera, x: number) => (x - cam.cx - Math.round((x - cam.cx) / worldW) * worldW) * cam.zoom;

/** Une petite caravelle, pour la montrer de loin. */
function boat(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, c: Rgb, side: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side, 1);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(250,240,214,0.9)';
  const hull = () => {
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.35);
    ctx.quadraticCurveTo(-s * 0.7, s * 0.45, 0, s * 0.45);
    ctx.quadraticCurveTo(s * 0.7, s * 0.45, s, -s * 0.1);
    ctx.lineTo(-s * 0.55, -s * 0.05);
    ctx.closePath();
  };
  const sails = () => {
    ctx.beginPath();
    ctx.moveTo(-s * 0.05, -s * 1.5);
    ctx.lineTo(s * 0.72, -s * 0.2);
    ctx.lineTo(-s * 0.15, -s * 0.2);
    ctx.closePath();
    ctx.moveTo(-s * 0.4, -s * 1.1);
    ctx.lineTo(-s * 0.22, -s * 0.2);
    ctx.lineTo(-s * 0.85, -s * 0.35);
    ctx.closePath();
  };
  hull();
  ctx.stroke();
  sails();
  ctx.stroke();
  ctx.fillStyle = `rgb(${c.join(',')})`;
  ctx.strokeStyle = 'rgb(58,36,20)';
  ctx.lineWidth = 1.1;
  sails();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgb(104,66,38)';
  hull();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// --- Sur la carte ordinaire ---

const PACE = 1.3 / 24;
/** Où est l'expédition maintenant (le dernier instantané a un peu d'avance ou de retard sur l'image). */
const nowAt = (v: VoyageView, lag: number): [number, number] => {
  const d = v.state === 'mer' ? Math.max(-24, Math.min(24, lag)) * PACE : 0;
  return [v.x + v.dx * d, v.y + v.dy * d];
};
/** Les navires des expéditions, l'un derrière l'autre. `lag` : heures écoulées depuis l'instantané. */
export function voyageShips(voyages: VoyageView[], tribes: TribeView[], time: number, lag: number): Ship[] {
  const out: Ship[] = [];
  for (const v of voyages) {
    const t = tribes[v.tribe], [x, y] = nowAt(v, lag);
    for (let k = 0; k < v.ships; k++) {
      const back = -0.42 * k, side = 0.16 * (k % 2 ? 1 : -1) * (k ? 1 : 0);
      out.push({ x: x + v.dx * back - v.dy * side, y: y + v.dy * back + v.dx * side, dx: v.dx, dy: v.dy, color: t.color, sail: v.state === 'mer' ? 'hissée' : 'roulée', roll: Math.sin(time * 0.8 + k * 2.1 + v.id), rig: k === 0 && t.sea.galleon ? 'galion' : 'caravelle' });
    }
  }
  return out;
}

/** De loin : un petit navire, son sillage et qui le mène ; et les terres que l'on a nommées. */
export function drawVoyages(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, voyages: VoyageView[], lands: FarLand[], tribes: TribeView[], W: number, lag: number): void {
  worldW = W;
  const z = cam.zoom, near = (x: number) => x - Math.round((x - cam.cx) / W) * W;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (z > 2.5 && z < 34)
    for (const l of lands) {
      const p = project(near(l.x), l.y);
      if (!p || p[0] < -80 || p[1] < -20 || p[0] > cam.viewW + 80 || p[1] > cam.viewH + 20) continue;
      ctx.font = 'italic 600 14px Georgia, "Times New Roman", serif';
      const text = elide(l.name.replace(/^la /, '').replace(/^./, (c) => c.toUpperCase()));
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(20,17,13,0.65)';
      ctx.strokeText(text, p[0], p[1] + 16);
      ctx.fillStyle = 'rgba(246,232,200,0.95)';
      ctx.fillText(text, p[0], p[1] + 16);
    }
  if (z < 40)
    for (const v of voyages) {
      const [vx, vy] = nowAt(v, lag), off = near(vx) - vx;
      ctx.setLineDash([2, 5]);
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(246,232,200,0.7)';
      ctx.beginPath();
      let pen = false;
      for (let k = 0; k <= v.wake.length; k += 2) {
        const q = k < v.wake.length ? project(v.wake[k] + off, v.wake[k + 1]) : project(vx + off, vy);
        if (!q) pen = false;
        else if (pen) ctx.lineTo(q[0], q[1]);
        else ctx.moveTo(q[0], q[1]), (pen = true);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      const p = project(vx + off, vy);
      if (!p || p[0] < -40 || p[1] < -40 || p[0] > cam.viewW + 40 || p[1] > cam.viewH + 40) continue;
      if (z < 24) boat(ctx, p[0], p[1], 9, tribes[v.tribe].color, v.dx < 0 ? -1 : 1);
      if (z > 3) {
        ctx.font = '600 12px "Familjen Grotesk", system-ui, sans-serif';
        const text = v.state === 'escale' ? `${v.name}, à terre` : v.back ? `${v.name}, sur le retour` : `${v.name}, ${v.days} jours`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(20,17,13,0.65)';
        ctx.strokeText(text, p[0], p[1] + 18);
        ctx.fillStyle = 'rgb(246,238,220)';
        ctx.fillText(text, p[0], p[1] + 18);
      }
    }
  ctx.restore();
}
