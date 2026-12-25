import { describe, expect, it } from 'vitest';
import { packPeople } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { knownFrame, seenBy } from '../src/render/chart';
import { rigOf } from '../src/render/ships';
import { barked, bringScourge, cropBoon, dailyExchange, flood, landAt, sameWorld } from '../src/society/exchange';
import { volley, noKit, shooters } from '../src/society/arms';
import { dailyPatrons } from '../src/society/patrons';
import { dailyReform, halves, sundered } from '../src/society/reform';
import { Job } from '../src/society/trades';
import { CHART, atlasOf, atlases, dailyVoyages, isAboard } from '../src/society/voyages';
import { seaOf } from '../src/world/sea';
import { waterways } from '../src/world/waterways';

/** Une ville au bord de l'eau, avec des caravelles, des vivres et de quoi payer ; et une autre plus loin. */
function port(seed = 5) {
  const sim = new Simulation(seed, 256, 128), p = sim.people, { world } = sim, W = world.width;
  const sea = (p.sea = seaOf(world)), water = waterways(world);
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= 2) p.alive[i] = 0;
  while (p.tribes.length > 2) p.tribes.pop();
  const [A, B] = p.tribes;
  let home: [number, number] | null = null;
  for (let i = W * 40; i < W * 90 && !home; i++) {
    const s = world.elevation[i] >= 0 && world.plants[i] > 80 ? water.campSpot(i) : null, h = s ? sea.harbour(s[0], s[1]) : -1;
    if (s && h >= 0 && sea.ocean(h).cost.filter((c) => c < 200).length > 3000) (home = s), (A.harbour = h);
  }
  if (!home) throw new Error('pas de port');
  [A.campX, A.campY] = home;
  while (A.population < 220) p.add(A, home[0], home[1], 20 + (A.population % 20), A.population % 2, `Nou${A.population}`, sim.rng);
  A.found.push('caravel', 'compass', 'perspective', 'press', 'spyglass', 'boat', 'sail');
  Object.assign(A, { port: 1, ships: 6, silver: 2000, grain: 1e5, capacity: 400, city: 'Port', school: 1 });
  A.fireFirsts |= 0xffff;
  const kin = p.members;
  p.refreshMembers();
  void kin;
  for (const i of p.members[A.id]) (p.x[i] = home[0]), (p.y[i] = home[1]), (p.health[i] = 1);
  for (const i of p.members[A.id].slice(0, 12)) p.job[i] = Job.Sailor;
  const bury = () => {
    for (const i of p.lostFar) if (p.alive[i]) (p.alive[i] = 0), p.tribes[p.tribe[i]].population--;
    p.lostFar.clear();
  };
  const told = (s: string | RegExp) => sim.chronicle.events.some((e) => (typeof s === 'string' ? e.text.includes(s) : s.test(e.text)));
  return { sim, p, world, A, B, bury, told };
}

describe('les grandes découvertes', () => {
  it('des caravelles partent, voient ce que personne n’avait dessiné, et rien ne se perd en route', () => {
    const { sim, p, world, A, bury, told } = port();
    const before = atlasOf(p, world, A).reduce((a, b) => a + b, 0), ships = A.ships;
    let day = 0, sawAboard = false;
    for (; day < 360 * 14 && A.voyaged + A.voyagesLost < 1; day++) {
      dailyVoyages(p, world, sim.rng, sim.chronicle, day * TICKS_PER_DAY, day);
      for (const e of A.expeditions) {
        for (const i of e.crew) sawAboard = isAboard(A, i);
        // En route, on est toujours sur l'eau.
        const [x, y] = e.path[Math.min(e.path.length - 1, 1)];
        expect(p.sea!.isSea(Math.floor(y) * world.width + (((Math.floor(x) % world.width) + world.width) % world.width))).toBe(true);
      }
      bury();
    }
    expect(sawAboard).toBe(true);
    expect(told(/caravelles|navires quittent/)).toBe(true);
    expect(A.expeditions.length).toBe(0);
    expect(A.ships).toBeLessThanOrEqual(ships);
    if (A.voyaged) expect(A.atlas!.reduce((a, b) => a + b, 0)).toBeGreaterThan(before);
  });

  it('une expédition en pleine mer se garde et se reprend', () => {
    const { sim, p, world, A } = port();
    for (let day = 0; day < 360 * 14 && !A.expeditions.length; day++) dailyVoyages(p, world, sim.rng, sim.chronicle, day * TICKS_PER_DAY, day);
    expect(A.expeditions.length).toBe(1);
    const back = loadSim(saveSim(sim, null as never)).sim.people.tribes[A.id];
    expect(back.expeditions[0].crew).toEqual(A.expeditions[0].crew);
    expect(back.expeditions[0].path).toEqual(A.expeditions[0].path);
    expect(back.atlas).toEqual(A.atlas);
    const view = packPeople(sim.people, -1, sim.tick);
    expect(view.tribes[A.id].sea.caravel).toBe(true);
  });

  it('la carte du monde connu cadre ce que l’on a vu', () => {
    const { p, world, A } = port();
    atlasOf(p, world, A);
    const list = atlases(p), seen = seenBy(list, A.id)!;
    expect(seen.reduce((a, b) => a + b, 0)).toBeGreaterThan(20);
    const f = knownFrame(list, A.id, world.width)!;
    expect(f.w).toBeLessThan(world.width);
    expect(f.w).toBeGreaterThan(CHART);
  });

  it('un mal inconnu ne frappe que ceux qui vivaient à part, puis s’arrête', () => {
    const { sim, p, A, B, bury } = port();
    A.relations = {};
    B.relations = {};
    expect(sameWorld(p, A, B)).toBe(false);
    A.relations[B.id] = B.relations[A.id] = 0.1;
    expect(sameWorld(p, A, B)).toBe(true);
    const mine = A.population;
    B.age = 3;
    while (B.population < 80) p.add(B, B.campX, B.campY, 25, B.population % 2, 'Bo', sim.rng);
    p.refreshMembers();
    bringScourge(B, 24);
    for (let day = 1; day < 360 * 12; day++) dailyExchange(p, sim.world, sim.rng, sim.chronicle, day * TICKS_PER_DAY, day), bury(), p.refreshMembers();
    expect(A.population).toBe(mine);
    expect(B.scourge).toBe(0);
    expect(B.population).toBeLessThan(70);
    expect(B.population).toBeGreaterThan(20);
  });

  it('la patate nourrit, l’écorce soigne, et trop d’argent fait monter les prix', () => {
    const { sim, p, world, A } = port();
    expect(barked(A)).toBe(1);
    A.crops = { patate: 0, ecorce: 0 };
    for (let day = 0; day < 360 * 12; day++) dailyExchange(p, world, sim.rng, sim.chronicle, day * TICKS_PER_DAY, day);
    expect(cropBoon(A)).toBeGreaterThan(cropBoon(p.tribes[1]));
    expect(barked(A)).toBeLessThan(1);
    flood(A, 3000);
    expect(A.dear).toBeGreaterThan(0.3);
    expect(landAt(world, A.campX, A.campY)).toBeGreaterThanOrEqual(0);
  });

  it('un galion ne sort que d’un port qui en a', () => {
    const { sim, p, A } = port();
    const view = () => packPeople(p, -1, sim.tick).tribes[A.id];
    expect(rigOf(view(), 0)).toBe('caravelle');
    A.found.push('gunport');
    expect(rigOf(view(), 0)).toBe('galion');
    A.found = A.found.filter((f) => f !== 'gunport' && f !== 'caravel');
    expect(rigOf(view(), 0)).toBeUndefined();
  });
});

describe('les armes à feu', () => {
  it('tirer rang après rang vaut mieux que tous à la fois, et un mousquet perce ce qu’une arbalète raie', () => {
    const arq = { ...noKit(), arquebuses: 20 }, mus = { ...noKit(), muskets: 20 }, bolts = { ...noKit(), crossbows: 20 }, shields = { ...noKit(), shields: 40 };
    expect(shooters(arq)).toBe(20);
    expect(volley(arq, noKit(), 40, true)).toBeGreaterThan(volley(arq, noKit(), 40, false));
    const kept = (k: typeof arq) => volley(k, shields, 40) / volley(k, noKit(), 40);
    expect(kept(mus)).toBeGreaterThanOrEqual(kept(bolts));
  });
});

describe('les arts et les idées', () => {
  it('un mécène, un peintre, puis une œuvre signée, et deux œuvres d’une ville n’ont jamais le même nom', () => {
    const { sim, p, A, told } = port();
    for (const i of p.members[A.id].slice(20, 24)) (p.job[i] = Job.Merchant), (p.age[i] = 35), (p.generosity[i] = 0.9);
    for (const i of p.members[A.id].slice(30, 40)) (p.age[i] = 15), (p.curiosity[i] = 0.9);
    for (let day = 0; day < 360 * 25; day++) (A.silver = 2000), dailyPatrons(p, sim.rng, sim.chronicle, day * TICKS_PER_DAY, day);
    expect(told('premier mécène') || told('cherche un peintre')).toBe(true);
    expect(A.masterpieces.length).toBeGreaterThan(2);
    const names = A.masterpieces.map((m) => m.title);
    expect(new Set(names).size).toBe(names.length);
    expect(told('n° ')).toBe(false);
  });

  it('une foi coupée en deux : on se bat, puis on s’entend ou l’on s’exile, et la ville n’est plus à moitié', () => {
    const { sim, p, A, bury } = port();
    const old = { id: 0, form: 'parole' as const, name: 'Ana', spirit: '' as const, from: A.id, shrine: -1, born: 0, truce: false, wide: true };
    p.faiths = [old, { ...old, id: 1, name: 'Bo', branch: 0, born: 1 }];
    A.flock = { 0: 0.55, 1: 0.45 };
    expect(sundered(p, 0, 1)).toBe(true);
    expect(halves(p, A)!.map((f) => f.id)).toEqual([0, 1]);
    for (let day = 1; day < 360 * 30 && !A.edict && !A.exiles; day++) dailyReform(p, sim.rng, sim.chronicle, day * TICKS_PER_DAY, day), bury(), p.refreshMembers();
    expect(A.strifeAt).toBeGreaterThan(0);
    if (A.edict) expect(halves(p, A)).not.toBeNull();
    else expect(A.flock[1]).toBeLessThan(0.3);
  });
});
