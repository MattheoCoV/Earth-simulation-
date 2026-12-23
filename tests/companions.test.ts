import { describe, expect, it } from 'vitest';
import { FireFirst, type Tribe } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { Simulation } from '../src/core/simulation';
import { buryWithDog, dailyCompanions, gnawed, pack, shareCompanions } from '../src/society/companions';
import { Biome } from '../src/world/biomes';

/** Une tribu de `n` personnes, avec de quoi manger, dans une prairie giboyeuse. */
function band(n: number, village = false) {
  const sim = new Simulation(4, 128, 64);
  const p = sim.people, rng = new Rng(4), W = sim.world.width;
  sim.step();
  for (const o of p.tribes.slice(1)) o.population = 0;
  const t = p.tribes[0];
  while (t.population < n) p.add(t, t.campX, t.campY, 18 + rng.int(20), rng.int(2), 'Aîn', rng);
  if (village) t.fireFirsts |= FireFirst.Village;
  p.refreshMembers();
  const tile = Math.floor(t.campY) * W + Math.floor(t.campX);
  sim.world.biome[tile] = Biome.Grassland;
  const live = (years: number, each: () => void, game = 0.8) => {
    for (let d = 0; d < years * 360; d++) {
      sim.climate.game[tile] = game;
      for (const i of p.members[t.id]) p.hunger[i] = 0.2;
      each();
      dailyCompanions(p, sim.world, sim.climate, rng, sim.chronicle, d * 24, d);
    }
  };
  return { sim, p, t, live };
}
const said = (sim: Simulation, re: RegExp) => sim.chronicle.events.filter((e) => re.test(e.text)).length;

describe('Le chien, la souris et le chat', () => {
  it('des loups s’habituent au camp, puis quelqu’un garde un louveteau, et une seule fois la chronique le raconte', () => {
    const { sim, t, live } = band(35);
    live(3, () => (t.store = 20));
    expect(t.dogs).toBe(0);
    expect(t.wolves).toBeGreaterThan(0.1);
    live(80, () => (t.store = 20));
    expect(t.dogs).toBeGreaterThan(3);
    expect(t.dogs).toBeLessThan(9);
    expect(pack(t)).toBeGreaterThan(0.9);
    expect(said(sim, /premier chien/)).toBe(1);
  });

  it('sans gibier, aucun loup ne suit personne', () => {
    const { t, live } = band(35);
    live(40, () => (t.store = 0), 0.05);
    expect(t.dogs).toBe(0);
  });

  it('le grain attire les souris, les souris attirent un chat, et le grain se garde mieux', () => {
    const { t, live } = band(90, true);
    t.dogs = 5;
    live(1, () => ((t.grain = 2400), (t.cats = 0)));
    const before = gnawed(t);
    expect(t.mice).toBeGreaterThan(0.6);
    live(12, () => (t.grain = 2400));
    expect(t.cats).toBeGreaterThan(2);
    expect(gnawed(t)).toBeLessThan(before - 0.2);
  });

  it('ceux qui partent emmènent leurs chiens, et l’on enterre un chien avec quelqu’un que l’on aimait', () => {
    const { sim, p, t } = band(40);
    const other = { ...t, dogs: 0, cats: 0, petsTold: 0 } as Tribe;
    t.dogs = 6;
    shareCompanions(t, other, 0.4);
    expect(other.dogs).toBe(2);
    expect(t.dogs).toBe(4);
    t.found.push('burial');
    const i = p.members[t.id][0];
    p.age[i] = 50;
    p.prestige[i] = 2;
    buryWithDog(p, i, t, sim.chronicle, sim.tick);
    buryWithDog(p, i, t, sim.chronicle, sim.tick);
    expect(t.dogs).toBe(3);
    expect(said(sim, /ne quitte plus sa tombe/)).toBe(1);
  });
});
