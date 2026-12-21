import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { fertility } from '../src/society/family';

describe('ce que la terre peut nourrir', () => {
  it('chaque tribu connaît la capacité de ses terres, et naît moins quand elle est à l’étroit', () => {
    const sim = new Simulation(8, 256, 128);
    for (let k = 0; k < 3 * TICKS_PER_DAY; k++) sim.step();
    const t = sim.people.tribes[0];
    expect(t.capacity).toBeGreaterThan(0);
    const roomy = { ...t, population: Math.round(t.capacity * 0.3) };
    const crowded = { ...t, population: Math.round(t.capacity * 1.5) };
    expect(fertility(roomy)).toBe(1);
    expect(fertility(crowded)).toBeLessThan(0.5);
    expect(fertility(crowded)).toBeGreaterThan(0);
  });
});
