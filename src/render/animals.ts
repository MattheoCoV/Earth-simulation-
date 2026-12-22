import { waterways } from '../world/waterways';
import type { ClimateView } from '../climate/climate';
import { Biome } from '../world/biomes';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { hash } from './detail';

/**
 * Le gibier. La simulation ne connaît qu'une densité par case (pas d'animaux un par un) :
 * de près, on la montre par de petits troupeaux qui broutent et se déplacent lentement.
 * Plus il y a de gibier sur une case, plus il y a de bêtes dessinées.
 */

/** Zoom à partir duquel on voit les troupeaux. */
export const ANIMAL_ZOOM = 90;

type Species = { body: [number, number, number]; size: number; horns: boolean };
const SPECIES: Partial<Record<Biome, Species>> = {
  [Biome.Savanna]: { body: [196, 156, 96], size: 1, horns: true }, // antilopes
  [Biome.Grassland]: { body: [92, 64, 42], size: 1.35, horns: true }, // bisons
  [Biome.Shrubland]: { body: [176, 152, 118], size: 0.85, horns: true }, // chèvres sauvages
  [Biome.Desert]: { body: [190, 160, 120], size: 0.85, horns: true },
  [Biome.Tundra]: { body: [138, 120, 98], size: 1.1, horns: true }, // rennes
  [Biome.Taiga]: { body: [126, 100, 78], size: 1.15, horns: true },
  [Biome.Mountain]: { body: [146, 136, 124], size: 0.9, horns: true }, // bouquetins
  [Biome.TemperateForest]: { body: [152, 94, 56], size: 1, horns: false }, // cerfs et biches
  [Biome.TropicalForest]: { body: [140, 96, 60], size: 0.9, horns: false },
  [Biome.Rainforest]: { body: [96, 70, 50], size: 0.9, horns: false },
  [Biome.Beach]: { body: [150, 120, 90], size: 0.8, horns: false },
};

const css = (c: [number, number, number], d = 0) => `rgb(${Math.max(0, c[0] + d)},${Math.max(0, c[1] + d)},${Math.max(0, c[2] + d)})`;

/**
 * @param t temps d'animation (heures de jeu, ralenti aux vitesses rapides) : les troupeaux avancent avec lui
 */
export function drawAnimals(ctx: CanvasRenderingContext2D, cam: Camera, world: World, climate: ClimateView | null, t: number): void {
  const z = cam.zoom;
  if (!climate || z < ANIMAL_ZOOM) return;
  const W = world.width, H = world.height;
  const water = waterways(world);
  const x0 = Math.floor(cam.cx - cam.viewW / 2 / z) - 1, x1 = Math.ceil(cam.cx + cam.viewW / 2 / z);
  const y0 = Math.max(0, Math.floor(cam.cy - cam.viewH / 2 / z) - 1), y1 = Math.min(H - 1, Math.ceil(cam.cy + cam.viewH / 2 / z));
  ctx.save();
  ctx.globalAlpha = Math.min(1, (z - ANIMAL_ZOOM) / 40);
  // Une bête mesure environ 3 % d'une case (un peu moins qu'un habitant), au moins 4 pixels.
  const unit = Math.max(4, 0.03 * z);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const i = ty * W + (((tx % W) + W) % W);
      if (world.elevation[i] < 0) continue;
      const sp = SPECIES[world.biome[i] as Biome];
      if (!sp) continue;
      const g = climate.game[i] / 255;
      const count = Math.floor(g * 9 + hash(i, 1));
      if (count <= 0) continue;
      // Le troupeau tourne lentement dans sa case (un tour en deux jours environ).
      const w1 = 0.12 + hash(i, 2) * 0.08, w2 = 0.1 + hash(i, 3) * 0.08;
      const p1 = hash(i, 4) * 6.28, p2 = hash(i, 5) * 6.28;
      const hx = tx + 0.5 + Math.sin(t * w1 + p1) * 0.26;
      const hy = ty + 0.5 + Math.cos(t * w2 + p2) * 0.26;
      const facing = Math.cos(t * w1 + p1) >= 0 ? 1 : -1;
      for (let k = 0; k < count; k++) {
        const ax = hx + (hash(i, 10 + k) - 0.5) * 0.16 + Math.sin(t * 0.6 + k * 2.1) * 0.008;
        const ay = hy + (hash(i, 30 + k) - 0.5) * 0.11;
        // Pas dans l'eau.
        const j = Math.min(H - 1, Math.max(0, Math.floor(ay))) * W + (((Math.floor(ax) % W) + W) % W);
        if (world.elevation[j] < 0 || water.lakeDistance(ax, ay) < 0.02) continue;
        let dx = ax - cam.cx;
        if (dx > W / 2) dx -= W;
        if (dx < -W / 2) dx += W;
        const sx = cam.viewW / 2 + dx * z, sy = cam.viewH / 2 + (ay - cam.cy) * z;
        if (sx < -20 || sy < -20 || sx > cam.viewW + 20 || sy > cam.viewH + 20) continue;
        const grazing = Math.sin(t * 0.9 + k * 1.7 + p2) > 0.1;
        animal(ctx, sx, sy, unit * sp.size * (0.85 + hash(i, 50 + k) * 0.3), facing * (hash(i, 70 + k) < 0.2 ? -1 : 1), grazing, sp);
      }
    }
  }
  ctx.restore();
}

/** Une bête vue de profil : corps, pattes, cou et tête (baissée quand elle broute). */
function animal(ctx: CanvasRenderingContext2D, x: number, y: number, L: number, facing: number, grazing: boolean, sp: Species): void {
  const h = L * 0.42;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y, L * 0.5, L * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pattes.
  ctx.strokeStyle = css(sp.body, -40);
  ctx.lineWidth = Math.max(1, L * 0.07);
  ctx.beginPath();
  for (const lx of [-0.32, -0.2, 0.2, 0.32]) {
    ctx.moveTo(x + lx * L * facing, y - h * 0.9);
    ctx.lineTo(x + lx * L * facing, y);
  }
  ctx.stroke();
  // Corps.
  ctx.fillStyle = css(sp.body);
  ctx.beginPath();
  ctx.ellipse(x, y - h * 1.15, L * 0.42, h * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cou et tête.
  const nx = x + L * 0.36 * facing, ny = y - h * 1.3;
  const hx = x + L * (grazing ? 0.55 : 0.5) * facing, hy = grazing ? y - h * 0.35 : y - h * 2;
  ctx.strokeStyle = css(sp.body);
  ctx.lineWidth = Math.max(1.2, L * 0.13);
  ctx.beginPath();
  ctx.moveTo(nx, ny);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = css(sp.body, -12);
  ctx.beginPath();
  ctx.ellipse(hx + L * 0.05 * facing, hy, L * 0.12, L * 0.08, grazing ? 0.6 * facing : 0, 0, Math.PI * 2);
  ctx.fill();
  if (sp.horns && L > 7) {
    ctx.strokeStyle = 'rgba(60,48,36,0.9)';
    ctx.lineWidth = Math.max(0.8, L * 0.04);
    ctx.beginPath();
    ctx.moveTo(hx, hy - L * 0.05);
    ctx.lineTo(hx - L * 0.06 * facing, hy - L * 0.2);
    ctx.stroke();
  }
}
