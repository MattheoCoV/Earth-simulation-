import { Biome } from './biomes';

/** Taille de la carte en cases. Elle se raccorde à l'est et à l'ouest. */
export const WORLD_WIDTH = 512;
export const WORLD_HEIGHT = 256;

/**
 * Le monde, stocké « à plat » : une case = un indice i = y * width + x,
 * chaque propriété dans son propre tableau typé (rapide et facile à transférer).
 */
export interface World {
  width: number;
  height: number;
  /** Altitude en mètres (négative sous la mer). */
  elevation: Float32Array;
  /** Température moyenne annuelle en °C. */
  temperature: Float32Array;
  /** Humidité 0..1. */
  moisture: Float32Array;
  /** Distance à la mer en cases (0 pour l'eau) : plus on est loin, plus les saisons sont marquées. */
  coastDistance: Uint16Array;
  biome: Uint8Array;
  /** Ressources 0..255 : plantes comestibles, gibier, bois, pierre, eau douce. */
  plants: Uint8Array;
  game: Uint8Array;
  wood: Uint8Array;
  stone: Uint8Array;
  freshwater: Uint8Array;
  /** Le bois d'avant les haches (voir society/forest.ts). Absent tant que personne n'a rien coupé. */
  forest?: Uint8Array;
}

export function createWorld(width: number, height: number): World {
  const n = width * height;
  return {
    width,
    height,
    elevation: new Float32Array(n),
    temperature: new Float32Array(n),
    moisture: new Float32Array(n),
    coastDistance: new Uint16Array(n),
    biome: new Uint8Array(n),
    plants: new Uint8Array(n),
    game: new Uint8Array(n),
    wood: new Uint8Array(n),
    stone: new Uint8Array(n),
    freshwater: new Uint8Array(n),
  };
}

/** Latitude de la ligne y, de +90° (nord) à -90° (sud). */
export function latitude(y: number, height: number): number {
  return 90 - ((y + 0.5) / height) * 180;
}

/** Indice d'une case, avec raccord est-ouest. */
export function tileIndex(world: World, x: number, y: number): number {
  const w = world.width;
  const xx = ((Math.floor(x) % w) + w) % w;
  const yy = Math.min(world.height - 1, Math.max(0, Math.floor(y)));
  return yy * w + xx;
}

export function isLand(world: World, i: number): boolean {
  return world.elevation[i] >= 0 && world.biome[i] !== Biome.Coast;
}
