import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { clothesWarmth, gainHide, performBuild, performMakeClothes, shelterWarmth } from '../src/mind/craft';

describe('peaux, vêtements et abris', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const tribe = p.tribes[0];
  const i = p.members[tribe.id].find((j) => p.age[j] > 15)!;
  const rng = new Rng(2);

  it('une bête tuée laisse une peau, on ne peut pas en porter plus de trois', () => {
    for (let k = 0; k < 5; k++) gainHide(p, i);
    expect(p.hides[i]).toBe(3);
  });

  it('un vêtement taillé dans une peau tient chaud', () => {
    p.kWear[i] = 1;
    for (let k = 0; k < 40 && p.clothes[i] === 0; k++) performMakeClothes(p, i, rng);
    expect(p.clothes[i]).toBeGreaterThan(0.5);
    expect(p.hides[i]).toBe(2);
    expect(clothesWarmth(p, i)).toBeGreaterThan(5);
  });

  it('un abri au camp réchauffe ceux qui y dorment', () => {
    p.kBuild[i] = 1;
    p.x[i] = tribe.campX;
    p.y[i] = tribe.campY;
    const tile = Math.floor(tribe.campY) * sim.world.width + Math.floor(tribe.campX);
    for (let k = 0; k < 200; k++) performBuild(p, i, tribe, sim.world, tile, rng, sim.chronicle, 0);
    expect(tribe.shelter).toBeGreaterThan(0.5);
    expect(shelterWarmth(p, i, tribe, sim.world.width)).toBeGreaterThan(3);
  });
});
