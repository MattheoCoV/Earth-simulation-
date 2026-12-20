import { describe, expect, it } from 'vitest';
import { Motion } from '../src/render/motion';
import { LAKE_MIN, RIVER_MIN, computeRivers } from '../src/render/rivers';
import { generateWorld } from '../src/world/generate';

const ids = (...v: number[]) => Int32Array.from(v);
const f32 = (...v: number[]) => Float32Array.from(v);

describe('mouvement fluide', () => {
  it("fait glisser chaque habitant de son ancienne place à la nouvelle, et l'heure avec", () => {
    const m = new Motion();
    m.update(1, 10, ids(7), f32(5), f32(5), 100, 0, 1000);
    m.frame(0);
    expect(m.x[0]).toBe(5);
    m.update(1, 11, ids(7), f32(6), f32(5), 100, 0, 1000);
    expect(m.frame(500)).toBe(true);
    expect(m.x[0]).toBeCloseTo(5.5);
    expect(m.tick).toBeCloseTo(10.5);
    expect(m.vx[0]).toBeCloseTo(1);
    expect(m.frame(1000)).toBe(false);
    expect(m.x[0]).toBeCloseTo(6);
    expect(m.tick).toBeCloseTo(11);
  });

  it("passe par le chemin le plus court quand on fait le tour de la planète", () => {
    const m = new Motion();
    m.update(1, 0, ids(1), f32(99.8), f32(3), 100, 0, 1000);
    m.update(1, 1, ids(1), f32(0.2), f32(3), 100, 0, 1000);
    m.frame(500);
    // À mi-chemin : sur le raccord est-ouest (100 ≡ 0), pas au milieu de la carte.
    expect(((m.x[0] % 100) + 100) % 100).toBeCloseTo(0, 4);
  });

  it("suit chacun par son identifiant quand quelqu'un naît ou meurt", () => {
    const m = new Motion();
    m.update(1, 0, ids(1, 2), f32(0, 10), f32(0, 10), 100, 0, 1000);
    // 1 est mort, 3 vient de naître : 2 glisse, 3 apparaît directement à sa place.
    m.update(1, 1, ids(2, 3), f32(12, 50), f32(10, 50), 100, 0, 1000);
    m.frame(500);
    expect(m.x[0]).toBeCloseTo(11);
    expect(m.x[1]).toBe(50);
  });

  it('repart de zéro sur une nouvelle planète', () => {
    const m = new Motion();
    m.update(1, 500, ids(1), f32(10), f32(10), 100, 0, 1000);
    m.update(2, 0, ids(1), f32(80), f32(80), 100, 0, 1000);
    m.frame(100);
    expect(m.x[0]).toBe(80);
    expect(m.tick).toBe(0);
  });
});

describe('rivières', () => {
  const world = generateWorld(3, 256, 128);
  const { down, flow } = computeRivers(world);

  it("l'eau descend toujours, et ne tourne jamais en rond", () => {
    for (let i = 0; i < down.length; i++) {
      if (down[i] >= 0) expect(world.elevation[down[i]]).toBeLessThan(world.elevation[i]);
    }
  });

  it("grossit vers l'aval et finit dans la mer ou dans un lac", () => {
    let rivers = 0, mouths = 0;
    for (let i = 0; i < down.length; i++) {
      if (world.elevation[i] < 0 || flow[i] < RIVER_MIN) continue;
      rivers++;
      const d = down[i];
      if (d >= 0 && world.elevation[d] < 0) mouths++;
    }
    expect(rivers).toBeGreaterThan(100);
    expect(mouths).toBeGreaterThan(10);
    let lakes = 0;
    for (let i = 0; i < down.length; i++) if (world.elevation[i] >= 0 && down[i] < 0 && flow[i] >= LAKE_MIN) lakes++;
    expect(lakes).toBeGreaterThan(0);
  });

  it('il y a plus de rivières là où il pleut', () => {
    let wet = 0, wetN = 0, dry = 0, dryN = 0;
    for (let i = 0; i < flow.length; i++) {
      if (world.elevation[i] < 0) continue;
      if (world.moisture[i] > 0.6) (wetN++, flow[i] >= RIVER_MIN && wet++);
      else if (world.moisture[i] < 0.2) (dryN++, flow[i] >= RIVER_MIN && dry++);
    }
    expect(wet / Math.max(1, wetN)).toBeGreaterThan(dry / Math.max(1, dryN));
  });
});
