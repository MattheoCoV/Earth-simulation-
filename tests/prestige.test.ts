import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { dailyPrestige, honor, mostRespected, famed } from '../src/society/prestige';

describe('prestige et chefs', () => {
  const sim = new Simulation(11, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const t = p.tribes[0];
  const adults = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 18);

  it('un grand geste rend quelqu’un connu et respecté', () => {
    const i = adults[adults.length - 1];
    honor(p, i, 5, 'grand chasseur');
    expect(p.fame[i]).toBe('grand chasseur');
    expect([famed(p.fame[i]), famed('a semé les premières graines'), famed('')]).toEqual(['grand chasseur', 'qui a semé les premières graines', '']);
    expect(mostRespected(p, t)).toBe(i);
  });

  it('à la mort du chef, la tribu en choisit un autre et la chronique le raconte', () => {
    dailyPrestige(p, sim.chronicle, 100);
    const chief = t.chief;
    expect(chief).toBeGreaterThanOrEqual(0);
    p.alive[chief] = 0;
    const before = sim.chronicle.events.length;
    dailyPrestige(p, sim.chronicle, 200);
    expect(t.chief).not.toBe(chief);
    expect(sim.chronicle.events.slice(before).some((e) => e.text.includes('Après la mort'))).toBe(true);
  });
});
