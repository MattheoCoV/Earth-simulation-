import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { dailyHerd, performTend } from '../src/mind/herd';

describe('bêtes gardées', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const tribe = p.tribes[0];
  const members = p.members[tribe.id];
  const rng = new Rng(5);

  it('sans personne pour les garder, les bêtes capturées s’enfuient', () => {
    for (const j of members) p.kHerd[j] = 0;
    for (const j of members) p.x[j] = tribe.campX + 50; // personne au camp pour faire la découverte
    tribe.herd = 5;
    for (let d = 0; d < 30; d++) dailyHerd(p, sim.world, sim.climate, rng, sim.chronicle, 0);
    expect(tribe.herd).toBe(0);
  });

  it('gardé chaque jour, un troupeau grandit et donne du lait', () => {
    const i = members.find((j) => p.age[j] > 15)!;
    p.kHerd[i] = 1;
    tribe.herd = 5;
    tribe.store = 0;
    for (let d = 0; d < 120; d++) {
      for (let h = 0; h < 6; h++) performTend(p, i, tribe, rng);
      dailyHerd(p, sim.world, sim.climate, rng, sim.chronicle, 0);
    }
    expect(tribe.herd).toBeGreaterThan(5.5);
    expect(tribe.store).toBeGreaterThan(1);
  });
});
