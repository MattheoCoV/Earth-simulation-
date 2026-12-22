/**
 * Le conseil des chefs, pensé par une IA locale (Ollama), en option.
 *
 * Les gestes de tous les jours restent décidés par le « cerveau » rapide des habitants.
 * Seules les grandes questions (guerre, paix, alliance) peuvent être posées à une vraie IA,
 * au plus une fois par an et par tribu, quand la question se pose vraiment (le cerveau rapide hésite).
 * La simulation attend la réponse quelques secondes : le conseil délibère. Sans réponse, le chef
 * décide d'instinct comme d'habitude.
 */

/** Temps laissé au conseil pour répondre ; ensuite le chef décide d'instinct. */
export const COUNCIL_WAIT_MS = 45000;

export type CouncilKind = 'guerre' | 'paix' | 'alliance';

export interface CouncilFacts {
  a: number;
  b: number;
  question: string;
  chief: string;
  male: boolean;
  age: number;
  traits: string[];
  tribe: string;
  other: string;
  population: number;
  otherPopulation: number;
  /** Faim moyenne de la tribu, 0..1. */
  hunger: number;
  allies: string[];
  enemies: string[];
  /** Ce que la tribu se dit (pour et contre). */
  reasons: string[];
  /** Ce que ferait le cerveau rapide : au-dessus de 1, il dirait oui. */
  lean: number;
}

export interface CouncilRequest {
  id: number;
  kind: CouncilKind;
  tick: number;
  facts: CouncilFacts;
}

export interface CouncilAnswer {
  id: number;
  yes: boolean;
  speech: string;
}

class AiCouncil {
  on = false;
  private nextId = 1;
  /** Questions à envoyer à la page. */
  outbox: CouncilRequest[] = [];
  /** Questions envoyées, en attente de réponse. */
  readonly pending = new Map<number, CouncilRequest>();
  private answers: { request: CouncilRequest; yes: boolean; speech: string }[] = [];

  ask(kind: CouncilKind, facts: CouncilFacts, tick: number): void {
    const q = { id: this.nextId++, kind, tick, facts };
    this.outbox.push(q);
    this.pending.set(q.id, q);
  }

  /** Une question est déjà posée pour ces deux tribus. */
  busy(a: number, b: number): boolean {
    for (const q of this.pending.values()) if ((q.facts.a === a && q.facts.b === b) || (q.facts.a === b && q.facts.b === a)) return true;
    return false;
  }

  answer(a: CouncilAnswer): void {
    const q = this.pending.get(a.id);
    if (!q) return;
    this.pending.delete(a.id);
    this.answers.push({ request: q, yes: a.yes, speech: a.speech });
  }

  /** Pas de réponse (IA injoignable, trop lente) : la question est abandonnée. */
  drop(id: number): void {
    this.pending.delete(id);
  }

  takeAnswers() {
    const out = this.answers;
    this.answers = [];
    return out;
  }

  reset(): void {
    this.outbox = [];
    this.pending.clear();
    this.answers = [];
  }
}

export const aiCouncil = new AiCouncil();
export const askCouncil = (kind: CouncilKind, facts: CouncilFacts, tick: number) => aiCouncil.ask(kind, facts, tick);
