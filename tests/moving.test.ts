import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { statusLine } from '../src/society/bondage';
import { remember } from '../src/society/diplomacy';
import { dailyMoving, isStranger, movingView, origins, pull, push } from '../src/society/moving';
import { citizens } from '../src/society/polity';

const YEAR = 8640;

/** Un village qui a faim, et une ville où il reste du pain, à trois jours de là. */
function pair() {
  const sim = new Simulation(3, 256, 128), { people: p, chronicle, rng } = sim;
  const [A, B] = p.tribes;
  p.refreshMembers();
  for (const t of [A, B]) Object.assign(t, { fireFirsts: t.fireFirsts | FireFirst.Village, capacity: 300 });
  Object.assign(B, { campX: A.campX + 4, campY: A.campY, city: 'Orvane', grain: 8000, comfort: 0.6 });
  A.relations[B.id] = B.relations[A.id] = 0.4;
  Object.assign(A, { grain: 0, store: 0 });
  for (const i of p.members[A.id]) p.hunger[i] = 0.8;
  let day = 0;
  const days = (n: number) => {
    for (let k = 0; k < n; k++) dailyMoving(p, rng, chronicle, ++day * 24, day, 256);
  };
  return { sim, p, A, B, days, tick: () => day * 24, told: (s: string) => chronicle.events.some((e) => e.text.includes(s)) };
}

describe('partir vivre ailleurs', () => {
  it('des familles entières quittent un village affamé pour la ville, sans le vider', () => {
    const { p, A, B, days, told, tick } = pair();
    const before = A.population + B.population, all = A.population;
    expect(push(p, A, 0)[0]).toBe('faim');
    expect(pull(p, A, B, 'faim', 0, 256)).toBeGreaterThan(0.3);
    days(400);
    expect(A.population).toBeLessThan(all);
    expect(A.population).toBeGreaterThanOrEqual(10);
    expect(A.population + B.population).toBe(before);
    expect(told('quittent la tribu')).toBe(true);
    // Les couples et leurs petits sont ensemble.
    for (let i = 0; i < p.count; i++) if (p.partner[i] >= 0) expect(p.tribe[p.partner[i]]).toBe(p.tribe[i]);
    const strangers = p.members[B.id].filter((i) => isStranger(p, i));
    expect(strangers.length).toBe(all - A.population);
    expect(origins(p, B)).toEqual([[A.id, strangers.length]]);
    expect(movingView(p, A, tick()).gone).toEqual([[B.id, strangers.length]]);
    expect(statusLine(p, strangers[0], tick())).toContain('vivre ici');
  });

  it('un étranger n’a pas de voix ; la loi le fait d’ici au bout de dix ans, l’oubli au bout de vingt-cinq', () => {
    const { p, A, B, days } = pair();
    days(200);
    const voters = citizens(p, B).length, strangers = p.members[B.id].filter((i) => isStranger(p, i) && p.age[i] >= 18).length;
    expect(strangers).toBeGreaterThan(0);
    for (const i of p.members[A.id]) p.hunger[i] = 0;
    A.grain = 5000;
    B.comfort = 0;
    days(11 * 360);
    expect(citizens(p, B).length).toBe(voters);
    B.laws.push({ kind: 'etrangers', tick: 0, by: 'l’assemblée' });
    days(30);
    expect(citizens(p, B).length).toBe(voters + strangers);
  });

  it('on ne va ni chez un ennemi, ni dans une ville qui a faim ou qui a fermé ses portes', () => {
    const { p, A, B } = pair();
    B.closedUntil = YEAR;
    expect(pull(p, A, B, 'faim', 0, 256)).toBe(-1);
    B.closedUntil = -1;
    B.grain = 10;
    expect(pull(p, A, B, 'faim', 0, 256)).toBe(-1);
    B.grain = 8000;
    A.relations[B.id] = -0.6;
    expect(pull(p, A, B, 'faim', 0, 256)).toBe(-1);
  });

  it('après un pillage, on cherche un rempart', () => {
    const { p, A, B } = pair();
    for (const i of p.members[A.id]) p.hunger[i] = 0;
    remember(A, B, 'pille', -0.1, 'ils ont pillé notre village', 0, 2);
    expect(push(p, A, 24)[0]).toBe('pillage');
    A.relations[B.id] = 0.4;
    const open = pull(p, A, B, 'pillage', 0, 256);
    B.wall = 1;
    expect(pull(p, A, B, 'pillage', 0, 256)).toBeGreaterThan(open);
  });

  it('une ville pleine d’étrangers et inquiète finit par fermer ses portes', () => {
    const { p, A, B, days, told } = pair();
    B.grudge = 0.9;
    const folk = p.members[B.id];
    for (const i of folk.slice(0, Math.floor(folk.length * 0.7))) (p.origin[i] = 2), (p.movedAt[i] = 0);
    days(200);
    expect(told('fermer les portes')).toBe(true);
    expect(A.memory[B.id].some((m) => m.key === 'porte')).toBe(true);
  });
});
