import { describe, expect, it } from 'vitest';
import { FireFirst, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { cohesion } from '../src/society/cohesion';
import { atWar } from '../src/society/diplomacy';
import { GOODS, GOOD_LIST, dailyGoods, enjoys, goodsView, localGoods, makes, plunder, unload, wonders } from '../src/society/goods';
import { countryAt } from '../src/society/monuments';
import { Job } from '../src/society/trades';

/** Une file de villages, chacun relié au suivant par un chemin. */
function road(n: number) {
  const sim = new Simulation(3, 256, 128), { people: p, world, chronicle, rng } = sim;
  p.refreshMembers();
  const line = p.tribes.slice(0, n);
  for (const [k, t] of line.entries()) {
    Object.assign(t, { fireFirsts: t.fireFirsts | FireFirst.Village, population: 100, grain: 4000, silver: 300, field: 20 });
    if (k) (t.roads[line[k - 1].id] = 1), (line[k - 1].roads[t.id] = 1);
  }
  let day = 0;
  const days = (d: number) => {
    for (let k = 0; k < d; k++) dailyGoods(p, world, rng, chronicle, ++day * 24, day);
  };
  const only = (t: Tribe, ...g: Tribe['localGoods']) => (t.localGoods = g);
  return { sim, p, world, line, days, only, told: (s: string) => chronicle.events.some((e) => e.text.includes(s)) };
}

describe('les produits de chaque pays', () => {
  it('chaque genre de pays donne autre chose', () => {
    const { world } = new Simulation(3, 256, 128);
    const seen = new Map<string, string[]>();
    for (let y = 8; y < world.height - 8; y += 3) for (let x = 0; x < world.width; x += 3) if (world.elevation[y * world.width + x] >= 0) seen.set(countryAt(world, x, y), localGoods(world, { campX: x, campY: y }));
    expect(seen.size).toBeGreaterThan(4);
    expect(new Set([...seen.values()].map(String)).size).toBeGreaterThan(3);
    for (const list of seen.values()) for (const g of list) expect(GOOD_LIST).toContain(g);
  });

  it('il faut savoir tisser et avoir de la laine pour faire des étoffes', () => {
    const { line } = road(2), [A] = line;
    A.herd = 10;
    expect(makes(A, 'étoffe')).toBe(false);
    A.found.push('weave');
    expect(makes(A, 'étoffe')).toBe(true);
    Object.assign(A, { herd: 0, field: 0 });
    expect(makes(A, 'étoffe')).toBe(false);
  });

  it('l’ambre passe de marché en marché, et sa route se raconte ; la guerre la coupe', () => {
    const { p, line, days, only, told } = road(4);
    const [A, B, , E] = line;
    // Seul le premier vit au pays de l'ambre ; les autres auraient des tapis, s'ils avaient des bêtes.
    const months = (n: number) => {
      for (let k = 0; k < n; k++) {
        days(1);
        for (const t of line) only(t, t === A ? 'ambre' : 'tapis');
        days(29);
      }
    };
    for (const t of line) only(t, t === A ? 'ambre' : 'tapis');
    months(72);
    expect(enjoys(B, 'ambre')).toBe(true);
    expect(E.goods.ambre?.from).toBe(A.id);
    expect(E.goods.ambre?.hops).toBe(3);
    expect(told('route de l’ambre')).toBe(true);
    expect(wonders(E)).toBeGreaterThan(0);
    expect(E.comfort).toBeGreaterThan(0.1);
    expect(goodsView(p, A).made.map((x) => x.good)).toContain('ambre');
    expect(goodsView(p, E).bought).toContainEqual(expect.objectContaining({ good: 'ambre', from: A.id }));
    // Ce que l'on vend rapporte.
    expect(A.silver + A.grain).toBeGreaterThan(E.silver + E.grain);

    Object.assign(A, { atWar: [B.id] });
    Object.assign(B, { atWar: [A.id] });
    expect(atWar(A, B)).toBe(true);
    months(240);
    expect(enjoys(E, 'ambre')).toBe(false);
  });

  it('un tisserand habille ceux qui n’ont plus rien, sans tuer une bête', () => {
    const { p, line, days, only } = road(1), [A] = line;
    only(A, 'tapis');
    A.found.push('weave');
    A.herd = 20;
    const folk = p.members[A.id].filter((i) => p.alive[i]);
    for (const i of folk) p.clothes[i] = 0;
    p.job[folk[0]] = p.job[folk[1]] = Job.Weaver;
    days(360);
    expect(folk.filter((i) => p.clothes[i] > 0.2).length).toBeGreaterThan(folk.length / 2);
    expect(A.knack.étoffe).toBeGreaterThan(0.02);
  });

  it('ce qu’on vole se retrouve chez le voleur, qui sait d’où cela vient', () => {
    const { line } = road(3), [A, B, C] = line;
    B.goods.ambre = { have: 10, from: C.id, hops: 1 };
    unload(A, plunder(B, 0.6));
    expect(B.goods.ambre.have).toBeCloseTo(4);
    expect(A.goods.ambre).toMatchObject({ have: 6, from: C.id, hops: 2 });
  });

  it('une vie douce tient les gens ensemble', () => {
    const { p, line } = road(1), [A] = line;
    const before = cohesion(p, A).limit;
    A.comfort = 0.8;
    expect(cohesion(p, A).limit).toBeGreaterThan(before);
  });

  it('chaque produit se dit correctement', () => {
    for (const g of GOOD_LIST) expect(GOODS[g].words[1]).toMatch(GOODS[g].words[0] === 'les' ? /viennent$/ : /vient$/);
  });
});
