import { Rng } from '../core/rng';
import { DAYS_PER_YEAR } from '../core/time';
import type { Anomalies } from './anomaly';
import { coldWeight, dryness } from './iceage';
import { Biome } from '../world/biomes';
import { Noise3 } from '../world/noise';
import { latitude, type World } from '../world/world';

/** Le climat et l'écologie sont mis à jour une fois par semaine de jeu (assez fin, et léger pour un téléphone). */
export const ECOLOGY_DAYS = 7;

/** Taille des blocs de météo (en cases) : les fronts de pluie font plusieurs centaines de km. */
const WEATHER_BLOCK = 8;

/**
 * État vivant de la planète, qui change avec le temps.
 * Tout est en tableaux typés, une valeur par case.
 */
export class Climate {
  /** Température actuelle (moyenne de la semaine), °C. */
  readonly temperature: Float32Array;
  /** Pluie de la semaine, 0..1 (1 = très forte). */
  readonly rain: Float32Array;
  /** Couche de neige (équivalent en pluie accumulée), 0..~4. */
  readonly snow: Float32Array;
  /** Banquise sur la mer, 0..1. */
  readonly seaIce: Float32Array;
  /** Végétation comestible actuelle, 0..1 de la capacité maximale du biome. */
  readonly plants: Float32Array;
  /** Gibier actuel, 0..1 (densité). */
  readonly game: Float32Array;
  /** Eau douce du moment (comme world.freshwater) : les petits cours d'eau tarissent pendant une sécheresse. */
  readonly water: Uint8Array;

  /** Mauvaises années (sécheresses, hivers terribles), branchées par la simulation. */
  anomalies: Anomalies | null = null;

  /** Les degrés perdus par toute la planète pendant un âge de glace (voir iceage.ts). */
  chill = 0;

  /** Augmente à chaque mise à jour (pour savoir quand renvoyer l'état à l'affichage). */
  version = 0;

  private readonly weather: Noise3;
  private readonly landTiles: Int32Array;
  /** Cases dont le climat change de façon utile : terres + mers assez froides pour geler. */
  private activeTiles: Int32Array;
  private readonly amplitude: Float32Array;
  private readonly weatherGrid: Float32Array;
  private readonly gridW: number;
  private readonly gridH: number;
  private readonly gameNext: Float32Array;
  private readonly rowLatitude: Float32Array;

  constructor(
    private readonly world: World,
    seed: number,
  ) {
    const n = world.width * world.height;
    this.temperature = Float32Array.from(world.temperature);
    this.rain = new Float32Array(n);
    this.snow = new Float32Array(n);
    this.seaIce = new Float32Array(n);
    this.plants = new Float32Array(n);
    this.game = new Float32Array(n);
    this.gameNext = new Float32Array(n);
    this.water = Uint8Array.from(world.freshwater);
    this.weather = new Noise3(new Rng(seed ^ 0x2c1b3c6d));
    this.gridW = Math.ceil(world.width / WEATHER_BLOCK);
    this.gridH = Math.ceil(world.height / WEATHER_BLOCK) + 1;
    this.weatherGrid = new Float32Array(this.gridW * this.gridH);
    this.rowLatitude = Float32Array.from({ length: world.height }, (_, y) => latitude(y, world.height));

    // Amplitude des saisons : nulle à l'équateur, forte aux hautes latitudes, encore plus loin des côtes.
    this.amplitude = new Float32Array(n);
    const land: number[] = [];
    const active: number[] = [];
    for (let y = 0; y < world.height; y++) {
      const lat = Math.abs(latitude(y, world.height)) / 90;
      for (let x = 0; x < world.width; x++) {
        const i = y * world.width + x;
        this.amplitude[i] = seasonalAmplitude(world, i, lat);
        if (world.elevation[i] >= 0) land.push(i);
        if (world.elevation[i] >= 0 || world.temperature[i] - this.amplitude[i] < -2) active.push(i);
      }
    }
    this.landTiles = Int32Array.from(land);
    this.activeTiles = Int32Array.from(active);

    // Au départ : végétation et gibier à mi-niveau de leur capacité.
    for (const i of this.landTiles) {
      this.plants[i] = 0.6;
      this.game[i] = (world.game[i] / 255) * 0.5;
    }
  }

  /** Un âge de glace approche : des mers qui ne gelaient jamais vont pouvoir geler. */
  chillSeas(depth: number): void {
    const { world } = this, W = world.width, active: number[] = [];
    for (let i = 0; i < world.elevation.length; i++)
      if (world.elevation[i] >= 0 || world.temperature[i] - this.amplitude[i] - depth * coldWeight(this.rowLatitude[(i / W) | 0]) < -2) active.push(i);
    this.activeTiles = Int32Array.from(active);
  }

  /**
   * Avance d'une semaine.
   * @param day jour absolu depuis le début (pour la météo)
   */
  update(day: number): void {
    this.version++;
    const { world } = this;
    const W = world.width;
    const yearPhase = (day % DAYS_PER_YEAR) / DAYS_PER_YEAR;
    // Sinus des saisons : maximum au milieu de l'été nord (jour 135), minimum au milieu de l'hiver nord.
    const north = Math.sin((yearPhase - 0.125) * Math.PI * 2);
    this.updateWeather(day);

    // Température de toutes les cases (calcul très léger).
    const H = world.height;
    for (let y = 0; y < H; y++) {
      const hemi = this.rowLatitude[y] >= 0 ? north : -north;
      const row = y * W, cold = this.chill ? this.chill * coldWeight(this.rowLatitude[y]) : 0;
      for (let i = row; i < row + W; i++) this.temperature[i] = world.temperature[i] + this.amplitude[i] * hemi - cold;
    }
    const anomaly = this.anomalies;
    if (anomaly) for (const i of this.landTiles) this.temperature[i] += anomaly.tempAdd[i];

    const damp = this.chill ? dryness(this.chill) : 1;
    // Pluie et banquise : seulement là où c'est utile (terres et mers froides).
    for (const i of this.activeTiles) {
      const x = i % W, y = (i / W) | 0;
      const latDeg = this.rowLatitude[y];
      const hemi = latDeg >= 0 ? north : -north;
      // Pluie : humidité de la case × météo du moment × saison (mousson dans les tropiques).
      const season = Math.abs(latDeg) < 25 ? 1 + 0.7 * hemi : 1;
      this.rain[i] = Math.min(1, world.moisture[i] * season * this.weatherAt(x, y) * damp * (anomaly ? anomaly.rainMul[i] : 1));

      if (world.elevation[i] < 0) {
        // Banquise : se forme sous −2 °C, fond au-dessus.
        const target = this.temperature[i] < -2 ? 1 : 0;
        this.seaIce[i] += (target - this.seaIce[i]) * 0.25;
      }
    }

    // Les sources et les ruisseaux tarissent quand la pluie manque longtemps ; les grandes rivières tiennent.
    if (anomaly) {
      for (const i of this.landTiles) {
        const fw = world.freshwater[i];
        // Les ruisseaux moyens baissent sans disparaître ; seuls les petits points d'eau sèchent tout à fait.
        const left = Math.round(fw * (0.3 + 0.7 * anomaly.rainMul[i]));
        this.water[i] = fw >= 120 ? fw : fw >= 80 ? Math.max(left, 50) : left;
      }
    }

    // Neige, végétation et gibier : seulement sur terre.
    for (const i of this.landTiles) {
      const t = this.temperature[i];
      const r = this.rain[i];
      // Neige : tombe sous 0 °C, fond au-dessus (plus vite s'il fait chaud).
      if (t < 0) this.snow[i] = Math.min(4, this.snow[i] + r * 0.5);
      else this.snow[i] = Math.max(0, this.snow[i] - t * 0.08);

      // Végétation : pousse quand il fait doux et humide, se fane dans le froid ou la sécheresse.
      const b = world.biome[i] as Biome;
      let p = this.plants[i];
      if (b === Biome.Ice || b === Biome.Snow) p = 0;
      else if (t > 4 && r > 0.12 && this.snow[i] < 0.2) {
        const warmth = Math.min(1, (t - 4) / 14);
        p += 0.12 * warmth * Math.min(1, r * 2) * (1 - p);
      } else {
        const stress = t <= 4 ? 0.06 : 0.04; // hiver ou sécheresse
        p -= stress * p;
      }
      this.plants[i] = Math.max(0.05, Math.min(1, p));
    }

    // Le gibier bouge lentement : une mise à jour toutes les deux semaines suffit.
    if (this.version % 2 === 0) this.updateGame();
  }

  /** Gibier : se reproduit selon la nourriture disponible et migre vers les cases plus riches. */
  private updateGame(): void {
    const { world, game, gameNext, plants } = this;
    const W = world.width, H = world.height;
    gameNext.set(game);
    for (const i of this.landTiles) {
      const g = game[i];
      if (g <= 0) continue;
      const food = plants[i] * (world.plants[i] / 255 + 0.15);
      const capacity = (world.game[i] / 255) * (0.3 + 0.7 * food);
      // Croissance logistique (et déclin si la nourriture manque).
      let delta = 0.05 * g * (1 - g / Math.max(0.01, capacity));
      if (this.snow[i] > 1) delta -= 0.03 * g; // hiver rude
      gameNext[i] += delta;

      // Migration : une partie du troupeau part vers le voisin le plus riche en nourriture.
      const x = i % W, y = (i / W) | 0;
      let best = -1, bestFood = food;
      for (let k = 0; k < 4; k++) {
        const xx = k === 0 ? (x + 1) % W : k === 1 ? (x - 1 + W) % W : x;
        const yy = k === 2 ? y + 1 : k === 3 ? y - 1 : y;
        if (yy < 0 || yy >= H) continue;
        const j = yy * W + xx;
        if (world.elevation[j] < 0) continue;
        const f = plants[j] * (world.plants[j] / 255 + 0.15);
        if (f > bestFood * 1.1) {
          bestFood = f;
          best = j;
        }
      }
      if (best >= 0) {
        const moved = g * 0.25;
        gameNext[i] -= moved;
        gameNext[best] += moved;
      }
    }
    for (const i of this.landTiles) game[i] = Math.max(0, Math.min(1, gameNext[i]));
  }

  /** Météo : grands fronts de pluie qui se déplacent d'ouest en est, calculés sur une grille grossière. */
  private updateWeather(day: number): void {
    const { gridW, gridH } = this;
    const drift = day * 0.06;
    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        const a = (gx / gridW) * Math.PI * 2;
        const v = this.weather.fbm(Math.cos(a) * 3 + drift * 0.3, Math.sin(a) * 3, gy * 0.35 + day * 0.02, 3);
        this.weatherGrid[gy * gridW + gx] = Math.max(0.1, 1 + v * 1.6);
      }
    }
  }

  private weatherAt(x: number, y: number): number {
    const fx = x / WEATHER_BLOCK, fy = y / WEATHER_BLOCK;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const W = this.gridW, g = this.weatherGrid;
    const x1 = (x0 + 1) % W, y1 = Math.min(this.gridH - 1, y0 + 1);
    const a = g[y0 * W + x0], b = g[y0 * W + x1], c = g[y1 * W + x0], d = g[y1 * W + x1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }
}


/** Écart de température entre la moyenne et le cœur de l'été / de l'hiver (°C). */
export function seasonalAmplitude(world: World, i: number, absLat01: number): number {
  const inland = Math.min(1, world.coastDistance[i] / 25);
  return (1 + 17 * Math.pow(absLat01, 0.8)) * (world.elevation[i] < 0 ? 0.5 : 0.7 + 0.6 * inland);
}

/** Version compacte (octets) de l'état du climat, envoyée à l'affichage plusieurs fois par seconde. */
export interface ClimateView {
  /** Température + 64, en °C (0 = −64 °C). */
  temperature: Uint8Array;
  rain: Uint8Array;
  snow: Uint8Array;
  seaIce: Uint8Array;
  plants: Uint8Array;
  game: Uint8Array;
}

export function packClimate(c: Climate): ClimateView {
  const n = c.temperature.length;
  const v: ClimateView = {
    temperature: new Uint8Array(n),
    rain: new Uint8Array(n),
    snow: new Uint8Array(n),
    seaIce: new Uint8Array(n),
    plants: new Uint8Array(n),
    game: new Uint8Array(n),
  };
  for (let i = 0; i < n; i++) {
    v.temperature[i] = Math.max(0, Math.min(255, Math.round(c.temperature[i] + 64)));
    v.rain[i] = c.rain[i] * 255;
    v.snow[i] = Math.min(1, c.snow[i]) * 255;
    v.seaIce[i] = c.seaIce[i] * 255;
    v.plants[i] = c.plants[i] * 255;
    v.game[i] = c.game[i] * 255;
  }
  return v;
}
