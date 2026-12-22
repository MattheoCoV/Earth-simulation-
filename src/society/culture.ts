import type { People, Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Chronicle } from '../events/chronicle';
import { Biome } from '../world/biomes';
import { type World, tileIndex } from '../world/world';
import { isVillage } from './cohesion';

/**
 * La culture d'une tribu, telle qu'elle se voit dans ce qu'elle bâtit.
 *
 * - La **façon de bâtir** (maison ronde, longue maison, terrasses…) est une tradition : chaque peuple de départ
 *   a la sienne, née du pays où il vit, et une tribu qui se sépare garde celle de ses parents.
 * - Les **matériaux** viennent du pays où la tribu vit aujourd'hui (terre rouge de la savane, mottes d'herbe du nord…).
 *   Ils ne sont pas retenus ici : l'affichage les déduit du paysage (voir render/materials.ts).
 * - Le **décor** (motif et pigment) est propre à chaque tribu : les filles s'éloignent peu à peu du goût de leur mère.
 *
 * Une tribu qui fonde un village là où sa tradition ne tient pas (pilotis dans le désert, terrasses de terre sous
 * la pluie) finit par bâtir comme le pays le demande. Aucun tirage du hasard de la partie n'est utilisé
 * (seulement un hasard tiré des numéros de tribu) : les planètes restent les mêmes.
 */
export type Tradition = 'ronde' | 'longue' | 'terrasse' | 'pilotis' | 'feutre' | 'tertre';
export const TRADITIONS: Tradition[] = ['ronde', 'longue', 'terrasse', 'pilotis', 'feutre', 'tertre'];

export interface Culture {
  tradition: Tradition;
  /** Motif peint (0..3) et pigment (0..5), voir render/materials.ts. */
  motif: number;
  pigment: number;
  /** Tribu de qui vient cette façon de bâtir (-1 : la sienne). */
  from: number;
}

export const MOTIFS = 4;
export const PIGMENTS = 6;

/** Ce que chaque pays permet et inspire : une tradition absente n'y tient pas. */
const LAND: Partial<Record<Biome, Partial<Record<Tradition, number>>>> = {
  [Biome.Savanna]: { ronde: 1, terrasse: 0.5, feutre: 0.45, longue: 0.2 },
  [Biome.TropicalForest]: { pilotis: 0.9, ronde: 0.8, longue: 0.5 },
  [Biome.Rainforest]: { pilotis: 1, longue: 0.5, ronde: 0.3 },
  [Biome.TemperateForest]: { longue: 1, ronde: 0.6, tertre: 0.4, pilotis: 0.2 },
  [Biome.Grassland]: { feutre: 1, longue: 0.6, ronde: 0.5, tertre: 0.45, terrasse: 0.2 },
  [Biome.Shrubland]: { terrasse: 1, ronde: 0.6, feutre: 0.5, tertre: 0.3 },
  [Biome.Desert]: { terrasse: 1, feutre: 0.7, ronde: 0.3 },
  [Biome.Taiga]: { tertre: 1, longue: 0.8, feutre: 0.3 },
  [Biome.Tundra]: { tertre: 1, feutre: 0.8 },
  [Biome.Mountain]: { tertre: 1, terrasse: 0.8, longue: 0.3 },
  [Biome.Beach]: { pilotis: 1, longue: 0.5, ronde: 0.5, terrasse: 0.4 },
};

/** La tradition tient-elle dans ce pays (0 : pas du tout, 1 : elle y est chez elle) ? */
export const suits = (tradition: Tradition, biome: Biome): number => (LAND[biome] ?? LAND[Biome.Grassland]!)[tradition] ?? 0;

/** La culture d'un peuple de départ : celle qu'inspire son pays, plutôt une que les autres peuples n'ont pas. */
export function firstCulture(id: number, biome: Biome, others: Culture[]): Culture {
  let tradition: Tradition = 'ronde', best = -1;
  for (const t of TRADITIONS) {
    const taken = others.filter((o) => o.tradition === t).length;
    const s = suits(t, biome) * (0.75 + 0.5 * hash(id * 17 + 3, TRADITIONS.indexOf(t))) * 0.4 ** taken;
    if (s > best) (best = s), (tradition = t);
  }
  return { tradition, motif: Math.floor(hash(id, 71) * MOTIFS), pigment: freePigment(id, others), from: -1 };
}

/** La culture d'une tribu née d'une autre : même façon de bâtir, décor un peu à elle. */
export function childCulture(id: number, parent: Tribe, others: Culture[]): Culture {
  const c = parent.culture;
  return {
    tradition: c.tradition,
    motif: hash(id, 72) < 0.6 ? c.motif : (c.motif + 1 + Math.floor(hash(id, 73) * (MOTIFS - 1))) % MOTIFS,
    pigment: hash(id, 74) < 0.3 ? c.pigment : freePigment(id, others),
    from: c.from >= 0 ? c.from : parent.id,
  };
}

/** Un pigment, le moins porté par les autres tribus (à égalité, selon le numéro de la tribu). */
function freePigment(id: number, others: Culture[]): number {
  let best = 0, score = Infinity;
  for (let p = 0; p < PIGMENTS; p++) {
    const s = others.filter((o) => o.pigment === p).length + hash(id * 13 + 5, p) * 0.9;
    if (s < score) (score = s), (best = p);
  }
  return best;
}

const HOUSES: Record<Tradition, string> = {
  ronde: 'des maisons rondes',
  longue: 'de longues maisons de bois',
  terrasse: 'des maisons de terre à toit plat',
  pilotis: 'des maisons sur pilotis',
  feutre: 'de grandes tentes de feutre',
  tertre: 'des maisons basses couvertes d’herbe',
};

/** Une fois par jour : un village bâti dans un pays où la tradition ne tient pas change de façon de bâtir. */
export function dailyCulture(p: People, world: World, chronicle: Chronicle, tick: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || !isVillage(t)) continue;
    const biome = world.biome[tileIndex(world, t.campX, t.campY)] as Biome;
    if (suits(t.culture.tradition, biome) > 0) continue;
    // Ce que bâtissent les amis du même pays donne l'exemple ; sinon, on trouve seul.
    let best: Tradition = t.culture.tradition, score = 0, from = -1;
    for (const tr of TRADITIONS) {
      const teacher = p.tribes.find((o) => o.id !== t.id && o.population > 0 && isVillage(o) && o.culture.tradition === tr && (t.relations[o.id] ?? 0) > 0.2);
      const s = suits(tr, biome) * (teacher ? 1.6 : 1) * (0.8 + 0.4 * hash(t.id * 19 + 7, TRADITIONS.indexOf(tr)));
      if (s > score) (score = s), (best = tr), (from = teacher?.id ?? -1);
    }
    if (best === t.culture.tradition) continue;
    t.culture = { ...t.culture, tradition: best, from };
    const teacher = from >= 0 ? `, comme la tribu ${p.tribes[from].name}` : '';
    chronicle.add(tick, `Ici, les maisons de leurs ancêtres ne tiennent pas : la tribu ${t.name} apprend à bâtir ${HOUSES[best]}${teacher}.`, t.id);
  }
}
