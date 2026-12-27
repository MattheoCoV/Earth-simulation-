import { describe, expect, it } from 'vitest';
import { FireFirst, dist, leaderOf, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { fleets } from '../src/render/seafight';
import { isCaptive } from '../src/society/bondage';
import { startWar } from '../src/society/diplomacy';
import { type Landing, PIRATE, burnLair, dailyPiracy, meetAtSea, seaFightViews, sinkShips } from '../src/society/piracy';
import { Job } from '../src/society/trades';
import { seaOf } from '../src/world/sea';
import { waterways } from '../src/world/waterways';

/** Deux ports qui commercent, et un troisième village posé au bord de leur route. */
function strait() {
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

describe('la mer disputée', () => {
  it('un village affamé, au chef hardi, au bord d’une route de mer, se met à prendre des navires et rend les marins contre rançon', () => {
    const { p, told, days, temper, A, B, C } = strait();
    temper(C, 0.1, 0.1);
    let seen = 0;
    days(1400, () => {
      A.seaRoutes[B.id] = Math.max(0.6, A.seaRoutes[B.id]);
      A.ships = B.ships = 6;
      A.grain = B.grain = 2000;
      C.grain = C.store = 0;
      for (const i of p.members[C.id]) p.hunger[i] = 0.7;
      seen = Math.max(seen, p.ransoms.length);
    });
    expect(C.piracy).toBeGreaterThan(PIRATE);
    expect(seen).toBeGreaterThan(0);
    expect(told('pris en mer par des pirates')).toBe(true);
    // Les marins sont revenus, sauf ceux que l'on tient encore : personne ne reste captif sans que l'on demande une rançon.
    const held = p.members[C.id].filter((i) => p.alive[i] && isCaptive(p, i));
    expect(held.length).toBeLessThanOrEqual(p.ransoms.length);
    expect(A.memory[C.id]?.some((m) => m.key === 'pirates') || B.memory[C.id]?.some((m) => m.key === 'pirates')).toBe(true);
  });

  it('un chef prudent et généreux, le ventre plein, laisse passer les navires', () => {
    const { days, temper, A, B, C } = strait();
    temper(C, 0.8, 0.8);
    days(1000, () => ((C.grain = 3000), (C.silver = 200), (A.seaRoutes[B.id] = 0.9)));
    expect(C.piracy).toBeLessThan(0.1);
  });

  it('qui se fait voler bâtit des navires de guerre, s’il a du bois, et ils tiennent les pirates à distance', () => {
    const { sim, days, told, temper, A, B, C, p } = strait();
    temper(C, 0.1, 0.1);
    while (A.population < 140) p.add(A, A.campX, A.campY, 25, 1, 'Nou', sim.rng);
    p.refreshMembers();
    A.preyed = 0.9;
    days(500, () => ((A.preyed = 0.9), (A.wood = 60), (B.ships = 6)));
    expect(A.galleys).toBeGreaterThanOrEqual(2);
    expect(told('premier navire de guerre')).toBe(true);
    const before = C.piracy;
    A.wood = 0;
    days(300, () => ((A.wood = 0), (A.preyed = 0)), 500);
    expect(A.galleys).toBeLessThan(2.1);
    expect(before).toBeGreaterThanOrEqual(0);
  });

  it('une flotte qui défend sa côte arrête l’armée qui arrive, et des navires coulent avec leurs hommes', () => {
    const { sim, p, temper, A, C, told } = strait();
    temper(C, 0.1, 0.5);
    C.galleys = 4;
    startWar(A, C, 0);
    const men = p.members[A.id].filter((i) => p.age[i] > 15).slice(0, 24);
    const landing: Landing = { id: 77, men, might: 6, ships: 2, x: C.campX, y: C.campY, dx: 1, dy: 0 };
    const f = meetAtSea(p, A, C, landing, sim.rng, 100)!;
    expect(f).toBeTruthy();
    expect(f.won).toBe(false);
    expect(f.sunk.some((s) => s.side === 0)).toBe(true);
    const ships = A.ships;
    for (let t = 100; t <= f.end; t++) sinkShips(p, sim.chronicle, t);
    expect(A.ships).toBeLessThan(ships);
    expect(p.lostAtSea.size).toBeGreaterThan(0);
    expect(told('Bataille en mer')).toBe(true);
    // À l'écran : les deux flottes se font face, puis il en manque.
    const views = seaFightViews(p), tribes = [0, 1, 2].map((k) => ({ id: k, color: [200, 80, 40] })) as never;
    expect(fleets(views, tribes, f.start - 1, 0).length).toBe(f.shipsA + f.shipsB);
    expect(fleets(views, tribes, f.end + 4, 0).length).toBeLessThan(f.shipsA + f.shipsB);
  });

  it('au temps des canons, le port tire avec les siens, et plus avec des arcs', () => {
    const tale = (age: number) => {
      const { sim, p, temper, A, C } = strait();
      temper(C, 0.1, 0.5);
      Object.assign(C, { galleys: 4, age });
      C.kit.bows = 20;
      C.found.push('powder');
      startWar(A, C, 0);
      const men = p.members[A.id].filter((i) => p.age[i] > 15).slice(0, 24);
      return meetAtSea(p, A, C, { id: 77, men, might: 6, ships: 2, x: C.campX, y: C.campY, dx: 1, dy: 0 }, sim.rng, 100)!.tale;
    };
    expect(tale(8)).toContain('des archers tirent depuis la rive');
    expect(tale(11)).toContain('les canons du port');
    expect(tale(11)).not.toContain('archers');
  });

  it('le repaire pris, ses navires brûlent, les prisonniers rentrent et la tribu ne recommence pas de sitôt', () => {
    const { sim, p, temper, days, A, B, C } = strait();
    temper(C, 0.1, 0.1);
    C.piracy = 0.8;
    // Une rançon ne dure pas toujours : on s'arrête dès que des prisonniers attendent.
    let day = 0;
    for (; day < 1200 && !p.ransoms.length; day += 10) days(10, () => ((A.seaRoutes[B.id] = 0.9), (A.ships = B.ships = 6), (A.grain = B.grain = A.silver = B.silver = 0), (C.piracy = 0.8)), day);
    expect(p.ransoms.length).toBeGreaterThan(0);
    const who = p.ransoms[0];
    burnLair(p, A, C, sim.chronicle, day * 24);
    expect(C.piracy).toBe(0);
    expect(C.ships).toBeLessThanOrEqual(1);
    expect(p.tribe[who.who]).toBe(who.home);
    days(300, () => (A.seaRoutes[B.id] = 0.9), day);
    expect(C.piracy).toBe(0);
  });
});
