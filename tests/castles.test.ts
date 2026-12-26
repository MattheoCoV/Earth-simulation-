import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { Rng } from '../src/core/rng';
import { Status, enslave } from '../src/society/bondage';
import { castleOf, castleWaits, dailyCastles, holdsOut, keepWorth, knightPlaces, raiseCastle, squireOf, takeKnights } from '../src/society/castles';
import { dailyCrown } from '../src/society/crown';
import { entrust } from '../src/society/lords';
import { submit } from '../src/society/realm';
import { Job } from '../src/society/trades';
import { Gear, facingOf, gearOf } from '../src/society/war';
import { Action } from '../src/agents/people';

const YEAR = 360 * TICKS_PER_DAY;

/** Un roi et le seigneur d'un village voisin, riches et montés. */
function realm() {
  const sim = new Simulation(7), p = sim.people, [K, V] = p.tribes;
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const t of p.tribes) (t.population = 0), (t.chief = t.ruler = -1);
  V.campX = K.campX + 4;
  V.campY = K.campY;
  for (const t of [K, V]) {
    for (let j = 0; j < 80; j++) p.add(t, t.campX, t.campY, 20 + (j % 20), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = 1;
    t.grain = 40 * t.population;
    t.horses = 12;
    t.found = ['horse', 'iron'];
    t.shelter = 1;
  }
  p.refreshMembers();
  for (const t of [K, V]) t.chief = t.ruler = t.crowned = p.members[t.id][0];
  submit(p, V, K, 'conquête', 0);
  entrust(V, leaderOf(p, V));
  K.kingdom = K.lords = true;
  dailyCrown(p, sim.world.width, sim.rng, sim.chronicle, 0, 0);
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  const month = (t: Tribe, tick: number) => dailyCastles(p, sim.world, sim.rng, sim.chronicle, tick, 30 - ((t.id * 7) % 30));
  return { sim, p, K, V, told, month };
}

describe('châteaux', () => {
  it('un seigneur qui a peur lève une motte, puis la refait pour durer', () => {
    const { sim, p, V, told, month } = realm();
    expect(V.rank).toBe('seigneurie');
    V.attackedAt = 0;
    for (let k = 0; k < 60 && V.castle < 0; k++) month(V, k);
    const m = castleOf(p, V)!;
    expect(m.kind).toBe('chateau');
    expect(castleWaits(p, V)).toBe(true);
    expect(keepWorth(V)).toBe(0);
    for (let k = 0; k < 2600; k++) raiseCastle(p, V, sim.chronicle, 100);
    expect(V.keep).toBe(1);
    expect(told('a son château')).toBe(true);
    const first = m.form;
    for (let i = 0; i < 20; i++) p.add(V, V.campX, V.campY, 25, 1, `N${i}`, new Rng(i + 1));
    V.grain = 5000;
    for (let k = 0; k < 200 && m.form === first; k++) month(V, 5 * YEAR + k);
    expect(m.form).not.toBe(first);
    // Le bois tient encore pendant que l'on bâtit la pierre.
    expect(V.keep).toBe(1);
    for (let k = 0; k < 30000; k++) raiseCastle(p, V, sim.chronicle, 9 * YEAR);
    expect(V.keep).toBe(2);
    expect(told('est achevé')).toBe(true);
  });

  it('sans serment ni seigneur, pas de château ni de chevalier', () => {
    const { V, month } = realm();
    V.overlord = -1;
    V.rank = '';
    V.attackedAt = 0;
    for (let k = 0; k < 100; k++) month(V, k);
    expect(V.castle).toBe(-1);
    expect(knightPlaces(V)).toBe(0);
  });

  it('un donjon tient bien plus souvent qu’une tour de bois', () => {
    const { V } = realm(), rng = new Rng(4);
    const held = (keep: 0 | 1 | 2, ram: boolean) => ((V.keep = keep), Array.from({ length: 400 }, () => holdsOut(V, ram, rng)).filter(Boolean).length);
    expect(held(0, false)).toBe(0);
    expect(held(2, false)).toBeGreaterThan(held(1, false) * 1.8);
    expect(held(2, true)).toBeLessThan(held(2, false));
  });
});

describe('chevaliers', () => {
  it('l’enfant d’un chevalier est son écuyer, puis chevalier à son tour', () => {
    const { p, V, told, month } = realm();
    const [, a, b] = p.members[V.id];
    p.job[a] = Job.Knight;
    p.father[b] = a;
    p.caution[b] = 0.2;
    p.age[b] = 16;
    expect(squireOf(p, b)).toBe(a);
    p.age[b] = 21;
    expect(squireOf(p, b)).toBe(-1);
    month(V, 10);
    expect(p.job[b]).toBe(Job.Knight);
    expect(told(p.names[a])).toBe(true);
  });

  it('un chevalier à terre est gardé, puis rendu contre une rançon', () => {
    const { sim, p, K, V, told } = realm();
    const k = p.members[V.id][3];
    p.job[k] = Job.Knight;
    p.health[k] = 0.2;
    expect(takeKnights(p, [k, p.members[V.id][4]], K, 0)).toEqual([k]);
    enslave(p, k, K, -1, 0);
    expect(p.status[k]).toBe(Status.Captive);
    V.silver = 100;
    const before = K.silver;
    for (let d = 1; d < 720 && p.tribe[k] !== V.id; d++) dailyCastles(p, sim.world, sim.rng, sim.chronicle, d * TICKS_PER_DAY, d);
    expect(p.tribe[k]).toBe(V.id);
    expect(p.job[k]).toBe(Job.Knight);
    expect(p.status[k]).toBe(Status.Free);
    expect(K.silver).toBeGreaterThan(before);
    expect(told('rançon')).toBe(true);
    expect(p.heldKnights).toHaveLength(0);
  });

  it('en temps de paix, il s’exerce à cheval, et cela se voit', () => {
    const { p, V } = realm();
    const k = p.members[V.id][5];
    p.job[k] = Job.Knight;
    p.action[k] = Action.Work;
    const g = gearOf(p, 0).get(k)!;
    expect(g & Gear.Knight).toBeTruthy();
    expect(g & Gear.Mounted).toBeTruthy();
    expect(facingOf(g)).toBeNull();
  });
});
