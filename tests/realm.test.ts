import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { dailyPrestige } from '../src/society/prestige';
import { atWar } from '../src/society/diplomacy';
import { callRealm, dailyRealm, demandSubmission, free, realmOf, sameRealm, hegemony, submit, topOf } from '../src/society/realm';

/** Des villages voisins, avec leur grenier : le premier compte 90 personnes, les autres 30. */
function villages(n = 4) {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people;
  while (p.tribes.length > n) p.tribes.pop();
  expect(p.tribes.length).toBe(n);
  p.tribes.forEach((t, k) => {
    t.campX = p.tribes[0].campX + k * 2;
    t.campY = p.tribes[0].campY;
    while (t.population < (k ? 30 : 90)) p.add(t, t.campX, t.campY, 25, sim.rng.int(2), 'Nou', sim.rng);
    t.fireFirsts |= FireFirst.Village;
    t.granary = 1;
    t.grain = 20 * t.population;
    t.capacity = 100;
    for (const o of p.tribes) if (o !== t) t.relations[o.id] = 0.2;
  });
  p.refreshMembers();
  for (const t of p.tribes) {
    const c = leaderOf(p, t);
    p.prestige[c] = 5;
    p.age[c] = 40;
  }
  const days = (count: number, from = 0) => {
    for (let d = from; d < from + count; d++) dailyRealm(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
  };
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, days, told, tribes: p.tribes as Tribe[] };
}

describe('soumettre ou s’allier', () => {
  it('un chef ambitieux exige un tribut, le voisin trop faible et prudent se soumet', () => {
    const { sim, p, told, tribes: [A, B] } = villages();
    const ca = leaderOf(p, A), cb = leaderOf(p, B);
    p.generosity[ca] = p.caution[ca] = 0;
    p.caution[cb] = 1;
    for (let k = 0; k < 200 && B.overlord < 0; k++) demandSubmission(p, A, B, 256, p.tribes, sim.rng, sim.chronicle, k * 24);
    expect(B.overlord).toBe(A.id);
    expect(told('devient sa vassale')).toBe(true);
  });

  it('le tribut est versé chaque année, avec une perte en chemin', () => {
    const { p, days, told, tribes: [A, B] } = villages();
    submit(p, B, A, 'conquête', 0);
    const all = A.grain + B.grain, before = B.grain;
    days(360);
    expect(B.grain).toBeLessThan(before);
    expect(A.grain).toBeGreaterThan(all - before);
    expect(A.grain + B.grain).toBeLessThan(all);
    expect(told('premier tribut')).toBe(true);
  });

  it('la pyramide ne fait jamais de boucle', () => {
    const { p, tribes: [A, B, C] } = villages();
    submit(p, B, A, 'serment', 0);
    submit(p, C, B, 'serment', 0);
    expect(topOf(p, C)).toBe(A);
    expect(realmOf(p, A).length).toBe(3);
    submit(p, A, C, 'conquête', 0);
    // B, libéré de A, reste le suzerain de C : il se retrouve au sommet.
    for (const t of [A, B, C]) expect(topOf(p, t)).toBe(B);
    expect(sameRealm(p, A, C)).toBe(true);
    for (const t of p.tribes) expect(topOf(p, t).overlord).toBe(-1);
  });

  it('à la mort du suzerain, un vassal content jure de nouveau, un vassal en colère rompt', () => {
    const { p, days, told, tribes: [A, B, C] } = villages();
    submit(p, B, A, 'serment', 0);
    submit(p, C, A, 'serment', 0);
    p.caution[leaderOf(p, C)] = 0;
    C.strain = 0.9;
    B.strain = 0;
    p.alive[A.chief] = 0;
    p.refreshMembers();
    days(1, 1);
    expect(B.overlord).toBe(A.id);
    expect(told(`${B.name} jure fidélité`)).toBe(true);
    expect(C.overlord).toBe(-1);
    expect(told('refuse le tribut')).toBe(true);
  });

  it('un suzerain hardi défend son vassal, un craintif l’abandonne', () => {
    for (const brave of [true, false]) {
      const { sim, p, tribes: [A, B, C] } = villages();
      submit(p, B, A, 'serment', 0);
      p.caution[leaderOf(p, A)] = brave ? 0 : 1;
      if (!brave) for (const i of p.members[A.id]) if (i !== A.chief) p.health[i] = 0.1;
      callRealm(p, C, B, sim.chronicle, 0);
      expect(atWar(A, C)).toBe(brave);
      expect(B.strain > 0.3).toBe(!brave);
    }
  });

  it('un village menacé jure fidélité à un voisin fort', () => {
    const { p, days, told, tribes: [A, B, C] } = villages();
    while (C.population < 80) p.add(C, C.campX, C.campY, 25, 1, 'Nou', new Simulation(5, 64, 32).rng);
    p.refreshMembers();
    B.atWar = [C.id];
    C.atWar = [B.id];
    days(720);
    expect(B.overlord).toBe(A.id);
    expect(B.bond).toBe('serment');
    expect(told('jure fidélité')).toBe(true);
  });

  it('trois villages alliés et comparables forment une ligue, qui se défait s’ils se brouillent', () => {
    const { p, days, told, tribes: [, B, C, D] } = villages();
    for (const X of [B, C, D]) X.allies = [B, C, D].filter((o) => o !== X).map((o) => o.id);
    days(3600);
    expect(B.league).not.toBe('');
    expect(new Set([B, C, D].map((t) => t.league)).size).toBe(1);
    expect(p.tribes[0].league).toBe('');
    B.allies = [];
    days(20, 3600);
    expect(C.league).toBe('');
    expect(told('se défait')).toBe(true);
  });

  it('une alliance trop inégale finit en serment', () => {
    const { sim, p, told, tribes: [A, B] } = villages();
    A.allies = [B.id];
    B.allies = [A.id];
    p.caution[leaderOf(p, B)] = 1;
    for (let k = 0; k < 2000 && B.overlord < 0; k++) hegemony(p, A, B, 2, sim.rng, sim.chronicle, k * 24);
    expect(B.overlord).toBe(A.id);
    expect(B.bond).toBe('serment');
    expect(A.allies).toEqual([]);
    expect(told('devient vassale')).toBe(true);
  });

  it('deux villages voisins finissent par se connaître et par échanger', () => {
    const { days, told, tribes: [A, B] } = villages();
    delete A.relations[B.id];
    delete B.relations[A.id];
    A.jars = 400;
    B.jars = 0;
    A.grain = 100;
    B.grain = 2000;
    days(3600);
    expect(A.relations[B.id]).toBeGreaterThan(0);
    expect(told('trouvent le village')).toBe(true);
    expect(A.trades[B.id]).toBeGreaterThan(0);
    expect(B.jars).toBeGreaterThan(0);
  });

  it('les allées et venues finissent par tracer une route', () => {
    const { p, days, told, sim, tribes: [A, B] } = villages();
    sim.world.elevation.fill(100);
    submit(p, B, A, 'serment', 0);
    A.trades[B.id] = 12;
    p.generosity[leaderOf(p, A)] = 1;
    days(3600);
    expect(A.roads[B.id]).toBeGreaterThan(0.6);
    expect(told('vraie route')).toBe(true);
    free(B);
    A.trades[B.id] = 0;
    days(7200, 3600);
    expect(A.roads[B.id] ?? 0).toBeLessThan(0.3);
  });

  it('avec un palais, l’enfant du chef hérite ; sans rien à léguer, non', () => {
    for (const palace of [true, false]) {
      const { p, sim, told, tribes: [A] } = villages();
      dailyPrestige(p, sim.chronicle, 100 * 24);
      const old = A.chief;
      const [child, other] = p.members[A.id].filter((i) => i !== old && p.age[i] === 25);
      p.father[child] = old;
      p.prestige[other] = p.prestige[child] + 0.6;
      p.sociability[child] = p.sociability[other] = 0.5;
      for (const i of p.members[A.id]) if (i !== other) p.prestige[i] = Math.min(p.prestige[i], p.prestige[child]), (p.age[i] = Math.min(p.age[i], 25));
      if (palace) (A.hallKind = 'palais'), (A.hall = 1), (A.levy = 0.2);
      p.alive[old] = 0;
      p.refreshMembers();
      dailyPrestige(p, sim.chronicle, 101 * 24);
      expect(A.chief).toBe(palace ? child : other);
      expect(told('hérite de sa place')).toBe(palace);
    }
  });
});
