import { describe, expect, it } from 'vitest';
import { packPeople } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { stalls } from '../src/render/market';
import { villagePlan, wallParts } from '../src/render/village';
import { bringAshore } from '../src/society/monuments';
import { TRADITIONS } from '../src/society/culture';
import { waterways } from '../src/world/waterways';

describe('rien dans l’eau', () => {
  const sim = new Simulation(5, 256, 128), p = sim.people, { world } = sim, waters = waterways(world), W = world.width;
  // Des ports : la mer est à moins d'une demi-case du feu.
  const shores: [number, number][] = [];
  for (let i = 0; i < W * world.height && shores.length < 12; i++) {
    const s = world.coastDistance[i] === 1 && world.plants[i] > 60 ? waters.campSpot(i) : null;
    if (s && [0, 1, 2, 3].some((k) => waters.inSea(s[0] + 0.45 * Math.cos(k * 1.57), s[1] + 0.45 * Math.sin(k * 1.57)))) shores.push(s);
  }

  it('maisons, remparts, cour et étals d’une ville côtière restent au sec', () => {
    expect(shores.length).toBe(12);
    const view = packPeople(p).tribes[0];
    shores.forEach(([campX, campY], n) => {
      const t = { ...view, campX, campY, homes: 50, village: true, wall: 1, culture: { ...view.culture, tradition: TRADITIONS[n % TRADITIONS.length] }, better: { ...view.better, masonry: 1, bastions: n % 2 === 0 }, money: { ...view.money, market: 1 } };
      const plan = villagePlan(t, waters), wet = (x: number, y: number, r = 0) => waters.afloat(campX + x, campY + y, r);
      for (const h of plan.homes) expect(wet(h.x, h.y, 0.03)).toBe(false);
      for (const w of wallParts(t, plan)) expect(wet(w.x, w.y)).toBe(false);
      for (const [x, y] of [plan.granary, plan.hall, plan.well]) expect(wet(x, y, 0.02)).toBe(false);
      for (const s of stalls(t, waters)) expect(wet(s.x, s.y)).toBe(false);
    });
  });

  it('un monument bâti autrefois dans la mer revient à terre', () => {
    const t = p.tribes[0];
    [t.campX, t.campY] = shores[0];
    const sea = [...world.elevation].findIndex((e) => e < -500);
    p.monuments.push({ kind: 'taverne', form: 'taverne', tribe: 0, x: (sea % W) + 0.5, y: Math.floor(sea / W) + 0.5, built: 1, began: 0, done: 0, name: 'la taverne', who: -1, culture: t.culture, wonder: false, closed: false, ruin: false });
    bringAshore(p, world, t);
    const m = p.monuments.at(-1)!;
    expect(waters.afloat(m.x, m.y, 0.1)).toBe(false);
  });
});
