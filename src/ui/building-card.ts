import type { TribeView } from '../agents/people';
import { CREW, MADE_IN, PIECES, PIECE_NAMES } from '../society/arms';
import { GOODS } from '../society/goods';
import { PER_HOME, roofless } from '../society/homes';
import { ORE_NAMES, type Ore } from '../society/ores';
import { SHOP, type Shop } from '../society/workshops';
import { fill, reserves, type Reserve, type Store } from '../render/reserves';
import type { About } from '../render/townscape';
import { escapeHtml } from './chronicle';
import { icon } from './icons';
import { lasting } from './stock';

/**
 * La fiche d'un bâtiment que l'on touche : à quoi il sert, ce qu'il garde ou ce qu'il fait, et ce qui lui manque.
 * Tout est lu dans la vue de la tribu ; rien n'est compté une seconde fois ici.
 */
export interface Card {
  title: string;
  /** À quoi il sert, en une phrase. */
  role: string;
  /** Sa jauge : ce que l'on mesure, de 0 à 1. */
  gauge?: { words: string; full: number; bad: boolean };
  rows: [string, string][];
  /** Ce qui l'arrête ou lui manque ('' : rien). */
  lack: string;
}

const num = (n: number) => Math.floor(n).toLocaleString('fr-FR');
const some = (n: number, one: string, many = `${one}s`) => `${num(n)} ${Math.floor(n) >= 2 ? many : one}`;
const pct = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)} %`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Une réserve : son nom, à quoi elle sert, comment on la compte, et comment dire qu'il n'y en a plus. */
export const STORES: Record<Store, { name: string; role: string; one: string; many?: string; none: string }> = {
  wood: { name: 'Bois', role: 'Pour les maisons et les chantiers, et pour nourrir le feu des forges et des fours.', one: 'charge', none: 'de bois' },
  stone: { name: 'Pierre', role: 'Pour les remparts, les temples et les grands chantiers.', one: 'charge', none: 'de pierre' },
  clay: { name: 'Argile', role: 'Pour les jarres du potier, et pour les murs là où la pierre est rare.', one: 'charge', none: 'd’argile' },
  copper: { name: 'Cuivre', role: 'Allié à l’étain, il donne le bronze.', one: 'lingot', none: 'de cuivre' },
  tin: { name: 'Étain', role: 'Il en faut un peu dans le cuivre pour couler du bronze.', one: 'lingot', none: 'd’étain' },
  iron: { name: 'Fer', role: 'Pour les outils et les armes de fer.', one: 'lingot', none: 'de fer' },
  salt: { name: 'Sel', role: 'La viande salée se garde deux fois plus longtemps.', one: 'pain', none: 'de sel' },
  jars: { name: 'Jarres', role: 'Elles gardent le grain au sec, à l’abri des souris.', one: 'jarre', none: 'de jarres' },
  hides: { name: 'Peaux', role: 'Pour les vêtements, les boucliers et les cuirasses.', one: 'peau', many: 'peaux', none: 'de peaux' },
  tools: { name: 'Outils', role: 'Des outils d’avance, pour remplacer ceux qui cassent.', one: 'outil', none: 'd’outils' },
  arms: { name: 'Armes', role: 'Les armes de métal gardées en ville, pour le jour où l’on en a besoin.', one: 'arme', none: 'd’armes' },
  charbon: { name: 'Charbon', role: 'Il chauffe les maisons et fait tourner les usines.', one: 'charge', none: 'de charbon' },
  fonte: { name: 'Fonte', role: 'Sortie des hauts fourneaux, elle devient de l’acier et des machines.', one: 'charge', none: 'de fonte' },
  acier: { name: 'Acier', role: 'Pour les rails, les ponts, les machines et les immeubles.', one: 'charge', none: 'd’acier' },
  ciment: { name: 'Ciment', role: 'Pour les immeubles, les barrages et les grands chantiers.', one: 'charge', none: 'de ciment' },
  petrole: { name: 'Pétrole', role: 'On en tire l’essence et le plastique.', one: 'charge', none: 'de pétrole' },
  machines: { name: 'Machines', role: 'Sans elles, pas de nouvelle usine.', one: 'machine', none: 'de machines' },
};
const LACKS: Record<string, string> = { wood: 'du bois', clay: 'de l’argile', stone: 'de la pierre', laine: 'de la laine ou du lin', grain: 'du grain', tin: 'de l’étain', copper: 'du cuivre', iron: 'du fer', salt: 'du sel' };
const amount = (r: Reserve) => (r.have < 1 ? `aucune réserve ${STORES[r.store].none}` : some(r.have, STORES[r.store].one, STORES[r.store].many));

/** Ce que chaque atelier fait, en une phrase. */
const MAKES: Record<Shop, string> = {
  forge: 'On y forge les outils et les armes de métal.', potier: 'On y cuit les jarres qui gardent le grain au sec.', tannerie: 'On y tanne les peaux dont on fait les cuirasses.',
  tissage: 'On y tisse le drap, pour s’habiller et pour vendre.', brasserie: 'On y brasse la bière de toute la ville.', armurerie: 'On y fait les cottes de mailles et les arbalètes.', fonderie: 'On y coule les canons et les bâtons à feu.',
};
/** Ce qu'il en est sorti, et que la ville a encore. */
function output(t: TribeView, s: Shop): [string, string][] {
  const st = t.stock, out: [string, string][] = [], ware = (g: 'étoffe' | 'bière') => t.goods.made.find((m) => m.good === g);
  if (s === 'forge') out.push(['Outils d’avance', st.spareTools >= 1 ? num(st.spareTools) : 'aucun'], ['Armes en ville', st.armsHome >= 1 ? num(st.armsHome) : 'aucune']);
  if (s === 'potier') out.push(['Jarres en ville', st.jars >= 1 ? num(st.jars) : 'aucune']);
  if (s === 'tissage') out.push([cap(GOODS.étoffe.some), ware('étoffe') ? some(ware('étoffe')!.have, 'pièce') : 'presque rien d’avance']);
  if (s === 'brasserie') out.push([cap(GOODS.bière.some), ware('bière') ? some(ware('bière')!.have, 'tonneau', 'tonneaux') : 'presque rien d’avance']);
  for (const k of PIECES) if (MADE_IN[k] === s && st.kit[k] >= 1) out.push([cap(PIECE_NAMES[k][1]), `${num(st.kit[k])} en ville${k === 'chariots' ? `, ${CREW} personnes par char` : ''}`]);
  return out;
}

/** `all` : toutes les tribus (une route de mer est notée chez l'une ou chez l'autre). */
export function cardOf(about: About, t: TribeView, all: TribeView[]): Card {
  const st = t.stock;
  if (about.startsWith('atelier:')) {
    const s = about.slice(8) as Shop, { why, hands, lack } = t.shops.state[s], built = Math.max(0, t.shops.built[s]), name = cap(SHOP[s].the.replace(/^l’|^l'|^la |^le /, '')), up = why === 'chantier' || why === 'ruine';
    const state = { actif: 'On y travaille', assez: 'Au repos : la ville en a assez', matière: 'Arrêté : la matière manque', bras: 'Arrêté : personne n’en fait son métier', chantier: 'En chantier', ruine: 'En ruine', absent: 'Il ne sert plus' }[why];
    const rows: [string, string][] = [['En ce moment', state]];
    if (hands) rows.push(['Ses artisans', num(hands)]);
    else if (why === 'actif') rows.push(['Ses artisans', 'On y vient le soir, après les champs']);
    return {
      title: name, role: MAKES[s], rows: [...rows, ...output(t, s)],
      ...(up ? { gauge: { words: `Bâti à ${pct(built)}`, full: built, bad: why === 'ruine' } } : {}),
      lack: why === 'matière' ? `Il lui manque ${LACKS[lack] ?? lack}.` : why === 'bras' ? 'Il lui manque des bras.' : up ? `Tant qu’il n’est pas debout : ${SHOP[s].without}.` : '',
    };
  }
  if (about.startsWith('reserve:')) {
    const store = about.slice(8) as Store, r = reserves(t).find((x) => x.store === store) ?? fill(store, 0, 1, 1), f = STORES[store], goal = store === 'wood' || store === 'stone' || store === 'clay' ? st.materials[store].goal : 0, short = goal - r.have;
    const rows: [string, string][] = [['En réserve', cap(amount(r))]];
    if (goal) rows.push(['Ce qu’elle vise', some(goal, 'charge')]);
    if (store === 'tools') rows.push(['En main', `${num(st.equipped)} pour ${some(st.adults, 'adulte')}`]);
    if (store === 'arms' && st.armsAway) rows.push(['Avec l’armée', num(st.armsAway)]);
    if (store === 'hides') rows.push(['Vêtus', `${num(st.clothed)} sur ${num(t.population)}`]);
    if (store === 'copper' || store === 'tin' || store === 'iron' || store === 'salt') rows.push(['D’où il vient', st.lodes.includes(store) ? (store === 'salt' ? 'De ses terres' : 'D’une mine sur ses terres') : 'D’ailleurs, par le commerce ou la guerre']);
    return {
      title: f.name, role: f.role, rows,
      ...(goal ? { gauge: { words: `${pct(r.have / goal)} de ce qu’elle vise`, full: r.have / goal, bad: r.have < 0.2 * goal } } : {}),
      lack: goal && short >= 1 ? `Il manque ${some(short, 'charge')} pour faire le plein.` : st.missing === store ? `La forge en manque : sans ${ORE_NAMES[store as Ore]}, plus d’armes nouvelles.` : '',
    };
  }
  switch (about) {
    case 'grenier': {
      const room = st.grainFull > 0.02 ? st.grain / st.grainFull : 0, done = t.stood.granary;
      return {
        title: t.modern.era >= 13 ? 'Silos' : 'Grenier', role: t.modern.era >= 13 ? 'Le grain de toute la ville. La fente vitrée dit jusqu’où ils sont pleins.' : 'Le grain de toute la ville, sur pilotis, loin des souris et de l’eau.',
        gauge: { words: `Plein à ${Math.round(st.grainFull * 100)} %`, full: st.grainFull, bad: st.grainFull > 1.02 || st.grainDays < 15 },
        rows: [['En réserve', st.grain < 1 ? 'Rien' : `${some(st.grain, 'mesure')} de grain`], ...(room ? [['Il peut tenir', some(room, 'mesure')] as [string, string]] : []), ['De quoi tenir', cap(lasting(st.grainDays))], ...(t.granary < 0.995 ? [['Le bâtiment', `${done ? 'En état' : 'Bâti'} à ${pct(t.granary)}${t.site === 'grenier' ? ', on y travaille' : ''}`] as [string, string]] : [])],
        lack: st.grainFull > 1.02 ? 'Il déborde : le surplus dort dehors, et une partie se perd.' : st.grainDays < 15 ? 'Il lui manque du grain : la faim n’est pas loin.' : t.granary < 0.7 ? `${done ? 'Il s’abîme' : 'Il n’est pas achevé'} : il tiendrait davantage de grain avec du bois et des bras.` : '',
      };
    }
    case 'entrepot': {
      const all = reserves(t), low = all.filter((r) => (r.store in st.materials ? r.have < 0.2 * st.materials[r.store as 'wood'].goal : r.have < 1));
      return { title: 'Cour des réserves', role: 'Tout ce que la ville garde d’avance, chaque matière à sa place.', rows: all.map((r) => [STORES[r.store].name, cap(amount(r))]), lack: low.length ? `Presque vide : ${low.map((r) => STORES[r.store].name.toLowerCase()).join(', ')}.` : '' };
    }
    case 'centre': {
      const temple = t.hallKind === 'temple', busy = t.site === t.hallKind && t.hall < 1;
      return {
        title: t.modern.era >= 12 ? 'Mairie' : temple ? 'Temple' : t.hallKind === 'palais' ? 'Palais' : 'Grande maison', role: temple && t.modern.era < 12 ? 'On y prie et l’on s’y rassemble. Il tient la ville unie.' : 'C’est d’ici que la ville est menée.',
        gauge: { words: `${t.stood.hall ? 'En état' : 'Bâti'} à ${pct(t.hall)}`, full: t.hall, bad: t.stood.hall && t.hall < 0.7 },
        rows: [['En ce moment', busy ? (t.stood.hall ? 'On le répare' : 'En chantier') : t.hall >= 0.7 ? 'Ouvert à tous' : 'Usé : personne n’y travaille']],
        lack: t.hall >= 0.7 ? '' : t.stood.hall ? 'Il lui manque des réparations : en dessous de 70 %, il ne remplit plus son rôle.' : 'Il n’est pas encore achevé.',
      };
    }
    case 'ruine':
      return { title: 'Maison en ruine', role: 'Plus personne n’y habite. On rebâtira ici quand il y aura du bois et des bras.', rows: [['Maisons debout', num(Math.floor(t.homes + 1e-6))], ['Sans toit', roofless(t) ? some(roofless(t), 'personne') : 'Personne']], lack: st.materials.wood.have < 5 ? 'Il lui manque du bois.' : '' };
    case 'chantier':
      return { title: 'Maison en chantier', role: 'Une maison de plus, bâtie avec ce qu’on a rapporté au tas.', gauge: { words: `Bâtie à ${pct(t.homes % 1)}`, full: t.homes % 1, bad: false }, rows: [['Bois en réserve', cap(some(st.materials.wood.have, 'charge'))], ['Sans toit', roofless(t) ? some(roofless(t), 'personne') : 'Personne']], lack: st.materials.wood.have < 1 && st.materials.clay.have < 1 ? 'Il lui manque du bois : le tas est vide.' : '' };
    case 'port': {
      const s = t.sea, lanes = all.filter((o) => o !== t && (s.lanes.some(([id]) => id === o.id) || o.sea.lanes.some(([id]) => id === t.id))).length;
      return { title: 'Port', role: 'Les navires y accostent, et ce qu’ils portent monte droit à la cour des réserves.', gauge: { words: s.port >= 0.995 ? 'Achevé' : `Bâti à ${pct(s.port)}`, full: s.port, bad: s.port < 0.5 }, rows: [['Ses navires', s.ships ? num(s.ships) : 'Aucun'], ['Routes de mer', lanes ? num(lanes) : 'Aucune']], lack: s.port < 0.5 ? 'Il lui manque du bois et des bras : aucun navire n’en part encore.' : s.ships ? '' : 'Il lui manque des navires.' };
    }
    case 'marche':
      return { title: 'Marché', role: 'On y échange ce que l’on a de trop contre ce qui manque.', gauge: { words: `Animé à ${pct(t.money.market)}`, full: t.money.market, bad: false }, rows: [...t.goods.made.slice(0, 4).map((g): [string, string] => [cap(GOODS[g.good].some), 'Fait ici']), ...t.goods.bought.slice(0, 4).map((g): [string, string] => [cap(GOODS[g.good].some), 'Venu d’ailleurs'])], lack: '' };
    case 'puits':
      return { title: 'Puits', role: 'De l’eau propre au milieu des maisons, même en été.', rows: [], lack: '' };
    case 'enclos':
      return { title: 'Enclos', role: 'Le troupeau y dort, à l’abri des loups.', rows: [['Ses bêtes', num(t.herd)]], lack: t.herd < 1 ? 'Il lui manque des bêtes.' : '' };
    default: {
      const n = Math.floor(t.homes + 1e-6), out = roofless(t);
      return { title: 'Maison', role: `Un toit pour environ ${PER_HOME} personnes.`, rows: [['Maisons de la ville', num(n)], ['Habitants', num(t.population)], ['Sans toit', out ? some(out, 'personne') : 'Personne'], ...(t.tiles > 0.02 ? [['Toits de tuiles', `${pct(t.tiles)} : le feu y prend moins`] as [string, string]] : [])], lack: out > 4 ? `Il manque ${some(Math.ceil(out / PER_HOME), 'maison')} pour loger tout le monde.` : '' };
    }
  }
}

export function renderCard(c: Card, t: TribeView, picture: string): string {
  const g = c.gauge;
  return `<button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2 class="vein-title built">${picture ? `<img src="${picture}" alt="" width="76" height="76">` : ''}<span>${escapeHtml(c.title)}<i><button class="tribe-link" data-tribe="${t.id}"><span class="mark" style="background:rgb(${t.color.join(',')})"></span>${escapeHtml(t.city || t.name)}</button></i></span></h2>
    <p class="sub">${escapeHtml(c.role)}</p>
    ${g ? `<p class="vein-left"><b>${escapeHtml(g.words)}</b><span class="bar ${g.bad ? 'bad' : ''}"><i style="width:${Math.round(Math.max(0, Math.min(1, g.full)) * 100)}%"></i></span></p>` : ''}
    ${c.lack ? `<ul class="trials"><li>${icon('hammer', 18)}<span>${escapeHtml(c.lack)}</span></li></ul>` : ''}
    ${c.rows.length ? `<dl class="facts">${c.rows.map(([k, x]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(x)}</dd>`).join('')}</dl>` : ''}`;
}
