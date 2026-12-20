/** Messages échangés entre la page (affichage) et le Web Worker (simulation). */

export type ToWorker =
  | { type: 'init'; seed: number }
  | { type: 'setPaused'; paused: boolean }
  | { type: 'setSpeed'; speed: number };

export interface Snapshot {
  type: 'snapshot';
  seed: number;
  tick: number;
  paused: boolean;
  speed: number;
  /** Ticks réellement simulés par seconde (mesuré). */
  measuredTps: number;
}

export type FromWorker = Snapshot;
