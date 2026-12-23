import { describe, expect, it } from 'vitest';
import type { Tribe } from '../src/agents/people';
import { travelTales } from '../src/society/contact';
import { balance, endWar, foughtDeath } from '../src/society/diplomacy';
import { dailyFeuds, feudLine } from '../src/society/feuds';
import { front } from './front';

const YEAR = 360;

/** Trois villages en paix : A a des jeunes hardis et peu de bêtes, B en a beaucoup. */
function pasture(bold = 0.05, chief = 0.3) {
  const f = front(60, 60);
  const { p, sim, world, A, B, C } = f;
  endWar(A, B, 0);
  for (const X of [A, B, C]) {
    X.memory = {};
    X.truce = {};
    X.herd = 0;
    for (const Y of [A, B, C]) if (X !== Y) X.relations[Y.id] = 0;
    for (const i of p.members[X.id]) (p.caution[i] = 0.9), (p.generosity[i] = chief);
  }
  for (const i of p.members[A.id]) if (p.age[i] < 27) p.caution[i] = bold;
  B.herd = 60;
  const pass = (years: number, until?: () => boolean) => {
    for (let d = 1; d <= years * YEAR; d++) {
      for (const X of [A, B, C]) for (const i of p.members[X.id]) if (p.health[i] <= 0 && p.alive[i]) foughtDeath(p, i, X, d * 24), (p.alive[i] = 0), X.population--;
      dailyFeuds(p, [A, B, C], sim.rng, sim.chronicle, d * 24, world.width);
      if (until?.()) return true;
    }
    return false;
  };
  return { ...f, pass };
}
const owes = (B: Tribe, A: Tribe) => B.feuds[A.id];

describe('vols de bêtes et vengeances', () => {
  it('des jeunes hardis et sans bêtes vont en prendre chez un voisin qui en a, et il s’en souvient', () => {
    const { p, A, B, pass, told } = pasture();
    expect(pass(12, () => A.herd > 0)).toBe(true);
    expect(A.herd + B.herd).toBe(60);
    expect(owes(B, A).beasts).toBe(A.herd);
    expect(balance(B, A).grief).toBeGreaterThan(0.2);
    expect(feudLine(B, A)).toMatch(/volée/);
    expect(told(/^De nuit, .* de la tribu/)).toBe(true);
    expect(p.members[A.id].some((i) => p.fame[i]?.startsWith('a pris des bêtes'))).toBe(true);
  });

  it('des jeunes prudents, ou qui ont déjà leurs bêtes, restent chez eux', () => {
    const calm = pasture(0.8);
    expect(calm.pass(12, () => calm.A.herd > 0)).toBe(false);
    const rich = pasture();
    rich.A.herd = 60;
    expect(rich.pass(12, () => !!owes(rich.B, rich.A))).toBe(false);
  });

  it('un mort en appelle un autre, sauf là où la loi juge le sang', () => {
    const blood = (law: boolean) => {
      const f = pasture();
      f.B.herd = 0;
      f.A.feuds[f.B.id] = { beasts: 0, blood: 1, who: 'Oum', since: 0, offered: 1e9 };
      if (law) f.A.laws.push({ kind: 'sang', tick: 0, by: 'le chef' });
      f.pass(8);
      return f.told(/Les proches de Oum veulent sa vengeance|Les proches d'Oum veulent sa vengeance/);
    };
    expect(blood(false)).toBe(true);
    expect(blood(true)).toBe(false);
  });

  it('un chef qui veut la paix rend les bêtes et paie le sang : la rancune retombe', () => {
    const { p, A, B, pass, told } = pasture(0.8, 0.95);
    A.herd = 40;
    B.feuds[A.id] = { beasts: 3, blood: 1, who: 'Oum', since: 0, offered: -1e9 };
    B.memory[A.id] = [{ key: 'tue', tick: 0, w: -0.6, why: 'ils ont tué Oum' }];
    expect(pass(6, () => !owes(B, A))).toBe(true);
    // Trois bêtes rendues, quatre pour une vie.
    expect(A.herd).toBe(33);
    expect(B.herd).toBe(67);
    expect(balance(B, A).grief).toBeLessThan(0.25);
    expect(told('la querelle s\'arrête là')).toBe(true);
    expect(p.tribes.length).toBe(3);
  });

  it('un voisin commun fait connaître deux peuples qui ne s’étaient jamais vus', () => {
    const { p, sim, world, A, B, C } = pasture();
    delete A.relations[B.id];
    delete B.relations[A.id];
    A.relations[C.id] = C.relations[A.id] = C.relations[B.id] = B.relations[C.id] = 0.4;
    for (let d = 1; d <= 6 * YEAR && A.relations[B.id] === undefined; d++) travelTales(p, [A, B, C], sim.rng, sim.chronicle, d * 24, world.width);
    expect(A.relations[B.id]).toBeCloseTo(0.05);
    expect(B.relations[A.id]).toBeCloseTo(0.05);
  });
});
