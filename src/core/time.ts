/**
 * Calendrier et réglages du temps.
 *
 * 1 tick = 1 heure de jeu. 1 année = 4 saisons de 90 jours.
 * Réglage demandé : une vie d'habitant (~35 ans) dure ~10 minutes réelles à vitesse x1.
 * Pour changer ce rythme, il suffit de modifier REAL_SECONDS_PER_LIFE (paramétrable plus tard dans l'interface).
 */
export const HOURS_PER_DAY = 24;
export const DAYS_PER_SEASON = 90;
export const SEASONS = ['Printemps', 'Été', 'Automne', 'Hiver'] as const;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS.length;
export const TICKS_PER_DAY = HOURS_PER_DAY;
export const TICKS_PER_YEAR = TICKS_PER_DAY * DAYS_PER_YEAR;

export const LIFESPAN_YEARS = 35;
export const REAL_SECONDS_PER_LIFE = 10 * 60;

/** Nombre de ticks simulés par seconde réelle à vitesse x1. */
export const BASE_TICKS_PER_SECOND = (LIFESPAN_YEARS * TICKS_PER_YEAR) / REAL_SECONDS_PER_LIFE;

/** Multiplicateurs de vitesse proposés dans l'interface. */
export const SPEEDS = [1, 5, 20] as const;

export type SeasonName = (typeof SEASONS)[number];

export interface CalendarDate {
  year: number; // commence à 1
  season: SeasonName;
  seasonIndex: number; // 0..3
  dayOfSeason: number; // commence à 1
  dayOfYear: number; // 0..DAYS_PER_YEAR-1
  hour: number; // 0..23
  /** Avancement dans l'année, 0..1 (utile pour les saisons continues). */
  yearProgress: number;
  /** Avancement dans la journée, 0..1. */
  dayProgress: number;
}

export function tickToDate(tick: number): CalendarDate {
  const year = Math.floor(tick / TICKS_PER_YEAR) + 1;
  const tickInYear = tick % TICKS_PER_YEAR;
  const dayOfYear = Math.floor(tickInYear / TICKS_PER_DAY);
  const hour = tickInYear % TICKS_PER_DAY;
  const seasonIndex = Math.floor(dayOfYear / DAYS_PER_SEASON);
  return {
    year,
    season: SEASONS[seasonIndex],
    seasonIndex,
    dayOfSeason: (dayOfYear % DAYS_PER_SEASON) + 1,
    dayOfYear,
    hour,
    yearProgress: tickInYear / TICKS_PER_YEAR,
    dayProgress: hour / HOURS_PER_DAY,
  };
}
