import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { linear } from '../src/render3d/batch';
import { inSight } from '../src/render3d/crowd';
import { Sight } from '../src/render3d/sight';

/** La vue en biais d'un téléphone, au-dessus de (cx, 60), large de quatre cases et haute de huit. */
function over(cx: number) {
  const c = new THREE.OrthographicCamera(-2, 2, 4, -4, 0.1, 100);
  c.position.set(cx + 20, 20, 80);
  c.lookAt(cx, 0, 60);
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  const sight = new Sight({ at: () => 0 }, 256);
  sight.aim(c, cx);
  return sight;
}

describe('ce que la caméra voit', () => {
  it('garde ce qui est à l’écran, écarte ce qui est loin, et garde ce qui dépasse du bord', () => {
    const { sees } = over(100);
    expect(sees(100, 60, 0.1)).toBe(true);
    expect(sees(130, 60, 0.1)).toBe(false);
    expect(sees(103.5, 56.5, 0.1)).toBe(false);
    expect(sees(103.5, 56.5, 3)).toBe(true);
  });

  it('voit de l’autre côté de la couture de la planète', () => {
    const { sees } = over(0.5);
    expect(sees(255.7, 60, 0.1)).toBe(true);
    expect(sees(128, 60, 0.1)).toBe(false);
  });

  it('ne prépare plus que les habitants à l’écran', () => {
    const { sees } = over(100), n = 400, x = Array.from({ length: n }, (_, k) => 90 + (k % 20)), y = Array.from({ length: n }, (_, k) => 50 + Math.floor(k / 20));
    const v = { id: x.map((_, k) => k), gear: x.map(() => 0) } as never;
    const all = inSight(v, x, y, 100, 60, 20, 256, 1500), seen = inSight(v, x, y, 100, 60, 20, 256, 1500, sees);
    expect(all).toHaveLength(n);
    expect(seen.length).toBeGreaterThan(10);
    expect(seen.length).toBeLessThan(120);
    for (const k of seen) expect(sees(x[k], y[k], 0.3)).toBe(true);
  });

  it('convertit les couleurs d’avance, sans différence visible', () => {
    const c = new THREE.Color();
    for (const v of [0, 0.4, 3, 11.3, 60, 127.5, 200.2, 254.9, 255, 290]) expect(Math.abs(linear(v) - c.setRGB(v / 255, 0, 0, THREE.SRGBColorSpace).r)).toBeLessThan(0.0004);
  });
});
