import type { AnomalyView } from '../render/politics';
import type { PeopleView } from '../agents/people';
import type { ChronicleEvent } from '../events/chronicle';
import type { ClimateView } from '../climate/climate';
import type { FireView } from '../climate/fire';
import type { RgbaImage } from '../render/terrain';
import type { World } from '../world/world';
import type { CouncilAnswer, CouncilRequest } from '../society/council-ai';

/** Messages échangés entre la page (affichage) et le Web Worker (simulation). */

export type ToWorker =
  | { type: 'init'; seed: number }
  | { type: 'setPaused'; paused: boolean }
  /** Vitesse en ticks (heures de jeu) par seconde réelle. */
  | { type: 'setSpeed'; speed: number }
  /** La personne dont la fiche est ouverte (-1 : aucune). */
  | { type: 'inspect'; id: number }
  /** Regarder jusqu'au bout la bataille pour laquelle le temps ralentit, ou la laisser passer. */
  | { type: 'watchBattle'; watch: boolean }
  /** Ralentir ou non quand une bataille commence. */
  | { type: 'setBattles'; on: boolean }
  /** IA locale (Ollama) pour le conseil des chefs : activée ou non ; ses réponses ; une question abandonnée. */
  | { type: 'setAi'; on: boolean }
  | { type: 'councilAnswer'; answer: CouncilAnswer }
  | { type: 'councilDrop'; id: number };

/** Une grande question à poser à l'IA locale (la simulation attend la réponse). */
export interface CouncilMessage {
  type: 'council';
  requests: CouncilRequest[];
}

export interface Snapshot {
  type: 'snapshot';
  seed: number;
  tick: number;
  paused: boolean;
  /** Vitesse demandée, en ticks par seconde. */
  speed: number;
  /** Vitesse tenue en ce moment : la même, sauf quand le temps ralentit pour une bataille. */
  pace: number;
  /** La bataille pour laquelle le temps ralentit (-1 : aucune), et si on la regarde. */
  battle: number;
  watching: boolean;
  /** Ticks réellement simulés par seconde (mesuré). */
  measuredTps: number;
  people: PeopleView;
  /** Flammes et braises en cours. */
  fire: FireView;
  /** Nouveaux événements de la chronique depuis le dernier instantané. */
  events: ChronicleEvent[];
  /** Tribus dont le conseil délibère (IA locale) : la simulation attend. */
  deliberating: number[];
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
  /** Pays parcouru par chaque tribu, même rarement (-1 : personne). */
  range: Int16Array;
  /** Sécheresses et grands froids en cours. */
  anomalies: AnomalyView[];
}

export type FromWorker = Snapshot | WorldMessage | ClimateMessage | CouncilMessage;
