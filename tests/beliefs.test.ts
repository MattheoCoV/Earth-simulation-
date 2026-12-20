import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { believes, dailyBeliefs, witness } from '../src/society/beliefs';

describe('croyances', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const tribe = p.tribes[0];
  const rng = new Rng(9);

  it('personne ne croit en rien au départ', () => {
    expect(tribe.beliefs).toEqual([]);
  });

  it('des famines répétées font naître la croyance en un esprit qui nourrit', () => {
    for (let k = 0; k < 5; k++) witness(tribe, 'nourriture', 0.7);
    for (let d = 1; d < 400 && !believes(tribe, 'nourriture'); d++) dailyBeliefs(p, rng, sim.chronicle, 0, d);
    expect(believes(tribe, 'nourriture')).toBe(true);
    expect(sim.chronicle.events.some((e) => e.text.includes('esprit qui nourrit'))).toBe(true);
  });

  it('sans rien pour la raviver, une croyance finit par se perdre', () => {
    tribe.beliefs[0].strength = 0.05;
    for (let d = 1; d < 400; d++) dailyBeliefs(p, rng, sim.chronicle, 0, d * 2);
    expect(believes(tribe, 'nourriture')).toBe(false);
  });
});
