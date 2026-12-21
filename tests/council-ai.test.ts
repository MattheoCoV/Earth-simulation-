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

  it('sans IA, rien ne change : le chef décide d’instinct', () => {
    aiCouncil.on = false;
    aiCouncil.reset();
    days(30, 1100);
    expect(aiCouncil.outbox.length).toBe(0);
  });
});
