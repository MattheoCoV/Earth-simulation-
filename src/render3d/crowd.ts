import { Gear } from '../society/war';

/** Ce qu'il faut savoir des gens pour choisir qui l'on dessine. */
interface Folk {
  id: ArrayLike<number>;
  gear: ArrayLike<number>;
}

const RINGS = 64;
/**
 * Ceux que l'on voit : à moins de `range` cases du milieu de l'écran, et pas en mer ni à l'intérieur.
 * `sees` écarte ceux qui sont hors de l'écran.
 * S'il y en a plus que `most`, on garde les plus proches du milieu : une ville ne se vide pas parce que la planète est peuplée.
 */
export function inSight(v: Folk, x: ArrayLike<number>, y: ArrayLike<number>, cx: number, cy: number, range: number, worldW: number, most: number, sees: (x: number, y: number, r: number) => boolean = () => true): number[] {
  const out: number[] = [], far: number[] = [], rings = new Uint32Array(RINGS + 1);
  const n = Math.min(v.id.length, x.length);
  for (let k = 0; k < n; k++) {
    if (v.gear[k] & (Gear.Aboard | Gear.Indoors)) continue;
    const dy = Math.abs(y[k] - cy);
    if (dy > range) continue;
    let dx = Math.abs(x[k] - cx) % worldW;
    if (dx > worldW / 2) dx = worldW - dx;
    if (dx > range || !sees(x[k], y[k], 0.3)) continue;
    const d = Math.min(RINGS, Math.floor((RINGS * Math.hypot(dx, dy)) / range));
    out.push(k);
    far.push(d);
    rings[d]++;
  }
  if (out.length <= most) return out;
  // Anneau par anneau, jusqu'à ce qu'il n'y ait plus de place ; du dernier, on ne prend que ce qui tient.
  let ring = 0, room = most;
  while (ring <= RINGS && rings[ring] <= room) room -= rings[ring++];
  return out.filter((_, i) => far[i] < ring || (far[i] === ring && room-- > 0));
}
