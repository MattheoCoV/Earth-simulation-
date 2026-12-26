import { describe, expect, it } from 'vitest';
import { FireFirst, Action } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { Simulation } from '../src/core/simulation';
import { KNOWS, performFireAction } from '../src/mind/learning';
import { nearestStone, performKnap } from '../src/mind/tools';

/** Un monde très peuplé : 160 personnes de plus dans chaque tribu, avec du grain pour tout le monde. */
function crowd(closeUp: boolean) {
  const sim = new Simulation(8, 256, 128);
  const p = sim.people, rng = new Rng(1);
  for (const t of p.tribes) {
    for (let k = 0; k < 160; k++) {
      const i = p.add(t, t.campX + rng.range(-0.2, 0.2), t.campY + rng.range(-0.2, 0.2), 14 + rng.next() * 20, rng.int(2), 'Foule', rng);
      p.knowsWater[i] = 1;
      p.waterX[i] = t.campX;
      p.waterY[i] = t.campY;
    }
    t.store = 3000;
  }
  p.closeUp = closeUp;
  const age = p.age.slice(0, p.count);
  let starved = 0;
  const add = sim.chronicle.add.bind(sim.chronicle);
  sim.chronicle.add = (tick, text, tribe) => {
    if (/est morte? de (faim|soif|froid)/.test(text)) starved++;
    return add(tick, text, tribe);
  };
  for (let h = 0; h < 24 * 20; h++) sim.step();
  let n = 0, hunger = 0, thirst = 0, older = 0;
  for (let i = 0; i < age.length; i++) {
    if (!p.alive[i]) continue;
    n++;
    hunger += p.hunger[i];
    thirst += p.thirst[i];
    older += p.age[i] - age[i];
  }
  return { starved, hunger: hunger / n, thirst: thirst / n, older: older / n };
}

describe('un monde très peuplé', () => {
  it('vivre par tranches de quelques heures, ou d’une journée, ne change ni l’âge, ni la faim, ni la soif', () => {
    const slow = crowd(true), fast = crowd(false);
    expect(fast.older).toBeCloseTo(20 / 360, 2);
    // Qui vit par journées entières n'a jamais plus d'un jour de retard.
    expect(Math.abs(slow.older - fast.older)).toBeLessThan(1 / 360);
    expect(Math.abs(fast.starved - slow.starved)).toBeLessThan(4);
    expect(Math.abs(fast.hunger - slow.hunger)).toBeLessThan(0.1);
    expect(Math.abs(fast.thirst - slow.thirst)).toBeLessThan(0.1);
    // Deux mondes entiers à simuler : une machine lente y met plus que les 5 s habituelles.
  }, 30_000);
});

describe('le feu arrive jusqu’au camp', () => {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people, W = sim.world.width;
  p.refreshMembers();
  const tribe = p.tribes[0];
  const i = p.members[tribe.id].find((j) => p.age[j] > 15)!;

  it('en ajoutant du bois à la branche qu’on porte, on apprend à nourrir le feu', () => {
    p.x[i] = tribe.campX + 1;
    p.y[i] = tribe.campY;
    const forest = sim.world.wood.indexOf(Math.max(...sim.world.wood));
    const rng = new Rng(2);
    for (let h = 0; h < 400 && p.kFeed[i] < KNOWS; h++) {
      p.torch[i] = 0.4;
      performFireAction(p, i, Action.CarryFire, tribe, sim.world, sim.fire, rng, forest, sim.chronicle, 0, () => {});
    }
    expect(p.kFeed[i]).toBeGreaterThanOrEqual(KNOWS);
    expect(p.torch[i]).toBe(1);
  });

  it('une étincelle de pierre peut allumer le feu du camp', () => {
    p.x[i] = tribe.campX;
    p.kKnap[i] = p.curiosity[i] = 1;
    p.kMake[i] = 0;
    tribe.campFire = 0;
    const quarry = sim.world.stone.indexOf(Math.max(...sim.world.stone));
    const rng = new Rng(3);
    for (let h = 0; h < 40000 && !tribe.campFire; h++) performKnap(p, i, tribe, sim.world, rng, quarry, sim.chronicle, 0, () => {});
    expect(tribe.campFire).toBeGreaterThan(0);
    expect(tribe.fireFirsts & FireFirst.Made).toBeTruthy();
    expect(p.kMake[i]).toBeGreaterThanOrEqual(KNOWS);
  });

  it('on trouve de la pierre à deux cases à la ronde', () => {
    const { world } = sim;
    let checked = 0;
    for (let t = 5 * W + 5; t < world.stone.length - 5 * W && checked < 20; t += 97) {
      if (world.elevation[t] < 0 || world.stone[t] > 80) continue;
      const x = t % W;
      if (x < 3 || x > W - 3) continue;
      let near = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (world.stone[t + dy * W + dx] > 80 && world.elevation[t + dy * W + dx] >= 0) near = true;
      const spot = nearestStone(world, t);
      expect(spot !== null).toBe(near);
      if (spot) expect(world.stone[Math.floor(spot[1]) * W + Math.floor(spot[0])]).toBeGreaterThan(80);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });
});
