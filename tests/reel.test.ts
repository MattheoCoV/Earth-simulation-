import { describe, expect, it } from 'vitest';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_YEAR } from '../src/core/time';
import { FOLK, FRAMES, packRuns, shoot, unpackRuns } from '../src/society/reel';

describe('La pellicule', () => {
  it('range les terres case par case et les rend telles quelles', () => {
    const owner = Int16Array.from({ length: 200_000 }, (_, k) => (k < 150_000 ? -1 : k % 700 < 30 ? 3 : 12));
    const runs = packRuns((k) => owner[k], owner.length);
    expect(runs.length).toBeLessThan(400);
    expect(unpackRuns(runs, new Int16Array(owner.length))).toEqual(owner);
  });

  it('prend une image au début puis une par an, sans jamais trop peser, et se range avec la planète', () => {
    const sim = new Simulation(5, 128, 64);
    sim.step();
    expect(sim.reel).toHaveLength(1);
    expect(sim.reel[0].folk.length / FOLK).toBe(sim.people.tribes.length);
    sim.step();
    expect(sim.reel).toHaveLength(1);
    for (let y = 1; y < 900; y++) {
      sim.tick = y * TICKS_PER_YEAR;
      shoot(sim);
      expect(sim.reel.length).toBeLessThanOrEqual(FRAMES);
    }
    // Les premières années restent, et le temps avance toujours.
    expect(sim.reel[0].tick).toBe(1);
    for (let k = 1; k < sim.reel.length; k++) expect(sim.reel[k].tick).toBeGreaterThan(sim.reel[k - 1].tick);
    expect(loadSim(saveSim(sim)).sim.reel).toEqual(sim.reel);
  });
});
