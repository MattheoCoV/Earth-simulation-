import type { World } from './world';

/**
 * Rivières et lacs, calculés une fois par planète à partir du relief et de l'humidité :
 * l'eau de pluie de chaque case coule vers sa voisine la plus basse, et s'additionne en descendant.
 * Là où il en passe beaucoup, on dessine une rivière ; dans une cuvette sans issue, un lac.
 * Dans les régions sèches, une partie de l'eau s'évapore : les rivières y maigrissent et peuvent se perdre.
 *
 * La simulation garde son eau douce par case (les habitants boivent là où il y en a) ;
 * elle regarde seulement où passent ces eaux pour ne pas y poser un camp (voir waterways.ts).
 */
export interface Rivers {
  /** Case vers laquelle l'eau s'écoule (-1 : cuvette sans issue, ou mer). */
  down: Int32Array;
  /** Quantité d'eau qui passe (en « cases de pluie » collectées en amont). */
  flow: Float32Array;
}

/** Eau à partir de laquelle une rivière se voit, et un lac se forme dans une cuvette. */
export const RIVER_MIN = 4;
export const LAKE_MIN = 10;

export function computeRivers(world: World): Rivers {
  const { width: W, height: H, elevation, moisture } = world;
  const n = W * H;
  const down = new Int32Array(n).fill(-1);
  const flow = new Float32Array(n);
  const land: number[] = [];
  for (let i = 0; i < n; i++) {
    if (elevation[i] < 0) continue;
    land.push(i);
    const x = i % W, y = (i / W) | 0;
    // L'eau prend la plus forte pente (les diagonales sont plus loin).
    let best = -1, bestSlope = 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const j = yy * W + ((x + dx + W) % W);
        const slope = (elevation[i] - elevation[j]) / (dx && dy ? 1.414 : 1);
        if (slope > bestSlope) (bestSlope = slope), (best = j);
      }
    }
    down[i] = best;
  }
  // Du plus haut au plus bas : chaque case reçoit l'eau de l'amont avant de la passer plus bas.
  const order = Int32Array.from(land).sort((a, b) => elevation[b] - elevation[a]);
  for (const i of order) {
    const m = moisture[i];
    flow[i] += m * m * 1.5;
    const d = down[i];
    if (d >= 0 && elevation[d] >= 0) flow[d] += flow[i] * (0.72 + 0.28 * Math.min(1, m * 2.2));
  }
  return { down, flow };
}
