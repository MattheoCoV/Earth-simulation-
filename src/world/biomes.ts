/** Biomes, inspirés du diagramme de Whittaker (température × humidité). */
export enum Biome {
  DeepOcean,
  Ocean,
  Coast,
  Beach,
  Ice,
  Tundra,
  Taiga,
  TemperateForest,
  Grassland,
  Shrubland,
  Desert,
  Savanna,
  TropicalForest,
  Rainforest,
  Mountain,
  Snow,
}

export interface BiomeInfo {
  name: string;
  /** Couleur de base pour la carte (réaliste, vue satellite). */
  color: [number, number, number];
  /** Ressources typiques, 0..1 : nourriture végétale, gibier, bois. */
  plants: number;
  game: number;
  wood: number;
}

export const BIOMES: Record<Biome, BiomeInfo> = {
  [Biome.DeepOcean]: { name: 'Océan profond', color: [18, 42, 82], plants: 0, game: 0, wood: 0 },
  [Biome.Ocean]: { name: 'Océan', color: [28, 66, 118], plants: 0, game: 0, wood: 0 },
  [Biome.Coast]: { name: 'Eaux côtières', color: [44, 104, 150], plants: 0.1, game: 0.3, wood: 0 },
  [Biome.Beach]: { name: 'Plage', color: [205, 190, 145], plants: 0.1, game: 0.2, wood: 0.05 },
  [Biome.Ice]: { name: 'Glace', color: [232, 238, 244], plants: 0, game: 0.05, wood: 0 },
  [Biome.Tundra]: { name: 'Toundra', color: [150, 152, 128], plants: 0.2, game: 0.35, wood: 0.05 },
  [Biome.Taiga]: { name: 'Taïga', color: [58, 88, 66], plants: 0.35, game: 0.5, wood: 0.8 },
  [Biome.TemperateForest]: { name: 'Forêt tempérée', color: [62, 104, 52], plants: 0.65, game: 0.6, wood: 0.9 },
  [Biome.Grassland]: { name: 'Prairie', color: [124, 148, 82], plants: 0.5, game: 0.7, wood: 0.15 },
  [Biome.Shrubland]: { name: 'Garrigue', color: [146, 142, 94], plants: 0.4, game: 0.4, wood: 0.3 },
  [Biome.Desert]: { name: 'Désert', color: [212, 184, 132], plants: 0.05, game: 0.1, wood: 0.02 },
  [Biome.Savanna]: { name: 'Savane', color: [168, 156, 88], plants: 0.45, game: 0.8, wood: 0.25 },
  [Biome.TropicalForest]: { name: 'Forêt tropicale sèche', color: [84, 116, 50], plants: 0.7, game: 0.6, wood: 0.8 },
  [Biome.Rainforest]: { name: 'Forêt équatoriale', color: [34, 88, 40], plants: 0.85, game: 0.55, wood: 1 },
  [Biome.Mountain]: { name: 'Montagne', color: [122, 110, 98], plants: 0.1, game: 0.25, wood: 0.1 },
  [Biome.Snow]: { name: 'Neiges éternelles', color: [236, 238, 242], plants: 0, game: 0.05, wood: 0 },
};

export function isWater(b: Biome): boolean {
  return b === Biome.DeepOcean || b === Biome.Ocean || b === Biome.Coast;
}

/**
 * Choisit le biome d'une case terrestre.
 * @param temp température moyenne annuelle (°C)
 * @param moisture humidité 0..1
 * @param elevation altitude (m)
 */
export function landBiome(temp: number, moisture: number, elevation: number): Biome {
  if (temp < -12) return Biome.Ice;
  if (elevation > 3200) return temp < 0 ? Biome.Snow : Biome.Mountain;
  if (elevation > 2300 && moisture < 0.5) return Biome.Mountain;
  if (temp < -4) return Biome.Tundra;
  if (temp < 4) return moisture < 0.25 ? Biome.Tundra : Biome.Taiga;
  if (temp < 18) {
    if (moisture < 0.18) return Biome.Desert;
    if (moisture < 0.33) return Biome.Shrubland;
    if (moisture < 0.5) return Biome.Grassland;
    return Biome.TemperateForest;
  }
  if (moisture < 0.22) return Biome.Desert;
  if (moisture < 0.42) return Biome.Savanna;
  if (moisture < 0.62) return Biome.TropicalForest;
  return Biome.Rainforest;
}
