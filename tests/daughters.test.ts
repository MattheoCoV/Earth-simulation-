import { describe, expect, it } from 'vitest';
import { dist, packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { convoyPacks, convoyShips } from '../src/render/convoys';
import { convoyHour, dailyDaughters, daysOf, inConvoy, pressure, siteFor, wayThere } from '../src/society/daughters';
import { AMBITIONS } from '../src/society/ambitions';
import { endWar } from '../src/society/diplomacy';
import { isApart } from '../src/society/roamers';
import { convoyLines } from '../src/ui/convoys';
import { momentKind } from '../src/ui/moments';
import { sightsOf } from '../src/ui/spyglass';
import { seaOf } from '../src/world/sea';
import { waterways } from '../src/world/waterways';
import { front } from './front';

const DAY = 24;

/** Une ville de 420 personnes, à l'étroit, au milieu de terres vides. Seules les cités filles avancent. */
function town(crowd = 1.4) {
  const f = front(420, 40), { p, sim, A, B, C, W } = f;
  endWar(A, B, 0);
  for (const t of [A, B, C]) Object.assign(t, { age: 7, atWar: [], truce: {}, grain: 60 * t.population, herd: 40 });
  A.capacity = A.population / crowd;
  p.members[A.id].forEach((i, k) => ((p.job[i] = 0), (p.age[i] = 14 + (k % 40)), (p.curiosity[i] = 0.7), (p.caution[i] = 0.2)));
  let day = 0;
  /** Jusqu'à `until`, au plus `n` jours. */
  const days = (n: number, until?: () => boolean) => {
    for (const end = day + n; day < end; ) {
      dailyDaughters(p, sim.world, sim.rng, sim.chronicle, ++day * DAY, day);
      if (until?.()) return true;
    }
    return false;
  };
  const leaves = () => days(40 * 360, () => A.convoys.length > 0);
  return { ...f, days, leaves, now: () => day * DAY, water: waterways(sim.world), W };
}

describe('une ville trop pleine en fonde une autre', () => {
  it('choisit une terre bonne, au sec, et assez loin de tout le monde', () => {
    const { p, sim, A, W, water } = town();
    for (let k = 0; k < 8; k++) {
      const path = siteFor(p, A, sim.world, sim.rng)!, [ex, y] = path.at(-1)!, x = ((ex % W) + W) % W, tile = Math.floor(y) * W + Math.floor(x);
      expect(sim.world.plants[tile]).toBeGreaterThanOrEqual(85);
      expect(water.inSea(x, y)).toBe(false);
      for (const o of p.tribes) expect(dist(o.campX, o.campY, x, y, W)).toBeGreaterThanOrEqual(7);
      // À pied, on ne marche jamais dans la mer.
      for (const [a, b, sea] of path) if (!sea) expect(sim.world.elevation[Math.floor(b) * W + (((Math.floor(a) % W) + W) % W)]).toBeGreaterThanOrEqual(0);
    }
  });

  it('des familles partent, marchent le jour, dorment la nuit, puis fondent une cité libre', () => {
    const { p, A, W, leaves, days, now, water } = town(), before = A.population, grain = A.grain;
    expect(leaves()).toBe(true);
    const c = A.convoys[0], n = c.folk.length, [ex, ey] = c.path.at(-1)!;
    expect(n).toBeGreaterThanOrEqual(24);
    expect(n).toBeLessThan(0.25 * before);
    expect(A.grain).toBeLessThan(grain);
    expect(c.folk.every((i) => inConvoy(A, i) && isApart(A, i))).toBe(true);
    // Le premier matin, ils sont en route ; à minuit, ils ne bougent plus.
    const at = (tick: number) => (convoyHour(p, c.lead, A, W, tick), [p.x[c.lead], p.y[c.lead]]);
    const [x0, y0] = at(now() + 6), [x1, y1] = at(now() + 19);
    expect(dist(x0, y0, x1, y1, W)).toBeGreaterThan(0.3);
    expect(at(now() + 21)).toEqual(at(now() + 23));
    expect(p.reason[c.lead]).toMatch(/dort sous un chariot/);
    // Et personne ne dort dans l'eau.
    for (const [k, [x, y]] of c.beds.entries()) if (!c.path.some((q) => q[2]) && k) expect(water.afloat(((x % W) + W) % W, y, 0.2)).toBe(false);
    // Et l'on arrive.
    const tribes = p.tribes.length;
    expect(days(Math.ceil(daysOf(c.path)) + 3, () => !A.convoys.includes(c))).toBe(true);
    const d = p.tribes[tribes];
    expect(dist(d.campX, d.campY, ex, ey, W)).toBeLessThan(0.01);
    expect(d.population).toBe(n);
    expect(A.population).toBe(before - n);
    expect([d.overlord, d.metropolis, d.chief]).toEqual([-1, A.id, c.lead]);
    expect(d.relations[A.id]).toBeGreaterThan(0.5);
    expect(d.grain).toBeGreaterThan(20 * 0.16 * n);
    expect(d.found).toEqual(A.found);
    // Pas une deuxième tout de suite.
    expect(days(4 * 360, () => A.convoys.some((o) => o.goal === 'fonder'))).toBe(false);
  });

  it('d’autres familles la rejoignent, puis elle est grande', () => {
    const { p, A, leaves, days, now } = town();
    leaves();
    const id = p.tribes.length;
    days(200, () => p.tribes.length > id);
    const d = p.tribes[id], n = d.population;
    expect(days(5 * 360, () => ((d.grain = 9000), A.convoys.some((c) => c.to === d.id)))).toBe(true);
    const c = A.convoys.find((o) => o.to === d.id)!;
    expect(c.goal).toBe('rejoindre');
    days(200, () => !A.convoys.includes(c));
    expect(d.population).toBe(n + c.folk.length);
    expect(packPeople(p, -1, now()).tribes[d.id].young).toBeGreaterThan(5);
    d.population = 500;
    days(31);
    expect(d.cradle).toBe(-1);
  });

  it('personne ne part d’une ville en guerre, affamée, ou qui obéit à une autre', () => {
    for (const make of [(A: Tribe, B: Tribe) => void (A.atWar = [B.id]), (A: Tribe) => void (A.grain = 0), (A: Tribe, B: Tribe) => void (A.overlord = B.id)]) {
      const { A, B, days } = town();
      make(A, B);
      expect(days(10 * 360, () => A.convoys.length > 0)).toBe(false);
    }
  });

  it('on part plus volontiers quand la place manque ou que l’on est en colère', () => {
    const { A } = town(1.4), calm = town(0.5).A;
    expect(pressure(A)).toBeGreaterThan(2 * pressure(calm));
    calm.grudge = 0.6;
    expect(pressure(calm)).toBeGreaterThan(1.5);
  });

  it('si la place a été prise entre-temps, ils s’installent chez ceux qui y sont', () => {
    const { p, A, C, W, leaves, days } = town();
    leaves();
    const c = A.convoys[0], [ex, ey] = c.path.at(-1)!, tribes = p.tribes.length, pop = C.population;
    [C.campX, C.campY] = [((ex % W) + W) % W, ey];
    days(200, () => !A.convoys.includes(c));
    expect(p.tribes.length).toBe(tribes);
    expect(C.population).toBe(pop + c.folk.length);
  });
});

describe('ce que l’on en voit', () => {
  it('des charrettes le jour, un cercle la nuit, un navire en mer', () => {
    const { p, A, leaves, now } = town();
    leaves();
    const by = (h: number) => packPeople(p, -1, now() + h), day = by(12), night = by(23);
    expect(day.convoys).toHaveLength(1);
    expect(convoyPacks(day.convoys, day.tribes, 0).filter((q) => q.what === 'boeuf').length).toBeGreaterThan(1);
    expect(convoyShips(day.convoys, day.tribes, 0, 0)).toEqual([]);
    expect(night.convoys[0].camp).toBe(true);
    expect(convoyPacks(night.convoys, night.tribes, 0).every((q) => q.what === 'charrette')).toBe(true);
    const sea = day.convoys.map((c) => ({ ...c, sea: true }));
    expect(convoyPacks(sea, day.tribes, 0)).toEqual([]);
    expect(convoyShips(sea, day.tribes, 0, 0).length).toBeGreaterThan(0);
    expect(sightsOf(day, 0).some((s) => s.key === `convoi-${A.convoys[0].id}`)).toBe(true);
    expect(convoyLines(day, day.tribes[A.id])[0].text).toMatch(/des siens sont sur la route derrière .+, pour fonder une ville/);
  });

  it('le départ et la fondation sont de grands moments', () => {
    const { p, sim, A, leaves, days } = town();
    const from = sim.chronicle.events.length;
    leaves();
    days(200, () => !A.convoys.length);
    const told = sim.chronicle.events.slice(from).map((e) => momentKind(e.text));
    expect(told.some((k) => k.icon === 'footprints')).toBe(true);
    expect(told.some((k) => k.icon === 'flag' && k.weight === 10)).toBe(true);
    void p;
  });
});

it('une fille plus grande que sa mère se remarque une fois, et l’on peut espérer en avoir une', () => {
  const { p, sim, A, W, leaves, days } = town(), hope = AMBITIONS.fille, aimed = hope.offer(p, A, W, sim.tick)!;
  expect(aimed).toEqual({ to: 1 });
  expect(hope.value(p, A, { of: -1, from: 0, to: 1 }, sim.tick)).toBe(0);
  leaves();
  days(200, () => !A.convoys.length);
  expect(hope.value(p, A, { of: -1, from: 0, to: 1 }, sim.tick)).toBe(1);
  const d = p.tribes.find((o) => o.metropolis === A.id)!, tales = () => sim.chronicle.events.filter((e) => /cité fille|cité mère|en public/.test(e.text) && e.tribe === d.id && /plus grande|fière|grande ville/.test(e.text)).length;
  days(60);
  expect(tales()).toBe(0);
  const love = A.relations[d.id];
  d.population = 3 * A.population;
  days(90);
  expect(tales()).toBe(1);
  expect(momentKind(sim.chronicle.events.at(-1)!.text).weight).toBe(6);
  expect(A.relations[d.id]).toBeLessThan(love);
});

describe('les planètes gardées', () => {
  it('un convoi reprend sa route où il en était', () => {
    const { sim, A, leaves, now } = town();
    leaves();
    const again = loadSim(saveSim(sim)).sim.people;
    expect(again.tribes[A.id].convoys).toEqual(A.convoys);
    expect(packPeople(again, -1, now() + 60).convoys).toEqual(packPeople(sim.people, -1, now() + 60).convoys);
  });

  it('une ancienne planète n’a ni convoi ni jeune cité', () => {
    const { sim, A } = town();
    for (const k of ['convoys', 'daughterAt', 'cradle'] as const) delete (A as Partial<Tribe>)[k];
    const old = loadSim(saveSim(sim)).sim.people.tribes[A.id];
    expect([old.convoys, old.cradle]).toEqual([[], -1]);
    expect(old.daughterAt).toBeLessThan(0);
  });
});

it('par la mer quand il n’y a pas d’autre chemin', () => {
  const { p, sim, A, W } = town(), world = sim.world;
  p.sea = seaOf(world);
  A.ships = 4;
  if (!A.found.includes('sail')) A.found.push('sail', 'boat');
  // Un port, et une côte en face que l'on n'atteint pas à pied.
  const water = waterways(world);
  let found = false;
  for (let y = 4; y < world.height - 4 && !found; y += 2)
    for (let x = 0; x < W && !found; x += 2) {
      const spot = water.campSpot(y * W + x), h = spot ? p.sea!.harbour(spot[0], spot[1]) : -1;
      if (!spot || h < 0) continue;
      [A.campX, A.campY, A.harbour] = [spot[0], spot[1], h];
      for (const s of p.sea!.landings(h, true).slice(0, 4000)) {
        const j = p.sea!.landBeside(s)[0], to = j === undefined ? null : water.campSpot(j);
        if (!to || p.sea!.harbour(to[0], to[1]) < 0) continue;
        const path = wayThere(p, A, world, to[0], to[1]);
        if (!path.some((q) => q[2])) continue;
        found = true;
        expect(dist(path[0][0], path[0][1], A.campX, A.campY, W)).toBeLessThan(0.01);
        expect(dist(path.at(-1)![0], path.at(-1)![1], to[0], to[1], W)).toBeLessThan(0.01);
        for (let k = 1; k < path.length; k++) expect(Math.abs(path[k][0] - path[k - 1][0])).toBeLessThan(W / 2);
        break;
      }
    }
  expect(found).toBe(true);
});
