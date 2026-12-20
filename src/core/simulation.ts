import { People, spawnTribes, updatePeople } from '../agents/people';
import { Climate, ECOLOGY_DAYS } from '../climate/climate';
import { Chronicle } from '../events/chronicle';
import { generateWorld } from '../world/generate';
import { WORLD_HEIGHT, WORLD_WIDTH, type World } from '../world/world';
import { Rng } from './rng';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from './time';

const TICKS_PER_ECOLOGY = TICKS_PER_DAY * ECOLOGY_DAYS;

/**
 * État complet de la simulation. Indépendant de l'affichage et du navigateur :
 * il peut tourner dans un Web Worker, dans les tests, ou plus tard côté serveur.
 */
export class Simulation {
  readonly seed: number;
  readonly rng: Rng;
  readonly world: World;
  readonly climate: Climate;
  readonly people = new People();
  readonly chronicle = new Chronicle();
  tick = 0;

  constructor(seed: number, width = WORLD_WIDTH, height = WORLD_HEIGHT) {
    this.seed = seed;
    this.world = generateWorld(seed, width, height);
    // Le hasard de la simulation est séparé de celui de la génération.
    this.rng = new Rng(seed ^ 0x5bd1e995);
    this.climate = new Climate(this.world, seed);
    // Une année « à blanc » avant le début, pour que neige, végétation et gibier
    // soient déjà dans un état naturel au premier printemps.
    for (let d = -DAYS_PER_YEAR; d < 0; d += ECOLOGY_DAYS) this.climate.update(d + DAYS_PER_YEAR * 1000);
    this.climate.update(0);
    spawnTribes(this.people, this.world, this.rng, this.chronicle);
  }

  /** Avance la simulation d'une heure de jeu. */
  step(): void {
    this.tick++;
    if (this.tick % TICKS_PER_ECOLOGY === 0) this.climate.update(this.tick / TICKS_PER_DAY);
    updatePeople(this.people, this.world, this.climate, this.rng, this.chronicle, this.tick, this.tick % TICKS_PER_DAY);
  }
}
