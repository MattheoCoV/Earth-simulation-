import type { TribeView } from '../../agents/people';
import { CAUSE_WORDS, CRISES, type Page, type RivalryView } from '../../modern/concert';
import { REGIMES } from '../../modern/regimes';
import { escapeHtml } from '../chronicle';
import { icon } from '../icons';
import { cap } from './model';
import { num, placeName, year, type Lore } from './sheets';

/**
 * La page « Puissances » : qui compte, qui s'en veut et pourquoi, ce qui peut mettre le feu ce mois-ci,
 * et quelles villes rêvent d'avoir leur nom sur la carte.
 */
const swatch = (t: TribeView) => `<button data-tribe="${t.id}"><span class="sw" style="--c:rgb(${t.color.join(',')})"></span><span class="nm">${placeName(t)}</span></button>`;
const width = (n: number) => `${Math.round(100 * Math.max(0, Math.min(1, n)))}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

/** « Il leur faut les mêmes mines, et chacune compte les fusils de l’autre. » */
function reasons(r: RivalryView): string {
  const w = r.why.map((c) => CAUSE_WORDS[c]);
  if (!w.length) return 'Rien ne les oppose vraiment.';
  return `${cap(w.length > 1 ? `${w.slice(0, -1).join(', ')}, et ${w.at(-1)}` : w[0])}.`;
}

/** Comment une affaire s'est finie. */
function ending(l: Lore, o: Page): string {
  const won = l.v.tribes[o.won];
  if (o.what === 'guerre') return `Une guerre${won ? `, gagnée par ${placeName(won)}` : ', sans vainqueur'}`;
  const name = CRISES[o.what].name;
  return o.how === 'guerre' ? `${name}, et ce fut la guerre` : o.how === 'accord' ? `${name}, affaire réglée à l’amiable` : `${name}${won ? `, au profit de ${placeName(won)}` : ''}`;
}

function rivals(l: Lore, r: RivalryView): string {
  const A = l.v.tribes[r.a], B = l.v.tribes[r.b], c = r.crisis;
  if (!A || !B) return '';
  const now = r.war >= 0
    ? `<p class="now">${icon('swords', 17)}<span>En guerre depuis l’an ${year(r.war)}.</span></p>`
    : c ? `<p class="now">${icon('triangle-alert', 17)}<span><b>${c.name}</b>${c.what ? ` (${escapeHtml(c.what)})` : ''}. ${c.days > 0 ? `Il reste ${plural(c.days, 'jour')} pour trancher.` : 'C’est pour aujourd’hui.'}</span></p>` : '';
  const past = r.past.slice(-4).reverse();
  return `<li class="${r.war >= 0 ? 'war' : c ? 'crisis' : ''}">
    <div class="vs">${swatch(A)}<span class="heat" role="img" aria-label="Tension ${width(r.heat).replace('%', ' sur 100')}"><i style="--h:${width(r.war >= 0 ? 1 : r.heat)}"></i></span>${swatch(B)}</div>
    <p><b>${r.mood}.</b> ${reasons(r)}${r.cold ? ' Toutes les deux ont la bombe, et font donc très attention.' : ''}</p>${now}
    ${past.length ? `<ul class="past">${past.map((o) => `<li><time>An ${year(o.tick)}</time>${ending(l, o)}</li>`).join('')}</ul>` : ''}</li>`;
}

export function powersPage(l: Lore): string {
  const { powers, pairs, wars } = l.v.concert, tribes = l.v.tribes;
  if (!powers.length) return '<p class="sub">Personne ne pèse encore sur toute la planète. Une grande puissance, c’est une ville libre d’après la Renaissance, avec au moins trois cents personnes derrière elle, les siennes et celles des villages qui lui obéissent.</p>';
  const most = Math.max(...powers.map((o) => o.folk)), strong = Math.max(1, ...powers.map((o) => o.might));
  const dreams = tribes.filter((t) => t.population > 0 && t.realm.overlord >= 0 && t.modern.flag > 0.15).sort((a, b) => b.modern.flag - a.modern.flag).slice(0, 8);
  return `<h4>Celles qui comptent <small>avec tous ceux qui leur obéissent</small></h4>
    <ul class="goods powers">${powers.map((o) => {
      const t = tribes[o.id], regime = t.modern.regime ? REGIMES[t.modern.regime][0] : '', { iron, decks, subs, by } = t.modern.navy;
      const fleet = by >= 0 && tribes[by] ? `port fermé par ${placeName(tribes[by])}` : iron + decks ? plural(iron + decks, 'grand navire', 'grands navires') : subs ? plural(subs, 'sous-marin') : '';
      return `<li>${swatch(t)}<span class="two-bars"><span class="bar" title="${plural(o.folk, 'habitant')}"><i style="width:${width(o.folk / most)}"></i></span><span class="bar army" title="Force de combat : ${num(o.might)}"><i style="width:${width(o.might / strong)}"></i></span></span><span class="n">${o.folk.toLocaleString('fr-FR')}</span><span class="flow">${[o.villages ? plural(o.villages, 'village') : 'seule', regime, fleet].filter(Boolean).join(', ')}</span></li>`;
    }).join('')}</ul>
    <p class="key"><span class="folk">habitants</span><span class="army">force de combat</span></p>
    ${pairs.length ? `<h4>Entre elles</h4><ol class="rivals">${[...pairs].sort((a, b) => Number(b.war >= 0) - Number(a.war >= 0) || Number(!!b.crisis) - Number(!!a.crisis) || b.heat - a.heat).map((r) => rivals(l, r)).join('')}</ol>` : '<p class="sub">Elle est seule de sa taille : personne n’ose lui dire non.</p>'}
    ${dreams.length ? `<h4>Celles qui rêvent de partir</h4><ul class="goods dreams">${dreams.map((t) => `<li>${swatch(t)}<span class="bar"><i style="width:${width(t.modern.flag)}"></i></span><span class="n">${width(t.modern.flag).replace('%', '\u00a0%')}</span><span class="flow">obéit à ${tribes[t.realm.overlord] ? placeName(tribes[t.realm.overlord]) : 'une autre'}</span></li>`).join('')}</ul>` : ''}
    ${wars.length ? `<h4>Les guerres que tout le monde a faites</h4><ul class="past">${[...wars].reverse().map((w) => `<li><time>An ${year(w.tick)}</time>${cap(w.name)}, ${w.cities} villes, derrière ${tribes[w.a] ? placeName(tribes[w.a]) : '?'} et ${tribes[w.b] ? placeName(tribes[w.b]) : '?'}${w.end < 0 ? ', en ce moment' : `, finie en l’an ${year(w.end)}`}</li>`).join('')}</ul>` : ''}`;
}
