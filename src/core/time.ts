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

/** Une vitesse proposée dans l'interface, en ticks (heures de jeu) par seconde réelle. */
export interface Speed {
  label: string;
  title: string;
  tps: number;
}

/**
 * Vitesses proposées : une très lente (une heure de jeu par seconde, une journée dure 24 s)
 * pour voir le jour, la nuit et les gestes de chacun, puis ×1 (une vie en 10 min), ×5 et ×20.
 */
export const SPEEDS: readonly Speed[] = [
  { label: '1 h/s', title: 'Très lent : une heure par seconde, on voit passer le jour et la nuit', tps: 1 },
  { label: '×1', title: 'Une vie en 10 minutes', tps: BASE_TICKS_PER_SECOND },
  { label: '×5', title: 'Cinq fois plus vite', tps: BASE_TICKS_PER_SECOND * 5 },
  { label: '×20', title: 'Vingt fois plus vite', tps: BASE_TICKS_PER_SECOND * 20 },
];

/** Vitesse de départ : ×1. */
export const DEFAULT_TPS = BASE_TICKS_PER_SECOND;

/** En dessous de cette vitesse (ticks/s), une journée dure assez longtemps à l'écran pour afficher le jour et la nuit. */
export const DAYLIGHT_MAX_TPS = 8;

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
