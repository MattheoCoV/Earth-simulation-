import type { People } from '../agents/people';
import { TECH_IDS } from './ids';
import { TECHS } from './techs';

/**
 * Les planètes d'avant l'étape 121 n'avaient jamais inventé le mousquet : le fusil l'attendait, et tout ce qui suit le fusil aussi.
 * Des villes éclairées à l'électricité s'y battaient donc sans fusils. En les ouvrant, on leur donne ce que leur âge savait déjà,
 * daté du même temps que le reste, et sans le raconter : ce serait drôle de découvrir le silex après l'ordinateur.
 */
export function catchUpArms(p: People, tick: number): void {
  const open = p.tribes.filter((t) => t.population > 0 && t.modern.open);
  if (!open.some((t) => t.age >= 11) || open.some((t) => t.modern.known.platine !== undefined)) return;
  for (const t of open) {
    const m = t.modern;
    for (const id of TECH_IDS) {
      const d = TECHS[id];
      if (d.field !== 'armée' || d.era >= t.age || m.known[id] !== undefined || d.needs.some((n) => m.known[n] === undefined)) continue;
      const mates = TECH_IDS.filter((o) => TECHS[o].era === d.era && m.at[o] !== undefined).map((o) => m.at[o]!);
      m.known[id] = 1;
      m.at[id] = mates.length ? Math.max(...mates) : tick;
    }
  }
}
