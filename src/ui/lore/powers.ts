import type { TribeView } from '../../agents/people';
import { CAUSE_WORDS, CRISES, type Page, type RivalryView } from '../../modern/concert';
import { REGIMES } from '../../modern/regimes';
import { WONDER_IDS, type MarvelView } from '../../modern/wonders';
import { LAURELS, type LaurelView } from '../../society/laurels';
import { escapeHtml } from '../chronicle';
import { designLine } from '../designs';
import { icon } from '../icons';
import { heatBar, rivalStory } from '../rivals';
import { cap } from './model';
import { edificeRef, num, placeName, year, type Lore } from './sheets';

/**
 * La page « Puissances » : qui compte, qui s'en veut et pourquoi, ce qui peut mettre le feu ce mois-ci,
 * et quelles villes rêvent d'avoir leur nom sur la carte.
 */
export const swatch = (t: TribeView) => `<button data-tribe="${t.id}"><span class="sw" style="--c:rgb(${t.color.join(',')})"></span><span class="nm">${placeName(t)}</span></button>`;
const width = (n: number) => `${Math.round(100 * Math.max(0, Math.min(1, n)))}%`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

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

/** Celles qui se regardent par la fenêtre, grandes ou petites. */
function neighbours(l: Lore): string {
  const { list, ended } = l.v.rivals, tribes = l.v.tribes, seen = list.filter((r) => tribes[r.a]?.population && tribes[r.b]?.population).sort((a, b) => Number(b.war >= 0) - Number(a.war >= 0) || b.heat - a.heat);
  const gone = ended.filter((e) => e.how !== 'oubli' && tribes[e.a] && tribes[e.b]).slice(-5).reverse();
  if (!seen.length && !gone.length) return '';
  const card = (r: (typeof seen)[number]) => `<li class="${r.war >= 0 ? 'war' : ''}"><div class="vs">${swatch(tribes[r.a])}${heatBar(r.war >= 0 ? 1 : r.heat)}${swatch(tribes[r.b])}</div>${rivalStory(l.v, r, 4)}</li>`;
  const end = gone.map((e) => `<li><time>An ${year(e.tick)}</time>${e.how === 'amies' ? `${placeName(tribes[e.a])} et ${placeName(tribes[e.b])} se réconcilient` : `Entre ${placeName(tribes[e.a])} et ${placeName(tribes[e.b])}, l’une obéit maintenant à l’autre`}${e.years > 1 ? `, après ${e.years} ans` : ''}</li>`).join('');
  return `<h4>Les villes rivales <small>elles se voient de leur fenêtre</small></h4>${seen.length ? `<ol class="rivals">${seen.map(card).join('')}</ol>` : ''}${end ? `<ul class="past">${end}</ul>` : ''}`;
}

const SIGNS = { or: 'coins', fer: 'shield', livre: 'book-open' } as const;
/** La plus riche, la plus forte, la plus savante : qui porte chaque couronne, qui la veut, et qui l'a portée. */
function crowns(l: Lore): string {
  const { crowns: list, centuries } = l.v.laurels, tribes = l.v.tribes;
  if (!list.length) return '';
  const row = (c: LaurelView) => {
    const all = [...c.past, { by: c.by, from: c.since, to: l.tick }], start = all[0].from, long = Math.max(1, l.tick - start), rival = tribes[c.rival];
    // Un ruban : un règne après l'autre, à la couleur de celle qui la portait.
    const ribbon = all.map((r) => `<i style="flex-grow:${((r.to - r.from) / long).toFixed(3)};background:rgb(${tribes[r.by].color.join(',')})" title="${placeName(tribes[r.by])}, an ${year(r.from)} à ${year(r.to)}"></i>`).join('');
    return `<li>${icon(SIGNS[c.id], 22)}<div><div class="who"><b>${cap(LAURELS[c.id].name)}</b>${swatch(tribes[c.by])}</div>
      <p>Depuis l’an ${year(c.since)}. ${cap(LAURELS[c.id].gives)}.</p>
      ${rival ? `<p class="rival">${placeName(rival)} fait mieux depuis quelque temps. Si cela dure un an, la couronne change de tête.<span class="bar" role="img" aria-label="${width(c.near).replace('%', ' pour cent')} du chemin"><i style="width:${width(c.near)}"></i></span></p>` : ''}
      ${c.past.length ? `<span class="reigns" role="img" aria-label="${all.map((r) => `${placeName(tribes[r.by])} dès l’an ${year(r.from)}`).join(', ')}">${ribbon}</span><span class="ends"><span>an ${year(start)}</span><span>aujourd’hui</span></span>` : ''}</div></li>`;
  };
  const ages = [...centuries].reverse().map((c) => `<li><time>An ${year(c.from)}</time>Le siècle de ${placeName(tribes[c.by])}${c.to < 0 ? ', en ce moment' : `, jusqu’en l’an ${year(c.to)}`}</li>`).join('');
  return `<h4>Les trois couronnes <small>ce que disent les voyageurs</small></h4><ul class="crowns">${list.map(row).join('')}</ul>${ages ? `<ul class="past">${ages}</ul>` : ''}`;
}

/** Une seule de chaque au monde : qui l'a finie, qui la bâtit encore, et qui est arrivée trop tard. */
function wonders(l: Lore): string {
  const list = l.v.marvels, tribes = l.v.tribes, left = WONDER_IDS.length - list.length;
  if (!list.length) return '';
  const late = (m: MarvelView) => m.lost.map((k) => tribes[k]).filter(Boolean).map(placeName);
  const row = (m: MarvelView) => {
    const owner = tribes[m.by], lost = late(m), of = owner ?? tribes[m.sites[0]?.[0]];
    const pic = `<canvas data-draw="${m.id}" data-of="${of?.id ?? ''}" width="176" height="176" aria-hidden="true"${owner && !m.fallen ? '' : ' class="dim"'}></canvas>`;
    return owner
      ? `<li>${pic}<div>${edificeRef(m.id)}<div class="who">${swatch(owner)}</div><p>${m.fallen ? `Finie en l’an ${year(m.done)}, et tombée depuis.` : `Finie en l’an ${year(m.done)}.`}${lost.length ? ` ${lost.length > 1 ? `${lost.slice(0, -1).join(', ')} et ${lost.at(-1)} sont arrivées` : `${lost[0]} est arrivée`} trop tard.` : ''}</p></div></li>`
      : `<li>${pic}<div>${edificeRef(m.id)}${m.sites.length ? `<div class="race">${m.sites.map(([k, built]) => `${swatch(tribes[k])}<span class="bar" role="img" aria-label="Chantier fait à ${width(built).replace('%', ' pour cent')}"><i style="width:${width(built)}"></i></span>`).join('')}</div><p>${m.sites.length > 1 ? 'Il n’y en aura qu’une au monde : la deuxième changera ses plans.' : `Commencée en l’an ${year(m.began)}. Personne d’autre n’ose, pour l’instant.`}</p>` : '<p>Commencée, puis abandonnée. La place est libre.</p>'}</div></li>`;
  };
  return `<h4>Les merveilles <small>une seule de chaque au monde</small></h4>
    <ul class="wonders">${[...list].sort((a, b) => Number(a.by >= 0) - Number(b.by >= 0) || b.done - a.done).map(row).join('')}</ul>
    ${left ? `<p class="sub">${left > 1 ? `Il en reste ${left} que personne n’a encore osé commencer.` : 'Il en reste une que personne n’a encore osé commencer.'}</p>` : ''}`;
}

/** Ce que l'on prépare sans le dire : des seigneurs qui veulent leur couronne, des villes qui en regardent une autre. */
function plans(l: Lore): string {
  const list = l.v.tribes.filter((t) => t.design && t.population > 0).sort((a, b) => Number(b.design!.war) - Number(a.design!.war) || b.design!.ready - a.design!.ready);
  if (!list.length) return '';
  return `<h4>Ce qui se prépare <small>et que personne n’est censé savoir</small></h4><ul class="plans">${list.map((t) => `<li>${swatch(t)}<span class="bar${t.design!.war ? ' army' : ''}" role="img" aria-label="Préparatifs : ${width(t.design!.war ? 1 : t.design!.ready).replace('%', ' pour cent')}"><i style="width:${width(t.design!.war ? 1 : t.design!.ready)}"></i></span><p>${designLine(l.v, t)}</p></li>`).join('')}</ul>`;
}

export function powersPage(l: Lore): string {
  const { powers, pairs, wars } = l.v.concert, tribes = l.v.tribes;
  if (!powers.length) return crowns(l) + neighbours(l) + plans(l) + wonders(l) + '<p class="sub">Personne ne pèse encore sur toute la planète. Une grande puissance, c’est une ville libre, à partir de la Renaissance, avec au moins trois cents personnes derrière elle, les siennes et celles des villages qui lui obéissent.</p>';
  const most = Math.max(...powers.map((o) => o.folk)), strong = Math.max(1, ...powers.map((o) => o.might));
  const dreams = tribes.filter((t) => t.population > 0 && t.realm.overlord >= 0 && t.modern.flag > 0.15).sort((a, b) => b.modern.flag - a.modern.flag).slice(0, 8);
  return `${crowns(l)}<h4>Celles qui comptent <small>avec tous ceux qui leur obéissent</small></h4>
    <ul class="goods powers">${powers.map((o) => {
      const t = tribes[o.id], regime = t.modern.regime ? REGIMES[t.modern.regime][0] : '', { iron, decks, subs, by } = t.modern.navy;
      const fleet = by >= 0 && tribes[by] ? `port fermé par ${placeName(tribes[by])}` : iron + decks ? plural(iron + decks, 'grand navire', 'grands navires') : subs ? plural(subs, 'sous-marin') : '';
      return `<li>${swatch(t)}<span class="two-bars"><span class="bar" title="${plural(o.folk, 'habitant')}"><i style="width:${width(o.folk / most)}"></i></span><span class="bar army" title="Force de combat : ${num(o.might)}"><i style="width:${width(o.might / strong)}"></i></span></span><span class="n">${o.folk.toLocaleString('fr-FR')}</span><span class="flow">${[o.villages ? plural(o.villages, 'village') : 'seule', regime, fleet].filter(Boolean).join(', ')}</span></li>`;
    }).join('')}</ul>
    <p class="key"><span class="folk">habitants</span><span class="army">force de combat</span></p>
    ${pairs.length ? `<h4>Entre elles</h4><ol class="rivals">${[...pairs].sort((a, b) => Number(b.war >= 0) - Number(a.war >= 0) || Number(!!b.crisis) - Number(!!a.crisis) || b.heat - a.heat).map((r) => rivals(l, r)).join('')}</ol>` : '<p class="sub">Elle est seule de sa taille : personne n’ose lui dire non.</p>'}
    ${neighbours(l)}
    ${plans(l)}
    ${wonders(l)}
    ${dreams.length ? `<h4>Celles qui rêvent de partir</h4><ul class="goods dreams">${dreams.map((t) => `<li>${swatch(t)}<span class="bar"><i style="width:${width(t.modern.flag)}"></i></span><span class="n">${width(t.modern.flag).replace('%', '\u00a0%')}</span><span class="flow">obéit à ${tribes[t.realm.overlord] ? placeName(tribes[t.realm.overlord]) : 'une autre'}</span></li>`).join('')}</ul>` : ''}
    ${wars.length ? `<h4>Les guerres que tout le monde a faites</h4><ul class="past">${[...wars].reverse().map((w) => `<li><time>An ${year(w.tick)}</time>${cap(w.name)}, ${w.cities} villes, derrière ${tribes[w.a] ? placeName(tribes[w.a]) : '?'} et ${tribes[w.b] ? placeName(tribes[w.b]) : '?'}${w.end < 0 ? ', en ce moment' : `, finie en l’an ${year(w.end)}`}</li>`).join('')}</ul>` : ''}`;
}
