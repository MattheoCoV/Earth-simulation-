import { describe, expect, it } from 'vitest';
import { FireFirst, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { hasLaw, monthlyLaws } from '../src/society/laws';
import { cutAqueduct, dailyWater, dryness, feverOdds, infantToll, intake, irrigation, pipedWater, raiseWaterwork, spring, upstream, wantsAqueduct, wantsCanal, wantsDrains, waterView, watered } from '../src/society/water';
import { waterways } from '../src/world/waterways';

/** Deux villages au bord de la même rivière, dans un pays sec : le premier plus haut. */
function valley() {
  const sim = new Simulation(3, 256, 128), { people: p, world, climate, chronicle, rng } = sim;
  const [A, B] = p.tribes;
  const waters = waterways(world);
  for (const X of [A, B]) Object.assign(X, { fireFirsts: X.fireFirsts | FireFirst.Village, reach: 0.4, population: 120, grain: 5000 }), X.found.push('canal', 'drain', 'aqueduct');
  // Une longue rivière de pays sec : on suit l'eau de case en case.
  let placed = false;
  for (const r of waters.rivers) {
    const at = (t: Tribe, x: number, y: number) => Object.assign(t, { campX: x + 0.6, campY: y });
    at(A, r.points[0], r.points[1]);
    if (dryness(world, A) < 0.6) continue;
    A.canalAt = intake(world, A);
    if (!A.canalAt) continue;
    for (const q of waters.rivers) {
      at(B, q.points[0], q.points[1]);
      if (Math.hypot(B.campX - A.campX, B.campY - A.campY) < 3) continue;
      B.canalAt = intake(world, B);
      if (B.canalAt && upstream(world, A, B) && !upstream(world, B, A)) {
        placed = true;
        break;
      }
    }
    if (placed) break;
  }
  expect(placed).toBe(true);
  climate.water.fill(100);
  climate.temperature.fill(26);
  let day = 0;
  const days = (n: number) => {
    for (let k = 0; k < n; k++) dailyWater(p, world, climate, rng, chronicle, ++day * 24, day);
  };
  const told = (s: string) => chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, world, climate, A, B, days, told };
}

describe('l’eau des champs', () => {
  it('beaucoup de bras creusent un canal ; il arrose les champs, puis s’envase si personne ne le cure', () => {
    const { sim, world, climate, A, days, told } = valley();
    expect(wantsCanal(A)).toBe(true);
    expect(irrigation(A, world)).toBe(0);
    A.site = 'canal';
    for (let h = 0; h < 9000 && A.site === 'canal'; h++) raiseWaterwork(A, sim.chronicle, h);
    expect(A.canal).toBe(1);
    expect(told('court entre les champs')).toBe(true);
    days(1);
    expect(irrigation(A, world)).toBeGreaterThan(0.7);
    // Sans pluie, le champ pousse quand même.
    expect(watered(A, 0.1)).toBeGreaterThan(0.7);
    climate.water.fill(5);
    days(1);
    expect(irrigation(A, world)).toBe(0);
    expect(watered(A, 0.1)).toBe(0.1);
    climate.water.fill(100);
    days(1200);
    expect(A.canal).toBe(0);
    expect(told('la vase les a comblés')).toBe(true);
  });

  it('dans un pays chaud et sec, le sel remonte ; la terre qu’on laisse reposer se remet', () => {
    const { A, world, days, told } = valley();
    const years = (n: number) => {
      for (let k = 0; k < n * 12; k++) (A.canal = 1), days(30);
    };
    A.resting = false;
    for (const i of [A.chief]) if (i >= 0) A.chief = -1;
    years(1);
    const fresh = irrigation(A, world);
    A.salt = 0.5;
    years(1);
    expect(told('Une croûte blanche')).toBe(true);
    expect(irrigation(A, world)).toBeLessThan(0.75 * fresh);
    A.resting = true;
    const salt = A.salt;
    A.wants.nourriture = 0;
    days(300);
    expect(A.salt).toBeLessThan(salt);
  });

  it('par temps sec, ceux d’aval en veulent à ceux d’amont, et une loi finit par régler l’entretien', () => {
    const { sim, p, A, B, days, told } = valley();
    A.canal = B.canal = 1;
    days(35);
    expect(B.memory[A.id]?.some((m) => m.key === 'eau') ?? false).toBe(false);
    B.hardship = [{ id: 1, kind: 'secheresse', deaths: 0 }];
    A.canal = B.canal = 1;
    days(35);
    expect(B.memory[A.id].some((m) => m.key === 'eau' && m.w < 0)).toBe(true);
    expect(A.memory[B.id]?.some((m) => m.key === 'eau') ?? false).toBe(false);
    expect(told('En amont')).toBe(true);

    expect(A.wrongs.eau).toBeGreaterThan(0);
    Object.assign(A, { hall: 1, hallKind: 'temple', wrongs: { eau: 1.5 }, rule: 'citoyens' });
    A.found.push('writing');
    p.refreshMembers();
    p.job[p.members[A.id][0]] = 6;
    for (let k = 0; k < 60 && !hasLaw(A, 'eau'); k++) monthlyLaws(p, A, sim.rng, sim.chronicle, 1e6 + k * 720);
    expect(hasLaw(A, 'eau')).toBe(true);
  });
});

describe('l’eau de la cité', () => {
  it('beaucoup de monde salit les rues ; des égouts font reculer la fièvre', () => {
    const { sim, A, B, days, told } = valley();
    Object.assign(A, { population: 320, wall: 1, city: 'Ur' });
    B.population = 60;
    days(400);
    expect(A.filth).toBeGreaterThan(0.7);
    expect(B.filth).toBeLessThan(0.05);
    expect(feverOdds(A)).toBeGreaterThan(1.4 * feverOdds(B));
    expect(infantToll(A)).toBeGreaterThan(1.3);
    expect(wantsDrains(A)).toBe(true);
    A.site = 'égouts';
    for (let h = 0; h < 60000 && A.site === 'égouts'; h++) raiseWaterwork(A, sim.chronicle, h);
    expect(told('la cité a des égouts')).toBe(true);
    days(400);
    expect(A.filth).toBeLessThan(0.4);
    expect(feverOdds(A)).toBeLessThan(feverOdds(B));
    expect(waterView(A).drains).toBeGreaterThan(0.8);
  });

  it('un aqueduc descend d’une source plus haute ; un assiégeant peut le couper', () => {
    const { sim, world, A, B, told } = valley();
    let found = false;
    for (let y = 20; y < 110 && !found; y += 2)
      for (let x = 0; x < 256 && !found; x += 2) {
        if (world.elevation[y * 256 + x] < 0) continue;
        Object.assign(A, { campX: x + 0.5, campY: y + 0.5 });
        const s = spring(world, A);
        if (!s) continue;
        found = true;
        expect(world.elevation[s.tile]).toBeGreaterThan(world.elevation[y * 256 + x]);
        A.springAt = s;
      }
    expect(found).toBe(true);
    Object.assign(A, { population: 220, city: 'Ur' });
    expect(wantsAqueduct(A)).toBe(true);
    A.site = 'aqueduc';
    for (let h = 0; h < 110000 && A.site === 'aqueduc'; h++) raiseWaterwork(A, sim.chronicle, h);
    expect(pipedWater(A)).toBe(true);
    cutAqueduct(B, A, sim.chronicle, 1);
    expect(pipedWater(A)).toBe(false);
    expect(told('coupe l\'aqueduc d\'Ur')).toBe(true);
  });
});
