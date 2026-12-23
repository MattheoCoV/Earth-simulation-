import { describe, expect, it } from 'vitest';
import { FireFirst, tileAt } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { Simulation } from '../src/core/simulation';
import { performBuild } from '../src/mind/craft';
import { outerHomes, villagePlan } from '../src/render/village';
import { fertility } from '../src/society/family';
import { addHomes, countRoofs, homesNeeded, roofless, wearHomes } from '../src/society/homes';
import { waterways } from '../src/world/waterways';
import { displayView } from './fields-view';

describe('les maisons', () => {
  const sim = new Simulation(5, 256, 128), p = sim.people, rng = new Rng(3);
  p.refreshMembers();
  const t = p.tribes[0], i = p.members[t.id].find((j) => p.age[j] > 15)!, tile = tileAt(sim.world, t.campX, t.campY);
  sim.world.wood[tile] = 200;

  it('se bâtissent une par une, avec des matériaux rapportés', () => {
    p.kBuild[i] = 1;
    t.homes = t.wood = t.clay = 0;
    let trips = 0;
    for (let k = 0; k < 400 && t.homes < 4; k++) {
      const had = t.homes, load = t.wood;
      performBuild(p, i, t, sim.world, tile, rng, sim.chronicle, 0);
      if (t.wood > load) trips++;
      expect(t.homes - had).toBeLessThan(0.5);
      if (t.homes > had) expect(load).toBeGreaterThanOrEqual(1);
    }
    expect(t.homes).toBeCloseTo(4, 1);
    expect(trips).toBeGreaterThan(20); // une charge demande plusieurs heures
  });

  it('quand la population grandit, des gens sont sans toit et les naissances ralentissent', () => {
    t.fireFirsts |= FireFirst.Village;
    t.capacity = 1000;
    t.homes = 20;
    t.population = 100;
    countRoofs(t);
    expect(roofless(t)).toBe(0);
    const before = fertility(t);
    t.population = 200;
    countRoofs(t);
    expect(roofless(t)).toBe(100);
    expect(homesNeeded(t)).toBe(40);
    expect(fertility(t)).toBeLessThan(before);
    addHomes(t, 20);
    expect(t.shelter).toBe(1);
  });

  it('une maison vide tombe en ruine, les autres tiennent', () => {
    t.population = 50;
    t.homes = 40;
    for (let d = 0; d < 6 * 360; d++) wearHomes(t, true);
    expect(t.homes).toBeLessThan(11);
    t.homes = 10;
    for (let d = 0; d < 360; d++) wearHomes(t, true);
    expect(t.homes).toBeGreaterThan(8);
  });

  it('chaque maison bâtie se voit sur la carte, même dans une grande cité', () => {
    const { waters, tribe } = displayView();
    for (const n of [3, 40, 120, 300]) {
      const v = tribe(0, n * 5);
      expect(villagePlan(v, waters).homes.length + outerHomes(v)).toBe(n);
    }
    const none = { ...tribe(0, 100), homes: 0 };
    expect(villagePlan(none, waterways(waters.world)).homes.length).toBe(0);
  });
});
