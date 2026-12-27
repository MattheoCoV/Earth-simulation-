import { witness } from '../society/beliefs';
import { People, dist, spawnTribes, updatePeople, type Tribe } from '../agents/people';
import { BIOMES, type Biome } from '../world/biomes';
import { Climate, ECOLOGY_DAYS } from '../climate/climate';
import { FIRE_STEP_HOURS, Fire } from '../climate/fire';
import { Anomalies } from '../climate/anomaly';
import { burnCamps, tellAnomalies } from '../society/disasters';
import { type House, watchHouse } from '../society/house';
import { type IceAge, weeklyIce } from '../climate/iceage';
import { type Frame, shoot } from '../society/reel';
import { type Trial, watchTrial } from '../society/trials';
import { watchChosen } from '../society/chosen';
import { BREATH_START, type Deed, watchDeeds } from '../society/deeds';
import { Chronicle } from '../events/chronicle';
import { listen, named } from '../events/nations';
import { listFr } from './french';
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
  readonly fire: Fire;
  readonly anomalies: Anomalies;
  readonly people = new People();
  readonly chronicle = new Chronicle();
  tick = 0;
  /** Les pages du carnet déjà remplies, et le souffle qu'il reste pour agir (voir society/deeds.ts et powers.ts). */
  deeds: Deed[] = [];
  breath = BREATH_START;
  /** Une image par an, pour revoir toute l'histoire (voir society/reel.ts). */
  reel: Frame[] = [];
  /** La famille que l'on suit, s'il y en a une (voir society/house.ts). */
  house: House | null = null;

  /** L'âge de glace en cours, ou le dernier (voir climate/iceage.ts). */
  ice: IceAge | null = null;
  /** Le défi que l'on tente ici, s'il y en a un (voir society/trials.ts). */
  trial: Trial | null = null;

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
    this.fire = new Fire(this.world, this.climate, seed);
    this.anomalies = new Anomalies(this.world, seed);
    this.climate.anomalies = this.anomalies;
    for (let k = 0; k < 6; k++) this.fire.weekly(0);
    spawnTribes(this.people, this.world, this.rng, this.chronicle);
  }

  /** Jour du dernier feu raconté, par tribu (pour ne pas répéter la chronique). */
  private lastFireTold = new Map<number, number>();

  /** La chronique raconte les feux allumés par la foudre près d'un camp. */
  private tellFires(): void {
    const W = this.world.width;
    const day = this.tick / TICKS_PER_DAY, near: Tribe[] = [], woods = new Set<string>();
    for (const i of this.fire.newFires) {
      const fx = (i % W) + 0.5, fy = Math.floor(i / W) + 0.5;
      for (const t of this.people.tribes) {
        if (t.population <= 0 || day - (this.lastFireTold.get(t.id) ?? -1e9) < 60) continue;
        if (dist(fx, fy, t.campX, t.campY, W) > 4) continue;
        this.lastFireTold.set(t.id, day);
        witness(t, 'feu', 1);
        near.push(t);
        woods.add(BIOMES[this.world.biome[i] as Biome].name.toLowerCase());
      }
    }
    // Un seul orage passe sur tout un pays : une seule phrase, quel que soit le nombre de villages qui le voient.
    if (!near.length) return;
    near.sort((a, b) => b.population - a.population);
    const where = near.length > 1 ? 'en plusieurs endroits ' : '';
    this.chronicle.add(this.tick, `Un orage éclate : la foudre met le feu ${where}(${listFr([...woods])}) non loin ${near.length > 1 ? `d${named(near).slice(1)}` : `du camp de la tribu ${near[0].name}`}.`, near[0].id);
  }

  /** Avance la simulation d'une heure de jeu. */
  step(): void {
    this.tick++;
    listen(this.chronicle, this.people);
    if (this.tick % TICKS_PER_ECOLOGY === 0) {
      const day = this.tick / TICKS_PER_DAY;
      this.anomalies.weekly(day, ECOLOGY_DAYS);
      weeklyIce(this, day);
      this.climate.update(day);
      this.fire.weekly(day);
      tellAnomalies(this.people, this.anomalies, this.chronicle, this.tick, day);
    }
    if (this.tick % FIRE_STEP_HOURS === 0) {
      this.fire.step(this.tick % TICKS_PER_DAY);
      if (this.fire.newFires.length) this.tellFires();
      burnCamps(this.people, this.fire, this.chronicle, this.tick, this.world.width, this.world.height);
    }
    updatePeople(this.people, this.world, this.climate, this.fire, this.rng, this.chronicle, this.tick, this.tick % TICKS_PER_DAY);
    watchDeeds(this);
    shoot(this);
    watchHouse(this);
    watchTrial(this);
    watchChosen(this);
  }
}
