import type { PeopleView, TribeView } from '../agents/people';
import { CRAFTS } from '../modern/crafts';
import { EDIFICES } from '../modern/edifices';
import type { EdificeId } from '../modern/ids';
import { LINES } from '../modern/lines';
import { PROGRAMS } from '../modern/programs';
import { REGIMES } from '../modern/regimes';
import { CALLINGS } from '../modern/renown';
import { TECHS } from '../modern/techs';
import { inTown, quartersOf, sideOf } from '../render/quarters';
import { stopWords } from './lore/sheets';
import { escapeHtml } from './chronicle';
import { listFr } from '../core/french';

/** Ce que la fiche d'une tribu dit des temps modernes : l'essentiel, le reste est dans le panneau « Savoirs ». */
export function modernRows(t: TribeView, v: PeopleView, worldW: number): [string, string][] {
  const m = t.modern, rows: [string, string][] = [];
  if (!m.open) return rows;
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1), name = (k: number) => escapeHtml(v.tribes[k]?.city || v.tribes[k]?.name || '');
  if (m.regime) rows.push(['Son régime', `${cap(REGIMES[m.regime][0])}. ${REGIMES[m.regime][1]}`]);
  if (m.program) rows.push([m.elected ? 'Ses élus' : 'Le plan', `${m.elected ? 'On les a choisis pour' : 'Celui qui commande veut'} ${PROGRAMS[m.program].name}. ${PROGRAMS[m.program].what}`]);
  if (m.ill) rows.push(['Le virus', t.plague.shut ? 'Il est là. Chacun reste chez soi, et l’on applaudit aux fenêtres' : 'Il est là, et l’on continue comme si de rien n’était']);
  if (m.study) rows.push(['Ses savants cherchent', `${cap(TECHS[m.study].name)}, à ${Math.round(m.progress * 100)} % du chemin`]);
  if (m.away) rows.push(['Ses étudiants', `${m.away} jeunes gens apprennent chez les autres, à ${name(m.host)}`]);
  else if (m.tutor) rows.push(['Ses conseillers', 'Ceux qui ont étudié au loin sont rentrés, et des ingénieurs étrangers montent les machines : on rattrape vite']);
  if (m.grip >= 0) rows.push(['Un traité forcé', `Son port est ouvert aux marchands de ${name(m.grip)}, qui tient ses douanes. L’argent part, et la colère monte`]);
  const under = v.tribes.filter((o) => o.population > 0 && o.modern.grip === t.id);
  if (under.length) rows.push(['Ses concessions', `Elle tient les douanes de ${listFr(under.map((o) => name(o.id)))}`]);
  if (m.lack.length) rows.push(['Ses ateliers attendent', cap(listFr(m.lack.map((s) => stopWords(s).replace('manque ', '')))) + ', et l’on arrête des machines']);
  if (m.slump) rows.push(['La crise', 'Les commandes s’arrêtent, et les ateliers renvoient leur monde']);
  if (m.calling && m.renown >= 0.25) rows.push(['On la connaît pour', `${cap(CALLINGS[m.calling].city)}${m.renown < 0.5 ? ', disent déjà quelques marchands' : ''}. ${CALLINGS[m.calling].what}`]);
  const count = (Object.entries(m.has) as [EdificeId, number][]).sort((a, b) => b[1] - a[1] || EDIFICES[b[0]].era - EDIFICES[a[0]].era);
  if (count.length) rows.push(['Ses grands bâtiments', cap(listFr([...count.slice(0, 7).map(([id, n]) => (n > 1 ? `${n} ${EDIFICES[id].names[2]}` : EDIFICES[id].names[1])), ...(count.length > 7 ? [`${count.length - 7} autres sortes`] : [])]))]);
  const up = (v.moon?.bases ?? []).filter((b) => b.tribe === t.id && b.closed < 0);
  if (up.length) rows.push(['Sur la Lune', up.map((b) => `<button class="vein-link" data-moon="${b.id}"><span>« ${escapeHtml(b.name)} »</span><i>${b.crew.length} personne${b.crew.length > 1 ? 's' : ''}</i></button>`).join('')]);
  const quarters = quartersOf(t, v.monuments, worldW);
  // Ceux qui furent un petit peuple, et que ses rues ont rejoints (voir modern/boroughs.ts).
  const once = t.farms.filter((f) => f.was !== undefined && inTown(t, f, worldW)).map((f) => `<li>${escapeHtml(f.name)}, ${sideOf(f, t, worldW)} <span class="sub">(${f.people > 1 ? `${f.people} habitants, ` : ''}autrefois un peuple à part)</span></li>`);
  if (quarters.length || once.length)
    rows.push(['Ses quartiers', `<ul class="laws">${once.join('')}${quarters.slice(0, 6).map((q) => `<li>${escapeHtml(q.name)}, ${sideOf(q, t, worldW)} <span class="sub">(${q.empty ? 'il n’y reste que des murs' : `${listFr(q.has.slice(0, 3).map(([id, n]) => (n > 1 ? `${n} ${EDIFICES[id].names[2]}` : EDIFICES[id].names[1])))}${q.men ? `, ${q.men} ouvriers` : ''}`})</span></li>`).join('')}</ul>`]);
  if (m.staff) rows.push(['Ses ouvriers', `${m.staff} personnes ont une place${m.trades.length ? ` : ${listFr(m.trades.slice(0, 5).map(([c, n]) => `${n} ${n > 1 ? CRAFTS[c].names[2] : CRAFTS[c].names[0]}`))}${m.trades.length > 5 ? '…' : ''}` : ''}`]);
  if (m.minors > 0.04) rows.push(['Ses enfants', `${Math.round(100 * m.minors)} sur 100 travaillent déjà, à la filature, à la mine ou à l’usine. Aucune loi ne le défend encore`]);
  const out = m.hands >= 60 && m.known.usine ? Math.round((100 * Math.max(0, m.hands - m.staff)) / m.hands) : 0;
  if (out >= 3) rows.push(['Sans travail', `${out} personnes sur 100 cherchent une place${out > 45 ? ', et vivent de journées sur les chantiers' : out > 25 ? ' : on fait la queue devant les grilles le matin' : ''}`]);
  if (m.load > 1 || m.power > 1) rows.push(['Son courant', m.power >= m.load * 0.98 ? 'Il y en a pour tout le monde' : m.power < m.load * 0.4 ? 'Des coupures tous les soirs : on ressort les bougies' : 'Il en manque un peu, aux heures où tout le monde rentre']);
  if (m.smog > 0.12) rows.push(['Son air', m.smog > 0.55 ? 'Jaune, épais, et il fait tousser les enfants' : m.smog > 0.3 ? 'On ne voit plus les étoiles, et le linge sèche gris' : 'Il sent un peu le charbon']);
  const homes: [number, string, string][] = [[m.fronts, 'maison à façade', 'maisons à façade'], [m.rows, 'maison en rangée', 'maisons en rangée'], [m.flats, 'immeuble sur rue', 'immeubles sur rue'], [m.towers, 'grande barre', 'grandes barres'], [m.glass, 'tour de verre', 'tours de verre'], [m.gardens, 'maison-jardin', 'maisons-jardins']];
  if (homes.some(([n]) => n)) rows.push(['Ses immeubles', listFr(homes.filter(([n]) => n).map(([n, one, many]) => `${n} ${n > 1 ? many : one}`))]);
  if (m.families.length) rows.push(['Ses familles', `${listFr(m.families.slice(0, 5).map(([n, k]) => `${escapeHtml(n)} (${k})`))} sont les noms les plus portés. Ils viennent ${m.mothers ? 'de la mère' : 'du père'}`]);
  if (m.guests >= 5) rows.push(['Ses visiteurs', `Chaque mois, ${m.guests} personnes viennent de loin voir ses vieilles pierres, et y laissent de l’argent`]);
  const lines = v.lines.filter((l) => (l.a === t.id || l.b === t.id) && l.built >= 1);
  if (lines.length) rows.push(['Ses lignes', `<ul class="laws">${lines.map((l) => `<li>${cap(LINES[l.kind].name)} vers ${l.a === l.b ? `ses quais de ${escapeHtml(t.sea.out?.name ?? '')}` : name(l.a === t.id ? l.b : l.a)}${l.cut ? ' <span class="sub">(coupée)</span>' : ''}</li>`).join('')}</ul>`]);
  return rows;
}
