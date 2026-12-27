import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { Action, FireFirst } from '../src/agents/people';
import { INVENTIONS, dailyInventions, inventHour } from '../src/mind/inventions';

describe('les petites découvertes de la préhistoire', () => {
  const sim = new Simulation(11, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const t = p.tribes[0];
  const i = (p.members[t.id] ?? []).find((k) => p.alive[k] && p.age[k] >= 14)!;
  const W = sim.world.width;

  it('chaque découverte a ce qu’il faut pour naître, sauf celles qui viennent du deuil', () => {
    for (const d of INVENTIONS) {
      expect(d.verb.length).toBeGreaterThan(3);
      if (d.id !== 'burial') expect(d.during.length).toBeGreaterThan(0);
    }
  });

  it('on ne fait pas d’arc sans savoir faire de corde ni d’épieu', () => {
    const tile = Math.floor(p.y[i]) * W + Math.floor(p.x[i]);
    sim.climate.game[tile] = 1;
    const rng = new Rng(5);
    for (let k = 0; k < 200000; k++) inventHour(p, i, Action.Hunt, t, sim.world, sim.climate, tile, rng, sim.chronicle, k);
    expect(p.know.bow[i]).toBe(0);
  });

  it('une tribu qui sait les cordes, l’épieu, la chasse… finit par inventer l’arc', () => {
    p.know.cord[i] = 1;
    p.know.spear[i] = 1;
    p.know.bow[i] = 0;
    const tile = Math.floor(p.y[i]) * W + Math.floor(p.x[i]);
    const rng = new Rng(7);
    let k = 0;
    for (; k < 2e6 && p.know.bow[i] < 0.3; k++) inventHour(p, i, Action.Hunt, t, sim.world, sim.climate, tile, rng, sim.chronicle, k);
    expect(p.know.bow[i]).toBeGreaterThanOrEqual(0.3);
    expect(t.found).toContain('bow');
    expect(sim.chronicle.events.some((e) => e.text.includes("invente l'arc"))).toBe(true);
  });

  it('un savoir que plus personne ne porte se perd', () => {
    for (const j of p.members[t.id] ?? []) p.know.bow[j] = 0;
    dailyInventions(p, sim.chronicle, 1);
    expect(t.found).not.toContain('bow');
    expect(sim.chronicle.events.some((e) => e.text.includes('chasser à l’arc : ce savoir est perdu'))).toBe(true);
  });

  it('champs, poteries, haches polies et meules : la tribu entre dans le Néolithique', () => {
    for (const id of ['cord', 'fish', 'net', 'basket', 'pottery', 'polish', 'grind'] as const) p.know[id][i] = 1;
    t.fireFirsts |= FireFirst.Sown | FireFirst.Shelter;
    dailyInventions(p, sim.chronicle, 2);
    expect(t.age).toBe(4);
    expect(sim.chronicle.events.some((e) => e.text.includes('entre dans le Néolithique'))).toBe(true);
  });
});

import { People } from '../src/agents/people';

describe('place pour tout le monde', () => {
  it('les tableaux s’agrandissent quand il naît plus de monde que prévu', () => {
    const sim = new Simulation(11, 256, 128);
    const p = new People(8);
    const t = sim.people.tribes[0];
    const rng = new Rng(1);
    for (let k = 0; k < 20; k++) expect(p.add(t, 1, 1, 20, k % 2, `n${k}`, rng)).toBe(k);
    expect(p.capacity).toBeGreaterThanOrEqual(20);
    expect(p.mother[19]).toBe(-1);
    expect(p.lastBirth[19]).toBe(-1e9);
    expect(p.know.bow.length).toBe(p.capacity);
  });
});

import { AGES, nextAge } from '../src/mind/inventions';

describe('les âges', () => {
  it('dix-sept âges, du Paléolithique inférieur à l’Âge des étoiles', () => {
    expect(AGES[0]).toBe('Paléolithique inférieur');
    expect(AGES[9]).toBe('Renaissance');
    expect(AGES[AGES.length - 1]).toBe('Âge des étoiles');
    expect(AGES.length).toBe(17);
    expect(new Set(AGES).size).toBe(AGES.length);
  });

  it('le feu gardé et la pierre taillée font entrer dans le Paléolithique moyen, et la fiche dit ce qui manque ensuite', () => {
    const sim = new Simulation(12, 256, 128);
    const p = sim.people;
    p.refreshMembers();
    const t = p.tribes[0];
    dailyInventions(p, sim.chronicle, 1);
    expect(t.age).toBe(0);
    expect(nextAge(t)!.missing.length).toBe(2);
    t.fireFirsts |= FireFirst.Kept | FireFirst.Tool;
    dailyInventions(p, sim.chronicle, 2);
    expect(t.age).toBe(1);
    expect(sim.chronicle.events.some((e) => e.text.includes('Paléolithique moyen'))).toBe(true);
    expect(nextAge(t)!.name).toBe('Paléolithique supérieur');
  });

  it('une ville d’usines ne crie pas à la nouveauté pour une arbalète', () => {
    const tell = (age: number) => {
      const sim = new Simulation(13, 256, 128), p = sim.people;
      p.refreshMembers();
      const t = p.tribes[0], i = (p.members[t.id] ?? []).find((k) => p.alive[k] && p.age[k] >= 14)!, tile = Math.floor(p.y[i]) * sim.world.width + Math.floor(p.x[i]);
      Object.assign(t, { age, population: 80, atWar: [1], city: 'Nakro' });
      t.fireFirsts |= FireFirst.Village;
      t.granary = 1;
      t.modern.open = age >= 10;
      p.know.bow[i] = p.know.iron[i] = 1;
      p.know.crossbow[i] = 0;
      const rng = new Rng(3), before = sim.chronicle.events.length;
      for (let k = 0; k < 4e6 && !t.found.includes('crossbow'); k++) inventHour(p, i, Action.Defend, t, sim.world, sim.climate, tile, rng, sim.chronicle, k);
      expect(t.found).toContain('crossbow');
      return sim.chronicle.events.slice(before).some((e) => e.text.includes('arbalète'));
    };
    expect(tell(8)).toBe(true);
    expect(tell(12)).toBe(false);
  });

  it('pas de bronze sans cuivre', () => {
    const sim = new Simulation(13, 256, 128);
    const p = sim.people;
    p.refreshMembers();
    const t = p.tribes[0];
    const i = (p.members[t.id] ?? []).find((k) => p.alive[k] && p.age[k] >= 14)!;
    const tile = Math.floor(p.y[i]) * sim.world.width + Math.floor(p.x[i]);
    const rng = new Rng(3);
    for (let k = 0; k < 200000; k++) inventHour(p, i, Action.Knap, t, sim.world, sim.climate, tile, rng, sim.chronicle, k);
    expect(p.know.bronze[i]).toBe(0);
  });
});
