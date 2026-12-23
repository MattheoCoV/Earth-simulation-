import { describe, expect, it } from 'vitest';
import { FireFirst, dist, leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { updateFamilies } from '../src/society/family';
import { dailyRealm, submit } from '../src/society/realm';
import { coloniesOf, colonySite, dailySea, goesBySea, laneBetween, seaLeg, wayTo } from '../src/society/seafaring';
import { Job, dailyTrades, performRaise } from '../src/society/trades';
import { PADDLE_RANGE, SAIL_RANGE, seaOf } from '../src/world/sea';
import { waterways } from '../src/world/waterways';

/** Trois villages côtiers : deux que seule une voile relie, et un troisième que les pirogues atteignent depuis le premier. */
function shores() {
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
  for (const a of spots) {
    const near = spots.find((b) => dist(a[0], a[1], b[0], b[1], W) > 4 && sea.distance(a[2], b[2], false) < PADDLE_RANGE);
    const far = spots.find((b) => dist(a[0], a[1], b[0], b[1], W) > 12 && sea.distance(a[2], b[2], false) === Infinity && sea.distance(a[2], b[2], true) < SAIL_RANGE);
    if (!near || !far) continue;
    [a, far, near].forEach(([x, y], k) => {
      const t = p.tribes[k];
      [t.campX, t.campY] = [x, y];
      while (t.population < (k ? 40 : 60)) p.add(t, x, y, 25, sim.rng.int(2), 'Nou', sim.rng);
      p.refreshMembers();
      for (const i of p.members[t.id]) (p.x[i] = p.targetX[i] = x), (p.y[i] = p.targetY[i] = y);
      t.fireFirsts |= FireFirst.Village;
      t.granary = 1;
      t.grain = 30 * t.population;
      t.capacity = 200;
      t.found.push('boat', 'cord', 'fish');
    });
    break;
  }
  p.refreshMembers();
  for (const t of p.tribes) leaderOf(p, t);
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  const days = (n: number, from = 0) => {
    for (let d = from; d < from + n; d++) dailySea(p, sim.rng, sim.chronicle, d * 24, d, W, world.height);
  };
  const equip = (t: Tribe, sail = true) => {
    t.port = 1;
    t.ships = 4;
    if (sail) t.found.push('sail');
    const crew = p.members[t.id].filter((i) => p.age[i] > 15 && i !== t.chief).slice(0, 4);
    for (const i of crew) (p.job[i] = Job.Sailor), (p.know.boat[i] = 1), sail && (p.know.sail[i] = 1);
  };
  return { sim, p, W, sea, told, days, equip, tribes: p.tribes as Tribe[] };
}

describe('la mer', () => {
  it('une pirogue longe la côte, une voile traverse, et le chemin ne passe que sur l’eau', () => {
    const { sim, sea, W, tribes: [A, B, C] } = shores();
    const [a, b, c] = [A, B, C].map((t) => sea.harbour(t.campX, t.campY));
    expect(sea.distance(a, c, false)).toBeLessThan(PADDLE_RANGE);
    expect(sea.distance(a, b, false)).toBe(Infinity);
    expect(sea.distance(a, b, true)).toBeLessThan(SAIL_RANGE);
    const path = sea.path(a, b, true);
    expect(path.length).toBeGreaterThan(5);
    for (const [x, y] of path) expect(sim.world.elevation[Math.floor(y) * W + (((Math.floor(x) % W) + W) % W)]).toBeLessThan(0);
    // D'un point au suivant, on n'avance que d'une case.
    for (let k = 1; k < path.length; k++) expect(Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1])).toBeLessThan(1.5);
  });

  it('un village au bord de la mer bâtit un port et nourrit des marins ; un village des terres, non', () => {
    const { sim, p, days, told, tribes: [A] } = shores();
    A.found = A.found.filter((s) => s !== 'sail');
    days(1);
    for (let d = 1; d < 900; d++) {
      dailyTrades(p, sim.rng, sim.chronicle, d * 24, d);
      dailySea(p, sim.rng, sim.chronicle, d * 24, d, 256, 128);
      A.grain = 30 * A.population;
      const hands = p.members[A.id].slice(0, 6);
      if (A.site === 'port') for (const i of hands) performRaise(p, i, A, sim.world, sim.chronicle, d * 24);
      else if (A.site) for (const i of hands) for (let k = 0; k < 8; k++) performRaise(p, i, A, sim.world, sim.chronicle, d * 24);
    }
    expect(told('elle a un port')).toBe(true);
    expect(A.ships).toBeGreaterThanOrEqual(1);
    expect(p.members[A.id].some((i) => p.job[i] === Job.Sailor)).toBe(true);
    // Le même village loin de la mer n'en a que faire.
    A.port = 0;
    A.harbour = -1;
    A.site = '';
    dailyTrades(p, sim.rng, sim.chronicle, 901 * 24, 901);
    expect(A.site).not.toBe('port');
  });

  it('des marins trouvent un peuple inconnu, puis une route de mer s’installe et porte les savoirs', () => {
    const { p, days, told, equip, tribes: [A, B] } = shores();
    delete A.relations[B.id];
    delete B.relations[A.id];
    equip(A);
    for (const i of p.members[A.id]) p.know.pottery[i] = 1;
    for (let y = 0; y < 30 && laneBetween(A, B) < 0.3; y++) {
      for (const t of [A, B]) (t.grain = 30 * t.population), (t.tools = t === A ? 60 : 0);
      A.ships = 4;
      days(360, y * 360);
    }
    expect(A.relations[B.id]).toBeGreaterThan(0);
    expect(laneBetween(A, B)).toBeGreaterThanOrEqual(0.3);
    expect(told('route de mer')).toBe(true);
    expect(Math.max(...p.members[B.id].map((i) => p.know.pottery[i]))).toBeGreaterThan(0.1);
  });

  it('la mer rapproche : un tribut arrive par bateau de très loin', () => {
    const { sim, p, W, days, equip, told, tribes: [A, B] } = shores();
    const land = dist(A.campX, A.campY, B.campX, B.campY, W);
    expect(seaLeg(p, A, B)).toBe(Infinity);
    expect(wayTo(p, A, B, W)).toBe(land);
    equip(A);
    days(1);
    expect(wayTo(p, A, B, W)).toBeLessThan(land);
    expect(goesBySea(p, A, B, W)).toBe(true);
    submit(p, B, A, 'serment', 0);
    for (let d = 0; d < 361; d++) dailyRealm(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
    expect(told('Des navires de la tribu')).toBe(true);
  });

  it('quand il y a trop de monde, des familles embarquent avec le feu du foyer et fondent une colonie', () => {
    const { sim, p, W, days, equip, told, tribes: [A] } = shores();
    equip(A);
    days(1);
    expect(colonySite(p, A, sim.world, sim.rng)).not.toBeNull();
    A.campFire = 1;
    A.capacity = 10;
    for (const i of p.members[A.id]) (p.curiosity[i] = 0.9), (p.caution[i] = 0);
    for (let d = 0; d < 60 && !coloniesOf(p, A).length; d++) {
      A.capacity = 10;
      A.ships = 4;
      updateFamilies(p, sim.world, sim.climate, sim.rng, sim.chronicle, d * 24, d);
      p.refreshMembers();
    }
    const [colony] = coloniesOf(p, A);
    expect(colony).toBeDefined();
    expect(told('des braises du foyer commun')).toBe(true);
    expect(colony.campFire).toBeGreaterThan(0);
    expect(colony.grain).toBeGreaterThan(0);
    expect(colony.harbour).toBeGreaterThanOrEqual(0);
    expect(dist(A.campX, A.campY, colony.campX, colony.campY, W)).toBeGreaterThan(4);
    for (const i of p.members[colony.id]) expect(dist(p.x[i], p.y[i], colony.campX, colony.campY, W)).toBeLessThan(0.1);
    const view = packPeople(p).tribes;
    expect(view[A.id].sea.colonies).toContain(colony.id);
    expect(view[colony.id].sea.mother).toBe(A.id);
  });

  it('la mer prend des navires, et ceux qui étaient à bord meurent en mer', () => {
    const { sim, p, days, equip, told, tribes: [A, B] } = shores();
    A.relations[B.id] = B.relations[A.id] = 0.5;
    equip(A);
    p.caution[A.chief] = 0;
    for (let y = 0; y < 60 && !p.lostAtSea.size; y++) (A.ships = 6), days(360, y * 360);
    expect(p.lostAtSea.size).toBeGreaterThan(0);
    expect(told('ne revient pas')).toBe(true);
    const [i] = p.lostAtSea;
    sim.step();
    expect(p.alive[i]).toBe(0);
    expect(told('en mer à')).toBe(true);
  });
});
