import type { People } from '../agents/people';
import { yardOf } from './edifices';

/** Un bâtiment autour duquel les maisons doivent se ranger : sa place par rapport au centre du village, et son rayon, en cases. */
export type Block = [x: number, y: number, r: number];

/**
 * Les bâtiments des temps modernes que la ville a rejoints en grandissant. On ne déplace pas une aciérie parce que les faubourgs arrivent :
 * les maisons la contournent (voir render/village.ts), et l'on se retrouve un jour avec une usine au milieu de la ville.
 */
export function blocksFor(monuments: People['monuments'], campX: number, campY: number, reach: number, W: number): Block[] {
  const out: Block[] = [];
  for (const m of monuments) {
    if (!m.works) continue;
    const x = m.x - campX - Math.round((m.x - campX) / W) * W, y = m.y - campY, r = yardOf(m);
    if (Math.hypot(x, y) < reach + 0.9 + r) out.push([Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000, r]);
  }
  return out;
}
/** Rien au milieu : la plupart des villages. */
export const NO_BLOCKS: Block[] = [];
