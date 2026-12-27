import { describe, expect, it } from 'vitest';
import { packPeople, type TribeView } from '../src/agents/people';
import { AGES } from '../src/mind/inventions';
import { EDIFICES } from '../src/modern/edifices';
import { AgeParties } from '../src/render/age-party';
import { KINDS } from '../src/render/buildings';
import { AgeWatch, FACES, opens } from '../src/ui/new-age';
import { VEINS, type VeinKind } from '../src/veins/kinds';
import { front } from './front';

const view = (): TribeView[] => {
  const { p } = front(80, 60);
  return packPeople(p, -1).tribes;
};
const at = (list: TribeView[], ages: Record<number, number>) => list.map((t) => ({ ...t, ageRank: ages[t.id] ?? 0 }));

describe('qui change d’âge', () => {
  it('ne fait que lire à l’ouverture d’une planète, puis voit chaque passage une seule fois', () => {
    const w = new AgeWatch(), v = view(), [a, b] = v.map((t) => t.id);
    expect(w.look(at(v, { [a]: 8, [b]: 7 }), true)).toEqual([]);
    expect(w.look(at(v, { [a]: 8, [b]: 7 }), false)).toEqual([]);
    expect(w.look(at(v, { [a]: 9, [b]: 7 }), false)).toEqual([{ tribe: a, age: 9, first: true }]);
    expect(w.look(at(v, { [a]: 9, [b]: 7 }), false)).toEqual([]);
    // L'autre y arrive plus tard : elle n'est pas la première.
    expect(w.look(at(v, { [a]: 9, [b]: 9 }), false)).toEqual([{ tribe: b, age: 9, first: false }]);
  });

  it('n’annonce ni un recul, ni une tribu qui vient de se séparer, et n’en laisse qu’une arriver la première', () => {
    const w = new AgeWatch(), v = view(), [a, b] = v.map((t) => t.id);
    w.look(at(v, { [a]: 8, [b]: 8 }), true);
    expect(w.look(at(v, { [a]: 6, [b]: 8 }), false)).toEqual([]);
    expect(w.look(at(v, { [a]: 8, [b]: 8 }), false)).toEqual([]);
    expect(w.look([...at(v, { [a]: 8, [b]: 8 }), { ...v[0], id: 99, ageRank: 8 }], false)).toEqual([]);
    const both = at(v, { [a]: 9, [b]: 9 }).map((t) => ({ ...t, population: t.id === b ? 300 : 40 }));
    expect(w.look(both, false)).toEqual([{ tribe: b, age: 9, first: true }, { tribe: a, age: 9, first: false }]);
  });

  it('sait repartir de zéro sur une autre planète', () => {
    const w = new AgeWatch(), v = view(), a = v[0].id;
    w.look(at(v, { [a]: 16 }), true);
    w.look(at(v, { [a]: 2 }), true);
    expect(w.look(at(v, { [a]: 3 }), false)).toEqual([{ tribe: a, age: 3, first: true }]);
  });
});

describe('la page d’un âge', () => {
  it('a un visage pour chaque âge, avec des bâtiments et des gisements qui existent', () => {
    expect(FACES).toHaveLength(AGES.length);
    for (const f of FACES) {
      for (const k of f.town) expect(KINDS).toContain(k);
      for (const k of f.seeks) expect(VEINS[k]).toBeTruthy();
      expect(f.says).toMatch(/[.!?]$/);
    }
    // Chaque gisement se cherche à partir d'un âge, et d'un seul.
    const all = FACES.flatMap((f) => f.seeks);
    expect(new Set(all).size).toBe(all.length);
    expect((Object.keys(VEINS) as VeinKind[]).filter((k) => !all.includes(k))).toEqual([]);
  });

  it('ne montre jamais un bâtiment moderne avant son âge', () => {
    FACES.forEach((f, age) => f.town.forEach((k) => k in EDIFICES && expect(EDIFICES[k as keyof typeof EDIFICES].era, `${k} à l’âge ${age}`).toBeLessThanOrEqual(age)));
  });

  it('dit ce que chaque âge ouvre, sans rien de vide', () => {
    const t = view()[0];
    AGES.forEach((_, age) => {
      const list = opens(t, age);
      expect(list.length, `âge ${age}`).toBeGreaterThan(0);
      for (const o of list) expect(`${o.title} ${o.html}`).not.toMatch(/undefined|null|NaN|, $|\b1 autres/);
      if (age >= 4) expect(list.map((o) => o.title)).toContain('À bâtir');
    });
  });
});

describe('la fête', () => {
  /** Un faux pinceau, aussi sévère que le vrai sur les rayons. */
  const brush = () => {
    let strokes = 0;
    const round = (r: number) => {
      if (!(r >= 0)) throw new Error(`rayon ${r}`);
      strokes++;
    };
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (o, k) => k === 'arc' ? (_x: number, _y: number, r: number) => round(r) : k === 'ellipse' ? (_x: number, _y: number, r: number, q: number) => (round(r), round(q)) : k === 'createRadialGradient' ? (_a: number, _b: number, r: number, _c: number, _d: number, q: number) => (round(r), round(q), { addColorStop() {} }) : k in o ? o[k as string] : () => {},
      set: (o, k, v) => ((o[k as string] = v), true),
    });
    return { ctx: ctx as unknown as CanvasRenderingContext2D, count: () => strokes };
  };
  const cam = { cx: 100, zoom: 40, viewW: 1000, viewH: 600 };

  it('se dessine à tous les âges et à tous les instants, même un instant avant d’avoir commencé, puis s’arrête', () => {
    AGES.forEach((_, age) => {
      const f = new AgeParties(), b = brush();
      f.add({ x: 100, y: 50, reach: 3, age, color: [200, 80, 60] }, 1000);
      for (let now = 980; now < 16_000; now += 130) f.draw(b.ctx, () => [500, 300], cam, 512, now);
      expect(b.count(), `âge ${age}`).toBeGreaterThan(500);
      expect(f.active).toBe(true);
      f.draw(b.ctx, () => [500, 300], cam, 512, 16_001);
      expect(f.active).toBe(false);
    });
  });

  it('recommence quand on y retourne, sans se doubler', () => {
    const one = new AgeParties(), two = new AgeParties(), a = brush(), b = brush(), p = { x: 100, y: 50, reach: 3, age: 8, color: [200, 80, 60] as [number, number, number] };
    one.add(p, 5000);
    two.add(p, 0), two.add(p, 5000);
    one.draw(a.ctx, () => [500, 300], cam, 512, 12_000), two.draw(b.ctx, () => [500, 300], cam, 512, 12_000);
    expect(b.count()).toBe(a.count());
  });

  it('ne dessine rien loin de ce que l’on regarde', () => {
    const f = new AgeParties(), b = brush();
    f.add({ x: 100, y: 50, reach: 3, age: 12, color: [200, 80, 60] }, 0);
    f.draw(b.ctx, () => [5000, 300], cam, 512, 2000);
    f.draw(b.ctx, () => null, cam, 512, 2000);
    expect(b.count()).toBe(0);
  });
});
