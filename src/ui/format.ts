import { tickToDate } from '../core/time';

export function formatDate(tick: number): string {
  const d = tickToDate(tick);
  const hh = String(d.hour).padStart(2, '0');
  return `An ${d.year} · ${d.season}, jour ${d.dayOfSeason} · ${hh}h`;
}
