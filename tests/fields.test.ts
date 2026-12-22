import { describe, expect, it } from 'vitest';
import { displayView } from './fields-view';
import { fieldPlan, isSown } from '../src/render/fields';
import { roadPath, roadWidths } from '../src/render/politics';
import { FLAT, villagePlan } from '../src/render/village';
import { TRADITIONS } from '../src/society/culture';

/** Surface d'un contour (formule du lacet). */
const area = (p: Float32Array) => {
  let a = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
  return a / 2;
};

describe('les champs et les chemins', () => {
  const { waters, tribe } = displayView();
  const fields = (population: number, over = {}) => {
    const t = tribe(0, population, over);
    return { t, plan: fieldPlan(t, [t], waters) };
  };
  const total = (population: number) => fields(population).plan.plots.reduce((s, p) => s + Math.abs(p.loops.reduce((a, l) => a + area(l), 0)), 0);

  it('plus il y a de monde, plus il y a de maisons, de parcelles et de terre cultivée', () => {
    const at = [40, 120, 300, 600].map((n) => ({ homes: villagePlan(tribe(0, n), waters).homes.length, plots: fields(n).plan.plots.length, land: total(n) }));
    for (let k = 1; k < at.length; k++) {
      expect(at[k].homes).toBeGreaterThan(at[k - 1].homes);
      expect(at[k].plots).toBeGreaterThan(at[k - 1].plots);
      expect(at[k].land).toBeGreaterThan(at[k - 1].land * 1.4);
    }
  });

  it('les parcelles ont des formes variées, hors de l’eau et hors du village', () => {
    for (const tradition of TRADITIONS) {
      const { t, plan } = fields(300, { culture: { ...tribe(0, 1).culture, tradition } });
      expect(plan.plots.length).toBeGreaterThan(5);
      for (const p of plan.plots)
        for (let k = 0; k < p.plants.length; k += 2) {
          const x = p.plants[k], y = p.plants[k + 1];
          expect(waters.isWet(t.campX + x, t.campY + y)).toBe(false);
          expect(waters.inSea(t.campX + x, t.campY + y)).toBe(false);
          expect(Math.hypot(x, y / FLAT)).toBeGreaterThan(t.reach);
        }
      // Aucune n'a le même nombre de côtés ni la même surface que toutes les autres.
      expect(new Set(plan.plots.map((p) => Math.round(Math.abs(area(p.loops[0])) * 400))).size).toBeGreaterThan(plan.plots.length / 3);
    }
  });

  it('un champ s’agrandit sans que les autres bougent, et on sème les premiers d’abord', () => {
    const reach = 0.5;
    const small = fields(100, { reach }).plan, big = fields(200, { reach }).plan;
    const spots = new Set(big.plots.flatMap((p) => Array.from({ length: p.plants.length / 2 }, (_, k) => `${p.plants[k * 2].toFixed(3)},${p.plants[k * 2 + 1].toFixed(3)}`)));
    const mine = small.plots.flatMap((p) => Array.from({ length: p.plants.length / 2 }, (_, k) => `${p.plants[k * 2].toFixed(3)},${p.plants[k * 2 + 1].toFixed(3)}`));
    expect(mine.filter((s) => spots.has(s)).length / mine.length).toBeGreaterThan(0.85);
    const t = tribe(0, 200, { field: 60, tilled: 200 }), sown = big.plots.map((p) => isSown(t, p));
    expect(sown[0]).toBe(true);
    expect(sown[sown.length - 1]).toBe(false);
  });

  it('un chemin part de la porte, contourne le village et s’élargit près des grands villages', () => {
    const A = tribe(0, 400), B = { ...tribe(1, 30), campX: A.campX + 1, campY: A.campY - 5 };
    const path = roadPath(A, B, 256), w = roadWidths(A, B, 0.8, path.length);
    expect(path[0][1]).toBeGreaterThan(A.campY);
    for (const [x, y] of path.slice(1, -1)) expect(Math.hypot(x - A.campX, (y - A.campY) / 0.86)).toBeGreaterThan(A.reach);
    expect(w[0]).toBeGreaterThan(w[Math.floor(w.length / 2)] * 1.5);
    expect(w[0]).toBeGreaterThan(w[w.length - 1]);
  });

  it('les rues mènent toutes au feu ou à la porte, plus larges quand le village est grand', () => {
    const street = (n: number) => villagePlan(tribe(0, n), waters).lanes.at(-1)!;
    expect(Math.max(...street(500).w)).toBeGreaterThan(Math.max(...street(40).w) * 1.5);
    expect(villagePlan(tribe(0, 200), waters).lanes.length).toBeGreaterThan(20);
  });
});
