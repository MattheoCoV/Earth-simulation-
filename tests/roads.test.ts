import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { crossings, roadPath } from '../src/world/roads';
import { waterways } from '../src/world/waterways';

describe('le tracé des chemins', () => {
  it('passe les rivières de face, là où un pont peut tenir, et ne marche pas dans l’eau', () => {
    const { world } = new Simulation(5, 256, 128), water = waterways(world);
    const spans: number[] = [], square: number[] = [];
    let roads = 0, soaked = 0;
    for (const r of water.rivers.slice(0, 60)) {
      if (r.w0 < 0.03) continue;
      for (const turn of [0.2, 0.7, 1.2]) {
        const x = r.points[8], y = r.points[9], along = Math.atan2(r.points[17] - r.points[1], r.points[16] - r.points[0]), a = along + turn;
        const A = { id: 0, reach: 0.4, campX: x + Math.cos(a) * 1.5, campY: y + Math.sin(a) * 1.5 }, B = { id: 1, reach: 0.4, campX: x - Math.cos(a) * 1.5, campY: y - Math.sin(a) * 1.5 };
        if (water.riverDistance(A.campX, A.campY) < 0.6 || water.riverDistance(B.campX, B.campY) < 0.6) continue;
        const path = roadPath(A, B, world.width, water), over = crossings(path, water);
        roads++;
        for (let k = 1; k < path.length; k++) if (Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]) > 0.4) soaked++;
        for (const c of over) {
          spans.push(c.span);
          // Le long du pont, on s'éloigne de l'eau des deux côtés aussi vite que possible.
          const h = c.span / 2 + 0.02;
          square.push(Math.min(water.riverDistance(c.x + c.dx * h, c.y + c.dy * h), water.riverDistance(c.x - c.dx * h, c.y - c.dy * h)));
        }
      }
    }
    expect(roads).toBeGreaterThan(5);
    expect(soaked).toBe(0);
    expect(spans.length).toBeGreaterThanOrEqual(roads / 2);
    console.log(roads, spans.length, spans.map((s) => s.toFixed(2)).join(' '), square.map((s) => s.toFixed(3)).join(' '));
    expect(square.filter((d) => d > 0.012).length / square.length).toBeGreaterThan(0.8);
  });
});
