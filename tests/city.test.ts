import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { AGES, dailyInventions } from '../src/mind/inventions';
import { tellStories } from '../src/mind/learning';
import { wallSpots } from '../src/render/village';
import { cohesion } from '../src/society/cohesion';
import { CITY_SIZE, Job, TOLD_GRANARY, TOLD_HALL, dailyTrades, performRaise, performWork } from '../src/society/trades';

/** Un gros village avec grenier, temple et surplus. */
function town(n: number) {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people, t = p.tribes[0];
  while (t.population < n) p.add(t, t.campX, t.campY, 25, sim.rng.int(2), 'Nou', sim.rng);
  p.refreshMembers();
  const m = p.members[t.id];
  for (const i of m) p.kBuild[i] = p.know.pottery[i] = p.know.polish[i] = 0.8;
  t.found.push('pottery', 'polish');
  t.fireFirsts |= FireFirst.Village;
  t.capacity = 1000;
  t.grain = 40 * n;
  t.granary = t.hall = 1;
  t.told = TOLD_GRANARY | TOLD_HALL; // déjà bâtis et racontés
  t.hallKind = 'temple';
  t.chief = m.find((i) => p.age[i] === 25)!;
  let d = 0;
  const days = (count: number) => {
    for (const end = d + count; d < end; d++) dailyTrades(p, sim.rng, sim.chronicle, d * 24, d);
  };
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, t, m, days, told };
}

describe('cités et écriture', () => {
  it('un gros village avec des métiers devient une cité qui a un nom, et cesse de l’être s’il se vide', () => {
    const { t, days, told } = town(CITY_SIZE + 10);
    days(300);
    expect(t.city).not.toBe('');
    expect(told('devenu une cité')).toBe(true);
    t.population = 60;
    days(1);
    expect(t.city).toBe('');
    const small = town(80);
    small.days(300);
    expect(small.t.city).toBe('');
  });

  it('l’écriture passe de maître à apprenti, jamais au coin du feu, et repousse la limite du groupe', () => {
    const { sim, p, t, m, days } = town(140);
    const [a, b] = m.filter((i) => p.age[i] === 25 && i !== t.chief);
    p.know.writing[a] = p.know.seal[a] = 0.9;
    for (let k = 0; k < 50; k++) tellStories(p, a, b);
    expect(p.know.writing[b]).toBe(0);
    dailyInventions(p, sim.chronicle, 0);
    const before = cohesion(p, t).limit;
    days(300);
    expect(p.job[a]).toBe(Job.Scribe);
    expect(cohesion(p, t).limit).toBeGreaterThan(before + 60);
    for (let k = 0; k < 3000; k++) performWork(p, a, t, sim.world, sim.rng);
    expect(m.filter((i) => p.know.writing[i] >= 0.3).length).toBeGreaterThan(1);
  });

  it('une cité qui écrit entre dans l’Antiquité, même sans métal', () => {
    const { sim, p, t, m, days, told } = town(140);
    p.know.writing[m[20]] = 0.9;
    days(300);
    dailyInventions(p, sim.chronicle, 1);
    expect(AGES[t.age]).toBe('Antiquité');
    expect(told('entre dans l\'Antiquité')).toBe(true);
  });

  it('un village attaqué élève un rempart, qui se ferme peu à peu autour de sa porte', () => {
    const { sim, p, t, m, days, told } = town(80);
    days(1);
    expect(t.site).toBe('');
    t.attackedAt = 0;
    days(1);
    expect(t.site).toBe('rempart');
    // Les matériaux sont déjà au pied du chantier.
    t.wood = t.stone = t.clay = 1000;
    for (let k = 0; k < 9000 && t.site; k++) performRaise(p, m[0], t, sim.world, sim.chronicle, 0);
    expect(told('ferme son rempart')).toBe(true);
    expect(wallSpots(0.5).length).toBeLessThan(wallSpots(1).length);
    expect(wallSpots(1).every(([x, y]) => !(Math.abs(x) < 0.02 && y > 0))).toBe(true);
  });
});
