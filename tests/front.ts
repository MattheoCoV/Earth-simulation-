import { expect } from 'vitest';
import { FireFirst, dist, leaderOf, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { startWar } from '../src/society/diplomacy';
import { armyOf, dailyWar, updateArmies } from '../src/society/war';
import { landPath } from '../src/world/paths';
import { waterways } from '../src/world/waterways';

/**
 * Trois villages à quelques jours de marche : A, qui part en guerre contre B, et C.
 * Seules les armées avancent (pas la vie de tous les jours) : `days` fait passer les jours, et enterre les morts.
 */
export function front(popA: number, popB: number, wall = 0) {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people, world = sim.world, W = world.width;
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  while (p.tribes.length > 3) p.tribes.pop();
  const water = waterways(world);
  const spots: [number, number][] = [];
  for (let i = 0; i < W * world.height; i += 3) {
    if (world.elevation[i] < 0 || world.plants[i] < 110 || sim.climate.temperature[i] < 12) continue;
    const s = water.campSpot(i);
    if (s) spots.push(s);
  }
  for (const a of spots) {
    const near = spots.filter((b) => dist(a[0], a[1], b[0], b[1], W) > 3 && dist(a[0], a[1], b[0], b[1], W) < 6 && landPath(world, a[0], a[1], b[0], b[1]).length);
    const b = near[0], c = b && near.find((s) => dist(s[0], s[1], b[0], b[1], W) > 3 && dist(s[0], s[1], b[0], b[1], W) < 7);
    if (!c) continue;
    [a, b, c].forEach(([x, y], k) => {
      const t = p.tribes[k];
      [t.campX, t.campY] = [x, y];
      t.population = 0;
      while (t.population < [popA, popB, 60][k]) p.add(t, x, y, 18 + (t.population % 25), t.population % 2, `Nou${t.population}`, sim.rng);
      t.fireFirsts |= FireFirst.Village;
      t.granary = 1;
      t.grain = 40 * t.population;
      t.well = true;
      t.found.push('copper', 'bronze');
    });
    break;
  }
  p.refreshMembers();
  const [A, B, C] = p.tribes as Tribe[];
  for (const t of [A, B, C]) {
    for (const i of p.members[t.id]) (p.x[i] = p.targetX[i] = t.campX), (p.y[i] = p.targetY[i] = t.campY), (p.caution[i] = 0.5);
    leaderOf(p, t);
  }
  B.wall = wall;
  A.arms = 40;
  startWar(A, B, 0);
  let tick = 0;
  const seen = new Set<string>();
  const days = (n: number, until?: () => boolean) => {
    for (const end = tick + n * 24; tick < end; tick++) {
      updateArmies(p, world, sim.climate, sim.rng, sim.chronicle, tick);
      for (const b of p.battles) seen.add(b.kind);
      for (let i = 0; i < p.count; i++) if (p.alive[i] && p.health[i] <= 0) (p.alive[i] = 0), p.tribes[p.tribe[i]].population--;
      if (tick % 24 === 0) {
        p.refreshMembers();
        dailyWar(p, world, sim.climate, sim.rng, sim.chronicle, tick, tick / 24);
      }
      if (until?.()) return true;
    }
    return false;
  };
  const told = (s: string | RegExp) => sim.chronicle.events.some((e) => (typeof s === 'string' ? e.text.includes(s) : s.test(e.text)));
  /** Attend que A lève son armée. */
  const march = () => {
    expect(days(300, () => !!armyOf(p, A))).toBe(true);
    return armyOf(p, A)!;
  };
  return { sim, p, world, W, A, B, C, days, told, march, seen };
}
