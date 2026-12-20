import { describe, expect, it } from 'vitest';
import { tileAt } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_YEAR } from '../src/core/time';

describe('habitants', () => {
  const sim = new Simulation(2, 256, 128);
  const { people, world } = sim;

  it('place plusieurs tribus éloignées, sur terre', () => {
    expect(people.tribes.length).toBe(4);
    for (const t of people.tribes) expect(world.elevation[tileAt(world, t.campX, t.campY)]).toBeGreaterThanOrEqual(0);
    for (let a = 0; a < 4; a++)
      for (let b = a + 1; b < 4; b++) {
        const A = people.tribes[a], B = people.tribes[b];
        let dx = Math.abs(A.campX - B.campX);
        dx = Math.min(dx, world.width - dx);
        expect(Math.hypot(dx, A.campY - B.campY)).toBeGreaterThan(10);
      }
  });

  it('donne à chacun un nom', () => {
    for (let i = 0; i < people.count; i++) expect(people.names[i].length).toBeGreaterThan(1);
  });

  it('survit en grande partie à une première année, sans jamais marcher sur la mer', () => {
    const start = people.population;
    for (let k = 0; k < TICKS_PER_YEAR; k++) {
      sim.step();
      if (k % 50 === 0)
        for (let i = 0; i < people.count; i++)
          if (people.alive[i]) expect(world.elevation[tileAt(world, people.x[i], people.y[i])]).toBeGreaterThanOrEqual(0);
    }
    expect(people.population).toBeGreaterThan(start * 0.7);
  });

  it('raconte chaque mort dans la chronique', () => {
    let dead = 0;
    for (let i = 0; i < people.count; i++) dead += people.alive[i] ? 0 : 1;
    const deaths = sim.chronicle.events.filter((e) => / est morte? /.test(e.text)).length;
    expect(deaths).toBe(dead);
  });
});
