import { describe, expect, it } from 'vitest';
import { tileAt } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { Heights } from '../src/render3d/heights';
import { Terrain3D } from '../src/render3d/terrain3d';
import { generateWorld } from '../src/world/generate';
import { LAKE_POINTS, waterways } from '../src/world/waterways';

describe('rivières et lacs', () => {
  const world = generateWorld(4, 256, 128);
  const water = waterways(world);

  it('laisse toujours les camps au sec, ou refuse la case', () => {
    expect(water.lakes.length).toBeGreaterThan(5);
    let spots = 0, refused = 0;
    for (let i = 0; i < world.elevation.length; i++) {
      if (world.elevation[i] < 0) continue;
      const s = water.campSpot(i);
      if (!s) {
        refused++;
        continue;
      }
      spots++;
      expect(tileAt(world, s[0], s[1])).toBe(i);
      expect(water.isWet(s[0], s[1], 0.1)).toBe(false);
    }
    // Un grand lac prend toute sa case, mais presque toute la terre reste habitable.
    expect(refused).toBeGreaterThan(0);
    expect(refused / (spots + refused)).toBeLessThan(0.1);
  });

  it('garde les camps hors de l’eau quand les tribus s’installent et se déplacent', () => {
    const sim = new Simulation(4, 256, 128);
    const w = waterways(sim.world);
    const places = new Set<string>();
    for (let k = 0; k < 24 * 365; k++) {
      if (k % 24 === 0)
        for (const t of sim.people.tribes) {
          places.add(`${t.campX},${t.campY}`);
          expect(w.isWet(t.campX, t.campY, 0.1)).toBe(false);
        }
      sim.step();
    }
    expect(places.size).toBeGreaterThan(4);
  }, 20_000);

  it('ramène au bord les habitants qui seraient au milieu d’un lac', () => {
    const l = water.lakes[0];
    const x = Float32Array.from([l.x, l.x + 0.1, l.x + 3]), y = Float32Array.from([l.y, l.y, l.y]);
    water.ashore(Int32Array.from([1, 2, 3]), x, y);
    for (let k = 0; k < 2; k++) expect(water.lakeDistance(x[k], y[k])).toBeGreaterThan(0);
    expect(x[2]).toBeCloseTo(l.x + 3);
  });

  it('pose les lacs au fond des cuvettes en 3D, sans qu’ils flottent au-dessus du sol', () => {
    for (const res of [1, 2]) {
      const terrain = new Terrain3D(world, { res, shadows: false });
      const heights = new Heights(world, res);
      const rivers = (terrain.group.children[0].children.at(-1) as unknown as { geometry: { getAttribute(n: string): { getX(i: number): number; getY(i: number): number; getZ(i: number): number } } }).geometry.getAttribute('position');
      for (let k = 0; k < water.lakes.length; k++)
        for (let p = 1; p <= LAKE_POINTS; p++) {
          const o = k * (LAKE_POINTS + 1) + p;
          expect(rivers.getY(o) - heights.at(rivers.getX(o), rivers.getZ(o))).toBeLessThan(0.007);
        }
      terrain.dispose();
    }
  });
});
