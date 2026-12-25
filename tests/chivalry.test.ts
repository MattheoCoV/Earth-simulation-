import { describe, expect, it } from 'vitest';
import { Action, FireFirst, leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { Status, statusLine } from '../src/society/bondage';
import { dailyChivalry, joustHour, listsOf } from '../src/society/chivalry';
import { dailyCrown } from '../src/society/crown';
import { remember } from '../src/society/diplomacy';
import { boonDay, dailyEstates } from '../src/society/estates';
import { entrust } from '../src/society/lords';
import { submit } from '../src/society/realm';
import { Job } from '../src/society/trades';
import { Gear, gearOf } from '../src/society/war';
import { raiseWork } from '../src/society/works';

const YEAR = 360 * TICKS_PER_DAY;

function realm() {
  const sim = new Simulation(7), p = sim.people, [K, V] = p.tribes;
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const t of p.tribes) (t.population = 0), (t.chief = t.ruler = -1);
  V.campX = K.campX + 4;
  V.campY = K.campY;
  for (const t of [K, V]) {
    for (let j = 0; j < 90; j++) p.add(t, t.campX, t.campY, 20 + (j % 20), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = t.shelter = 1;
    t.grain = 60 * t.population;
    t.horses = 12;
    t.found = ['horse', 'iron'];
  }
  p.refreshMembers();
  for (const t of [K, V]) {
    t.chief = t.ruler = t.crowned = p.members[t.id][0];
    for (let k = 1; k < 5; k++) p.job[p.members[t.id][k]] = Job.Knight;
  }
  submit(p, V, K, 'conquête', 0);
  entrust(V, leaderOf(p, V));
  K.kingdom = K.lords = true;
  dailyCrown(p, sim.world.width, sim.rng, sim.chronicle, 0, 0);
  sim.climate.temperature.fill(18);
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, K, V, told };
}

describe('serfs', () => {
  it('la peur attache des paysans à la terre, et leurs enfants avec eux', () => {
    const { sim, p, V, told } = realm();
    const month = (tick: number) => dailyEstates(p, sim.rng, sim.chronicle, tick, 30 - ((V.id * 29) % 30));
    month(1);
    expect(V.serfs).toBe(0);
    V.keep = 1;
    V.attackedAt = 0;
    const slave = p.members[V.id][40];
    p.status[slave] = Status.Captive;
    for (let k = 0; k < 120; k++) month(k);
    expect(V.serfs).toBeGreaterThan(10);
    expect(V.serfs).toBeLessThan(75);
    expect(p.status[slave]).toBe(Status.Free);
    expect(p.serf[slave]).toBe(1);
    expect(told('posé') || told('pose ses mains')).toBe(true);
    expect(statusLine(p, slave, 9)).toContain('à la terre du seigneur');
    expect([0, 1, 2, 3, 4, 5].filter((d) => boonDay(p, slave, d))).toHaveLength(2);
    expect(packPeople(p).tribes[V.id].estates.serfs).toBe(V.serfs);
    // Une charte, et il n'y en a plus.
    V.chartered = true;
    month(5);
    expect(V.serfs).toBe(0);
  });
});

describe('tournois et duels', () => {
  it('on clôt un pré, on joute six jours, et chacun rentre chez soi', () => {
    const { sim, p, K, V, told } = realm();
    const month = (t: Tribe, tick: number) => dailyChivalry(p, sim.world, sim.climate, sim.rng, sim.chronicle, tick, 30 - ((t.id * 31) % 30));
    const at = 4 * YEAR;
    for (let k = 0; k < 100 && K.opus < 0; k++) month(K, at);
    for (let k = 0; k < 400; k++) raiseWork(p, K, sim.chronicle, at);
    const m = listsOf(p, K)!;
    expect(m).toBeTruthy();
    for (let k = 0; k < 100 && !K.joust; k++) month(K, at);
    expect(K.joust).toBe(6);
    expect(new Set(K.jousters.map((i) => p.tribe[i])).size).toBe(2);
    let gallop = 0;
    for (let h = 0; h < 48; h++) {
      const x = K.jousters.map((i) => p.x[i]);
      for (const i of K.jousters) joustHour(p, i, sim.world, at + h);
      gallop = Math.max(gallop, ...K.jousters.map((i, k) => Math.abs(p.x[i] - x[k])));
      for (const i of K.jousters) expect(Math.hypot(p.x[i] - m.x, p.y[i] - m.y)).toBeLessThan(0.5);
      if (K.jousters.some((i) => p.action[i] === Action.Work)) expect(gearOf(p, at + h).get(K.jousters[0])! & Gear.Mounted).toBeTruthy();
    }
    expect(gallop).toBeGreaterThan(0.3);
    const copy = loadSim(saveSim(sim), true).sim.people;
    expect(copy.tribes[K.id].jousters).toEqual(K.jousters);
    for (let d = 0; d < 6; d++) month(K, at + d);
    expect(K.joust).toBe(0);
    expect(p.joust.some((x) => x)).toBe(false);
    expect(told('gagne le tournoi')).toBe(true);
    const away = p.members[V.id].filter((i) => p.alive[i] && Math.hypot(p.x[i] - V.campX, p.y[i] - V.campY) > 1);
    expect(away).toHaveLength(0);
  });

  it('deux seigneurs fâchés envoient chacun un champion', () => {
    const { sim, p, K, V, told } = realm();
    for (const [a, b] of [[K, V], [V, K]]) (a.relations[b.id] = -0.5), remember(a, b, 'vol', -0.6, 'ils volent', 0);
    for (let k = 0; k < 300 && !told('meilleur chevalier'); k++) for (const t of [K, V]) dailyChivalry(p, sim.world, sim.climate, sim.rng, sim.chronicle, k, 30 - ((t.id * 31) % 30));
    expect(told('meilleur chevalier')).toBe(true);
    expect(K.relations[V.id]).toBeGreaterThan(-0.1);
  });
});
