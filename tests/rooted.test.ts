import { describe, expect, it } from 'vitest';
import { FireFirst, type Tribe } from '../src/agents/people';
import { front } from './front';

/** Deux villages voisins qui se détestent, à moins de trois cases l'un de l'autre, sans guerre. */
function neighbours(change: (t: Tribe) => void) {
  const f = front(90, 60), { sim, A, B } = f;
  Object.assign(A, { atWar: [], truce: { [B.id]: 1e9 } });
  Object.assign(B, { atWar: [], truce: { [A.id]: 1e9 } });
  // B s'installe tout près : la colère fait le reste.
  A.lastMoveDay = -100;
  change(A);
  const home: [number, number] = [A.campX, A.campY], days = (n: number) => {
    for (let k = 0; k < n * 24; k++) {
      A.relations[B.id] = B.relations[A.id] = -0.5;
      B.campX = A.campX + 1.6;
      sim.step();
    }
  };
  const stayed = () => A.campX === home[0] && A.campY === home[1];
  const told = () => sim.chronicle.events.filter((e) => /reprend la route/.test(e.text) && e.tribe === A.id).length;
  return { ...f, days, stayed, told };
}

describe('un village bâti reste où il est', () => {
  it('un voisin fâché ne le fait pas partir', () => {
    const { days, stayed, told, A } = neighbours(() => {});
    days(45);
    expect(told()).toBe(0);
    expect(stayed()).toBe(true);
    expect(A.fireFirsts & FireFirst.Village).toBeTruthy();
  });

  it('une ville moderne ne lève pas le camp, même avec le ventre vide et des voisins fâchés', () => {
    const { days, stayed, told, A } = neighbours((t) => {
      Object.assign(t, { city: 'Brolgat', age: 15, grain: 0, store: 0, field: 0 });
      t.modern.open = true;
    });
    for (let k = 0; k < 6; k++) (A.grain = A.store = 0), days(5);
    expect(told()).toBe(0);
    expect(stayed()).toBe(true);
  });
});
