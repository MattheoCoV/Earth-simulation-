import type { TribeView } from '../agents/people';
import { shortName } from '../events/nations';
import { CALLINGS, callingName, rankWords, wayOf } from '../society/callings';
import { deedWords, type FigureView } from '../society/figures';
import { escapeHtml } from './chronicle';
import { icon } from './icons';
import { portrait } from './portrait';
import { tickToDate } from '../core/time';

/**
 * Les grandes figures à l'écran : leur médaillon, leur page dans « Savoirs », ce qu'en disent la fiche d'un habitant et celle d'un peuple.
 */
const year = (tick: number) => tickToDate(tick).year;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const eraOf = (t: TribeView) => (t.modern.open ? t.ageRank : 0);

/** Une couronne de laurier, dessinée feuille à feuille, pour les légendes. */
const LAUREL = (() => {
  const leaf = (side: number, k: number) => {
    const a = Math.PI / 2 + side * (0.42 + k * 0.36), x = 50 + 46 * Math.cos(a), y = 50 + 46 * Math.sin(a), turn = (a * 180) / Math.PI + (side > 0 ? 118 : 62);
    return `<path d="M0-8Q4.600-2 0 8Q-4.600-2 0-8z" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)})"/>`;
  };
  return `<svg class="laurel" viewBox="0 0 100 100" aria-hidden="true">${[0, 1, 2, 3, 4, 5].flatMap((k) => [leaf(1, k), leaf(-1, k)]).join('')}</svg>`;
})();

/** Un portrait dans son médaillon : un filet pour qui est connu chez soi, deux pour qui l'est partout, du laurier pour une légende. */
export function medal(f: FigureView, t: TribeView, size = 64, leader = false): string {
  // (Le laurier prend de la place autour : le visage lui en laisse.)
  const face = portrait({ id: f.who, tribe: t.id, color: t.color, male: f.male, age: f.age, leader, era: eraOf(t) }, f.rank === 3 ? Math.round(0.82 * size) : size);
  return `<span class="medal r${f.rank}${f.died >= 0 ? ' gone' : ''}">${face}${f.rank === 3 ? LAUREL : ''}</span>`;
}

const times = (d: { what: string; n: number }) => (d.n > 1 && d.what.startsWith('a ') ? ` <em>${d.n} fois</em>` : '');
const place = (f: FigureView, tribes: TribeView[]) => escapeHtml(shortName(tribes[f.tribe]) || tribes[f.tribe].name);
/** « d’Eiei », « de Tartur ». */
const of = (name: string) => (/^[AEIOUÉÈÊ]/.test(name) ? `d’${name}` : `de ${name}`);
export const callingOf = (f: FigureView, tribes: TribeView[]) => callingName(f.calling, f.male, tribes[f.tribe].ageRank);

/** Ce qu'elle a fait, une ligne par chose. */
export const life = (f: FigureView, last = 10): string =>
  `<ol class="deeds">${f.deeds.slice(-last).map((d) => `<li><time>${d.tick < 0 ? 'Avant' : `An ${year(d.tick)}`}</time>${icon(CALLINGS[wayOf(d.what)?.calling ?? f.calling].icon, 16)}<span>${escapeHtml(cap(deedWords({ ...d, n: 1 }, f.male)))}${times(d)}</span></li>`).join('')}</ol>`;

/** Dans la fiche d'un habitant. */
export function figureLines(f: FigureView, tribes: TribeView[]): string {
  return `<section class="figure"><h3>${rankWords(f.rank, f.male)}</h3>
    <p><b>${cap(callingOf(f, tribes))}</b>. ${CALLINGS[f.calling].gives}</p>${life(f, 5)}
    ${f.master ? `<p class="sub">Élève de ${escapeHtml(f.master)}.</p>` : ''}${f.pupil ? `<p class="sub">Son élève : ${f.pupilId >= 0 ? `<button class="person-link" data-person="${f.pupilId}">${escapeHtml(f.pupil)}</button>` : escapeHtml(f.pupil)}.</p>` : ''}
    ${f.named ? `<p class="sub">${cap(f.named)} porte son nom.</p>` : ''}</section>`;
}

/** Dans la fiche d'un peuple. */
export function figureRow(figures: FigureView[], tribe: TribeView, tribes: TribeView[]): [string, string] | null {
  const own = figures.filter((f) => f.tribe === tribe.id && f.died < 0).sort((a, b) => b.rank - a.rank || a.since - b.since);
  if (!own.length) return null;
  return [own.length > 1 ? 'Ses grandes figures' : 'Sa grande figure', `<ul class="laws">${own.map((f) => `<li><button class="person-link" data-person="${f.who}">${escapeHtml(f.name)}</button>, ${callingOf(f, tribes)}. ${CALLINGS[f.calling].gives}</li>`).join('')}</ul>`];
}

const order = (own: number) => (a: FigureView, b: FigureView) => Number(b.tribe === own) - Number(a.tribe === own) || b.rank - a.rank || a.since - b.since;

/** La page « Figures » de Savoirs : celles qui vivent, puis celles dont on se souvient. */
export function figuresPage(figures: FigureView[], tribes: TribeView[], own: number): string {
  const live = figures.filter((f) => f.died < 0).sort(order(own)), gone = figures.filter((f) => f.died >= 0).sort((a, b) => b.rank - a.rank || b.died - a.died);
  if (!figures.length) return '<p class="sub">Personne n’est encore connu. Il faut du temps, et avoir fait quelque chose dont on parle : gagner une bataille, trouver un gisement, peindre un mur, faire naître le feu.</p>';
  const swatch = (f: FigureView) => `<button class="town" data-tribe="${f.tribe}"><span class="mark" style="background:rgb(${tribes[f.tribe].color.join(',')})"></span>${place(f, tribes)}</button>`;
  const row = (f: FigureView) => `<li id="figure-${f.who}">${medal(f, tribes[f.tribe], 72)}<div>
    <h5>${escapeHtml(f.name)}</h5>
    <p class="who">${cap(callingOf(f, tribes))}, ${Math.floor(f.age)} ans${swatch(f)}</p>
    <p>${rankWords(f.rank, f.male)}. ${CALLINGS[f.calling].gives}${f.named ? ` ${cap(f.named)} porte son nom.` : ''}</p>
    ${life(f)}
    ${f.master || f.pupil ? `<p class="sub">${[f.master && `Élève ${of(escapeHtml(f.master))}.`, f.pupil && `Son élève : ${escapeHtml(f.pupil)}.`].filter(Boolean).join(' ')}</p>` : ''}
    <button class="see" data-person="${f.who}">${icon('locate', 16)}Aller ${f.male ? 'le' : 'la'} voir</button></div></li>`;
  const past = (f: FigureView) => `<li id="figure-${f.who}">${medal(f, tribes[f.tribe], 48)}<div>
    <h5>${escapeHtml(f.name)}</h5>
    <p class="who">${cap(callingOf(f, tribes))}, ${f.male ? 'mort' : 'morte'} en l’an ${year(f.died)}, à ${Math.floor(f.age)} ans${swatch(f)}</p>
    <p>${f.deeds.slice(-3).map((d) => escapeHtml(cap(deedWords(d, f.male)))).join('. ')}.${f.named ? ` ${cap(f.named)} porte son nom.` : ''}</p></div></li>`;
  return `<p class="sub">Personne ne les a choisies : c’est ce qu’elles ont fait, année après année, qui les a fait connaître. Tant qu’elles vivent, les leurs en profitent, et cela dure encore un peu après elles.</p>
    ${live.length ? `<ul class="figures">${live.map(row).join('')}</ul>` : '<p class="sub">Aucune n’est en vie aujourd’hui.</p>'}
    ${gone.length ? `<h4>Celles dont on se souvient</h4><ul class="figures past">${gone.map(past).join('')}</ul>` : ''}`;
}
