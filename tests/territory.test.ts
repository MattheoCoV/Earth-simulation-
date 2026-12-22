import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Territory, dailyLand, foreignLand, growLand, landWanted, markLand, trespass } from '../src/society/territory';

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

  it('le territoire suit la population, sans déborder sur la mer', () => {
    const size = (population: number) => {
      const own = new Territory(256 * 128);
      for (const t of p.tribes) t.population = t === A ? population : 0;
      for (let d = 0; d < 3 * 360; d++) {
        dailyLand(p, own, sim.chronicle, 0);
        growLand(p, own, sim.world, d);
      }
      dailyLand(p, own, sim.chronicle, 0);
      for (let i = 0; i < own.owner.length; i++) if (own.holder(i) === A.id) expect(sim.world.elevation[i]).toBeGreaterThanOrEqual(0);
      return A.land;
    };
    const [small, big] = [size(30), size(150)];
    expect(small).toBeGreaterThan(landWanted(30) * 0.8);
    expect(big).toBeGreaterThan(small * 2.5);
  });

  it('entre deux voisins, la frontière laisse des terres à chacun', () => {
    const own = new Territory(256 * 128);
    const keep = [B.campX, B.campY];
    A.population = B.population = 100;
    [B.campX, B.campY] = [A.campX + 3, A.campY];
    for (let d = 0; d < 3 * 360; d++) {
      dailyLand(p, own, sim.chronicle, 0);
      growLand(p, own, sim.world, d);
    }
    expect(own.holder(Math.floor(A.campY) * 256 + Math.floor(A.campX))).toBe(A.id);
    expect(own.holder(Math.floor(B.campY) * 256 + Math.floor(B.campX))).toBe(B.id);
    expect(Math.min(A.land, B.land)).toBeGreaterThan(8);
    [B.campX, B.campY] = keep;
  });
});
