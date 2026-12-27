import { describe, expect, it } from 'vitest';
import type { TribeView } from '../src/agents/people';
import '../src/agents/people'; // d'abord : inventions.ts et people.ts s'importent l'un l'autre
import { AGES } from '../src/mind/inventions';
import { AGE_COLORS, SELF_COLOR, STATUS_COLOR, UNKNOWN_COLOR, landColors, mainTies, realmTitle, regions, tiePairs } from '../src/render/mapModes';
import { banner, hits, settle, type Box } from '../src/render/labels';
import { drawQuarters } from '../src/render/quarters';
import { placeMarks, type TribeMark } from '../src/render/tribeMarks';
import { TRIBE_COLORS, pickColor, type Rgb } from '../src/society/colors';
import { legs, specialty, traded } from '../src/render/trade';
import { highlighted, niceStep, spread } from '../src/ui/history';

const tribe = (id: number, over: Partial<TribeView> = {}) => ({ id, name: `T${id}`, color: TRIBE_COLORS[id], campX: 0, campY: 0, population: 20, ties: [], age: 'A', ...over }) as unknown as TribeView;

/** Couleur en OKLab : la distance y suit ce que l'œil distingue. */
function oklab([r, g, b]: Rgb): number[] {
  const f = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [f(r), f(g), f(b)];
  const l = Math.cbrt(0.4122 * R + 0.5363 * G + 0.0514 * B), m = Math.cbrt(0.2119 * R + 0.6807 * G + 0.1074 * B), s = Math.cbrt(0.0883 * R + 0.2817 * G + 0.63 * B);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}

describe('couleurs des tribus', () => {
  it('24 couleurs, toutes distinctes à l’œil', () => {
    const lab = TRIBE_COLORS.map(oklab);
    expect(lab.length).toBe(24);
    for (let i = 0; i < lab.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(...lab[i].map((v, k) => v - lab[j][k])) * 100).toBeGreaterThan(8);
  });

  it('une nouvelle tribu prend une couleur libre, puis celle d’une tribu disparue', () => {
    const all = TRIBE_COLORS.map((color) => ({ color, population: 10 }));
    expect(pickColor(all.slice(0, 7))).toBe(TRIBE_COLORS[7]);
    all[5].population = 0;
    expect(pickColor(all)).toBe(TRIBE_COLORS[5]);
  });
});

describe('cartes à thème', () => {
  it('diplomatie : une fois par paire, l’avis le plus froid, sans les disparues', () => {
    const tribes = [
      tribe(0, { ties: [{ id: 1, status: 'amicale', why: '' }, { id: 2, status: 'en guerre', why: '' }, { id: 3, status: 'alliée', why: '' }] }),
      tribe(1, { ties: [{ id: 0, status: 'méfiante', why: '' }] }),
      tribe(2, { ties: [{ id: 0, status: 'en guerre', why: '' }] }),
      tribe(3, { population: 0 }),
    ];
    expect(tiePairs(tribes, true).map((p) => p.status).sort()).toEqual(['en guerre', 'méfiante']);
    expect(tiePairs(tribes, false).map((p) => p.status)).toEqual(['en guerre']);
    // Vu par la tribu 0, la tribu 1 est une amie.
    expect(tiePairs(tribes, true, 0).find((p) => p.b.id === 1)?.status).toBe('amicale');
    const seen = landColors('diplomatie', [...tribes.slice(0, 3), tribe(3)], 1, []);
    expect(seen.get(1)).toEqual(SELF_COLOR);
    expect(seen.get(0)).toEqual(STATUS_COLOR.méfiante);
    expect(seen.get(3)).toEqual(UNKNOWN_COLOR);
  });

  it('diplomatie : un vassal et sa suzeraine ne font qu’un lien, même quand ils se méfient', () => {
    const tribes = [tribe(0, { ties: [{ id: 1, status: 'vassale', why: '' }] }), tribe(1, { ties: [{ id: 0, status: 'suzeraine', why: '' }] })];
    const pairs = tiePairs(tribes, false);
    expect(pairs.length).toBe(1);
    const realm = (overlord: number, vassals: number[], empire = '') => ({ overlord, vassals, empire }) as unknown as TribeView['realm'];
    const lands = landColors('diplomatie', [tribe(0, { realm: realm(-1, [1], 'Brolgat') }), tribe(1, { realm: realm(0, []) }), tribe(2)], -1, []);
    expect(lands.get(1)).toEqual(TRIBE_COLORS[0]);
    expect(lands.get(2)).not.toEqual(TRIBE_COLORS[2]);
    expect(realmTitle(tribe(0, { realm: realm(-1, [1], 'Brolgat') }))).toBe('Empire de Brolgat');
    // La flèche va vers la suzeraine, la tribu 0.
    expect(pairs[0].status === 'suzeraine' ? pairs[0].b.id : pairs[0].a.id).toBe(0);
  });

  it('diplomatie : deux empires en guerre ne font qu’un trait, sauf si l’on regarde l’un de leurs vassaux', () => {
    const realm = (overlord: number, vassals: number[]) => ({ overlord, vassals, empire: '' }) as unknown as TribeView['realm'];
    const foes = (...ids: number[]) => ids.map((id) => ({ id, status: 'en guerre' as const, why: '' }));
    const tribes = [tribe(0, { realm: realm(-1, [1]), ties: foes(2, 3) }), tribe(1, { realm: realm(0, []), ties: foes(2, 3) }), tribe(2, { realm: realm(-1, [3]), ties: foes(0, 1) }), tribe(3, { realm: realm(2, []), ties: foes(0, 1) })];
    expect(tiePairs(tribes, false).map((p) => [p.a.id, p.b.id])).toEqual([[0, 2]]);
    expect(tiePairs(tribes, false, 1)).toHaveLength(2);
  });

  it('diplomatie : tant que le monde est petit on trace tout, ensuite seulement les guerres et les liens des grandes', () => {
    const realm = (overlord: number, vassals: number[]) => ({ overlord, vassals, empire: '' }) as unknown as TribeView['realm'];
    /** `n` tribus toutes alliées ; les trois premières sont des villes, la 3 obéit à la 0, et les deux dernières se battent. */
    const world = (n: number) => Array.from({ length: n }, (_, a) => tribe(a, {
      color: TRIBE_COLORS[a % 24], population: a < 3 ? 900 - a : 20 + a, realm: a === 0 ? realm(-1, [3]) : realm(a === 3 ? 0 : -1, []),
      ties: Array.from({ length: n }, (_, b) => b).filter((b) => b !== a).map((b) => ({ id: b, status: a + b === 2 * n - 3 ? ('en guerre' as const) : ('alliée' as const), why: '' })),
    }));
    const small = tiePairs(world(6), false);
    expect(mainTies(small, world(6))).toHaveLength(small.length);
    const tribes = world(20), all = tiePairs(tribes, false), drawn = mainTies(all, tribes, 3);
    expect(all).toHaveLength(190);
    expect(drawn.map((p) => [p.a.id, p.b.id].sort((x, y) => x - y).join()).sort()).toEqual(['0,1', '0,2', '1,2', '18,19']);
    // Une vassale ne compte pas parmi les grandes, même peuplée : c'est sa suzeraine que l'on regarde.
    tribes[3].population = 5000;
    expect(mainTies(all, tribes, 3).some((p) => p.a.id === 3 || p.b.id === 3)).toBe(false);
    // Avec une tribu choisie, tous les siens.
    expect(tiePairs(tribes, false, 7)).toHaveLength(19);
  });

  it('les noms de la carte se partagent la place, glissent un peu, et ne s’écrivent pas sous le bandeau', () => {
    const taken: Box[] = [banner(400)];
    expect(settle(taken, 10, 40, 80, 14)).toBeNull();
    expect(settle(taken, 10, 100, 80, 14)).toEqual([10, 100, 80, 14]);
    expect(settle(taken, 50, 104, 80, 14)).toBeNull();
    expect(settle(taken, 50, 104, 80, 14, [0, -20, 20])).toEqual([50, 84, 80, 14]);
    expect(settle(taken, 50, 104, 80, 14, [0, -20, 20])).toEqual([50, 124, 80, 14]);
    expect(taken).toHaveLength(4);
  });

  it('âges : une couleur par âge, jusqu’à l’Antiquité', () => {
    expect(AGE_COLORS.length).toBe(AGES.length);
    expect(landColors('ages', [tribe(0, { age: 'Antiquité' })], -1, AGES).get(0)).toEqual(AGE_COLORS[AGES.indexOf('Antiquité')]);
  });

  it('régions : de proche en proche, même par-dessus le bord de la planète', () => {
    const at = (id: number, campX: number) => tribe(id, { campX });
    const groups = regions([at(0, 2), at(1, 198), at(2, 100), at(3, 10)], 200);
    expect(groups.map((g) => g.map((t) => t.id).sort())).toEqual([[0, 1, 3], [2]]);
  });

  it('les noms ne se chevauchent pas, et la tribu choisie garde toujours le sien', () => {
    const marks: TribeMark[] = Array.from({ length: 12 }, (_, k) => ({ x: 100 + k * 5, y: 100, text: `Tribu${k}`, color: [0, 0, 0], weight: k, first: k === 0 }));
    const at = placeMarks(marks, () => 50);
    expect(at[0]).not.toBeNull();
    const boxes = at.filter((p) => p !== null);
    expect(boxes.length).toBeLessThan(12);
    for (let i = 0; i < boxes.length; i++) for (let j = 0; j < i; j++) expect(Math.abs(boxes[i]![0] - boxes[j]![0]) >= 56 || Math.abs(boxes[i]![1] - boxes[j]![1]) >= 16).toBe(true);
  });

  it('produits : l’ambre passe de main en main, et la carte retrouve toute sa route', () => {
    const goods = (made: string[], bought: [string, number, number, number][] = []) =>
      ({ made: made.map((good) => ({ good, users: 0 })), bought: bought.map(([good, from, via, hops]) => ({ good, have: 1, from, via, hops })), comfort: 0 }) as unknown as TribeView['goods'];
    // 0 ramasse l'ambre, le vend à 1, qui en revend à 2 ; 3 tisse pour elle seule.
    const tribes = [tribe(0, { goods: goods(['ambre', 'étoffe']) }), tribe(1, { goods: goods([], [['ambre', 0, 0, 1]]) }), tribe(2, { goods: goods([], [['ambre', 0, 1, 2], ['étoffe', 3, 3, 1]]) }), tribe(3, { goods: goods(['étoffe']) })];
    const path = (focus: number) => legs(tribes, focus).map((l) => `${l.good} ${l.from.id}-${l.to.id}`).sort();
    expect(path(-1)).toEqual(['ambre 0-1', 'ambre 1-2', 'étoffe 3-2']);
    expect(path(2)).toEqual(['ambre 0-1', 'ambre 1-2', 'étoffe 3-2']);
    expect(path(3)).toEqual(['étoffe 3-2']);
    expect(traded(tribes)[0]).toEqual({ good: 'ambre', users: 2 });
    expect(specialty(tribes[0])).toBe('ambre');
    expect(specialty(tribes[3])).toBe('étoffes');
  });
});

describe('histoire en grand', () => {
  it('colore les plus grandes tribus vivantes, ou celles qu’on a choisies', () => {
    const v = Array.from({ length: 20 }, (_, id) => ({ id, value: id, alive: id !== 19 }));
    expect([...highlighted(v, new Set())].sort((a, b) => a - b)).toEqual([11, 12, 13, 14, 15, 16, 17, 18]);
    expect([...highlighted(v, new Set([3]))]).toEqual([3]);
  });

  it('écarte les noms au bout des courbes sans sortir du graphique', () => {
    const ys = spread([100, 100, 98, 101], 15, 0, 110).sort((a, b) => a - b);
    expect(ys[3]).toBeLessThanOrEqual(110);
    for (let k = 1; k < 4; k++) expect(ys[k] - ys[k - 1]).toBeGreaterThanOrEqual(15);
  });

  it('gradue avec des pas ronds', () => {
    expect([0.3, 1.5, 12, 23, 70].map(niceStep)).toEqual([1, 2, 20, 50, 100]);
  });
});

describe('les noms de la carte, à plat comme en relief', () => {
  /** Une feuille qui ne dessine rien, mais note ce que l'on écrit, et où. */
  function written(tribes: TribeView[], zoom: number) {
    const out: { text: string; box: Box }[] = [], taken: Box[] = [];
    const ctx = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }), fillText: (text: string) => out.push({ text, box: taken[taken.length - 1] }) } as Record<string, unknown>, { get: (o, k) => o[k as string] ?? (() => {}), set: () => true });
    drawQuarters(ctx as unknown as CanvasRenderingContext2D, (x, y) => [400 + x * zoom, 300 + y * zoom], zoom, tribes, [], 1000, [800, 600], (t) => `${t.name} · ${t.population}`, taken);
    return out;
  }

  it('la ville s’écrit d’abord, les petites tribus autour, et rien ne se chevauche', () => {
    const near = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => tribe(k, { reach: 1, farms: [], campX: (k % 3) * 0.4, campY: k * 0.1 }));
    const names = written([...near, tribe(9, { reach: 2, farms: [], city: 'Brolgat', population: 900 })], 34);
    expect(names[0].text).toBe('BROLGAT');
    expect(names.length).toBeGreaterThan(2);
    expect(names.length).toBeLessThan(9);
    for (const [i, a] of names.entries()) for (const b of names.slice(0, i)) expect(hits(a.box, b.box)).toBe(false);
  });

  it('avant les villes, chaque tribu a déjà son nom sur la carte', () => {
    expect(written([tribe(1, { reach: 1, farms: [] }), tribe(2, { reach: 1, farms: [], campX: 9 })], 34).map((n) => n.text)).toEqual(['T1 · 20', 'T2 · 20']);
  });
});
