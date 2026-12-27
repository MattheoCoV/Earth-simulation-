import { describe, expect, it } from 'vitest';
import { flat } from '../src/render/politics';
import { Camera } from '../src/render/camera';
import { cornersOf, patchOf, seesAll } from '../src/ui/minimap';

const W = 512, H = 256;
const eye = (zoom: number, cx = 200, cy = 100) => {
  const c = new Camera(W, H);
  c.setViewport(1000, 500);
  Object.assign(c, { zoom, cx, cy });
  return c;
};

describe('la petite carte', () => {
  it('retrouve ce que l’on regarde, à plat', () => {
    const c = eye(50), f = cornersOf(flat(c), c.cx, c.cy, c.zoom, 1000, 500);
    expect(f.map((p) => p.map((v) => Math.round(v * 100) / 100))).toEqual([[190, 95], [210, 95], [210, 105], [190, 105]]);
  });

  it('retrouve ce que l’on regarde quand la vue est inclinée et tournée', () => {
    // Une vue en relief : on tourne d'un huitième de tour, puis on écrase de moitié.
    const k = 40, r = Math.SQRT1_2, tilt = (x: number, y: number): [number, number] => [500 + (x - y) * r * k, 250 + (x + y) * r * k * 0.5];
    const f = cornersOf((x, y) => tilt(x - 200, y - 100), 200, 100, k, 1000, 500);
    const back = f.map(([x, y]) => tilt(x - 200, y - 100).map((v) => Math.round(v) + 0));
    expect(back).toEqual([[0, 0], [1000, 0], [1000, 500], [0, 500]]);
  });

  it('montre les voisins de près, s’élargit quand on s’éloigne, et ne sort pas de la planète', () => {
    const at = (zoom: number, cy = 100) => {
      const c = eye(zoom, 200, cy);
      return patchOf(cornersOf(flat(c), c.cx, c.cy, c.zoom, 1000, 500), c.cx, c.cy, W, H);
    };
    expect(at(300).span).toBe(52);
    expect(at(20).span).toBeCloseTo(250, 0);
    expect(at(4).span).toBe(W);
    for (const cy of [2, 254]) {
      const p = at(300, cy);
      expect(p.cy - p.span / 4).toBeGreaterThanOrEqual(0);
      expect(p.cy + p.span / 4).toBeLessThanOrEqual(H);
    }
  });

  it('s’efface quand on voit déjà toute la planète, sans clignoter au bord', () => {
    const see = (zoom: number, was: boolean) => {
      const c = eye(zoom);
      return seesAll(cornersOf(flat(c), c.cx, c.cy, c.zoom, 1000, 500), W, H, was);
    };
    expect(see(50, false)).toBe(false);
    expect(see(2, false)).toBe(true);
    expect(see(3.6, false)).toBe(false);
    expect(see(3.6, true)).toBe(true);
  });
});
