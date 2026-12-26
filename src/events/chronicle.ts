import { elide } from '../core/french';
import { retell } from './nations';

/** Chronique : les événements marquants de l'histoire, dans l'ordre. */
export interface ChronicleEvent {
  id: number;
  tick: number;
  text: string;
  /** Tribu concernée (pour la couleur), ou -1. */
  tribe: number;
}

export class Chronicle {
  private nextId = 0;
  readonly events: ChronicleEvent[] = [];
  private readonly max = 500;

  add(tick: number, text: string, tribe = -1): void {
    this.events.push({ id: this.nextId++, tick, text: elide(retell(this, text)), tribe });
    if (this.events.length > this.max) this.events.shift();
  }

  /** Événements plus récents que l'identifiant donné. */
  since(id: number): ChronicleEvent[] {
    return this.events.filter((e) => e.id > id);
  }
}
