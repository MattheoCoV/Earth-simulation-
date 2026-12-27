import type { PeopleView, TribeView } from '../agents/people';
import { elide } from '../core/french';
import { AGE_COLORS, BARTER_COLOR, SELF_COLOR, SILVER_COLOR, STATUS_COLOR, STATUS_ORDER, UNKNOWN_COLOR, coinZones, crownColorOf, crowns, faithZones, mainTies, realmTitle, regions, tiePairs, type MapMode, type Status } from '../render/mapModes';
import { seenBy, type Atlas } from '../render/chart';
import { oreSign, seamsAsked } from '../render/ores';
import { GOOD_COLOR, GOOD_NAMES, imports, LANES, traded, type Ware } from '../render/trade';
import { STUFF } from '../modern/stuff';
import { MARKS } from '../society/money';
import { ORES, ORE_NAMES } from '../society/ores';
import { kindsSeen, veinSign } from '../render/veins';
import { VEINS } from '../veins/kinds';
import { escapeHtml } from './chronicle';
import { icon } from './icons';

const STATUS_NAMES: Record<Status, [string, string]> = {
  'en guerre': ['guerre', 'guerres'],
  rivale: ['rivalité', 'rivalités'],
  suzeraine: ['vassale', 'vassales'],
  vassale: ['vassale', 'vassales'],
  liguée: ['lien de ligue', 'liens de ligue'],
  alliée: ['alliance', 'alliances'],
  amicale: ['amitié', 'amitiés'],
  méfiante: ['méfiance', 'méfiances'],
  neutre: ['neutre', 'neutres'],
};
const DASH: Partial<Record<Status, string>> = { 'en guerre': '6 5', rivale: '9 3 2 3', méfiante: '1 5' };

const sw = (c: number[]) => `<span class="sw" style="background:rgb(${c.join(',')})"></span>`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sws = (g: TribeView[]) => g.slice(0, 3).map((t) => sw(t.color)).join('');
const line = (s: Status) =>
  `<svg width="26" height="8" aria-hidden="true"><line x1="2" y1="4" x2="24" y2="4" stroke="rgb(${STATUS_COLOR[s].join(',')})" stroke-width="${s !== 'amicale' && s !== 'méfiante' ? 3 : 2}" stroke-linecap="round" ${DASH[s] ? `stroke-dasharray="${DASH[s]}"` : ''}/></svg>`;

/** La clé de la carte à thème affichée : ce que veulent dire les couleurs et les traits. */
export function renderMapKey(mode: MapMode, tribes: TribeView[], focus: number, ages: string[], worldW: number, people?: PeopleView, atlases: Atlas[] = []): string {
  if (mode === 'normal') return '';
  const alive = tribes.filter((t) => t.population > 0);
  const f = focus >= 0 && tribes[focus]?.population ? tribes[focus] : null;
  const acts = f
    ? `<div class="key-acts"><button data-key="sheet">${icon('book-open', 14)}Sa fiche</button><button data-key="all">${icon('x', 14)}Toutes les tribus</button></div>`
    : `<details><summary>Voir de près</summary><div class="key-regions">${regions(tribes, worldW)
        .slice(0, 6)
        .map((g) => `<button data-key="region" data-tribe="${g[0].id}"><span>${sws(g)}</span>${escapeHtml(g[0].name)}${g.length > 1 ? `<i>et ${g.length - 1} voisine${g.length > 2 ? 's' : ''}</i>` : ''}</button>`)
        .join('')}<button data-key="planet">${icon('globe', 14)}Toute la planète</button></div></details>`;
  if (mode === 'territoires') {
    const c = f ? f.color : [241, 230, 210];
    return `<h2>${f ? `${sw(f.color)}${elide(`Terres de ${escapeHtml(f.name)}`)}` : 'Territoires'}</h2>
      <ul><li><span class="land" style="border-color:rgb(${c.join(',')});background:rgba(${c.join(',')},.35)"></span>Terres tenues${f ? `<b>${f.land}</b>` : ''}</li>
      <li><span class="land roam" style="border-color:rgb(${c.join(',')})"></span>Pays parcouru parfois</li></ul>
      ${f ? '' : '<p>Touchez des terres pour voir à qui elles sont.</p>'}${acts}`;
  }
  if (mode === 'ages') {
    const count = ages.map((a) => alive.filter((t) => t.age === a).length);
    return `<h2>Âges</h2><ul>${ages.map((a, k) => `<li class="${count[k] ? '' : 'none'}">${sw(AGE_COLORS[k])}${a}<b>${count[k] || ''}</b></li>`).join('')}</ul>${acts}`;
  }
  if (mode === 'monnaies') {
    const zones = coinZones(tribes), bare = alive.filter((t) => t.money.coin < 0), weigh = bare.filter((t) => t.money.weighed).length;
    const rows = zones.slice(0, 8).map(({ from, users }) => `<li>${sw(from.color)}${cap(MARKS[from.money.mark || users[0].money.mark].name)}, ${escapeHtml(from.city || from.name)}<b>${users.length}</b></li>`);
    rows.push(`<li class="${weigh ? '' : 'none'}">${sw(SILVER_COLOR)}Argent pesé<b>${weigh || ''}</b></li>`, `<li class="${bare.length - weigh ? '' : 'none'}">${sw(BARTER_COLOR)}Troc<b>${bare.length - weigh || ''}</b></li>`);
    return `<h2>Monnaies</h2><ul>${rows.join('')}</ul><p>${zones.length ? 'Chaque couleur va jusqu’où l’on accepte les pièces d’une cité.' : 'Aucune cité ne frappe encore de pièces.'}</p>${acts}`;
  }
  if (mode === 'religions') {
    const zones = faithZones(tribes), others = alive.length - zones.reduce((s, z) => s + z.users, 0);
    const rows = zones.slice(0, 8).map((z) => `<li>${sw(z.from.color)}${cap(elide(escapeHtml(z.name)))}<b>${z.users}</b></li>`);
    rows.push(`<li class="${others ? '' : 'none'}">${sw(BARTER_COLOR)}Les esprits de chacun<b>${others || ''}</b></li>`);
    return `<h2>Religions</h2><ul>${rows.join('')}</ul><p>${zones.length ? 'Chaque couleur est celle de la tribu où cette religion est née.' : 'Aucun esprit n’a encore de prêtres ni de temple à lui.'}</p>${acts}`;
  }
  if (mode === 'royaumes') {
    const list = crowns(tribes);
    const rows = list.slice(0, 5).flatMap(({ top, size, great }) => [
      `<li>${sw(top.color)}${escapeHtml(realmTitle(top))}<b>${size}</b></li>`,
      ...great.slice(0, 4).map((v) => `<li class="under">${sw(crownColorOf(tribes, v))}${escapeHtml(realmTitle(v))}${v.realm.vassals.length ? `<b>${v.realm.vassals.length + 1}</b>` : ''}</li>`),
      ...(great.length > 4 ? [`<li class="under none">et ${great.length > 5 ? `${great.length - 4} autres` : 'un autre'}</li>`] : []),
    ]);
    return `<h2>Royaumes</h2><ul>${rows.join('')}</ul><p>${list.length ? 'Chaque royaume a sa couleur, et ses grands vassaux des nuances. Les nombres comptent les villages.' : 'Aucun village n’obéit encore à un autre.'}</p>${acts}`;
  }
  if (mode === 'produits') {
    const arrow = (g: Ware) => `<svg width="26" height="8" aria-hidden="true"><path d="M2 4h18" stroke="rgb(${GOOD_COLOR[g].join(',')})" stroke-width="3" stroke-linecap="round"/><path d="M18 0l7 4-7 4z" fill="rgb(${GOOD_COLOR[g].join(',')})"/></svg>`;
    if (f) {
      const rows = [
        ...f.goods.made.map((m) => `<li>${arrow(m.good)}${cap(GOOD_NAMES[m.good])}, fait ici<b>${m.users || ''}</b></li>`),
        ...imports(f).map(([s, id]) => `<li>${arrow(s)}${cap(GOOD_NAMES[s])}, ${elide(`de ${escapeHtml(tribes[id].name)}`)}</li>`),
        ...f.goods.bought.map((b) => `<li>${arrow(b.good)}${cap(GOOD_NAMES[b.good])}, ${elide(`de ${escapeHtml(tribes[b.from].name)}`)}</li>`),
      ];
      return `<h2>${sw(SELF_COLOR)}Marché de ${escapeHtml(f.name)}</h2>${rows.length ? `<ul>${rows.join('')}</ul><p>Les nombres disent dans combien d’autres villages on en trouve.</p>` : '<p>Elle n’a encore rien à vendre ni à acheter.</p>'}${acts}`;
    }
    const crowded = alive.some((t) => imports(t).length > LANES);
    const rows = traded(tribes).map((g) => `<li>${arrow(g.good)}${cap(GOOD_NAMES[g.good])}<b>${g.users}</b></li>`);
    return `<h2>Produits</h2>${rows.length ? `<ul${rows.length > 9 ? ' class="two"' : ''}>${rows.join('')}</ul>` : ''}<p>${rows.length ? `Une flèche va du vendeur à l’acheteur, le nombre dit combien de villages en achètent.${crowded ? ` Entre deux villes qui s’échangent de tout, on ne voit ici que les ${LANES} marchandises les plus chères.` : ''}` : 'Aucun marché ne se passe encore de belles choses. Près de chaque nom : ce que son pays donne.'}</p>${acts}`;
  }
  if (mode === 'connu') {
    const seen = seenBy(atlases, focus), own = !!f && atlases.some((a) => a.tribe === focus), part = seen ? Math.max(1, Math.round((100 * seen.reduce((s, v) => s + (v ? 1 : 0), 0)) / seen.length)) : 0;
    const out = (people?.voyages ?? []).filter((v) => !own || v.tribe === focus), lands = (people?.lands ?? []).filter((l) => !own || l.by === focus);
    const rows = [
      ...out.map((v) => `<li>${sw(tribes[v.tribe].color)}${escapeHtml(v.name)}, ${v.state === 'escale' ? 'à terre' : v.back ? 'sur le retour' : 'en mer'}<b>${v.crew}</b></li>`),
      ...lands.slice(0, 6).map((l) => `<li>${sw(tribes[l.by].color)}${cap(elide(escapeHtml(l.name.replace(/^la /, ''))))}<b>an ${Math.floor(l.at / 8640) + 1}</b></li>`),
    ];
    return `<h2>${own ? `${sw(f.color)}Le monde vu de ${escapeHtml(f.city || f.name)}` : 'Monde connu'}</h2>${rows.length ? `<ul>${rows.join('')}</ul>` : ''}<p>${seen ? `${part} % de la planète ${part > 1 ? 'sont dessinés' : 'est dessiné'}. ${f && !own ? 'Cette tribu n’a pas de carte à elle.' : 'Le reste, personne ne l’a vu et raconté.'}` : 'Personne n’a encore dessiné la mer.'}</p>${acts}`;
  }
  if (mode === 'ressources') {
    const rows = ORES.map((o) => {
      const n = f ? Math.floor(f.stock.ores[o]) : alive.filter((t) => t.stock.lodes.includes(o)).length;
      return `<li class="${n ? '' : 'none'}">${oreSign(o)}${cap(ORE_NAMES[o])}<b>${n || ''}</b></li>`;
    });
    for (const s of seamsAsked(alive)) {
      const n = f ? Math.floor(f.modern.stock[s] ?? 0) : alive.filter((t) => (t.modern.made[s] ?? 0) > 0).length;
      rows.push(`<li class="${n ? '' : 'none'}">${oreSign(s)}${cap(STUFF[s].the.replace(/^(le |la |l’)/, ''))}<b>${n || ''}</b></li>`);
    }
    const kinds = people ? kindsSeen(people) : [];
    if (kinds.length && people) {
      const all = people.lodes.veins, big = kinds.map((k) => {
        const list = all.filter((o) => o.kind === k && (!f || o.owner === f.id)), row = f?.veins.rows.find((r) => r.kind === k), free = list.filter((o) => o.owner < 0 && o.left > 0).length;
        const state = f ? (row ? `${Math.round(Math.min(1, row.supply) * 100)} %` : '') : `${list.filter((o) => o.owner >= 0).length || ''}${free ? `<i>${free} libre${free > 1 ? 's' : ''}</i>` : ''}`;
        return `<li class="${row && row.supply < 0.4 ? 'lack' : state ? '' : 'none'}">${veinSign(k, 18)}${cap(VEINS[k].name)}<b>${state}</b></li>`;
      });
      return `<h2>${f ? `${sw(SELF_COLOR)}Ressources de ${escapeHtml(f.city || f.name)}` : 'Grands gisements'}</h2><ul class="veins">${big.join('')}</ul><p>${f ? 'La part de ses besoins qu’elle arrive à couvrir. En rouge, ce qui lui manque.' : 'Touchez un signe : son anneau dit à qui il est, et ce qu’il en reste. Les petits points sont les mines de tous les jours.'}</p>${acts}`;
    }
    const note = f ? 'Les nombres disent ce qu’elle garde en réserve.' : 'Les nombres disent combien de tribus en ont près de chez elles, ou en extraient. Le fer se montre de plus près.';
    return `<h2>${f ? `${sw(SELF_COLOR)}Mines de ${escapeHtml(f.name)}` : 'Ressources'}</h2><ul>${rows.join('')}</ul><p>${note}</p>${acts}`;
  }
  if (f) {
    const n = (s: Status) => f.ties.filter((t) => t.status === s).length;
    const unknown = alive.length - 1 - f.ties.length;
    const rows = STATUS_ORDER.filter((s) => n(s)).map((s) => `<li>${sw(STATUS_COLOR[s])}${s.charAt(0).toUpperCase() + s.slice(1)}<b>${n(s)}</b></li>`);
    if (unknown > 0) rows.push(`<li>${sw(UNKNOWN_COLOR)}Jamais rencontrée<b>${unknown}</b></li>`);
    return `<h2>${sw(SELF_COLOR)}Vu par ${escapeHtml(f.name)}</h2><ul>${rows.join('')}</ul>${acts}`;
  }
  const pairs = tiePairs(tribes, true);
  const rows = STATUS_ORDER.filter((s) => s !== 'neutre' && s !== 'suzeraine').map((s) => {
    // Une vassale et sa suzeraine : un seul lien, quel que soit le côté d'où on le regarde.
    const n = pairs.filter((p) => p.status === s || (s === 'vassale' && p.status === 'suzeraine')).length;
    // Avant les premières cités, il n'y a ni vassales ni ligues : on n'en parle pas encore.
    if (!n && (s === 'vassale' || s === 'liguée')) return '';
    return `<li class="${n ? '' : 'none'}">${line(s === 'vassale' ? 'suzeraine' : s)}${STATUS_NAMES[s][n > 1 ? 1 : 0].replace(/^./, (c) => c.toUpperCase())}<b>${n}</b></li>`;
  });
  const some = mainTies(pairs, tribes).length < pairs.length;
  return `<h2>Diplomatie</h2><ul>${rows.join('')}</ul><p>${some ? 'La carte ne trace que les guerres et les liens des plus grandes. Touchez une tribu pour voir tous les siens.' : 'Touchez une tribu pour voir le monde à travers elle.'}</p>${acts}`;
}
