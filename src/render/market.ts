import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Waterways } from '../world/waterways';
import type { Camera } from './camera';
import { shownJourney } from './gateways';
import { netView } from './ages';
import { villagePlan } from './village';

/**
 * Ce qu'on voit du commerce : les étals devant la porte du village, et les marchands avec leurs bêtes de somme sur les chemins.
 * La scène est la même en 2D et en relief ; seul le dessin change (voir render3d/market3d.ts).
 */
type Rgb = [number, number, number];

/** Largeur d'un étal, longueur d'une bête chargée, en cases. */
export const STALL = 0.062;
export const PACK = 0.05;
/** Vitesse d'une caravane, en cases par heure de jeu (ralentie en accéléré, comme les navires). */
const SPEED = 0.03;
/** Un chemin moins fréquenté que cela ne voit pas passer de marchands (voir society/money.ts). */
const LINK = 0.25;

export interface Stall {
  x: number;
  y: number;
  /** Toile de l'étal, et ce qu'on y vend. */
  cloth: Rgb;
  goods: Rgb;
  /** Une tente ronde de marchand venu de loin, seulement pendant la foire. */
  tent: boolean;
}

const CLOTHS: Rgb[] = [[226, 212, 182], [188, 96, 62], [206, 162, 84], [112, 128, 112]];
const GOODS: Rgb[] = [[178, 104, 62], [214, 180, 96], [128, 92, 60], [150, 156, 158]];
/** Les places du marché, à partir de la porte sud, de part et d'autre du passage. */
/** Les tentes de la foire, plus loin sur le pré, en trois rangs (voir society/charter.ts). */
const FAIR: [number, number][] = [-0.3, -0.21, 0.21, 0.3].flatMap((x) => [0.09, 0.18, 0.27, 0.36].map((y): [number, number] => [x, y])).concat([[-0.055, 0.25], [0.055, 0.25], [-0.128, 0.27], [0.128, 0.27], [-0.055, 0.34], [0.055, 0.34], [-0.128, 0.36], [0.128, 0.36]]);
const SPOTS: [number, number][] = [[-0.055, 0.07], [0.055, 0.07], [-0.055, 0.15], [0.055, 0.15], [-0.128, 0.095], [0.128, 0.095], [-0.128, 0.175], [0.128, 0.175]];

/** Les étals d'un village, par rapport à son centre : d'autant plus nombreux que le marché est animé. */
export function stalls(t: TribeView, waters: Waterways): Stall[] {
  if (!t.village || t.money.market < 0.08) return [];
  const plan = villagePlan(t, waters), gate = plan.radius * 0.86;
  // Une ville renouvelée tient son marché sur sa place (voir townscape.ts).
  if (plan.town) return [];
  const spots = t.town.fair ? [...SPOTS, ...FAIR] : SPOTS;
  const n = t.town.fair ? spots.length : Math.min(SPOTS.length, 1 + Math.floor(t.money.market * SPOTS.length));
  return spots.filter(([x, y]) => !waters.afloat(t.campX + x, t.campY + gate + y, 0.03))
    .slice(0, n)
    .map(([x, y], k) => ({ x, y: gate + y, tent: k >= SPOTS.length && k % 2 === 0, cloth: k % 3 === 0 ? t.color : CLOTHS[Math.floor(hash(t.id * 7 + k, 21) * CLOTHS.length)], goods: GOODS[Math.floor(hash(t.id * 7 + k, 22) * GOODS.length)] }));
}

export interface Pack {
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: Rgb;
  /** Le marchand marche devant ; le suivent des ânes chargés, ou un bœuf et sa charrette si l'on sait faire des roues. */
  what: 'marchand' | 'ane' | 'boeuf' | 'charrette' | 'pelerin';
  /** Chemin parcouru, en cases : les roues tournent d'autant. */
  gone: number;
}

/** Les caravanes sur les chemins entre deux villages qui commercent. `time` : heures écoulées, comme pour les navires. */
export function caravans(tribes: TribeView[], W: number, time: number, water: Waterways): Pack[] {
  const out: Pack[] = [];
  for (const A of tribes) {
    if (!A.population) continue;
    for (const [id, use] of A.realm.roads) {
      const B = tribes[id];
      if (!B?.population || use < LINK || Math.max(A.money.market, B.money.market) < 0.08 || A.atWar.includes(id)) continue;
      const path = shownJourney(netView(tribes, W), tribes, A.id, id, W, water), along = [0];
      for (let k = 1; k < path.length; k++) along.push(along[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
      const total = along[along.length - 1];
      const n = Math.min(3, 1 + Math.floor(use * 1.5 + total / 6));
      for (let c = 0; c < n; c++) {
        const loop = 2 * total + 1.2, home = hash(A.id * 31 + id, c + 5) < 0.5 ? A : B;
        // Les marchands d'une ville motorisée ont vendu leurs ânes : on voit passer leurs camions (voir traffic dans modern-map.ts).
        if (home.modern.cars > 0.12 || home.modern.era >= 14) continue;
        const at = (time * SPEED + (hash(A.id * 31 + id, c) + c / n) * loop) % loop;
        for (let k = 0; k < 3; k++) {
          // Aller, halte, retour, halte ; chacun suit le précédent.
          const s = (at - k * PACK * 1.15 + loop) % loop, back = s > total + 0.6;
          const d = back ? 2 * total + 0.6 - s : s;
          if (d < 0 || d > total) continue;
          let j = 1;
          while (j < along.length - 1 && along[j] < d) j++;
          const [ax, ay] = path[j - 1], [bx, by] = path[j], len = along[j] - along[j - 1] || 1, f = (d - along[j - 1]) / len, sign = back ? -1 : 1;
          out.push({ x: ax + (bx - ax) * f, y: ay + (by - ay) * f, dx: ((bx - ax) / len) * sign, dy: ((by - ay) / len) * sign, color: home.color, what: k === 0 ? 'marchand' : home.mill.carts ? (k === 1 ? 'boeuf' : 'charrette') : 'ane', gone: s });
        }
      }
    }
  }
  for (const A of tribes) {
    // Les pèlerins : par petits groupes, à pied, vers le grand sanctuaire (voir society/cloister.ts).
    for (const id of A.cloister.pilgrims) {
      const B = tribes[id];
      if (!B?.population || !A.population) continue;
      const [from, to] = A.id < B.id ? [A, B] : [B, A], path = shownJourney(netView(tribes, W), tribes, from.id, to.id, W, water), along = [0], toA = to === A;
      for (let k = 1; k < path.length; k++) along.push(along[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
      const total = along[along.length - 1], n = 5, loop = total + 0.8;
      const at = (time * SPEED * 0.8 + hash(A.id * 17 + id, 3) * loop) % loop;
      for (let k = 0; k < n; k++) {
        const s = at - k * PACK * (0.7 + 0.25 * hash(id * 9 + k, 2));
        if (s < 0 || s > total) continue;
        const d = toA ? s : total - s;
        let j = 1;
        while (j < along.length - 1 && along[j] < d) j++;
        const [ax, ay] = path[j - 1], [bx, by] = path[j], len = along[j] - along[j - 1] || 1, f = (d - along[j - 1]) / len, sign = toA ? 1 : -1, off = (hash(id * 9 + k, 5) - 0.5) * 0.03;
        out.push({ x: ax + (bx - ax) * f, y: ay + (by - ay) * f + off, dx: ((bx - ax) / len) * sign, dy: ((by - ay) / len) * sign, color: k % 3 === 1 ? B.color : [128 + 30 * hash(id + k, 8), 104 + 24 * hash(id + k, 9), 78], what: 'pelerin', gone: s });
      }
    }
  }
  return out;
}

// --- Le dessin en 2D ---

/** À partir de ce zoom, on distingue une caravane sur son chemin. */
const PACK_ZOOM = 40;

/** @param more ceux qui partent fonder une ville, avec leurs charrettes (voir convoys.ts). */
export function drawCaravans(ctx: CanvasRenderingContext2D, cam: Camera, tribes: TribeView[], W: number, time: number, water: Waterways, more: Pack[] = []): void {
  const z = cam.zoom;
  if (z < PACK_ZOOM) return;
  drawPacks(ctx, cam, [...caravans(tribes, W, time, water), ...more], W);
}

/** Ces bêtes et ces charrettes-là, celles du fond d'abord. */
export function drawPacks(ctx: CanvasRenderingContext2D, cam: Camera, packs: Pack[], W: number): void {
  const z = cam.zoom;
  if (z < PACK_ZOOM) return;
  for (const p of packs.sort((a, b) => a.y - b.y)) {
    const x = cam.viewW / 2 + (p.x - cam.cx - Math.round((p.x - cam.cx) / W) * W) * z, y = cam.viewH / 2 + (p.y - cam.cy) * z;
    if (x > -20 && y > -20 && x < cam.viewW + 20 && y < cam.viewH + 20) drawPack(ctx, x, y, Math.max(5, PACK * z), p);
  }
}

/** Une bête de somme ou de trait, vue de côté, de longueur L, pied en (x, y), tournée vers `dx`. */
export function drawBeast(ctx: CanvasRenderingContext2D, x: number, y: number, L: number, dx: number, what: 'ane' | 'boeuf'): void {
  const ox = what === 'boeuf';
  ctx.save();
  ctx.translate(x, y);
  if (dx < 0) ctx.scale(-1, 1);
  ctx.fillStyle = ox ? 'rgb(142,96,62)' : 'rgb(126,112,96)';
  for (const f of [-0.27, -0.17, 0.17, 0.27]) ctx.fillRect(L * f - L * 0.035, -L * 0.3, L * 0.07, L * 0.3);
  ctx.beginPath();
  ctx.ellipse(0, -L * 0.4, L * 0.36, L * (ox ? 0.2 : 0.17), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  if (ox) {
    // La tête basse et les cornes.
    ctx.ellipse(L * 0.43, -L * 0.5, L * 0.15, L * 0.1, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgb(226,214,186)';
    ctx.lineWidth = Math.max(0.6, L * 0.045);
    ctx.beginPath();
    ctx.arc(L * 0.42, -L * 0.7, L * 0.1, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else {
    // Le cou, la tête et les longues oreilles d'un âne.
    ctx.moveTo(L * 0.22, -L * 0.46);
    ctx.lineTo(L * 0.42, -L * 0.76);
    ctx.lineTo(L * 0.6, -L * 0.62);
    ctx.lineTo(L * 0.34, -L * 0.36);
    ctx.fill();
    ctx.fillRect(L * 0.36, -L * 0.94, L * 0.06, L * 0.2);
  }
  ctx.restore();
}

function drawPack(ctx: CanvasRenderingContext2D, x: number, y: number, L: number, p: Pack): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 0, L * (p.what === 'marchand' || p.what === 'pelerin' ? 0.2 : 0.42), L * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  const color = `rgb(${p.color.join(',')})`;
  if (p.what === 'marchand' || p.what === 'pelerin') {
    // Le marchand, son bâton à la main.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-L * 0.17, 0);
    ctx.lineTo(-L * 0.09, -L * 0.6);
    ctx.lineTo(L * 0.09, -L * 0.6);
    ctx.lineTo(L * 0.17, 0);
    ctx.fill();
    ctx.fillStyle = 'rgb(122,86,62)';
    ctx.beginPath();
    ctx.arc(0, -L * 0.72, L * 0.13, 0, Math.PI * 2);
    ctx.fill();
    if (p.what === 'pelerin') {
      // Un grand chapeau et une besace.
      ctx.fillStyle = 'rgb(92,68,46)';
      ctx.beginPath();
      ctx.ellipse(0, -L * 0.79, L * 0.24, L * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect((p.dx < 0 ? 0.04 : -0.2) * L, -L * 0.4, L * 0.16, L * 0.16);
    }
    ctx.strokeStyle = 'rgb(82,58,34)';
    ctx.lineWidth = Math.max(0.6, L * 0.05);
    ctx.beginPath();
    ctx.moveTo((p.dx < 0 ? -1 : 1) * L * 0.26, 0);
    ctx.lineTo((p.dx < 0 ? -1 : 1) * L * 0.2, -L * 0.75);
    ctx.stroke();
  } else if (p.what === 'charrette') {
    if (p.dx < 0) ctx.scale(-1, 1);
    // Le timon va jusqu'au bœuf ; la caisse porte des sacs ; la roue est pleine, en trois planches.
    ctx.strokeStyle = 'rgb(92,66,40)';
    ctx.lineWidth = Math.max(0.7, L * 0.06);
    ctx.beginPath();
    ctx.moveTo(0, -L * 0.3);
    ctx.lineTo(L * 0.85, -L * 0.42);
    ctx.stroke();
    ctx.fillStyle = 'rgb(198,166,112)';
    for (const u of [-0.24, 0, 0.22]) {
      ctx.beginPath();
      ctx.arc(L * u, -L * 0.6, L * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgb(134,98,60)';
    ctx.fillRect(-L * 0.42, -L * 0.58, L * 0.84, L * 0.26);
    ctx.fillStyle = color;
    ctx.fillRect(-L * 0.42, -L * 0.5, L * 0.84, L * 0.07);
    ctx.fillStyle = 'rgb(96,68,42)';
    ctx.beginPath();
    ctx.arc(0, -L * 0.25, L * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgb(58,40,24)';
    ctx.lineWidth = Math.max(0.5, L * 0.035);
    const a = p.gone / (PACK * 0.25), c = Math.cos(a) * L * 0.23, s = Math.sin(a) * L * 0.23;
    for (const u of [-0.4, 0.4]) {
      ctx.beginPath();
      ctx.moveTo(-c - s * u, -L * 0.25 - s + c * u);
      ctx.lineTo(c - s * u, -L * 0.25 + s + c * u);
      ctx.stroke();
    }
  } else {
    drawBeast(ctx, 0, 0, L, p.dx, p.what);
    if (p.what === 'boeuf') return ctx.restore();
    if (p.dx < 0) ctx.scale(-1, 1);
    // Deux ballots, à la couleur de la maison.
    ctx.fillStyle = 'rgb(198,166,112)';
    ctx.fillRect(-L * 0.24, -L * 0.62, L * 0.4, L * 0.3);
    ctx.fillStyle = color;
    ctx.fillRect(-L * 0.24, -L * 0.52, L * 0.4, L * 0.08);
  }
  ctx.restore();
}

/** Une tente rayée, pointue, un fanion en haut. */
function drawTent(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, s: Stall): void {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.62, w * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  const own = `rgb(${s.cloth.join(',')})`, pale = 'rgb(236,227,204)';
  for (let k = 0; k < 6; k++) {
    const a = -0.5 + k / 6, b = a + 1 / 6;
    ctx.fillStyle = k % 2 ? pale : own;
    ctx.beginPath();
    ctx.moveTo(x + a * w * 0.92, y + (0.25 - a * a) * w * 0.4);
    ctx.lineTo(x + a * w * 1.05, y - w * 0.5);
    ctx.lineTo(x, y - w * 1.15);
    ctx.lineTo(x + b * w * 1.05, y - w * 0.5);
    ctx.lineTo(x + b * w * 0.92, y + (0.25 - b * b) * w * 0.4);
    ctx.fill();
  }
  ctx.fillStyle = 'rgb(48,34,24)';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.1, y + w * 0.09);
  ctx.lineTo(x, y - w * 0.42);
  ctx.lineTo(x + w * 0.1, y + w * 0.09);
  ctx.fill();
  ctx.fillStyle = own;
  ctx.fillRect(x, y - w * 1.4, w * 0.26, w * 0.13);
  ctx.fillRect(x - w * 0.02, y - w * 1.4, w * 0.04, w * 0.28);
}

export function drawStall(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, s: Stall): void {
  const w = STALL * z, h = w * 0.95;
  if (s.tent) return drawTent(ctx, x, y, w * 1.15, s);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.6, w * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgb(92,66,40)';
  for (const k of [-0.46, 0.42]) ctx.fillRect(x + w * k, y - h * 0.8, w * 0.05, h * 0.8);
  // La table et ce qui est dessus.
  ctx.fillStyle = 'rgb(134,102,64)';
  ctx.fillRect(x - w * 0.42, y - h * 0.34, w * 0.84, h * 0.2);
  ctx.fillStyle = `rgb(${s.goods.join(',')})`;
  for (const k of [-0.27, 0, 0.27]) {
    ctx.beginPath();
    ctx.arc(x + w * k, y - h * 0.38, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // La toile tendue, rayée.
  for (let k = 0; k < 5; k++) {
    ctx.fillStyle = k % 2 ? 'rgb(232,222,198)' : `rgb(${s.cloth.join(',')})`;
    const a = -0.45 + k * 0.18, b = -0.58 + k * 0.232;
    ctx.beginPath();
    ctx.moveTo(x + w * a, y - h);
    ctx.lineTo(x + w * (a + 0.18), y - h);
    ctx.lineTo(x + w * (b + 0.232), y - h * 0.66);
    ctx.lineTo(x + w * b, y - h * 0.66);
    ctx.fill();
  }
}
