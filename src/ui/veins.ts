import type { PeopleView, TribeView } from '../agents/people';
import { veinSign } from '../render/veins';
import { SIZE_WORDS, VEINS, capital, wordsAt } from '../veins/kinds';
import { crownWords, leftWords, noteWords, questWords } from '../veins/words';
import type { VeinView } from '../veins/view';
import { dateLabel, escapeHtml } from './chronicle';
import { icon } from './icons';

/** Les grands gisements à l'écran : la ligne des ressources d'une tribu, et la fiche d'un gisement. */
const who = (v: PeopleView) => (id: number) => (v.tribes[id] ? escapeHtml(v.tribes[id].city || `la tribu ${v.tribes[id].name}`) : 'des inconnus');
const link = (t: TribeView) => `<button class="tribe-link" data-tribe="${t.id}"><span class="mark" style="background:rgb(${t.color.join(',')})"></span>${escapeHtml(t.city || t.name)}</button>`;
/** Elle en manque, elle s'en sort, elle en a à revendre. */
const tone = (supply: number) => (supply < 0.4 ? 'bad' : supply > 0.85 ? 'good' : '');

/** D'un coup d'œil, comme en haut d'un jeu de stratégie : ce qu'elle a, ce qui lui manque. */
export function veinStrip(t: TribeView): string {
  const { rows } = t.veins;
  if (!rows.length) return '';
  return `<ul class="vein-strip" aria-label="Ses ressources">${rows.map((r) => `<li class="${tone(r.supply)}" title="${capital(VEINS[r.kind].name)} : ${Math.round(r.supply * 100)} % de ses besoins">${veinSign(r.kind, 22)}<b>${Math.round(Math.min(1, r.supply) * 100)}<i>%</i></b>${r.crown ? icon('crown', 13, 'Première du monde') : ''}</li>`).join('')}</ul>`;
}

/** Ses grands gisements, ce qui lui manque et ce qu'elle a décidé, dans l'onglet de son village. */
export function veinBlock(t: TribeView, v: PeopleView): string {
  const { rows, quest, pays, gets, shut, boycott } = t.veins, name = who(v), mine = v.lodes.veins.filter((o) => o.owner === t.id), leased = v.lodes.veins.filter((o) => o.lord === t.id && o.owner >= 0);
  if (!rows.length && !mine.length) return '';
  const years = (n: number) => `encore ${n} an${n > 1 ? 's' : ''}`;
  const line = (r: (typeof rows)[number]) => {
    const f = VEINS[r.kind], say = wordsAt(r.kind, t.modern.era), bits = [
      r.supply < 0.4 ? say.without : r.supply > 0.85 ? `elle en fait ${say.makes}` : '',
      r.dug > 0 ? 'ses mines en donnent' : '',
      r.from >= 0 ? `elle en achète à ${name(r.from)}${r.dear > 2.2 ? ', très cher' : r.dear > 1.5 ? ', assez cher' : ''}` : '',
      r.crown ? `elle porte ${crownWords(r.kind)}` : '',
    ].filter(Boolean);
    return `<li class="${tone(r.supply)}">${veinSign(r.kind, 20)}<span class="n">${capital(f.name)}</span><b>${r.months < 1 ? 'rien d’avance' : r.months >= 99 ? '8 ans et plus' : r.months >= 24 ? `${Math.floor(r.months / 12)} ans d’avance` : `${r.months} mois d’avance`}</b>${bits.length ? `<span class="note">${capital(bits.join(', '))}</span>` : ''}<span class="bar ${r.supply < 0.4 ? 'bad' : ''}"><i style="width:${Math.round(Math.min(1, r.supply) * 100)}%"></i></span></li>`;
  };
  const deals = [
    ...pays.map((d) => `Elle envoie ${VEINS[d.kind].some} en tribut à ${name(d.who)}, ${years(d.years)}`), ...gets.map((d) => `${capital(name(d.who))} lui envoie ${VEINS[d.kind].some} en tribut, ${years(d.years)}`),
    ...leased.map((o) => `${capital(name(o.owner))} creuse ${escapeHtml(o.name)} sur ses terres, et lui en laisse ${Math.round(o.share * 100)} %`), ...shut.map((id) => `Elle ne vend plus rien à ${name(id)}`), ...(boycott ? ['Ses clients se sont entendus : plus personne ne lui achète rien'] : []),
  ];
  return `<h3>Ses ressources</h3>
    ${quest ? `<p class="quest">${icon(quest.way === 'guerre' || quest.way === 'ultimatum' ? 'swords' : quest.way === 'acheter' ? 'coins' : quest.way === 'concession' ? 'handshake' : 'pickaxe', 17)}<span>${escapeHtmlSafe(questWords(quest, name))}</span></p>` : ''}
    <ul class="stock veins">${rows.map(line).join('')}</ul>
    ${mine.length ? `<h3>Ses mines</h3><ul class="vein-list">${mine.map((o) => `<li><button class="vein-link" data-vein="${o.id}">${veinSign(o.kind, 20)}<span>${escapeHtml(capital(o.name))}</span><i>${VEINS[o.kind].name}, ${leftWords(o)}</i></button></li>`).join('')}</ul>` : ''}
    ${deals.length ? `<ul class="laws">${deals.map((d) => `<li>${d}.</li>`).join('')}</ul>` : ''}`;
}
/** Les noms y sont déjà protégés ; il ne reste à protéger que le motif, écrit par la simulation. */
const escapeHtmlSafe = (s: string) => s.replace(/<(?!\/?b>)/g, '&lt;');

/** La fiche d'un gisement. */
export function renderVein(o: VeinView, v: PeopleView): string {
  const f = VEINS[o.kind], name = who(v), owner = o.owner >= 0 ? v.tribes[o.owner] : null, lord = o.lord >= 0 ? v.tribes[o.lord] : null;
  const post = !owner ? '' : o.wall > 0.7 ? 'un fort' : o.wall > 0.25 ? 'une palissade' : 'quelques tentes', wanted = o.coveted.filter((id) => id !== o.owner && v.tribes[id]?.population > 0);
  const rows: [string, string][] = [
    ['À qui', owner ? link(owner) : o.left > 0 ? 'Personne n’y creuse' : 'Plus personne'],
    ...(lord ? [['Sur les terres de', `${link(lord)} qui prend ${Math.round(o.share * 100)} % de ce qui en sort`] as [string, string]] : []),
    ...(owner ? [['Le poste', `${capital(post)}, et ${o.hands > 0.75 ? 'du monde à tous les étages' : o.hands > 0.35 ? 'assez de mineurs' : 'trop peu de mineurs'}`] as [string, string]] : []),
    ['On en fait', capital(wordsAt(o.kind, owner?.modern.era ?? Math.max(...v.tribes.map((t) => t.modern.era))).makes)],
    ...(wanted.length ? [['Qui le voudrait', wanted.map((id) => link(v.tribes[id])).join(' ')] as [string, string]] : []),
  ];
  const left = o.left / o.full;
  return `<button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2 class="vein-title">${veinSign(o.kind, 34)}<span>${escapeHtml(capital(o.name))}<i>Gisement ${f.of}, ${SIZE_WORDS[o.size]}</i></span></h2>
    ${o.fight > 0 ? `<ul class="trials"><li>${icon('swords', 18)}<span>On vient de s’y battre.</span></li></ul>` : o.glint > 0 && !owner ? `<ul class="trials"><li>${icon('pickaxe', 18)}<span>C’est la ruée : le premier arrivé le garde.</span></li></ul>` : ''}
    <p class="vein-left"><b>${capital(leftWords(o))}</b><span class="bar ${left < 0.12 ? 'bad' : ''}"><i style="width:${Math.round(left * 100)}%"></i></span></p>
    <dl class="facts">${rows.map(([k, x]) => `<dt>${k}</dt><dd>${x}</dd>`).join('')}</dl>
    ${o.past.length ? `<h3>Son histoire</h3><ul class="vein-past">${[...o.past].reverse().map((n) => `<li><i>${dateLabel(n.tick)}</i>${noteWords(n, name)}</li>`).join('')}</ul>` : ''}`;
}
