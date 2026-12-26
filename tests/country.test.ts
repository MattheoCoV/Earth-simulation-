import { describe, expect, it } from 'vitest';
import { FireFirst, dist, type People, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { Chronicle } from '../src/events/chronicle';
import { atHome, countryHome, ravage, settleCountry, visiting, watchRoads } from '../src/society/country';
import { farmMouths } from '../src/society/farms';
import { isLand } from '../src/world/world';

/** Un village de 90 personnes, dont beaucoup de familles, et deux fermes à trois cases de là. */
function village(seed = 5) {
  const sim = new Simulation(seed, 128, 64);
  const p = sim.people, W = sim.world.width, rng = new Rng(seed);
  sim.step();
  const t = p.tribes[0];
  while (t.population < 90) {
    const mum = p.add(t, t.campX, t.campY, 22 + rng.int(12), 0, 'Mère', rng), dad = p.add(t, t.campX, t.campY, 24 + rng.int(12), 1, 'Père', rng);
    p.partner[mum] = dad;
    p.partner[dad] = mum;
    for (let k = 0; k < 2; k++) p.mother[p.add(t, t.campX, t.campY, 2 + rng.int(9), k, 'Petit', rng)] = mum;
  }
  t.fireFirsts |= FireFirst.Village;
  t.homes = 20;
  // La première terre ferme à trois cases, d'un côté puis de l'autre.
  const spots: { tile: number; x: number; y: number }[] = [];
  for (let k = 0; k < 24 && spots.length < 2; k++) {
    const x = t.campX + Math.cos(k * 0.6) * 3, y = t.campY + Math.sin(k * 0.6) * 3, tile = Math.floor(y) * W + ((Math.floor(x) + W) % W);
    if (isLand(sim.world, tile) && !spots.some((s) => s.tile === tile)) spots.push({ tile, x, y });
  }
  t.farms = spots.map((s) => ({ ...s, homes: 2, hands: 0, people: 0, name: '' }));
  p.refreshMembers();
  return { sim, p, t, W, rng };
}
const residents = (p: People, t: Tribe, tile: number) => p.members[t.id].filter((i) => p.alive[i] && p.post[i] === tile);

describe('La campagne', () => {
  it('des familles entières partent vivre dans les fermes, peu à peu, et pas plus de la moitié du village', () => {
    const { p, t, W, rng } = village();
    settleCountry(p, t, W, rng);
    const first = residents(p, t, t.farms[0].tile).length + residents(p, t, t.farms[1].tile).length;
    expect(first).toBeGreaterThanOrEqual(2);
    for (let k = 0; k < 12; k++) settleCountry(p, t, W, rng);
    for (const f of t.farms) expect(residents(p, t, f.tile).length).toBeGreaterThanOrEqual(8);
    const away = p.members[t.id].filter((i) => p.post[i] >= 0);
    expect(away.length).toBeLessThanOrEqual(t.population / 2);
    for (const i of away) {
      const mate = p.partner[i], mum = p.mother[i];
      if (mate >= 0) expect(p.post[mate]).toBe(p.post[i]);
      if (p.age[i] < 14 && mum >= 0) expect(p.post[mum]).toBe(p.post[i]);
    }
  });

  it('ils font la route, vivent sur place, et la ferme ne nourrit du monde que lorsqu’ils y sont', () => {
    const { sim, p, t, W } = village();
    // Du grain, et pas de voisins : on regarde seulement où sont les gens.
    t.grain = 4000;
    for (const o of p.tribes) if (o !== t) for (const i of p.members[o.id]) (p.alive[i] = 0), o.population--;
    for (const f of t.farms) expect(f.hands).toBe(0);
    expect(farmMouths(t, sim.world)).toBe(0);
    for (let h = 0; h < 24 * 60; h++) sim.step();
    const settled = p.members[t.id].filter((i) => p.alive[i] && p.post[i] >= 0 && !visiting(p, i, sim.tick / 24));
    expect(settled.length).toBeGreaterThan(8);
    const there = settled.filter((i) => atHome(p, i, t, W, 0.7) && dist(p.x[i], p.y[i], t.campX, t.campY, W) > 1.5);
    expect(there.length / settled.length).toBeGreaterThan(0.5);
    expect(Math.max(...t.farms.map((f) => f.hands))).toBeGreaterThan(0.5);
    expect(farmMouths(t, sim.world)).toBeGreaterThan(0);
  }, 60_000);

  it('une armée approche : plus personne ne reste dans les fermes, puis chacun rentre chez soi', () => {
    const { p, t, W, rng } = village();
    for (let k = 0; k < 12; k++) settleCountry(p, t, W, rng);
    const i = residents(p, t, t.farms[0].tile)[0];
    const day = Array.from({ length: 200 }, (_, d) => d).find((d) => !visiting(p, i, d))!;
    expect(countryHome(p, i, t, day)).toBe(t.farms[0]);
    const chronicle = new Chronicle();
    watchRoads(p, (id) => id === t.id, chronicle, 100);
    expect(t.refuge).toBe(true);
    expect(countryHome(p, i, t, day)).toBeNull();
    watchRoads(p, (id) => id === t.id, chronicle, 101);
    expect(chronicle.events.filter((e) => /paysans de la tribu .* quittent leurs fermes/.test(e.text))).toHaveLength(1);
    watchRoads(p, () => false, chronicle, 200);
    expect(countryHome(p, i, t, day)).toBe(t.farms[0]);
  });

  it('les assiégeants vident les fermes et les brûlent : ils y trouvent à manger, et on ne l’oublie pas', () => {
    const { p, t, W, rng } = village();
    const A = p.tribes[1], homes = t.homes, chronicle = new Chronicle();
    let food = 0;
    for (let d = 0; d < 40; d++) food += ravage(A, t, W, rng, chronicle, 1000 + d * 24);
    expect(t.farms).toHaveLength(0);
    expect(t.homes).toBe(homes - 4);
    expect(food).toBeGreaterThan(0);
    expect(t.memory[A.id].some((m) => m.key === 'ravage' && m.w < 0)).toBe(true);
    // Racontée une fois par siège, pas à chaque ferme.
    expect(chronicle.events).toHaveLength(1);
    expect(ravage(A, t, W, rng, chronicle, 3000)).toBe(0);
  });

  it('quand leur mère part à la guerre, les tout-petits restent au village, gardés et nourris', () => {
    const { sim, p, t } = village();
    const small = p.members[t.id].filter((i) => p.age[i] < 5 && p.mother[i] >= 0);
    expect(small.length).toBeGreaterThan(5);
    const mums = new Set(small.map((i) => p.mother[i]));
    t.store = t.grain = 400;
    const away = () => {
      for (const m of mums) if (p.alive[m]) (p.army[m] = 999), (p.x[m] = t.campX + 6), (p.y[m] = t.campY);
    };
    for (let h = 0; h < 24 * 12; h++) away(), sim.step();
    const alive = small.filter((i) => p.alive[i]);
    expect(alive.length).toBeGreaterThanOrEqual(small.length - 1);
    for (const i of alive) {
      expect(atHome(p, i, t, sim.world.width, 1)).toBe(true);
      expect(p.thirst[i]).toBeLessThan(0.8);
    }
  });

  it('un petit dont la mère est à l’autre bout de la ville est gardé par une voisine, et ne meurt pas de soif', () => {
    const { sim, p, t, W } = village();
    t.grain = 4000;
    // Une grande ville : la mère est trop loin pour l'allaiter, mais pas partie au loin.
    t.reach = 1.4;
    const kid = p.members[t.id].find((i) => p.age[i] < 4 && p.mother[i] >= 0 && p.alive[p.mother[i]])!, mum = p.mother[kid];
    expect(atHome(p, kid, t, W, 0.35)).toBe(true);
    let thirst = 0;
    for (let h = 0; h < 24 * 6; h++) {
      p.x[kid] = p.targetX[kid] = t.campX + 0.5;
      p.y[kid] = t.campY;
      p.x[mum] = p.targetX[mum] = t.campX - 0.4;
      p.y[mum] = t.campY;
      t.reach = 1.4;
      sim.step();
      thirst = Math.max(thirst, p.thirst[kid]);
    }
    expect(p.alive[kid]).toBe(1);
    expect(thirst).toBeLessThan(0.9);
  });
});
