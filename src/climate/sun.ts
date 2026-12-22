import { DAYS_PER_YEAR, HOURS_PER_DAY, TICKS_PER_DAY } from '../core/time';

/**
 * Le soleil, comme sur Terre :
 * - midi n'arrive pas en même temps partout : l'heure solaire dépend de la longitude
 *   (l'heure du calendrier est celle du bord ouest de la carte, x = 0) ;
 * - la planète est inclinée de 23,4° : les jours sont longs en été, courts en hiver,
 *   et il y a des nuits polaires près des pôles. Les saisons suivent celles du climat
 *   (cœur de l'été nord au jour 135).
 *
 * Partagé par la simulation (les habitants dorment quand il fait nuit chez eux)
 * et par l'affichage (la nuit qui avance sur la carte).
 */

const DEG = Math.PI / 180;
/** Inclinaison de l'axe de la planète. */
const TILT = 23.44 * DEG;

/** Il fait nuit (trop sombre pour travailler) quand le soleil est à plus de 4° sous l'horizon. */
export const NIGHT_SUN = Math.sin(-4 * DEG);

/** Heure solaire locale (0..24, avec décimales) au point x de la carte. `tick` peut avoir des décimales. */
export function localHour(tick: number, x: number, worldW: number): number {
  const h = (tick + (x / worldW) * HOURS_PER_DAY) % HOURS_PER_DAY;
  return h < 0 ? h + HOURS_PER_DAY : h;
}

/** Instant (en ticks, avec décimales) qu'il est localement au point x : sert à afficher l'heure et la date de l'endroit regardé. */
export function localTick(tick: number, x: number, worldW: number): number {
  const wx = ((x % worldW) + worldW) % worldW;
  return tick + (wx / worldW) * HOURS_PER_DAY;
}

/** Déclinaison du soleil (radians) : au-dessus du tropique nord au cœur de l'été nord, du tropique sud six mois plus tard. */
export function declination(tick: number): number {
  const phase = ((tick / TICKS_PER_DAY) % DAYS_PER_YEAR) / DAYS_PER_YEAR;
  return TILT * Math.sin((phase - 0.125) * Math.PI * 2);
}

/**
 * Pour calculer vite la hauteur du soleil en beaucoup de points au même instant
 * (chaque habitant, chaque point de la carte) : on prépare ce qui ne dépend que de l'instant.
 */
export class Sun {
  private sinDec = 0;
  private cosDec = 1;
  private tick = 0;

  constructor(
    readonly worldW: number,
    readonly worldH: number,
  ) {}

  /** Règle l'instant (en ticks, décimales permises). */
  at(tick: number): this {
    this.tick = tick;
    const d = declination(tick);
    this.sinDec = Math.sin(d);
    this.cosDec = Math.cos(d);
    return this;
  }

  /**
   * Sinus de la hauteur du soleil au point (x, y) de la carte (coordonnées en cases, décimales permises) :
   * 1 = soleil au zénith, 0 = à l'horizon, négatif = sous l'horizon.
   */
  height(x: number, y: number): number {
    const lat = (90 - (y / this.worldH) * 180) * DEG;
    const hourAngle = (localHour(this.tick, x, this.worldW) / HOURS_PER_DAY - 0.5) * Math.PI * 2;
    return Math.sin(lat) * this.sinDec + Math.cos(lat) * this.cosDec * Math.cos(hourAngle);
  }

  // Pour les habitants, au milieu de leur case : des tables préparées une fois (un cosinus par personne et par heure coûte cher).
  private cosTable: Float32Array | null = null;
  private latSin: Float32Array | null = null;
  private latCos: Float32Array | null = null;

  private tables(): void {
    const n = HOURS_PER_DAY * 2 * this.worldW;
    this.cosTable = Float32Array.from({ length: n }, (_, k) => Math.cos((k / n) * Math.PI * 2));
    const lat = (y: number) => (90 - ((y + 0.5) / this.worldH) * 180) * DEG;
    this.latSin = Float32Array.from({ length: this.worldH }, (_, y) => Math.sin(lat(y)));
    this.latCos = Float32Array.from({ length: this.worldH }, (_, y) => Math.cos(lat(y)));
  }

  /** Cosinus de l'heure solaire locale dans la colonne x (1 à minuit), décalée de `shift` heures. L'instant doit être une heure entière. */
  cosHour(x: number, shift = 0): number {
    if (!this.cosTable) this.tables();
    const n = this.cosTable!.length;
    const hour = (this.tick + shift) % HOURS_PER_DAY;
    return this.cosTable![(((hour * 2 * this.worldW + (2 * x + 1) * HOURS_PER_DAY) % n) + n) % n];
  }

  /** Fait-il nuit dans la rangée y, à cette heure locale (voir cosHour) ? */
  nightAt(y: number, cosHour: number): boolean {
    if (!this.latSin) this.tables();
    return this.latSin![y] * this.sinDec - this.latCos![y] * this.cosDec * cosHour < NIGHT_SUN;
  }

  /** Écart de température entre le jour et la nuit (°C) : le plus froid vers 3 h du matin, heure locale. */
  dailyChill(x: number): number {
    return -5 * this.cosHour(x, -3);
  }

  /** Fait-il nuit en ce point ? */
  night(x: number, y: number): boolean {
    return this.height(x, y) < NIGHT_SUN;
  }
}

/** Hauteur du soleil en degrés, à partir de son sinus. */
export const sunDegrees = (s: number) => Math.asin(Math.max(-1, Math.min(1, s))) / DEG;
