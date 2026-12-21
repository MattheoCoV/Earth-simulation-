import { describe, expect, it } from 'vitest';
import { Action, tileAt } from '../src/agents/people';
import { FIRE_STEP_HOURS } from '../src/climate/fire';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_YEAR } from '../src/core/time';

describe('feu naturel', () => {
  const sim = new Simulation(3, 256, 128);
  const { fire, world, climate } = sim;

  it('la foudre allume des feux, surtout là où la végétation est sèche', () => {
    for (let k = 0; k < TICKS_PER_YEAR; k++) sim.step();
    expect(fire.ignitions).toBeGreaterThan(5);
    let burnt = 0;
    for (let i = 0; i < fire.burnt.length; i++) if (fire.burnt[i] > 0) burnt++;
    expect(burnt).toBeGreaterThan(fire.ignitions);
  });

  it('un feu se propage sur une végétation sèche puis s’éteint', () => {
    // On prend la case de terre au cœur de la zone la plus inflammable (elle et ses voisines) et on rend tout sec autour.
    const W = world.width;
    let best = -1, bestFuel = 0;
    for (let y = 1; y < world.height - 1; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (world.elevation[i] < 0 || fire.flame[i] > 0) continue;
        let f = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) f += fire.fuel((y + dy) * W + ((x + dx + W) % W));
        if (f > bestFuel) (bestFuel = f), (best = i);
      }
    }
    fire.dryness.fill(0.9);
    climate.rain.fill(0);
    fire.ignite(best, false);
    let maxFlames = 0;
    for (let s = 0; s < 120; s++) {
      fire.step(10);
      let n = 0;
      for (const i of fire.active) if (fire.flame[i] > 0) n++;
      maxFlames = Math.max(maxFlames, n);
    }
    expect(maxFlames).toBeGreaterThan(3);
    // Sous une pluie battante, tout finit par s'éteindre.
    climate.rain.fill(1);
    fire.dryness.fill(0.1);
    for (let s = 0; s < 40; s++) fire.step(10);
    expect(fire.active.some((i) => fire.flame[i] > 0)).toBe(false);
  });

  it('les habitants fuient les flammes, la chaleur des braises les réchauffe', () => {
    const p = sim.people;
    const i = p.alive.findIndex((a) => a === 1);
    const tile = tileAt(world, p.x[i], p.y[i]);
    fire.dryness.fill(0.9);
    climate.rain.fill(0);
    fire.ignite(tile, false);
    fire.flame[tile] = 1;
    let fled = false;
    for (let k = 0; k < FIRE_STEP_HOURS * 2 && !fled; k++) {
      sim.step();
      fled = p.action[i] === Action.Flee || !p.alive[i];
    }
    expect(fled).toBe(true);
    // Des braises sur une case : elle est chaude.
    const t2 = tileAt(world, p.x[i], p.y[i]);
    fire.flame[t2] = 0;
    fire.ember[t2] = 1;
    if (!fire.active.includes(t2)) fire.active.push(t2);
    expect(fire.heatAt(t2)).toBeGreaterThan(0.5);
  });
});
