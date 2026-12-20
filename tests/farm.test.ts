import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { attachment, dailyFarm, performHarvest, performSow } from '../src/mind/farm';
import { tileAt } from '../src/agents/people';

describe('premières cultures', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const tribe = p.tribes[0];
  const i = p.members[tribe.id].find((j) => p.age[j] > 15)!;
  const rng = new Rng(4);

  it('semer met des graines en terre et attache la tribu à son camp', () => {
    p.kSow[i] = 1;
    p.provisions[i] = 1;
    for (let k = 0; k < 40; k++) performSow(p, i, tribe, rng);
    expect(tribe.field).toBeGreaterThan(0.5);
    expect(attachment(tribe)).toBeGreaterThan(0.5);
  });

  it('à la belle saison le champ mûrit, et la récolte rend bien plus que ce qui a été semé', () => {
    const tile = tileAt(sim.world, tribe.campX, tribe.campY);
    sim.climate.temperature[tile] = 20;
    sim.climate.plants[tile] = 0.8;
    for (let d = 1; d <= 120 && tribe.crop < 1; d++) dailyFarm(p, sim.world, sim.climate, rng, sim.chronicle, 0, d);
    expect(tribe.crop).toBe(1);
    const sown = tribe.field;
    p.provisions[i] = 0;
    while (tribe.field > 0) performHarvest(p, i, tribe);
    expect(tribe.grain + p.provisions[i]).toBeGreaterThan(sown * 3);
  });

  it('le gel tue ce qui pousse', () => {
    const tile = tileAt(sim.world, tribe.campX, tribe.campY);
    tribe.field = 1;
    tribe.crop = 0.5;
    sim.climate.temperature[tile] = -10;
    for (let d = 1; d <= 20; d++) dailyFarm(p, sim.world, sim.climate, rng, sim.chronicle, 0, d);
    expect(tribe.crop).toBe(0);
  });
});
