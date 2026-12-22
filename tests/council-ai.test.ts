import { afterAll, describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { leaderOf } from '../src/agents/people';
import { dailyDiplomacy, remember } from '../src/society/diplomacy';
import { aiCouncil } from '../src/society/council-ai';

describe('le conseil des chefs avec une IA locale', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const [A, B] = p.tribes;
  B.campX = A.campX + 5;
  B.campY = A.campY;
  const rng = new Rng(8);
  const days = (n: number, from: number) => {
    for (let d = 0; d < n; d++) dailyDiplomacy(p, rng, sim.chronicle, (from + d) * 24, sim.world.width);
  };
  afterAll(() => {
    aiCouncil.on = false;
    aiCouncil.reset();
  });

  it('quand la question se pose, le chef la pose à l’IA au lieu de décider d’instinct', () => {
    aiCouncil.on = true;
    p.caution[leaderOf(p, A)] = 0;
    p.generosity[leaderOf(p, A)] = 0;
    remember(A, B, 'pille', -1.5, 'ils ont pillé notre camp', 1000 * 24);
    days(12, 1000);
    expect(aiCouncil.outbox.length).toBeGreaterThan(0);
    const q = aiCouncil.outbox.find((r) => r.facts.a === A.id)!;
    expect(q.kind).toBe('guerre');
    expect(q.facts.reasons.join(' ')).toContain('pillé');
    expect(A.atWar).not.toContain(B.id);
    // Une seule question à la fois pour ces deux tribus.
    days(12, 1012);
    expect(aiCouncil.outbox.filter((r) => r.facts.a === A.id).length).toBe(1);
  });

  it('sa réponse et ses mots entrent dans la chronique', () => {
    const q = aiCouncil.outbox.find((r) => r.facts.a === A.id)!;
    aiCouncil.outbox = [];
    aiCouncil.answer({ id: q.id, yes: true, speech: 'Ils ont pris notre viande, nous irons la reprendre.' });
    days(1, 1030);
    expect(A.atWar).toContain(B.id);
    expect(sim.chronicle.events.some((e) => e.text.includes('« Ils ont pris notre viande'))).toBe(true);
  });

  it('un « non » de l’IA tient un an, même si l’instinct pousse à la guerre', () => {
    A.atWar = [];
    B.atWar = [];
    A.truce = {};
    A.askedAt = -1e9;
    A.memory[B.id] = [];
    aiCouncil.reset();
    const angry = (t: number) => remember(A, B, 'pille', -2, 'ils ont pillé notre camp', t * 24, 2);
    angry(2000);
    days(12, 2000);
    const q = aiCouncil.outbox.find((r) => r.facts.a === A.id && r.kind === 'guerre')!;
    aiCouncil.outbox = [];
    aiCouncil.answer({ id: q.id, yes: false, speech: 'Nos enfants ont besoin de nous.' });
    for (let d = 2012; d < 2352; d += 20) {
      angry(d);
      // B ne doit pas déclencher la guerre à sa place.
      B.memory[A.id] = [];
      days(20, d);
      for (const r of aiCouncil.outbox) aiCouncil.drop(r.id);
      aiCouncil.outbox = [];
      expect(A.atWar).not.toContain(B.id);
    }
    // Un an plus tard, la question peut se poser de nouveau.
    angry(2380);
    days(12, 2380);
    expect(aiCouncil.outbox.some((r) => r.facts.a === A.id && r.kind === 'guerre')).toBe(true);
  });

  it('sans IA, rien ne change : le chef décide d’instinct', () => {
    aiCouncil.on = false;
    aiCouncil.reset();
    days(30, 1100);
    expect(aiCouncil.outbox.length).toBe(0);
  });
});
