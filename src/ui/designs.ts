import type { PeopleView, TribeView } from '../agents/people';
import { listFr } from '../core/french';
import { escapeHtml } from './chronicle';

const nameOf = (t: TribeView) => escapeHtml(t.city || `la tribu ${t.name}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const stage = (r: number) => (r < 0.35 ? 'Elle commence à y penser' : r < 0.75 ? 'Elle s’y prépare' : r < 1 ? 'Elle est presque prête' : 'Elle attend le bon moment');

/** « Turtur veut sa propre couronne… » : ce qu'elle prépare, en une ou deux phrases. */
export function designLine(v: Pick<PeopleView, 'tribes'>, t: TribeView): string {
  const d = t.design, T = d && v.tribes[d.of];
  if (!d || !T) return '';
  const friends = d.with.map((k) => v.tribes[k]).filter((o) => o?.population > 0).map(nameOf);
  const crown = d.kind === 'couronne', aim = crown ? `${cap(nameOf(t))} ne veut plus obéir à ${nameOf(T)}` : `${cap(nameOf(t))} a des vues sur ${nameOf(T)}`;
  const side = friends.length ? `, avec ${listFr(friends)}` : '';
  return d.war ? `${aim}${side}, et l’on se bat pour cela.` : `${aim}. ${stage(d.ready)}${side}.`;
}
