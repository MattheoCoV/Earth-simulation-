import { Rng } from './rng';

/**
 * État complet de la simulation. Indépendant de l'affichage et du navigateur :
 * il peut tourner dans un Web Worker, dans les tests, ou plus tard côté serveur.
 * Les étapes suivantes y ajouteront le monde, le climat, les habitants…
 */
export class Simulation {
  readonly seed: number;
  readonly rng: Rng;
  tick = 0;

  constructor(seed: number) {
    this.seed = seed;
    this.rng = new Rng(seed);
  }

  /** Avance la simulation d'une heure de jeu. */
  step(): void {
    this.tick++;
  }
}
