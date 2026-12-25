import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { packPeople } from '../src/agents/people';
import { loadSim } from '../src/core/save';
import { doorOf, Streets } from '../src/render/streets';
import { Gear } from '../src/society/war';
import { waterways } from '../src/world/waterways';

describe('les rues', () => {
  it('chaque maison a ses gens, et une ville qui grandit ne déménage que ceux de la maison neuve', () => {
    const full = new Array(80).fill(0);
    let moved = 0, elsewhere = 0;
    for (let key = 0; key < 4000; key++) {
      const at = doorOf(key, 80), then = doorOf(key, 81);
      full[at]++;
      if (then === at) continue;
      moved++;
      if (then !== 80) elsewhere++;
    }
    expect(Math.min(...full)).toBeGreaterThan(10);
    expect(Math.max(...full)).toBeLessThan(130);
    expect(elsewhere).toBe(0);
    expect(moved).toBeLessThan(150);
  });

  it('la nuit on est chez soi, le jour dans les rues ; la partie, elle, n’en sait rien', () => {
    const { sim } = loadSim(new Uint8Array(gunzipSync(readFileSync('public/planetes/temps-des-caravelles.planete'))));
    const { people: p, world } = sim, W = world.width, waters = waterways(world), streets = new Streets();
    const big = p.tribes.reduce((a, b) => (b.population > a.population ? b : a));
    expect(big.population).toBeGreaterThan(400);
    // Minuit et midi, à l'heure de cette ville.
    const at = (hour: number) => Array.from({ length: 24 }, (_, h) => sim.tick - (sim.tick % 24) + h).sort((a, b) => gap(a, hour) - gap(b, hour))[0];
    const gap = (tick: number, hour: number) => Math.abs((((((tick % 24) + (big.campX / W) * 24 - hour) % 24) + 36) % 24) - 12);
    const look = (tick: number) => {
      const v = packPeople(p, 0, tick), m = { x: v.x.slice(), y: v.y.slice(), vx: new Float32Array(v.id.length), vy: new Float32Array(v.id.length) };
      streets.spread(v, m, tick, tick, waters, W, 16, -1);
      const here = [...v.id.keys()].filter((k) => v.tribe[k] === big.id && Math.hypot(v.x[k] - big.campX, v.y[k] - big.campY) < 0.3);
      expect(here.length).toBeGreaterThan(100);
      const width = here.reduce((s, k) => s + Math.hypot(m.x[k] - v.x[k], m.y[k] - v.y[k]), 0) / here.length;
      return { width, indoors: here.filter((k) => v.gear[k] & Gear.Indoors).length / here.length, v, m };
    };
    const night = look(at(1)), noon = look(at(13));
    expect(night.indoors).toBeGreaterThan(0.6);
    expect(noon.indoors).toBeLessThan(night.indoors / 2);
    expect(noon.width).toBeGreaterThan(0.1);
    // Ceux qui se battent, qui marchent ou qui sont loin restent où la partie les a mis.
    for (let k = 0; k < noon.v.id.length; k++) if (noon.v.gear[k] & Gear.Armed) expect(noon.m.x[k]).toBe(noon.v.x[k]);
  });
});
