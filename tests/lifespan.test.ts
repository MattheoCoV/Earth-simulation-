import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { ELDER, childcare, grandmother, yearlyRisk } from '../src/society/lifespan';

describe('durées de vie', () => {
  const sim = new Simulation(3, 128, 64);
  const p = sim.people, t = p.tribes[0];
  p.refreshMembers();
  const i = p.members[t.id][0];
  p.mother[i] = p.father[i] = -1;
  const risk = (age: number) => ((p.age[i] = age), yearlyRisk(p, i, t));

  it('beaucoup de petits meurent, mais un adulte a de bonnes chances de vieillir', () => {
    let alive = 1, life = 0, at15 = 0, at60 = 0;
    for (let a = 0; a < 110; a += 0.1) {
      if (Math.abs(a - 15) < 0.05) at15 = alive;
      if (Math.abs(a - 60) < 0.05) at60 = alive;
      alive *= 1 - Math.min(1, risk(a) * 0.1);
      life += alive * 0.1;
    }
    expect(life).toBeGreaterThan(38);
    expect(life).toBeLessThan(58);
    expect(1 - at15).toBeGreaterThan(0.2);
    expect(at60 / at15).toBeGreaterThan(0.45);
    expect(risk(25)).toBeLessThan(risk(1));
    expect(risk(25)).toBeLessThan(risk(70));
  });

  it('une grand-mère au camp protège un enfant, un orphelin risque davantage', () => {
    const [child, mother, granny] = p.members[t.id];
    [p.age[child], p.age[mother], p.age[granny]] = [2, 25, 58];
    p.mother[child] = mother;
    p.mother[mother] = -1;
    const plain = childcare(p, child);
    p.mother[mother] = granny;
    expect(grandmother(p, child)).toBe(granny);
    expect(childcare(p, child)).toBeLessThan(plain);
    p.alive[mother] = 0;
    expect(childcare(p, child)).toBeGreaterThan(plain);
    p.alive[mother] = 1;
  });

  it('chaque tribu part avec un ancien', () => {
    const fresh = new Simulation(4, 128, 64).people;
    for (const tribe of fresh.tribes) expect(fresh.age.slice(0, fresh.count).some((a, k) => fresh.tribe[k] === tribe.id && a >= 50 && a < ELDER + 4)).toBe(true);
  });
});
