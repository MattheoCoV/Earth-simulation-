import { describe, expect, it } from 'vitest';
import type { CouncilRequest } from '../src/society/council-ai';
import { addEntry, JOURNAL_MAX, renderJournal, type JournalEntry } from '../src/ui/ai-journal';

const request = (id: number, question = 'Faut-il proposer la paix ?'): CouncilRequest => ({
  id, kind: 'paix', tick: 5000,
  facts: {
    a: 0, b: 1, question, chief: 'Oma', male: false, age: 34, traits: ['prudente'], tribe: 'Kelu', other: 'Dara',
    population: 20, otherPopulation: 25, hunger: 0.2, allies: [], enemies: ['Dara'], reasons: ['la guerre dure depuis 2 ans'], lean: 0.8,
  },
});

describe("le journal des décisions de l'IA", () => {
  it('montre la question, les raisons, la réponse et les mots du chef', () => {
    const j: JournalEntry[] = [];
    Object.assign(addEntry(j, request(1)), { state: 'yes', speech: 'Assez de morts.', seconds: 3.2 });
    const html = renderJournal(j);
    for (const t of ['Faut-il proposer la paix ?', 'la guerre dure depuis 2 ans', 'la cheffe propose la paix', '« Assez de morts. »', 'hésitant', '3 s']) expect(html).toContain(t);
  });

  it('dit quand le chef a finalement suivi son instinct', () => {
    const j: JournalEntry[] = [];
    addEntry(j, request(1)).state = 'failed';
    expect(renderJournal(j)).toContain('Pas de réponse');
  });

  it("met la question la plus récente d'abord, sans grandir sans fin, et échappe le texte", () => {
    const j: JournalEntry[] = [];
    for (let k = 0; k < JOURNAL_MAX + 5; k++) addEntry(j, request(k, '<b>'));
    expect(j.length).toBe(JOURNAL_MAX);
    expect(j[0].request.id).toBe(JOURNAL_MAX + 4);
    expect(renderJournal(j)).not.toContain('<b>');
  });
});
