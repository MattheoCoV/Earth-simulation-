import { describe, expect, it } from 'vitest';
import type { TribeView } from '../src/agents/people';
import { yardOf } from '../src/modern/edifices';
import type { EdificeId } from '../src/modern/ids';
import { avenues, streetLamps } from '../src/render/avenues';
import { fieldPlan } from '../src/render/fields';
import { FLAT } from '../src/render/village';
import type { Monument } from '../src/society/monuments';
import { displayView } from './fields-view';

describe('les rues au-delà du bourg', () => {
  const { waters, tribe } = displayView();
  let count = 100;
  /** Une ville et ses bâtiments, posés tout autour là où il fait sec. */
  function town(era: number, ids: EdificeId[], over: Partial<TribeView> = {}) {
    const base = tribe(0, 900), t = { ...base, ...over, id: count++, modern: { ...base.modern, era, open: true, cars: era >= 14 ? 0.8 : 0 }, ageRank: era } as TribeView;
    const list: Monument[] = [];
    ids.forEach((id, k) => {
      for (let turn = 0; turn < 60; turn++) {
        const a = k * 2.4 + turn * 0.37, r = t.reach + 0.6 + 0.12 * k + 0.01 * turn, x = t.campX + Math.cos(a) * r, y = t.campY + Math.sin(a) * r * FLAT;
        const m = { kind: 'usine', name: id, tribe: t.id, x, y, built: 1, ruin: false, works: { id, men: [], run: 1 } } as unknown as Monument;
        if (waters.isWet(x, y, 0.35) || list.some((o) => Math.hypot(o.x - x, o.y - y) < yardOf(o) + yardOf(m) + 0.12)) continue;
        list.push(m);
        return;
      }
    });
    return { t, list, plan: avenues(t, [t], list, waters) };
  }
  const CITY: EdificeId[] = ['ecole', 'hopital', 'gare', 'usine', 'acierie', 'cafe', 'bourse', 'cinema', 'raffinerie', 'centrale'];

  it('chaque bâtiment a sa rue, qui ne traverse ni l’eau ni la cour du voisin', () => {
    const { t, list, plan } = town(14, CITY);
    expect(list.length).toBeGreaterThan(7);
    const pts = plan.lanes.flatMap((l) => l.pts);
    for (const m of list) {
      const x = m.x - t.campX, y = m.y - t.campY;
      expect(Math.min(...pts.map((p) => Math.hypot(p[0] - x, p[1] - y)))).toBeLessThan(yardOf(m) + 0.08);
    }
    for (const [x, y] of pts) expect(waters.inSea(t.campX + x, t.campY + y)).toBe(false);
    const inside = pts.filter(([x, y]) => list.some((m) => Math.hypot(m.x - t.campX - x, m.y - t.campY - y) < yardOf(m) * 0.5)).length;
    expect(inside).toBeLessThan(0.04 * pts.length);
  });

  it('les maisons des faubourgs regardent la rue, sans se toucher ni mordre sur une cour', () => {
    const { t, list, plan } = town(14, CITY);
    expect(plan.sites.length).toBeGreaterThan(25);
    const pts = plan.lanes.flatMap((l) => l.pts);
    for (const [k, s] of plan.sites.entries()) {
      for (const o of plan.sites.slice(0, k)) expect(Math.hypot(o.x - s.x, o.y - s.y)).toBeGreaterThan(0.09);
      for (const m of list) expect(Math.hypot(m.x - t.campX - s.x, m.y - t.campY - s.y)).toBeGreaterThan(yardOf(m) * 0.9);
      const near = (d: number) => Math.min(...pts.map((p) => Math.hypot(p[0] - s.x - Math.sin(s.rot) * d, p[1] - s.y - Math.cos(s.rot) * d)));
      expect(near(0.06)).toBeLessThan(near(-0.06));
    }
    const houses = fieldPlan(t, [t], waters, list).outskirts.filter((o) => o.kind === 'etage' || o.kind === 'village');
    expect(houses.length).toBeGreaterThan(8);
  });

  it('les champs laissent passer les rues', () => {
    const { t, list, plan } = town(12, CITY), fields = fieldPlan(t, [t], waters, list);
    expect(fields.plots.length).toBeGreaterThan(3);
    const pts = plan.lanes.flatMap((l) => l.pts);
    let on = 0, all = 0;
    for (const p of fields.plots) for (let k = 0; k < p.plants.length; k += 2) (all++, pts.some(([x, y]) => Math.hypot(x - p.plants[k], y - p.plants[k + 1]) < 0.02) && on++);
    expect(on / all).toBeLessThan(0.002);
  });

  it('avant les temps modernes, un simple chemin mène aux monuments, et un village sans rien n’a pas de rue', () => {
    const old = town(0, ['cafe', 'bourse']);
    expect(old.plan.lanes.length).toBeGreaterThan(0);
    const widest = (e: typeof old) => Math.max(...e.plan.lanes.flatMap((l) => l.w));
    expect(widest(old)).toBeLessThan(0.8 * widest(town(14, CITY)));
    expect(old.plan.sites).toHaveLength(0);
    expect(town(14, []).plan.lanes).toHaveLength(0);
  });

  it('une ville qui change garde ses anciennes rues un instant, sauf si elle a déménagé', () => {
    const a = town(14, CITY), fewer = a.list.slice(0, 5), moved = { ...a.t, campX: a.t.campX + 0.5 } as TribeView;
    expect(avenues({ ...a.t }, [a.t], fewer, waters).serial).toBe(a.plan.serial);
    expect(avenues(moved, [moved], a.list, waters).serial).not.toBe(a.plan.serial);
  });

  it('le tracé ne bouge pas tant que rien ne change, et les réverbères sont espacés', () => {
    const a = town(14, CITY), b = avenues({ ...a.t }, [a.t], [...a.list], waters);
    expect(b.serial).toBe(a.plan.serial);
    const lamps = streetLamps(a.plan);
    expect(lamps.length).toBeGreaterThan(10);
    for (const [k, p] of lamps.entries()) for (const o of lamps.slice(0, k)) expect(Math.hypot(o[0] - p[0], o[1] - p[1])).toBeGreaterThan(0.25);
  });
});
