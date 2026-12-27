import type { Atlas } from '../render/chart';
import type { AnomalyView } from '../render/politics';
import type { PeopleView } from '../agents/people';
import type { ChronicleEvent } from '../events/chronicle';
import type { ClimateView } from '../climate/climate';
import type { FireView } from '../climate/fire';
import type { RgbaImage } from '../render/terrain';
import type { World } from '../world/world';
import type { CouncilAnswer, CouncilRequest } from '../society/council-ai';
import type { ChosenView } from '../society/chosen';
import type { AdviceId } from '../society/wishes';
import type { Deed } from '../society/deeds';
import type { HouseView } from '../society/house';
import type { Frame } from '../society/reel';
import type { PowerId, PowerResult } from '../society/powers';
import type { TrialView } from '../society/trials';
import type { Card } from './shelf';

/** Messages échangés entre la page (affichage) et le Web Worker (simulation). */

export type ToWorker =
  /** Une planète neuve, avec peut-être un défi à y tenter (voir society/trials.ts). */
  | { type: 'init'; seed: number; trial?: string }
  /** Ranger la planète sur l'étagère (voir worker/shelf.ts), avec ce que la page en a retenu. */
  | { type: 'save'; card: Omit<Card, 'tick' | 'seed' | 'size' | 'build'>; page: Page }
  /** Reprendre une planète de l'étagère, ou celle d'un fichier. */
  | { type: 'resume'; id: string; file?: Uint8Array<ArrayBuffer>; /** Livrée avec le site, donc déjà essayée. */ tried?: boolean; trial?: string }
  /** Renoncer au défi en cours : la planète, elle, continue. */
  | { type: 'dropTrial' }
  /** Choisir son peuple (-1 : aucun), une de ses ambitions (-1 : y renoncer), ou lui souffler une idée (voir society/chosen.ts). */
  | { type: 'choose'; tribe: number }
  | { type: 'aim'; k: number }
  | { type: 'whisper'; advice: AdviceId }
  | { type: 'setPaused'; paused: boolean }
  /** Vitesse en ticks (heures de jeu) par seconde réelle. */
  | { type: 'setSpeed'; speed: number }
  /** La personne dont la fiche est ouverte (-1 : aucune). */
  | { type: 'inspect'; id: number }
  /** Suivre la famille de cette personne (-1 : ne plus en suivre). */
  | { type: 'house'; id: number }
  /** Demander la pellicule, pour le film de la planète. */
  | { type: 'reel' }
  /** Regarder jusqu'au bout la bataille pour laquelle le temps ralentit, ou la laisser passer. */
  | { type: 'watchBattle'; watch: boolean }
  /** Ralentir ou non quand une bataille commence. */
  | { type: 'setBattles'; on: boolean }
  /** IA locale (Ollama) pour le conseil des chefs : activée ou non ; ses réponses ; une question abandonnée. */
  | { type: 'setAi'; on: boolean }
  | { type: 'councilAnswer'; answer: CouncilAnswer }
  | { type: 'councilDrop'; id: number }
  /** Un geste sur la nature, à cet endroit de la planète (voir society/powers.ts). */
  | { type: 'power'; power: PowerId; x: number; y: number };

/** Ce que la page a retenu d'une planète, et que la simulation ne sait pas. */
export interface Page {
  chronicle: ChronicleEvent[][];
  history: unknown;
  camera: { cx: number; cy: number; zoom: number } | null;
  /** Dernier événement déjà raconté. */
  told: number;
  speed: number;
  paused: boolean;
  /** Une planète toute prête : l'heure de jeu où on l'a prise en main (ce qui précède n'est pas à nous). */
  since?: number;
}

/** La planète est rangée ; ou elle n'a pas pu l'être, ou être reprise. */
export type ShelfMessage = { type: 'saved'; card: Card } | { type: 'notSaved'; full: boolean } | { type: 'lost'; id: string };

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
  /** Les pages du carnet déjà remplies, et le souffle qu'il reste. */
  deeds: Deed[];
  breath: number;
  /** La famille que l'on suit. Absente si rien n'a changé depuis le dernier instantané. */
  house?: HouseView | null;
  /** Le défi tenté ici, s'il y en a un. */
  trial: TrialView | null;
  /** Le peuple que l'on a choisi. Absent si rien n'a changé depuis le dernier instantané. */
  chosen?: ChosenView | null;
  /** Les degrés perdus par la planète pendant un âge de glace (0 : il n'y en a pas). */
  chill: number;
}

/** Envoyé une fois par planète : les données de la carte et son image. */
export interface WorldMessage {
  type: 'world';
  seed: number;
  world: World;
  terrain: RgbaImage;
  terrainScale: number;
  /** Une planète reprise : ce que la page en avait retenu. */
  page?: Page;
}

/** État du climat (saisons, neige, végétation, gibier), envoyé quand il a changé. */
export interface ClimateMessage {
  type: 'climate';
  seed: number;
  tick: number;
  climate: ClimateView;
  /** Brûlis (0..255 par case). */
  burnt: Uint8Array;
  /** Le bois encore debout. */
  wood: Uint8Array;
  /** Tribu qui tient chaque case (-1 : personne). */
  land: Int16Array;
  /** Pays parcouru par chaque tribu, même rarement (-1 : personne). */
  range: Int16Array;
  /** Sécheresses et grands froids en cours. */
  anomalies: AnomalyView[];
  /** Ce que chaque tribu de marins connaît du monde (voir society/voyages.ts). */
  atlases: Atlas[];
}

/** Ce qu'a fait un geste. */
export type PowerMessage = { type: 'power' } & PowerResult;

/** Une image par an, et celle de maintenant (voir society/reel.ts). */
export interface ReelMessage {
  type: 'reel';
  seed: number;
  frames: Frame[];
}

export type FromWorker = ReelMessage | PowerMessage | Snapshot | WorldMessage | ClimateMessage | CouncilMessage | ShelfMessage;
