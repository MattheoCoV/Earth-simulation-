import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { loadSim } from '../src/core/save';
import { Rng } from '../src/core/rng';
import { fieldMax } from '../src/mind/farm';
import { EACH, feedCattle, heldLand, raiseCattle, richTable, stalls, thrift } from '../src/modern/cattle';
import { modernView } from '../src/modern/view';
import { fieldPlan } from '../src/render/fields';
import { amble, grazers, isMeadow } from '../src/render/meadows';
import { RATION } from '../src/society/ration';
import { waterways } from '../src/world/waterways';
import { packPeople } from '../src/agents/people';

const open = (name: string) => loadSim(new Uint8Array(gunzipSync(readFileSync(`public/planetes/${name}.planete`))), true).sim;
const sim = open('monde-moderne'), p = sim.people, t = p.tribes.filter((o) => o.modern.open).sort((a, b) => b.population - a.population)[0];
/** Une ville qui sait nourrir ses bêtes, avec tant de jours de grain. */
function ready(days: number, cattle = 0) {
  Object.assign(t.modern.known, { selection: 1, engrais: 1, tracteur: 1 });
  delete t.modern.known.cuve;
  t.modern.cattle = cattle;
  t.besieged = -1;
  t.reserved = 0;
  t.grain = days * RATION * t.population;
}
const months = (n: number) => {
  const rng = new Rng(4);
  for (let k = 0; k < n; k++) {
    for (let d = 0; d < 30; d++) feedCattle(t);
    raiseCattle(p, t, rng, sim.chronicle, sim.tick);
  }
};

describe('les bêtes des fermes', () => {
  it('se multiplient quand les greniers débordent, et mangent ce qui se perdait', () => {
    ready(2500);
    const before = t.grain;
    months(24);
    expect(t.modern.cattle).toBeGreaterThan(0.5 * EACH * t.population);
    expect(t.modern.cattle).toBeLessThanOrEqual(stalls(t));
    expect(t.grain).toBeLessThan(0.9 * before);
    expect(richTable(t)).toBeGreaterThan(0.5);
    expect(t.modern.told).toContain('etables');
  });

  it('ne prennent jamais le grain des gens : une ville sans réserve n’en élève pas', () => {
    ready(120);
    months(12);
    expect(t.modern.cattle).toBe(0);
    expect(t.grain).toBeCloseTo(120 * RATION * t.population, 3);
  });

  it('sont abattues et mangées quand le grain manque ou que l’ennemi est aux portes', () => {
    ready(20, 200);
    t.store = 0;
    feedCattle(t);
    raiseCattle(p, t, new Rng(1), sim.chronicle, sim.tick);
    expect(t.modern.cattle).toBeLessThan(200);
    ready(2500, 200);
    t.besieged = 1;
    const store = t.store;
    months(4);
    expect(t.modern.cattle).toBeLessThan(40);
    expect(t.store).toBeGreaterThan(store);
    t.besieged = -1;
  });

  it('occupent les terres que l’on ne sème plus', () => {
    ready(300);
    const all = fieldMax(t);
    expect(thrift(t)).toBe(1);
    ready(2000);
    expect(fieldMax(t)).toBeLessThan(0.6 * all);
    expect(fieldMax(t)).toBeGreaterThan(0.5 * all);
    t.modern.cattle = 100;
    expect(heldLand(t)).toBeGreaterThan(t.field + 200);
  });

  it('ne changent rien avant les temps modernes', () => {
    const old = open('temps-des-chateaux'), o = old.people.tribes.find((q) => q.population > 50)!;
    o.grain = 5000 * o.population;
    expect(thrift(o)).toBe(1);
    expect(stalls(o)).toBe(0);
    expect(richTable(o)).toBe(0);
    expect(modernView(old.people, o, old.tick).meadow).toBe(0);
  });

  it('paissent dans des prés, sur les dernières terres défrichées, sans sortir de leur champ', () => {
    ready(2500, stalls(t));
    const v = packPeople(p, undefined, sim.tick), mine = v.tribes[t.id], waters = waterways(sim.world), plan = fieldPlan(mine, v.tribes, waters, v.monuments);
    expect(mine.modern.meadow).toBeGreaterThan(0.9);
    const fields = plan.plots.filter((q) => isMeadow(mine, q));
    expect(fields.length).toBeGreaterThan(0);
    // Les prés prennent les dernières terres, jamais la moitié de ce qui nourrit la ville.
    const land = (list: typeof fields) => list.reduce((s, q) => s + q.quads.length, 0);
    expect(land(fields)).toBeLessThan(0.5 * land(plan.plots));
    const list = grazers(mine, plan);
    expect(list.length).toBeGreaterThan(fields.length);
    for (const g of list) {
      const near = Math.min(...fields.flatMap((q) => Array.from({ length: q.verts.length >> 1 }, (_, k) => Math.hypot(q.verts[2 * k] - g.x, q.verts[2 * k + 1] - g.y))));
      expect(near).toBeLessThan(0.1);
      const [x, y] = amble(g, 12345);
      expect(Math.hypot(x - g.x, y - g.y)).toBeLessThan(0.02);
    }
  });
});
