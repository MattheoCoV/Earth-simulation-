import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_YEAR } from '../src/core/time';
import { TRAITS } from '../src/mind/personality';

describe('familles et générations', () => {
  const sim = new Simulation(1, 256, 128);
  const { people } = sim;
  const founders = people.count;
  for (let k = 0; k < TICKS_PER_YEAR * 12; k++) sim.step();

  it('forme des couples fidèles', () => {
    let couples = 0;
    for (let i = 0; i < people.count; i++) {
      const p = people.partner[i];
      if (p < 0 || !people.alive[i]) continue;
      expect(people.partner[p]).toBe(i);
      expect(people.sex[p]).not.toBe(people.sex[i]);
      couples++;
    }
    expect(couples).toBeGreaterThan(0);
  });

  it('fait naître des enfants racontés dans la chronique', () => {
    expect(people.count).toBeGreaterThan(founders);
    const births = sim.chronicle.events.filter((e) => e.text.startsWith('Naissance')).length;
    expect(births).toBeGreaterThan(0);
  });

  it('transmet le caractère des parents', () => {
    let n = 0;
    for (let i = founders; i < people.count; i++) {
      const m = people.mother[i], f = people.father[i];
      expect(m).toBeGreaterThanOrEqual(0);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(people.generation[i]).toBeGreaterThan(Math.max(people.generation[m], people.generation[f]) - 1);
      const c = people.traitsOf(i), a = people.traitsOf(m), b = people.traitsOf(f);
      for (const t of TRAITS) {
        expect(Math.abs(c[t] - (a[t] + b[t]) / 2)).toBeLessThanOrEqual(0.18);
      }
      n++;
    }
    expect(n).toBeGreaterThan(0);
  });
});
