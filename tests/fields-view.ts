import { packPeople, type TribeView } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { villagePlan } from '../src/render/village';
import { waterways } from '../src/world/waterways';

/** Des tribus prêtes à dessiner, avec le nombre d'habitants que l'on veut, sans attendre des siècles. */
export function displayView() {
  const sim = new Simulation(5, 256, 128), waters = waterways(sim.world);
  const views = packPeople(sim.people, sim.tick).tribes;
  const tribe = (id: number, population: number, over: Partial<TribeView> = {}): TribeView => {
    const t = { ...views[id], population, homes: Math.ceil(population / 5), village: true, field: population, tilled: population, ...over };
    t.reach = over.reach ?? villagePlan(t, waters).radius;
    return t;
  };
  return { waters, tribe };
}
