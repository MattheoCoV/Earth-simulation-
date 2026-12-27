import { FireFirst, dist, leaderOf, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { dailyPiracy, sinkShips } from '../src/society/piracy';
import { Job } from '../src/society/trades';
import { seaOf } from '../src/world/sea';
import { waterways } from '../src/world/waterways';

/** Deux ports qui commercent, et un troisième village posé au bord de leur route. */
export function strait() {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people, world = sim.world, W = world.width;
  const sea = (p.sea = seaOf(world));
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= 3) p.alive[i] = 0;
  while (p.tribes.length > 3) p.tribes.pop();
  const water = waterways(world);
  const spots: [number, number, number][] = [];
  for (let i = 0; i < W * world.height; i += 3) {
    const s = world.elevation[i] >= 0 && world.plants[i] > 80 ? water.campSpot(i) : null;
    const h = s ? sea.harbour(s[0], s[1]) : -1;
    if (s && h >= 0) spots.push([s[0], s[1], h]);
  }
  search: for (const a of spots)
    for (const b of spots) {
      const far = sea.distance(a[2], b[2], true);
      if (far < 12 || far > 30) continue;
      const path = sea.path(a[2], b[2], true), mid = path[Math.floor(path.length / 2)];
      const c = spots.find((s) => dist(s[0], s[1], mid[0], mid[1], W) < 4 && dist(s[0], s[1], a[0], a[1], W) > 4 && dist(s[0], s[1], b[0], b[1], W) > 4);
      if (!c) continue;
      [a, b, c].forEach(([x, y, h], k) => {
        const t = p.tribes[k];
        [t.campX, t.campY, t.harbour] = [x, y, h];
        while (t.population < 70) p.add(t, x, y, 25, sim.rng.int(2), 'Nou', sim.rng);
        p.refreshMembers();
        for (const i of p.members[t.id]) (p.x[i] = p.targetX[i] = x), (p.y[i] = p.targetY[i] = y);
        t.fireFirsts |= FireFirst.Village;
        t.granary = t.port = 1;
        t.ships = 6;
        t.grain = 30 * t.population;
        t.silver = 60;
        t.capacity = 200;
        t.found.push('boat', 'sail');
        for (const i of p.members[t.id].slice(1, 9)) (p.job[i] = Job.Sailor), (p.know.boat[i] = 1);
      });
      break search;
    }
  p.refreshMembers();
  for (const t of p.tribes) leaderOf(p, t);
  const [A, B, C] = p.tribes as Tribe[];
  A.seaRoutes[B.id] = 0.9;
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  const days = (n: number, each?: () => void, from = 0) => {
    for (let d = from; d < from + n; d++) {
      each?.();
      for (let h = 0; h < 24; h++) sinkShips(p, sim.chronicle, d * 24 + h);
      dailyPiracy(p, world, sim.rng, sim.chronicle, d * 24, d);
    }
  };
  const temper = (t: Tribe, caution: number, generosity: number) => {
    const c = leaderOf(p, t);
    (p.caution[c] = caution), (p.generosity[c] = generosity);
  };
  return { sim, p, told, days, temper, A, B, C };
}
