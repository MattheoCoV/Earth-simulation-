import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { burningHomes, hasTiles } from '../src/render/cityfire';
import { villagePlan } from '../src/render/village';
import { dailyCityFire, light, singed, tiled } from '../src/society/cityfire';
import { waterways } from '../src/world/waterways';

/** Une case de l’intérieur des terres. */
const LAND = (({ world }) => world.coastDistance.findIndex((d, i) => d > 6 && !!waterways(world).campSpot(i)))(new Simulation(3, 256, 128));

function town(homes = 100, over = {}) {
  const sim = new Simulation(3, 256, 128), { people: p, world, climate, chronicle, rng } = sim;
  p.refreshMembers();
  const [A] = p.tribes;
  // Sur la terre ferme : dans la mer, une ville n’aurait pas une maison.
  const [campX, campY] = waterways(world).campSpot(LAND)!;
  Object.assign(A, { fireFirsts: A.fireFirsts | FireFirst.Village, campX, campY, population: homes * 5, homes, grain: 500 * homes, granary: 1, city: 'Bral', wood: 100, clay: 100, ...over });
  climate.rain.fill(0.1);
  climate.temperature.fill(25);
  climate.water.fill(40);
  let day = 0;
  const days = (n: number) => {
    for (let k = 0; k < n; k++) dailyCityFire(p, world, climate, rng, chronicle, ++day * 24, day);
  };
  /** Combien de maisons emporte un feu, en moyenne sur plusieurs essais. */
  const toll = (tries = 12) => {
    let lost = 0;
    for (let k = 0; k < tries; k++) {
      Object.assign(A, { homes, tileRoofs: (over as { tileRoofs?: number }).tileRoofs ?? 0, blaze: 0 });
      light(A, 0.4, day * 24);
      for (let d = 0; d < 40 && A.blaze > 0; d++) days(1);
      lost += homes - A.homes;
    }
    return lost / tries;
  };
  return { sim, p, A, days, toll, today: () => day * 24, told: (s: string) => chronicle.events.filter((e) => e.text.includes(s)).length };
}

describe('les villes brûlent', () => {
  it('le feu saute de toit en toit, puis s’éteint, et la chronique compte les maisons', () => {
    const { A, days, told, today } = town();
    light(A, 0.6, 0);
    days(40);
    expect(A.blaze).toBe(0);
    expect(A.homes).toBeLessThan(96);
    expect(A.homes).toBeGreaterThan(5);
    expect(told('Le feu s\'éteint enfin')).toBe(1);
    expect(singed(A, today())).toBe(true);
    expect(A.wrongs.feu).toBeGreaterThan(0.3);
  });

  it('fait bien plus de dégâts dans une grande ville de paille que chez des paysans ou sous des tuiles', () => {
    const straw = town().toll();
    expect(straw).toBeGreaterThan(12);
    expect(town(12).toll() / 12).toBeLessThan(straw / 100);
    expect(town(100, { tileRoofs: 95 }).toll()).toBeLessThan(0.4 * straw);
    expect(town(100, { aqueduct: 1, well: true }).toll()).toBeLessThan(straw);
  });

  it('un village qui sait cuire des tuiles s’en couvre, plus vite après un feu, et cela lui coûte de l’argile et du bois', () => {
    const calm = town(60), burnt = town(60);
    for (const c of [calm, burnt]) {
      c.A.found.push('tile');
      if (c === burnt) c.A.lastBlaze = 0;
      for (let k = 0; k < 36; k++) Object.assign(c.A, { clay: 50, wood: 50, blaze: 0, homes: 60 }), c.days(30);
    }
    expect(tiled(calm.A)).toBeGreaterThan(0.05);
    expect(tiled(burnt.A)).toBeGreaterThan(2 * tiled(calm.A));
    Object.assign(burnt.A, { clay: 50, wood: 50, tileRoofs: 0 });
    burnt.days(30);
    expect(burnt.A.clay).toBeLessThan(50);
    expect(burnt.A.wood).toBeLessThan(50);
    Object.assign(burnt.A, { clay: 0, tileRoofs: 0 });
    burnt.days(30);
    expect(burnt.A.tileRoofs).toBe(0);
  });

  it('se voit : un quartier en flammes, et les toits rouges qui se multiplient', () => {
    const { sim, A } = town();
    const t = { ...A, village: true, farms: [], culture: { ...A.culture, tradition: 'longue' as const } };
    const plan = villagePlan(t, waterways(sim.world));
    const some = burningHomes(t, plan, 0.3), more = burningHomes(t, plan, 1);
    expect(some.length).toBeGreaterThan(3);
    expect(more.length).toBeGreaterThan(some.length);
    expect(more.length).toBeLessThan(plan.homes.length);
    const red = (tiles: number) => plan.homes.filter((_, n) => hasTiles({ id: 1, tiles }, n)).length;
    expect(red(0)).toBe(0);
    expect(red(1)).toBe(plan.homes.length);
    expect(red(0.5)).toBeGreaterThan(red(0.2));
  });
});
