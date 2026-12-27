import type { PeopleView, TribeView } from '../agents/people';
import { shortName } from '../events/nations';
import { escapeHtml } from './chronicle';

const days = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;

/** Dans la fiche d'une ville : ceux qui en partent, ceux qui y arrivent, et sa jeunesse (voir society/daughters.ts). */
export function convoyLines(v: PeopleView, t: TribeView): { icon: string; text: string }[] {
  const out: { icon: string; text: string }[] = [];
  for (const c of v.convoys) {
    const icon = c.sea ? 'sailboat' : 'footprints';
    if (c.goal === 'fonder' && c.tribe === t.id) out.push({ icon, text: `${c.folk} des siens ${c.sea ? 'ont pris la mer' : 'sont sur la route'} derrière ${escapeHtml(c.name)}, pour fonder une ville là où il n’y a personne. Encore ${days(c.days)}.` });
    else if (c.to === t.id) out.push({ icon, text: `${c.folk} personnes parties de ${escapeHtml(shortName(v.tribes[c.tribe]))} arrivent dans ${days(c.days)}, pour vivre ici.` });
  }
  if (t.young) out.push({ icon: 'flag', text: `Une ville toute jeune : on y donne de la terre à qui veut bâtir, encore ${t.young > 1 ? `${t.young} ans` : 'un an'}.` });
  return out;
}
