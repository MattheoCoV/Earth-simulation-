import { describe, expect, it } from 'vitest';
import { Action, tileAt } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { performKnap, wearTool } from '../src/mind/tools';

describe('outils en pierre', () => {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const tribe = p.tribes[0];
  const i = p.members[tribe.id].find((j) => p.age[j] > 15)!;

  it('celui qui sait tailler fait un outil là où il y a de la pierre', () => {
    // On le pose sur la case la plus pierreuse.
    let best = 0;
    for (let t = 0; t < sim.world.stone.length; t++) if (sim.world.elevation[t] >= 0 && sim.world.stone[t] > sim.world.stone[best]) best = t;
    p.x[i] = (best % sim.world.width) + 0.5;
    p.y[i] = Math.floor(best / sim.world.width) + 0.5;
    p.kKnap[i] = 1;
    p.tool[i] = 0;
    const rng = new Rng(3);
    const tile = tileAt(sim.world, p.x[i], p.y[i]);
    for (let h = 0; h < 30 && p.tool[i] === 0; h++) performKnap(p, i, tribe, sim.world, rng, tile, sim.chronicle, 0, () => {});
    expect(p.tool[i]).toBe(1);
  });

  it('un outil s’use à force de servir', () => {
    for (let k = 0; k < 20; k++) wearTool(p, i, 0.08);
    expect(p.tool[i]).toBe(0);
  });

  it('personne ne sait tailler au départ', () => {
    const sim2 = new Simulation(6, 256, 128);
    for (let j = 0; j < sim2.people.count; j++) expect(sim2.people.kKnap[j]).toBe(0);
    expect(Action.Knap).toBeGreaterThan(0);
  });
});
