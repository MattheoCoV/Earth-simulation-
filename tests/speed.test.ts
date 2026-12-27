import { describe, expect, it } from 'vitest';
import { type Kept, packPeople } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { forget } from '../src/mind/learning';
import { renderPerson } from '../src/ui/inspector';

describe('aller plus vite sans rien perdre', () => {
  it('les pages des peuples se relisent une fois sur six, et finissent toujours par dire vrai', () => {
    const sim = new Simulation(5, 256, 128), p = sim.people, kept: Kept = { turn: 0, pages: new Map() };
    for (let h = 0; h < 24; h++) sim.step();
    expect(packPeople(p, -1, sim.tick, kept)).toEqual(packPeople(p, -1, sim.tick));
    const t = p.tribes[1];
    t.found.push('spear');
    t.population++;
    const seen: boolean[] = [];
    for (let n = 0; n < 6; n++) {
      const v = packPeople(p, -1, sim.tick, kept).tribes[1];
      // Combien ils sont se dit tout de suite ; ce qu'ils savent, au plus six instantanés plus tard.
      expect(v.population).toBe(t.population);
      seen.push(v.skills.some((s) => s.thing === packPeople(p, -1, sim.tick).tribes[1].skills[0].thing));
    }
    expect(seen.filter((s, n) => s !== seen[n - 1] && n > 0).length).toBeLessThanOrEqual(1);
    expect(seen[5]).toBe(true);
  });

  it('seule la fiche ouverte reçoit ses textes, et une fiche tout juste ouverte s’affiche quand même', () => {
    const sim = new Simulation(5, 256, 128);
    for (let h = 0; h < 30; h++) sim.step();
    const all = packPeople(sim.people, undefined, sim.tick), one = packPeople(sim.people, all.id[3], sim.tick);
    for (const key of ['reasons', 'traits', 'family', 'knows', 'fame', 'byname', 'job', 'status'] as const) {
      expect(one[key][3]).toEqual(all[key][3]);
      expect(one[key][2]).toBeUndefined();
    }
    const el = { innerHTML: '' } as HTMLElement;
    renderPerson(el, one, 2);
    expect(el.innerHTML).toContain(one.names[2]);
    expect(el.innerHTML).not.toContain('undefined');
  });

  it('un feu ne tient en éveil que ceux qui peuvent le voir', () => {
    const { fire, world } = new Simulation(5, 256, 128), W = world.width;
    const tile = world.elevation.findIndex((e, i) => e > 0 && i % W > 20 && i % W < W - 20 && i > 20 * W && world.elevation[i + 2] > 0);
    fire.ignite(tile, false);
    const x = (tile % W) + 0.5, y = Math.floor(tile / W) + 0.5;
    expect(fire.inSight(x, y, true)).toBe(true);
    expect(fire.inSight(x + 2, y - 2)).toBe(true);
    expect(fire.inSight(x + 3, y)).toBe(false);
    fire.flame[tile] = 0;
    fire.ember[tile] = 0.5;
    expect([fire.inSight(x, y, true), fire.inSight(x, y)]).toEqual([false, true]);
  });

  it('oublier dix jours d’un coup revient au même que dix fois un jour', () => {
    const p = new Simulation(5, 256, 128).people, [a, b] = [0, 1];
    for (const i of [a, b]) (p.kSow[i] = 0.8), (p.know.pottery[i] = 0.5), (p.know.music[i] = 0.0002);
    for (let d = 0; d < 10; d++) forget(p, [a]);
    forget(p, [b], 10);
    expect(p.kSow[b]).toBeCloseTo(p.kSow[a], 5);
    expect(p.know.pottery[b]).toBeCloseTo(p.know.pottery[a], 5);
    expect(p.know.music[a]).toBe(0);
    expect(p.know.music[b]).toBe(0);
  });
});
