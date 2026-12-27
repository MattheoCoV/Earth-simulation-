import type { TribeView } from '../agents/people';
import { GENII } from '../society/genius';
import { LAURELS } from '../society/laurels';

/** Les lignes « Ses couronnes », « Son génie » et « Sa troupe » de la fiche : pourquoi on connaît ce peuple, et ce que cela lui rapporte. */
export function geniusRows(t: TribeView, year: (tick: number) => number): [string, string][] {
  const g = t.genius, rows: [string, string][] = [];
  if (t.laurels.length) rows.push([t.laurels.length > 1 ? 'Ses couronnes' : 'Sa couronne', t.laurels.map((c) => `${cap(LAURELS[c.id].name)} du monde, depuis l’an ${year(c.since)} : ${LAURELS[c.id].gives}`).join('. ')]);
  if (g.has.length) rows.push(['Son génie', g.has.map((h) => `${GENII[h.id].name}, depuis l’an ${year(h.since)} : ${GENII[h.id].gives}`).join('. ')]);
  if (g.coming.length) {
    const [id, far] = g.coming[0];
    rows.push(['On commence à dire', `${GENII[id].name}, à ${Math.round(far * 100)} % du chemin. Encore quelques années comme celles-ci, et ce sera vrai`]);
  }
  if (g.corps) rows.push(['Sa troupe', `${cap(g.corps)}, ${g.corpsYears ? `depuis ${g.corpsYears} an${g.corpsYears > 1 ? 's' : ''}` : 'depuis peu'}. ${renown(g.fame)}`]);
  return rows;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const renown = (f: number) =>
  f > 0.7 ? 'Leur nom suffit parfois : en face, on préfère discuter' : f > 0.4 ? 'On chante leurs victoires, et les enfants veulent leur cape' : f > 0.12 ? 'Ils ont déjà fait parler d’eux' : 'Ils ont de beaux habits, et presque tout à prouver';
