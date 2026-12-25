import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { banish, cloisterHour, cloisterOf, dailyCloister, holyTruce, monkPlaces, takeRelic } from '../src/society/cloister';
import { dailyCrown } from '../src/society/crown';
import { startWar } from '../src/society/diplomacy';
import { entrust } from '../src/society/lords';
import { submit } from '../src/society/realm';
import { Job } from '../src/society/trades';
import { beginWork, raiseWork, workWaits } from '../src/society/works';
import { caravans } from '../src/render/market';
import { waterways } from '../src/world/waterways';

const YEAR = 360 * TICKS_PER_DAY;

/** Un roi et son vassal, de même foi. */
function land() {
  const sim = new Simulation(7), p = sim.people, [K, V] = p.tribes;
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const t of p.tribes) (t.population = 0), (t.chief = t.ruler = -1);
  V.campX = K.campX + 4;
  V.campY = K.campY;
  p.faiths.push({ id: 0, form: 'parole', name: 'Isha', spirit: '', from: K.id, shrine: -1, born: 0, truce: false, wide: false });
  for (const t of [K, V]) {
    for (let j = 0; j < 150; j++) p.add(t, t.campX, t.campY, 20 + (j % 25), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = t.shelter = 1;
    t.grain = 60 * t.population;
    t.found = ['horse', 'iron', 'writing'];
    t.city = `Ville${t.id}`;
    t.flock[0] = 0.8;
  }
  p.refreshMembers();
  for (const t of [K, V]) {
    t.chief = t.ruler = t.crowned = p.members[t.id][0];
    p.job[p.members[t.id][5]] = p.job[p.members[t.id][6]] = Job.Priest;
  }
  submit(p, V, K, 'conquête', 0);
  entrust(V, leaderOf(p, V));
  K.kingdom = K.lords = true;
  dailyCrown(p, sim.world.width, sim.rng, sim.chronicle, 0, 0);
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  const month = (t: Tribe, tick: number) => dailyCloister(p, sim.world, sim.rng, sim.chronicle, tick, 30 - ((t.id * 23) % 30));
  const build = (t: Tribe, kind: 'monastere' | 'sanctuaire') => {
    const m = beginWork(p, sim.world, t, kind, (w) => w, '', sim.chronicle, 0)!;
    m.built = 1 - 1e-6;
    for (let k = 0; k < 20 && m.built < 1; k++) raiseWork(p, t, sim.chronicle, 12 * YEAR);
    return m;
  };
  return { sim, p, K, V, told, month, build };
}

describe('la foi au Moyen Âge', () => {
  it('un seigneur donne une terre, et des moines y vivent', () => {
    const { sim, p, V, told, month } = land();
    for (let k = 0; k < 600 && !p.monuments.some((m) => m.tribe === V.id && m.kind === 'monastere'); k++) month(V, k);
    const m = p.monuments.find((o) => o.tribe === V.id && o.kind === 'monastere')!;
    expect(m).toBeTruthy();
    expect(told('premier monastère')).toBe(true);
    expect(workWaits(p, V)).toBe(true);
    expect(monkPlaces(p, V)).toBe(0);
    for (let k = 0; k < 14100; k++) raiseWork(p, V, sim.chronicle, YEAR);
    expect(cloisterOf(p, V)).toBe(m);
    expect(monkPlaces(p, V)).toBeGreaterThan(2);
    const i = p.members[V.id][9];
    p.job[i] = Job.Monk;
    for (let k = 0; k < 12; k++) cloisterHour(p, i, V, sim.world.width, k);
    expect(Math.hypot(p.x[i] - m.x, p.y[i] - m.y)).toBeLessThan(0.3);
    expect(packPeople(p).tribes[V.id].cloister.monks).toBe(1);
  });

  it('les moines nourrissent les affamés', () => {
    const { p, V, month, build, told } = land();
    build(V, 'monastere');
    for (let k = 0; k < 12; k++) month(V, k);
    expect(V.alms).toBeGreaterThan(0);
    V.grain = 0;
    for (const i of p.members[V.id]) p.hunger[i] = 0.8;
    const before = V.store;
    month(V, 5 * YEAR);
    expect(V.store).toBeGreaterThan(before);
    expect(told('remplissent les bols')).toBe(true);
  });

  it('un grand sanctuaire garde une relique, attire des pèlerins, et se fait voler', () => {
    const { sim, p, K, V, month, build, told } = land();
    build(K, 'sanctuaire');
    expect(p.faiths[0].shrine).toBe(K.id);
    month(K, 1);
    expect(K.relic).toContain('Isha');
    if (K.id < V.id) K.roads[V.id] = 0.6;
    else V.roads[K.id] = 0.6;
    const v = packPeople(p);
    expect(v.tribes[K.id].cloister.pilgrims).toEqual([V.id]);
    let seen = 0;
    for (let h = 0; h < 600; h += 10) seen += caravans(v.tribes, sim.world.width, h, waterways(sim.world)).filter((q) => q.what === 'pelerin').length;
    expect(seen).toBeGreaterThan(0);
    takeRelic(p, K, V, sim.chronicle, 5);
    expect(K.relic).toBe('');
    expect(V.relic).toContain('Isha');
    expect(told('mise à l’abri')).toBe(true);
  });

  it('la paix de Dieu laisse l’été pour se battre, et qui la viole est exclu jusqu’au pardon', () => {
    const { sim, p, K, V, month, build, told } = land();
    build(K, 'sanctuaire');
    build(K, 'monastere');
    build(V, 'monastere');
    V.overlord = -1;
    V.bond = '';
    const X = p.tribes[2];
    X.population = 40;
    X.fireFirsts |= FireFirst.Village;
    X.flock[0] = 0.8;
    p.monuments.push({ ...p.monuments[0], tribe: X.id });
    startWar(K, V, 0);
    for (let day = 0; day < 6000 && !p.faiths[0].peace; day += 30) dailyCloister(p, sim.world, sim.rng, sim.chronicle, day * 24 + 1, day);
    expect(told('crie « Paix ! »')).toBe(true);
    expect(holyTruce(p, K, V, 10, false)).toBe(true);
    expect(holyTruce(p, K, V, 190, false)).toBe(false);
    V.overlord = K.id;
    V.strain = 0;
    p.faiths[0].shrine = X.id;
    banish(p, K, 'attaque un frère', sim.chronicle, 7000 * 24, 1, sim.rng);
    expect(K.outcast).toBeGreaterThan(0);
    expect(V.strain).toBeGreaterThan(0.3);
    for (let k = 0; k < 400 && K.outcast >= 0; k++) month(K, 7000 * 24 + 2 * YEAR + k);
    expect(K.outcast).toBe(-1);
    expect(told('pieds nus')).toBe(true);
  });

  it('se sauvegarde et se recharge', () => {
    const { sim, K } = land();
    K.relic = 'un doigt';
    K.university = true;
    const t = loadSim(saveSim(sim), true).sim.people.tribes[K.id];
    expect(t.relic).toBe('un doigt');
    expect(t.university).toBe(true);
  });
});
