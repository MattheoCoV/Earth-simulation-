import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { borrowWord, dailySpeech, eloquence, understanding } from '../src/society/speech';

describe('les mots des tribus', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const [A, B] = p.tribes;
  const rng = new Rng(6);

  it('chaque tribu a ses propres mots, différents les uns des autres', () => {
    const words = Object.values(A.words);
    expect(words.length).toBeGreaterThanOrEqual(8);
    expect(new Set(words).size).toBe(words.length);
    expect(understanding(A, A)).toBe(1);
    expect(understanding(A, B)).toBeLessThan(0.5);
  });

  it('une tribu nomme ce qu’elle découvre, et a alors plus de mots pour transmettre', () => {
    const before = eloquence(A);
    p.kKnap[p.members[A.id][0]] = 1;
    dailySpeech(p, rng, sim.chronicle, 0);
    expect(A.words['pierre taillée']).toBeTruthy();
    expect(eloquence(A)).toBeGreaterThan(before);
  });

  it('entre amis, on s’emprunte des mots et on se comprend mieux', () => {
    const before = understanding(A, B);
    for (let k = 0; k < 200; k++) borrowWord(A, B, rng);
    expect(understanding(A, B)).toBeGreaterThan(before);
  });
});
