import { EDIFICES } from '../modern/edifices';
import type { EdificeId } from '../modern/ids';
import { LISTS } from '../society/chivalry';
import { MONK_LOOK, PENITENT_LOOK } from '../society/bondage';
import type { TribeView } from '../agents/people';
import type { MonumentKind } from '../society/monuments';

/**
 * Ce que la vie de la cité laisse sur la place : la pierre où ses lois sont gravées.
 * Elle se dresse devant le temple ou la grande maison, une bande de signes par loi.
 */
export const STELE: [number, number] = [0.155, -0.045];
/** Un captif ne porte pas la couleur de la tribu qui le garde : de la laine brute. */
export const UNDYED: [number, number, number] = [156, 144, 122];
/** Les moines ne portent pas les couleurs de leur tribu : bure brune, laine blanche, toile safran ou grenat, selon le pays (voir society/cloister.ts). */
const ROBES: Record<string, [number, number, number]> = { longue: [104, 74, 50], terrasse: [226, 218, 200], ronde: [120, 84, 58], tertre: [132, 40, 46] };
const PENITENT: [number, number, number] = [236, 230, 214];
export const bodyColor = (bound: number, t: { culture: { tradition: string }; color: [number, number, number] }): [number, number, number] => (bound === 1 ? UNDYED : bound === PENITENT_LOOK ? PENITENT : bound === MONK_LOOK ? ROBES[t.culture.tradition] ?? [222, 134, 44] : t.color);
/** Hauteur de la pierre, en cases (un adulte fait 0,05). */
export const STELE_HEIGHT = 0.052;

export function drawStele(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: TribeView): void {
  const h = STELE_HEIGHT * z, w = h * 0.42;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.12, y, w * 0.8, w * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Un socle clair, puis la dalle sombre, arrondie en haut.
  ctx.fillStyle = 'rgb(172,160,138)';
  ctx.fillRect(x - w * 0.75, y - h * 0.1, w * 1.5, h * 0.12);
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - h * 0.1);
  ctx.lineTo(x - w / 2, y - h * 0.78);
  ctx.quadraticCurveTo(x - w / 2, y - h, x, y - h);
  ctx.quadraticCurveTo(x + w / 2, y - h, x + w / 2, y - h * 0.78);
  ctx.lineTo(x + w / 2, y - h * 0.1);
  ctx.closePath();
  ctx.fillStyle = 'rgb(74,72,74)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,184,172,0.55)';
  ctx.lineWidth = Math.max(0.8, w * 0.05);
  ctx.stroke();
  // Les signes : une bande par loi.
  ctx.strokeStyle = 'rgba(224,212,186,0.9)';
  ctx.lineWidth = Math.max(0.8, h * 0.022);
  for (let k = 0; k < Math.min(6, t.polity.laws.length); k++) {
    const yy = y - h * (0.8 - k * 0.115);
    ctx.setLineDash([w * 0.13, w * 0.06, w * 0.07, w * 0.06]);
    ctx.beginPath();
    ctx.moveTo(x - w * 0.36, yy);
    ctx.lineTo(x + w * 0.36, yy);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

/** Largeur d'un monument, en cases : bien plus grand que les maisons autour. */
export const MONUMENT_SIZE: Record<MonumentKind, number> = { tombeau: 0.24, dieu: 0.25, phare: 0.24, theatre: 0.23, bibliotheque: 0.2, gardien: 0.2, stade: 0.29, chateau: 0.27, vent: 0.16, beffroi: 0.17, sanctuaire: 0.29, monastere: 0.25, lices: LISTS, fosse: 0.17, halle: 0.21, hospice: 0.21, bains: 0.17, college: 0.22, relais: 0.19, colombier: 0.13, maisonguilde: 0.18, horloge: 0.17, imprimerie: 0.16, leproserie: 0.2, banque: 0.18, laboratoire: 0.14, taverne: 0.15, saurisserie: 0.16, palais: 0.24, scene: 0.19, observatoire: 0.18, repaire: 0.13, edifice: 0.26 };
/** Sa largeur sur la carte : les bâtiments des temps modernes ont chacun la leur (voir modern/edifices.ts). */
export const sizeOfMonument = (m: { kind: MonumentKind; works?: { id: EdificeId } }) => (m.works ? EDIFICES[m.works.id].wide : MONUMENT_SIZE[m.kind]);
