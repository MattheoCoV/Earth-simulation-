import { Rng } from '../core/rng';
import { BIOMES, Biome, isWater, landBiome } from './biomes';
import { Noise3 } from './noise';
import { createWorld, latitude, type World } from './world';

/** Part de la surface couverte d'eau (la Terre : ~71 %). */
const OCEAN_FRACTION = 0.64;

/**
 * Génère une planète inspirée de la Terre :
 * 1. relief : grands continents + chaînes de montagnes + détails ;
 * 2. température : chaud à l'équateur, froid aux pôles, plus froid en altitude ;
 * 3. humidité : ceintures de pluie (équateur humide, déserts vers 30°, pluie vers 55°),
 *    plus humide près des côtes ;
 * 4. biomes et ressources déduits de tout ça.
 */
export function generateWorld(seed: number, width: number, height: number): World {
  const rng = new Rng(seed);
  const continents = new Noise3(rng);
  const ridges = new Noise3(rng);
  const detail = new Noise3(rng);
  const wet = new Noise3(rng);
  const world = createWorld(width, height);
  const n = width * height;

  // Coordonnées sur un cylindre : x fait le tour, y monte.
  const R = 1.6; // rayon du cylindre : contrôle la taille des continents
  const cyl = (x: number, y: number) => {
    const a = (x / width) * Math.PI * 2;
    return [Math.cos(a) * R, Math.sin(a) * R, (y / width) * Math.PI * 2] as const;
  };

  // 1. Relief brut
  const raw = new Float32Array(n);
  for (let y = 0; y < height; y++) {
    const lat = Math.abs(latitude(y, height)) / 90;
    for (let x = 0; x < width; x++) {
      const [cx, cy, cz] = cyl(x, y);
      const base = continents.fbm(cx + 11, cy, cz, 4, 2, 0.5);
      const r = 1 - Math.abs(ridges.fbm(cx * 2.2 + 3, cy * 2.2, cz * 2.2, 4, 2.1, 0.5));
      const mountains = Math.pow(Math.max(0, r), 3) * Math.max(0, base + 0.15) * 1.2;
      const fine = detail.fbm(cx * 6, cy * 6, cz * 6, 4, 2, 0.5) * 0.08;
      // Un peu moins de terres tout près des pôles.
      raw[y * width + x] = base + mountains + fine - Math.pow(lat, 6) * 0.25;
    }
  }

  // Niveau de la mer choisi pour obtenir la bonne proportion d'océans.
  const sorted = Float32Array.from(raw).sort();
  const seaLevel = sorted[Math.floor(n * OCEAN_FRACTION)];
  const maxRaw = sorted[n - 1];
  const minRaw = sorted[0];
  for (let i = 0; i < n; i++) {
    const v = raw[i] - seaLevel;
    world.elevation[i] = v >= 0 ? Math.pow(v / (maxRaw - seaLevel), 1.6) * 6000 : -Math.pow(v / (minRaw - seaLevel), 0.7) * 5000;
  }

  // Distance à l'océan (en cases), pour l'humidité et les côtes.
  const coastDist = distanceToOcean(world);
  world.coastDistance.set(coastDist);

  // 2 et 3. Température et humidité
  for (let y = 0; y < height; y++) {
    const latDeg = latitude(y, height);
    const lat = Math.abs(latDeg) / 90;
    // Ceintures de pluie de la Terre : maximum à l'équateur, minimum vers 30°, remonte vers 55°.
    const belts = 0.55 * Math.cos(lat * Math.PI * 3) * (1 - lat * 0.5) + 0.45;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const [cx, cy, cz] = cyl(x, y);
      const elev = Math.max(0, world.elevation[i]);
      world.temperature[i] = 28 - 50 * lat * lat - elev * 0.0065 + detail.fbm(cx * 2, cy * 2, cz * 2 + 50, 3) * 7;

      const local = wet.fbm(cx * 2.5, cy * 2.5, cz * 2.5, 4) * 0.35;
      const maritime = Math.exp(-coastDist[i] / 14) * 0.25 - 0.1;
      world.moisture[i] = clamp01(belts * 0.75 + local + maritime);
    }
  }

  // 4. Biomes et ressources
  for (let i = 0; i < n; i++) {
    const e = world.elevation[i];
    let b: Biome;
    if (e < 0) {
      if (world.temperature[i] < -10) b = Biome.Ice;
      else b = e > -150 ? Biome.Coast : e > -1800 ? Biome.Ocean : Biome.DeepOcean;
    } else if (e < 25 && coastDist[i] <= 1 && world.temperature[i] > 0) {
      b = Biome.Beach;
    } else {
      b = landBiome(world.temperature[i], world.moisture[i], e);
    }
    world.biome[i] = b;

    const info = BIOMES[b];
    const jitter = 0.75 + rng.next() * 0.5;
    world.plants[i] = byte(info.plants * jitter);
    world.game[i] = byte(info.game * jitter);
    world.wood[i] = byte(info.wood * jitter);
    world.stone[i] = isWater(b) ? 0 : byte(0.15 + Math.min(1, e / 2500) * 0.7 + rng.next() * 0.15);
    world.freshwater[i] = isWater(b) ? 0 : byte(world.moisture[i] * 0.9 + (b === Biome.Ice || b === Biome.Snow ? 0.3 : 0));
  }

  return world;
}

/** Distance (en cases, 8 voisins) de chaque case à l'eau la plus proche ; 0 pour l'eau. */
function distanceToOcean(world: World): Uint16Array {
  const { width, height, elevation } = world;
  const n = width * height;
  const dist = new Uint16Array(n).fill(65535);
  const queue = new Int32Array(n);
  let head = 0, tail = 0;
  for (let i = 0; i < n; i++) {
    if (elevation[i] < 0) {
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % width, y = (i / width) | 0;
    const d = dist[i] + 1;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const j = yy * width + ((x + dx + width) % width);
        if (dist[j] > d) {
          dist[j] = d;
          queue[tail++] = j;
        }
      }
    }
  }
  return dist;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const byte = (v: number) => Math.round(clamp01(v) * 255);
