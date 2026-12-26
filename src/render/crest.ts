import type { TribeView } from '../agents/people';
import type { Charge, Crest, Field } from '../society/court';

/** Les blasons : un bouclier, une couleur, un signe clair que l'on reconnaît de loin (voir society/court.ts). */
const FIELD: Record<Field, string> = { rouge: '#a8322a', bleu: '#2c4f94', vert: '#2f6b41', noir: '#26232a', pourpre: '#6a2f6e' };
const METAL = { or: '#e9b93c', argent: '#eceae2' } as const;

/** Chaque signe tient dans un carré de 24, centré en 12, 11. */
const SIGN: Record<Charge, string> = {
  tour: 'M6 5h2.4v2H10.4V5h3.2v2h2V5H18v4.4h-1.6V18H14v-3.4a2 2 0 0 0-4 0V18H7.6V9.4H6z',
  navire: 'M11.4 3.4h1.2V5q4.4 1.6 4.6 6.4-2.4-1-4.6-.6v2.4H19q-.8 4.6-4 5.4H9Q5.800 17.800 5 13.200h6.400v-2.400q-2.200-.4-4.600.6Q7 6.600 11.400 5z',
  fer: 'M7.200 4.400Q4 9 6 14.200q1 2.800 2.800 4.200l2.200-1.400Q9 15.200 8.600 12.200 8.400 7 12 6.800q3.600.2 3.400 5.400-.4 3-2.400 4.800l2.200 1.400q1.800-1.400 2.800-4.200 2-5.200-1.200-9.800Q12 1.800 7.200 4.400z',
  taureau: 'M4.400 4.200Q4 8.400 8 8.800L8.600 13q.6 4.200 3.400 5 2.800-.8 3.400-5l.6-4.200q4-.4 3.600-4.600-1.400 2.600-4.400 2.400Q13.800 5.600 12 5.600T8.800 6.600Q5.800 6.800 4.400 4.200z',
  loup: 'M5.600 3.600 9 6.800h6l3.400-3.200q1 5.200-.8 8.600L13.600 17.600 12 19l-1.600-1.400L6.400 12.200Q4.600 8.800 5.600 3.600z',
  arbre: 'M12 3q3.600 0 4 3 3 .6 2.600 3.600-.6 2.600-3.600 2.600-1 1-2 .8v3.200l2 2.200H9l2-2.200V13q-1 .2-2-.8-3 0-3.600-2.600Q5 6.600 8 6q.4-3 4-3z',
  soleil: 'M12 2.600l1.500 3.700 3.100-2.500-.6 3.900 3.900-.4-2.500 3 3.600 1.400-3.700 1.300 2.400 3.100-3.900-.5.6 3.900-3-2.500L12 20.600l-1.400-3.600-3 2.500.6-3.900-3.900.5 2.400-3.100L3 11.700l3.600-1.400-2.500-3 3.900.4-.6-3.900 3.100 2.500z',
  poisson: 'M3.600 11.200Q8 6 13.600 8l1.200-2.600 1.200 3.800 4.400-2.400q-1.200 4.200 0 8.600L16 13l-1.200 3.600-1.400-2.400Q8 16.400 3.600 11.200z',
  gerbe: 'M12 3l1.400 3-1 4.600L15 4.800l1.800 1.600L14 11.200 18 8l.8 2.400-5 3.200H10.200l-5-3.200L6 8l4 3.200L7.200 6.400 9 4.800l2.600 5.800L10.600 6zM9.400 14.400h5.200l1.600 4.400H7.800z',
  lune: 'M14.800 3.600A8 8 0 1 0 19 15.400 6.800 6.800 0 0 1 14.800 3.600z',
  etoile: 'M12 2.800l2.300 5.600 6 .5-4.600 3.900 1.400 5.900L12 15.600l-5.100 3.100 1.400-5.900-4.600-3.900 6-.5z',
  serpent: 'M16.800 4.200q-3.800-2-7 .2-2.800 2.600.4 4.800l3 1.600q1.600 1 .4 2-2 1-4.600-.6l-1.800 2q4 3 7.600 1.200 3.200-2 .8-4.800-1-1-3.400-2.200-1.600-.8-.8-1.600 1.600-1 3.600.2l2.800.2.800-1.800zM7 16.400h9.400v2H7z',
};
const SHIELD = 'M2.500 1.500h19v10.500q0 7-9.500 11.500Q2.500 19 2.500 12z';

/** Pour la fiche de tribu. */
export const crestSvg = (c: Crest, size = 34): string => {
  const metal = METAL[c.metal], line = `fill="none" stroke="${metal}"`;
  const mark = c.mark === 'bordure' ? `<path d="M4 3h16v9q0 5.800-8 9.800-8-4-8-9.800z" ${line} stroke-width="1.600"/>` : c.mark === 'barre' ? `<path d="M4 19 20 3" ${line} stroke-width="2" stroke-opacity=".85"/>` : c.mark === 'chef' ? `<path d="M2.500 1.500h19v3.300h-19z" fill="${metal}"/>` : '';
  return `<svg class="crest" width="${size}" height="${size}" viewBox="0 0 24 25" aria-hidden="true"><path d="${SHIELD}" fill="${FIELD[c.field]}"/><g transform="translate(12 11.600) scale(${c.mark ? 0.66 : 0.8}) translate(-12 -11)"><path d="${SIGN[c.charge]}" fill="${metal}"/></g>${mark}<path d="${SHIELD}" fill="none" stroke="rgba(0,0,0,.55)" stroke-width="1"/></svg>`;
};

const paths = new Map<string, Path2D>();
const path = (d: string) => paths.get(d) ?? (paths.set(d, new Path2D(d)), paths.get(d)!);

type Project = (x: number, y: number) => [number, number] | null;
/** De loin, une bannière ne serait qu'un point. */
const SEEN = 130;

/** La bannière du seigneur, plantée devant sa porte, en 2D comme en relief. */
export function drawBanners(ctx: CanvasRenderingContext2D, project: Project, zoom: number, tribes: TribeView[], time: number): void {
  if (zoom < SEEN) return;
  for (const t of tribes) {
    const c = t.court.crest;
    if (!c || t.population <= 0) continue;
    // À droite de la porte du sud ; le marché est à gauche.
    const at = project(t.campX + 0.13, t.campY + t.reach * 0.86 + 0.05);
    if (!at || at[0] < -80 || at[1] < -20 || at[0] > ctx.canvas.width + 80 || at[1] > ctx.canvas.height + 160) continue;
    const w = Math.min(46, Math.max(13, zoom * 0.062)), h = w * 1.35, pole = w * 2.7, [x, y] = at;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (zoom - SEEN) / 40);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.24, w * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4e3826';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.5, w * 0.08);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - pole);
    ctx.moveTo(x - w * 0.56, y - pole * 0.97);
    ctx.lineTo(x + w * 0.56, y - pole * 0.97);
    ctx.stroke();
    // L'étoffe, pendue à sa traverse, coupée en deux pointes ; elle bouge à peine.
    const sway = Math.sin(time / 900 + t.id * 1.7) * w * 0.06, top = y - pole * 0.965;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, top);
    ctx.lineTo(x + w / 2, top);
    ctx.quadraticCurveTo(x + w / 2 + sway * 0.4, top + h * 0.6, x + w / 2 + sway, top + h);
    ctx.lineTo(x + sway, top + h * 0.8);
    ctx.lineTo(x - w / 2 + sway, top + h);
    ctx.quadraticCurveTo(x - w / 2 + sway * 0.4, top + h * 0.6, x - w / 2, top);
    ctx.closePath();
    ctx.fillStyle = FIELD[c.field];
    ctx.fill();
    ctx.lineWidth = Math.max(1, w * 0.05);
    ctx.strokeStyle = c.mark === 'bordure' ? METAL[c.metal] : 'rgba(18,12,8,.7)';
    ctx.stroke();
    if (c.mark === 'chef') (ctx.fillStyle = METAL[c.metal]), ctx.fillRect(x - w / 2, top, w, h * 0.13);
    if (c.mark === 'barre') {
      ctx.strokeStyle = METAL[c.metal];
      ctx.lineWidth = w * 0.08;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.44, top + h * 0.06);
      ctx.lineTo(x - w * 0.44, top + h * 0.78);
      ctx.stroke();
    }
    const k = (w * 0.8) / 24;
    ctx.translate(x + sway * 0.4 - 12 * k, top + h * (c.mark === 'chef' ? 0.5 : 0.43) - 11 * k);
    ctx.scale(k, k);
    ctx.fillStyle = METAL[c.metal];
    ctx.fill(path(SIGN[c.charge]));
    ctx.restore();
  }
}
