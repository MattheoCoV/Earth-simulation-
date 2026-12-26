import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { Simulation } from '../src/core/simulation';
import { castleOf, dailyCastles } from '../src/society/castles';
import { dailyCrown } from '../src/society/crown';
import { dailyLords } from '../src/society/lords';
import { submit } from '../src/society/realm';

const YEAR = 24 * 360;

describe('hommage', () => {
  it('un serment qui dure devient un fief, et le nouveau seigneur se bâtit un château, même sans fer', () => {
    const sim = new Simulation(7), p = sim.people, [K, V] = p.tribes;
    for (let i = 0; i < p.count; i++) p.alive[i] = 0;
    for (const t of p.tribes) t.population = 0;
    V.campX = K.campX + 4;
    V.campY = K.campY;
    for (const t of [K, V]) {
      for (let j = 0; j < 90; j++) p.add(t, t.campX, t.campY, 20 + (j % 20), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
      t.fireFirsts |= FireFirst.Village;
      t.granary = t.hall = t.shelter = 1;
      t.grain = 60 * t.population;
      t.found = ['writing'];
    }
    p.refreshMembers();
    for (const t of [K, V]) t.chief = t.ruler = t.crowned = p.members[t.id][0];
    submit(p, V, K, 'serment', 0);
    const rng = new Rng(2);
    const months = (from: number, n: number) => {
      for (let m = 0; m < n; m++) {
        const day = 30 * m, tick = from + 24 * day;
        for (let d = 0; d < 30; d++) dailyLords(p, rng, sim.chronicle, tick, day + d);
        dailyCrown(p, sim.world.width, rng, sim.chronicle, tick, day);
        for (let d = 0; d < 30; d++) dailyCastles(p, sim.world, rng, sim.chronicle, tick, day + d);
      }
    };
    months(1, 60);
    expect(V.bond).toBe('serment');
    months(11 * YEAR, 200);
    expect(V.bond).toBe('fief');
    expect(V.lord).toBe(leaderOf(p, V));
    expect(V.rank).toBe('seigneurie');
    expect(castleOf(p, V)).toBeTruthy();
    expect(sim.chronicle.events.some((e) => e.text.includes('s’agenouille'))).toBe(true);
  });
});
