import { describe, expect, it } from 'vitest';
import { People } from '../src/agents/people';
import { decode, encode, loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { overflow, squeeze, unsqueeze, type Card } from '../src/worker/shelf';
import { since } from '../src/ui/planets';

const live = (sim: Simulation, days: number) => {
  for (let k = 0; k < days * TICKS_PER_DAY; k++) sim.step();
  return sim;
};
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, k) => v === b[k]);
const young = live(new Simulation(7, 128, 64), 60);
const saved = saveSim(young, { told: 3 });

describe('Sauvegarde', () => {
  it('relit exactement ce qui a été écrit', () => {
    const shared = { a: 1 };
    const v = {
      n: [0, -1, 1.5, -0, NaN, Infinity, 2 ** 31, -(2 ** 40), 0.1], s: ['', 'été', '« Yuasvi »'], nothing: null, u: undefined, yes: true,
      m: new Map<unknown, unknown>([[1, shared], ['x', new Set([shared, 2])]]), t: [new Float32Array([1.5, NaN]), new Int16Array([-3]), new Uint8Array(3).subarray(1)],
    };
    const back = decode(encode(v)) as typeof v;
    expect(back).toEqual(v);
    expect(Object.is(back.n[3], -0)).toBe(true);
    expect('u' in back).toBe(true);
    // Deux chemins vers le même objet restent le même objet.
    expect([...(back.m.get('x') as Set<unknown>)][0]).toBe(back.m.get(1));
  });

  it("refuse ce qu'elle ne sait pas écrire plutôt que de l'oublier", () => {
    class Unknown {}
    expect(() => encode({ here: new Unknown() })).toThrow(/planète\.here/);
    expect(() => encode({ f: () => 1 })).toThrow(/planète\.f/);
    expect(() => decode(saved.subarray(0, saved.length / 2))).toThrow();
  });

  it("une planète reprise vit la même histoire que si on ne l'avait jamais quittée", () => {
    const { sim: back, page } = loadSim(saved);
    expect(page).toEqual({ told: 3 });
    expect(back.people).toBeInstanceOf(People);
    live(back, 40);
    live(young, 40);
    expect(back.tick).toBe(young.tick);
    expect(back.people.count).toBe(young.people.count);
    // Octet pour octet : les gens, le climat, les feux, la chronique et le hasard à venir.
    expect(same(saveSim(back), saveSim(young))).toBe(true);
  }, 60_000);

  it("une planète d'une ancienne version reçoit ce qui a été ajouté depuis", () => {
    const old = decode(saved) as { version: number; sim: Simulation };
    // Comme si ces propriétés n'existaient pas encore.
    const people = old.sim.people as unknown as Record<string, unknown>;
    delete people.lastBirth;
    (people['blank'] as Map<string, number>).delete('lastBirth');
    delete people.battles;
    delete (people.know as Record<string, unknown>).wheel;
    for (const t of old.sim.people.tribes as unknown as Record<string, unknown>[]) {
      delete t.feuds;
      delete (t.wants as Record<string, unknown>).sel;
    }
    const { sim } = loadSim(encode(old));
    const p = sim.people;
    expect(p.lastBirth[0]).toBe(-1e9);
    expect(p.lastBirth.length).toBe(p.capacity);
    expect(p.battles).toEqual([]);
    expect(p.know.wheel).toHaveLength(p.capacity);
    expect(p.tribes[0].wants.sel).toBe(0);
    expect(p.tribes[0].feuds).toEqual({});
    expect(p.tribes[0].feuds).not.toBe(p.tribes[1].feuds);
    live(sim, 20);
    expect(p.population).toBeGreaterThan(0);
  }, 60_000);

  it('un fichier venu de quelqu’un d’autre ne peut rien glisser dans la page', () => {
    expect(decode(encode({ name: '<img src=x onerror="alert(1)">' }), true)).toEqual({ name: 'img src=x onerror=alert(1)' });
  });

  it('se compresse, et se relit même sans avoir été compressée', async () => {
    const small = await squeeze(saved);
    expect(small.length).toBeLessThan(saved.length / 2);
    expect(same(await unsqueeze(small), saved)).toBe(true);
    expect(await unsqueeze(saved)).toBe(saved);
  });
});

describe('Étagère des planètes', () => {
  const card = (id: string, tick: number, seen: number) => ({ id, tick, seen }) as Card;

  it("pleine, elle laisse partir la planète la plus jeune, jamais celle qu'on regarde ni la dernière quittée", () => {
    const all = [card('ancienne', 9000, 1), card('en cours', 1, 9), card('dernière', 2, 8), card('jeune', 50, 3), card('moyenne', 400, 2)];
    expect(overflow(all, 'en cours', 5)).toEqual([]);
    expect(overflow(all, 'en cours', 4)).toEqual(['jeune']);
    expect(overflow(all, 'en cours', 3)).toEqual(['jeune', 'moyenne']);
  });

  it('dit depuis quand on a quitté une planète', () => {
    const min = 60_000;
    expect([since(0), since(20 * min), since(60 * min), since(5 * 60 * min), since(26 * 60 * min), since(72 * 60 * min)]).toEqual(["à l'instant", 'il y a 20 minutes', 'il y a 1 heure', 'il y a 5 heures', 'hier', 'il y a 3 jours']);
  });
});
