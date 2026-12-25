import { describe, expect, it } from 'vitest';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { follow, packHouse } from '../src/society/house';
import { layout } from '../src/ui/family';

const days = (s: Simulation, n: number) => {
  for (let k = 0; k < n * TICKS_PER_DAY; k++) s.step();
};

describe('suivre une famille', () => {
  it('raconte ses naissances et ses morts, passe aux enfants, et ne change rien au monde', () => {
    const sim = new Simulation(31, 256, 128), plain = new Simulation(31, 256, 128), p = sim.people;
    days(sim, 40);
    days(plain, 40);
    const mother = [...p.alive.keys()].find((i) => p.alive[i] && !p.sex[i] && p.partner[i] >= 0 && p.age[i] < 25)!;
    follow(sim, mother);
    expect(sim.house!.kin).toContain(mother);

    // Un enfant naît, puis elle meurt : on suit l'enfant.
    const t = p.tribes[p.tribe[mother]];
    const state = JSON.stringify(sim.rng);
    days(sim, 60);
    days(plain, 60);
    expect(JSON.stringify(sim.rng)).toBe(JSON.stringify(plain.rng));
    expect(JSON.stringify(sim.rng)).not.toBe(state);
    expect(Array.from(p.x.slice(0, p.count))).toEqual(Array.from(plain.people.x.slice(0, plain.people.count)));

    const child = p.add(t, p.x[mother], p.y[mother], 0, 1, 'Boshka', sim.rng);
    p.mother[child] = mother;
    p.father[child] = p.partner[mother];
    days(sim, 1);
    expect(sim.house!.news.some((n) => n.text.startsWith('Naissance : Boshka, fils de '))).toBe(true);
    expect(sim.house!.alive.some((k) => k.id === child)).toBe(true);
    const father = p.partner[mother], old = sim.house!.head;
    p.health[mother] = 0;
    days(sim, 2);
    expect(p.alive[mother]).toBe(0);
    const h = sim.house!;
    expect(old).toBe(mother);
    expect(h.news.some((n) => n.who === mother && / est morte /.test(n.text) && /et laisse \d+ enfant/.test(n.text))).toBe(true);
    expect([child, father, ...h.kin]).toContain(h.head);
    expect(p.alive[h.head]).toBe(1);
    expect(h.news[h.news.length - 1].text).toContain('On suit maintenant');

    // L'arbre : chacun a sa place, sous un parent.
    const v = packHouse(sim)!;
    expect(v.living.length).toBe(h.alive.length);
    v.tree.forEach((n, i) => expect(n.up).toBeLessThan(i === 0 ? 0 : i));
    const { spots, w } = layout(v.tree);
    expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(v.tree.length);
    expect(Math.max(...spots.map((s) => s.x))).toBeLessThan(w);

    // Elle est gardée avec la planète.
    const again = loadSim(saveSim(sim, null)).sim;
    expect(again.house!.kin).toEqual(h.kin);
    expect(packHouse(again)!.head).toBe(h.head);
  });

  it('la famille s’éteint quand il ne reste personne', () => {
    const sim = new Simulation(31, 256, 128), p = sim.people;
    const alone = p.add(p.tribes[0], p.tribes[0].campX, p.tribes[0].campY, 40, 1, 'Dernier', sim.rng);
    follow(sim, alone);
    p.health[alone] = 0;
    days(sim, 2);
    expect(sim.house!.head).toBe(-1);
    expect(sim.house!.news.some((n) => n.text.startsWith('La famille s’éteint avec Dernier'))).toBe(true);
    expect(packHouse(sim)!.living.length).toBe(0);
    follow(sim, -1);
    expect(packHouse(sim)).toBeNull();
  });

  it('un arbre très fourni est élagué, sans perdre le compte', () => {
    const sim = new Simulation(31, 256, 128), p = sim.people, t = p.tribes[0];
    const first = p.add(t, t.campX, t.campY, 60, 0, 'Aïeule', sim.rng), line = [first];
    for (let k = 0; k < 120; k++) {
      const i = p.add(t, t.campX, t.campY, 10, k % 2, `N${k}`, sim.rng);
      p.mother[i] = line[Math.floor(k / 3)];
      line.push(i);
    }
    follow(sim, first);
    const v = packHouse(sim)!;
    expect(v.born).toBe(121);
    expect(v.tree.length).toBeLessThanOrEqual(46);
    expect(v.tree.reduce((n, x) => n + x.more, 0) + v.tree.length).toBe(121);
  });
});
