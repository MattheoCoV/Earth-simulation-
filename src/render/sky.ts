import { Rng } from '../core/rng';
import { tickToDate } from '../core/time';

/**
 * Affichage provisoire de l'étape 1 : un paysage qui suit l'heure et la saison,
 * pour voir le temps passer. Il sera remplacé par la carte du monde à l'étape 2.
 */

type Rgb = [number, number, number];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const css = (c: Rgb) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

/** Interpole cycliquement entre des couleurs-clés réparties sur [0, 1). */
function cyclic(keys: Rgb[], t: number): Rgb {
  const x = (((t % 1) + 1) % 1) * keys.length;
  const i = Math.floor(x);
  return mix(keys[i], keys[(i + 1) % keys.length], x - i);
}

// Ciel (haut, bas) toutes les 3 heures, de minuit à 21h.
const SKY_TOP: Rgb[] = [
  [6, 10, 26], [10, 16, 40], [70, 90, 150], [70, 140, 215],
  [60, 130, 210], [80, 130, 200], [60, 50, 110], [14, 20, 45],
];
const SKY_BOTTOM: Rgb[] = [
  [14, 20, 40], [30, 35, 70], [235, 150, 110], [175, 210, 240],
  [165, 205, 240], [235, 185, 130], [220, 110, 80], [30, 35, 65],
];
// Sol au milieu de chaque saison : printemps, été, automne, hiver.
const GROUND: Rgb[] = [
  [86, 140, 62], [128, 140, 60], [150, 105, 50], [222, 228, 235],
];
const HILLS: Rgb[] = [
  [56, 104, 52], [90, 110, 48], [120, 72, 40], [180, 190, 205],
];

/** Luminosité 0 (nuit) .. 1 (plein jour) selon l'heure. */
function daylight(dayProgress: number): number {
  const s = Math.sin((dayProgress - 0.25) * Math.PI * 2);
  return Math.min(1, Math.max(0, s * 1.4 + 0.25));
}

// Étoiles fixes (positions stables d'une image à l'autre).
const starRng = new Rng(2026);
const STARS = Array.from({ length: 140 }, () => ({
  x: starRng.next(),
  y: starRng.next(),
  r: 0.5 + starRng.int(3) * 0.4,
}));

/**
 * @param showDayCycle faux quand le temps va trop vite pour voir le jour et la nuit
 *   (sinon l'écran clignoterait) : on affiche alors une lumière de jour constante.
 */
export function drawSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tickFloat: number,
  showDayCycle: boolean,
): void {
  const date = tickToDate(Math.floor(tickFloat));
  const dayT = showDayCycle ? (tickFloat % 24) / 24 : 0.45;
  // Décalage d'un demi-saison pour que les couleurs-clés tombent au milieu des saisons.
  const yearT = date.yearProgress - 1 / 8;
  const light = daylight(dayT);
  const horizon = h * 0.68;

  // Ciel
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, css(cyclic(SKY_TOP, dayT)));
  sky.addColorStop(1, css(cyclic(SKY_BOTTOM, dayT)));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon);

  // Étoiles la nuit
  const starAlpha = Math.max(0, 1 - light * 2.5);
  if (starAlpha > 0) {
    ctx.fillStyle = `rgba(255,255,255,${starAlpha * 0.85})`;
    for (const s of STARS) {
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * horizon * 0.9, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soleil et lune sur un arc
  const arc = (phase: number) => {
    const a = (phase - 0.25) * Math.PI * 2; // lever à 6h, coucher à 18h
    return { x: w * (0.5 - 0.42 * Math.cos(a)), y: horizon - Math.sin(a) * horizon * 0.8 };
  };
  const sun = arc(dayT);
  if (sun.y < horizon + 40) {
    const g = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 70);
    g.addColorStop(0, 'rgba(255,245,210,0.95)');
    g.addColorStop(0.25, 'rgba(255,220,150,0.6)');
    g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 70, 0, Math.PI * 2);
    ctx.fill();
  }
  const moon = arc(dayT + 0.5);
  if (moon.y < horizon) {
    ctx.fillStyle = `rgba(235,238,250,${0.4 + 0.5 * (1 - light)})`;
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Collines puis sol, couleur selon la saison, assombris la nuit
  const shade = 0.25 + 0.75 * light;
  const dim = (c: Rgb): Rgb => [c[0] * shade, c[1] * shade, c[2] * shade];

  ctx.fillStyle = css(dim(cyclic(HILLS, yearT)));
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; ; x += 8) {
    if (x > w) x = w;
    const u = x / w;
    const y = horizon - h * (0.05 + 0.035 * Math.sin(u * 7.3) + 0.025 * Math.sin(u * 17.1 + 1.3));
    ctx.lineTo(x, y);
    if (x === w) break;
  }
  ctx.lineTo(w, horizon);
  ctx.closePath();
  ctx.fill();

  const ground = ctx.createLinearGradient(0, horizon, 0, h);
  const gc = dim(cyclic(GROUND, yearT));
  ground.addColorStop(0, css(gc));
  ground.addColorStop(1, css(mix(gc, [0, 0, 0], 0.35)));
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon, w, h - horizon);
}
