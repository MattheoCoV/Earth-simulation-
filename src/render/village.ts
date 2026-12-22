import type { TribeView } from '../agents/people';

/**
 * Les huttes en plus d'un grand village, en cases par rapport au centre du camp : un second cercle, puis un troisième.
 * On laisse libres le champ (à l'est) et l'enclos des bêtes (au sud-ouest). Partagé par la carte 2D et la vue 3D.
 */
export function outerHuts(t: Pick<TribeView, 'population' | 'shelter'>): [number, number][] {
  if (t.shelter < 0.12) return [];
  const more = Math.min(32, Math.ceil(t.population / 5) - 8);
  const out: [number, number][] = [];
  for (const [r, seats] of [[0.27, 14], [0.37, 22]]) {
    for (let k = 0; k < seats && out.length < more; k++) {
      // En partant du nord, une fois à gauche, une fois à droite : le village grandit des deux côtés.
      const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * ((Math.PI * 2) / seats);
      const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.8;
      const inField = x > 0.3 && Math.abs(y) < 0.24;
      const inPen = x < 0 && y > 0.12;
      if (!inField && !inPen) out.push([x, y]);
    }
  }
  return out;
}
