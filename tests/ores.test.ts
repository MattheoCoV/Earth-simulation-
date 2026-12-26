import { describe, expect, it } from 'vitest';
import { packPeople, tileAt } from '../src/agents/people';
import { front } from './front';
import { endWar } from '../src/society/diplomacy';
import { dailyNeeds, lacks, richness } from '../src/society/needs';
import { ORES, findLodes, missingOre, oreAt, oreMap, saltDay } from '../src/society/ores';
import { Territory } from '../src/society/territory';
import { forgeArms } from '../src/society/war';
import { dailyStore } from '../src/mind/store';
import { drawOres } from '../src/render/ores';
import { stockBlock } from '../src/ui/stock';

/** Trois villages en paix, sans aucun gisement à portée : c'est le test qui les pose. */
function country() {
  const f = front(60, 60);
  const { p, world, A, B, C } = f;
  endWar(A, B, 0);
  const map = oreMap(world);
  map.fill(0);
  p.land = new Territory(world.width * world.height);
  for (const X of [A, B, C]) {
    X.memory = {};
    X.truce = {};
    X.arms = 0;
    X.ores = { copper: 0, tin: 0, iron: 0, salt: 0 };
    for (const Y of [A, B, C]) if (X !== Y) X.relations[Y.id] = 0.3;
    for (const i of p.members[X.id]) (p.hunger[i] = 0.1), (p.thirst[i] = 0.1), (p.clothes[i] = 1), (p.sociability[i] = 1), (p.generosity[i] = 0.9), (p.caution[i] = 0.9);
  }
  const mark = (x: number, y: number, ore: (typeof ORES)[number]) => (map[tileAt(world, x, y)] = ORES.indexOf(ore) + 1);
  const pass = (days: number, each?: () => void) => {
    for (let d = 0; d < days; d++) each?.(), dailyNeeds(p, world, f.sim.climate, f.sim.rng, f.sim.chronicle, d * 24, d);
  };
  return { ...f, map, mark, pass };
}

describe('gisements', () => {
  it('l’étain est rare, le fer est commun, et la mer n’a pas de mine', () => {
    const { world } = front(40, 40);
    const map = oreMap(world), count = ORES.map((_, k) => map.reduce((s, v) => s + (v === k + 1 ? 1 : 0), 0));
    const [copper, tin, iron, salt] = count;
    expect(tin).toBeGreaterThan(0);
    expect(salt).toBeGreaterThan(0);
    expect(copper).toBeGreaterThan(tin);
    expect(iron).toBeGreaterThan(copper);
    for (let i = 0; i < map.length; i++) if (world.elevation[i] < 0) expect(map[i]).toBe(0);
  });

  it('une arme de bronze mange neuf parts de cuivre pour une d’étain', () => {
    const { A } = country();
    A.ores.copper = A.ores.tin = 10;
    for (let k = 0; k < 400; k++) forgeArms(A);
    expect(A.arms).toBeGreaterThan(3);
    expect(10 - A.ores.copper).toBeCloseTo(0.9 * A.arms, 5);
    expect(10 - A.ores.tin).toBeCloseTo(0.1 * A.arms, 5);
  });

  it('une mine se voit à trois cases, pas plus loin, ou là où l’on a un hameau', () => {
    const { world, A, mark } = country();
    mark(A.campX + 2, A.campY, 'copper');
    mark(A.campX + 6, A.campY, 'tin');
    expect(findLodes(world, A)).toEqual(['copper']);
    A.hamlets = [{ tile: tileAt(world, A.campX + 6, A.campY), x: 0, y: 0, need: 'métal', since: 0, from: -1, ore: 'tin', hands: 1 }];
    expect(findLodes(world, A)).toEqual(['copper', 'tin']);
  });
});

describe('le métal et le sel comme besoins', () => {
  it('des forges sans étain en demandent à qui a la mine, et se remettent à travailler', () => {
    const { sim, p, world, A, B, C, mark, pass, told } = country();
    mark(A.campX, A.campY, 'copper');
    mark(B.campX, B.campY, 'tin');
    for (const X of [A, B, C]) X.ores.salt = 1000;
    pass(1);
    A.lodes = findLodes(world, A);
    expect(missingOre(A)).toBe('tin');
    expect(lacks(p, A, world, sim.climate).métal).toBeGreaterThan(0.4);
    expect(richness('métal', A, tileAt(world, B.campX, B.campY), world, sim.climate)).toBeGreaterThan(0.5);
    pass(25);
    expect(A.answers.métal).toMatchObject({ way: 'échanger', target: B.id });
    pass(40);
    expect(A.ores.tin).toBeGreaterThan(0.4);
    expect(told('de l’étain pour ses forges')).toBe(true);
  });

  it('un village seul fonde un hameau de mineurs, qui rapporte du sel', () => {
    const { p, world, A, B, C, pass } = country();
    for (const X of [B, C]) (X.population = 0), (p.members[X.id] = []);
    for (const i of p.members[A.id]) p.clothes[i] = 1;
    A.arms = 1000;
    // Du sel partout sauf à portée du village.
    const map = oreMap(world);
    for (let i = 0; i < map.length; i++) if (world.elevation[i] >= 0 && Math.hypot((i % world.width) + 0.5 - A.campX, Math.floor(i / world.width) + 0.5 - A.campY) > 4.5) map[i] = 4;
    pass(150);
    for (const h of A.hamlets) h.hands = 1;
    pass(60);
    const mine = A.hamlets.find((h) => h.need === 'sel');
    expect(mine).toBeDefined();
    expect(oreAt(world, mine!.tile)).toBe('salt');
    expect(A.ores.salt).toBeGreaterThan(5);
  });

  it('la viande salée se garde bien plus longtemps', () => {
    const left = (salt: number) => {
      const { sim, p, A } = country();
      A.store = 100;
      for (let d = 0; d < 30; d++) (A.ores.salt = salt), dailyStore(p, sim.chronicle, d * 24, d);
      return A.store;
    };
    expect(left(1000)).toBeGreaterThan(left(0) * 1.2);
    const { A } = country();
    A.store = 0;
    A.ores.salt = 0;
    expect(saltDay(A)).toBe(1);
  });

  it('la fiche montre la mine et ce qui manque', () => {
    const { p, A } = country();
    A.lodes = ['copper'];
    A.ores.copper = 12;
    const html = stockBlock(packPeople(p).tribes[A.id], null);
    expect(html).toMatch(/Cuivre<\/span><b>12 lingots/);
    expect(html).toContain('Il y a une mine sur ses terres');
    expect(html).toContain('Il manque de l’étain');
  });
});

it('la carte des ressources ne dessine que ce qui est à l’écran', () => {
  const { world } = country();
  const map = oreMap(world);
  map.fill(0);
  map[20 * world.width + 30] = 1;
  map[90 * world.width + 200] = 1;
  let shapes = 0;
  const ctx = new Proxy({}, { get: (_, k) => (k === 'closePath' ? () => shapes++ : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
  const cam = { cx: 30, cy: 20, zoom: 40, viewW: 400, viewH: 400 } as never;
  drawOres(ctx, (x, y) => [200 + (x - 30) * 40, 200 + (y - 20) * 40], cam, world);
  expect(shapes).toBe(1);
});
