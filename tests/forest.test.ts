import { describe, expect, it } from 'vitest';
import { FireFirst, tileAt } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { dailyForest, fell, soilLoss, woodAbout } from '../src/society/forest';
import { enact } from '../src/society/laws';
import { around } from '../src/society/materials';

function woods() {
  const sim = new Simulation(3, 256, 128), { people: p, world, climate, chronicle, rng } = sim;
  p.refreshMembers();
  const [A, B] = p.tribes;
  Object.assign(A, { fireFirsts: A.fireFirsts | FireFirst.Village, campX: 100.5, campY: 60.5, population: 900, wood: 200 });
  world.wood.fill(0);
  for (let y = 50; y < 72; y++) for (let x = 88; x < 114; x++) (world.wood[y * 256 + x] = 200), (world.elevation[y * 256 + x] = 100 + 60 * (x % 2));
  climate.rain.fill(0.6);
  climate.temperature.fill(15);
  let day = 7;
  const months = (n: number) => {
    for (let k = 0; k < n; k++) dailyForest(p, world, climate, rng, chronicle, day * 24, day), (day += 30);
  };
  return { sim, p, world, climate, rng, A, B, months, at: (x: number, y: number) => world.wood[y * 256 + x], told: (s: string) => chronicle.events.filter((e) => e.text.includes(s)).length };
}

describe('la forêt', () => {
  it('recule autour d’une grande ville, d’abord au plus près, et le bois vient de plus loin', () => {
    const { world, A, months, at, told } = woods();
    months(1);
    const near = A.nearWood;
    expect(near).toBeGreaterThan(0.6);
    months(12 * 20);
    expect(world.forest![60 * 256 + 101]).toBe(200);
    expect(at(101, 60)).toBeLessThan(80);
    expect(at(106, 60)).toBeGreaterThan(at(101, 60));
    expect(A.nearWood).toBeLessThan(near - 0.15);
    expect(around(world, A, 'wood')).toBeCloseTo(A.nearWood);
    expect(A.bare).toBeGreaterThan(0.4);
    expect(soilLoss(A)).toBeLessThan(0.95);
    expect(told('souches') + told('fagot')).toBeGreaterThan(0);
  });

  it('un hameau de vingt personnes ne vide pas ses bois', () => {
    const { A, months } = woods();
    A.population = 40;
    months(12 * 15);
    expect(A.bare).toBeLessThan(0.15);
    expect(A.nearWood).toBeGreaterThan(0.6);
  });

  it('repousse quand le village a disparu, et plus vite quand on épargne les souches', () => {
    const { sim, p, A, months, at } = woods();
    months(12 * 8);
    const cut = at(101, 60);
    A.population = 0;
    months(12 * 15);
    expect(at(101, 60)).toBeGreaterThan(cut + 30);
    // Deux villages pareils : celui qui a la loi garde plus de bois.
    const other = woods();
    enact(other.p, other.A, 'foret', other.sim.chronicle, 0);
    other.months(12 * 8);
    expect(woodAbout(other.p, other.A, other.world)).toBeGreaterThan(woodAbout(p, A, sim.world) - 1);
    expect(other.at(101, 60)).toBeGreaterThan(cut);
  });

  it('on ne coupe pas chez les autres', () => {
    const { p, world, rng, A, B, at } = woods();
    p.land = { holder: (tile: number) => (tile % 256 > 100 ? B.id : A.id) } as never;
    fell(p, A, world, A.campX, A.campY, 3000, rng);
    expect(at(102, 60)).toBe(200);
    expect(at(99, 60)).toBeLessThan(200);
  });

  it('sur des pentes nues, les grosses pluies font sortir la rivière', () => {
    const { climate, world, A, months, told } = woods();
    // Toutes les pentes sont déjà coupées.
    world.forest = world.wood.slice();
    for (let k = 0; k < world.wood.length; k++) world.wood[k] *= 0.15;
    Object.assign(A, { canalAt: { tile: tileAt({ width: 256, height: 128 } as never, 100, 60), x: 0, y: 0.5 }, canal: 1, salt: 0.6, crop: 1, field: 10, homes: 40 });
    climate.rain.fill(0.9);
    for (let k = 0; k < 40 && !told('sort de son lit'); k++) months(12);
    expect(told('sort de son lit')).toBe(1);
    expect(A.canal).toBeLessThan(1);
    expect(A.salt).toBeLessThan(0.6);
    expect(A.homes).toBeLessThan(40);
  });
});
