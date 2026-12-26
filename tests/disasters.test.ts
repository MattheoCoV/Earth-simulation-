import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { burnCamps, tellAnomalies } from '../src/society/disasters';
import { dailyDisease } from '../src/society/disease';

describe('catastrophes', () => {
  const sim = new Simulation(11, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const W = sim.world.width;

  it('des sécheresses et des hivers terribles naissent au fil des années', () => {
    const kinds = new Set<string>();
    let dryAtCenter = 1;
    for (let d = 0; d < 360 * 30; d += 7) {
      sim.anomalies.weekly(d, 7);
      for (const a of sim.anomalies.started) kinds.add(a.kind);
      for (const a of sim.anomalies.list) if (a.kind === 'secheresse') dryAtCenter = Math.min(dryAtCenter, sim.anomalies.rainMul[a.y * W + a.x]);
    }
    expect(kinds.has('secheresse')).toBe(true);
    expect(kinds.has('froid')).toBe(true);
    expect(dryAtCenter).toBeLessThan(0.4);
  });

  it('pendant une sécheresse, les petits cours d’eau tarissent mais pas les grandes rivières', () => {
    const W2 = sim.world.width;
    const fw = sim.world.freshwater;
    let small = -1, big = -1;
    for (let i = 0; i < fw.length && (small < 0 || big < 0); i++) {
      if (sim.world.elevation[i] < 0) continue;
      if (small < 0 && fw[i] >= 50 && fw[i] < 80) small = i;
      if (big < 0 && fw[i] >= 160) big = i;
    }
    sim.anomalies.rainMul.fill(1);
    sim.anomalies.rainMul[small] = 0.05;
    if (big >= 0) sim.anomalies.rainMul[big] = 0.05;
    sim.climate.update(400);
    expect(sim.climate.water[small]).toBeLessThan(fw[small] * 0.5);
    if (big >= 0) expect(sim.climate.water[big]).toBe(fw[big]);
    void W2;
  });

  it('un incendie qui atteint le camp détruit abris, réserves et champ', () => {
    const t = p.tribes[0];
    t.shelter = 1;
    t.store = 5;
    t.field = 1;
    t.crop = 0.5;
    const tile = Math.floor(t.campY) * W + Math.floor(t.campX);
    sim.fire.flame[tile] = 1;
    sim.fire.active.push(tile);
    burnCamps(p, sim.fire, sim.chronicle, 1e5, W, sim.world.height);
    expect(t.shelter).toBe(0);
    expect(t.store).toBeLessThan(2);
    expect(t.field).toBe(0);
    expect(sim.chronicle.events.some((e) => e.text.includes(`L'incendie atteint le camp de la tribu ${t.name}`))).toBe(true);
  });

  it('une fièvre passe dans la tribu puis s’en va, et la tribu en reste protégée', () => {
    const t = p.tribes[1];
    const rng = new Rng(3);
    t.plague = 1;
    p.sick[p.members[t.id][0]] = 1;
    let caught = 0;
    for (let d = 0; d < 200 && t.plague; d++) {
      dailyDisease(p, rng, sim.chronicle, 2e5 + d * 24);
      caught = Math.max(caught, p.members[t.id].filter((i) => p.sick[i] !== 0).length);
    }
    expect(caught).toBeGreaterThan(1);
    expect(t.plague).toBe(0);
    expect(t.immuneUntil).toBeGreaterThan(2e5);
    expect(sim.chronicle.events.some((e) => e.text.includes('La fièvre quitte'))).toBe(true);
  });

  it('une même sécheresse sur plusieurs villages ne fait qu’une ligne, au début comme à la fin', () => {
    const sim = new Simulation(5, 256, 128), p = sim.people, near = p.tribes.filter((t) => t.population > 0);
    expect(near.length).toBeGreaterThan(2);
    near.forEach((t, k) => ((t.campX = near[0].campX + 0.3 * k), (t.campY = near[0].campY)));
    sim.anomalies.list.length = 0;
    sim.anomalies.summon('secheresse', near[0].campX, near[0].campY, 100);
    const said = () => sim.chronicle.events.map((e) => e.text).filter((t) => /sécheresse/.test(t));
    tellAnomalies(p, sim.anomalies, sim.chronicle, 160 * 24, 160);
    expect(said().length).toBe(1);
    expect(said()[0]).toMatch(/frappe toute une région, chez les tribus .+, .+ et .+ : la pluie/);
    near[2].deaths += 3;
    sim.anomalies.list.length = 0;
    tellAnomalies(p, sim.anomalies, sim.chronicle, 260 * 24, 260);
    expect(said().length).toBe(2);
    expect(said()[1]).toMatch(/La pluie revient enfin .+ Elle a coûté la vie à 3 personnes\./);
    expect(near.every((t) => t.hardship.length === 0)).toBe(true);
  });
});
