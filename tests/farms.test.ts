import { describe, expect, it } from 'vitest';
import { FireFirst, packPeople } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { farmMouths, dailyFarms, villagesWanted } from '../src/society/farms';
import { Territory } from '../src/society/territory';
import { farmHomes } from '../src/society/homes';
import { LAND_PER_UNIT, farmstead, fieldPlan } from '../src/render/fields';
import { farmPlan } from '../src/render/hamlets';
import { villagePlan } from '../src/render/village';
import { waterways } from '../src/world/waterways';

/** Un village de n personnes, toutes logées, sur une bonne terre. */
function village(n: number) {
  const sim = new Simulation(5, 256, 128), p = sim.people, t = p.tribes[0];
  p.land = new Territory(256 * 128);
  while (t.population < n) p.add(t, t.campX, t.campY, 25, sim.rng.int(2), 'Nou', sim.rng);
  p.refreshMembers();
  Object.assign(t, { fireFirsts: t.fireFirsts | FireFirst.Village, homes: n / 5, fieldSkill: 0.8, capacity: n, field: n, tilled: n });
  t.found.push('polish', 'count');
  const days = (k: number) => {
    for (let d = 0; d < k; d++) dailyFarms(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
  };
  return { sim, p, t, days };
}

describe('les fermes loin du village', () => {
  it('quand la terre du village est chargée, des familles vont bâtir près de terres neuves et nourrissent la cité', () => {
    const { sim, p, t, days } = village(200);
    days(1500);
    expect(t.farms.length).toBeGreaterThan(2);
    expect(farmHomes(t)).toBeLessThanOrEqual(18); // la plupart des gens restent au village
    // Ici personne n'a pu faire la route : une ferme vide ne nourrit personne (voir country.test.ts).
    expect(farmMouths(t, sim.world)).toBe(0);
    for (const f of t.farms) f.hands = 1;
    expect(farmMouths(t, sim.world)).toBeGreaterThan(20);
    for (const f of t.farms) {
      expect(Math.hypot(f.x - t.campX, f.y - t.campY)).toBeGreaterThan(2.5);
      expect(p.land!.holder(f.tile)).toBe(t.id);
    }
    expect(sim.chronicle.events.some((e) => e.text.includes('terres neuves'))).toBe(true);
  });

  it('un village qui a assez de terre reste groupé, tant que ce n’est pas un vrai pays', () => {
    const { t, days } = village(120);
    t.capacity = 500;
    days(800);
    expect(t.farms).toHaveLength(0);
  });

  it('on quitte les fermes quand il n’y a plus assez de monde, ou quand un voisin prend la terre', () => {
    const { p, t, days } = village(200);
    days(1500);
    const f = t.farms[0], before = t.homes;
    p.land!.owner[f.tile] = 1;
    p.land!.claim[f.tile] = 0.9;
    days(10);
    expect(t.farms.some((o) => o.tile === f.tile)).toBe(false);
    expect(t.homes).toBeLessThan(before);
    t.population = 40;
    days(10);
    expect(farmHomes(t)).toBeLessThanOrEqual(4);
  });

  it('chaque ferme a ses maisons et ses champs, et le total de maisons ne change pas', () => {
    const { sim, p, days } = village(200);
    days(1500);
    const v = packPeople(p).tribes[0], waters = waterways(sim.world);
    const inTown = villagePlan(v, waters).homes.length, alone = villagePlan({ ...v, farms: [] }, waters).homes.length;
    expect(inTown).toBeLessThan(alone);
    v.farms.forEach((f, k) => {
      expect(farmPlan(v, f, waters).homes.length).toBeGreaterThanOrEqual(f.homes);
      expect(fieldPlan(farmstead(v, k, [v], waters), [v], waters).plots.length).toBeGreaterThan(0);
    });
  });

  it('un grand pays a de petits villages : un nom, des maisons, des ruelles, et leurs propres champs', () => {
    const { sim, p, t, days } = village(700);
    t.homes = 140;
    days(3000);
    const named = t.farms.filter((f) => f.name);
    expect(named.length).toBeGreaterThan(1);
    expect(named.length).toBeLessThanOrEqual(villagesWanted(700));
    expect(new Set(named.map((f) => f.name)).size).toBe(named.length);
    expect(Math.max(...named.map((f) => f.homes))).toBeGreaterThan(6);
    for (const f of t.farms) if (!f.name) expect(f.homes).toBeLessThanOrEqual(4);
    named.forEach((f, k) => named.slice(k + 1).forEach((o) => expect(Math.hypot(f.x - o.x, f.y - o.y)).toBeGreaterThan(2.7)));
    expect(sim.chronicle.events.filter((e) => e.text.includes('petit village'))).toHaveLength(1);

    const v = packPeople(p).tribes[0], waters = waterways(sim.world);
    v.farms.forEach((f, k) => {
      if (f.homes <= 4) return;
      const plan = farmPlan(v, f, waters);
      expect(plan.homes.length).toBeGreaterThanOrEqual(f.homes - 1);
      expect(plan.lanes.length).toBeGreaterThan(0);
      for (const h of plan.homes) expect(waters.isWet(f.x + h.x, f.y + h.y)).toBe(false);
      for (const q of fieldPlan(farmstead(v, k, [v], waters), [v], waters).plots) for (let n = 0; n < q.plants.length; n += 2) expect(Math.hypot(q.plants[n], q.plants[n + 1] / 0.86)).toBeGreaterThan(plan.yard - 0.02);
      // Une maison de plus ne fait déménager personne.
      expect(farmPlan(v, { ...f, homes: f.homes - 1 }, waters).homes.slice(0, Math.min(5, f.homes - 1))).toEqual(plan.homes.slice(0, Math.min(5, f.homes - 1)));
    });
  });

  it('ce que le bourg n’a pas la place de cultiver l’est autour de ses villages, sans que deux champs se recouvrent', () => {
    const { sim, p, t, days } = village(700);
    t.homes = 140;
    days(3000);
    t.tilled = t.field = 2600;
    const v = packPeople(p).tribes[0], waters = waterways(sim.world), cells = new Map<string, number>();
    let area = 0;
    [v, ...v.farms.map((_, k) => farmstead(v, k, [v], waters))].forEach((site, n) => {
      const plan = fieldPlan(site, [v], waters);
      for (const q of plan.plots) {
        area += (q.quads.length / 4) * 0.0025;
        for (let k = 0; k < q.plants.length; k += 2) {
          const key = `${Math.floor((site.campX + q.plants[k]) * 10)},${Math.floor((site.campY + q.plants[k + 1]) * 10)}`;
          if (cells.get(key) === undefined) cells.set(key, n);
        }
      }
    });
    expect(fieldPlan(v, [v], waters).short).toBeGreaterThan(0);
    expect(area).toBeGreaterThan(0.6 * 2600 * LAND_PER_UNIT);
    // Au plus une lisière partagée entre deux exploitations.
    let shared = 0;
    v.farms.forEach((_, k) => {
      for (const q of fieldPlan(farmstead(v, k, [v], waters), [v], waters).plots) for (let i = 0; i < q.plants.length; i += 2) if (![k + 1, undefined].includes(cells.get(`${Math.floor((v.farms[k].x + q.plants[i]) * 10)},${Math.floor((v.farms[k].y + q.plants[i + 1]) * 10)}`))) shared++;
    });
    expect(shared * 0.00108).toBeLessThan(0.08 * area);
  });
});
