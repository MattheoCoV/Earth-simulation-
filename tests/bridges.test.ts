import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { bridgeViews, dailyBridges, riverEase, stoppedAtRiver } from '../src/society/bridges';
import type { Army } from '../src/society/war';
import { crossings, roadPath } from '../src/world/roads';
import { waterways } from '../src/world/waterways';

/** Deux villages de part et d'autre d'une rivière, reliés par une route très prise. */
function banks() {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people, world = sim.world, W = world.width;
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= 2) p.alive[i] = 0;
  while (p.tribes.length > 2) p.tribes.pop();
  const water = waterways(world), [A, B] = p.tribes as Tribe[];
  A.reach = B.reach = 0.4;
  find: for (const r of water.rivers) {
    if (r.w0 < 0.04) continue;
    const x = r.points[8], y = r.points[9], nx = -(r.points[17] - r.points[1]), ny = r.points[16] - r.points[0], n = Math.hypot(nx, ny);
    const a: [number, number] = [x + (nx / n) * 2, y + (ny / n) * 2], b: [number, number] = [x - (nx / n) * 2, y - (ny / n) * 2];
    if (a[1] < 4 || b[1] < 4 || a[1] > 124 || b[1] > 124) continue;
    [A.campX, A.campY] = a;
    [B.campX, B.campY] = b;
    if (crossings(roadPath(A, B, W, water), water).length === 1) break find;
  }
  for (const t of [A, B]) {
    while (t.population < 60) p.add(t, t.campX, t.campY, 25, sim.rng.int(2), 'Nou', sim.rng);
    t.fireFirsts |= FireFirst.Village;
    t.granary = 1;
    t.wood = t.stone = 100;
  }
  p.refreshMembers();
  for (const t of [A, B]) leaderOf(p, t);
  A.roads[B.id] = 0.8;
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  // Pendant l'automne et l'hiver du nord comme du sud : pas de crue.
  const days = (n: number, from: number) => {
    for (let d = from; d < from + n; d++) dailyBridges(p, world, sim.rng, sim.chronicle, d * 24, d);
  };
  return { sim, p, W, H: world.height, told, days, A, B };
}

describe('les ponts', () => {
  it('une route très prise finit par passer la rivière sur un pont de bois, et l’on se voit davantage', () => {
    const { p, days, told, A, B, H } = banks();
    days(31, 0);
    expect(A.fords[B.id]).toBe(1);
    expect(p.bridges.length).toBe(1);
    const wood = A.wood + B.wood;
    days(60, 31);
    expect(bridgeViews(p)[0]).toMatchObject({ built: 1, cut: false, stone: false });
    expect(A.wood + B.wood).toBeLessThan(wood - 10);
    expect(told('Un pont de troncs')).toBe(true);
    expect(riverEase(p, A, B, 0, H)).toBeGreaterThan(0);
  });

  it('un sentier que presque personne ne prend n’a pas de pont, et sans bois rien n’avance', () => {
    const { p, days, A, B } = banks();
    A.roads[B.id] = 0.3;
    days(90, 0);
    expect(p.bridges.length).toBe(0);
    A.roads[B.id] = 0.8;
    A.wood = B.wood = 0;
    days(90, 90);
    expect(p.bridges[0].built).toBe(0);
  });

  it('une cité qui a des charrettes et de la pierre bâtit une arche, qui reste debout quand la route est oubliée', () => {
    const { sim, p, days, A, B, told } = banks();
    while (A.population < 280) p.add(A, A.campX, A.campY, 25, 1, 'Nou', sim.rng);
    A.city = 'Brol';
    A.found.push('wheel');
    p.refreshMembers();
    days(31, 0);
    if (!p.bridges[0].stone) return; // Un pays sans pierre : la cité bâtit en bois.
    for (let k = 0; k < 10; k++) (A.stone = 100), days(30, 31 + k * 30);
    expect(p.bridges[0].built).toBe(1);
    expect(told('arche de pierre')).toBe(true);
    A.roads[B.id] = 0;
    days(1500, 400);
    expect(p.bridges.length).toBe(1);
  });

  it('devant une armée, on coupe le pont : elle perd des jours sur la rive, et on le refait après la guerre', () => {
    const { sim, p, days, told, A, B, W, H } = banks();
    days(100, 0);
    const b = p.bridges[0];
    expect(b.built).toBe(1);
    p.caution[leaderOf(p, B)] = 1;
    A.atWar = [B.id];
    B.atWar = [A.id];
    const path = roadPath(A, B, W, waterways(sim.world)).map(([x, y], k, all) => ({ x, y, at: k ? all.slice(1, k + 1).reduce((s, q, i) => s + Math.hypot(q[0] - all[i][0], q[1] - all[i][1]), 0) : 0, sea: false }));
    const army = { id: 9, tribe: A.id, target: B.id, path, gone: 0, x: path[0].x, y: path[0].y } as unknown as Army;
    // L'armée est en vue, à une bonne journée de la rivière.
    for (let d = 0; d < 40 && b.cut < 0; d++) stoppedAtRiver(p, army, B, W, sim.rng, sim.chronicle, d * 24 + 8);
    expect(b.cut).toBeGreaterThanOrEqual(0);
    expect(told('arrachent les planches')).toBe(true);
    expect(riverEase(p, A, B, 0, H)).toBeLessThan(0);
    [army.x, army.y] = [b.x, b.y];
    expect(stoppedAtRiver(p, army, B, W, sim.rng, sim.chronicle, 2000)).toBe(true);
    expect(stoppedAtRiver(p, army, B, W, sim.rng, sim.chronicle, 2010)).toBe(true);
    expect(stoppedAtRiver(p, army, B, W, sim.rng, sim.chronicle, 2000 + 24 * 8)).toBe(false);
    A.atWar = [];
    B.atWar = [];
    A.wood = B.wood = 100;
    days(140, 200);
    expect(bridgeViews(p)[0]).toMatchObject({ built: 1, cut: false });
  });
});
