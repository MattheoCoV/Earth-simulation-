import type { PeopleView, TribeView } from '../../agents/people';
import { AGES } from '../../mind/inventions';
import { CRAFTS } from '../../modern/crafts';
import { EDIFICES } from '../../modern/edifices';
import { ERAS } from '../../modern/eras';
import type { Craft, EdificeId, Stuff, TechId } from '../../modern/ids';
import { LOAD_NAMES, OLD_LOADS, RECIPES, type Load, type Recipe } from '../../modern/recipes';
import { SEAMS, STUFF, type Seam } from '../../modern/stuff';
import { TECHS } from '../../modern/techs';
import { tickToDate } from '../../core/time';
import { escapeHtml } from '../chronicle';
import { icon } from '../icons';
import { FIRST_ERA, bare, buildsOf, cap, effectsOf, leadsTo, nodeOf, standing } from './model';

/** Les fiches de l'encyclopédie. Une fiche renvoie à d'autres : on se promène de la mine au train sans revenir en arrière. */
export interface Lore {
  v: PeopleView;
  tick: number;
  /** La tribu dont on regarde les affaires. */
  t: TribeView;
}

export const placeName = (t: TribeView) => escapeHtml(t.city || t.name);
export const year = (tick: number) => tickToDate(tick).year;
const some = (s: Load) => (OLD_LOADS.includes(s as 'fer') ? LOAD_NAMES[s as 'fer'][0] : STUFF[s as Stuff].some);
export const loadName = (s: Load) => bare(OLD_LOADS.includes(s as 'fer') ? LOAD_NAMES[s as 'fer'][1] : STUFF[s as Stuff].the);
const num = (n: number) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('fr-FR');

/** Un mot sur lequel on peut appuyer. */
export const link = (key: string, text: string) => `<button class="ref" data-open="${key}">${escapeHtml(text)}</button>`;
const techRef = (id: TechId) => link(`t:${id}`, bare(TECHS[id].name));
const edificeRef = (id: EdificeId) => link(`b:${id}`, cap(EDIFICES[id].names[0].replace(/^(l’|la |le |les )/, '')));
const craftRef = (c: Craft) => link(`m:${c}`, cap(CRAFTS[c].names[2]));
export const loadRef = (s: Load, q?: number) => (OLD_LOADS.includes(s as 'fer') ? `<span class="ref plain">${loadName(s)}${q ? ` <b>${num(q)}</b>` : ''}</span>` : `<button class="ref" data-open="x:${s}">${loadName(s)}${q ? ` <b>${num(q)}</b>` : ''}</button>`);

const block = (title: string, inner: string) => (inner ? `<h4>${title}</h4>${inner}` : '');
const refs = (list: string[]) => (list.length ? `<div class="refs">${list.join('')}</div>` : '');
const facts = (rows: [string, string][]) => `<dl>${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;

/** Qui l'a, et à quel point : une barre par peuple, dans sa couleur. */
function holders(rows: { t: TribeView; share: number; note: string }[]): string {
  if (!rows.length) return '';
  return `<ul class="holders">${rows
    .sort((a, b) => b.share - a.share)
    .slice(0, 8)
    .map(({ t, share, note }) => `<li><button data-tribe="${t.id}" title="Voir sa fiche"><span class="sw" style="--c:rgb(${t.color.join(',')})"></span><span class="nm">${placeName(t)}</span></button><span class="bar"><i style="width:${Math.round(Math.min(1, share) * 100)}%"></i></span><span class="n">${note}</span></li>`)
    .join('')}</ul>${rows.length > 8 ? `<p class="sub">et ${rows.length - 8} autres.</p>` : ''}`;
}
const living = (l: Lore) => l.v.tribes.filter((t) => t.population > 0);

/** Qui l'a trouvé le premier, d'après le registre. */
export function origin(l: Lore, kind: 'savoir' | 'technique' | 'batiment', id: string): string {
  const f = l.v.ledger.find((x) => x.kind === kind && x.id === id);
  if (!f) return '';
  const t = l.v.tribes[f.tribe], at = t ? (kind === 'savoir' ? `dans la tribu ${escapeHtml(t.name)}` : `à ${placeName(t)}`) : '';
  return `${f.who ? `${escapeHtml(f.who)}, ` : ''}${at}, en l’an ${year(f.tick)}`;
}

function techSheet(l: Lore, key: string): string {
  const n = nodeOf(key)!, id = key.slice(2), s = standing(l.t, key), old = key[0] === 's', d = old ? null : TECHS[id as TechId];
  const who = living(l).map((t) => ({ t, s: standing(t, key) })).filter((x) => x.s.state === 'su');
  const here = placeName(l.t);
  const state =
    s.state === 'su' ? (old ? `${here} le sait : ${Math.round(s.share * 100)} % de ses habitants.` : s.share >= 0.95 ? `À ${here}, tout le monde s’en sert.` : `À ${here}, c’est entré dans la vie à ${Math.max(5, Math.round(s.share * 100))} %.`)
    : s.state === 'cherche' ? `On y travaille en ce moment à ${here} : ${Math.round(s.share * 100)} % du chemin.`
    : s.state === 'pret' ? `${here} a tout ce qu’il faut pour s’y mettre.`
    : s.missing.length ? `À ${here}, il manque : ${s.missing.map(escapeHtml).join(', ')}.`
    : s.state === 'loin' ? `${here} en est encore loin.` : `${here} ne le sait pas encore.`;
  return `<p class="kicker">${d ? cap(ERAS[n.age - FIRST_ERA].century) : AGES[n.age]} · ${n.field}</p><h3>${escapeHtml(n.name)}</h3>
    ${d ? `<p>${d.why}</p>` : ''}
    <p class="state ${s.state}">${state}</p>
    ${facts([['Trouvé par', origin(l, old ? 'savoir' : 'technique', id)], ['Sur Terre', d ? d.earth : '']])}
    ${block('Ce que cela change', d ? `<ul class="plain">${effectsOf(d.gives).map((x) => `<li>${x}</li>`).join('')}</ul>`.replace('<ul class="plain"></ul>', '') : '')}
    ${block('Permet de bâtir', d ? refs(buildsOf(id as TechId).map(edificeRef)) : '')}
    ${block('Il faut d’abord', refs([...n.needs.map((k) => link(k, nodeOf(k)?.name ?? k)), ...(d?.has ?? []).map(edificeRef), ...Object.entries(d?.tries ?? {}).map(([x, q]) => loadRef(x as Stuff, q))]))}
    ${block('Ouvre la voie à', refs(leadsTo(key).map((k) => link(k.key, k.name))))}
    ${block(who.length ? `Qui le sait (${who.length})` : '', holders(who.map((x) => ({ t: x.t, share: x.s.share, note: `${Math.round(x.s.share * 100)} %` }))))}
    ${who.length ? '' : '<p class="sub">Personne ne le sait sur cette planète.</p>'}`;
}

const recipesOf = (id: EdificeId) => Object.values(RECIPES).filter((r) => r.at === id);
/** Ceci et cela, une flèche, et ce qui en sort. */
function chainLine(r: Recipe): string {
  const takes = Object.entries(r.takes) as [Load, number][], gives = Object.entries(r.gives) as [Load, number][];
  const from = takes.length ? takes.map(([s, q]) => loadRef(s, q)).join('') : `<span class="ref plain">${r.seam ? 'Le sous-sol' : r.current ? 'Le ciel et l’eau' : 'Des bras'}</span>`;
  const to = r.current ? '<span class="ref plain">Du courant</span>' : gives.map(([s, q]) => loadRef(s, q)).join('');
  return `<li>${from}${icon('arrow', 16)}${to}${r.power ? '<span class="tag">avec du courant</span>' : ''}${r.needs ? `<span class="tag">après ${bare(TECHS[r.needs].name).toLowerCase()}</span>` : ''}</li>`;
}

export const STOPS: Record<string, string> = { bras: 'manque de bras', courant: 'manque de courant', savoir: 'manque de gens instruits' };
export const stopWords = (s: string) => (s ? (STOPS[s] ?? `manque ${some(s as Load).replace(/^du /, 'de ').replace(/^de la /, 'de ').replace(/^de l’/, 'd’').replace(/^des /, 'de ')}`) : '');

function edificeSheet(l: Lore, id: EdificeId): string {
  const e = EDIFICES[id], all = l.v.monuments.filter((m) => m.works?.id === id && !m.ruin && l.v.tribes[m.tribe]?.population > 0);
  const by = new Map<number, typeof all>();
  for (const m of all) by.set(m.tribe, [...(by.get(m.tribe) ?? []), m]);
  return `<p class="kicker">${cap(ERAS[e.era - FIRST_ERA].century)} · ${e.wonder ? 'merveille' : 'bâtiment'}</p><h3>${cap(e.names[0].replace(/^(l’|la |le |les )/, ''))}</h3>
    <canvas class="pic" data-draw="${id}" width="520" height="300" role="img" aria-label="${e.names[1]}"></canvas>
    <p>${e.does}</p>
    ${facts([['Il faut connaître', techRef(e.tech)], ['Premier bâti', origin(l, 'batiment', id)], ['Pour bâtir', Object.entries(e.cost).map(([s, q]) => loadRef(s as Load, q)).join('')], ['Entretien', e.wear ? 'des machines à remplacer, un peu de pierre' : 'un peu de pierre'], ['Courant', e.power ? 'il en a besoin pour bien tourner' : ''], e.wonder ? ['Combien', 'un seul, dans le monde entier'] : ['Un pour', `${e.per.toLocaleString('fr-FR')} habitants environ`]])}
    ${block('Qui y travaille', refs((Object.entries(e.staff) as [Craft, number][]).map(([c, n]) => link(`m:${c}`, `${n} ${n > 1 ? CRAFTS[c].names[2] : CRAFTS[c].names[0]}`))))}
    ${block('Ce qu’il fait de ses journées', recipesOf(id).length ? `<ul class="chains">${recipesOf(id).map(chainLine).join('')}</ul>` : '')}
    ${block('Ce que la ville y gagne', effectsOf(e.gives).length ? `<ul class="plain">${effectsOf(e.gives).map((x) => `<li>${x}</li>`).join('')}</ul>` : '')}
    ${e.next ? block('Devient un jour', refs([edificeRef(e.next)])) : ''}
    ${block(all.length ? `Où l’on en trouve (${all.length})` : '', holders([...by].map(([k, list]) => {
      const done = list.filter((m) => m.built >= 1), run = done.reduce((s, m) => s + m.works!.run, 0) / Math.max(1, done.length), stop = done.find((m) => m.works!.stop)?.works!.stop ?? '';
      return { t: l.v.tribes[k], share: done.length ? run : 0, note: !done.length ? 'en chantier' : stop ? stopWords(stop) : `${done.length > 1 ? `${done.length}, ` : ''}${Math.round(Math.min(1, run) * 100)} %` };
    })))}
    ${all.length ? '' : '<p class="sub">Il n’y en a pas un seul sur cette planète.</p>'}`;
}

function craftSheet(l: Lore, id: Craft): string {
  const c = CRAFTS[id], where = (Object.keys(EDIFICES) as EdificeId[]).filter((e) => id in EDIFICES[e].staff);
  const who = living(l).map((t) => ({ t, n: t.modern.trades.find(([k]) => k === id)?.[1] ?? 0 })).filter((x) => x.n), top = Math.max(1, ...who.map((x) => x.n));
  const school = c.school >= 0.6 ? 'de longues études' : c.school >= 0.4 ? 'savoir lire, écrire et compter' : c.school >= 0.2 ? 'savoir lire' : 'rien, on apprend sur place';
  const pay = c.pay >= 2.2 ? 'très bien' : c.pay >= 1.5 ? 'bien' : c.pay >= 1 ? 'comme tout le monde' : 'mal';
  return `<p class="kicker">Métier</p><h3>${cap(c.names[0])}</h3><p>${cap(c.does)}.</p>
    ${facts([['Ses outils', c.tools], ['Ce qu’il faut savoir', school], ['Payé', pay], ['Danger', !c.risk ? '' : c.risk >= 0.01 ? 'on en meurt chaque année' : c.risk >= 0.004 ? 'un accident de temps en temps' : 'rare']])}
    ${block('Où il travaille', refs(id === 'batisseur' ? ['<span class="ref plain">Sur tous les chantiers</span>'] : where.map(edificeRef)))}
    ${block('Ce qui passe entre ses mains', Object.values(RECIPES).some((r) => r.craft === id) ? `<ul class="chains">${Object.values(RECIPES).filter((r) => r.craft === id).map(chainLine).join('')}</ul>` : '')}
    ${block(who.length ? 'Combien ils sont' : '', holders(who.map((x) => ({ t: x.t, share: x.n / top, note: String(x.n) }))))}
    ${who.length ? '' : '<p class="sub">Personne ne fait encore ce métier.</p>'}`;
}

/** Toute la chaîne derrière un produit, du sous-sol à la boutique, un étage par ligne. */
function upstream(s: Load): string[][] {
  const levels: Load[][] = [[s]], seen = new Set<Load>([s]);
  for (let k = 0; k < 5; k++) {
    const under = [...new Set(levels[k].flatMap((x) => { const r = Object.values(RECIPES).find((o) => x in o.gives); return r ? (Object.keys(r.takes) as Load[]) : []; }))].filter((x) => !seen.has(x));
    if (!under.length) break;
    under.forEach((x) => seen.add(x));
    levels.push(under);
  }
  return levels.reverse().map((row) => row.map((x) => loadRef(x)));
}
function stuffSheet(l: Lore, id: Stuff): string {
  const f = STUFF[id], makes = Object.values(RECIPES).filter((r) => id in r.gives), uses = Object.values(RECIPES).filter((r) => id in r.takes), builds = (Object.keys(EDIFICES) as EdificeId[]).filter((e) => id in EDIFICES[e].cost);
  const who = living(l).map((t) => ({ t, have: t.modern.stock[id] ?? 0, want: t.modern.want[id] ?? 0 })).filter((x) => x.have >= 1 || x.want >= 1);
  const levels = upstream(id);
  return `<p class="kicker">Matière · ${num(f.price)} d’argent la charge</p><h3>${loadName(id)}</h3>
    <p>${SEAMS.includes(id as Seam) ? 'Il dort sous la terre, à certains endroits seulement. Qui en a peut vivre de ses mines, qui n’en a pas doit l’acheter.' : f.each ? 'Les gens s’en servent tous les jours, dès qu’ils en trouvent.' : 'Cela sert surtout à fabriquer autre chose.'}${f.heavy ? ' Trop lourd pour voyager loin sans rails ni navires.' : ''}</p>
    ${levels.length > 1 ? block('La chaîne', `<div class="chain">${levels.map((row) => `<div>${row.join('')}</div>`).join(icon('arrow-down', 16))}</div>`) : ''}
    ${block('D’où il vient', makes.length ? `<ul class="chains">${makes.map((r) => `${chainLine(r).replace('</li>', `<span class="tag">${bare(EDIFICES[r.at].names[0]).toLowerCase()}</span></li>`)}`).join('')}</ul>` : '<p class="sub">De la laine des troupeaux et du coton des champs.</p>')}
    ${block('À quoi il sert', uses.length || builds.length ? `${uses.length ? `<ul class="chains">${uses.map(chainLine).join('')}</ul>` : ''}${builds.length ? `<p class="sub">Et pour bâtir :</p>${refs(builds.map(edificeRef))}` : ''}` : '')}
    ${block(who.length ? 'Qui en a' : '', holders(who.map((x) => ({ t: x.t, share: x.want ? x.have / x.want : 1, note: num(x.have) }))))}`;
}

/** La fiche demandée : « t: » technique, « s: » vieux savoir, « b: » bâtiment, « m: » métier, « x: » matière. */
export function sheet(l: Lore, key: string): string {
  const id = key.slice(2);
  switch (key[0]) {
    case 'b': return edificeSheet(l, id as EdificeId);
    case 'm': return craftSheet(l, id as Craft);
    case 'x': return stuffSheet(l, id as Stuff);
    default: return nodeOf(key) ? techSheet(l, key) : '';
  }
}
export { craftRef, techRef, edificeRef, num, block, holders };
