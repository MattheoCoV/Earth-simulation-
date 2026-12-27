import { describe, expect, it } from 'vitest';
import { packPeople } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { dailyAnnals, noteDeed, type War } from '../src/society/annals';
import { endWar, startWar } from '../src/society/diplomacy';
import { WarEndPage, WarWatch, ledgerOf, worthPage } from '../src/ui/war-end';
import { warsPage } from '../src/ui/lore/wars';
import { momentKind } from '../src/ui/moments';
import { front } from './front';

const DAY = 24, YEAR = 8640;

describe('le livre des guerres', () => {
  it('note une vraie guerre : qui, les batailles, et autant de morts que l’on en enterre', () => {
    const f = front(130, 75), { p, sim, A, B } = f;
    // (Sans grenier pour un tribut, on pille : une bataille, puis un sac.)
    A.granary = 0.3;
    dailyAnnals(p, sim.chronicle, 0);
    const [w] = p.annals.wars;
    expect([w.a, w.b, w.end]).toEqual([A.id, B.id, -1]);
    f.march();
    expect(f.days(200, () => w.deeds.length > 0)).toBe(true);
    const b = { ...p.battles.find((o) => o.end >= 0)! };
    expect(f.days(20, () => w.deeds.length > 1)).toBe(true);
    expect(w.deeds.map((d) => d.kind)).toEqual(['plaine', 'sac']);
    expect(w.deeds[0]).toMatchObject({ won: 0, men: [b.startA, b.startB], dead: [b.deadA, b.deadB] });
    expect(w.dead).toEqual([b.deadA, b.deadB]);
    expect(b.deadA + b.deadB).toBeGreaterThan(0);
  });

  it('range chacun dans son camp, même quand c’est l’autre qui attaque ce jour-là', () => {
    const { p, sim, A, B } = front(80, 80);
    dailyAnnals(p, sim.chronicle, 0);
    const [w] = p.annals.wars;
    noteDeed(p, A, B, 'plaine', true, [50, 30], [4, 9], DAY);
    noteDeed(p, B, A, 'assaut', true, [40, 20], [2, 7], 2 * DAY);
    expect(w.deeds.map((d) => [d.won, d.men, d.dead])).toEqual([[0, [50, 30], [4, 9]], [1, [20, 40], [7, 2]]]);
    expect(w.dead).toEqual([11, 11]);
  });

  it('range une alliée du bon côté, au lieu d’ouvrir une deuxième guerre', () => {
    const { p, sim, A, B, C } = front(80, 80);
    dailyAnnals(p, sim.chronicle, 0);
    startWar(C, B, DAY);
    C.aims[B.id] = 'aide';
    dailyAnnals(p, sim.chronicle, DAY);
    expect(p.annals.wars).toHaveLength(1);
    expect(p.annals.wars[0].sides).toEqual([[A.id, C.id], [B.id]]);
  });

  it('ferme le livre à la paix, dit qui a gagné, et compte les guerres qui recommencent', () => {
    const { p, sim, A, B, told } = front(80, 80);
    A.aims[B.id] = 'pirates';
    dailyAnnals(p, sim.chronicle, 0);
    noteDeed(p, A, B, 'plaine', true, [50, 30], [4, 9], DAY);
    noteDeed(p, A, B, 'assaut', true, [50, 30], [4, 9], 9 * DAY);
    A.tally[B.id] = 2;
    dailyAnnals(p, sim.chronicle, 10 * DAY);
    endWar(A, B, YEAR);
    dailyAnnals(p, sim.chronicle, YEAR);
    const [w] = p.annals.wars;
    expect([w.name, w.end, w.won]).toEqual(['la guerre des Pirates', YEAR, 0]);
    expect(told(/guerre des Pirates/i)).toBe(true);
    // La même, trois ans plus tard.
    startWar(A, B, 3 * YEAR);
    A.aims[B.id] = 'pirates';
    dailyAnnals(p, sim.chronicle, 3 * YEAR);
    expect(p.annals.wars[1].name).toBe('la deuxième guerre des Pirates');
  });

  it('n’écrit rien quand personne ne s’est battu, et ne garde que les plus grandes', () => {
    const { p, sim, A, B } = front(80, 80);
    dailyAnnals(p, sim.chronicle, 0);
    endWar(A, B, DAY);
    dailyAnnals(p, sim.chronicle, DAY);
    expect(p.annals.wars).toHaveLength(0);
    for (let k = 1; k <= 90; k++) {
      startWar(A, B, k * YEAR);
      dailyAnnals(p, sim.chronicle, k * YEAR);
      noteDeed(p, A, B, 'plaine', true, [50, 30], [k === 1 ? 400 : 1, 1], k * YEAR + DAY);
      endWar(A, B, k * YEAR + 2 * DAY);
      dailyAnnals(p, sim.chronicle, k * YEAR + 2 * DAY);
    }
    expect(p.annals.wars.length).toBeLessThanOrEqual(61);
    expect(p.annals.wars[0].dead[0]).toBe(400);
  });

  it('se garde avec la planète, et une ancienne planète ouvre un livre vide', () => {
    const sim = new Simulation(5, 256, 128), [A, B] = sim.people.tribes;
    startWar(A, B, sim.tick);
    noteDeed(sim.people, A, B, 'plaine', true, [50, 30], [4, 9], sim.tick);
    const back = loadSim(saveSim(sim)).sim;
    expect(back.people.annals).toEqual(sim.people.annals);
    delete (sim.people as Partial<typeof sim.people>).annals;
    const old = loadSim(saveSim(sim)).sim;
    expect(old.people.annals.wars).toEqual([]);
    dailyAnnals(old.people, old.chronicle, old.tick);
    expect(old.people.annals.wars).toHaveLength(1);
  });
});

describe('ce que l’on en lit', () => {
  const setup = () => {
    const f = front(80, 80), { p, sim, A, B } = f;
    A.aims[B.id] = 'terres';
    dailyAnnals(p, sim.chronicle, 0);
    noteDeed(p, A, B, 'plaine', true, [50, 30], [4, 9], DAY);
    noteDeed(p, A, B, 'mer', false, [6, 5], [30, 12], 2 * DAY, [3, 1]);
    noteDeed(p, A, B, 'prise', true, [40, 0], [0, 0], 3 * DAY);
    return { ...f, w: p.annals.wars[0] };
  };

  it('écrit la page, avec les deux camps et leurs batailles', () => {
    const { p, A } = setup(), v = packPeople(p, 4 * DAY), html = warsPage({ v, tick: 4 * DAY, t: v.tribes[A.id] });
    expect(html).toContain('En ce moment');
    expect(html).toContain('6 navires contre 5');
    expect(html).toContain('4 navires coulés, 42 morts');
    expect(html).not.toMatch(/undefined|NaN/);
  });

  it('met les comptes camp contre camp', () => {
    const { w } = setup();
    expect(ledgerOf(w)).toEqual([['Morts', [34, 21]], ['Combattants engagés', [90, 30]], ['Batailles gagnées', [1, 1]], ['Villes prises', [1, 0]], ['Navires perdus', [3, 1]]]);
  });

  it('n’ouvre une page que pour les nôtres, ou pour une très grande guerre', () => {
    const { w, A, C } = setup();
    expect(worthPage(w, A.id)).toBe(true);
    expect(worthPage(w, C.id)).toBe(false);
    expect(worthPage(w, -1)).toBe(false);
    expect(worthPage({ ...w, dead: [60, 40] }, -1)).toBe(true);
    // Une seule fois, le jour de la paix ; jamais en ouvrant une planète.
    const watch = new WarWatch(), over: War = { ...w, end: 9 * DAY };
    expect(watch.look([over], true)).toEqual([]);
    expect(watch.look([over], false)).toEqual([]);
    watch.look([w], false);
    expect(watch.look([over], false)).toEqual([over]);
    expect(watch.look([over], false)).toEqual([]);
    expect(WarEndPage).toBeDefined();
  });

  it('se reconnaît dans la chronique, quelle que soit la façon de le dire', () => {
    for (let k = 0; k < 3; k++) {
      const { p, sim, A, B } = setup();
      p.concert.told['livre-des-guerres'] = k;
      endWar(A, B, YEAR);
      dailyAnnals(p, sim.chronicle, YEAR);
      const line = sim.chronicle.events.at(-1)!;
      expect(line.text).toMatch(/guerre/);
      expect(momentKind(line.text).icon).toBe('book-open');
      expect(momentKind(line.text).weight).toBe(8);
    }
  });
});
