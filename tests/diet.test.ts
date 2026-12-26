import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, packPeople } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { boltShare, dailyArms, noKit, takeKit, volley } from '../src/society/arms';
import { dailyCrown } from '../src/society/crown';
import { dailyDiet, sitsInDiet } from '../src/society/diet';
import { entrust } from '../src/society/lords';
import { submit } from '../src/society/realm';
import { Job } from '../src/society/trades';

const BLANK = saveSim(new Simulation(7));
/** Un royaume : un roi, trois seigneurs, une ville à charte. */
function realm() {
  const sim = loadSim(BLANK, true).sim, p = sim.people, [K, ...them] = p.tribes;
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  p.tribes.forEach((t, k) => {
    t.population = 0;
    t.campX = K.campX + 3 * (k % 2);
    t.campY = K.campY + 3 * (k >> 1);
    for (let j = 0; j < 100; j++) p.add(t, t.campX, t.campY, 16 + (j % 40), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = t.shelter = 1;
    t.grain = 60 * t.population;
    t.found = ['writing', 'iron'];
  });
  p.refreshMembers();
  for (const t of p.tribes) t.chief = t.ruler = t.crowned = p.members[t.id][0];
  for (const V of them) submit(p, V, K, 'conquête', 0), entrust(V, leaderOf(p, V)), (V.silver = 200), (V.chartered = V === them[0]);
  K.kingdom = K.lords = true;
  dailyCrown(p, sim.world.width, sim.rng, sim.chronicle, 0, 0);
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  let day = 0;
  const rng = new Rng(3);
  const pass = (n: number) => { for (let k = 0; k < n; k++) dailyDiet(p, rng, sim.chronicle, ++day * 24, day); };
  return { sim, p, K, them, told, pass };
}

describe('l’assemblée du royaume', () => {
  it('un roi sans argent la réunit, et les villes paient', () => {
    const { sim, p, K, them, told, pass } = realm();
    expect(K.rank).toBe('royaume');
    K.silver = 0;
    for (const V of them) V.strain = 0;
    for (let k = 0; k < 4000 && !K.diet; k++) pass(1);
    expect(told('la première assemblée du royaume')).toBe(true);
    expect(p.members[K.id].filter((i) => sitsInDiet(p, K, i, 10)).length).toBeGreaterThan(5);
    expect(packPeople(p).tribes[K.id].diet.sitting).toBeGreaterThan(0);
    const copy = loadSim(saveSim(sim), true).sim.people;
    expect(copy.tribes[K.id].diet).toBe(K.diet);
    pass(11);
    expect(K.diet).toBe(0);
    if (!told('dit non')) expect(K.silver).toBeGreaterThan(100);
  });

  it('des seigneurs en colère font signer la couronne', () => {
    const { K, them, told, pass } = realm();
    for (let k = 0; k < 6000 && !K.pledged; k++) {
      for (const V of them) V.strain = 0.8;
      K.silver = 0;
      pass(1);
    }
    expect(K.pledged).toBe(true);
    expect(told('obéit à un parchemin')).toBe(true);
    expect(them[0].strain).toBeLessThan(0.5);
  });

  it('des soldats sans solde se servent chez les gens', () => {
    const { p, K, told, pass } = realm();
    K.standing = true;
    for (const i of p.members[K.id].slice(5, 25)) p.job[i] = Job.Soldier;
    for (const t of p.tribes) t.silver = 0;
    K.dietAt = 1e9;
    pass(200);
    expect(K.standing).toBe(false);
    expect(told('Cinq mois sans solde')).toBe(true);
  });
});

describe('la poudre', () => {
  it('une ville qui la connaît finit par avoir quelques canons, pas une forêt', () => {
    const { sim, p, K, told } = realm();
    K.found.push('powder');
    K.city = 'Brol';
    K.attackedAt = 0;
    for (let d = 1; d < 5 * 360; d++) {
      K.ores.iron = 500;
      K.wood = 500;
      dailyArms(p, sim.rng, sim.chronicle, d * 24, d);
    }
    expect(K.kit.cannons).toBeGreaterThanOrEqual(1);
    expect(K.kit.cannons).toBeLessThan(4);
    expect(K.kit.guns).toBeGreaterThan(5);
    expect(told('c’est un canon')).toBe(true);
    const out = takeKit(K, 30, false);
    expect(Number.isInteger(out.cannons)).toBe(true);
    // Aucun bouclier n'arrête une balle.
    const guns = { ...noKit(), guns: 10 }, bows = { ...noKit(), bows: 10 }, shields = { ...noKit(), shields: 30 };
    expect(volley(guns, shields, 30)).toBeGreaterThan(2 * volley(bows, shields, 30));
    expect(boltShare(guns)).toBeCloseTo(1);
  });
});
