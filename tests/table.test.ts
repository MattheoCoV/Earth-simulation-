import { describe, expect, it } from 'vitest';
import { FireFirst, packPeople } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { type Plot, dailyIntrigue } from '../src/society/intrigue';
import { apartHour, dailyRoamers } from '../src/society/roamers';
import { dailyTable, drinks } from '../src/society/table';

/** Quatre villes reliées par la terre. */
function towns(n = 140) {
  const sim = new Simulation(7), p = sim.people, T = p.tribes.slice(0, 4), A = T[0];
  sim.world.elevation.fill(200);
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const t of p.tribes) (t.population = 0), (t.chief = t.ruler = -1);
  T.forEach((t, k) => {
    t.campX = A.campX + 3 * (k % 2);
    t.campY = A.campY + 3 * (k >> 1);
    for (let j = 0; j < n; j++) p.add(t, t.campX, t.campY, 18 + (j % 25), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = t.shelter = t.market = 1;
    t.grain = 60 * t.population;
    t.found = ['iron', 'writing', 'seal'];
    t.city = `Ville${k}`;
    t.silver = 5 * t.population;
    t.rule = 'chef';
  });
  p.refreshMembers();
  for (const a of T) {
    a.chief = a.ruler = p.members[a.id][20];
    for (const b of T) if (a.id < b.id) (a.roads[b.id] = 0.8), (a.relations[b.id] = b.relations[a.id] = 0);
  }
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  /** Des journées où seuls marchent ceux qui sont sur les routes. */
  const live = (days: number, until: () => boolean) => {
    for (let d = 1; d < days && !until(); d++) {
      for (const t of T) for (const r of t.roamers) for (let h = 0; h < 24; h++) apartHour(p, r.who, t, sim.world.width, d * 24 + h, 1);
      dailyRoamers(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
      dailyIntrigue(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
    }
  };
  return { sim, p, T, told, live };
}

describe('ce qui se dit à voix basse', () => {
  it('un ambassadeur fait le chemin, et change ce que l’on pense de l’autre', () => {
    const { p, T, told, live } = towns(), t = T[0];
    for (const o of T) p.generosity[o.chief] = p.sociability[o.chief] = 1;
    live(12000, () => told('fait asseoir P0') || told('compte les insultes') || t.embassies > 1);
    expect(t.embassies).toBeGreaterThan(0);
    live(400, () => !t.roamers.length);
    expect(packPeople(p).tribes[t.id].intrigue.embassies).toBeGreaterThan(0);
  });

  it('un espion revient avec un secret, ou ne revient pas', () => {
    const { p, T, told, live } = towns(), t = T[0];
    for (const o of T.slice(1)) o.found.push('glasses');
    p.generosity[t.chief] = 0;
    t.envoyAt = 1e9;
    live(30000, () => t.secrets > 0 || told('aiguilles de') || told('ouvrir le sac'));
    expect(told('marchand')).toBe(true);
    if (t.secrets) expect(p.members[t.id].some((i) => p.know.glasses[i] > 0.5)).toBe(true);
    else expect(told('ouvrir le sac')).toBe(true);
  });

  const plotted = (taster: boolean) => {
    const s = towns(), t = s.T[0], [head, a, b, c, d] = [30, 31, 32, 33, 34].map((k) => s.p.members[t.id][k]), L = t.chief;
    for (const i of [head, a, b, c]) (s.p.caution[i] = 1), (s.p.sociability[i] = 0);
    for (const i of s.p.members[t.id]) if (![head, a, b, c].includes(i)) s.p.generosity[i] = 1;
    if (taster) t.taster = d;
    t.plot = { head, against: L, friends: [a, b, c], since: 0 } satisfies Plot;
    s.live(1500, () => !t.plot);
    return { ...s, t, head, L, d };
  };
  it('un complot tue le prince, et celui qui l’a voulu passe devant', () => {
    const { p, t, head, L, told } = plotted(false);
    expect(told('arête de poisson')).toBe(true);
    expect(p.health[L]).toBe(0);
    expect(p.prestige[head]).toBe(Math.max(...p.members[t.id].filter((i) => i !== L).map((i) => p.prestige[i])));
  });
  it('le goûteur meurt à la place du prince', () => {
    const { p, t, head, L, d } = plotted(true);
    expect(p.health[d]).toBe(0);
    expect(p.health[head]).toBe(0);
    expect(p.health[L]).toBeGreaterThan(0);
    expect(t.taster).toBeGreaterThanOrEqual(0);
    expect(t.taster).not.toBe(d);
  });
});

describe('la table', () => {
  it('la vigne pousse en des années, et la taverne se remplit le soir', () => {
    const { sim, p, T } = towns(), t = T[0];
    t.localGoods = ['vin'];
    t.found.push('brew');
    let d = 1, picked = false;
    for (; d < 360 * 6; d++) dailyTable(p, sim.world, sim.rng, sim.chronicle, d * 24, d), (picked ||= t.picking);
    expect(t.vines).toBeGreaterThanOrEqual(1);
    expect(picked).toBe(true);
    expect(t.goods.vin!.have).toBeGreaterThan(1);
    const who = p.members[t.id][3];
    expect([0, 1, 2, 3, 4].some((k) => drinks(p, t, who, k, 20))).toBe(false);
    p.monuments.push({ kind: 'taverne', form: 'taverne', tribe: t.id, x: t.campX + 1, y: t.campY, built: 1, began: 0, done: 1, name: 'la taverne', who: -1, culture: t.culture, wonder: false, closed: false, ruin: false });
    expect([0, 1, 2, 3, 4].filter((k) => drinks(p, t, who, k, 20)).length).toBe(1);
  });

  it('un port garde du poisson, et l’ouvre quand le grain manque', () => {
    const { sim, p, T, told } = towns(), t = T[0];
    t.found.push('fish');
    sim.world.coastDistance.fill(1);
    let d = 1;
    for (; d < 400; d++) dailyTable(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
    const kept = t.fishStock;
    expect(kept).toBeGreaterThan(20);
    t.grain = t.store = 0;
    for (const i of p.members[t.id]) p.hunger[i] = 0.8;
    dailyTable(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
    expect(t.fishStock).toBeLessThan(kept);
    expect(t.store).toBeGreaterThan(5);
    expect(told('tonneaux de poisson')).toBe(true);
  });

  it('un roi fait compter ses terres une fois, et la planète gardée s’en souvient', () => {
    const { sim, p, T } = towns(), [K, V] = T;
    K.rank = 'royaume';
    V.overlord = K.id;
    V.bond = 'fief';
    let d = 1;
    for (; d < 9000 && !K.survey; d++) dailyTable(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
    expect(K.survey!.lands).toBe(2);
    expect(K.survey!.souls).toBe(280);
    K.plot = { head: p.members[K.id][30], against: K.chief, friends: [], since: 5 };
    const back = loadSim(saveSim(sim, { chronicle: [[], []], history: { samples: [], marks: [] }, camera: null, told: {}, speed: 1, paused: true } as never), true).sim;
    expect(back.people.tribes[K.id].survey).toEqual(K.survey);
    expect(back.people.tribes[K.id].plot).toEqual(K.plot);
  });
});
