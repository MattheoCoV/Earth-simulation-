import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { Status } from '../src/society/bondage';
import { FAIR_DAYS, apprenticeWords, dailyCharter, guildFull, hasGuild, masterOf } from '../src/society/charter';
import { dailyCrown } from '../src/society/crown';
import { entrust } from '../src/society/lords';
import { freedArms, grinding } from '../src/society/mills';
import { isGrand } from '../src/society/monuments';
import { submit } from '../src/society/realm';
import { Job } from '../src/society/trades';
import { beginWork, dailyWorks, hasWork, raiseWork, workWaits } from '../src/society/works';
import { building } from '../src/render/buildings';
import { WORK_FORMS, dressOf } from '../src/society/monuments';

const YEAR = 360 * TICKS_PER_DAY;

/** Un roi, et la ville marchande d'un de ses vassaux. */
function town() {
  const sim = new Simulation(7), p = sim.people, [K, V] = p.tribes;
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const t of p.tribes) (t.population = 0), (t.chief = t.ruler = -1);
  V.campX = K.campX + 4;
  V.campY = K.campY;
  for (const t of [K, V]) {
    for (let j = 0; j < 120; j++) p.add(t, t.campX, t.campY, j < 20 ? 13 : 20 + (j % 20), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = t.shelter = 1;
    t.grain = 40 * t.population;
    t.found = ['horse', 'iron', 'writing', 'seal', 'windmill'];
    t.market = 0.6;
    t.city = `Ville${t.id}`;
  }
  p.refreshMembers();
  for (const t of [K, V]) {
    const m = p.members[t.id].filter((i) => p.age[i] >= 20);
    t.chief = t.ruler = t.crowned = m[0];
    for (let k = 1; k <= 12; k++) p.job[m[k]] = [Job.Potter, Job.Smith, Job.Weaver, Job.Merchant][k % 4];
  }
  submit(p, V, K, 'conquête', 0);
  entrust(V, leaderOf(p, V));
  K.kingdom = K.lords = true;
  dailyCrown(p, sim.world.width, sim.rng, sim.chronicle, 0, 0);
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  const month = (t: Tribe, tick: number, day = 30 - ((t.id * 17) % 30)) => dailyCharter(p, sim.world, sim.rng, sim.chronicle, tick, day);
  return { sim, p, K, V, told, month };
}

describe('villes à charte', () => {
  it('une ville riche achète sa charte, choisit son conseil et paie moins', () => {
    const { p, K, V, told, month } = town();
    V.silver = 500;
    K.silver = 0;
    const tribute = V.tribute;
    for (let k = 0; k < 200 && !V.chartered; k++) month(V, k);
    expect(V.chartered).toBe(true);
    expect(told('la première charte')).toBe(true);
    expect(V.rule).toBe('conseil');
    expect(V.bond).toBe('serment');
    expect(V.overlord).toBe(K.id);
    expect(V.tribute).toBeCloseTo(tribute / 2);
    expect(K.silver).toBeGreaterThan(0);
    expect(packPeople(p).tribes[V.id].town.chartered).toBe(true);
  });

  it('pas de seigneur, pas de charte : une cité libre est à elle-même', () => {
    const { p, V, month } = town();
    V.overlord = -1;
    V.bond = '';
    V.rank = '';
    V.silver = 500;
    for (let k = 0; k < 200; k++) month(V, k);
    expect(V.chartered).toBe(false);
    expect(p.tribes.some((t) => t.chartered && t.id === V.id)).toBe(false);
  });

  it('les métiers fondent des guildes, prennent des apprentis et ferment la porte', () => {
    const { p, V, month, told } = town();
    V.chartered = true;
    for (let k = 0; k < 300; k++) month(V, k);
    expect(V.guilds.length).toBe(4);
    expect(told('la première guilde')).toBe(true);
    const kids = p.members[V.id].filter((i) => masterOf(p, i) >= 0);
    expect(kids.length).toBeGreaterThan(0);
    expect(apprenticeWords(p, kids[0])).toMatch(/^apprentie? chez /);
    expect(guildFull(p, V, Job.Potter)).toBe(true);
    expect(hasGuild(V, Job.Guard)).toBe(false);
  });

  it('l’air de la ville rend libre', () => {
    const { p, K, V, month, told } = town();
    V.chartered = true;
    const slave = p.members[K.id][60];
    p.status[slave] = Status.Captive;
    p.origin[slave] = V.id;
    K.captives = 1;
    for (let k = 0; k < 60 && p.tribe[slave] === K.id; k++) month(V, k);
    expect(p.tribe[slave]).toBe(V.id);
    expect(p.status[slave]).toBe(Status.Free);
    expect(told('l’air de la ville rend libre')).toBe(true);
  });

  it('un vainqueur sans parole déchire la charte', () => {
    const { p, K, V, month, told } = town();
    V.chartered = true;
    V.charterAt = -5;
    V.bond = 'conquête';
    V.bondSince = 0;
    p.generosity[leaderOf(p, K)] = 0.1;
    for (let k = 1; k < 300 && V.chartered; k++) month(V, k);
    expect(V.chartered).toBe(false);
    expect(told('la déchire')).toBe(true);
  });

  it('une foire réunit les marchands une fois l’an, puis on signe des lettres', () => {
    const { p, K, V, sim, told } = town();
    const others = [K, ...p.tribes.slice(2)];

    for (const t of others) {
      if (t !== K) t.campY = K.campY + t.id * 0.5;
      (t.population ||= 60), (t.fireFirsts |= FireFirst.Village);
      V.id < t.id ? (V.roads[t.id] = 0.8) : (t.roads[V.id] = 0.8);
    }
    let days = 0;
    for (let day = 0; day < 360 * 2; day++) {
      dailyCharter(p, sim.world, sim.rng, sim.chronicle, day * TICKS_PER_DAY, day);
      if (V.fair) days++;
    }
    expect(V.fairs).toBeGreaterThan(0);
    expect(V.fairs).toBeLessThan(3);
    expect(days).toBeLessThan(FAIR_DAYS * 2 + 1);
    expect(told('la première foire')).toBe(true);
  });
});

describe('grands ouvrages', () => {
  it('le vent moud le grain là où l’on sait en faire tourner un moulin', () => {
    const { sim, p, V, told } = town();
    const before = freedArms(V);
    for (let k = 0; k < 100 && V.opus < 0; k++) dailyWorks(p, sim.world, sim.rng, sim.chronicle, k, 30 - ((V.id * 11) % 30));
    expect(workWaits(p, V)).toBe(true);
    for (let k = 0; k < 1600; k++) raiseWork(p, V, sim.chronicle, YEAR);
    expect(V.windmills).toBe(1);
    expect(grinding(V)).toBe('vent');
    expect(freedArms(V)).toBeGreaterThan(before);
    expect(told('fait moudre son grain par le vent')).toBe(true);
    expect(p.monuments.filter(isGrand)).toHaveLength(0);
  });

  it('une ville libre bâtit son beffroi, un ouvrage à la fois', () => {
    const { sim, p, V } = town();
    expect(beginWork(p, sim.world, V, 'beffroi', (w) => w, 'fini', sim.chronicle, 0)).not.toBeNull();
    expect(beginWork(p, sim.world, V, 'vent', (w) => w, '', sim.chronicle, 0)).toBeNull();
    for (let k = 0; k < 9100; k++) raiseWork(p, V, sim.chronicle, YEAR);
    expect(hasWork(p, V, 'beffroi')).toBe(true);
  });

  it('chaque forme se dessine et tient dans son image', () => {
    for (const f of WORK_FORMS) {
      const v = building(dressOf(f, { tradition: 'longue', motif: 0, pigment: 0, from: -1 }).tradition, f).flatMap((x) => x.v);
      expect(v.length, f).toBeGreaterThan(30);
      expect(Math.max(...v.map((q) => Math.abs(q[0]))), f).toBeLessThan(1.2);
      expect(Math.max(...v.map((q) => q[1])), f).toBeLessThan(1.72);
    }
  });
});
