import type { AnomalyView } from '../render/politics';
import type { PeopleView } from '../agents/people';
import type { ChronicleEvent } from '../events/chronicle';
import type { ClimateView } from '../climate/climate';
import type { FireView } from '../climate/fire';
import type { RgbaImage } from '../render/terrain';
import type { World } from '../world/world';

/** Messages échangés entre la page (affichage) et le Web Worker (simulation). */

export type ToWorker =
  | { type: 'init'; seed: number }
  | { type: 'setPaused'; paused: boolean }
  /** Vitesse en ticks (heures de jeu) par seconde réelle. */
  | { type: 'setSpeed'; speed: number };

export interface Snapshot {
  type: 'snapshot';
  seed: number;
  tick: number;
  paused: boolean;
  /** Vitesse demandée, en ticks par seconde. */
  speed: number;
  /** Ticks réellement simulés par seconde (mesuré). */
  measuredTps: number;
  people: PeopleView;
  /** Flammes et braises en cours. */
  fire: FireView;
  /** Nouveaux événements de la chronique depuis le dernier instantané. */
  events: ChronicleEvent[];
}

/** Envoyé une fois par planète : les données de la carte et son image. */
export interface WorldMessage {
  type: 'world';
  seed: number;
  world: World;
  terrain: RgbaImage;
  terrainScale: number;
}

/** État du climat (saisons, neige, végétation, gibier), envoyé quand il a changé. */
export interface ClimateMessage {
  type: 'climate';
  seed: number;
  tick: number;
  climate: ClimateView;
  /** Brûlis (0..255 par case). */
  burnt: Uint8Array;
  /** Tribu qui tient chaque case (-1 : personne). */
  land: Int16Array;
  /** Sécheresses et grands froids en cours. */
  anomalies: AnomalyView[];
}

export type FromWorker = Snapshot | WorldMessage | ClimateMessage;
