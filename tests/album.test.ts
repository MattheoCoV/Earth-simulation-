import { describe, expect, it } from 'vitest';
import type { PeopleView } from '../src/agents/people';
import { LEAVES, type Leaf, shotOf, spare, wanted } from '../src/ui/album/roll';
import { type Print, STYLES, STYLE_OF, styleOf } from '../src/ui/album/styles';
import { momentKind } from '../src/ui/moments';

const YEAR = 8640;
/** Une petite scène : de l'eau, de l'herbe, un toit rouge, et un coin tout noir. */
function scene(w = 96, h = 64): Print {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = x < 20 && y < 14 ? [0, 0, 0] : x < w / 3 ? [40, 90, 170] : x > 50 && x < 68 && y > 20 && y < 40 ? [190, 70, 40] : [90, 140, 60];
      data.set([...c, 255], (y * w + x) * 4);
    }
  return { data, w, h };
}
const mean = (p: Print) => [0, 1, 2].map((c) => p.data.reduce((n, v, i) => (i % 4 === c ? n + v : n), 0) / (p.w * p.h));

describe('Les manières de faire une image', () => {
  it('chaque âge a la sienne, de la paroi à l’écran', () => {
    expect(STYLE_OF).toHaveLength(17);
    expect([0, 6, 7, 8, 12, 14, 16].map(styleOf)).toEqual(['paroi', 'fresque', 'mosaique', 'enluminure', 'sepia', 'couleur', 'ecran']);
    expect(new Set(STYLE_OF)).toEqual(new Set(Object.keys(STYLES)));
    expect([styleOf(-3), styleOf(99)]).toEqual(['paroi', 'ecran']);
  });

  for (const [id, style] of Object.entries(STYLES))
    it(`${style.name} : toujours la même pour le même jour, opaque, et reconnaissable`, () => {
      const a = scene(), b = scene(), c = scene();
      style.make(a, 5), style.make(b, 5), style.make(c, 6);
      expect(a.data).toEqual(b.data);
      if (id !== 'ecran') expect(a.data).not.toEqual(c.data);
      expect(a.data).not.toEqual(scene().data);
      for (let k = 3; k < a.data.length; k += 4) expect(a.data[k]).toBe(255);
      const [r, g, bl] = mean(a);
      expect(r + g + bl).toBeGreaterThan(90);
      expect(r + g + bl).toBeLessThan(720);
    });

  it('sur le verre, le noir est un brun, jamais un trou', () => {
    const p = scene();
    STYLES.sepia.make(p, 3);
    for (let k = 0; k < p.data.length; k += 4) expect(p.data[k]).toBeGreaterThan(p.data[k + 2]);
  });
});

const tribe = (id: number, over = {}) => ({ id, name: `T${id}`, city: '', population: 200, campX: 10 * id + 5, campY: 20, reach: 0.6, ageRank: 7, ...over });
const view = (over: Record<string, unknown> = {}) => ({ tribes: [tribe(0), tribe(1, { city: 'Eiei', ageRank: 8 }), tribe(2, { population: 0 })], battles: [], convoys: [], tribe: [], x: [], y: [], ...over }) as unknown as PeopleView;
const news = (tribe: number, text: string, tick = YEAR) => ({ id: 1, tick, tribe, text });
const kind = (weight: number, icon = 'crown', tone: '' | 'rude' | 'doux' = '') => ({ icon, tone, weight });
const leaf = (id: number, tick: number, over: Partial<Leaf> = {}): Leaf => ({ id, tick, tribe: 0, x: 0, y: 0, span: 2, place: 'T0', text: '', icon: 'crown', weight: 9, age: 7, style: 'mosaique', ...over });

describe('Ce qui mérite une image', () => {
  it('un grand moment en a une, une petite nouvelle non, un peuple disparu non plus', () => {
    expect(shotOf(news(0, ''), kind(4), view())).toBeNull();
    expect(shotOf(news(2, ''), kind(10), view())).toBeNull();
    expect(shotOf(news(1, 'Une ville.'), kind(10), view())).toMatchObject({ place: 'Eiei', x: 15, y: 20, age: 8, text: 'Une ville.' });
  });

  it('aux premiers âges, une viande cuite ou une bête peinte suffit', () => {
    const early = view({ tribes: [tribe(0, { ageRank: 2 }), tribe(1)] }), text = 'Ce soir, la viande est cuite.';
    expect(shotOf(news(0, text), momentKind(text), early)).not.toBeNull();
    expect(shotOf(news(1, text), momentKind(text), early)).toBeNull();
  });

  it('une petite tribu se peint de tout près, là où ses gens se serrent, même loin du camp', () => {
    const v = view({ tribes: [tribe(0, { population: 5 }), tribe(1)], tribe: [0, 1, 0, 0, 0, 0], x: [5, 8, 8, 8.1, 8.05, 11], y: [20, 21, 21, 21, 21.05, 24] });
    const s = shotOf(news(0, ''), kind(10), v)!;
    expect(s.x).toBeCloseTo(8.05), expect(s.y).toBeCloseTo(21.017, 2);
    expect(s.span).toBeLessThan(1);
    // Personne en vue : on peint le camp.
    expect(shotOf(news(0, ''), kind(10), view({ tribes: [tribe(0, { population: 5 })] }))).toMatchObject({ x: 5, y: 20 });
  });

  it('une ville se peint d’un peu plus haut', () => {
    const at = (over: object) => shotOf(news(0, ''), kind(10), view({ tribes: [tribe(0, over)] }))!.span;
    expect(at({ population: 200, reach: 0.6 })).toBeGreaterThan(1.4);
    expect(at({ population: 2000, reach: 5 })).toBe(3.4);
  });

  it('on compte davantage pour le peuple que l’on a choisi', () => {
    expect(shotOf(news(0, ''), kind(8), view())).toBeNull();
    expect(shotOf(news(0, ''), kind(8), view(), 0)).not.toBeNull();
  });

  it('une bataille se peint là où l’on se bat, un départ là où passent les charrettes', () => {
    const fight = view({ battles: [{ a: 1, b: 0, x: 3, y: 4, end: -1 }] });
    expect(shotOf(news(0, ''), kind(8, 'swords', 'rude'), fight)).toMatchObject({ x: 3, y: 4 });
    // Une bonne nouvelle, le même jour, se peint en ville.
    expect(shotOf(news(0, ''), kind(10), fight)).toMatchObject({ x: 5, y: 20 });
    expect(shotOf(news(0, ''), kind(8, 'swords', 'rude'), view({ battles: [{ a: 1, b: 0, x: 3, y: 4, end: 90 }] }))).toMatchObject({ x: 5, y: 20 });
    expect(shotOf(news(1, ''), kind(9, 'footprints'), view({ convoys: [{ tribe: 1, goal: 'fonder', x: 16, y: 21 }] }))).toMatchObject({ x: 16, y: 21 });
  });

  it('le départ d’un convoi et l’arrivée au bout du chemin comptent assez', () => {
    for (const text of ['Dans la famille de Tairbial, il n’y a qu’une chaise, et elle est prise. Piankhar Tient-Bon en a assez de rester debout. 80 personnes quittent Tartur derrière lui, avec des bœufs, des graines et des braises dans un pot. Il y a 47 jours de route, et au bout, personne.', 'Roshnou Lève-Tôt saute dans l’eau jusqu’à la taille et marche vers la plage sans se retourner. Derrière, 73 personnes, des chèvres et un pot de braises prises à Eiei. Avant la nuit, le feu est allumé : c’est la tribu Roshra, et elle n’obéit à personne.'])
      expect(shotOf(news(1, text), momentKind(text), view()), text).not.toBeNull();
  });

  it('pas deux images de la même ville la même année, sauf pour bien plus grand', () => {
    const old = [leaf(1, YEAR)], s = (tick: number, weight = 9, tribe = 0) => ({ ...leaf(9, tick), weight, tribe });
    expect(wanted(old, s(1.2 * YEAR))).toBe(false);
    expect(wanted(old, s(3 * YEAR))).toBe(true);
    expect(wanted(old, s(1.2 * YEAR, 11))).toBe(true);
    expect(wanted(old, s(1.2 * YEAR, 9, 1))).toBe(true);
    expect(wanted(old, { ...s(YEAR), mine: true })).toBe(true);
    // Celle que l'on a prise soi-même n'empêche rien.
    expect(wanted([leaf(1, YEAR, { mine: true })], s(YEAR))).toBe(true);
  });

  it('un album plein perd une image faible, là où elles se serrent, jamais la première, la dernière ni les nôtres', () => {
    const full = Array.from({ length: LEAVES }, (_, k) => leaf(k, k * YEAR));
    expect(spare(full)).toBe(-1);
    expect(spare([...full, leaf(99, 30.4 * YEAR, { mine: true, weight: 0 })])).toBe(-1);
    const out = spare([...full, leaf(99, 30.1 * YEAR)]);
    expect([30, 31, 99]).toContain(out);
    // La première et la dernière restent, même faibles.
    const weak = [...full, leaf(99, 60 * YEAR)].map((l, k) => ({ ...l, weight: !k || k === LEAVES ? 1 : 9 }));
    expect([0, 99]).not.toContain(spare(weak));
  });

  it('après trois siècles, l’album raconte encore toutes les époques', () => {
    let book: Leaf[] = [];
    for (let k = 0; k < 900; k++) {
      book.push(leaf(k, k * 0.33 * YEAR, { tribe: k % 7, weight: 9 + (k % 5) / 2 }));
      const out = spare(book);
      book = book.filter((l) => l.id !== out);
    }
    expect(book).toHaveLength(LEAVES);
    const per = [0, 1, 2, 3, 4, 5].map((c) => book.filter((l) => Math.floor(l.tick / (50 * YEAR)) === c).length);
    expect(Math.min(...per)).toBeGreaterThanOrEqual(4);
  });
});
