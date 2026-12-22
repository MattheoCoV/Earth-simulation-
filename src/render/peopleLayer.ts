import { drawTribeMarks, type TribeMark } from './tribeMarks';
import { GRANARY, HALL, WELL, outerHuts, wallSpots } from './village';
import { Action, CAMP_RADIUS, type PeopleView, type TribeView } from '../agents/people';
import type { Camera } from './camera';
import { DETAIL_FROM, hash } from './detail';
import { Gear } from '../society/war';
import { STELE, UNDYED, drawStele } from './civic';
import { drawArms, drawCampThing, drawHelmet, drawHorse, sideOf, type CampThing } from './armies';
import type { Light } from './night';

/** En dessous de ce zoom (pixels par case), on montre les tribus ; au-dessus, chaque habitant. */
export const PEOPLE_ZOOM = 10;
/** À partir de ce zoom, les habitants sont de petits personnages (et non plus des points). */
export const FIGURE_ZOOM = 110;
/** À partir de ce zoom, on voit le sol du camp, les huttes, les réserves, le champ en détail. */
const CAMP_ZOOM = 50;
/** À partir de ce zoom, les prénoms s'affichent sous les personnages. */
const NAME_ZOOM = 280;

/** Taille d'un adulte, en cases (un camp fait 0,35 case de rayon). */
const PERSON_HEIGHT = 0.05;

/** Ce dont les calques des habitants ont besoin pour dessiner une image. */
export interface PeopleScene {
  cam: Camera;
  v: PeopleView;
  /** Positions affichées (fluides) et déplacement en cours. */
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  worldW: number;
  selectedId: number;
  /** Temps d'animation (ms réelles, arrêté en pause) : flammes, fumée, jambes. */
  time: number;
  /** Tentes, feux et béliers des armées qui campent. */
  things?: CampThing[];
}

const rgb = (c: [number, number, number], a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** Position écran d'un point du monde, en tenant compte du raccord est-ouest. */
function screenX(cam: Camera, x: number, worldW: number): number {
  let dx = x - cam.cx;
  if (dx > worldW / 2) dx -= worldW;
  if (dx < -worldW / 2) dx += worldW;
  return cam.viewW / 2 + dx * cam.zoom;
}
const screenY = (cam: Camera, y: number) => cam.viewH / 2 + (y - cam.cy) * cam.zoom;
const offscreen = (cam: Camera, sx: number, sy: number, m: number) => sx < -m || sy < -m || sx > cam.viewW + m || sy > cam.viewH + m;

// --- Disposition du camp (en cases, par rapport au centre du camp) ---

/** Les huttes, en arc autour du feu (pas du côté du champ, à l'est). */
function hutSpots(t: TribeView): [number, number][] {
  if (t.shelter < 0.12) return [];
  const n = Math.max(1, Math.min(8, Math.ceil(t.population / 5)));
  const out: [number, number][] = [...outerHuts(t)];
  for (let k = 0; k < n; k++) {
    const a = 0.9 + ((k + 0.5) / n) * (Math.PI * 2 - 1.8) + (hash(t.id * 31 + k, 3) - 0.5) * 0.3;
    const r = 0.16 + hash(t.id * 31 + k, 4) * 0.04;
    out.push([Math.cos(a) * r, Math.sin(a) * r * 0.8]);
  }
  return out;
}
const RACK: [number, number] = [-0.085, 0.065];
const PILE: [number, number] = [-0.07, 0.06];
const BASKETS: [number, number] = [0.07, 0.085];
function fieldRect(t: TribeView): [number, number, number] {
  const size = 0.4 * Math.min(1, 0.4 + t.field / Math.max(1, t.population));
  return [0.4, -size / 2, size];
}

// --- 1. Au sol : traces du camp, champ, pousses ---

export function drawCampGrounds(ctx: CanvasRenderingContext2D, s: PeopleScene): void {
  const { cam, v, worldW } = s;
  const z = cam.zoom;
  if (z < PEOPLE_ZOOM) return;
  for (const t of v.tribes) {
    if (t.population <= 0) continue;
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    if (offscreen(cam, sx, sy, 0.9 * z)) continue;
    // La clairière du camp : sol tassé, sans arbres.
    if (z >= DETAIL_FROM) {
      const r = 0.34 * z;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, 'rgba(128,108,78,0.97)');
      g.addColorStop(0.55, 'rgba(118,104,72,0.9)');
      g.addColorStop(0.8, 'rgba(104,100,66,0.55)');
      g.addColorStop(1, 'rgba(96,98,62,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Le cercle du camp, aux couleurs de la tribu (de plus en plus discret de près).
    ctx.beginPath();
    ctx.arc(sx, sy, CAMP_RADIUS * z, 0, Math.PI * 2);
    ctx.fillStyle = rgb(t.color, z >= CAMP_ZOOM ? 0.05 : 0.12);
    ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rgb(t.color, z >= CAMP_ZOOM ? 0.45 : 0.8);
    ctx.stroke();
    ctx.setLineDash([]);
    drawField(ctx, s, t, sx, sy);
    // Plantes nées des graines jetées autour du camp.
    if (z >= FIGURE_ZOOM && t.volunteer > 0.03) {
      const n = Math.round(t.volunteer * 40);
      for (let k = 0; k < n; k++) {
        const a = hash(t.id, 100 + k) * Math.PI * 2, d = 0.08 + hash(t.id, 200 + k) * 0.16;
        sprout(ctx, sx + Math.cos(a) * d * z, sy + Math.sin(a) * d * z * 0.85, Math.max(2, 0.008 * z), 0.3);
      }
    }
  }
}

/** Le champ, à côté du camp : terre, sillons, puis plantes qui verdissent et dorent en mûrissant. */
function drawField(ctx: CanvasRenderingContext2D, s: PeopleScene, t: TribeView, sx: number, sy: number): void {
  if (t.field <= 0.01) return;
  const z = s.cam.zoom;
  const [fx0, fy0, size] = fieldRect(t);
  const fx = sx + fx0 * z, fy = sy + fy0 * z, S = size * z;
  if (z < CAMP_ZOOM) {
    const c = t.crop >= 1 ? 'rgba(214,180,70,0.85)' : `rgba(${Math.round(110 + 60 * t.crop)},${Math.round(150 + 20 * t.crop)},70,0.75)`;
    ctx.fillStyle = c;
    ctx.fillRect(fx, fy, S, S);
    ctx.strokeStyle = 'rgba(80,60,30,0.7)';
    ctx.lineWidth = 1;
    for (let r = 1; r < 4; r++) {
      ctx.beginPath();
      ctx.moveTo(fx, fy + (r * S) / 4);
      ctx.lineTo(fx + S, fy + (r * S) / 4);
      ctx.stroke();
    }
    return;
  }
  // Terre retournée, bordée d'une haie de branches.
  ctx.fillStyle = 'rgba(112,82,52,0.92)';
  ctx.fillRect(fx, fy, S, S);
  ctx.strokeStyle = 'rgba(86,62,38,0.9)';
  ctx.lineWidth = Math.max(1, 0.006 * z);
  ctx.strokeRect(fx, fy, S, S);
  const rows = Math.max(4, Math.round(size / 0.035));
  ctx.strokeStyle = 'rgba(70,50,30,0.55)';
  ctx.lineWidth = Math.max(1, 0.004 * z);
  for (let r = 0; r < rows; r++) {
    const y = fy + ((r + 0.5) / rows) * S;
    ctx.beginPath();
    ctx.moveTo(fx + 2, y);
    ctx.lineTo(fx + S - 2, y);
    ctx.stroke();
  }
  if (z < FIGURE_ZOOM || t.crop <= 0.02) return;
  // Les plantes, rang par rang : petites et vertes, puis hautes et dorées.
  const per = Math.max(5, Math.round(size / 0.025));
  const ripe = Math.min(1, t.crop);
  for (let r = 0; r < rows; r++) {
    const y = fy + ((r + 0.5) / rows) * S;
    for (let k = 0; k < per; k++) {
      const x = fx + ((k + 0.5 + (hash(r, k) - 0.5) * 0.4) / per) * S;
      sprout(ctx, x, y, Math.max(2, (0.006 + 0.012 * ripe) * z), ripe);
    }
  }
}

/** Une pousse : verte, puis dorée avec un épi quand elle est mûre. */
function sprout(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, ripe: number): void {
  const g = Math.round(150 + 30 * ripe), r = Math.round(90 + 120 * ripe * ripe);
  ctx.strokeStyle = `rgb(${r},${g},${Math.round(70 - 20 * ripe)})`;
  ctx.lineWidth = Math.max(1, h * 0.18);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - h * 0.3, y - h * 0.8);
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.moveTo(x, y);
  ctx.lineTo(x + h * 0.3, y - h * 0.8);
  ctx.stroke();
  if (ripe > 0.85) {
    ctx.fillStyle = 'rgb(222,186,84)';
    ctx.beginPath();
    ctx.ellipse(x, y - h, h * 0.14, h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- 2. Ce qui se tient debout (huttes, feux, réserves, habitants), dessiné du haut vers le bas de l'écran ---

/** Pointe enflammée d'une torche tenue à la main (pour la lueur), en pixels écran. */
interface Glow {
  x: number;
  y: number;
  size: number;
}

/**
 * Dessine les camps et les habitants, du plus lointain (haut de l'écran) au plus proche,
 * pour que chacun passe devant ce qui est derrière lui. Renvoie les flammes des torches.
 */
export function drawStanding(ctx: CanvasRenderingContext2D, s: PeopleScene): Glow[] {
  const { cam, v, worldW } = s;
  const z = cam.zoom;
  const torches: Glow[] = [];
  if (z < PEOPLE_ZOOM) return torches;
  const items: { y: number; draw: () => void }[] = [];

  for (const t of v.tribes) {
    if (t.population <= 0) continue;
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    if (offscreen(cam, sx, sy, 0.6 * z)) continue;
    if (z >= CAMP_ZOOM) {
      for (const [hx, hy] of hutSpots(t)) items.push({ y: sy + hy * z, draw: () => (t.city ? house : hut)(ctx, sx + hx * z, sy + hy * z, z, t) });
      if (t.wall > 0.02) for (const [wx, wy, a] of wallSpots(t.wall)) items.push({ y: sy + wy * z, draw: () => rampart(ctx, sx + wx * z, sy + wy * z, z, a) });
      if (t.food > 0.05 && t.dries) items.push({ y: sy + RACK[1] * z, draw: () => rack(ctx, sx + RACK[0] * z, sy + RACK[1] * z, z, t) });
      else if (t.food > 0.05) items.push({ y: sy + PILE[1] * z, draw: () => pile(ctx, sx + PILE[0] * z, sy + PILE[1] * z, z, t) });
      if (t.grain > 0.05) items.push({ y: sy + BASKETS[1] * z, draw: () => baskets(ctx, sx + BASKETS[0] * z, sy + BASKETS[1] * z, z, t) });
      if (t.well) items.push({ y: sy + WELL[1] * z, draw: () => well(ctx, sx + WELL[0] * z, sy + WELL[1] * z, z) });
      if (t.hall > 0.02) items.push({ y: sy + HALL[1] * z, draw: () => hall(ctx, sx + HALL[0] * z, sy + HALL[1] * z, z, t) });
      if (t.polity.laws.length) items.push({ y: sy + STELE[1] * z, draw: () => drawStele(ctx, sx + STELE[0] * z, sy + STELE[1] * z, z, t) });
      if (t.granary > 0.02) items.push({ y: sy + GRANARY[1] * z, draw: () => granary(ctx, sx + GRANARY[0] * z, sy + GRANARY[1] * z, z, t.granary) });
      items.push({ y: sy, draw: () => firePit(ctx, sx, sy, z, t.campFire, s.time) });
      // Les bêtes gardées paissent au sud-ouest du camp (une silhouette par bête, au plus douze).
      const beasts = Math.min(12, Math.round(t.herd));
      for (let b = 0; b < beasts; b++) {
        const drift = Math.sin(s.time / 4000 + hash(t.id * 97 + b, 2) * 6) * 0.015;
        const bx = -0.2 + hash(t.id * 97 + b, 0) * 0.17 + drift, by = 0.2 + hash(t.id * 97 + b, 1) * 0.1;
        items.push({ y: sy + by * z, draw: () => beast(ctx, sx + bx * z, sy + by * z, z, hash(t.id * 97 + b, 3) < 0.5) });
      }
    }
  }

  if (z >= CAMP_ZOOM)
    for (const q of s.things ?? []) {
      const sx = screenX(cam, q.x, worldW), sy = screenY(cam, q.y);
      if (!offscreen(cam, sx, sy, 0.1 * z)) items.push({ y: sy, draw: () => drawCampThing(ctx, sx, sy, z, q, v.tribes, s.time) });
    }

  const figures = z >= FIGURE_ZOOM;
  const r = Math.max(2.5, Math.min(5, z * 0.08));
  for (let k = 0; k < v.id.length; k++) {
    // En mer, on ne voit que les navires.
    if (v.gear[k] & Gear.Aboard) continue;
    const sx = screenX(cam, s.x[k], worldW), sy = screenY(cam, s.y[k]);
    if (offscreen(cam, sx, sy, 30)) continue;
    const t = v.tribes[v.tribe[k]];
    if (!figures) {
      items.push({
        y: sy,
        draw: () => {
          const small = v.age[k] < 12 ? 0.7 : 1;
          ctx.beginPath();
          ctx.arc(sx, sy, r * small, 0, Math.PI * 2);
          ctx.fillStyle = rgb(t.color, v.action[k] === Action.Sleep ? 0.55 : 1);
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'rgba(10,14,28,0.9)';
          ctx.stroke();
          if (v.torch[k]) torches.push({ x: sx + r, y: sy - r, size: Math.max(3, r * 0.9) });
        },
      });
      continue;
    }
    items.push({ y: sy, draw: () => person(ctx, s, k, sx, sy, torches) });
  }

  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
  return torches;
}

/** Hutte de branches (ou, dans un village, hutte au toit de chaume), vue de face. */
function hut(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: TribeView): void {
  const k = 0.6 + 0.4 * Math.min(1, t.shelter);
  const w = (t.village ? 0.085 : 0.075) * z * k, h = (t.village ? 0.07 : 0.058) * z * k;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.08, y, w * 0.62, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  const dome = () => {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x - w * 0.48, y - h * 0.95, x, y - h);
    ctx.quadraticCurveTo(x + w * 0.48, y - h * 0.95, x + w / 2, y);
    ctx.closePath();
  };
  ctx.fillStyle = t.village ? 'rgb(176,150,92)' : 'rgb(112,84,52)';
  dome();
  ctx.fill();
  // Branches (ou bottes de chaume).
  ctx.save();
  dome();
  ctx.clip();
  ctx.strokeStyle = t.village ? 'rgba(120,96,52,0.8)' : 'rgba(70,50,30,0.85)';
  ctx.lineWidth = Math.max(1, w * 0.04);
  ctx.beginPath();
  if (t.village) {
    for (let r = 1; r < 5; r++) {
      ctx.moveTo(x - w / 2, y - (h * r) / 5);
      ctx.lineTo(x + w / 2, y - (h * r) / 5);
    }
  } else {
    for (let k2 = -3; k2 <= 3; k2++) {
      ctx.moveTo(x + (k2 * w) / 7, y);
      ctx.lineTo(x + (k2 * w) / 20, y - h * 1.05);
    }
  }
  ctx.stroke();
  // Lumière à gauche, ombre à droite.
  const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, 'rgba(255,240,200,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = g;
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.restore();
  // Bouts de branches qui dépassent au sommet.
  if (!t.village) {
    ctx.strokeStyle = 'rgb(84,62,38)';
    ctx.lineWidth = Math.max(1, w * 0.035);
    ctx.beginPath();
    ctx.moveTo(x - w * 0.06, y - h * 0.92);
    ctx.lineTo(x + w * 0.1, y - h * 1.18);
    ctx.moveTo(x + w * 0.06, y - h * 0.92);
    ctx.lineTo(x - w * 0.12, y - h * 1.14);
    ctx.stroke();
  }
  // Entrée.
  ctx.fillStyle = 'rgba(30,20,12,0.9)';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.13, h * 0.42, 0, Math.PI, 0);
  ctx.fill();
}

/** Dans une cité : une maison de brique crue à toit plat, serrée contre ses voisines. */
function house(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: TribeView): void {
  const k = 0.7 + 0.3 * Math.min(1, t.shelter);
  const w = 0.09 * z * k, wall = 0.05 * z * k, top = 0.03 * z * k;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x - w * 0.5, y - w * 0.04, w * 1.1, w * 0.12);
  ctx.fillStyle = 'rgb(186,150,108)';
  ctx.fillRect(x - w / 2, y - wall, w, wall);
  ctx.fillStyle = 'rgb(214,182,138)';
  ctx.fillRect(x - w / 2, y - wall - top, w, top);
  ctx.strokeStyle = 'rgba(110,80,52,0.8)';
  ctx.lineWidth = Math.max(1, w * 0.03);
  ctx.strokeRect(x - w / 2, y - wall - top, w, top);
  ctx.fillStyle = 'rgb(48,32,22)';
  ctx.fillRect(x - w * 0.1, y - wall * 0.75, w * 0.2, wall * 0.75);
  ctx.fillRect(x + w * 0.22, y - wall * 0.75, w * 0.1, wall * 0.25);
}

/** Un pan du rempart de terre et de pierre, tourné selon l'angle du mur. */
function rampart(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, angle: number): void {
  const L = 0.058 * z, h = 0.034 * z;
  const dx = (Math.cos(angle) * L) / 2, dy = (Math.sin(angle) * L) / 2;
  const t = 0.008 * z;
  ctx.fillStyle = 'rgb(140,116,88)';
  ctx.beginPath();
  ctx.moveTo(x - dx, y - dy);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineTo(x + dx, y + dy - h);
  ctx.lineTo(x - dx, y - dy - h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgb(176,150,116)';
  ctx.beginPath();
  ctx.moveTo(x - dx, y - dy - h);
  ctx.lineTo(x + dx, y + dy - h);
  ctx.lineTo(x + dx, y + dy - h - t);
  ctx.lineTo(x - dx, y - dy - h - t);
  ctx.closePath();
  ctx.fill();
}

/** Le grenier : une petite maison sur pilotis, à l'abri des rongeurs. Pas fini, on n'en voit que les poteaux et le plancher. */
function granary(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, built: number): void {
  const w = 0.1 * z, leg = 0.028 * z, wall = 0.045 * z * Math.min(1, built * 1.6);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.6, w * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgb(92,66,40)';
  for (const lx of [-0.42, -0.14, 0.14, 0.42]) ctx.fillRect(x + lx * w - w * 0.03, y - leg, w * 0.06, leg);
  ctx.fillRect(x - w * 0.54, y - leg - w * 0.05, w * 1.08, w * 0.07);
  ctx.fillStyle = 'rgb(190,158,112)';
  ctx.fillRect(x - w * 0.46, y - leg - w * 0.05 - wall, w * 0.92, wall);
  if (built < 0.7) return;
  ctx.fillStyle = 'rgba(40,26,16,0.85)';
  ctx.fillRect(x - w * 0.09, y - leg - w * 0.05 - wall * 0.75, w * 0.18, wall * 0.75);
  roof(ctx, x, y - leg - w * 0.05 - wall, w * 1.2, 0.05 * z, 'rgb(168,138,78)');
}

/** Le temple (murs clairs, marches) ou la maison du chef (longue maison de bois) : le plus grand bâtiment du village. */
function hall(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: TribeView): void {
  const temple = t.hallKind === 'temple';
  const w = (temple ? 0.15 : 0.18) * z, wall = 0.07 * z * Math.min(1, t.hall * 1.4);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.62, w * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  if (temple) {
    ctx.fillStyle = 'rgb(150,138,118)';
    ctx.fillRect(x - w * 0.58, y - w * 0.07, w * 1.16, w * 0.09);
  }
  ctx.fillStyle = temple ? 'rgb(214,200,172)' : 'rgb(138,100,64)';
  ctx.fillRect(x - w / 2, y - w * 0.05 - wall, w, wall);
  ctx.fillStyle = temple ? 'rgb(176,92,60)' : 'rgb(98,68,42)';
  for (const c of [-0.44, -0.24, 0.24, 0.44]) ctx.fillRect(x + c * w - w * 0.025, y - w * 0.05 - wall, w * 0.05, wall);
  if (t.hall < 0.7) return;
  ctx.fillStyle = 'rgb(38,26,18)';
  ctx.fillRect(x - w * 0.08, y - w * 0.05 - wall * 0.75, w * 0.16, wall * 0.75);
  roof(ctx, x, y - w * 0.05 - wall, w * 1.14, (temple ? 0.035 : 0.06) * z, temple ? 'rgb(150,120,80)' : 'rgb(150,122,70)');
}

/** Le puits : une margelle de pierre, l'eau sombre au fond, une perche pour le seau. */
function well(ctx: CanvasRenderingContext2D, x: number, y: number, z: number): void {
  const r = 0.018 * z;
  ctx.fillStyle = 'rgb(128,122,114)';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2);
  ctx.ellipse(x, y - r * 0.5, r, r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgb(34,58,74)';
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.5, r * 0.7, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgb(92,66,40)';
  ctx.lineWidth = Math.max(1, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(x - r, y - r * 0.4);
  ctx.lineTo(x - r, y - r * 2.2);
  ctx.lineTo(x + r * 0.2, y - r * 2.2);
  ctx.lineTo(x + r * 0.2, y - r * 1.1);
  ctx.stroke();
}

/** Un toit de chaume à deux pentes, posé à la hauteur y. */
function roof(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - w * 0.3, y - h);
  ctx.lineTo(x + w * 0.3, y - h);
  ctx.lineTo(x + w / 2, y);
  ctx.closePath();
  ctx.fill();
}

/** Le foyer : un cercle de pierres, du bois, et le feu s'il brûle (sinon des cendres). */
function firePit(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, fire: number, time: number): void {
  if (z < CAMP_ZOOM) return;
  const R = 0.024 * z;
  ctx.fillStyle = fire > 0 ? 'rgba(40,30,24,0.8)' : 'rgba(120,116,110,0.8)';
  ctx.beginPath();
  ctx.ellipse(x, y, R, R * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgb(128,122,114)';
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * R, y + Math.sin(a) * R * 0.5, R * 0.2, R * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgb(90,62,36)';
  ctx.lineWidth = Math.max(1.2, R * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - R * 0.7, y + R * 0.15);
  ctx.lineTo(x + R * 0.6, y - R * 0.25);
  ctx.moveTo(x - R * 0.6, y - R * 0.25);
  ctx.lineTo(x + R * 0.7, y + R * 0.15);
  ctx.stroke();
  if (fire > 0) flameShape(ctx, x, y - R * 0.1, R * (0.9 + 1.1 * fire), time, x);
}

/** Flammes dessinées (visibles même en plein jour) : deux langues qui ondulent. */
function flameShape(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, time: number, seed: number): void {
  for (const [k, col, scale] of [[0, 'rgba(240,110,30,0.9)', 1], [1, 'rgba(255,214,110,0.95)', 0.6]] as const) {
    const f = 0.85 + 0.15 * Math.sin(time * 0.02 + seed + k * 2);
    const hh = h * scale * f, ww = h * 0.42 * scale;
    const sway = Math.sin(time * 0.013 + seed * 0.7 + k) * ww * 0.35;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - ww, y);
    ctx.quadraticCurveTo(x - ww * 0.9, y - hh * 0.55, x + sway, y - hh);
    ctx.quadraticCurveTo(x + ww * 0.9, y - hh * 0.55, x + ww, y);
    ctx.closePath();
    ctx.fill();
  }
}

/** Séchoir à viande : deux piquets, une perche, des lanières de viande dans la fumée. */
function rack(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: TribeView): void {
  const w = 0.05 * z, h = 0.034 * z;
  ctx.strokeStyle = 'rgb(96,70,42)';
  ctx.lineWidth = Math.max(1, 0.004 * z);
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - w / 2, y - h);
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y - h);
  ctx.moveTo(x - w * 0.6, y - h);
  ctx.lineTo(x + w * 0.6, y - h);
  ctx.stroke();
  const n = Math.max(1, Math.min(8, Math.round((t.food / Math.max(1, t.population) / 0.3) * 6)));
  ctx.fillStyle = 'rgb(128,52,36)';
  for (let k = 0; k < n; k++) {
    const sx = x - w * 0.42 + (k / Math.max(1, 7)) * w * 0.84;
    ctx.fillRect(sx - w * 0.035, y - h, w * 0.07, h * (0.45 + 0.15 * hash(k, t.id)));
  }
}

/** Tas de nourriture fraîche (baies, racines, viande). */
function pile(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: TribeView): void {
  const w = Math.min(0.05, 0.02 + 0.03 * (t.food / Math.max(1, t.population))) * z;
  ctx.fillStyle = 'rgb(104,96,52)';
  ctx.beginPath();
  ctx.ellipse(x, y - w * 0.15, w * 0.5, w * 0.3, 0, Math.PI, 0);
  ctx.fill();
  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = k % 2 ? 'rgb(150,40,50)' : 'rgb(140,80,50)';
    ctx.beginPath();
    ctx.arc(x + (hash(k, 7) - 0.5) * w * 0.7, y - w * (0.1 + hash(k, 8) * 0.25), Math.max(1, w * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Paniers de grain. */
/** Une bête gardée (chèvre ou mouton), de profil. */
function beast(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, left: boolean): void {
  const w = 0.03 * z, h = 0.016 * z;
  if (w < 1.5) return;
  const d = left ? -1 : 1;
  ctx.strokeStyle = 'rgb(70,55,40)';
  ctx.lineWidth = Math.max(0.6, w * 0.08);
  ctx.beginPath();
  for (const lx of [-0.35, 0.35]) {
    ctx.moveTo(x + lx * w, y - h * 0.2);
    ctx.lineTo(x + lx * w, y + h * 0.6);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgb(214,200,176)';
  ctx.beginPath();
  ctx.ellipse(x, y - h * 0.5, w * 0.5, h * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgb(150,128,100)';
  ctx.beginPath();
  ctx.ellipse(x + d * w * 0.55, y - h * 0.9, w * 0.17, h * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

function baskets(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: TribeView): void {
  const n = Math.max(1, Math.min(6, Math.round((t.grain / Math.max(1, t.population)) * 6)));
  const w = 0.018 * z;
  for (let k = 0; k < n; k++) {
    const bx = x + (k % 3) * w * 1.15, by = y + Math.floor(k / 3) * w * 0.7;
    ctx.fillStyle = 'rgb(188,160,104)';
    ctx.beginPath();
    ctx.moveTo(bx - w / 2, by - w * 0.8);
    ctx.lineTo(bx - w * 0.38, by);
    ctx.lineTo(bx + w * 0.38, by);
    ctx.lineTo(bx + w / 2, by - w * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgb(224,196,108)';
    ctx.beginPath();
    ctx.ellipse(bx, by - w * 0.8, w / 2, w * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- Les habitants ---

const SKIN: [number, number, number][] = [[214, 170, 128], [190, 140, 100], [160, 112, 76], [128, 88, 60], [100, 68, 46]];
const HAIR = ['rgb(36,28,22)', 'rgb(58,40,26)', 'rgb(24,20,18)', 'rgb(92,62,36)'];

type Pose = 'stand' | 'walk' | 'run' | 'sit' | 'bend' | 'kneel' | 'lie';

function poseOf(action: Action, moving: boolean): Pose {
  if (action === Action.Sleep) return 'lie';
  if (action === Action.Flee) return 'run';
  // En bataille on se bouscule, mais on ne se promène pas.
  if (action === Action.Fight) return 'stand';
  if (moving) return 'walk';
  switch (action) {
    case Action.Idle:
    case Action.EatProvisions:
    case Action.TakeStore:
    case Action.Share:
    case Action.WarmByFire:
    case Action.Knap:
    case Action.Work:
    case Action.MakeClothes:
    case Action.Socialize:
    case Action.Shelter:
    case Action.Assemble:
      return 'sit';
    case Action.Gather:
    case Action.Drink:
    case Action.Sow:
    case Action.Harvest:
    case Action.Scavenge:
    case Action.Store:
    case Action.TakeFire:
      return 'bend';
    case Action.FeedFire:
    case Action.MakeFire:
      return 'kneel';
    default:
      return 'stand';
  }
}

/** Un petit personnage vu de profil, dont la pose dit ce qu'il fait. */
function person(ctx: CanvasRenderingContext2D, s: PeopleScene, k: number, x: number, y: number, torches: Glow[]): void {
  const { v, cam } = s;
  const z = cam.zoom;
  const id = v.id[k];
  const t = v.tribes[v.tribe[k]];
  const age = v.age[k];
  const scale = age < 4 ? 0.5 : age < 12 ? 0.5 + (age - 4) * 0.05 : 1;
  const H = Math.max(10, PERSON_HEIGHT * z) * scale;
  const speed = Math.hypot(s.vx[k], s.vy[k]);
  const action = v.action[k] as Action;
  // Devant l'assemblée, celui qui parle est debout.
  const pose = action === Action.Assemble && speed <= 0.002 && v.leaders[v.tribe[k]] === id ? 'stand' : poseOf(action, speed > 0.002);
  const gear = v.gear[k];
  const facing = sideOf(gear) || (s.vx[k] < -0.0005 ? -1 : s.vx[k] > 0.0005 ? 1 : hash(id, 1) < 0.5 ? -1 : 1);
  const skin = SKIN[(hash(id, 2) * SKIN.length) | 0];
  const skinCss = rgb(skin);
  const hair = age > 50 ? 'rgb(176,174,168)' : HAIR[(hash(id, 3) * HAIR.length) | 0];
  const female = v.sex[k] === 0;
  const body = rgb(v.bound[k] === 1 ? UNDYED : t.color);
  const selected = id === s.selectedId;
  const lw = Math.max(1.2, H * 0.1);

  // Ombre au sol.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y, pose === 'lie' ? H * 0.55 : H * 0.22, H * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  if (selected) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, H * 0.6, H * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (pose === 'lie') {
    // Allongé : une peau ou une couverture, la tête d'un côté.
    const hx = x - facing * H * 0.42;
    ctx.fillStyle = v.clothes[k] ? 'rgb(128,94,62)' : body;
    ctx.beginPath();
    ctx.ellipse(x + facing * H * 0.08, y - H * 0.1, H * 0.42, H * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skinCss;
    ctx.beginPath();
    ctx.arc(hx, y - H * 0.12, H * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(hx - facing * H * 0.03, y - H * 0.14, H * 0.1, 0, Math.PI * 2);
    ctx.fill();
    // Un blessé tombé au combat ne dort pas.
    if (z >= NAME_ZOOM * 0.9 && !gear) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = `600 ${Math.round(H * 0.32)}px system-ui, sans-serif`;
      const p = (s.time / 900 + hash(id, 4)) % 1;
      ctx.globalAlpha = 1 - p;
      ctx.fillText('z', x + H * 0.1, y - H * (0.4 + p * 0.5));
      ctx.globalAlpha = 1;
    }
    return;
  }

  if (gear & Gear.Mounted) {
    drawHorse(ctx, x, y, H, facing, pose === 'walk', s.time, id);
    y -= H * 0.42;
  }

  // Repères du corps selon la pose (y vers le haut = négatif).
  let hipY = y - H * 0.46, shoulderX = x, shoulderY = y - H * 0.78, lean = 0;
  if (pose === 'sit') {
    hipY = y - H * 0.12;
    shoulderY = y - H * 0.46;
  } else if (pose === 'kneel') {
    hipY = y - H * 0.28;
    shoulderY = y - H * 0.58;
    lean = 0.25;
  } else if (pose === 'bend') {
    lean = 0.75;
    shoulderY = y - H * 0.62;
  }
  shoulderX = x + facing * lean * H * 0.28;
  const headX = shoulderX + facing * lean * H * 0.12, headY = shoulderY - H * 0.16;

  // Jambes.
  ctx.strokeStyle = rgb(skin.map((c) => c - 30) as [number, number, number]);
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (pose === 'sit') {
    ctx.moveTo(x, hipY);
    ctx.lineTo(x + facing * H * 0.26, y - H * 0.04);
    ctx.lineTo(x + facing * H * 0.3, y);
  } else if (pose === 'kneel') {
    ctx.moveTo(x, hipY);
    ctx.lineTo(x + facing * H * 0.1, y - H * 0.02);
    ctx.lineTo(x - facing * H * 0.16, y);
  } else {
    const swing = pose === 'walk' || pose === 'run' ? Math.sin(s.time * (pose === 'run' ? 0.03 : 0.016) + hash(id, 5) * 6) * (pose === 'run' ? 0.5 : 0.32) : 0.08;
    for (const sgn of [1, -1]) {
      ctx.moveTo(x, hipY);
      ctx.lineTo(x + Math.sin(swing * sgn) * H * 0.46, y);
    }
  }
  ctx.stroke();

  // Corps (aux couleurs de la tribu, cerné de sombre pour bien se détacher du sol),
  // et la peau portée en cape par ceux qui ont des vêtements.
  ctx.beginPath();
  ctx.moveTo(x, hipY);
  ctx.lineTo(shoulderX, shoulderY + H * 0.04);
  ctx.strokeStyle = 'rgba(20,14,10,0.75)';
  ctx.lineWidth = Math.max(3, H * 0.3 + 2);
  ctx.stroke();
  ctx.strokeStyle = body;
  ctx.lineWidth = Math.max(2, H * 0.3);
  ctx.stroke();
  if (v.clothes[k]) {
    ctx.strokeStyle = 'rgb(132,96,62)';
    ctx.lineWidth = Math.max(2, H * 0.27);
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY + H * 0.02);
    ctx.lineTo(shoulderX + (x - shoulderX) * 0.45, shoulderY + (hipY - shoulderY) * 0.45);
    ctx.stroke();
  }

  // Bras et ce qu'il tient.
  ctx.strokeStyle = skinCss;
  ctx.lineWidth = lw;
  ctx.beginPath();
  let hand: [number, number];
  if (v.torch[k]) hand = [shoulderX + facing * H * 0.18, shoulderY - H * 0.22];
  else if (pose === 'bend' || pose === 'kneel') hand = [shoulderX + facing * H * 0.22, y - H * 0.04];
  else if (pose === 'run') hand = [shoulderX - facing * H * 0.2, shoulderY - H * 0.12];
  else if (pose === 'walk') hand = [shoulderX + Math.sin(s.time * 0.016 + hash(id, 5) * 6) * H * 0.18, shoulderY + H * 0.3];
  else if (pose === 'sit') hand = [shoulderX + facing * H * 0.2, shoulderY + H * 0.24];
  else hand = [shoulderX + facing * H * 0.08, shoulderY + H * 0.34];
  ctx.moveTo(shoulderX, shoulderY + H * 0.03);
  ctx.lineTo(hand[0], hand[1]);
  ctx.stroke();

  if (action === Action.Hunt) {
    // Une lance (avec une pointe de pierre pour ceux qui ont un outil).
    const tip: [number, number] = [hand[0] + facing * H * 0.42, hand[1] - H * 0.62];
    ctx.strokeStyle = 'rgb(110,80,46)';
    ctx.lineWidth = Math.max(1, H * 0.05);
    ctx.beginPath();
    ctx.moveTo(hand[0] - facing * H * 0.22, hand[1] + H * 0.32);
    ctx.lineTo(tip[0], tip[1]);
    ctx.stroke();
    if (v.tool[k]) {
      ctx.fillStyle = 'rgb(150,146,140)';
      ctx.beginPath();
      ctx.moveTo(tip[0] + facing * H * 0.08, tip[1] - H * 0.12);
      ctx.lineTo(tip[0] - facing * H * 0.05, tip[1] + H * 0.02);
      ctx.lineTo(tip[0] + facing * H * 0.06, tip[1] + H * 0.04);
      ctx.closePath();
      ctx.fill();
    }
  } else if (action === Action.Build) {
    // Une branche portée sur l'épaule.
    ctx.strokeStyle = 'rgb(96,70,40)';
    ctx.lineWidth = Math.max(1, H * 0.06);
    ctx.beginPath();
    ctx.moveTo(shoulderX - facing * H * 0.35, shoulderY - H * 0.05);
    ctx.lineTo(shoulderX + facing * H * 0.4, shoulderY - H * 0.2);
    ctx.stroke();
  } else if (action === Action.Knap && pose === 'sit') {
    ctx.fillStyle = 'rgb(140,136,128)';
    ctx.beginPath();
    ctx.arc(hand[0] + facing * H * 0.05, hand[1], Math.max(1, H * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
  if (v.torch[k]) {
    // Une branche enflammée tenue haut.
    ctx.strokeStyle = 'rgb(84,58,34)';
    ctx.lineWidth = Math.max(1, H * 0.06);
    ctx.beginPath();
    ctx.moveTo(hand[0], hand[1] + H * 0.08);
    ctx.lineTo(hand[0] + facing * H * 0.08, hand[1] - H * 0.22);
    ctx.stroke();
    const fx = hand[0] + facing * H * 0.09, fy = hand[1] - H * 0.24;
    flameShape(ctx, fx, fy + H * 0.05, H * 0.3, s.time, id);
    torches.push({ x: fx, y: fy, size: Math.max(3, H * 0.2) });
  }
  // Provisions portées sur le dos, pour qui revient chargé.
  if (v.provisions[k] > 0.5 && (pose === 'walk' || pose === 'stand')) {
    ctx.fillStyle = 'rgb(140,104,64)';
    ctx.beginPath();
    ctx.arc(shoulderX - facing * H * 0.15, shoulderY + H * 0.12, H * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }

  if (gear) drawArms(ctx, shoulderX, shoulderY, H, facing, action === Action.Fight, t.color, gear, s.time, id);

  // Tête et cheveux (plus longs chez les femmes).
  const hr = H * 0.13;
  if (female) {
    ctx.fillStyle = hair;
    ctx.fillRect(headX - facing * hr * 1.1 - hr * 0.5, headY - hr * 0.2, hr, hr * 1.9);
  }
  ctx.fillStyle = skinCss;
  ctx.beginPath();
  ctx.arc(headX, headY, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,10,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(headX - facing * hr * 0.2, headY - hr * 0.25, hr * 0.92, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  if (gear & Gear.Helmet) drawHelmet(ctx, headX, headY, hr, facing, (gear & Gear.Captain) > 0);
}

// --- 3. Lueurs (par-dessus la nuit) ---

/** Lueurs des feux de camp et des torches (mode « additif » : elles brillent dans le noir). */
export function drawGlows(ctx: CanvasRenderingContext2D, s: PeopleScene, torches: Glow[]): void {
  const { cam, v, worldW } = s;
  const z = cam.zoom;
  for (const t of v.tribes) {
    if (t.population <= 0 || t.campFire <= 0) continue;
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    if (z < PEOPLE_ZOOM) drawFlame(ctx, sx + 9, sy - 2, 5, t.campFire, s.time);
    else if (z < CAMP_ZOOM) drawFlame(ctx, sx, sy, Math.max(7, 0.1 * z), t.campFire, s.time);
    else drawFlame(ctx, sx, sy - 0.02 * z, 0.035 * z, t.campFire, s.time);
  }
  for (const g of torches) drawFlame(ctx, g.x, g.y, g.size, 0.8, s.time);
}

/** Une petite flamme lumineuse (feu de camp, branche portée). */
function drawFlame(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, strength: number, time: number): void {
  const flicker = 0.85 + 0.15 * Math.sin(time * 0.015 + x);
  const r = size * (1.6 + strength) * flicker;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,230,150,0.95)');
  g.addColorStop(0.35, `rgba(255,140,40,${0.6 + 0.3 * strength})`);
  g.addColorStop(1, 'rgba(220,60,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** Fumée qui monte des feux de camp (de près). */
export function drawSmoke(ctx: CanvasRenderingContext2D, s: PeopleScene): void {
  const { cam, v, worldW } = s;
  const z = cam.zoom;
  if (z < CAMP_ZOOM) return;
  for (const t of v.tribes) {
    if (t.population <= 0 || t.campFire <= 0) continue;
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    if (offscreen(cam, sx, sy, 0.4 * z)) continue;
    for (let k = 0; k < 7; k++) {
      const p = (s.time / 3200 + k / 7) % 1;
      const r = (0.008 + 0.03 * p) * z;
      ctx.fillStyle = `rgba(200,200,205,${0.28 * (1 - p) * Math.min(1, t.campFire + 0.3)})`;
      ctx.beginPath();
      ctx.arc(sx + (p * 0.05 + Math.sin(p * 5 + k) * 0.008) * z, sy - (0.04 + p * 0.22) * z, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// --- 4. Étiquettes (toujours lisibles, même la nuit) ---

export function drawLabels(ctx: CanvasRenderingContext2D, s: PeopleScene, tag: (t: TribeView) => string = (t) => `${t.name} · ${t.population}`, focus = -1, always = false): void {
  const { cam, v, worldW } = s;
  const z = cam.zoom;
  if (z < PEOPLE_ZOOM || always) {
    // Vue lointaine : un repère par tribu, avec son nom et sa population.
    const marks: TribeMark[] = [];
    for (const t of v.tribes) {
      if (t.population <= 0) continue;
      marks.push({ x: screenX(cam, t.campX, worldW), y: screenY(cam, t.campY), text: tag(t), color: t.color, weight: t.population, first: t.id === focus });
    }
    drawTribeMarks(ctx, marks);
    return;
  }
  // De près : le prénom sous chaque personnage (sans chevauchement), toujours celui de la personne suivie.
  const figures = z >= FIGURE_ZOOM;
  ctx.textAlign = 'center';
  ctx.font = `600 ${z >= NAME_ZOOM ? 11 : 12}px system-ui, sans-serif`;
  const taken: [number, number, number, number][] = [];
  const order: number[] = [];
  for (let k = 0; k < v.id.length; k++) if (v.id[k] === s.selectedId) order.unshift(k);
  if (z >= NAME_ZOOM) for (let k = 0; k < v.id.length; k++) if (v.id[k] !== s.selectedId && v.action[k] !== Action.Fight && !(v.gear[k] & Gear.Aboard)) order.push(k);
  for (const k of order) {
    const sx = screenX(cam, s.x[k], worldW), sy = screenY(cam, s.y[k]);
    if (offscreen(cam, sx, sy, 40)) continue;
    const name = v.names[k];
    const w = ctx.measureText(name).width + 6;
    const ly = sy + (figures ? 13 : 16);
    const box: [number, number, number, number] = [sx - w / 2, ly - 10, w, 13];
    if (taken.some((b) => b[0] < box[0] + box[2] && box[0] < b[0] + b[2] && b[1] < box[1] + box[3] && box[1] < b[1] + b[3])) continue;
    taken.push(box);
    const sel = v.id[k] === s.selectedId;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10,14,28,0.85)';
    ctx.strokeText(name, sx, ly);
    ctx.fillStyle = sel ? '#fff' : 'rgba(255,255,255,0.82)';
    ctx.fillText(name, sx, ly);
    if (sel && !figures) {
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(2.5, Math.min(5, z * 0.08)) + 5, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
  }
}

/** Les lumières dans la nuit : feux de camp (visibles de très loin) et torches. */
export function peopleLights(s: PeopleScene, out: Light[]): void {
  const { v } = s;
  for (const t of v.tribes) {
    if (t.population <= 0 || t.campFire <= 0) continue;
    out.push({ x: t.campX, y: t.campY, r: 0.3 * (0.6 + 0.4 * t.campFire), minPx: 7, strength: 0.65 + 0.35 * t.campFire });
  }
  for (let k = 0; k < v.id.length; k++) if (v.torch[k]) out.push({ x: s.x[k], y: s.y[k], r: 0.07, minPx: 4, strength: 0.75 });
  for (const q of s.things ?? []) if (q.kind === 'feu') out.push({ x: q.x, y: q.y, r: 0.12, minPx: 5, strength: 0.8 });
}

/** Ce qui se trouve sous le doigt : un habitant (indice dans la vue), une tribu, ou rien. */
export function hitTest(
  cam: Camera,
  v: PeopleView,
  px: Float32Array,
  py: Float32Array,
  worldW: number,
  sx: number,
  sy: number,
): { kind: 'person'; k: number } | { kind: 'tribe'; id: number } | null {
  let best = -1, bestD = 16;
  if (cam.zoom < PEOPLE_ZOOM) {
    for (const t of v.tribes) {
      if (t.population <= 0) continue;
      const d = Math.hypot(screenX(cam, t.campX, worldW) - sx, screenY(cam, t.campY) - sy);
      if (d < bestD + 6) (bestD = d), (best = t.id);
    }
    return best >= 0 ? { kind: 'tribe', id: best } : null;
  }
  // Un personnage se touche plutôt au milieu du corps qu'aux pieds.
  const lift = cam.zoom >= FIGURE_ZOOM ? Math.max(10, PERSON_HEIGHT * cam.zoom) * 0.45 : 0;
  bestD = Math.max(16, lift * 1.1);
  for (let k = 0; k < v.id.length; k++) {
    const d = Math.hypot(screenX(cam, px[k], worldW) - sx, screenY(cam, py[k]) - lift - sy);
    if (d < bestD) (bestD = d), (best = k);
  }
  return best >= 0 ? { kind: 'person', k: best } : null;
}
