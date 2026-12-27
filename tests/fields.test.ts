import { describe, expect, it } from 'vitest';
import { displayView } from './fields-view';
import { fieldPlan, isSown } from '../src/render/fields';
import { roadWidths } from '../src/render/politics';
import { roadPath } from '../src/world/roads';
import { FLAT, clash, villagePlan } from '../src/render/village';
import { NO_SHOPS, SHOPS } from '../src/society/workshops';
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
    expect(mine.filter((s) => spots.has(s)).length / mine.length).toBeGreaterThan(0.78); // Le reste : là où de nouvelles fermes se sont installées.
    const t = tribe(0, 200, { field: 60, tilled: 200 }), sown = big.plots.map((p) => isSown(t, p));
    expect(sown[0]).toBe(true);
    expect(sown[sown.length - 1]).toBe(false);
  });

  it('un chemin part de la porte, contourne le village et s’élargit près des grands villages', () => {
    const A = tribe(0, 400), B = { ...tribe(1, 30), campX: A.campX + 1, campY: A.campY - 5 };
    const path = roadPath(A, B, 256, waters), w = roadWidths(A, B, 0.8, path.length);
    expect(path[0][1]).toBeGreaterThan(A.campY);
    for (const [x, y] of path.slice(1, -1)) expect(Math.hypot(x - A.campX, (y - A.campY) / 0.86)).toBeGreaterThan(A.reach);
    expect(w[0]).toBeGreaterThan(w[Math.floor(w.length / 2)] * 1.5);
    expect(w[0]).toBeGreaterThan(w[w.length - 1]);
  });

  it('les rues mènent toutes au feu ou à la porte, plus larges quand le village est grand', () => {
    const widest = (n: number) => Math.max(...villagePlan(tribe(0, n), waters).lanes.flatMap((l) => l.w));
    expect(widest(500)).toBeGreaterThan(widest(40) * 1.5);
    expect(villagePlan(tribe(0, 200), waters).lanes.length).toBeGreaterThan(20);
  });

  it('hors les murs : des fermes au milieu des champs, la forge près de la porte, la tannerie et le four au bord de l’eau', () => {
    const shops = (on: string[]) => ({ ...NO_SHOPS, built: { ...NO_SHOPS.built, ...Object.fromEntries(on.map((s) => [s, 1])) } });
    const all = shops(SHOPS);
    for (const tradition of TRADITIONS) {
      const culture = { ...tribe(0, 1).culture, tradition };
      const { t, plan } = fields(300, { culture, shops: all });
      const of = (kind: string) => plan.outskirts.filter((o) => o.kind === kind);
      expect(of('ferme').length).toBeGreaterThan(4);
      expect(of('chasse').length).toBeGreaterThan(0);
      // Un atelier est à un seul endroit : dans la ville, ou dehors s'il n'y a pas trouvé de place.
      const inside = villagePlan(t, waters).town!.shops;
      for (const kind of SHOPS) expect(of(kind)).toHaveLength(inside[kind] ? 0 : 1);
      expect(SHOPS.filter((k) => inside[k]).length).toBeGreaterThan(3);
      for (const o of plan.outskirts) {
        expect(Math.hypot(o.x, o.y / FLAT)).toBeGreaterThan(t.reach + 0.1);
        expect(waters.isWet(t.campX + o.x, t.campY + o.y, 0.05)).toBe(false);
        // Rien n'est semé sous une maison.
        for (const p of plan.plots) for (let k = 0; k < p.plants.length; k += 2) expect(Math.hypot(p.plants[k] - o.x, p.plants[k + 1] - o.y)).toBeGreaterThan(0.04);
      }
      const river = (o: { x: number; y: number }) => waters.riverDistance(t.campX + o.x, t.campY + o.y);
      const farms = of('ferme').map(river).sort((a, b) => a - b);
      if (farms[0] < 1 && !inside.tannerie) expect(river(of('tannerie')[0])).toBeLessThan(farms[Math.floor(farms.length / 2)]);
      // Tant qu'elle n'est pas bâtie, pas de forge ; et l'arrivée d'un forgeron ne fait déménager personne.
      const before = fields(300, { culture, shops: shops(SHOPS.filter((s) => s !== 'forge')) }).plan.outskirts;
      expect(before.some((o) => o.kind === 'forge')).toBe(false);
      expect(plan.outskirts.filter((o) => o.kind !== 'forge')).toEqual(before);
    }
    expect(fields(30).plan.outskirts).toHaveLength(0);
  });

  it('les maisons ne sont ni alignées ni pareilles, et ne se chevauchent pas', () => {
    // (Des maisons mitoyennes se touchent : on leur laisse l'épaisseur d'un enduit.)
    for (const tradition of TRADITIONS) {
      const culture = { ...tribe(0, 1).culture, tradition };
      const { homes } = villagePlan(tribe(0, 400, { culture }), waters), other = villagePlan({ ...tribe(1, 400, { culture }), campX: tribe(0, 1).campX, campY: tribe(0, 1).campY }, waters).homes;
      homes.forEach((a, i) => homes.slice(i + 1).forEach((b) => expect(clash(a, b, tradition, -0.004)).toBe(false)));
      // Beaucoup d'orientations, à un demi-tour près, et de tailles.
      expect(new Set(homes.map((h) => Math.round((((h.rot % Math.PI) + Math.PI) % Math.PI) * 20))).size).toBeGreaterThan(9);
      expect(new Set(homes.map((h) => h.size.toFixed(2))).size).toBeGreaterThan(12);
      // Deux villages du même peuple n'ont pas le même plan.
      expect(other.slice(0, 10)).not.toEqual(homes.slice(0, 10));
    }
  });
});
