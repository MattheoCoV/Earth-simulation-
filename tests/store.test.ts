import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { dailyStore, performStore, performTakeStore } from '../src/mind/store';

describe('réserves de nourriture', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const tribe = p.tribes[0];
  const members = p.members[tribe.id];
  const i = members.find((j) => p.age[j] > 15)!;
  const rng = new Rng(3);

  it('on dépose le surplus au camp et on y mange ensuite', () => {
    p.provisions[i] = 1;
    performStore(p, i, tribe, rng, sim.chronicle, 0);
    expect(tribe.store).toBeCloseTo(0.8, 5);
    expect(p.provisions[i]).toBeCloseTo(0.2, 5);
    p.hunger[i] = 0.6;
    performTakeStore(p, i, tribe, false);
    expect(p.hunger[i]).toBeLessThan(0.3);
    expect(tribe.store).toBeLessThan(0.8);
  });

  it('un tas de nourriture pourrit vite, la viande séchée près du feu se garde', () => {
    for (const j of members) p.kDry[j] = 0;
    tribe.store = 3;
    for (let d = 1; d <= 30; d++) dailyStore(p, sim.chronicle, 0, d);
    const raw = tribe.store;
    expect(raw).toBeLessThan(0.3);

    p.kDry[i] = 1;
    tribe.campFire = 1;
    tribe.store = 3;
    for (let d = 1; d <= 30; d++) dailyStore(p, sim.chronicle, 0, d);
    expect(tribe.store).toBeGreaterThan(2.5);
  });
});
