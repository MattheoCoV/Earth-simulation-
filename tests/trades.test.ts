import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { cohesion } from '../src/society/cohesion';
import { Job, abandonTrades, countJob, dailyTrades, digWell, grainFor, grainLoss, jobSlots, performRaise, performWork } from '../src/society/trades';

/** Un village de n personnes qui sait bâtir, faire des pots et polir la pierre. */
function village(n: number, grainEach: number) {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people, t = p.tribes[0];
  while (t.population < n) p.add(t, t.campX, t.campY, 25, sim.rng.int(2), 'Nou', sim.rng);
  p.refreshMembers();
  const m = p.members[t.id];
  for (const i of m) p.kBuild[i] = p.know.pottery[i] = p.know.polish[i] = 0.8;
  t.found.push('pottery', 'polish');
  t.fireFirsts |= FireFirst.Village;
  t.capacity = 1000;
  t.grain = grainEach * n;
  t.chief = m.find((i) => p.age[i] === 25)!;
  p.prestige[t.chief] = 3;
  const days = (count: number, from = 0) => {
    for (let d = from; d < from + count; d++) dailyTrades(p, sim.rng, sim.chronicle, d * 24, d);
  };
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, t, m, days, told };
}

describe('greniers et métiers', () => {
  it('sans surplus, personne ne vit d’un métier ; avec un surplus, si', () => {
    const poor = village(60, 3);
    poor.days(200);
    expect(poor.m.some((i) => poor.p.job[i])).toBe(false);
    const rich = village(60, 30);
    rich.days(200);
    expect(countJob(rich.p, rich.t, Job.Keeper)).toBe(1);
    expect(countJob(rich.p, rich.t, Job.Potter)).toBeGreaterThan(0);
    expect(rich.m.filter((i) => rich.p.job[i]).length).toBeLessThanOrEqual(jobSlots(rich.t));
    expect(rich.told('premier')).toBe(true);
  });

  it('l’écriture ne se perd pas, mais elle reste l’affaire de peu de gens', () => {
    const { sim, p, t, m } = village(120, 30);
    const scribe = m.find((i) => p.age[i] === 25)!;
    p.job[scribe] = Job.Scribe;
    p.know.writing[scribe] = p.know.seal[scribe] = 0.9;
    const readers = () => m.filter((i) => p.know.writing[i] >= 0.3).length;
    for (let k = 0; k < 4000; k++) performWork(p, scribe, t, sim.world, sim.rng);
    expect(readers()).toBeGreaterThan(1);
    // Même quand tous ceux qui savent écrire ont un métier et des apprentis.
    for (const i of m) if (p.know.writing[i] >= 0.3) p.job[i] = Job.Potter;
    for (let k = 0; k < 4000; k++) for (const i of m) if (p.job[i]) performWork(p, i, t, sim.world, sim.rng);
    expect(readers()).toBeLessThan(0.12 * t.population);
  });

  it('quand le grain manque, les métiers retournent aux champs', () => {
    const { p, t, m, days } = village(60, 30);
    days(200);
    t.grain = 0;
    days(200, 200);
    expect(m.filter((i) => p.job[i]).length).toBeLessThanOrEqual(1);
  });

  it('un grenier et des jarres gardent bien mieux le grain', () => {
    const { p, t } = village(60, 40);
    const before = grainLoss(p, t);
    t.granary = 1;
    expect(grainLoss(p, t)).toBeLessThan(before / 2);
  });

  it('on bâtit le grenier, puis la grande maison lie le village', () => {
    const { sim, p, t, days, told, m } = village(70, 40);
    days(1);
    expect(t.site).toBe('grenier');
    // Les matériaux sont déjà au pied du chantier.
    t.wood = t.stone = t.clay = 1000;
    for (let k = 0; k < 1100 && t.site; k++) performRaise(p, m[0], t, sim.world, sim.chronicle, 0);
    expect(t.granary).toBe(1);
    expect(told('achève son grenier')).toBe(true);
    const limit = cohesion(p, t).limit;
    t.hall = 1;
    t.hallKind = 'temple';
    expect(cohesion(p, t).limit).toBe(limit + 15);
  });

  it('un chef avare prélève le grain, un chef généreux le partage', () => {
    for (const [generosity, takes] of [[0.05, true], [0.95, false]] as const) {
      const { p, t, days } = village(60, 40);
      p.generosity[t.chief] = generosity;
      t.granary = 1;
      days(100);
      expect(t.levy > 0).toBe(takes);
    }
  });

  it('la faim devant un grenier plein finit en révolte ou force le chef à céder', () => {
    const { p, t, m, days } = village(60, 40);
    p.generosity[t.chief] = 0.05;
    t.granary = 1;
    days(100);
    t.reserved = t.grain * 0.9;
    const common = m.find((i) => !p.job[i] && i !== t.chief)!;
    expect(grainFor(p, t, common)).toBeLessThan(grainFor(p, t, t.chief));
    let gave = false;
    for (let d = 100; d < 3000 && !gave; d++) {
      for (const i of m) p.hunger[i] = 0.8;
      t.reserved = Math.max(t.reserved, t.levy ? t.population : 0);
      const levy = t.levy;
      days(1, d);
      gave = levy > 0 && t.levy < levy;
    }
    expect(gave).toBe(true);
  });

  it('un village à sec creuse un puits si la terre est humide ; en partant, tout reste sur place', () => {
    const { sim, p, t, told } = village(60, 40);
    expect(digWell(p, t, 0.05, sim.chronicle, 0)).toBe(false);
    expect(digWell(p, t, 0.5, sim.chronicle, 0)).toBe(true);
    expect(told('un puits')).toBe(true);
    t.granary = 1;
    abandonTrades(p, t);
    expect(t.well).toBe(false);
    expect(t.granary).toBe(0);
  });
});
