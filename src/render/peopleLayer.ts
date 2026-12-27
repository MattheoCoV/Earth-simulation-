import { namedAbove } from './figures';
import { raising } from '../society/homes';
import { drawFlag, drawPit, postParts } from './veins';
import { BEACON, DISH_Y } from './post-shapes';
import { DISH_SIZE, FORM_OF, POST_SIZE, bareGround, dishTurn, drawSignal, drawYard, postHuts, postTurn, rubble } from './posts';
import { HAMLET_RADIUS, farmPlan, hamletHomes } from './hamlets';
import { Action, type PeopleView, type TribeView } from '../agents/people';
import type { Biome } from '../world/biomes';
import type { Waterways } from '../world/waterways';
import type { Kind } from './buildings';
import { isModern } from './modern-shapes';
import { asphalt, beastTurns, greenOf, groundOf, hasWheel, lookNow, millSeed, slabOf, spotSeed, tiledLand, urban } from './ages';
import { amble, grassOf, grazers, headDown, isMeadow } from './meadows';
import { drawFloor, drawParks, drawTownTrees, gardens } from './pavement';
import { homeKind } from './town-shapes';
import { drawBuilding } from './building-sprites';
import { blazeOf, blazing, burningHomes, hasTiles } from './cityfire';
import { PET_ZOOM, drawPet, pets } from './companions';
import { PORTER, porters } from './porters';
import { clad, snowLevel, tribePalette } from './materials';
import { townGround } from './townground';
import { grazing, townscape } from './townscape';
import { scapeOf } from './touched';
import { drawAqueduct, drawDitches, salted } from './canals';
import { farmsteadNow, fieldsNow, isSown, keepBare, plotColor } from './fields';
import { SQUARE, STATUES, granaryLook, hallLook, hasSquare, villagePlan, wallParts, type Lane, streetColor, renewed } from './village';
import { drawTribeMarks, type TribeMark } from './tribeMarks';
import type { Camera } from './camera';
import { DETAIL_FROM, hash } from './detail';
import { Gear } from '../society/war';
import { stageOf } from '../society/roamers';
import { drawStall, stalls } from './market';
import { BEAST_MILL, MILL_SIZE, beastTurn, drawBeastMill, drawBlades, drawSails, drawWheel, hasSails, sailTurn, wheelSpot, wheelTurn } from './mills';
import { sizeOfMonument, STELE, bodyColor, drawStele } from './civic';
import { drawCape, drawPanache } from './elite';
import { dressOf, drawHat } from './modern-war';
import { thrustOf, drawArms, drawCampThing, drawGreatHelm, drawMorion, drawHelmet, drawChariot, drawHorse, sideOf, type CampThing } from './armies';
import type { Light } from './night';
import { RED_HAIR, redHaired } from './looks';
import { greying, wearOf } from './wear';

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
  /** Le paysage sous un camp : il donne aux bâtiments leurs matériaux. */
  biomeAt: (x: number, y: number) => Biome;
  /** Combien il y a de neige à cet endroit (0..255), si l'on connaît le climat. */
  snowAt?: (x: number, y: number) => number;
  /** Rivières et lacs : aucune maison n'y est posée. */
  waters: Waterways;
  selectedId: number;
  /** Temps d'animation (ms réelles, arrêté en pause) : flammes, fumée, jambes. */
  time: number;
  /** Tentes, feux et béliers des armées qui campent. */
  things?: CampThing[];
  /** L'heure de la machine : un feu de ville reste visible un moment (voir cityfire.ts). */
  now?: number;
  /** L'heure du monde (ticks). */
  tick?: number;
}

/** À partir de ce zoom, on voit aussi les petits objets : tonneaux, linge, lanternes. */
const SMALL_ZOOM = 150;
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

/** Largeur d'une habitation. */
const HOME_SIZE = 0.09;
const RACK: [number, number] = [-0.085, 0.065];
const PILE: [number, number] = [-0.07, 0.06];
const BASKETS: [number, number] = [0.07, 0.085];

// --- 1. Au sol : traces du camp, champ, pousses ---

export function drawCampGrounds(ctx: CanvasRenderingContext2D, s: PeopleScene): void {
  const { cam, v, worldW } = s;
  const z = cam.zoom;
  if (z < PEOPLE_ZOOM) return;
  keepBare(bareGround(v));
  for (const t of v.tribes) {
    if (t.population <= 0) continue;
    t.farms.forEach((f, k) => {
      const x = screenX(cam, f.x, worldW), y = screenY(cam, f.y);
      if (offscreen(cam, x, y, 2.3 * z)) return;
      drawFields(ctx, s, farmsteadNow(t, k, v.tribes, s.waters, v.monuments), x, y);
      const plan = farmPlan(t, f, s.waters);
      if (!plan.lanes.length) return;
      // Un petit village : la terre battue entre les maisons, et ses ruelles.
      ctx.fillStyle = t.modern.era < 11 ? 'rgba(150,128,90,0.75)' : rgb(greenOf(t), 0.75);
      ctx.beginPath();
      ctx.ellipse(x, y, plan.yard * z, plan.yard * 0.88 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      if (z >= CAMP_ZOOM) drawLanes(ctx, streetsOf(plan), x, y, z, 0.6 * t.better.paved + (asphalt(t) ? 1 : 0));
    });
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    if (t.water.aqueduct && !offscreen(cam, sx, sy, 8 * z)) drawAqueduct(ctx, t, sx, sy, z);
    if (offscreen(cam, sx, sy, 2.3 * z)) continue;
    const plan = villagePlan(t, s.waters);
    drawFields(ctx, s, t, sx, sy);
    // Une ville renouvelée a son sol peint d'avance (voir townground.ts) : ni ronde ni pointillés, ses bannières suffisent.
    const painted = z >= DETAIL_FROM ? townGround(t, plan, s.biomeAt(t.campX, t.campY), tribePalette(t, s.biomeAt(t.campX, t.campY)), cam.viewW > 700, s.snowAt ? snowLevel(s.snowAt(t.campX, t.campY)) : 0) : null;
    if (painted) {
      const { canvas, half } = painted;
      ctx.drawImage(canvas, sx - half * z, sy - half * z, 2 * half * z, 2 * half * z);
      continue;
    }
    // La clairière du camp : sol tassé, sans arbres.
    if (z >= DETAIL_FROM) {
      const r = (plan.radius - 0.06) * z;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      const [cr, cg, cb] = groundOf(t), bare = !tiledLand(t);
      g.addColorStop(0, bare ? 'rgba(128,108,78,0.97)' : `rgba(${cr},${cg},${cb},0.97)`);
      g.addColorStop(0.55, bare ? 'rgba(118,104,72,0.9)' : `rgba(${cr - 6},${cg},${cb - 4},0.9)`);
      g.addColorStop(0.8, 'rgba(104,100,66,0.55)');
      g.addColorStop(1, 'rgba(96,98,62,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Le cercle du camp, aux couleurs de la tribu (de plus en plus discret de près).
    ctx.beginPath();
    ctx.arc(sx, sy, (plan.radius - 0.05) * z, 0, Math.PI * 2);
    ctx.fillStyle = rgb(t.color, z >= CAMP_ZOOM ? 0.05 : 0.12);
    ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rgb(t.color, z >= CAMP_ZOOM ? 0.45 : 0.8);
    ctx.stroke();
    ctx.setLineDash([]);
    const green = gardens(t, plan);
    if (z >= DETAIL_FROM) drawFloor(ctx, green, sx, sy, z, slabOf(t), urban(t)), drawParks(ctx, green, sx, sy, z);
    if (z >= CAMP_ZOOM && plan.lanes.length) drawLanes(ctx, streetsOf(plan), sx, sy, z, t.better.paved + (asphalt(t) ? 1 : 0));
    if (z >= CAMP_ZOOM) drawTownTrees(ctx, green, sx, sy, z);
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

/** Formes déjà tracées, en cases : on n'a plus qu'à les agrandir à l'écran. */
interface Drawn {
  plots: { edge: Path2D; furrows: Path2D; plants: Path2D; ears: Path2D; ripe: number }[];
  /** Chemins, rangés par largeur. */
  lanes: [number, Path2D][];
}
const drawn = new WeakMap<object, Drawn>();

function lanePaths(lanes: Lane[]): [number, Path2D][] {
  const by = new Map<number, Path2D>();
  for (const { pts, w } of lanes)
    for (let k = 1; k < pts.length; k++) {
      const width = Math.round(((w[k] + w[k - 1]) / 2) * 400) / 400;
      let p = by.get(width);
      if (!p) by.set(width, (p = new Path2D()));
      p.moveTo(...pts[k - 1]);
      p.lineTo(...pts[k]);
    }
  return [...by];
}

function drawLanes(ctx: CanvasRenderingContext2D, lanes: [number, Path2D][], sx: number, sy: number, z: number, paved = 0): void {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(z, z);
  ctx.lineCap = 'round';
  // Le bord tassé, plus sombre, puis la terre claire.
  for (const [style, more] of [[[134, 110, 76], 0.008], [[178, 150, 110], 0]] as [[number, number, number], number][]) {
    ctx.strokeStyle = `rgb(${streetColor(style, more ? 0.6 * paved : paved).join()})`;
    for (const [w, path] of lanes) {
      ctx.lineWidth = Math.max(1 / z, w + more);
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

function streetsOf(plan: { lanes: Lane[] }): [number, Path2D][] {
  let d = drawn.get(plan);
  if (!d) drawn.set(plan, (d = { plots: [], lanes: lanePaths(plan.lanes) }));
  return d.lanes;
}

/** La clôture d'un pré : des piquets, et un fil entre eux. */
function fence(ctx: CanvasRenderingContext2D, edge: Path2D, z: number): void {
  ctx.strokeStyle = 'rgba(206,186,148,0.85)';
  ctx.lineWidth = Math.max(0.6 / z, 0.0035);
  ctx.stroke(edge);
  ctx.strokeStyle = 'rgb(108,84,58)';
  ctx.lineWidth = Math.max(1.6 / z, 0.009);
  ctx.setLineDash([0.005, 0.05]);
  ctx.stroke(edge);
  ctx.setLineDash([]);
}

/** Les champs autour du village : terre, sillons, puis plantes qui verdissent et dorent en mûrissant. */
function drawFields(ctx: CanvasRenderingContext2D, s: PeopleScene, t: TribeView, sx: number, sy: number): void {
  const z = s.cam.zoom, plan = fieldsNow(t, s.v.tribes, s.waters, s.v.monuments);
  if (!plan.plots.length && !plan.lanes.length) return;
  let d = drawn.get(plan);
  if (!d) {
    d = {
      lanes: lanePaths(plan.lanes),
      plots: plan.plots.map((p) => {
        const edge = new Path2D(), furrows = new Path2D();
        for (const l of p.loops) {
          for (let k = 0; k < l.length; k += 2) (k ? edge.lineTo(l[k], l[k + 1]) : edge.moveTo(l[k], l[k + 1]));
          edge.closePath();
        }
        for (let k = 0; k < p.furrows.length; k += 4) furrows.moveTo(p.furrows[k], p.furrows[k + 1]), furrows.lineTo(p.furrows[k + 2], p.furrows[k + 3]);
        return { edge, furrows, plants: new Path2D(), ears: new Path2D(), ripe: -1 };
      }),
    };
    drawn.set(plan, d);
  }
  drawDitches(ctx, t, plan, sx, sy, z);
  if (z >= CAMP_ZOOM) drawLanes(ctx, d.lanes, sx, sy, z);
  const ripe = Math.min(1, t.crop), close = z >= CAMP_ZOOM;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(z, z);
  ctx.lineJoin = ctx.lineCap = 'round';
  plan.plots.forEach((p, k) => {
    const q = d.plots[k], grass = isMeadow(t, p), sown = !grass && isSown(t, p);
    // De près on voit la terre entre les rangs, de loin la couleur de ce qui pousse.
    ctx.fillStyle = rgb(salted(grass ? grassOf(p) : plotColor(p, sown, z >= FIGURE_ZOOM ? ripe * 0.74 : ripe), t.water.salt), 0.95);
    ctx.fill(q.edge, 'evenodd');
    ctx.strokeStyle = 'rgba(78,60,36,0.75)';
    ctx.lineWidth = Math.max(0.7 / z, 0.006);
    ctx.stroke(q.edge);
    if (!close) return;
    if (grass) return fence(ctx, q.edge, z);
    ctx.strokeStyle = sown ? 'rgba(66,48,28,0.5)' : 'rgba(96,80,48,0.35)';
    ctx.lineWidth = Math.max(0.8 / z, 0.004);
    ctx.stroke(q.furrows);
    if (z < FIGURE_ZOOM || !sown || ripe <= 0.02) return;
    // Les plantes, rang par rang : petites et vertes, puis hautes et dorées.
    const step = Math.ceil(ripe * 12) / 12;
    if (q.ripe !== step) {
      q.ripe = step;
      q.plants = new Path2D();
      q.ears = new Path2D();
      const h = 0.007 + 0.013 * step;
      for (let n = 0; n < p.plants.length; n += 2) {
        const x = p.plants[n], y = p.plants[n + 1];
        q.plants.moveTo(x - h * 0.3, y - h * 0.8);
        q.plants.lineTo(x, y);
        q.plants.lineTo(x, y - h);
        q.plants.moveTo(x, y);
        q.plants.lineTo(x + h * 0.3, y - h * 0.8);
        if (step > 0.85) q.ears.moveTo(x, y - h * 0.8), q.ears.lineTo(x, y - h * 1.2);
      }
    }
    ctx.strokeStyle = `rgb(${Math.round(90 + 120 * ripe * ripe)},${Math.round(150 + 30 * ripe)},${Math.round(70 - 20 * ripe)})`;
    ctx.lineWidth = Math.max(0.9 / z, 0.003);
    ctx.stroke(q.plants);
    if (step > 0.85) {
      ctx.strokeStyle = 'rgb(222,186,84)';
      ctx.lineWidth = Math.max(1.2 / z, 0.005);
      ctx.stroke(q.ears);
    }
  });
  ctx.restore();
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
  const items: { y: number; draw: () => void }[] = [], white = (x: number, y: number) => (s.snowAt ? snowLevel(s.snowAt(x, y)) : 0);

  // Les monuments restent, même quand la cité qui les a bâtis n'est plus là.
  if (z >= CAMP_ZOOM)
    for (const m of v.monuments) {
      const x = screenX(cam, m.x, worldW), y = screenY(cam, m.y);
      if (m.built < 0.02 || offscreen(cam, x, y, 0.5 * z)) continue;
      const colors = clad(tribePalette({ culture: m.culture, color: v.tribes[m.tribe].color }, s.biomeAt(m.x, m.y), !!m.works || (!m.ruin && tiledLand(v.tribes[m.tribe]))), white(m.x, m.y));
      items.push({
        y,
        draw: () => {
          // Une ruine : la pluie a emporté les couleurs, et le haut est tombé.
          if (m.ruin) ctx.filter = 'saturate(0.45) brightness(0.88)';
          drawBuilding(ctx, m.culture, m.form, colors, x, y, sizeOfMonument(m) * z, 0.35, m.ruin ? Math.min(0.8, m.built) : m.built);
          if (m.works?.id === 'eoliennes' && m.built >= 1 && !m.ruin) drawBlades(ctx, x, y, sizeOfMonument(m) * z, m.works.run < 0.05, s.time);
          if (hasSails(m.form) && m.built >= 1 && !m.ruin) drawSails(ctx, x, y, sizeOfMonument(m) * z, m.form, sailTurn(m.x, v.tribes[m.tribe].besieged >= 0, s.time));
          ctx.filter = 'none';
        },
      });
    }

  // Les grands gisements et leurs postes.
  if (z >= CAMP_ZOOM)
    for (const o of v.lodes.veins) {
      const x = screenX(cam, o.x, worldW), y = screenY(cam, o.y);
      if (offscreen(cam, x, y, 0.45 * z)) continue;
      drawPit(ctx, o, x, y, z);
      if (o.owner < 0) continue;
      const t = v.tribes[o.owner], colors = clad(tribePalette(t, s.biomeAt(o.x, o.y), t.modern.known.manufacture !== undefined), white(o.x, o.y));
      for (const b of postParts(o, t, s.waters)) items.push({ y: y + b.y * z, draw: () => drawBuilding(ctx, t.culture, lookNow(t, b.kind, spotSeed(o.x + b.x, o.y + b.y)), colors, x + b.x * z, y + b.y * z, b.size * z, b.rot) });
      items.push({ y: y + 0.06 * z, draw: () => drawFlag(ctx, x + 0.07 * z, y + 0.06 * z, 0.13 * z, t.color, s.time) });
    }

  // Les tours des frontières, leurs gardes et leur feu.
  if (z >= CAMP_ZOOM)
    for (const o of v.posts) {
      const x = screenX(cam, o.x, worldW), y = screenY(cam, o.y), t = v.tribes[o.tribe];
      if (o.built < 0.02 || offscreen(cam, x, y, 0.7 * z)) continue;
      const size = POST_SIZE[o.rank] * z, turn = postTurn(o, t, worldW), ruin = o.ruin >= 0, colors = tribePalette(t, s.biomeAt(o.x, o.y), o.rank > 0 && tiledLand(t));
      drawYard(ctx, o, x, y, z);
      for (const h of postHuts(o, turn, s.waters)) items.push({ y: y + h.y * z, draw: () => drawBuilding(ctx, t.culture, lookNow(t, h.kind, spotSeed(o.x + h.x, o.y + h.y)), colors, x + h.x * z, y + h.y * z, h.size * z, h.rot) });
      if (ruin) for (const [dx, dy, r] of rubble(o)) { ctx.fillStyle = 'rgba(122,114,100,0.9)'; ctx.beginPath(); ctx.ellipse(x + dx * z, y + dy * z, r * z, r * 0.7 * z, 0, 0, Math.PI * 2); ctx.fill(); }
      items.push({
        y: y + 0.02 * z,
        draw: () => {
          if (ruin) ctx.filter = 'saturate(0.45) brightness(0.86)';
          drawBuilding(ctx, t.culture, FORM_OF[o.rank], colors, x, y, size, turn, ruin ? Math.min(o.built, o.rank < 2 ? 0.5 : 0.8) : o.built);
          ctx.filter = 'none';
          if (o.rank === 4 && o.built >= 1 && !ruin) drawBuilding(ctx, t.culture, 'posteantenne', colors, x - 0.1 * Math.sin(turn) * size, y - (DISH_Y * 0.81 + 0.06 * Math.cos(turn)) * size, DISH_SIZE * size, dishTurn(o, s.time));
        },
      });
      if (o.lit <= 0) continue;
      // Le feu d'alarme : une flamme là-haut, et une fumée toute droite.
      const [bx, by, bz] = BEACON[o.rank], fx = x + (bx * Math.cos(turn) + bz * Math.sin(turn)) * size, fy = y + ((bz * Math.cos(turn) - bx * Math.sin(turn)) * 0.58 - by * 0.81) * size;
      if (o.rank < 3) items.push({ y: y + 0.03 * z, draw: () => drawSignal(ctx, fx, fy, z, s.time, o.lit) }), torches.push({ x: fx, y: fy - 0.02 * z, size: 0.05 * z });
      else if (Math.sin(s.time / 240) > 0) torches.push({ x: fx, y: fy, size: 0.03 * z });
    }

  // Les hameaux, loin de leur village.
  if (z >= CAMP_ZOOM)
    for (const t of v.tribes)
      for (const h of t.hamlets) {
        const x = screenX(cam, h.x, worldW), y = screenY(cam, h.y);
        if (offscreen(cam, x, y, 0.4 * z)) continue;
        const colors = clad(tribePalette(t, s.biomeAt(h.x, h.y), tiledLand(t)), white(h.x, h.y));
        // La terre battue entre les maisons.
        ctx.fillStyle = 'rgba(176,146,102,0.8)';
        ctx.beginPath();
        ctx.ellipse(x, y + 0.02 * z, HAMLET_RADIUS * z, HAMLET_RADIUS * 0.8 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const o of hamletHomes(t, h, s.waters)) items.push({ y: y + o.y * z, draw: () => drawBuilding(ctx, t.culture, lookNow(t, o.kind, spotSeed(h.x + o.x, h.y + o.y)), colors, x + o.x * z, y + o.y * z, o.size * z, o.rot) });
      }

  // Les bêtes au pré, autour des fermes et de la ville.
  if (z >= GRAZE_ZOOM)
    for (const t of v.tribes) {
      if (!t.modern.meadow || t.population <= 0) continue;
      for (let k = -1; k < t.farms.length; k++) {
        const [fx, fy] = k < 0 ? [t.campX, t.campY] : [t.farms[k].x, t.farms[k].y], x = screenX(cam, fx, worldW), y = screenY(cam, fy);
        if (offscreen(cam, x, y, 2.3 * z)) continue;
        const site = k < 0 ? t : farmsteadNow(t, k, v.tribes, s.waters, v.monuments);
        for (const g of grazers(site, fieldsNow(site, v.tribes, s.waters, v.monuments))) {
          const [gx, gy] = amble(g, s.time), bx = x + gx * z, by = y + gy * z;
          if (!offscreen(cam, bx, by, 0.05 * z)) items.push({ y: by, draw: () => beast(ctx, bx, by, 1.5 * z, g.turn < Math.PI, g.coat, headDown(g, s.time)) });
        }
      }
    }

  // Les fermes des paysans, au milieu de leurs champs.
  if (z >= CAMP_ZOOM)
    for (const t of v.tribes)
      for (const f of t.farms) {
        const x = screenX(cam, f.x, worldW), y = screenY(cam, f.y);
        if (offscreen(cam, x, y, 0.4 * z)) continue;
        const colors = clad(tribePalette(t, s.biomeAt(f.x, f.y), tiledLand(t)), white(f.x, f.y));
        for (const o of farmPlan(t, f, s.waters).homes) items.push({ y: y + o.y * z, draw: () => drawBuilding(ctx, t.culture, lookNow(t, o.kind, spotSeed(f.x + o.x, f.y + o.y)), colors, x + o.x * z, y + o.y * z, o.size * z, o.rot) });
      }

  for (const t of v.tribes) {
    if (t.population <= 0) continue;
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    if (offscreen(cam, sx, sy, (t.reach + 1.3) * z)) continue;
    if (z >= CAMP_ZOOM) {
      const plan = villagePlan(t, s.waters), colors = tribePalette(t, s.biomeAt(t.campX, t.campY)), tiles = t.tiles > 0 || t.modern.open || tiledLand(t) ? tribePalette(t, s.biomeAt(t.campX, t.campY), true) : colors;
      const stand = (kind: Kind, bx: number, by: number, size: number, rot: number, built = 1, look = colors) => items.push({ y: sy + by * z, draw: () => drawBuilding(ctx, t.culture, kind, clad(look, snow), sx + bx * z, sy + by * z, size * z, rot, built) });
      const snow = white(t.campX, t.campY), size = HOME_SIZE, scape = townscape(t, plan, s.biomeAt(t.campX, t.campY), colors, tiles);
      if (scape)
        for (const o of scape.things) {
          if (o.small && z < SMALL_ZOOM) continue;
          // Ce qui est posé à plat passe sous les gens.
          items.push({ y: o.low ? sy - 9e5 + o.y * z : sy + o.y * z, draw: () => drawBuilding(ctx, t.culture, o.kind, clad(o.look, snow), sx + o.x * z, sy + o.y * z, o.size * z, o.rot) });
        }
      else plan.homes.forEach((h, n) => {
        const kind = homeKind(t, n);
        stand(kind, h.x, h.y, size * h.size, h.rot, 1, hasTiles(t, n) || tiledLand(t) || isModern(kind) ? tiles : colors);
      });
      if (scape && z >= SMALL_ZOOM) for (const o of porters(t, plan, s.time, s.tick ?? 12, worldW)) stand(o.kind, o.x, o.y, PORTER, o.rot);
      // La maison en chantier : sa charpente.
      const site = plan.next;
      if (site && !scape && raising(t)) items.push({ y: sy + site.y * z, draw: () => framework(ctx, sx + site.x * z, sy + site.y * z, size * site.size * z) });
      // Hors les murs : fermes, chasseurs, forge, tannerie, four.
      for (const o of fieldsNow(t, v.tribes, s.waters, v.monuments).outskirts) {
        const mill = o.kind === 'moulin';
        stand(lookNow(t, mill && t.better.hammers ? 'marteaux' : o.kind, mill ? millSeed(t) : spotSeed(o.x, o.y)), o.x, o.y, (mill ? MILL_SIZE : size) * o.size, o.rot, o.built, tiledLand(t) ? tiles : colors);
      }
      if (t.mill.built >= 0.7 && hasWheel(t)) {
        const m = t.mill, mx = sx + m.x * z, my = sy + m.y * z;
        items.push({ y: my + wheelSpot(m.rot, MILL_SIZE)[1] * z, draw: () => drawWheel(ctx, mx, my, MILL_SIZE * z, m.rot, wheelTurn(t, s.time)) });
      }
      if (beastTurns(t)) items.push({ y: sy + BEAST_MILL[1] * z, draw: () => drawBeastMill(ctx, sx + BEAST_MILL[0] * z, sy + BEAST_MILL[1] * z, z, beastTurn(t, s.time)) });
      if (t.table.picking) stand('cuve', ...stageOf(t), size * 0.8, 0);
      if (t.roam.play) stand('mysteres', ...stageOf(t), size * 1.5, 0);
      if (!scape) for (const [bx, by] of STATUES.slice(0, t.patrons.statues)) if (plan.dry(bx, by, 0.02)) stand('statue', bx, by, 0.045, -0.3);
      for (const w of wallParts(t, plan)) stand(w.kind, w.x, w.y, w.size, w.rot);
      // (Une ville moderne ne laisse plus sa viande ni son grain dehors, à côté du feu.)
      const outside = !hasSquare(t);
      if (outside && t.food > 0.05 && t.dries) items.push({ y: sy + RACK[1] * z, draw: () => rack(ctx, sx + RACK[0] * z, sy + RACK[1] * z, z, t) });
      else if (outside && t.food > 0.05) items.push({ y: sy + PILE[1] * z, draw: () => pile(ctx, sx + PILE[0] * z, sy + PILE[1] * z, z, t) });
      if (outside && !scape && t.grain > 0.05) items.push({ y: sy + BASKETS[1] * z, draw: () => baskets(ctx, sx + BASKETS[0] * z, sy + BASKETS[1] * z, z, t) });
      if (t.well && outside && !scape) items.push({ y: sy + plan.well[1] * z, draw: () => well(ctx, sx + plan.well[0] * z, sy + plan.well[1] * z, z) });
      if (scape) void 0;
      else if (t.hall >= 0.7) stand(hallLook(t)[0], plan.hall[0], plan.hall[1], hallLook(t)[1], -0.7, 1, t.tiles > 0.2 || !outside ? tiles : colors);
      else if (t.hall > 0.02) items.push({ y: sy + plan.hall[1] * z, draw: () => framework(ctx, sx + plan.hall[0] * z, sy + plan.hall[1] * z, 0.15 * z) });
      if (t.polity.laws.length) items.push({ y: sy + STELE[1] * z, draw: () => drawStele(ctx, sx + STELE[0] * z, sy + STELE[1] * z, z, t) });
      for (const m of stalls(t, s.waters)) items.push({ y: sy + m.y * z, draw: () => drawStall(ctx, sx + m.x * z, sy + m.y * z, z, m) });
      if (scape) void 0;
      else if (t.granary >= 0.7) stand(granaryLook(t)[0], plan.granary[0], plan.granary[1], granaryLook(t)[1], -0.5, 1, outside ? colors : tiles);
      else if (t.granary > 0.02) items.push({ y: sy + plan.granary[1] * z, draw: () => framework(ctx, sx + plan.granary[0] * z, sy + plan.granary[1] * z, 0.09 * z) });
      if (hasSquare(t)) {
        stand('fontaine', 0, 0, SQUARE, 0);
        items.push({ y: sy + 0.001, draw: () => drawJets(ctx, sx, sy, z, s.time) });
      } else items.push({ y: sy, draw: () => firePit(ctx, sx, sy, z, t.campFire, s.time) });
      // Les bêtes gardées paissent au sud-ouest du camp (une silhouette par bête, au plus douze). Une ville moderne les laisse aux fermes.
      const beasts = outside ? Math.min(12, Math.round(t.herd)) : 0;
      for (let b = 0; b < beasts; b++) {
        const drift = Math.sin(s.time / 4000 + hash(t.id * 97 + b, 2) * 6) * 0.015;
        const [px, py] = scape ? grazing(scape, t.id, b) : [-0.2 + hash(t.id * 97 + b, 0) * 0.17, 0.2 + hash(t.id * 97 + b, 1) * 0.1], bx = px + drift * (scape ? 0.5 : 1), by = py;
        items.push({ y: sy + by * z, draw: () => beast(ctx, sx + bx * z, sy + by * z, z, hash(t.id * 97 + b, 3) < 0.5) });
      }
    }
  }

  if (z >= CAMP_ZOOM)
    for (const q of s.things ?? []) {
      const sx = screenX(cam, q.x, worldW), sy = screenY(cam, q.y);
      if (!offscreen(cam, sx, sy, 0.1 * z)) items.push({ y: sy, draw: () => drawCampThing(ctx, sx, sy, z, q, v.tribes, s.time) });
    }

  if (z >= PET_ZOOM)
    for (const a of pets({ ...s, tick: s.tick ?? 0 }, (x, y) => !offscreen(cam, screenX(cam, x, worldW), screenY(cam, y), z))) {
      const sx = screenX(cam, a.x, worldW), sy = screenY(cam, a.y);
      items.push({ y: sy, draw: () => drawPet(ctx, sx, sy, z, a, s.time) });
    }

  const figures = z >= FIGURE_ZOOM;
  const wide = Math.max(2.5, Math.min(5, z * 0.08));
  // Vus de haut, les gens d'un hameau se comptent ; mais, serrés, ils ne doivent pas cacher les toits : au plus quatre dixièmes du sol.
  const inside = v.tribes.map((t) => Math.max(0.34 * wide, Math.min(wide, 1.7), Math.min(wide, z * Math.max(0.15, t.reach) * Math.sqrt(0.4 / Math.max(1, t.population)))));
  // Ceux des usines d'une ville moderne sont par vingt sur une cour.
  const outside = v.tribes.map((t, k) => (t.modern.era ? Math.max(1.7, 0.42 * wide) : Math.max(0.6 * wide, inside[k])));
  for (let k = 0; k < v.id.length; k++) {
    // En mer, on ne voit que les navires ; chez soi, que les fenêtres (voir streets.ts).
    if (v.gear[k] & (Gear.Aboard | Gear.Indoors)) continue;
    const sx = screenX(cam, s.x[k], worldW), sy = screenY(cam, s.y[k]);
    if (offscreen(cam, sx, sy, 30)) continue;
    const t = v.tribes[v.tribe[k]];
    if (!figures) {
      const r = (Math.hypot(sx - screenX(cam, t.campX, worldW), sy - screenY(cam, t.campY)) < (t.reach + 0.1) * z ? inside : outside)[t.id];
      items.push({
        y: sy,
        draw: () => {
          const small = v.age[k] < 12 ? 0.7 : 1;
          ctx.beginPath();
          ctx.arc(sx, sy, r * small, 0, Math.PI * 2);
          ctx.fillStyle = rgb(t.color, v.action[k] === Action.Sleep || v.action[k] === Action.Fallen ? 0.55 : 1);
          ctx.fill();
          ctx.lineWidth = Math.min(1, r * 0.4);
          ctx.strokeStyle = `rgba(10,14,28,${r < 2.5 ? 0.6 : 0.9})`;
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

/** Un chantier : la charpente nue, en attendant les murs et le toit. */
function framework(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(x, y - w * 0.1, w * 0.58, w * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgb(110,80,48)';
  ctx.lineWidth = Math.max(1, w * 0.05);
  ctx.beginPath();
  for (const back of [1, 0]) {
    const oy = -back * w * 0.36;
    for (const px of [-0.45, 0, 0.45]) {
      ctx.moveTo(x + px * w, y + oy);
      ctx.lineTo(x + px * w, y + oy - w * 0.42);
    }
    ctx.moveTo(x - w * 0.5, y + oy - w * 0.42);
    ctx.lineTo(x + w * 0.5, y + oy - w * 0.42);
  }
  ctx.stroke();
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

/** Le foyer : un cercle de pierres, du bois, et le feu s'il brûle (sinon des cendres). */
function drawJets(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, time: number): void {
  const u = SQUARE * z;
  if (u < 5) return;
  ctx.fillStyle = 'rgba(226,240,246,0.8)';
  for (let k = 0; k < 8; k++)
    for (let d = 0; d < 4; d++) {
      const p = (time / 900 + d / 4 + k * 0.13) % 1, a = k * 0.785 + 0.3, r = 0.55 * p;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * u, y + Math.sin(a) * r * 0.5 * u - (0.95 + 0.9 * p - 1.75 * p * p) * u * 0.62, Math.max(0.6, 0.035 * u), 0, Math.PI * 2);
      ctx.fill();
    }
}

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
/** On distingue une bête au pré à partir de ce zoom. */
const GRAZE_ZOOM = 50;
/** Une bête gardée (chèvre, mouton ou vache), de profil ; `down` : la tête dans l'herbe. */
function beast(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, left: boolean, coat: [number, number, number] = [214, 200, 176], down = false): void {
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
  ctx.fillStyle = rgb(coat);
  ctx.beginPath();
  ctx.ellipse(x, y - h * 0.5, w * 0.5, h * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgb([0.7 * coat[0], 0.64 * coat[1], 0.57 * coat[2]]);
  ctx.beginPath();
  ctx.ellipse(x + d * w * (down ? 0.62 : 0.55), y - h * (down ? 0.05 : 0.9), w * 0.17, h * 0.3, 0, 0, Math.PI * 2);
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
const RED = `rgb(${RED_HAIR.join(',')})`;
const HAIR = ['rgb(36,28,22)', 'rgb(58,40,26)', 'rgb(24,20,18)', 'rgb(92,62,36)'];

/** Au-delà de ce déplacement (cases entre deux états), un combattant charge, et un soldat regarde où il marche. */
const CHARGE = 0.012;
/** Un dormeur qui se déplace plus vite que cela rentre encore chez lui. */
const HOMEWARD = 0.008;

type Pose = 'stand' | 'walk' | 'run' | 'sit' | 'bend' | 'kneel' | 'lie';

function poseOf(action: Action, speed: number): Pose {
  if (action === Action.Fallen) return 'lie';
  // En ville, la journée est finie avant d'être rentré (voir streets.ts) : on marche jusqu'à son lit, on n'y glisse pas couché.
  if (action === Action.Sleep) return speed > HOMEWARD ? 'walk' : 'lie';
  if (action === Action.Flee) return 'run';
  // On charge en courant ; dans la mêlée, on se bat sur place.
  if (action === Action.Fight) return speed > CHARGE ? 'run' : 'stand';
  if (speed > 0.002) return 'walk';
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
    case Action.Toil:
    case Action.Plant:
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
  const pose = (action === Action.Assemble && speed <= 0.002 && v.leaders[v.tribe[k]] === id) || (action === Action.Work && v.gear[k] & Gear.Mounted && speed <= 0.002) ? 'stand' : poseOf(action, speed);
  const gear = v.gear[k], knight = (gear & Gear.Knight) > 0, mail = (gear & (Gear.Knight | Gear.Mail)) > 0;
  const facing = (action !== Action.Fight && speed > CHARGE ? 0 : sideOf(gear)) || (s.vx[k] < -0.0005 ? -1 : s.vx[k] > 0.0005 ? 1 : hash(id, 1) < 0.5 ? -1 : 1);
  const skin = SKIN[(hash(id, 2) * SKIN.length) | 0];
  const skinCss = rgb(skin);
  const hair = greying(id, age, t.ageRank) ? 'rgb(176,174,168)' : redHaired(id) ? RED : HAIR[(hash(id, 3) * HAIR.length) | 0];
  const female = v.sex[k] === 0;
  const dress = gear ? dressOf(gear, t.color) : null, wear = dress || mail || v.bound[k] ? null : wearOf(id, Math.max(t.ageRank, t.modern.era), female, age, !!v.clothes[k], t.color);
  const body = wear ? wear.coatCss : rgb(dress ? dress.coat : bodyColor(v.bound[k], t));
  // Dans la mêlée, chacun avance d'un pas pour frapper, puis recule.
  const lunge = action === Action.Fight && pose === 'stand' ? thrustOf(id, s.time) : null;
  if (lunge !== null) x += facing * lunge * H * 0.09;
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
    ctx.fillStyle = v.clothes[k] && !dress && !wear ? 'rgb(128,94,62)' : body;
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
    if (z >= NAME_ZOOM * 0.9 && action === Action.Sleep) {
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
    drawHorse(ctx, x, y, H, facing, pose === 'walk', s.time, id, knight ? t.color : null);
    y -= H * 0.42;
  } else if (gear & Gear.Chariot) {
    drawChariot(ctx, x, y, H, facing, pose === 'walk', t.color, s.time, id);
    y -= H * 0.34;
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
  ctx.strokeStyle = wear?.legs ? wear.legsCss : dress ? rgb(dress.legs) : mail ? 'rgb(128,130,136)' : rgb(skin.map((c) => c - 30) as [number, number, number]);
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
    const swing = pose === 'walk' || pose === 'run' ? Math.sin(s.time * (pose === 'run' ? 0.03 : 0.016) + hash(id, 5) * 6) * (pose === 'run' ? 0.5 : 0.32) : lunge !== null ? 0.42 + 0.14 * lunge : 0.08;
    for (const sgn of [1, -1]) {
      ctx.moveTo(x, hipY);
      ctx.lineTo(x + Math.sin(swing * sgn) * H * 0.46, y);
    }
  }
  ctx.stroke();

  if (gear & Gear.Elite) drawCape(ctx, shoulderX, shoulderY, hipY, H, facing, t.color, gear, pose === 'walk' || pose === 'run' || lunge !== null, s.time, id);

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
  // Une robe s'évase, jusqu'aux genoux ou jusqu'à terre.
  if (wear?.gown) {
    const hem = hipY + (y - hipY) * (wear.gown === 2 ? 0.88 : 0.5), wide = H * (wear.gown === 2 ? 0.25 : 0.21);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(x - H * 0.13, hipY - H * 0.04);
    ctx.lineTo(x + H * 0.13, hipY - H * 0.04);
    ctx.lineTo(x + wide, hem);
    ctx.lineTo(x - wide, hem);
    ctx.closePath();
    ctx.fill();
  }
  if (v.clothes[k] && !mail && !dress && !wear) {
    ctx.strokeStyle = 'rgb(132,96,62)';
    ctx.lineWidth = Math.max(2, H * 0.27);
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY + H * 0.02);
    ctx.lineTo(shoulderX + (x - shoulderX) * 0.45, shoulderY + (hipY - shoulderY) * 0.45);
    ctx.stroke();
  }

  // Bras et ce qu'il tient.
  ctx.strokeStyle = wear?.sleeves ? wear.sleevesCss : dress ? body : mail ? 'rgb(150,152,158)' : skinCss;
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
  } else if (action === Action.Build || action === Action.Haul) {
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

  if (gear) drawArms(ctx, shoulderX, shoulderY, H, facing, lunge !== null, t.color, gear, s.time, id);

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
  if (wear?.hat) {
    // Une casquette et sa visière.
    ctx.fillStyle = wear.hatCss;
    ctx.beginPath();
    ctx.ellipse(headX, headY - hr * 0.55, hr * 1.08, hr * 0.62, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(facing > 0 ? headX : headX - hr * 1.5, headY - hr * 0.72, hr * 1.5, hr * 0.24);
  }
  if (dress) drawHat(ctx, headX, headY, hr, facing, dress, (gear & Gear.Captain) > 0);
  else if (gear & Gear.Morion) drawMorion(ctx, headX, headY, hr, rgb(t.color));
  else if (knight) drawGreatHelm(ctx, headX, headY, hr, facing);
  else if (gear & Gear.Helmet) drawHelmet(ctx, headX, headY, hr, facing, (gear & Gear.Captain) > 0);
  if (gear & Gear.Elite) drawPanache(ctx, headX, headY, hr, facing, t.color, gear, s.time, id);
}

// --- 3. Lueurs (par-dessus la nuit) ---

/** Lueurs des feux de camp et des torches (mode « additif » : elles brillent dans le noir). */
export function drawGlows(ctx: CanvasRenderingContext2D, s: PeopleScene, torches: Glow[]): void {
  const { cam, v, worldW } = s;
  const z = cam.zoom;
  // Les ateliers d'une ville renouvelée fument quand on y travaille, et seulement alors.
  for (const t of v.tribes) {
    if (t.population <= 0) continue;
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    if (offscreen(cam, sx, sy, (t.reach + 0.4) * z)) continue;
    const plan = villagePlan(t, s.waters), scape = plan.town ? scapeOf(t, s.biomeAt(t.campX, t.campY), s.waters) : null;
    for (const [n, f] of scape?.smokes.entries() ?? [])
      for (let k = 0; k < 6; k++) {
        const p = (s.time / 4600 + k / 6 + hash(n, 45)) % 1;
        ctx.fillStyle = `rgba(118,112,108,${0.36 * (1 - p) * Math.min(1, p * 7)})`;
        ctx.beginPath();
        ctx.arc(sx + (f.x + p * p * 0.11 + 0.006 * Math.sin(p * 6 + k)) * z, sy + (f.y - 0.81 * f.h - p * 0.16) * z, (0.007 + 0.03 * p) * z, 0, Math.PI * 2);
        ctx.fill();
      }
  }
  for (const t of v.tribes) {
    if (t.population <= 0 || t.campFire <= 0 || hasSquare(t)) continue;
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    if (z < PEOPLE_ZOOM) drawFlame(ctx, sx + 9, sy - 2, 5, t.campFire, s.time);
    else if (z < CAMP_ZOOM) drawFlame(ctx, sx, sy, Math.max(7, 0.1 * z), t.campFire, s.time);
    // (Sur une place pavée, un brasero suffit.)
    else drawFlame(ctx, sx, sy - 0.02 * z, (renewed(t) ? 0.02 : 0.035) * z, t.campFire, s.time);
  }
  for (const g of torches) drawFlame(ctx, g.x, g.y, g.size, 0.8, s.time);
  drawBlazes(ctx, s);
}

/** Une ville qui brûle : une lueur de loin, des flammes sur chaque toit de près. */
function drawBlazes(ctx: CanvasRenderingContext2D, s: PeopleScene): void {
  if (s.now === undefined || !blazing()) return;
  const { cam, v, worldW } = s, z = cam.zoom;
  for (const t of v.tribes) {
    const f = blazeOf(t, s.now);
    if (f <= 0 || t.population <= 0) continue;
    const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
    if (offscreen(cam, sx, sy, (t.reach + 1) * z)) continue;
    if (z < CAMP_ZOOM) {
      drawFlame(ctx, sx, sy, Math.max(9, 0.4 * z) * (0.7 + 0.5 * f), 1, s.time);
      continue;
    }
    burningHomes(t, villagePlan(t, s.waters), f).forEach((h, n) => {
      for (let k = 0; k < 3; k++) {
        const x = sx + (h.x + (hash(n * 5 + k, 31) - 0.5) * 0.05) * z, y = sy + (h.y - 0.02 - 0.03 * hash(n * 5 + k, 32)) * z;
        const flick = 0.7 + 0.3 * Math.sin(s.time * 0.018 + n * 2.1 + k * 1.9);
        tongue(ctx, x, y, (0.03 + 0.03 * hash(n * 5 + k, 33)) * z * flick * (0.7 + 0.4 * f));
      }
      if (n % 3 === 0) drawFlame(ctx, sx + h.x * z, sy + (h.y - 0.02) * z, 0.07 * z, 0.6, s.time + n * 97);
    });
  }
}

/** Une langue de feu, claire au cœur. */
function tongue(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  for (const [k, color] of [[1, 'rgba(236,92,22,0.85)'], [0.6, 'rgba(255,190,70,0.9)'], [0.3, 'rgba(255,240,190,0.95)']] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - 0.32 * h * k, y);
    ctx.quadraticCurveTo(x - 0.34 * h * k, y - 0.45 * h * k, x, y - h * k);
    ctx.quadraticCurveTo(x + 0.34 * h * k, y - 0.45 * h * k, x + 0.32 * h * k, y);
    ctx.quadraticCurveTo(x, y + 0.16 * h * k, x - 0.32 * h * k, y);
    ctx.fill();
  }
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
  if (s.now !== undefined && blazing())
    for (const t of v.tribes) {
      const f = blazeOf(t, s.now);
      if (f <= 0 || t.population <= 0) continue;
      const sx = screenX(cam, t.campX, worldW), sy = screenY(cam, t.campY);
      // La fumée d'une ville se voit à des jours de marche.
      burningHomes(t, villagePlan(t, s.waters), f).forEach((h, n) => {
        if (n % 2) return;
        for (let k = 0; k < 6; k++) {
          const p = (s.time / 4200 + k / 6 + hash(n, 41)) % 1, r = (0.03 + 0.13 * p) * z;
          ctx.fillStyle = `rgba(58,52,50,${0.3 * (1 - p) * Math.min(1, p * 6) * (0.4 + 0.6 * f)})`;
          ctx.beginPath();
          ctx.arc(sx + (h.x + p * p * 0.35 + 0.02 * Math.sin(n + k)) * z, sy + (h.y - 0.05 - 0.5 * p) * z, r, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
  for (const t of v.tribes) {
    if (t.population <= 0 || t.campFire <= 0 || hasSquare(t)) continue;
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

/** Combien de noms écrire et quel écart garder entre eux, pour tant de gens à l'écran et la place de `space` noms. */
export function namesFor(people: number, space: number): { room: number; gap: number } {
  const crowd = people / space;
  if (crowd <= 1.5) return { room: Infinity, gap: 0 };
  return { room: Math.max(6, Math.round((1.5 * space) / crowd)), gap: Math.round(Math.min(90, 16 * crowd)) };
}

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
  // Dans une ville, on n'écrit que quelques noms, bien espacés : ceux qui mènent d'abord, et toujours les mêmes.
  const space = Math.max(8, (cam.viewW * cam.viewH) / 16000), leads = new Set(v.leaders);
  const taken: [number, number, number, number][] = [];
  const order: number[] = [];
  for (let k = 0; k < v.id.length; k++) if (v.id[k] === s.selectedId) order.unshift(k);
  if (z >= NAME_ZOOM) for (let k = 0; k < v.id.length; k++) if (v.id[k] !== s.selectedId && !(v.gear[k] && (v.action[k] === Action.Fight || v.action[k] === Action.Defend || v.action[k] === Action.Fallen)) && !(v.gear[k] & (Gear.Aboard | Gear.Indoors)) && !offscreen(cam, screenX(cam, s.x[k], worldW), screenY(cam, s.y[k]), 40)) order.push(k);
  // Plus la foule est dense, moins on en nomme : sinon les noms cachent la ville.
  const above = namedAbove(v.figures, z);
  const { room, gap } = namesFor(order.length, space);
  if (gap) order.sort((a, b) => Number(v.id[b] === s.selectedId) - Number(v.id[a] === s.selectedId) || Number(leads.has(v.id[b])) - Number(leads.has(v.id[a])) || (v.id[a] % 97) - (v.id[b] % 97) || v.id[a] - v.id[b]);
  for (const k of order) {
    if (gap && taken.length >= room) break;
    if (above.has(v.id[k])) continue;
    if (gap && v.action[k] === Action.Sleep && v.id[k] !== s.selectedId) continue;
    const sx = screenX(cam, s.x[k], worldW), sy = screenY(cam, s.y[k]);
    if (offscreen(cam, sx, sy, 40)) continue;
    const name = v.names[k];
    const w = ctx.measureText(name).width + 6;
    const ly = sy + (figures ? 13 : 16);
    const box: [number, number, number, number] = [sx - w / 2, ly - 10, w, 13];
    if (taken.some((b) => b[0] < box[0] + box[2] + gap && box[0] < b[0] + b[2] + gap && b[1] < box[1] + box[3] + gap && box[1] < b[1] + b[3] + gap)) continue;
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
    if (t.population <= 0) continue;
    const f = s.now === undefined ? 0 : blazeOf(t, s.now);
    if (f > 0) out.push({ x: t.campX, y: t.campY, r: t.reach + 0.5 + 0.4 * f, minPx: 11, strength: 0.7 + 0.3 * f });
    // Les lanternes, les seuils et les fours d'une ville renouvelée.
    const plan = villagePlan(t, s.waters), scape = plan.town ? scapeOf(t, s.biomeAt(t.campX, t.campY), s.waters) : null;
    if (scape) for (const [x, y, r] of scape.lights) out.push({ x: t.campX + x, y: t.campY + y, r, minPx: 0, strength: 0.55 });
    if (hasSquare(t)) {
      out.push({ x: t.campX, y: t.campY, r: 0.22, minPx: 5, strength: 0.5 });
      continue;
    }
    if (t.campFire <= 0) continue;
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
  /** 1 : le doigt a droit à quelques pixels autour ; moins : il faut viser juste. */
  slack = 1,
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
  bestD = Math.max(16, lift * 1.1) * slack;
  for (let k = 0; k < v.id.length; k++) {
    if (v.gear[k] & Gear.Indoors) continue;
    const d = Math.hypot(screenX(cam, px[k], worldW) - sx, screenY(cam, py[k]) - lift - sy);
    if (d < bestD) (bestD = d), (best = k);
  }
  return best >= 0 ? { kind: 'person', k: best } : null;
}
