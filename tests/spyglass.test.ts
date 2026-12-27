import { describe, expect, it } from 'vitest';
import { packPeople, type PeopleView } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { Lookout, sightsOf, type Sight } from '../src/ui/spyglass';

describe('la lunette', () => {
  const sim = new Simulation(5, 256, 128), v: PeopleView = packPeople(sim.people, sim.tick), tribes = v.tribes;
  const nowhere = () => false;
  const sight = (key: string, weight: number, most = 20000): Sight => ({ key, x: 1, y: 1, span: 2, title: key, line: '', weight, most });
  /** Laisse passer du temps, dix images par seconde. */
  const pass = (l: Lookout, list: Sight[], from: number, ms: number, seen: (s: Sight) => boolean = nowhere) => {
    let s: Sight | null = l.now;
    for (let t = from; t <= from + ms; t += 100) s = l.look(list, tribes, seen, t);
    return s?.key ?? null;
  };

  it('trouve ce qui se passe en ce moment : une bataille, un siège, un incendie, et pas ce qui est fini', () => {
    const battle = { id: 4, kind: 'assaut' as const, x: 10, y: 10, a: 0, b: 1, start: 0, end: -1, won: false, men: [120, 80] as [number, number], dead: [10, 0] as [number, number] };
    const w = { ...v, battles: [battle, { ...battle, id: 5, end: 12 }], armies: [{ id: 9, state: 'siège', tribe: 0, target: 2, men: 60, days: 34 }], tribes: tribes.map((t, k) => (k === 3 ? { ...t, population: 200, blaze: 0.5 } : t)) } as unknown as PeopleView;
    const list = sightsOf(w, 100);
    expect(list.map((s) => s.key)).toEqual(['bataille-4', 'feu-3', 'siège-9']);
    expect(list[0].line).toBe('190 combattants');
    expect(list[2].line).toMatch(/^34e jour, 60 hommes de /);
    // Ce qui touche notre peuple passe devant.
    expect(sightsOf(w, 100, 2)[1].key).toBe('siège-9');
  });

  it('montre le plus important, reste un peu après la fin, puis se repose', () => {
    const l = new Lookout(), a = sight('siège', 7), b = sight('bataille', 12);
    expect(l.look([a, b], tribes, nowhere, 1000)?.key).toBe('bataille');
    expect(pass(l, [a], 1100, 2000)).toBe('bataille');
    expect(pass(l, [a], 3100, 3000)).toBe(null);
    expect(pass(l, [a], 6200, 8000)).toBe('siège');
  });

  it('ne saute pas d’une chose à l’autre, sauf pour bien plus grave', () => {
    const l = new Lookout(), a = sight('siège', 7), near = sight('émeute', 8), big = sight('bataille', 12);
    l.look([a], tribes, nowhere, 1000);
    expect(pass(l, [a, near], 1100, 9000)).toBe('siège');
    const m = new Lookout();
    m.look([a], tribes, nowhere, 1000);
    expect(pass(m, [a, big], 1100, 3000)).toBe('siège');
    expect(pass(m, [a, big], 4100, 3000)).toBe('bataille');
  });

  it('se ferme quand on le voit déjà, quand on l’a assez vu, ou quand on la referme', () => {
    const l = new Lookout(), a = sight('siège', 7, 5000);
    l.look([a], tribes, nowhere, 1000);
    expect(l.look([a], tribes, () => true, 1100)).toBe(null);
    const m = new Lookout();
    m.look([a], tribes, nowhere, 1000);
    expect(pass(m, [a], 1100, 40000)).toBe(null);
    const n = new Lookout();
    n.look([a], tribes, nowhere, 1000);
    n.shut(1100);
    expect(pass(n, [a], 1200, 60000)).toBe(null);
  });

  it('montre le prochain incendie de la même ville, même si l’on a refermé le premier', () => {
    const l = new Lookout(), fire = sight('feu-3', 9);
    l.look([fire], tribes, nowhere, 1000);
    l.shut(1100);
    expect(pass(l, [fire], 1200, 60000)).toBe(null);
    pass(l, [], 61300, 32000);
    expect(pass(l, [fire], 93400, 1000)).toBe('feu-3');
  });

  it('garde une ville à l’œil quand il ne se passe rien, et y revient après', () => {
    const l = new Lookout(), t = tribes[0], b = sight('bataille', 12, 6000);
    l.pinned = t.id;
    expect(l.look([], tribes, nowhere, 1000)?.key).toBe(`garde-${t.id}`);
    expect(pass(l, [], 1100, 100000)).toBe(`garde-${t.id}`);
    expect(pass(l, [b], 101200, 5000)).toBe('bataille');
    expect(pass(l, [b], 106300, 9000)).toBe(`garde-${t.id}`);
    l.shut(120000);
    expect(l.pinned).toBe(-1);
  });

  it('une grande nouvelle ouvre la lunette sur la ville, une dizaine de secondes', () => {
    const l = new Lookout(), t = tribes[1];
    l.hear(t, 'Une cité est née.', 9, 1000);
    expect(l.look([], tribes, nowhere, 1000)?.line).toBe('Une cité est née.');
    expect(l.now?.x).toBe(t.campX);
    expect(pass(l, [], 1100, 20000)).toBe(null);
  });
});
