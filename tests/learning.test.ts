import { describe, expect, it } from 'vitest';
import { Action } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { KNOWS, fireValue, forget, teach } from '../src/mind/learning';

describe('apprentissage du feu', () => {
  const sim = new Simulation(4, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const tribe = p.tribes[0];
  const members = p.members[tribe.id];

  it('personne ne sait rien du feu au départ', () => {
    for (const i of members) {
      expect(p.kFeed[i]).toBe(0);
      expect(p.kMake[i]).toBe(0);
      expect(fireValue(p, i)).toBe(0);
    }
  });

  it('on apprend en regardant faire, les enfants surtout', () => {
    const [a, b] = members;
    p.x[b] = p.x[a];
    p.y[b] = p.y[a];
    p.kFeed[a] = 1;
    const rng = new Rng(1);
    for (let k = 0; k < 20; k++) teach(p, a, 'feed', rng);
    expect(p.kFeed[b]).toBeGreaterThan(KNOWS);
    expect(p.kFeed[b]).toBeLessThanOrEqual(1);
  });

  it('ce qu’on ne pratique pas s’oublie peu à peu', () => {
    const i = members[0];
    p.kCarry[i] = 0.5;
    for (let d = 0; d < 365 * 5; d++) forget(p, [i]);
    expect(p.kCarry[i]).toBeLessThan(0.3);
  });

  it('une branche rapportée allume le feu du camp, qui meurt si personne ne le nourrit', () => {
    const i = members[2];
    p.x[i] = tribe.campX;
    p.y[i] = tribe.campY;
    p.torch[i] = 1;
    for (const j of members) (p.kFeed[j] = 0), (p.kCarry[j] = 0);
    // Pas d'averse pendant le test : la pluie peut éteindre la branche en route.
    sim.climate.rain.fill(0);
    let lit = false;
    for (let h = 0; h < 6 && !lit; h++) {
      sim.step();
      lit = tribe.campFire > 0;
    }
    expect(lit).toBe(true);
    expect(sim.chronicle.events.some((e) => e.text.includes('branche enflammée'))).toBe(true);
    // Sans personne qui sache l'entretenir (ni curieux qui essaie), il finit par s'éteindre.
    for (const j of members) p.curiosity[j] = 0;
    for (let h = 0; h < 24 * 8; h++) sim.step();
    expect(tribe.campFire).toBe(0);
  });

  it('le feu du camp réchauffe ceux qui sont autour', () => {
    tribe.campFire = 1;
    const i = members.find((j) => p.alive[j] && p.age[j] > 12)!;
    p.x[i] = tribe.campX;
    p.y[i] = tribe.campY;
    p.action[i] = Action.Idle;
    p.kWarm[i] = 0;
    for (let h = 0; h < 48; h++) {
      p.x[i] = tribe.campX;
      p.y[i] = tribe.campY;
      sim.step();
    }
    expect(p.kWarm[i]).toBeGreaterThan(0);
  });
});
