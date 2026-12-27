import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { encounters } from '../src/society/contact';

describe('rencontres entre tribus', () => {
  const sim = new Simulation(2, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const [A, B] = p.tribes;
  const W = sim.world.width;
  // On rapproche les deux tribus et deux de leurs membres.
  B.campX = A.campX + 2;
  B.campY = A.campY;
  const i = p.members[A.id].find((k) => p.age[k] > 16)!;
  const j = p.members[B.id].find((k) => p.age[k] > 16)!;
  p.x[j] = p.x[i] + 0.1;
  p.y[j] = p.y[i];

  it('des gens sociables et généreux se lient d’amitié et s’apprennent leurs savoirs', () => {
    for (const k of [i, j]) (p.sociability[k] = 1), (p.generosity[k] = 1), (p.caution[k] = 0), (p.hunger[k] = 0);
    p.kKnap[i] = 1;
    const rng = new Rng(1);
    for (let t = 0; t < 60; t++) encounters(p, rng, sim.chronicle, t * 3, W);
    expect(A.relations[B.id]).toBeGreaterThan(0.1);
    expect(B.relations[A.id]).toBe(A.relations[B.id]);
    expect(p.kKnap[j]).toBeGreaterThan(0.3);
    expect(sim.chronicle.events.some((e) => e.text.includes('apprend de la tribu'))).toBe(true);
  });

  it('des téméraires affamés et égoïstes finissent par se battre', () => {
    for (const k of [i, j]) (p.sociability[k] = 0), (p.generosity[k] = 0), (p.caution[k] = 0), (p.hunger[k] = 1);
    A.relations[B.id] = B.relations[A.id] = -0.5;
    const rng = new Rng(2);
    const h0 = p.health[i] + p.health[j];
    for (let t = 0; t < 200; t++) encounters(p, rng, sim.chronicle, 1000 + t * 3, W);
    expect(A.relations[B.id]).toBeLessThan(-0.5);
    expect(p.health[i] + p.health[j]).toBeLessThan(h0);
  });

  it('aux portes d’un pays moderne, une bagarre de frontière ne tue plus personne', () => {
    const blows = () => {
      p.health[i] = p.health[j] = 1;
      p.woundedAt[i] = p.woundedAt[j] = -1e9;
      A.relations[B.id] = B.relations[A.id] = -0.9;
      const rng = new Rng(3);
      let n = 0;
      for (let t = 0; t < 400; t++) {
        encounters(p, rng, sim.chronicle, 5000 + t * 3, W);
        if (p.woundedAt[i] === 5000 + t * 3 || p.woundedAt[j] === 5000 + t * 3) n++;
      }
      return n;
    };
    const before = blows();
    expect(Math.min(p.health[i], p.health[j])).toBeLessThan(0);
    // Un seul pays moderne suffit : il a des gendarmes et un hôpital.
    for (const t of [A, B]) {
      (t.modern.open = true), (t.age = 13);
      const after = blows();
      expect(after).toBeGreaterThan(0);
      expect(after).toBeLessThan(0.6 * before);
      expect(Math.min(p.health[i], p.health[j])).toBeGreaterThan(0.2);
    }
  });
});
