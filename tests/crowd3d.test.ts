import { describe, expect, it } from 'vitest';
import { inSight } from '../src/render3d/crowd';
import { Gear } from '../src/society/war';

/** Deux villes : l'ancienne, dont les habitants sont inscrits les premiers, et la nouvelle, à l'autre bout du monde. */
const W = 512, old = 3000, young = 400, n = old + young;
const id = Array.from({ length: n }, (_, k) => k), gear = new Uint32Array(n);
const spot = (k: number, c: number) => c + 0.5 * Math.sin(k * 7.3);
const x = id.map((k) => (k < old ? spot(k, 100) : (spot(k, 0) + W) % W)), y = id.map((k) => (k < old ? spot(k * 3, 60) : spot(k * 3, 200)));

describe('la foule en relief', () => {
  it('montre toute une ville, même si la planète compte beaucoup plus de monde', () => {
    // (Elle est à cheval sur le bord de la carte.)
    const seen = inSight({ id, gear }, x, y, 511.9, 200, 3, W, 1500);
    expect(seen).toHaveLength(young);
    expect(seen.every((k) => k >= old)).toBe(true);
  });
  it('quand il y a trop de monde, garde les plus proches du milieu', () => {
    const seen = inSight({ id, gear }, x, y, 100, 60, 3, W, 1000), far = (k: number) => Math.hypot(x[k] - 100, y[k] - 60);
    expect(seen).toHaveLength(1000);
    const kept = new Set(seen), edge = Math.max(...seen.map(far));
    expect(id.filter((k) => k < old && !kept.has(k) && far(k) < edge - 3 / 64)).toEqual([]);
  });
  it('ne montre ni ceux qui sont en mer, ni ceux qui sont à l’intérieur', () => {
    const worn = gear.slice();
    worn[old] = Gear.Aboard;
    worn[old + 1] = Gear.Indoors;
    expect(inSight({ id, gear: worn }, x, y, 0, 200, 3, W, 1500)).toHaveLength(young - 2);
  });
});
