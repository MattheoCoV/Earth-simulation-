import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { loadSim } from '../src/core/save';
import { motherAway } from '../src/society/country';
import { Job } from '../src/society/trades';

it('les enfants d’une grande ville rentrent dormir chez eux, que l’école soit loin ou que leur mère travaille à la mine', () => {
  const { sim } = loadSim(new Uint8Array(gunzipSync(readFileSync('public/planetes/monde-moderne.planete')))), p = sim.people;
  const city = p.tribes.reduce((a, b) => (b.population > a.population ? b : a));
  const kids = () => Array.from({ length: p.count }, (_, i) => i).filter((i) => p.alive[i] && p.tribe[i] === city.id && p.age[i] < 14 && p.army[i] < 0);
  let outside = 0, all = 0;
  for (let h = 0; h < 4 * 24; h++) {
    sim.step();
    // (Le premier jour, chacun finit ce qu'il faisait.)
    if (h < 24) continue;
    for (const i of kids()) all++, (outside += /belle étoile|bord du chemin/.test(p.reason[i]) ? 1 : 0);
  }
  expect(all).toBeGreaterThan(10_000);
  expect(outside / all).toBeLessThan(0.002);
  // Une mère à l'usine de l'autre bout du pays n'y emmène pas son petit.
  const W = sim.world.width, away = kids().find((i) => p.age[i] < 6 && p.mother[i] >= 0 && p.alive[p.mother[i]] && p.tribe[p.mother[i]] === city.id && p.army[p.mother[i]] < 0)!;
  const m = p.mother[away];
  p.job[m] = Job.Worker;
  p.x[m] = (city.campX + city.reach + 0.6) % W;
  p.y[m] = city.campY;
  p.x[away] = p.x[m];
  p.y[away] = p.y[m];
  expect(motherAway(p, away, W)).toBe(true);
  p.x[m] = p.x[away] = city.campX;
  expect(motherAway(p, away, W)).toBe(false);
});
