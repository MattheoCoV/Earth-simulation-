import type { PeopleView, TribeView } from '../agents/people';
import { GOODS } from '../society/goods';
import { escapeHtml } from './chronicle';

/** Ce qu'une tribu fabrique, et ce qui lui vient d'ailleurs, dans sa fiche. */

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (items: string[]) => `<ul class="laws">${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const small = (s: string) => ` <span class="sub">(${s})</span>`;

export function wareRows(t: TribeView, v: PeopleView): [string, string][] {
  const { made, bought } = t.goods, rows: [string, string][] = [];
  if (made.length)
    rows.push([
      'Ce qu’elle fait',
      list(
        made.map((x) => {
          const { the, words } = GOODS[x.good];
          const skill = x.knack > 0.85 ? `, meilleur${{ le: '', la: 'e', les: words[2] === 'ceux' ? 's' : 'es' }[words[0]]} qu’ailleurs` : '';
          return `${cap(the)}${skill}${x.users ? small(`on en trouve dans ${x.users} autre${x.users > 1 ? 's' : ''} village${x.users > 1 ? 's' : ''}`) : ''}`;
        }),
      ),
    ]);
  if (bought.length)
    rows.push([
      'Venu d’ailleurs',
      list(
        bought.map((x) => {
          const from = v.tribes[x.from];
          return `${cap(GOODS[x.good].the)} de ${escapeHtml(from.city || `la tribu ${from.name}`)}${x.hops > 1 ? small(`après ${x.hops} marchés`) : ''}`;
        }),
      ),
    ]);
  return rows;
}
