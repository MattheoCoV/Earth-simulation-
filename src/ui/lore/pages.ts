import type { TribeView } from '../../agents/people';
import { AGES } from '../../mind/inventions';
import { CRAFTS } from '../../modern/crafts';
import { EDIFICES } from '../../modern/edifices';
import { ERAS } from '../../modern/eras';
import { CRAFT_IDS, EDIFICE_IDS, STUFF_IDS, type Craft, type EdificeId, type Stuff } from '../../modern/ids';
import { FEATS } from '../../modern/feats';
import { LINES } from '../../modern/lines';
import { PROGRAM_IDS, PROGRAMS } from '../../modern/programs';
import { REGIMES } from '../../modern/regimes';
import { RIGHTS, RIGHT_IDS } from '../../modern/rights';
import { STUFF } from '../../modern/stuff';
import { escapeHtml } from '../chronicle';
import { icon } from '../icons';
import { manner, TRAITS, traitsOf } from './identity';
import { FIELDS, FIRST_ERA, RANKS, bare, cap, effectsOf, knowing, laneOf, nodeOf, standing, treeOf, type TreeNode } from './model';
import { block, link, loadName, loadRef, num, origin, placeName, stopWords, year, type Lore } from './sheets';

// --- L'arbre ---

/** Taille d'une case de l'arbre, en pixels : plus serrée sur un téléphone. */
export const GRID = { wide: { w: 158, h: 42, gx: 26, gy: 8 }, small: { w: 128, h: 40, gx: 18, gy: 7 } };
const TOP = 34, LANE = 20;

const place = (n: TreeNode, g: (typeof GRID)['wide']) => ({ x: 14 + n.col * (g.w + g.gx), y: TOP + laneOf(n.field) * (RANKS * (g.h + g.gy) + LANE) + LANE + n.row * (g.h + g.gy) });

export function treePage(l: Lore, open: string, small: boolean): string {
  const { nodes, ages, cols } = treeOf(), g = small ? GRID.small : GRID.wide, W = 28 + cols * (g.w + g.gx), H = TOP + FIELDS.length * (RANKS * (g.h + g.gy) + LANE) + 12;
  const others = l.v.tribes.filter((t) => t.id !== l.t.id && t.population > 0 && t.modern.open);
  const near = open ? new Set([...(nodeOf(open)?.needs ?? []), ...nodes.filter((n) => n.needs.includes(open)).map((n) => n.key), open]) : null;
  let wires = '', lit = '';
  for (const n of nodes)
    for (const q of n.needs) {
      const a = nodeOf(q);
      if (!a) continue;
      const A = place(a, g), B = place(n, g), x0 = A.x + g.w, y0 = A.y + g.h / 2, y1 = B.y + g.h / 2, bend = Math.min(60, (B.x - x0) / 2);
      const d = `<path d="M${x0} ${y0}C${x0 + bend} ${y0} ${B.x - bend} ${y1} ${B.x} ${y1}"`;
      if (open && (q === open || n.key === open)) lit += `${d} class="on"/>`;
      else wires += `${d}/>`;
    }
  const cards = nodes
    .map((n) => {
      const s = standing(l.t, n.key), p = place(n, g), have = others.filter((t) => standing(t, n.key).state === 'su').slice(0, 4);
      const bar = s.state === 'su' || s.state === 'cherche' ? `<i style="width:${Math.round(Math.max(0.04, Math.min(1, s.share)) * 100)}%"></i>` : '';
      return `<button class="node ${s.state}${near?.has(n.key) ? ' near' : ''}${open === n.key ? ' open' : ''}" data-open="${n.key}" style="left:${p.x}px;top:${p.y}px;width:${g.w}px;height:${g.h}px"><span>${escapeHtml(n.name)}</span>${have.length ? `<em>${have.map((t) => `<u style="background:rgb(${t.color.join(',')})"></u>`).join('')}</em>` : ''}${bar}</button>`;
    })
    .join('');
  const heads = ages.map((a, k) => `<b style="left:${8 + a.from * (g.w + g.gx)}px;width:${a.cols * (g.w + g.gx) - 6}px" class="${k === l.t.ageRank ? 'now' : ''}"><span>${AGES[k]}${k >= FIRST_ERA ? `, ${ERAS[k - FIRST_ERA].century}` : ''}</span></b>`).join('');
  const lanes = FIELDS.map((f, k) => `<div class="lane" style="top:${TOP + k * (RANKS * (g.h + g.gy) + LANE)}px;width:${W}px"><span>${cap(f)}</span></div>`).join('');
  return `<div class="tree${open ? ' focus' : ''}" data-keep="tree" style="--tw:${W}px"><div class="field" style="width:${W}px;height:${H}px"><div class="ages" style="width:${W}px">${heads}</div>${lanes}<svg width="${W}" height="${H}" aria-hidden="true">${wires}${lit}</svg>${cards}</div></div>`;
}
/** Où regarder en ouvrant l'arbre : l'âge où elle vit. */
export function treeHome(t: TribeView, small: boolean, width: number): number {
  const g = small ? GRID.small : GRID.wide, a = treeOf().ages[Math.min(treeOf().ages.length - 1, t.ageRank)];
  return Math.max(0, a.from * (g.w + g.gx) - width * 0.12);
}
export const legend = `<p class="key"><span class="su">connu</span><span class="cherche">on y travaille</span><span class="pret">à portée</span><span class="manque">il manque quelque chose</span><span class="dots"><u></u><u></u>les autres peuples qui le savent</span></p>`;

// --- L'encyclopédie ---

export type Shelf = 'batiments' | 'metiers' | 'matieres' | 'pouvoir';
export const SHELVES: [Shelf, string][] = [['batiments', 'Bâtiments'], ['metiers', 'Métiers'], ['matieres', 'Matières'], ['pouvoir', 'Pouvoir']];

export function shelfPage(l: Lore, shelf: Shelf, open: string): string {
  const on = (key: string) => (key === open ? ' aria-current="true"' : '');
  if (shelf === 'batiments')
    return ERAS.map((era, k) => {
      const list = EDIFICE_IDS.filter((e) => EDIFICES[e].era === k + FIRST_ERA);
      return list.length
        ? `<h4>${era.name} <small>${era.century}</small></h4><div class="shelf">${list
            .map((e) => {
              const n = l.t.modern.has[e] ?? 0, all = l.v.monuments.filter((m) => m.works?.id === e && !m.ruin && m.built >= 1).length;
              return `<button class="book${all ? '' : ' none'}" data-open="b:${e}"${on(`b:${e}`)}><canvas data-draw="${e}" width="240" height="150" aria-hidden="true"></canvas><b>${cap(EDIFICES[e].names[0].replace(/^(l’|la |le |les )/, ''))}</b><span>${n ? `${n} ici` : ''}${n && all > n ? ', ' : ''}${all > n ? `${all - n} ailleurs` : ''}${all ? '' : 'pas encore bâti'}</span></button>`;
            })
            .join('')}</div>`
        : '';
    }).join('');
  if (shelf === 'metiers') {
    const n = (c: Craft) => l.t.modern.trades.find(([k]) => k === c)?.[1] ?? 0, all = (c: Craft) => l.v.tribes.reduce((s, t) => s + (t.population > 0 ? (t.modern.trades.find(([k]) => k === c)?.[1] ?? 0) : 0), 0);
    return `<ul class="rows">${CRAFT_IDS.map((c) => ({ c, here: n(c), all: all(c) }))
      .sort((a, b) => b.all - a.all)
      .map(({ c, here, all }) => `<li><button data-open="m:${c}"${on(`m:${c}`)} class="${all ? '' : 'none'}"><b>${cap(CRAFTS[c].names[2])}</b><span>${cap(CRAFTS[c].does)}</span><em>${all ? `${here} ici, ${all} en tout` : 'personne'}</em></button></li>`)
      .join('')}</ul>`;
  }
  if (shelf === 'pouvoir') {
    // Qui commande, et pour quoi faire : chaque ligne mène à une ville qui vit ainsi.
    const row = (name: string, what: string, under: TribeView[]) => `<li><button${under.length ? ` data-tribe="${under[0].id}"` : ''} class="${under.length ? '' : 'none'}"><b>${cap(name)}</b><span>${what}</span><em>${under.length ? under.slice(0, 3).map(placeName).join(', ') + (under.length > 3 ? ` et ${under.length - 3} autres` : '') : 'personne'}</em></button></li>`;
    const living = l.v.tribes.filter((t) => t.population > 0 && t.modern.open);
    return `<h4>Les régimes <small>on ne les choisit pas dans une liste : ils viennent de qui décide, et de ce que les gens ont lu</small></h4>
      <ul class="rows">${(Object.keys(REGIMES) as (keyof typeof REGIMES)[]).map((r) => row(REGIMES[r][0], REGIMES[r][1], living.filter((t) => t.modern.regime === r))).join('')}</ul>
      <h4>Les programmes <small>ce que l’on fait de l’argent de tous, pour cinq ans là où l’on vote</small></h4>
      <ul class="rows">${PROGRAM_IDS.map((k) => row(PROGRAMS[k].name, `${PROGRAMS[k].what} ${effectsOf(PROGRAMS[k].gives).join(', ')}.`, living.filter((t) => t.modern.program === k))).join('')}</ul>
      <h4>Les lois <small>chacune naît d’un tort que l’on a trop vu, et change la vie de quelqu’un</small></h4>
      <ul class="rows">${RIGHT_IDS.map((k) => row(RIGHTS[k].short, `${RIGHTS[k].does} ${effectsOf(RIGHTS[k].gives).join(', ')}.`, living.filter((t) => t.polity.laws.some((w) => w.kind === k)))).join('')}</ul>`;
  }
  return `<ul class="rows">${STUFF_IDS.map((s) => {
    const all = l.v.tribes.reduce((n, t) => n + (t.population > 0 ? (t.modern.stock[s] ?? 0) : 0), 0);
    return `<li><button data-open="x:${s}"${on(`x:${s}`)} class="${all >= 1 ? '' : 'none'}"><b>${loadName(s)}</b><span>${STUFF[s].each ? 'On s’en sert à la maison' : 'Sert à fabriquer autre chose'}</span><em>${all >= 1 ? `${num(all)} en réserve sur la planète` : 'on n’en fait pas encore'}</em></button></li>`;
  }).join('')}</ul>`;
}

// --- L'économie d'une ville ---

const share = (n: number) => `${Math.round(Math.max(0, Math.min(1, n)) * 100)}%`;
/** La même chose dans une phrase : une espace avant le signe. */
const percent = (n: number) => share(n).replace('%', '\u00a0%');
const tile = (value: string, label: string, note = '') => `<li><b>${value}</b><span>${label}</span>${note ? `<small>${note}</small>` : ''}</li>`;

export function economyPage(l: Lore): string {
  const { t, v } = l, m = t.modern;
  if (!t.population) return '<p class="sub">Il n’y a plus personne ici.</p>';
  if (!m.open)
    return `<p class="sub">${placeName(t)} vit encore de ses champs, de ses bêtes et de ses artisans : ses réserves sont dans sa fiche. Les manufactures, les mines et les machines viendront après la Renaissance, quand quelqu’un osera vérifier ce que disent les anciens livres.</p>
      <ul class="tiles">${tile(t.population.toLocaleString('fr-FR'), 'habitants')}${tile(num(t.money.silver), 'd’argent')}${tile(num(t.grain), 'mesures de grain')}</ul>${t.jobs ? `<h4>Ses métiers</h4><p>${escapeHtml(t.jobs)}</p>` : ''}`;
  const mine = v.monuments.filter((b) => b.works && b.tribe === t.id && !b.ruin), done = mine.filter((b) => b.built >= 1), yards = mine.filter((b) => b.built < 1);
  const stops = done.filter((b) => b.works!.stop);
  const why = m.lack.map((s) => {
    const n = stops.filter((b) => b.works!.stop === s).length, made = m.made[s] ?? 0, src = m.from[s as Stuff];
    return `<li>${icon('triangle-alert', 17)}<span><b>${cap(stopWords(s))}</b> ${n ? `${n} ${n > 1 ? 'ateliers attendent' : 'atelier attend'}. ` : 'Un chantier attend. '}${made ? 'On en fait, mais pas assez' : src !== undefined && v.tribes[src] ? `On l’achète à ${placeName(v.tribes[src])}, et il n’en vient pas assez` : 'Personne n’en fait ici'}.</span></li>`;
  });
  const goods = STUFF_IDS.map((s) => ({ s, have: m.stock[s] ?? 0, want: m.want[s] ?? 0, made: m.made[s] ?? 0, used: m.used[s] ?? 0 })).filter((g) => g.have >= 0.5 || g.want >= 0.5 || g.made >= 0.5);
  const kinds = new Map<EdificeId, typeof done>();
  for (const b of done) kinds.set(b.works!.id, [...(kinds.get(b.works!.id) ?? []), b]);
  const lines = v.lines.filter((x) => (x.a === t.id || x.b === t.id) && x.built > 0);
  const top = Math.max(1, ...m.trades.map(([, n]) => n));
  return `<ul class="tiles">
      ${tile(m.staff.toLocaleString('fr-FR'), 'personnes ont une place', `sur ${m.places.toLocaleString('fr-FR')} offertes`)}
      ${tile(num(t.money.silver), 'd’argent en caisse', m.slump ? 'en pleine crise' : '')}
      ${tile(percent(m.level / 1.5), 'de confort', m.level > 1 ? 'on vit bien' : m.level > 0.4 ? 'on vit mieux qu’avant' : 'on vit de peu')}
      ${m.load > 0 || m.power > 0 ? tile(percent(m.load ? m.power / m.load : 1), 'du courant voulu', `${num(m.power)} fait, ${num(m.load)} demandé`) : ''}
      ${m.guests >= 5 ? tile(m.guests.toLocaleString('fr-FR'), 'visiteurs par mois', 'ils viennent pour les vieilles pierres') : ''}
      ${tile(percent(m.smog), 'de fumée dans l’air', m.smog > 0.5 ? 'on tousse' : m.smog > 0.2 ? 'cela pique les yeux' : 'on respire')}
    </ul>
    ${why.length ? `<h4>Ce qui bloque en ce moment</h4><ul class="alerts">${why.join('')}</ul>` : '<p class="ok">Aucun atelier n’attend rien.</p>'}
    <div class="two"><section>
    <h4>Les matières <small>en réserve, faites et usées en un mois</small></h4>
    <ul class="goods">${goods.map((g) => {
      const src = m.from[g.s], bad = g.want > 1 && g.have < 0.25 * g.want;
      return `<li>${loadRef(g.s)}<span class="bar ${bad ? 'bad' : ''}" title="${num(g.have)} en réserve pour ${num(g.want)} souhaités"><i style="width:${share(g.want ? g.have / (1.25 * g.want) : 1)}"></i></span><span class="n">${num(g.have)}</span><span class="flow">${g.made ? `<b class="up">+${num(g.made)}</b>` : ''}${g.used ? `<b class="down">−${num(g.used)}</b>` : ''}${src !== undefined && v.tribes[src] && !g.made ? `<button class="ref" data-tribe="${src}">de ${placeName(v.tribes[src])}</button>` : ''}</span></li>`;
    }).join('')}</ul></section>
    <section><h4>Ses bâtiments <small>${done.length} debout${yards.length ? `, ${yards.length} en chantier` : ''}</small></h4>
    <ul class="goods works">${[...kinds].sort((a, b) => b[1].length - a[1].length).map(([id, list]) => {
      const run = list.reduce((s, b) => s + b.works!.run, 0) / list.length, stop = list.find((b) => b.works!.stop)?.works!.stop ?? '', men = list.reduce((s, b) => s + b.works!.men.reduce((x, y) => x + y, 0), 0);
      return `<li>${link(`b:${id}`, `${cap(bare(EDIFICES[id].names[0]))}${list.length > 1 ? ` × ${list.length}` : ''}`)}<span class="bar ${stop ? 'bad' : ''}"><i style="width:${share(run)}"></i></span><span class="n">${men}</span><span class="flow">${stop ? stopWords(stop) : run < 0.1 ? 'rien à faire ce mois-ci' : ''}</span></li>`;
    }).join('')}${yards.map((b) => `<li>${link(`b:${b.works!.id}`, cap(bare(EDIFICES[b.works!.id].names[0])))}<span class="bar site"><i style="width:${share(b.built)}"></i></span><span class="n">${percent(b.built)}</span><span class="flow">chantier${b.works!.stop ? `, ${stopWords(b.works!.stop)}` : ''}</span></li>`).join('')}</ul></section></div>
    ${m.trades.length ? `<h4>Les métiers</h4><ul class="goods trades">${m.trades.map(([c, n]) => `<li>${link(`m:${c}`, cap(CRAFTS[c].names[2]))}<span class="bar"><i style="width:${share(n / top)}"></i></span><span class="n">${n}</span></li>`).join('')}</ul>` : ''}
    ${lines.length ? `<h4>Ce qui la relie aux autres</h4><ul class="plain">${lines.map((x) => `<li>${cap(LINES[x.kind].name)} vers <button class="ref" data-tribe="${x.a === t.id ? x.b : x.a}">${placeName(v.tribes[x.a === t.id ? x.b : x.a])}</button>${x.cut ? ', coupée par la guerre' : x.built < 1 ? `, posée à ${percent(x.built)}` : ''}</li>`).join('')}</ul>` : ''}`;
}

// --- Les peuples côte à côte ---

export type Column = 'pop' | 'age' | 'savoirs' | 'premieres' | 'terres' | 'argent' | 'places' | 'confort' | 'armes';
const COLUMNS: { id: Column; label: string; of: (l: Lore, t: TribeView) => number; show?: (l: Lore, t: TribeView, n: number) => string }[] = [
  { id: 'pop', label: 'Habitants', of: (_, t) => t.population },
  { id: 'age', label: 'Âge', of: (_, t) => t.ageRank, show: (_, t) => t.age },
  { id: 'savoirs', label: 'Savoirs', of: (_, t) => knowing(t) },
  { id: 'premieres', label: 'Premières', of: (l, t) => l.v.ledger.filter((f) => f.tribe === t.id).length },
  { id: 'terres', label: 'Terres', of: (_, t) => t.land },
  { id: 'argent', label: 'Argent', of: (_, t) => t.money.silver },
  { id: 'places', label: 'Employés', of: (_, t) => t.modern.staff },
  { id: 'confort', label: 'Confort', of: (_, t) => (t.modern.open ? t.modern.level : t.goods.comfort * 0.3), show: (_l, _t, n) => percent(n / 1.5) },
  // Une foule de lances ne vaut pas dix fusils : on compare ce que pèserait la ville entière.
  { id: 'armes', label: 'Armée', of: (_, t) => (t.modern.uniform ? 0.25 * t.population * t.modern.fire : Math.min(t.arms, 0.25 * t.population)), show: (_l, t) => (t.modern.uniform ? `feu ×${t.modern.fire.toFixed(1).replace('.', ',')}` : t.arms >= 1 ? `${Math.round(t.arms)} arme${t.arms >= 1.5 ? 's' : ''}` : 'des outils') },
];
const RULES: Record<string, string> = { chef: 'un chef', conseil: 'un conseil', citoyens: 'une assemblée de citoyens' };

/** Ce qui arrive à tout le monde en même temps, depuis que la planète est une seule histoire. */
function planet({ v }: Lore): string {
  const out: string[] = [], deg = (n: number) => `+${n.toFixed(1).replace('.', ',')}\u00a0°C`;
  if (v.warmth >= 0.1) out.push(tile(deg(v.warmth), 'depuis les premières cheminées', v.warmth > 1.5 ? 'les étés tuent, la mer monte' : v.warmth > 0.8 ? 'plus un hiver comme avant' : 'personne ne le remarque encore'));
  if (v.virus) out.push(tile(v.virus.dead.toLocaleString('fr-FR'), `morts de ${escapeHtml(v.virus.name)}`, v.virus.cure ? 'on a un vaccin' : 'on cherche un vaccin'));
  if (v.nations >= 0) out.push(tile(`An ${year(v.nations)}`, 'Conseil des nations', 'on se parle avant de se battre'));
  if (v.accord >= 0) out.push(tile(`An ${year(v.accord)}`, 'promesse pour le ciel', 'des filtres et des arbres'));
  return out.length ? `<ul class="tiles">${out.join('')}</ul>` : '';
}

export function peoplesPage(l: Lore, sort: Column): string {
  const by = COLUMNS.find((c) => c.id === sort)!, list = l.v.tribes.filter((t) => t.population > 0).sort((a, b) => by.of(l, b) - by.of(l, a));
  const best = new Map(COLUMNS.map((c) => [c.id, Math.max(1e-6, ...list.map((t) => c.of(l, t)))]));
  const gone = l.v.tribes.length - list.length;
  return `${planet(l)}<div class="wide-table" data-keep="table"><table><thead><tr><th>Peuple</th>${COLUMNS.map((c) => `<th aria-sort="${c.id === sort ? 'descending' : 'none'}"><button data-sort="${c.id}">${c.label}</button></th>`).join('')}</tr></thead><tbody>${list
    .map((t) => {
      const traits = traitsOf(l.v, t), regime = t.modern.regime ? REGIMES[t.modern.regime][0] : RULES[t.polity.rule] ?? '', ways = manner(l.v, t);
      return `<tr class="${t.id === l.t.id ? 'me' : ''}"><th><button data-tribe="${t.id}"><span class="sw" style="--c:rgb(${t.color.join(',')})"></span>${placeName(t)}</button><small>${[traits.map(([k], i) => (i ? TRAITS[k][0].replace('Peuple', 'peuple') : TRAITS[k][0])).join(', '), regime ? cap(regime) : '', ways].filter(Boolean).join('. ')}</small></th>${COLUMNS.map((c) => {
        const n = c.of(l, t);
        return `<td class="${c.id}"><span class="bar"><i style="width:${share(n / best.get(c.id)!)}"></i></span>${c.show ? c.show(l, t, n) : num(Math.round(n))}</td>`;
      }).join('')}</tr>`;
    })
    .join('')}</tbody></table></div>
    <p class="sub">Touchez un titre de colonne pour classer autrement.${gone ? ` ${gone} ${gone > 1 ? 'peuples ont disparu' : 'peuple a disparu'} depuis le début.` : ''}</p>`;
}

// --- La frise des premières fois ---

export type Period = 'tout' | 'savoirs' | 'batiments' | 'exploits';
export const PERIODS: [Period, string][] = [['tout', 'Tout'], ['savoirs', 'Trouvailles'], ['batiments', 'Bâtiments'], ['exploits', 'Exploits']];

export function timelinePage(l: Lore, what: Period): string {
  type Item = { tick: number; tribe: number; html: string; kind: string };
  const items: Item[] = [];
  for (const f of l.v.ledger) {
    if (f.kind === 'batiment') {
      const e = EDIFICES[f.id as EdificeId];
      if (e && what !== 'savoirs' && what !== 'exploits') items.push({ tick: f.tick, tribe: f.tribe, kind: 'batiment', html: `${link(`b:${f.id}`, cap(e.names[1]))}` });
    } else if (what === 'tout' || what === 'savoirs') {
      const key = `${f.kind === 'savoir' ? 's' : 't'}:${f.id}`, n = nodeOf(key);
      if (n) items.push({ tick: f.tick, tribe: f.tribe, kind: 'savoir', html: `${link(key, n.name)}${f.who ? `<span>${escapeHtml(f.who)}</span>` : ''}` });
    }
  }
  if (what === 'tout' || what === 'exploits') for (const f of l.v.feats) items.push({ tick: f.tick, tribe: f.tribe, kind: 'exploit', html: `<b>${cap(FEATS.find((x) => x.id === f.id)?.title ?? f.id)}</b><span>${escapeHtml(f.who)}</span>` });
  items.sort((a, b) => b.tick - a.tick);
  if (!items.length) return `<p class="sub">Rien encore. Chaque trouvaille aura ici sa ligne, avec le nom de la première personne à l’avoir faite.</p>`;
  const wins = new Map<number, number>();
  for (const i of items) wins.set(i.tribe, (wins.get(i.tribe) ?? 0) + 1);
  const heads = [...wins].sort((a, b) => b[1] - a[1]).slice(0, 5).filter(([k]) => l.v.tribes[k]).map(([k, n]) => `<li><button data-tribe="${k}"><span class="sw" style="--c:rgb(${l.v.tribes[k].color.join(',')})"></span>${placeName(l.v.tribes[k])}</button> <b>${n}</b></li>`).join('');
  let html = '', last = -1;
  for (const i of items) {
    const y = year(i.tick), t = l.v.tribes[i.tribe];
    if (y !== last) html += `${last >= 0 ? '</ul></li>' : ''}<li><time>An ${y}</time><ul>`;
    last = y;
    html += `<li class="${i.kind}">${icon(i.kind === 'batiment' ? 'landmark' : i.kind === 'exploit' ? 'trophy' : 'lightbulb', 16)}${i.html}${t ? `<button data-tribe="${i.tribe}"><span class="sw" style="--c:rgb(${t.color.join(',')})"></span>${placeName(t)}</button>` : ''}</li>`;
  }
  return `${heads ? `<ul class="winners"><li>Les plus inventifs :</li>${heads}</ul>` : ''}<ol class="frise">${html}</ul></li></ol>`;
}
export { origin, block };
