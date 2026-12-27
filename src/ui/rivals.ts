import type { PeopleView, TribeView } from '../agents/people';
import { elide, listFr } from '../core/french';
import { tickToDate } from '../core/time';
import { DEED_NAMES, REASON_WORDS, type RivalPage, type RivalView } from '../society/rivals';
import { escapeHtml } from './chronicle';

/** Deux villes qui se regardent par la fenêtre : dans la fiche de chacune, et à la page « Puissances ». */
type Seen = Pick<PeopleView, 'tribes' | 'rivals'>;
const nameOf = (t: TribeView) => escapeHtml(t.city || `la tribu ${t.name}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const year = (tick: number) => tickToDate(tick).year;
const times = (n: number) => (n > 1 ? `${n} fois` : 'une fois');

export const rivalFor = (v: Seen, id: number): RivalView | undefined => v.rivals.list.find((r) => r.a === id || r.b === id);

/** « On voit les toits de l'une depuis l'autre, et il leur faut la même mine. » */
export const rivalReasons = (r: RivalView): string => (r.why.length ? `${cap(listFr(r.why.map((k) => REASON_WORDS[k])))}.` : 'Personne ne sait plus très bien pourquoi.');

/** Ce que l'une garde, et que l'autre voudrait revoir. */
export function trophyLine(v: Seen, r: RivalView): string {
  if (!r.trophy) return '';
  const by = v.tribes[r.trophy.by], from = v.tribes[r.trophy.by === r.a ? r.b : r.a];
  return `${cap(nameOf(by))} a toujours ${escapeHtml(r.trophy.what)} de ${nameOf(from)}.`;
}
/** Leurs affaires, la plus récente d'abord. */
export function rivalPast(v: Seen, r: RivalView, n: number): string {
  const row = (o: RivalPage) => `<li><time>An ${year(o.tick)}</time>${DEED_NAMES(o.what)}${o.won >= 0 ? `, au profit de ${nameOf(v.tribes[o.won])}` : ''}</li>`;
  return r.past.length ? `<ul class="past">${[...r.past].reverse().slice(0, n).map(row).join('')}</ul>` : '';
}
/** Qui l'a emporté, et combien de fois. */
export function rivalScore(v: Seen, r: RivalView): string {
  const [a, b] = r.score;
  if (!a && !b) return '';
  if (a === b) return `Elles en sont à ${a} partout.`;
  const [W, w, l] = a > b ? [r.a, a, b] : [r.b, b, a];
  return `${cap(nameOf(v.tribes[W]))} l’a emporté ${times(w)}${l ? `, l’autre ${times(l)}` : ''}.`;
}
/** Depuis quand, en fin de paragraphe. */
export const rivalSince = (r: RivalView): string => (r.since < 0 ? 'Rivales depuis toujours, à ce que l’on dit.' : `Rivales depuis l’an ${year(r.since)}.`);
/** Ce que l'on montre d'une rivalité sous les deux noms. */
export const rivalStory = (v: Seen, r: RivalView, n: number): string =>
  elide(`<p><b>${r.mood}.</b> ${rivalReasons(r)}</p><p class="sub">${[rivalSince(r), rivalScore(v, r), trophyLine(v, r)].filter(Boolean).join(' ')}</p>${rivalPast(v, r, n)}`);
export const heatBar = (heat: number): string => `<span class="heat" role="img" aria-label="Rivalité ${Math.round(100 * heat)} sur 100"><i style="--h:${Math.round(100 * heat)}%"></i></span>`;

const other = (v: Seen, t: TribeView, r: RivalView): TribeView => v.tribes[r.a === t.id ? r.b : r.a];
/** En tête de l'onglet « Monde » d'une fiche : celle que l'on voit de sa fenêtre. */
export function rivalBlock(v: Seen, t: TribeView): string {
  const r = rivalFor(v, t.id), O = r && other(v, t, r);
  if (!r || !O) return '';
  return `<h3>Sa rivale</h3><div class="rival"><div class="vs"><button class="tribe-link" data-tribe="${O.id}"><span class="mark" style="background:rgb(${O.color.join(',')})"></span>${escapeHtml(O.city || O.name)}</button>${heatBar(r.war >= 0 ? 1 : r.heat)}</div>${rivalStory(v, r, 3)}</div>`;
}
/** Dans l'aperçu, seulement quand cela devient sérieux (la guerre, elle, a déjà sa ligne). */
export function rivalTrial(v: Seen, t: TribeView): string {
  const r = rivalFor(v, t.id), O = r && other(v, t, r);
  return r && O && r.war < 0 && r.heat >= 0.65 ? elide(`Entre elle et ${nameOf(O)}, sa rivale, ${r.mood.charAt(0).toLowerCase()}${r.mood.slice(1)}.`) : '';
}
