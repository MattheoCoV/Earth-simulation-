import { describe, expect, it } from 'vitest';
import type { TribeView } from '../src/agents/people';
import { gardens, parkedCars } from '../src/render/pavement';
import { namesFor } from '../src/render/peopleLayer';
import { STATUES, villagePlan } from '../src/render/village';
import { displayView } from './fields-view';

describe('le cœur pavé des villes modernes', () => {
  const { waters, tribe } = displayView();
  let count = 300;
  const town = (era: number, folk: number, cars = 0) => {
    const base = tribe(0, folk), t = { ...base, id: count++, modern: { ...base.modern, era, open: era >= 11, cars }, ageRank: era } as TribeView;
    return { t, plan: villagePlan(t, waters) };
  };

  it('des jardins là où personne n’a bâti : ni sur une maison, ni sur une rue, ni sur un autre jardin', () => {
    const { t, plan } = town(15, 1400), g = gardens(t, plan);
    expect(g.parks.length).toBeGreaterThan(2);
    for (const [k, p] of g.parks.entries()) {
      for (const h of plan.homes) expect(Math.hypot(h.x - p.x, h.y - p.y)).toBeGreaterThan(p.r);
      for (const [x, y] of STATUES) expect(Math.hypot(x - p.x, y - p.y)).toBeGreaterThan(p.r);
      for (const { pts, w } of plan.lanes) pts.forEach(([x, y], j) => w[j] >= 0.013 && expect(Math.hypot(x - p.x, y - p.y)).toBeGreaterThan(p.r));
      for (const o of g.parks.slice(0, k)) expect(Math.hypot(o.x - p.x, o.y - p.y)).toBeGreaterThan(o.r + p.r);
      expect(waters.isWet(t.campX + p.x, t.campY + p.y, 0)).toBe(false);
    }
  });

  it('les pavés passent sous chaque maison et jamais dans l’eau', () => {
    const { t, plan } = town(14, 900), g = gardens(t, plan);
    const dry = plan.homes.filter((h) => plan.dry(h.x, h.y, 0.03));
    for (const h of dry) expect(g.floor.some(([x, y, r]) => Math.hypot(x - h.x, y - h.y) < r)).toBe(true);
    for (const [x, y] of g.floor) expect(waters.isWet(t.campX + x, t.campY + y, 0)).toBe(false);
  });

  it('rien avant les Lumières, ni dans un hameau, et toujours les mêmes jardins tant que la ville ne change pas', () => {
    const old = town(9, 900), small = town(15, 40), { t, plan } = town(15, 900);
    expect(gardens(old.t, old.plan).parks).toEqual([]);
    expect(gardens(small.t, small.plan).floor).toEqual([]);
    expect(gardens(t, plan)).toBe(gardens({ ...t, population: t.population + 3 }, plan));
  });

  it('on gare d’autant plus de voitures que les gens en ont, et elles ne bougent pas', () => {
    const { t, plan } = town(14, 1200, 0.1), many = parkedCars({ ...t, modern: { ...t.modern, cars: 0.9 } }, plan), few = parkedCars(t, plan);
    expect(parkedCars({ ...t, modern: { ...t.modern, cars: 0 } }, plan)).toEqual([]);
    expect(many.length).toBeGreaterThan(few.length);
    expect(many.every((c) => c.still)).toBe(true);
    for (const c of many) for (const h of plan.homes) expect(Math.hypot(c.x - t.campX - h.x, c.y - t.campY - h.y)).toBeGreaterThan(0.04);
  });
});

describe('les noms écrits sous les gens', () => {
  it('plus la foule est dense, moins on en écrit, et plus ils sont espacés', () => {
    expect(namesFor(60, 64)).toEqual({ room: Infinity, gap: 0 });
    const a = namesFor(150, 64), b = namesFor(600, 64), c = namesFor(4000, 64);
    expect(a.room).toBeGreaterThan(b.room);
    expect(b.room).toBeLessThan(16);
    expect(b.gap).toBeGreaterThan(a.gap);
    expect(c.room).toBe(6);
  });
});
