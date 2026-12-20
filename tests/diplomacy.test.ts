import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { barter, dailyDiplomacy, traded } from '../src/society/diplomacy';

describe('échanges et conflits', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const [A, B] = p.tribes;
  const i = p.members[A.id].find((k) => p.age[k] > 18)!;
  const j = p.members[B.id].find((k) => p.age[k] > 18)!;
  const rng = new Rng(8);

  it('troc : une peau en trop contre de la viande', () => {
    p.hides[i] = 3;
    p.hides[j] = 0;
    p.clothes[j] = 0;
    p.provisions[j] = 0.8;
    p.provisions[i] = 0;
    expect(barter(p, i, j)).toContain('peau');
    expect(p.hides[j]).toBe(1);
    expect(p.provisions[i]).toBeGreaterThan(0.2);
    traded(A, B, 'une peau', sim.chronicle, 0, ['a', 'b']);
    expect(sim.chronicle.events.some((e) => e.text.includes('Premier troc'))).toBe(true);
  });

  it('deux tribus amies qui commercent deviennent alliées', () => {
    A.relations[B.id] = B.relations[A.id] = 0.9;
    A.trades[B.id] = B.trades[A.id] = 3;
    dailyDiplomacy(p, rng, sim.chronicle, 0, sim.world.width);
    expect(A.allies).toContain(B.id);
  });

  it('les rancunes s’estompent avec le temps', () => {
    A.allies = [];
    B.allies = [];
    A.relations[B.id] = B.relations[A.id] = -1;
    A.atWar.push(B.id);
    B.atWar.push(A.id);
    for (let d = 0; d < 600; d++) dailyDiplomacy(p, rng, sim.chronicle, 1e6 + d * 24, sim.world.width);
    expect(A.relations[B.id]).toBeGreaterThan(-0.3);
    expect(A.atWar).not.toContain(B.id);
  });
});
