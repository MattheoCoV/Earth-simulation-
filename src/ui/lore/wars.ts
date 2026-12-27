import type { TribeView } from '../../agents/people';
import type { Deed, DeedKind, War } from '../../society/annals';
import type { Aim } from '../../society/pacts';
import { escapeHtml } from '../chronicle';
import { icon } from '../icons';
import { cap } from './model';
import { placeName, year, type Lore } from './sheets';

/**
 * Le livre des guerres : celles qui durent, puis celles qui sont finies. Pour chacune, son nom, qui l'a voulue et pourquoi,
 * ce qu'elle a coûté à chaque camp, qui en est sorti gagnant, et ses batailles une par une.
 */
const ICONS: Record<DeedKind, string> = { plaine: 'swords', assaut: 'shield', secours: 'swords', mer: 'ship', prise: 'flag', sac: 'flame', ciel: 'plane', bombe: 'triangle-alert' };
/** Pourquoi, raconté après coup. */
const WHY: Record<Aim, (A: string, B: string) => string> = {
  terres: (A) => `${A} l’a commencée pour des terres.`,
  gisement: (A) => `${A} l’a commencée pour une mine.`,
  tribut: (A, B) => `${A} l’a commencée pour soumettre ${B}.`,
  serment: (A, B) => `${A} l’a commencée parce que ${B} avait rompu son serment.`,
  vengeance: (A) => `${A} l’a commencée pour se venger.`,
  pirates: (A, B) => `${A} l’a commencée pour en finir avec les pirates de ${B}.`,
  butin: (A, B) => `${A} l’a commencée pour vider les greniers de ${B}.`,
  aide: (A) => `${A} l’a commencée pour aider une alliée.`,
  défense: () => 'On ne sait plus bien qui a commencé.',
  puissance: () => 'Il s’agissait de savoir laquelle des deux commande.',
};
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;
const sum = (v: readonly [number, number]) => v[0] + v[1];

export const swatch = (t: TribeView) => `<button data-tribe="${t.id}"><span class="sw" style="--c:rgb(${t.color.join(',')})"></span><span class="nm">${placeName(t)}</span></button>`;
/** « an 245 », « an 245 à 248 ». */
export const span = (w: War) => (w.end < 0 ? `depuis l’an ${year(w.tick)}` : year(w.end) === year(w.tick) ? `an ${year(w.tick)}` : `an ${year(w.tick)} à ${year(w.end)}`);

/** Qui l'emporte, ou qui est en train de l'emporter. */
export function outcome(w: War, tribes: TribeView[]): string {
  const [A, B] = [tribes[w.a], tribes[w.b]].map(placeName);
  if (w.end < 0) return Math.abs(w.tally) < 0.75 ? 'Personne n’a encore l’avantage.' : `${w.tally > 0 ? A : B} a l’avantage.`;
  return w.won < 0 ? 'Personne n’a gagné.' : `${w.won ? B : A} l’emporte.`;
}

/** Une page du livre, en une phrase. */
export function deedText(d: Deed, w: War, tribes: TribeView[]): string {
  // (On se bat devant un village, pas devant une tribu.)
  const V = placeName(tribes[d.won ? w.b : w.a]), at = escapeHtml(d.place), town = at.replace(/^la tribu/, 'le village de la tribu'), face = `${d.men[0]} contre ${d.men[1]}`;
  switch (d.kind) {
    case 'plaine': return `Bataille devant ${town}, ${face}. ${V} l’emporte.`;
    case 'assaut': return `Assaut du rempart de ${at}, ${face}. ${V} l’emporte.`;
    case 'secours': return `On vient au secours de ${at}, ${face}. ${V} l’emporte.`;
    case 'mer': return `Bataille en mer devant ${town}, ${d.men[0]} navires contre ${d.men[1]}. ${V} l’emporte.`;
    case 'prise': return `${V} prend ${town}.`;
    case 'sac': return `${V} pille ${town}.`;
    case 'ciel': return `Des nuits d’alerte sur ${town}.`;
    case 'bombe': return `Un deuxième soleil au-dessus ${town.replace(/^le /, 'du ').replace(/^(?!du )/, 'de ')}.`;
  }
}
const cost = (d: Deed) => [d.sunk && sum(d.sunk) ? plural(sum(d.sunk), 'navire coulé', 'navires coulés') : '', sum(d.dead) ? plural(sum(d.dead), 'mort') : ''].filter(Boolean).join(', ');

/** Une ligne par bataille, avec sa date et ce qu'elle a coûté. */
export const pages = (list: Deed[], w: War, tribes: TribeView[]) => `<ol class="deeds">${list.map((d) => `<li><time>An ${year(d.tick)}</time>${icon(ICONS[d.kind], 16)}<span>${deedText(d, w, tribes)}${cost(d) ? ` <em>${cost(d)}</em>` : ''}</span></li>`).join('')}</ol>`;

/** Les morts de chaque camp, dos à dos. */
export function scales(w: War, tribes: TribeView[]): string {
  const most = Math.max(1, ...w.dead), bar = (k: 0 | 1) => {
    const t = tribes[k ? w.b : w.a];
    return `<span class="lost ${k ? 'right' : 'left'}"><b>${w.dead[k].toLocaleString('fr-FR')}</b><i style="width:${Math.round((70 * w.dead[k]) / most)}%;background:rgb(${t.color.join(',')})"></i></span>`;
  };
  return `<div class="scales" role="img" aria-label="Morts : ${w.dead[0]} d’un côté, ${w.dead[1]} de l’autre">${bar(0)}<span class="mid">morts</span>${bar(1)}</div>`;
}

const camp = (w: War, k: 0 | 1, tribes: TribeView[]) => {
  const friends = w.sides[k].filter((id) => id !== (k ? w.b : w.a)).map((id) => tribes[id]).filter(Boolean);
  return `<div class="camp">${swatch(tribes[k ? w.b : w.a])}${friends.length ? `<small>avec ${friends.length > 3 ? `${friends.slice(0, 2).map(placeName).join(', ')} et ${friends.length - 2} autres` : friends.map(placeName).join(', ').replace(/, ([^,]*)$/, ' et $1')}</small>` : ''}</div>`;
};

function row(w: War, l: Lore): string {
  const tribes = l.v.tribes, sunk = sum(w.sunk);
  return `<li${w.end < 0 ? ' class="live"' : ''}>
    <h5>${cap(w.name)}</h5><time>${span(w)}</time>
    <div class="camps">${camp(w, 0, tribes)}${camp(w, 1, tribes)}</div>
    ${scales(w, tribes)}
    <p>${WHY[w.aim](placeName(tribes[w.a]), placeName(tribes[w.b]))} ${outcome(w, tribes)}${sunk ? ` ${plural(sunk, 'navire', 'navires')} au fond de l’eau.` : ''}</p>
    ${w.deeds.length ? pages(w.deeds, w, tribes) : '<p class="sub">On ne s’est pas encore battu.</p>'}</li>`;
}

export function warsPage(l: Lore): string {
  const all = l.v.wars, live = all.filter((w) => w.end < 0), over = all.filter((w) => w.end >= 0).sort((a, b) => b.end - a.end);
  if (!all.length) return '<p class="sub">Le livre est vide : personne ne s’est encore battu assez longtemps pour que l’on s’en souvienne.</p>';
  const dead = all.reduce((s, w) => s + sum(w.dead), 0);
  return `<p class="sub">${plural(all.length, 'guerre')} dans le livre, ${plural(dead, 'mort')}. On y note celles où l’on s’est battu.</p>
    ${live.length ? `<h4>En ce moment</h4><ul class="wars">${live.map((w) => row(w, l)).join('')}</ul>` : ''}
    ${over.length ? `<h4>Finies</h4><ul class="wars">${over.map((w) => row(w, l)).join('')}</ul>` : ''}`;
}
