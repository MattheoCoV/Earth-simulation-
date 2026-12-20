import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Territory, dailyLand, foreignLand, markLand, trespass } from '../src/society/territory';

describe('territoires', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const [A, B] = p.tribes;
  const land = new Territory(256 * 128);
  p.land = land;
  const tile = 1000;

  it('là où une tribu chasse souvent, elle se sent chez elle', () => {
    for (let h = 0; h < 200; h++) markLand(land, A.id, tile);
    expect(land.holder(tile)).toBe(A.id);
    dailyLand(p, land, sim.chronicle, 0);
    expect(A.land).toBe(1);
  });

  it('une autre tribu ne s’installe pas chez elle, et y croiser un étranger tend la rencontre', () => {
    B.relations[A.id] = 0;
    A.relations[B.id] = 0;
    expect(foreignLand(land, B, tile)).toBe(true);
    expect(foreignLand(land, A, tile)).toBe(false);
    const [home, intrusion] = trespass(land, tile, A, B, 0);
    expect(home).toBe(A);
    expect(intrusion).toBeGreaterThan(0.3);
    // Entre amis, pas de gêne.
    expect(trespass(land, tile, A, B, 0.8)[1]).toBe(0);
  });

  it('une terre délaissée finit par n’être à personne', () => {
    for (let d = 0; d < 1000; d++) dailyLand(p, land, sim.chronicle, 0);
    expect(land.holder(tile)).toBe(-1);
  });
});
