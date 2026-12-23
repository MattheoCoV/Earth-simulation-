import { describe, expect, it } from 'vitest';
import { FireFirst, packPeople } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { farmMouths, dailyFarms } from '../src/society/farms';
import { Territory } from '../src/society/territory';
import { farmHomes } from '../src/society/homes';
import { farmstead, fieldPlan } from '../src/render/fields';
import { farmHouses } from '../src/render/hamlets';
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

  it('un village qui a assez de terre reste groupé', () => {
    const { t, days } = village(200);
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
      expect(farmHouses(v, f)).toHaveLength(f.homes);
      expect(fieldPlan(farmstead(v, k), [v], waters).plots.length).toBeGreaterThan(0);
    });
  });
});
