export type Rgb = [number, number, number];

/**
 * Les couleurs des tribus : 24 teintes choisies pour rester distinctes deux à deux
 * (voir tests/map-modes.test.ts). Les premières sont les plus faciles à distinguer.
 */
export const TRIBE_COLORS: Rgb[] = [
  [235, 87, 87],
  [242, 201, 76],
  [86, 204, 242],
  [187, 107, 217],
  [111, 207, 151],
  [242, 153, 74],
  [38, 140, 136],
  [70, 92, 240],
  [250, 178, 226],
  [130, 220, 60],
  [52, 150, 60],
  [168, 108, 50],
  [138, 70, 235],
  [205, 60, 145],
  [40, 150, 240],
  [158, 156, 150],
  [214, 236, 222],
  [236, 110, 240],
  [134, 108, 168],
  [170, 154, 40],
  [190, 250, 150],
  [245, 115, 170],
  [190, 50, 65],
  [70, 235, 215],
];

/**
 * La couleur d'une nouvelle tribu : une couleur jamais portée tant qu'il en reste, puis celle
 * d'une tribu disparue ; deux tribus vivantes ne se ressemblent que si toutes les couleurs sont prises.
 */
export function pickColor(tribes: { color: Rgb; population: number }[]): Rgb {
  let best = TRIBE_COLORS[0], bestScore = Infinity;
  for (const c of TRIBE_COLORS) {
    let score = 0;
    for (const t of tribes) if (t.color[0] === c[0] && t.color[1] === c[1] && t.color[2] === c[2]) score += t.population > 0 ? 1000 : 1;
    if (score < bestScore) (best = c), (bestScore = score);
  }
  return best;
}
