import { generateWorld } from '../world/generate';
import { WORLD_HEIGHT, WORLD_WIDTH, type World } from '../world/world';
import { Rng } from './rng';

/**
 * État complet de la simulation. Indépendant de l'affichage et du navigateur :
 * il peut tourner dans un Web Worker, dans les tests, ou plus tard côté serveur.
 */
export class Simulation {
  readonly seed: number;
  readonly rng: Rng;
  readonly world: World;
  tick = 0;

  constructor(seed: number, width = WORLD_WIDTH, height = WORLD_HEIGHT) {
    this.seed = seed;
    this.world = generateWorld(seed, width, height);
    // Le hasard de la simulation est séparé de celui de la génération.
    this.rng = new Rng(seed ^ 0x5bd1e995);
  }

  /** Avance la simulation d'une heure de jeu. */
  step(): void {
    this.tick++;
  }
}
