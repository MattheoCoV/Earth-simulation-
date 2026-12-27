import { describe, expect, it } from 'vitest';
import { direct, network, roadThrough, stopsOf, type Node } from '../src/world/network';
import type { Waterways } from '../src/world/waterways';

const W = 100;
/** Une terre sans rivière ni lac. */
const dry = new Proxy({ world: { width: W, height: 60 } }, { get: (o, k) => (k in o ? o[k as 'world'] : () => false) }) as unknown as Waterways;
const at = (id: number, campX: number, campY: number, population = 50): Node => ({ id, campX, campY, reach: 0.5, population }) as Node;
type Roads = Record<number, [number, number][]>;
const net = (nodes: Node[], roads: Roads) => network(nodes, (id) => roads[id] ?? [], W);

describe('le réseau des chemins', () => {
  const line = [at(0, 10, 10), at(1, 20, 10), at(2, 15, 11)];
  const all: Roads = { 0: [[1, 0.8], [2, 0.5]], 1: [[2, 0.5]] };

  it('passe par le village presque sur le trajet au lieu d’ouvrir une route de plus', () => {
    const n = net(line, all);
    expect(n.links.map(([a, b]) => [a, b])).toEqual([[0, 2], [1, 2]]);
    expect(stopsOf(n, 0, 1)).toEqual([0, 2, 1]);
    expect(direct(n, 0, 1)).toBe(false);
    // Ceux qui passent usent la route : elle sert plus que ses seuls voisins ne l'usent.
    for (const [, , use] of n.links) expect(use).toBeGreaterThan(0.5);
  });

  it('garde la route directe quand le détour est trop long, ou quand le village d’étape est mort', () => {
    expect(direct(net([line[0], line[1], at(2, 15, 18)], all), 0, 1)).toBe(true);
    const dead = net([line[0], line[1], at(2, 15, 11, 0)], all);
    expect(dead.links).toEqual([[0, 1, 0.8]]);
  });

  it('ne sépare jamais deux villages qu’un chemin reliait', () => {
    // Trente villages au hasard, tous reliés à moins de quinze cases.
    const nodes = Array.from({ length: 30 }, (_, k) => at(k, (k * 37) % 61, (k * 23) % 47)), roads: Roads = {};
    for (const a of nodes) roads[a.id] = nodes.filter((b) => b.id > a.id && Math.hypot(a.campX - b.campX, a.campY - b.campY) < 15).map((b) => [b.id, 0.6]);
    const n = net(nodes, roads), drawn = new Set(n.links.map(([a, b]) => `${a}-${b}`));
    let before = 0;
    for (const a of nodes) for (const [b] of roads[a.id]) {
      before++;
      const stops = stopsOf(n, a.id, b);
      expect([stops[0], stops[stops.length - 1]]).toEqual([a.id, b]);
      for (let k = 1; k < stops.length; k++) expect(drawn.has(`${Math.min(stops[k - 1], stops[k])}-${Math.max(stops[k - 1], stops[k])}`)).toBe(true);
    }
    expect(drawn.size).toBeLessThan(before * 0.7);
  });

  it('suit le même tracé dans les deux sens, même par-dessus le bord de la carte', () => {
    const nodes = [at(0, 96, 10), at(1, 6, 10), at(2, 1, 11)], n = net(nodes, all);
    const go = roadThrough(n, nodes, 0, 1, W, dry), back = roadThrough(n, nodes, 1, 0, W, dry);
    expect(go.length).toBe(back.length);
    for (let k = 1; k < go.length; k++) expect(Math.hypot(go[k][0] - go[k - 1][0], go[k][1] - go[k - 1][1])).toBeLessThan(2);
    expect(go[0][0]).toBeCloseTo(96, 0);
    expect(go[go.length - 1][0]).toBeCloseTo(106, 0);
    expect(back[0][0] - back[back.length - 1][0]).toBeCloseTo(10, 0);
  });
});
