import { nationWords, nationsOf, shortName } from '../events/nations';
import { WORLD_WIDTH } from '../world/world';
import { said } from '../modern/words';
import type { TechId } from '../modern/ids';
import { isFamilyName } from '../modern/registry';
import { TECHS } from '../modern/techs';
import { rungOf } from '../society/stature';
import { PER_HOME, farmHomes, roofless } from '../society/homes';
import type { FireView } from '../climate/fire';
import { ACTION_LABELS, Action, type PeopleView, type TribeView } from '../agents/people';
import type { ClimateView } from '../climate/climate';
import { BIOMES, Biome } from '../world/biomes';
import { latitude, tileIndex, type World } from '../world/world';
import { icon } from './icons';
import { portrait } from './portrait';
import { stockBlock } from './stock';
import { veinBlock, veinStrip } from './veins';
import { wareRows } from './wares';
import { dateLabel, escapeHtml } from './chronicle';
import { SITE_TEXT } from '../society/trades';
import type { Grinding } from '../society/mills';
import { isGrand } from '../society/monuments';
import { AGE_STEPS } from '../mind/inventions';
import { asphalt, hasWheel } from '../render/ages';
import { hasSquare } from '../render/village';
import { TALL_HOMES, dwelling, homeWords } from '../render/buildings';
import { crestSvg } from '../render/crest';
import { crestWords } from '../society/court';
import { SHOP, SHOPS } from '../society/workshops';
import { BETTER_TEXT } from '../society/upgrades';
import { MOTIF_NAMES, PIGMENT_NAMES } from '../render/materials';
import { SPLIT } from '../society/factions';
import { PIRATE } from '../society/piracy';
import { SEA_LANE } from '../society/seafaring';
import type { ArmyView } from '../society/war';
import { MARKS } from '../society/money';
import type { Ore } from '../society/ores';
import { type Need, PRESSING } from '../society/needs';
import { ARTS } from '../society/scholars';
import { LAWS, type Law, type LawKind, lawText } from '../society/laws';
import { rankTitle } from '../society/crown';
import { leaderTitle, modernTitle } from '../society/polity';
import { geniusRows } from './genius-rows';
import { figureLines, figureRow, medal } from './figures';
import { modernRows } from './modern-rows';
import { inTown } from '../render/quarters';
import { elide, listFr } from '../core/french';
import { convoyLines } from './convoys';
import { designLine } from './designs';
import { postBlock } from './posts';
import { rivalBlock, rivalTrial } from './rivals';
import { tickToDate } from '../core/time';

/** Comment une tribu moud son grain, pour sa fiche. */
const GRIND_TEXT: Record<Grinding, string> = {
  '': '',
  main: 'À genoux, une pierre poussée sur une autre : des heures chaque jour',
  tournante: 'Des meules tournantes, à la main',
  bete: 'Une meule tournée par un âne',
  vent: 'Un moulin à vent, qui tourne même quand la rivière gèle',
  eau: 'Un moulin à eau, qui laisse des bras libres pour les métiers',
};

/** Panneau d'informations sur la case touchée. */
export function renderInspector(
  el: HTMLElement,
  world: World,
  climate: ClimateView | null,
  x: number,
  y: number,
  burnt?: Uint8Array,
  fire?: FireView,
): void {
  const i = tileIndex(world, x, y);
  const k = fire ? fire.tiles.indexOf(i) : -1;
  const fireLabel =
    k >= 0 && fire!.flame[k] > 0 ? 'en feu !' : k >= 0 && fire!.ember[k] > 12 ? 'braises encore chaudes' : burnt && burnt[i] > 40 ? (burnt[i] > 160 ? 'brûlé récemment' : 'repousse après un feu') : '';
  const b = world.biome[i] as Biome;
  const lat = latitude(Math.floor(y), world.height);
  const elev = world.elevation[i];
  const rows: [string, number][] = [
    ['Plantes comestibles', climate ? (climate.plants[i] * world.plants[i]) / 255 : world.plants[i]],
    ['Gibier', climate ? climate.game[i] : world.game[i]],
    ['Bois', world.wood[i]],
    ['Pierre', world.stone[i]],
    ['Eau douce', world.freshwater[i]],
  ];
  el.innerHTML = `
    <button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2>${BIOMES[b].name}</h2>
    <dl>
      <dt>Latitude</dt><dd>${Math.abs(lat).toFixed(0)}° ${lat >= 0 ? 'N' : 'S'}</dd>
      <dt>${elev >= 0 ? 'Altitude' : 'Profondeur'}</dt><dd>${Math.round(Math.abs(elev)).toLocaleString('fr-FR')} m</dd>
      ${climate ? `<dt>Température actuelle</dt><dd>${climate.temperature[i] - 64} °C</dd>` : ''}
      <dt>Température moyenne</dt><dd>${world.temperature[i].toFixed(0)} °C</dd>
      ${climate ? `<dt>Pluie cette semaine</dt><dd>${rainLabel(climate.rain[i])}</dd>` : ''}
      ${climate && elev >= 0 && climate.snow[i] > 5 ? `<dt>Neige</dt><dd>${snowLabel(climate.snow[i])}</dd>` : ''}
      ${fireLabel ? `<dt>Feu</dt><dd>${fireLabel}</dd>` : ''}
      ${climate && elev < 0 && climate.seaIce[i] > 128 ? `<dt>Banquise</dt><dd>oui</dd>` : ''}
    </dl>
    ${
      elev >= 0
        ? `<ul class="res">${rows
            .map(([k, v]) => `<li><span>${k}</span>${meter(v / 255)}</li>`)
            .join('')}</ul>`
        : ''
    }`;
  el.hidden = false;
}

function rainLabel(v: number): string {
  if (v < 15) return 'aucune';
  if (v < 70) return 'faible';
  if (v < 150) return 'moyenne';
  return 'forte';
}

function snowLabel(v: number): string {
  if (v < 60) return 'légère';
  if (v < 180) return 'épaisse';
  return 'très épaisse';
}

const CLASS = -1;
/** Ce qu'il fait, avec les mots de son époque. */
const labelOf = (a: Action, late: boolean) => said(ACTION_LABELS[a], late);
/** Là, la raison dit déjà tout : « va au cinéma », et non « se promène (va au cinéma) ». */
const PLAIN: ReadonlySet<number> = new Set([Action.Idle, Action.Wander, Action.Work, Action.Toil, Action.Build, Action.Assemble, Action.Tend, Action.Sow, Action.Harvest, Action.GoCamp, Action.Drink, Action.TakeStore, Action.EatProvisions, Action.Explore, Action.Gather, Action.Hunt, Action.Knap, Action.MakeClothes, Action.Haul, Action.Sleep, Action.FeedFire, Action.Store]);

/** Panneau d'un habitant : qui il est, son caractère, ce qu'il fait et pourquoi, comment il va. */
export function renderPerson(el: HTMLElement, v: PeopleView, k: number, following = -1, kin = false): void {
  const t = v.tribes[v.tribe[k]];
  const male = v.sex[k] === 1;
  const leader = v.leaders[v.tribe[k]] === v.id[k], figure = v.figures.find((f) => f.who === v.id[k] && f.died < 0);
  // Un besoin pressant (faim, soif…) vire au rouge ; une réserve qui s'épuise aussi.
  const bar = (label: string, value: number, bad = true) =>
    `<li><span>${label}</span>${meter(value, bad ? (value > 0.7 ? 'bad' : '') : value < 0.3 ? 'bad' : 'good')}</li>`;
  const late = modern(t), doing = labelOf(v.action[k] as Action, late);
  // (La fiche vient de s'ouvrir : ses textes arrivent avec le prochain instantané.)
  const why = v.reasons[k] ?? '', traits = v.traits[k] ?? [], byname = v.byname[k] ?? '';
  const reason = why ? ` <span class="why">(${why})</span>` : '';
  // Quelqu'un qui vit sur la Lune (voir moon/).
  const home = v.moon?.bases.find((b) => b.crew.some((c) => c.who === v.id[k]));
  const does = home && why ? why : late && why && PLAIN.has(v.action[k]) && !/^(a |est épuisé|la nuit|le grain|sociable|se sent|veut |s’ennuie|curieu|très curieu|prudent|le feu)/.test(why) ? why : `${doing}${reason}`;
  el.innerHTML = `
    <button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <div class="id">${figure ? medal(figure, t, 64, leader) : portrait({ id: v.id[k], tribe: t.id, color: t.color, male, age: v.age[k], leader, era: eraOf(t) }, 64)}<div>
    <h2>${v.names[k]}</h2>
    <p class="sub">${v.age[k] < 14 ? (male ? 'Garçon' : 'Fille') : male ? 'Homme' : 'Femme'}, ${v.age[k] < 1 ? 'nouveau-né' + (male ? '' : 'e') : Math.floor(v.age[k]) + ' ans'} · ${shortName(t) === t.city ? 'de ' : 'tribu '}<button class="person-link" data-goto="${t.id}">${shortName(t)}</button>${v.generation[k] ? ` · ${v.generation[k] + 1}<sup>e</sup> génération` : ''}${leader ? ` · ${titleOf(t, male)}` : ''}${v.job[k] ? ` · ${v.job[k]}` : ''}</p>
    </div></div>
    ${v.status[k] ? `<p class="sub">${cap(v.status[k])}.</p>` : ''}
    ${v.family[k] ? `<p class="sub">${v.family[k]}</p>` : ''}
    <p class="traits">${traits.length ? `${cap(traits.join(', '))}.` : ''}${v.fame[k] ? ` <span class="fame">${/^(a|protège) /.test(v.fame[k]) ? `C’est ${male ? 'lui' : 'elle'} qui ${v.fame[k]}` : `Connu${male ? '' : 'e'} : ${v.fame[k]}`}.</span>` : ''}${isFamilyName(byname) ? ` <span class="fame">${cap(byname)}.</span>` : byname ? ` <span class="fame">Surnommé${male ? '' : 'e'} « ${v.names[k].slice(v.names[k].indexOf(' ') + 1)} » : ${v.byname[k]}.</span>` : ''}</p>
    ${home ? `<button class="follow" data-moon="${home.id}" data-who="${v.id[k]}">${icon('moon', 16)}Voir « ${escapeHtml(home.name)} »</button>` : `<button class="follow" data-follow="${v.id[k]}" aria-pressed="${following === v.id[k]}">${icon('locate', 16)}${following === v.id[k] ? 'Suivi par la caméra' : 'Suivre'}</button>`}
    <button class="follow kin-btn" data-house="${v.id[k]}" aria-pressed="${kin}">${icon('heart', 16)}${kin ? 'Voir sa famille' : 'Suivre sa famille'}</button>
    <p class="doing">${male ? 'Il' : 'Elle'} ${does}.</p>
    ${figure ? figureLines(figure, v.tribes) : ''}
    ${facts(v.knows[k] ?? '', t.words, t.beliefs, modern(t))}
    <ul class="res">
      ${bar('Faim', v.hunger[k])}
      ${bar('Soif', v.thirst[k])}
      ${bar('Fatigue', v.fatigue[k])}
      ${bar('Froid', v.cold[k])}
      ${bar('Solitude', v.loneliness[k])}
      ${bar('Envie de nouveauté', v.boredom[k])}
      ${bar('Provisions', v.provisions[k], false)}
      ${bar('Santé', v.health[k], false)}
    </ul>`;
  el.hidden = false;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Une jauge de 0 à 1. */
function meter(v: number, tone = ''): string {
  const pct = Math.round(Math.max(0, Math.min(1, v)) * 100);
  return `<span class="bar ${tone}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></span>`;
}

/** Ce qu'il sait, les mots de sa tribu, ses croyances : en lignes étiquetées. */
function facts(knows: string, words: Record<string, string>, beliefs: { kind: string; name: string }[], late: boolean): string {
  const rows: [string, string][] = [];
  if (knows) rows.push(['Savoirs', cap(knows)]);
  const w = wordsLine(words, late);
  if (w) rows.push(['Sa langue', w]);
  const b = beliefsLine(beliefs);
  if (b) rows.push(['Croyances', b]);
  return rows.length ? `<dl class="facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : '';
}

/** Quelques mots de la langue de la tribu, en commençant par ceux des découvertes. */
function wordsLine(words: Record<string, string>, late: boolean): string {
  const order = late ? ['eau', 'soleil', 'enfant', 'feu', 'viande', 'graine'] : ['feu', 'pierre taillée', 'graine', 'troupeau', 'hutte', 'vêtement', 'eau', 'viande', 'soleil', 'enfant'];
  const shown = order.filter((c) => words[c]).slice(0, 4).map((c) => `<span class="nw">${c}\u00a0«\u00a0<i>${words[c]}</i>\u00a0»</span>`);
  return shown.join(', ');
}

const SPIRIT: Record<string, string> = { feu: 'l’esprit du feu', nourriture: 'l’esprit qui nourrit', ancetres: 'les ancêtres' };

/** Les croyances de la tribu. */
function beliefsLine(beliefs: { kind: string; name: string }[]): string {
  if (!beliefs.length) return '';
  return beliefs.map((b) => `<i>${b.name}</i>, ${SPIRIT[b.kind] ?? b.kind}`).join(' ; ');
}

const STATUS_TONE: Record<string, string> = { 'en guerre': 'war', rivale: 'war', alliée: 'ally', liguée: 'ally', suzeraine: 'lord', vassale: 'lord', méfiante: 'cold', amicale: 'warm', neutre: '' };

/** Fiche d'une tribu : qui la guide, ce qu'elle traverse, ce qu'elle sait, et ce qu'elle pense de ses voisines. */
/** Le récit du conteur (IA locale) : pas d'IA, un bouton, en cours, ou le texte. */
export interface SagaView {
  ai: boolean;
  loading?: boolean;
  text?: string;
  error?: string;
}

/** Ce que la fiche de tribu reçoit en plus de l'état de la simulation. */
export interface TribeExtras {
  history?: { tick: number; text: string }[];
  saga?: SagaView;
  /** Variation de la population sur environ un an. */
  trend?: { delta: number; years: number } | null;
  /** L'onglet ouvert. */
  tab?: Tab;
  /** La caméra suit-elle le chef ? */
  followingChief?: boolean;
  /** On la garde à l'œil dans la lunette. */
  spied?: boolean;
  /** C'est le peuple que l'on a choisi, et voici ce qu'il veut. */
  mine?: boolean | string;
  /** La carte, pour dire ce qu'on trouve autour de son camp. */
  world?: World | null;
}

const pct = (x: number) => `${Math.round(x * 100)} %`;
const gauge = (label: string, value: number, tone: '' | 'bad' | 'good', title: string) =>
  `<li title="${title}"><span>${label}</span><span class="val">${pct(value)}</span><span class="bar ${tone}"><i style="width:${Math.round(Math.max(0, Math.min(1, value)) * 100)}%"></i></span></li>`;

/** Ce que font ses gens en ce moment, regroupé (« chasse 4 · dort 9 »). */
function doingNow(v: PeopleView, members: number[], late: boolean, classes: number): string {
  const counts = new Map<number, number>();
  for (const k of members) counts.set(v.action[k], (counts.get(v.action[k]) ?? 0) + 1);
  // Un enfant assis en classe n'est pas « chez lui ».
  if (classes) counts.set(Action.Idle, Math.max(0, (counts.get(Action.Idle) ?? 0) - classes)), counts.set(CLASS, classes);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([a, n]) => `<li><span>${a === CLASS ? 'Est à l’école' : cap(labelOf(a as Action, late))}</span><b>${n}</b></li>`)
    .join('');
}

const ROLE = { poete: 'Son troubadour', voyageur: 'Sur les routes', ambassadeur: 'Son ambassade', espion: 'Son espion' };
export type Tab = 'apercu' | 'village' | 'gens' | 'monde' | 'histoire';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'apercu', label: 'Aperçu', icon: 'eye' },
  { id: 'village', label: 'Biens', icon: 'house' },
  { id: 'gens', label: 'Gens', icon: 'users' },
  { id: 'monde', label: 'Monde', icon: 'handshake' },
  { id: 'histoire', label: 'Récit', icon: 'book-open' },
];
/** Où va chaque ligne de la fiche ; celles qui ne sont pas nommées ici parlent des autres tribus. */
const LINES: Partial<Record<Tab, RegExp>> = {
  apercu: /^(Sa grande figure|Ses grandes figures|Ses couronnes|Sa couronne|Son génie|On commence à dire|Sa troupe|Son régime|Ses savants cherchent|Ses ateliers attendent|La crise|Elle refait|Pour produire, il lui faut|Ce qui lui manque|Chantier|Monument|Vivre ensemble)$/,
  village: /^(On la connaît pour|Ses quartiers|Ses grands bâtiments|Ses ouvriers|Son courant|Son air|Ses immeubles|Ses lignes|Ses terres|Logement|Ses fermes|Ses villages|Son village|Ses maisons|Elle s’embellit|Ses ateliers|Ses hameaux|Son hameau|Possède|Métiers|Son château|Ses ouvrages|Son ouvrage|Sa charte|Ses guildes|Sa guilde|Sa foire|Ses moines|Son moine|Sa relique|Un tournoi|Son blason|La forêt du seigneur|Son guet|Son carnaval|Dans ses bois|Son seigneur est un brigand|Sa ligue de villes|Ses frères mendiants|Les mystères|Ses vignes|Son poisson gardé|Le grand compte|Secrets rapportés|Ses lépreux|Sa banque|Ce que doit la couronne|Sa relique volée|Les bras manquent|L’assemblée du royaume|Son armée|Ses monuments|Sa merveille|Son monument|Ses forêts|Elle replante|Ses toits|Ses canaux|Ses rues|Pour moudre|Pour porter|Le grain|Sa monnaie|Pour payer|Son marché|Ses bêtes de compagnie|Ses? ponts?|Son pont)$/,
  gens: /^(À sa tête|Ses familles|Ses enfants|Guidée par|Son troubadour|Son ambassade|Son espion|On complote|Goûte avant|Sur les routes|Son livre de voyage|Son alchimiste|L’enfant roi|Comment on juge|Son bouffon|Seigneur|Dame|Comte|Comtesse|Duc|Duchesse|Roi|Reine|Premi.re? du conseil|Magistrate? .lue?|Qui décide|Ses lois|Sa loi|Sans liberté|Son école|Ses savants|Un savant|Ses livres|Ses jeux|Ce qu’on y chante|Son chant|Ses champions|Venus vivre ici|Ses portes|Partis vivre ailleurs|Deux camps|On murmure|Ses bannis|Banni|Sa langue|Aussi|Sa religion|Son université|Les trois ordres|Exclue|La paix jurée|Croyances|Un seul peuple \?)$/,
};
const CASTLES: Record<string, string> = {
  motte: 'une butte, une palissade et une tour de bois',
  ribat: 'quatre murs de terre, une tour à chaque coin',
  tourguet: 'une haute tour de pierres sèches',
  donjon: 'un donjon de pierre dans sa cour',
  briques: 'quatre ailes de brique sous de grands toits',
  courtines: 'deux enceintes de pierre, l’une dans l’autre',
  kochk: 'des murs de terre plissés, épais comme une maison',
  tenshu: 'une tour blanche à étages sur un socle de pierre',
  casbah: 'des tours de terre couvertes de dessins',
  coupoles: 'des tours rondes à coupoles',
  nidaigle: 'des murs accrochés au rocher',
};
function castleWords(m: PeopleView['monuments'][number]): string {
  const what = cap(CASTLES[m.form] ?? '');
  return m.built >= 1 ? `${what} (an ${tickToDate(m.done).year})` : `${what}. En chantier, à ${pct(m.built)}`;
}
const tabOf = (label: string): Tab => (Object.entries(LINES) as [Tab, RegExp][]).find(([, re]) => re.test(label))?.[0] ?? 'monde';

/** Ce que l'on porte ici (voir portrait.ts). */
const eraOf = (t: TribeView) => (t.modern.open ? t.ageRank : 0);
/** Ville d'après la révolution industrielle : on n'y parle plus de seigneurs, de moulins ni de toits de paille. */
const modern = (t: TribeView) => t.modern.open && t.ageRank >= 11;
const titleOf = (t: TribeView, male: boolean) => (modern(t) ? modernTitle(t.polity.rule, male, t.modern.regime, t.realm.rank) : leaderTitle(t.polity.rule, male, t.realm.rank));
const BYGONE = /^(Ses toits|Pour moudre|Pour porter|Ses ateliers|Pour produire, il lui faut|Elle s’embellit|Les trois ordres|La forêt du seigneur|Son poisson gardé|Le grand compte|Les bras manquent|Son livre de voyage|Ses bêtes de compagnie|Goûte avant|Ses frères mendiants|La paix jurée|Exclue)$/;
/** Les derniers bâtis d'abord ; une vieille ville en a trop pour tous les nommer. */
const MANY = 7;
const newest = <M extends { done: number; built: number }>(list: M[]): M[] => [...list].sort((a, b) => (b.built < 1 ? 1e12 : b.done) - (a.built < 1 ? 1e12 : a.done)).slice(0, MANY);

export function renderTribe(el: HTMLElement, v: PeopleView, id: number, extras: TribeExtras = {}): void {
  const { history = [], saga = { ai: false }, trend = null, followingChief = false, spied = false, mine = false, world = null, tab = 'apercu' } = extras;
  const t = v.tribes[id];
  if (!t) return;
  const has: string[] = [];
  if (hasSquare(t)) has.push('une place et sa fontaine');
  else if (t.campFire > 0) has.push('un feu au camp');
  if (t.homes >= 1) has.push('des abris');
  if (t.field > 0) has.push('un champ');
  const since = (era: number) => t.modern.era >= era;
  if (t.granary >= 0.7) has.push(since(13) ? 'des silos' : 'un grenier');
  if (t.well && !since(11)) has.push('un puits');
  if (t.water.aqueduct >= 0.7) has.push('un aqueduc');
  if (t.water.drains >= 0.7) has.push('des égouts');
  if (t.hall >= 0.7) has.push(since(12) ? 'un hôtel de ville' : t.hallKind === 'temple' ? 'un temple' : 'la grande maison du chef');
  if (t.wall >= 0.7) has.push(t.diet.bastions ? 'des remparts en étoile, faits pour les canons' : t.better.masonry >= 0.7 ? 'une muraille à tours' : 'un rempart');
  if (t.better.barn && !since(13)) has.push('une grande grange');
  if (t.better.manor) has.push(modern(t) ? 'le palais de son gouvernement' : 'le logis de son seigneur');
  if (t.mill.built >= 0.7 && !hasWheel(t)) has.push('une turbine sur la rivière');
  else if (t.better.hammers) has.push('des marteaux au moulin');
  if (asphalt(t)) has.push('des rues goudronnées');
  if (t.modern.electric && !t.modern.open) has.push('le courant, qui vient de la ville');
  else if (t.better.paved >= 0.7) has.push('des rues pavées');
  if (t.sea.port >= 0.7) has.push(t.sea.out ? `un port à ${t.sea.out.name}, sur la côte` : 'un port');
  if (t.sea.ships) has.push(`${t.sea.ships} ${t.sea.sail ? (t.sea.galleon || t.sea.caravel ? `navire${t.sea.ships > 1 ? 's' : ''} de haute mer` : `navire${t.sea.ships > 1 ? 's' : ''} à voile`) : `grande${t.sea.ships > 1 ? 's' : ''} pirogue${t.sea.ships > 1 ? 's' : ''}`}`);
  const navy = t.modern.navy, some = (n: number, one: string, many = `${one}s`) => (n ? [`${n} ${n > 1 ? many : one}`] : []);
  if (navy.iron || navy.decks || navy.subs) has.push(...some(navy.iron, 'cuirassé'), ...some(navy.decks, 'porte-avions', 'porte-avions'), ...some(navy.subs, 'sous-marin', 'sous-marins'));
  else if (t.piracy.galleys) has.push(`${t.piracy.galleys} navire${t.piracy.galleys > 1 ? 's' : ''} de guerre`);
  const trials: string[] = [];
  if (t.hardship.includes('secheresse')) trials.push(`<li>${icon('thermometer-sun', 18)}<span>Une grande sécheresse frappe sa région.</span></li>`);
  if (t.hardship.includes('froid')) trials.push(`<li>${icon('thermometer-snowflake', 18)}<span>Un hiver terrible s'est abattu sur elle.</span></li>`);
  if (t.hardship.includes('pluie')) trials.push(`<li>${icon('cloud-rain', 18)}<span>Il pleut depuis des mois, et le grain pourrit debout.</span></li>`);
  const pl = t.plague;
  if (pl.ill) trials.push(`<li>${icon('biohazard', 18)}<span>La peste est là : ${pl.ill} malade${pl.ill > 1 ? 's' : ''}${pl.dead ? `, déjà ${pl.dead} mort${pl.dead > 1 ? 's' : ''}` : ''}${pl.penance ? '. Des gens marchent pieds nus autour des maisons en se frappant le dos' : ''}.</span></li>`);
  if (pl.shut) trials.push(`<li>${icon('shield', 18)}<span>En quarantaine : personne n’entre avant ${days(pl.shut)}.</span></li>`);
  if (pl.famine) trials.push(`<li>${icon('wheat', 18)}<span>C’est la famine : on mange le grain des semailles.</span></li>`);
  if (t.blaze > 0) trials.push(`<li>${icon('flame', 18)}<span>Le feu court d’un toit à l’autre${t.blaze > 0.5 ? ', et rien ne l’arrête' : ''}.</span></li>`);
  if (t.factions.riot) trials.push(`<li>${icon('swords', 18)}<span>On se bat dans les rues : ${t.factions.riot[0]} pour ceux qui gouvernent, ${t.factions.riot[1]} pour ${escapeHtml(t.factions.rival) || 'l’autre camp'}.</span></li>`);
  if (t.sick) trials.push(`<li>${icon('biohazard', 18)}<span>La fièvre court dans le camp : ${t.sick} malade${t.sick > 1 ? 's' : ''}.</span></li>`);
  if (navy.by >= 0) trials.push(`<li>${icon('ship', 18)}<span>La flotte de ${escapeHtml(v.tribes[navy.by].city || `la tribu ${v.tribes[navy.by].name}`)} ferme son port depuis ${days(Math.max(1, navy.days))} : rien n’entre ni ne sort par la mer.</span></li>`);
  if (t.design) trials.push(`<li>${icon(t.design.kind === 'couronne' ? 'crown' : 'map', 18)}<span>${designLine(v, t)}</span></li>`);
  const sour = rivalTrial(v, t);
  if (sour) trials.push(`<li>${icon('eye', 18)}<span>${sour}</span></li>`);
  for (const l of convoyLines(v, t)) trials.push(`<li>${icon(l.icon, 18)}<span>${l.text}</span></li>`);
  for (const w of t.pacts.wars) {
    const lead = w.score >= 0.75 ? 'Elle a l’avantage' : w.score <= -0.75 ? 'Elle est en train de perdre' : 'Personne n’a encore l’avantage';
    trials.push(`<li>${icon('swords', 18)}<span>En guerre contre la tribu ${v.tribes[w.id].name}, ${w.aim}. ${lead}.</span></li>`);
  }

  // Ce qui lui manque, et ce qu'elle a choisi d'y faire.
  const lackRows = t.needs.map((n) => `<li>${cap(NEED_TEXT[n.need])} : ${n.level > 0.7 ? 'il en manque beaucoup' : n.level >= PRESSING ? 'il en manque' : 'cela va mieux'}, ${escapeHtml(n.doing)}.</li>`);

  const siege = v.armies.find((a) => a.id === t.besieged);
  if (siege) trials.push(`<li>${icon('tent', 18)}<span>${t.city || 'Son village'} est assiégé${t.city ? 'e' : ''} par ${siege.men} guerriers de la tribu ${v.tribes[siege.tribe].name}, depuis ${days(siege.days)}.</span></li>`);
  for (const a of v.armies) if (a.tribe === id && a.state !== 'garnison') trials.push(`<li>${icon(a.state === 'siège' ? 'tent' : 'swords', 18)}<span>${armyText(a, v)}</span></li>`);

  // Ses gens : qui ils sont, comment ils vont, ce qu'ils font.
  const members: number[] = [];
  for (let k = 0; k < v.tribe.length; k++) if (v.tribe[k] === id) members.push(k);
  const kids = members.filter((k) => v.age[k] < 12).length;
  const elders = members.filter((k) => v.age[k] > 50).length;
  const men = members.filter((k) => v.age[k] >= 12 && v.sex[k] === 1).length;
  const avg = (a: Float32Array) => (members.length ? members.reduce((s, k) => s + a[k], 0) / members.length : 0);
  const health = avg(v.health), hunger = avg(v.hunger), thirst = avg(v.thirst), cold = avg(v.cold);
  const adults = members.length - kids - elders;
  const womenAll = members.filter((k) => v.age[k] >= 12 && v.sex[k] !== 1).length;

  const rows: [string, string][] = [];
  const g = t.polity;
  const she = v.sex[v.id.indexOf(v.leaders[id])] === 0;
  if (t.chief) rows.push([modern(t) ? 'À sa tête' : g.rule === 'chef' && !t.realm.rank ? 'Guidée par' : cap(leaderTitle(g.rule, !she, t.realm.rank)), v.leaders[id] >= 0 ? `<button class="person-link" data-person="${v.leaders[id]}">${t.chief}</button>` : t.chief]);
  if (g.rule === 'conseil') rows.push(['Qui décide', `Un conseil de ${g.seats} personnes, les plus écoutées de la cité`]);
  if (g.rule === 'citoyens') rows.push(['Qui décide', `Ses ${g.citizens} citoyens, qui se réunissent tous les neuf jours et élisent un magistrat pour un an${g.captives ? '. Les captifs n’ont pas de voix' : ''}`]);
  if (g.laws.length) rows.push([g.laws.length > 1 ? 'Ses lois' : 'Sa loi', `<ul class="laws">${g.laws.map((l) => `<li>${cap(lawText(l as Law).short)}${LAWS[l.kind as LawKind].does ? `. ${LAWS[l.kind as LawKind].does}` : ''} <span class="sub">(an ${tickToDate(l.tick).year}, ${escapeHtml(l.by)})</span></li>`).join('')}</ul>`]);
  const bound = [g.captives ? `${g.captives} captif${g.captives > 1 ? 's' : ''} de guerre` : '', g.debtors ? `${g.debtors} personne${g.debtors > 1 ? 's' : ''} pour une dette` : ''].filter(Boolean);
  if (bound.length) rows.push(['Sans liberté', cap(listFr(bound))]);
  if (t.capacity > 0) rows.push(['Ses terres', `${t.land ? `${t.land} case${t.land > 1 ? 's' : ''} où ses gens vivent, chassent et cultivent, ` : ''}de quoi nourrir environ ${t.capacity} personnes${t.population > t.capacity ? ' : elle est à l’étroit, il naît moins d’enfants' : ''}`]);
  if (t.village) {
    // Un village n'a pas de taille limite : ses liens disent seulement s'il est solide ou fragile.
    const frail = t.limit > 0 && t.population > t.limit;
    if (t.bonds.length) rows.push(['Vivre ensemble', `Ce qui l’unit : ${listFr(t.bonds.length > 6 ? [...t.bonds.slice(0, 5), `${t.bonds.length - 5} autres liens`] : t.bonds)}${frail ? '. C’est peu pour tant de monde : si la colère monte, des familles partiront' : ''}`]);
  } else if (t.limit > 0) rows.push(['Vivre ensemble', `jusqu’à ${t.limit} personnes environ : au-delà, la bande se séparera`]);
  if (t.population && (t.homes >= 1 || t.village)) {
    const n = Math.floor(t.homes + 1e-6), out = roofless(t);
    rows.push(['Logement', `${n} maison${n > 1 ? 's' : ''} pour ${t.population} habitants${out >= 5 ? `, ${out} personnes n’ont pas encore de toit` : ''}`]);
  }
  if (t.farms.length) {
    const small = t.farms.filter((f) => f.name && !(f.was !== undefined && inTown(t, f, world?.width ?? WORLD_WIDTH))).sort((a, b) => b.homes - a.homes), farms = t.farms.filter((f) => !f.name), n = farmHomes({ farms });
    const souls = (f: (typeof small)[number]) => f.people || f.homes * PER_HOME;
    if (small.length) rows.push([small.length > 1 ? 'Ses villages' : 'Son village', `${listFr(small.map((f) => `${f.name} (${souls(f)} hab.${f.was !== undefined ? ', autrefois un peuple' : ''})`))}, avec leurs propres champs`.replace('leurs', small.length > 1 ? 'leurs' : 'ses')]);
    if (farms.length) rows.push(['Ses fermes', `${farms.length} loin du bourg (${n} maison${n > 1 ? 's' : ''}), où des paysans cultivent d’autres terres`]);
  }
  if (t.population && t.homes >= 1) {
    const c = t.culture, from = v.tribes[c.from];
    const decor = t.village || t.city ? `, décorées de ${MOTIF_NAMES[c.motif]} ${PIGMENT_NAMES[c.pigment]}` : '';
    rows.push(['Ses maisons', `${cap(homeWords(c.tradition, t.city && t.better.solid * 2 < t.homes ? 'village' : dwelling(t)))}${decor}${from && from.id !== id ? `. Une façon de bâtir qui lui vient de la tribu ${from.name}` : ''}`]);
  }
  if (lackRows.length) rows.push(['Ce qui lui manque', `<ul class="laws">${lackRows.join('')}</ul>`]);
  if (t.hamlets.length) rows.push([t.hamlets.length > 1 ? 'Ses hameaux' : 'Son hameau', hamletList(t.hamlets)]);
  if (has.length) rows.push(['Possède', cap(has.join(', '))]);
  if (t.jobs) rows.push(['Métiers', `${cap(t.jobs)}, nourris par le grain des autres`]);
  const fort = v.monuments.find((k) => k.tribe === id && k.kind === 'chateau' && !k.ruin);
  if (fort) rows.push(['Son château', castleWords(fort)]);
  const great = v.monuments.filter((k) => k.tribe === id && isGrand(k)), site = great.find((k) => k.built < 1 && !k.ruin), stand = great.filter((k) => k.built >= 1);
  if (stand.length) rows.push([stand.length > 1 ? 'Ses monuments' : stand[0].wonder ? 'Sa merveille' : 'Son monument', cap(listFr(stand.map((k) => `${escapeHtml(k.name)} (an ${tickToDate(k.done).year}${k.wonder && stand.length > 1 ? ', une merveille' : ''})`)))]);
  if (site) rows.push(['Monument', `${cap(escapeHtml(site.name))}, bâti à ${pct(site.built)}`]);
  const works = v.monuments.filter((k) => k.tribe === id && !k.ruin && k.kind !== 'chateau' && !k.works && !isGrand(k));
  if (works.length) rows.push([works.length > 1 ? 'Ses ouvrages' : 'Son ouvrage', cap(listFr([...newest(works).map((k) => `${escapeHtml(k.name)}${k.built >= 1 ? ` (an ${tickToDate(k.done).year})` : `, en chantier à ${pct(k.built)}`}`), ...(works.length > MANY ? [`${works.length - MANY} plus ancien${works.length - MANY > 1 ? 's' : ''}`] : [])]))]);
  const tw = t.town;
  if (tw.chartered) rows.push(['Sa charte', `La ville se gouverne elle-même et paie moins à son seigneur${tw.refuge ? `. ${tw.refuge} ${tw.refuge > 1 ? 'personnes y ont' : 'personne y a'} trouvé la liberté` : ''}`]);
  if (tw.guilds.length) rows.push([tw.guilds.length > 1 ? 'Ses guildes' : 'Sa guilde', `Celle${tw.guilds.length > 1 ? 's' : ''} des ${listFr(tw.guilds)}${tw.apprentices ? `, avec ${tw.apprentices} apprenti${tw.apprentices > 1 ? 's' : ''}` : ''}`]);
  const es = t.estates;
  if (es.serfs || (t.realm.rank && es.fight + es.pray > 0)) rows.push(['Les trois ordres', `${es.pray} ${es.pray > 1 ? 'prient' : 'prie'}, ${es.fight} se ${es.fight > 1 ? 'battent' : 'bat'}, ${Math.max(0, t.population - es.pray - es.fight)} travaillent${es.serfs ? `, dont ${es.serfs} serf${es.serfs > 1 ? 's' : ''} attaché${es.serfs > 1 ? 's' : ''} à la terre` : ''}`]);
  if (pl.scarce > 0.2) rows.push(['Les bras manquent', pl.statute ? 'Depuis la peste, il y a trop de terre et trop peu de monde. Une loi interdit aux paysans de demander plus, et ils ne l’ont pas oubliée' : 'Depuis la peste, il y a trop de terre et trop peu de monde : qui travaille peut choisir son maître et son prix']);
  const di = t.diet;
  if (di.diets) rows.push(['L’assemblée du royaume', `${di.sitting ? 'Elle siège en ce moment' : `Réunie ${di.diets} fois`} : ceux qui prient, ceux qui se battent, et les villes${di.pledged ? '. La couronne a signé qu’elle ne prendrait pas d’impôt sans elle' : ''}`]);
  if (di.standing) rows.push(['Son armée', 'Des soldats payés toute l’année par l’impôt du royaume, même en temps de paix']);
  if (es.joust) rows.push(['Un tournoi', `${es.jousters} chevaliers joutent dans le pré clos, encore ${es.joust} jour${es.joust > 1 ? 's' : ''}`]);
  const co = t.court;
  if (co.crest) rows.push(['Son blason', `<span class="crest-row">${crestSvg(co.crest)}<span>${cap(crestWords(co.crest))}${co.crest.from >= 0 && v.tribes[co.crest.from] ? `. Il vient de son seigneur, de la tribu ${escapeHtml(v.tribes[co.crest.from].name)}` : ''}</span></span>`]);
  if (co.chase >= 0) rows.push(['La forêt du seigneur', `${co.hunting ? 'On y court le cerf en ce moment' : 'Lui et ses chevaliers y chassent une fois l’an'}. Qui d’autre y prend un lièvre est un voleur`]);
  if (co.watch) rows.push(['Son guet', 'La nuit, on couvre les braises, et chacun son tour marche dans les rues avec une lanterne']);
  if (t.bandits.band) rows.push(['Dans ses bois', `${t.bandits.band} hors-la-loi, menés par ${escapeHtml(t.bandits.lead)}. ${t.bandits.robbed ? `Ils ont dépouillé ${t.bandits.robbed} marchand${t.bandits.robbed > 1 ? 's' : ''}` : 'Ils n’ont encore dépouillé personne'}${t.bandits.kindly ? ', et les pauvres les cachent' : ''}`]);
  if (t.hanse.robber) rows.push(['Son seigneur est un brigand', 'Une chaîne barre la route sous son château, et il dépouille les marchands qui passent']);
  if (t.hanse.towns.length) rows.push(['Sa ligue de villes', `Avec ${escapeHtml(listFr(t.hanse.towns))}. Leurs marchands ne se font rien payer, et leurs milices se battent ensemble`]);
  const ro = t.roam, th = t.throne;
  for (const r of ro.away) rows.push([ROLE[r.kind], `${escapeHtml(r.name)}, ${escapeHtml(r.where)}${r.towns ? `. ${r.towns} ville${r.towns > 1 ? 's' : ''} jusqu’ici` : ''}`]);
  if (ro.travels) rows.push(['Son livre de voyage', `Celui ${/^[AEIOUYÉÈH]/i.test(ro.traveller) ? 'd’' : 'de '}${escapeHtml(ro.traveller)}. Les cartes qu’on en tire sont fausses, mais elles existent`]);
  if (ro.play) rows.push(['Les mystères', 'Ses guildes jouent en ce moment des histoires sacrées, sur des chariots, devant la porte']);
  if (ro.alchemist) rows.push(['Son alchimiste', `${escapeHtml(ro.alchemist)} cherche de l’or avec celui du seigneur${ro.spirits ? '. En attendant, on lui doit l’eau-de-vie' : ''}`]);
  if (ro.lepers) rows.push(['Ses lépreux', `${ro.lepers} vi${ro.lepers > 1 ? 'vent' : 't'} hors de la porte, une cloche à la main`]);
  if (th.minor) rows.push(['L’enfant roi', `${escapeHtml(th.minor)}, ${th.minorAge} ans. Quelqu’un gouverne à sa place, et doit rendre la couronne à ses 18 ans`]);
  if (th.owed >= 1) rows.push(['Ce que doit la couronne', `${Math.round(th.owed)} pièces, à ${escapeHtml(th.lender)}`]);
  if (th.bank) rows.push(['Sa banque', 'Des marchands y gardent l’argent des uns et le prêtent aux autres, même aux rois']);
  if (th.justice) rows.push(['Comment on juge', th.justice === 'jury' ? 'Douze voisins jurent de dire vrai, et décident ensemble' : 'Au fer rouge : si la plaie est propre au bout de trois jours, on est innocent']);
  if (th.jester) rows.push(['Son bouffon', `${escapeHtml(th.jester)}, qui a le droit de tout dire, à condition de faire rire`]);
  if (th.stolen) rows.push(['Sa relique volée', `${cap(escapeHtml(th.stolen))}. ${th.thief ? `Elle est à ${escapeHtml(th.thief)}` : 'On ne sait plus où elle est'}, et personne ici ne l’oublie`]);
  const iq = t.intrigue, tb = t.table;
  if (iq.plot) rows.push(['On complote', `${escapeHtml(iq.plot.head)}${iq.plot.many > 1 ? ` et ${iq.plot.many - 1} autre${iq.plot.many > 2 ? 's' : ''} parlent bas` : ' pense beaucoup, tout seul'}. ${escapeHtml(iq.plot.against)} ne sait rien`]);
  if (iq.taster) rows.push(['Goûte avant', `${escapeHtml(iq.taster)}, une cuillère, puis on attend`]);
  if (iq.secrets) rows.push(['Secrets rapportés', `${iq.secrets}, que les voisins croyaient bien gardé${iq.secrets > 1 ? 's' : ''}`]);
  if (tb.vines) rows.push(['Ses vignes', `${tb.vines === 1 ? 'Un vignoble' : `${tb.vines} vignobles`}${tb.picking ? '. On vendange en ce moment' : ''}`]);
  if (tb.fish >= 1) rows.push(['Son poisson gardé', `De quoi tenir ${tb.fish} jour${tb.fish > 1 ? 's' : ''}, au sel ou à la fumée`]);
  if (tb.survey) rows.push(['Le grand compte', `Fait par ${escapeHtml(tb.survey.by)} : ${tb.survey.souls} personnes, ${tb.survey.herds} bêtes, ${tb.survey.mills} moulin${tb.survey.mills > 1 ? 's' : ''} sur ${tb.survey.lands} terre${tb.survey.lands > 1 ? 's' : ''}`]);
  if (t.friars) rows.push(['Ses frères mendiants', 'Ils ne possèdent rien, demandent du pain aux uns et le portent aux autres']);
  if (co.carnivals) rows.push(['Son carnaval', `À la fin de l’hiver, on fait un roi pour rire. Le dernier : ${escapeHtml(co.fool)}`]);
  const cl = t.cloister;
  if (cl.monks) rows.push([cl.monks > 1 ? 'Ses moines' : 'Son moine', `${cl.monks > 1 ? `Ils sont ${cl.monks} au monastère` : 'Il est seul au monastère'} : on y recopie des livres, on y soigne, et l’on y garde du grain pour les affamés`]);
  if (cl.relic) rows.push(['Sa relique', `${cap(escapeHtml(cl.relic))}${cl.pilgrims.length ? `. Des pèlerins viennent de ${cl.pilgrims.length} village${cl.pilgrims.length > 1 ? 's' : ''}` : ''}`]);
  if (cl.university) rows.push(['Son université', 'Maîtres et élèves y ont leurs propres règles, et l’on y vient de loin']);
  if (cl.outcast) rows.push(['Exclue', 'La foi a fermé ses portes à qui la gouverne : personne ne lui doit plus son serment']);
  else if (cl.peace) rows.push(['La paix jurée', 'Entre gens de même foi, on ne se bat plus qu’au cœur de l’été']);
  if (tw.fairs) rows.push(['Sa foire', `${tw.fair ? 'Elle bat son plein en ce moment' : 'Une fois l’an, à la belle saison'}. ${tw.fairs > 1 ? `${tw.fairs} foires` : 'Une seule'} jusqu’ici${tw.credit ? '. Ses marchands paient au loin par lettre, sans porter leur argent' : ''}`]);
  if (t.nearWood >= 0 && t.bare > 0.12) rows.push(['Ses forêts', `${t.nearWood < 0.15 ? 'Il n’en reste presque rien, et chaque fagot vient de très loin' : t.nearWood < 0.4 ? 'Elles ont reculé : une journée pour rapporter un fagot' : 'On commence à voir des souches tout autour'}${t.bare > 0.45 ? '. Les pentes nues perdent leur terre, et la rivière monte plus vite' : ''}`]);
  if (t.planting > 0.05) rows.push(['Elle replante', t.planting > 0.5 ? 'À l’automne et au printemps, des gens partent chaque jour planter de jeunes arbres, et des haies les gardent des chèvres' : 'Quelques-uns plantent des saules et des peupliers là où il ne restait que des souches']);
  if (t.tiles >= 0.1) rows.push(['Ses toits', t.tiles > 0.85 ? 'De tuiles presque partout : le feu n’y saute plus d’une maison à l’autre' : t.tiles > 0.45 ? 'Une bonne moitié de tuiles, le reste de paille' : 'De paille pour la plupart, et les premières tuiles']);
  if (t.site && t.site !== 'monument' && t.site !== 'château' && t.site !== 'ouvrage' && t.site !== 'faubourg' && t.site !== 'mieux' && t.site !== 'atelier') rows.push(['Chantier', `${SITE_TEXT[t.site][1]} à ${pct({ grenier: t.granary, rempart: t.wall, port: t.sea.port, temple: t.hall, palais: t.hall, moulin: t.mill.built, canal: t.water.canal, égouts: t.water.drains, aqueduc: t.water.aqueduct, faubourg: 0, mieux: 0, atelier: 0 }[t.site])}`]);
  const be = t.better;
  const sh = t.shops, able = SHOPS.filter((s) => sh.built[s] >= 1);
  if (able.length) rows.push(['Ses ateliers', cap(listFr(able.map((s) => SHOP[s].a)))]);
  if (sh.lacks.length) rows.push(['Pour produire, il lui faut', cap(listFr(sh.lacks.map((s) => `${SHOP[s].a}${sh.built[s] > 0.02 ? ` (${sh.now === s ? 'en chantier' : 'à rebâtir'}, ${pct(sh.built[s])})` : ''}`))) + `. En attendant : ${listFr(sh.lacks.map((s) => SHOP[s].without))}`]);
  if (be.now && be.now !== 'maisons') rows.push(['Elle refait', `${BETTER_TEXT[be.now][1]} à ${pct(be.done)}`]);
  if (be.storeys || (be.solid && (t.city || be.now === 'maisons'))) {
    const [tall, rich] = TALL_HOMES[t.culture.tradition], n = Math.max(1, Math.floor(t.homes + 1e-6) - farmHomes(t));
    const parts = [be.solid < n ? `${be.solid} maison${be.solid > 1 ? 's' : ''} sur ${n} refaite${be.solid > 1 ? 's' : ''} en dur` : 'Toutes ses maisons sont en dur', be.storeys ? `${be.storeys} à étages (${tall})` : '', be.mansions ? `et ${be.mansions} plus belle${be.mansions > 1 ? 's' : ''} que les autres (${rich})` : ''].filter(Boolean);
    rows.push(['Elle s’embellit', `${parts.join(', ')}${be.now === 'maisons' ? '. On y travaille en ce moment' : ''}`]);
  }
  const wa = t.water;
  if (wa.canal >= 0.3)
    rows.push(['Ses canaux', `${wa.canal >= 0.7 ? 'Ils arrosent tous ses champs' : 'À moitié envasés'}${wa.flowing ? '' : '. À sec en ce moment'}${wa.salt > 0.7 ? '. La terre est blanche de sel et ne rend presque plus rien' : wa.salt > 0.3 ? '. Le sel remonte et la récolte baisse' : ''}${wa.resting ? '. On laisse reposer un champ sur deux' : ''}`]);
  if (wa.filth > 0.25 || wa.drains >= 0.7) rows.push(['Ses rues', wa.drains >= 0.7 ? 'Des égouts couverts emportent l’eau sale : la fièvre y vient moins' : wa.filth > 0.55 ? 'Trop de monde et trop d’ordures : la fièvre y revient souvent, et les petits en meurent' : 'L’eau sale stagne entre les maisons, et la fièvre aime cela']);
  const grind = GRIND_TEXT[t.mill.grinding];
  if (grind) rows.push(['Pour moudre', `${grind}${t.mill.built >= 0.7 && !t.mill.turning ? '. Son moulin à eau est arrêté : rivière trop basse, gel ou guerre' : ''}`]);
  if (t.mill.carts) rows.push(['Pour porter', 'Des charrettes tirées par des bœufs : la récolte rentre de plus loin, et le grain voyage mieux']);
  if (t.granary >= 0.5 || t.levy > 0)
    rows.push(['Le grain', `${t.levy > 0 ? `${g.rule === 'chef' ? `Le chef garde ${pct(t.levy)} de chaque récolte pour lui et les métiers` : `La cité met de côté ${pct(t.levy)} de chaque récolte pour ses dépenses`}` : 'Partagé entre tous'}${t.grudge > 0.35 ? ', et la colère monte' : t.grudge > 0.15 ? ', et certains grondent' : ''}`]);
  const m = t.money;
  if (m.coin >= 0) {
    const own = m.coin === id, maker = v.tribes[m.coin];
    const worth = m.purity > 0.99 ? '' : m.purity > 0.7 ? '. On y a mis un peu de cuivre' : '. Il y a plus de cuivre que d’argent dedans, et les marchands s’en méfient';
    rows.push(['Sa monnaie', `${cap(MARKS[m.mark].name)}${own ? ', frappée ici' : `, de ${escapeHtml(maker.city || maker.name)}`}. Elle circule dans ${m.users} village${m.users > 1 ? 's' : ''}${worth}`]);
  } else if (m.weighed) rows.push(['Pour payer', 'De l’argent, pesé à chaque fois sur une balance']);
  if (m.market >= 0.08) rows.push(['Son marché', `${m.market > 0.6 ? 'On vient de loin y acheter et y vendre' : m.market > 0.3 ? 'Animé' : 'Quelques étals devant la porte'}`]);
  rows.push(...wareRows(t, v));
  if (m.hired) rows.push(['Soldats payés', `${m.hired} étranger${m.hired > 1 ? 's' : ''}, ${m.coin >= 0 ? 'payés en pièces' : 'payés en argent'}`]);
  const r = t.realm, nameOf = (id: number) => v.tribes[id]?.name ?? '', short = (id: number) => shortName(v.tribes[id]);
  if (r.bond === 'fief') {
    const tie = r.kin > 0.6 ? 'Il se sent encore de la famille' : r.kin > 0.3 ? 'La parenté s’éloigne' : 'Ce ne sont plus que des cousins éloignés';
    rows.push(['Son seigneur', `${r.lord}, qui tient ce village de la tribu ${nameOf(r.overlord)}${r.lineage > 1 ? `, ${r.lineage}e génération` : ''}. ${tie.replace('Il se sent', 'On se sent')} : ${pct(r.tribute)} du grain, et des guerriers quand on les appelle`]);
  } else if (r.bond === 'alliance') {
    rows.push(['Alliée de', `${short(r.overlord)}, qui l’a vaincue : pas de tribut, mais des soldats pour toutes ses guerres${r.franchise ? '. Ses gens y votent comme les autres' : ''}`]);
  } else if (r.overlord >= 0) {
    const mood = r.strain > 0.6 ? 'Elle est prête à rompre' : r.strain > 0.35 ? 'Elle s’en plaint' : 'Elle lui est fidèle';
    rows.push(['Sa suzeraine', `${short(r.overlord)}, ${r.bond === 'serment' ? 'par serment' : r.bond === 'province' ? `qui la fait gouverner par ${r.governor}` : 'depuis sa défaite'} : ${pct(r.tribute)} de son grain chaque année. ${mood}`]);
  }
  const le = t.learning;
  if (le.school) rows.push(['Son école', `${le.pupils ? `${le.pupils} enfant${le.pupils > 1 ? 's' : ''} y apprennent à écrire`.replace(/^1 enfant y apprennent/, '1 enfant y apprend') : 'Personne n’y apprend en ce moment'}. ${le.readers} habitant${le.readers > 1 ? 's' : ''} sur ${t.population} ${le.readers > 1 ? 'savent' : 'sait'} lire`]);
  if (le.scholars) rows.push([le.scholars > 1 ? 'Ses savants' : 'Un savant', `${le.scholars > 1 ? `Ils sont ${le.scholars} et étudient` : 'Il y en a un, qui étudie'} ${le.study ? ARTS[le.study].about : 'ce qui leur passe par la tête'}`]);
  const learnt = le.arts.filter((x) => x.steps);
  if (learnt.length) rows.push(['Ses livres', `<ul class="laws">${learnt.map((x) => `<li>${cap(ARTS[x.art].about)} : ${ARTS[x.art].steps.slice(0, x.steps).map(([s]) => s).join(', ')}${x.art === 'terre' && le.girth ? ` <span class="sub">(${le.girth.toLocaleString('fr-FR')} jours de marche pour en faire le tour)</span>` : ''}</li>`).join('')}</ul>`]);
  const fe = t.festival;
  if (fe.games) rows.push(['Ses jeux', `<ul class="laws"><li>Tous les quatre ans : ${fe.games.held > 1 ? `${fe.games.held} fois` : 'une seule fois'} jusqu’ici, avec ${fe.games.villages} villages${fe.games.held > 1 ? ' la dernière' : ''}</li>${fe.games.winners.map((w) => `<li>${cap(w.event)} : <button class="person-link" data-person="${w.who}">${w.name}</button> <span class="sub">(${v.tribes[w.tribe].name})</span></li>`).join('')}</ul>`]);
  if (t.songs.length)
    rows.push([
      t.songs.length > 1 ? 'Ce qu’on y chante' : 'Son chant',
      `<ul class="laws">${t.songs
        .map((s) => {
          const tale = s.hostile ? `où ${escapeHtml(s.hero)}, de la tribu ${escapeHtml(s.from)}, est le méchant de l’histoire` : `${escapeHtml(s.hero)}${s.own ? '' : `, de la tribu ${escapeHtml(s.from)}`}, ${escapeHtml(s.deed)}`;
          return `<li>« ${cap(escapeHtml(s.title))} » : ${tale}${s.twist ? `. Aujourd’hui, ${s.twist}` : ''}${s.written ? '. Mis par écrit' : ''}${s.peoples > 1 ? ` <span class="sub">(${s.peoples} peuples le chantent)</span>` : ''}</li>`;
        })
        .join('')}</ul>`,
    ]);
  const pet = t.pets;
  if (pet.dogs || pet.cats || pet.mice > 0.35) {
    const some = [pet.dogs && `${pet.dogs} chien${pet.dogs > 1 ? 's' : ''}`, pet.cats && `${pet.cats} chat${pet.cats > 1 ? 's' : ''}`].filter(Boolean).join(' et ');
    rows.push(['Ses bêtes de compagnie', `${some ? cap(some) : 'Aucune'}${pet.mice > 0.35 ? `${some ? '. ' : ' : '}${some ? 'Les' : 'les'} souris mangent une bonne part du grain` : ''}`]);
  }
  if (fe.wins) rows.push(['Ses champions', `${fe.wins} victoire${fe.wins > 1 ? 's' : ''} aux grands jeux`]);
  const mv = t.moving, folk = (list: [number, number][]) => `${list.slice(0, 4).map(([k, n]) => `${n} de la tribu ${nameOf(k)}`).join(', ')}${list.length > 4 ? '…' : ''}`;
  const many = mv.from.reduce((s, [, n]) => s + n, 0), gone = mv.gone.reduce((s, [, n]) => s + n, 0);
  if (many) rows.push(['Venus vivre ici', `${many} habitant${many > 1 ? 's' : ''} sur ${t.population} : ${folk(mv.from)}${g.rule === 'citoyens' ? '. Ils travaillent et paient, mais n’ont pas de voix' : ''}`]);
  if (mv.closed) rows.push(['Ses portes', 'Fermées aux familles qui cherchent où vivre']);
  if (gone) rows.push(['Partis vivre ailleurs', `${gone} de ses gens : ${mv.gone.slice(0, 4).map(([k, n]) => `${n} chez la tribu ${nameOf(k)}`).join(', ')}`]);
  const q = t.pacts, link = (h: { who: number; name: string }) => `<button class="person-link" data-person="${h.who}">${h.name}</button>`;
  for (const f of q.feuds) rows.push([`Querelle avec la tribu ${nameOf(f.id)}`, f.line]);
  if (r.overlord >= 0 && q.blend > 0.3) rows.push(['Un seul peuple ?', q.blend >= 1 ? `Ses gens et ceux de la tribu ${nameOf(r.overlord)} ne se distinguent plus` : q.blend > 0.65 ? `On s’y marie souvent avec ceux de la tribu ${nameOf(r.overlord)}` : `La langue de la tribu ${nameOf(r.overlord)} y gagne du terrain`]);
  const f = t.factions, person = (h: { id: number; name: string }) => link({ who: h.id, name: h.name });
  if (f.rivalId >= 0) rows.push([f.share >= SPLIT ? 'Deux camps' : 'On murmure', `${person({ id: f.rivalId, name: f.rival })} voudrait gouverner, et ${pct(Math.min(1, f.share))} des gens ${f.share >= SPLIT ? 'sont derrière' : 'l’écoutent déjà'}`]);
  if (f.gone.length) rows.push([f.gone.length > 1 ? 'Ses bannis' : 'Banni', listFr(f.gone.map((h) => `${person(h)}, réfugié dans la tribu ${nameOf(h.at)}`))]);
  if (f.hosts.length) rows.push(['Elle abrite', listFr(f.hosts.map((h) => `${person(h)}, que la tribu ${nameOf(h.from)} a chassé`))]);
  if (q.held.length) rows.push([q.held.length > 1 ? 'Ses otages' : 'Son otage', `${listFr(q.held.map((h) => `${link(h)} (de la tribu ${nameOf(h.from)})`))}, pour garantir la paix`]);
  if (q.given.length) rows.push(['En otage ailleurs', listFr(q.given.map((h) => `${link(h)}, dans la tribu ${nameOf(h.at)}`))]);
  if (q.broken > 0.1) rows.push(['Sa parole', q.broken > 0.5 ? 'Plus personne ne s’y fie : elle a trahi ses alliés' : 'On s’en méfie un peu : elle n’a pas toujours tenu ses promesses']);
  if (r.unions.length) rows.push([r.unions.length > 1 ? 'Ses mariages' : 'Un mariage', listFr(r.unions.map((u) => `${u.names} (avec la tribu ${nameOf(u.id)})`))]);
  if (r.vassals.length) rows.push([r.empire ? `Empire de ${r.empire}` : r.kingdom && g.rule === 'chef' ? 'Son royaume' : 'Ses vassales', `${listFr(r.vassals.map(short))}, qui ${r.vassals.every((k) => ['fief', 'alliance'].includes(v.tribes[k].realm.bond)) ? `lui ${r.vassals.length > 1 ? 'envoient' : 'envoie'} des guerriers` : `lui ${r.vassals.length > 1 ? 'versent' : 'verse'} un tribut`}${r.relays ? '. Des relais portent ses ordres' : ''}`]);
  const dukes = r.vassals.filter((k) => ['duché', 'comté'].includes(v.tribes[k].realm.rank));
  if (dukes.length) rows.push(['Ses grands vassaux', `<ul class="laws">${dukes.map((k) => `<li>${rankTitle(v.tribes[k].realm.rank, short(k))}${v.tribes[k].realm.vassals.length ? ` <span class="sub">(qui tient ${listFr(v.tribes[k].realm.vassals.map(short))})</span>` : ''}</li>`).join('')}</ul>`]);
  if (r.rank === 'royaume') rows.push(['La couronne', r.custom === 'aîné' ? 'Elle passe entière à un seul enfant' : 'Les enfants du roi se la partagent']);
  if (r.league) rows.push(['Sa ligue', `Ligue de ${r.league}, avec ${listFr(v.tribes.filter((o) => o.id !== id && o.population && o.realm.league === r.league).map((o) => o.name))}`]);
  const partners = v.tribes.filter((o) => o.id !== id && o.population && (t.sea.lanes.some(([k, u]) => k === o.id && u >= SEA_LANE) || o.sea.lanes.some(([k, u]) => k === id && u >= SEA_LANE)));
  if (partners.length) rows.push(['Par la mer', `Ses navires et ceux de ${listFr(partners.map((o) => o.name))} vont et viennent`]);
  if (t.piracy.piracy >= PIRATE) rows.push(['Ses pirates', `Prennent les navires qui passent devant chez elle${t.piracy.keeps ? `, et gardent ${t.piracy.keeps > 1 ? `${t.piracy.keeps} marins` : 'un marin'} contre rançon` : ''}`]);
  if (t.piracy.held.length) rows.push(['Aux mains des pirates', `${listFr(t.piracy.held.map((h) => escapeHtml(h.name)))} : ${v.tribes[t.piracy.held[0].by].name} attend une rançon`]);
  else if (t.piracy.preyed > 0.2) rows.push(['Ses marchands', 'Des pirates leur prennent des navires']);
  const spans = v.bridges.filter((b) => b.a === id || b.b === id);
  if (spans.length) {
    const say = (stone: boolean) => {
      const n = spans.filter((b) => b.stone === stone && b.built >= 1 && !b.cut).length;
      return n ? `${n > 1 ? n : 'un'} ${n > 1 ? 'ponts' : 'pont'} ${stone ? 'de pierre' : 'de bois'}` : '';
    };
    const cut = spans.find((b) => b.cut), site = spans.find((b) => b.built < 1 && !b.cut), to = (b: { a: number; b: number }) => nameOf(b.a === id ? b.b : b.a);
    const text = [say(false), say(true), cut ? `celui qui mène à la tribu ${to(cut)} est coupé` : '', site ? `on en bâtit un vers la tribu ${to(site)}, à ${pct(site.built)}` : ''].filter(Boolean).join(', ');
    rows.push([spans.length > 1 ? 'Ses ponts' : 'Son pont', text[0].toUpperCase() + text.slice(1)]);
  }
  if (t.sea.mother >= 0) rows.push(['Sa cité mère', `${short(t.sea.mother)}, d’où ses fondateurs ont apporté le feu`]);
  if (t.sea.colonies.length) rows.push([t.sea.colonies.length > 1 ? 'Ses cités filles' : 'Sa cité fille', listFr(t.sea.colonies.map(short))]);
  // La haute mer (voir society/voyages.ts et exchange.ts).
  const vy = t.voyages, ex = t.exchange, pa = t.patrons, rf = t.reform;
  for (const e of v.voyages.filter((o) => o.tribe === id)) {
    const why = { large: 'Partie voir ce qu’il y a après la dernière île', tour: 'Partie pour rentrer par l’autre côté', commerce: 'Le navire de la compagnie', colonie: 'Des familles qui vont s’installer' }[e.goal];
    const where = e.state === 'escale' ? 'à terre' : e.back ? 'sur le chemin du retour' : 'en mer';
    rows.push(['Son expédition', `${why}. ${escapeHtml(e.name)} la mène, ${e.ships} navire${e.ships > 1 ? 's' : ''}, ${e.crew} ${e.goal === 'colonie' ? 'personnes' : 'marins'} sur ${e.size}, ${where} depuis ${e.days} jours. Il reste ${e.food} jours de vivres`]);
  }
  if (vy.done + vy.lost) rows.push(['Ses découvertes', `${vy.done} expédition${vy.done > 1 ? 's' : ''} rentrée${vy.done > 1 ? 's' : ''}${vy.lost ? `, ${vy.lost} perdue${vy.lost > 1 ? 's' : ''}` : ''}. ${pct(vy.known)} de la planète sont sur sa carte${vy.girdler ? `. ${escapeHtml(vy.girdler)} en a fait le tour` : ''}${vy.lemons ? '. Ses navires embarquent des citrons' : ''}`]);
  if (ex.company) rows.push(['Sa compagnie', `${ex.company.holders} personnes y ont mis leur argent. Une part vaut ${ex.company.share.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} fois son premier prix, après ${ex.company.trips} voyage${ex.company.trips > 1 ? 's' : ''}${ex.company.lost ? ` et ${ex.company.lost} naufrage${ex.company.lost > 1 ? 's' : ''}` : ''}${ex.company.posts.length ? `. Comptoir${ex.company.posts.length > 1 ? 's' : ''} sur ${listFr(ex.company.posts.map((q) => escapeHtml(q.land)))}` : ''}`]);
  if (ex.crops.length) rows.push(['Venus d’un autre monde', cap(listFr(ex.crops))]);
  if (ex.dear > 0.12) rows.push(['Tout est cher', `Trop d’argent, pas plus de pain : les prix ont monté de ${pct(ex.dear)}`]);
  if (ex.dead) rows.push(['Le mal venu de la mer', `${ex.dead} mort${ex.dead > 1 ? 's' : ''}${ex.scourge ? ', et cela continue' : ''}. Personne ici n’avait jamais eu cette maladie`]);
  if (pa.patron) rows.push(['Son mécène', `${escapeHtml(pa.patron)}, de la maison ${escapeHtml(pa.house)}${pa.artists.length ? `, qui paie ${listFr(pa.artists.map((a) => `${escapeHtml(a.name)}${a.master ? '' : ' (apprenti)'}`))}` : ''}`]);
  if (pa.works.length) rows.push([pa.works.length > 1 ? 'Ses œuvres' : 'Son œuvre', `${listFr(pa.works.slice(0, 4).map((o) => `« ${escapeHtml(o.title)} », par ${escapeHtml(o.by)}${o.from !== id ? ` (prise à la tribu ${escapeHtml(v.tribes[o.from].name)})` : ''}`))}${pa.works.length > 4 ? `, et ${pa.works.length - 4} autres` : ''}`]);
  if (pa.play) rows.push(['Au théâtre', `« ${escapeHtml(pa.play)} »`]);
  if (rf.sun) rows.push(['Sa place dans le ciel', rf.sun === 1 ? `Ici, on dit avec ${escapeHtml(rf.sunBy)} que la Terre tourne autour du Soleil` : `Il est interdit de lire ${escapeHtml(rf.sunBy)}, qui dit que la Terre tourne`]);
  if (rf.halves) rows.push(['Une foi coupée en deux', `${escapeHtml(rf.halves[0])}, et ${escapeHtml(rf.halves[1].replace(/^La /, 'la ').replace(/^Le /, 'le '))}${rf.strife ? '. On se bat dans les rues' : rf.edict ? '. Un édit laisse chacun prier comme il veut' : '. On se regarde de travers'}`]);
  const w = wordsLine(t.words, modern(t));
  if (w) rows.push(['Sa langue', w]);
  for (const [k, f] of t.faiths.entries()) {
    const born = v.tribes[f.from], where = f.from === id ? 'née ici' : `née dans la tribu ${escapeHtml(born.name)}`;
    const notes = [`${pct(f.share)} de ses gens`, where, f.users > 1 ? `suivie dans ${f.users} villages` : '', f.creed ? 'celle de ceux qui gouvernent' : '', f.shrine ? 'son sanctuaire est ici' : ''].filter(Boolean);
    rows.push([k ? 'Aussi' : 'Sa religion', `${f.form === 'dieu' ? 'Le dieu' : 'La parole de'} <i>${escapeHtml(f.name)}</i> : ${notes.join(', ')}`]);
  }
  const b = beliefsLine(t.beliefs);
  if (b) rows.push(['Croyances', b]);

  const trendText = trend
    ? trend.delta === 0
      ? 'stable depuis un an'
      : `${trend.delta > 0 ? '+' : '−'}${Math.abs(trend.delta)} en ${trend.years >= 1.6 ? `${Math.round(trend.years)} ans` : trend.years >= 0.95 ? 'un an' : `${Math.round(trend.years * 12)} mois`}`
    : '';
  const trendIcon = trend && trend.delta ? icon(trend.delta > 0 ? 'trending-up' : 'trending-down', 15) : '';

  const neighbours = t.ties
    .map((tie) => {
      const o = v.tribes[tie.id];
      return `<li>
        <button class="tribe-link" data-tribe="${o.id}"><span class="mark" style="background:rgb(${o.color.join(',')})"></span>${shortName(o)}</button>
        <span class="status ${STATUS_TONE[tie.status]}">${tie.status === 'en guerre' ? icon('swords', 15) : tie.status === 'alliée' || tie.status === 'liguée' ? icon('handshake', 15) : ''}${tie.status}</span>
        ${tie.why ? `<p>${tie.why}.</p>` : ''}
      </li>`;
    })
    .join('');

  const next = t.next;
  const ageBlock = t.age
    ? `<div class="age">
        <p><b>${t.age}</b>${next ? ` · vers ${/^[AÂEÉIOU]/.test(next.name) ? 'l’' : /^R[eé]/.test(next.name) ? 'la ' : 'le '}${next.name}` : ''}</p>
        ${next ? `<span class="bar"><i style="width:${Math.round((next.done / next.total) * 100)}%"></i></span><p class="sub">${next.missing.length ? `Il lui manque ${listFr(next.missing)}.` : 'Elle a tout ce qu’il faut.'}</p>` : ''}
        <button class="link-btn" data-lore="arbre">${icon('library', 15)}Ce qu’elle sait, sur l’arbre des savoirs</button>
      </div>`
    : '';

  // Dans une ville moderne, on lit ce qui entre dans la vie, du plus neuf au plus ancien ; les aiguilles en os, elles, sont au musée.
  const lore = modern(t) ? (Object.entries(t.modern.known) as [TechId, number][]).sort((a, b2) => TECHS[b2[0]].era - TECHS[a[0]].era || a[1] - b2[1]).slice(0, 14).map(([id, use]) => ({ thing: TECHS[id].name, share: use })) : t.skills.slice().sort((a, b2) => b2.share - a.share);
  const skills = lore
    .map((s) => `<li title="${modern(t) ? `Entré dans la vie de ${pct(s.share)} de ses gens` : `${pct(s.share)} de ses gens savent le faire`}"><span>${cap(s.thing)}</span><span class="bar ${s.share < 0.15 ? 'bad' : ''}"><i style="width:${Math.max(4, Math.round(s.share * 100))}%"></i></span><span class="val">${pct(s.share)}</span></li>`)
    .join('');

  // Chaque ligne va dans son onglet : on ne lit que ce qu'on est venu chercher.
  const late = modernRows(t, v, world?.width ?? WORLD_WIDTH), figures = figureRow(v.figures, t, v.tribes), known = [...(figures ? [figures] : []), ...geniusRows(t, (tick) => tickToDate(tick).year)], shownRows = modern(t) ? [...known, ...late, ...rows.filter(([k]) => !BYGONE.test(k))] : [...known, ...rows, ...late];
  const list = (tab: Tab) => {
    const own = shownRows.filter(([k]) => tabOf(k) === tab);
    return own.length ? `<dl class="facts">${own.map(([k, val]) => `<dt>${elide(k)}</dt><dd>${elide(val)}</dd>`).join('')}</dl>` : '';
  };
  const chief = v.id.indexOf(v.leaders[id]);
  const food = Math.floor(t.stock.foodDays + t.stock.grainDays);
  const vital = (sign: string, value: string, label: string, tone = '') => `<li class="${tone}">${icon(sign, 18)}<b>${value}</b><span>${label}</span></li>`;
  const vitals = members.length
    ? `<ul class="vitals">
        ${vital('wheat', food > 400 ? '1 an +' : food > 60 ? `${Math.round(food / 30)} mois` : `${food} j`, 'de réserves', food < 4 && hunger > 0.6 ? 'bad' : '')}
        ${vital('heart-pulse', pct(health), 'santé', health < 0.5 ? 'bad' : '')}
        ${vital('house', t.homes >= 1 ? String(Math.floor(t.homes + 1e-6)) : 'aucun', t.homes >= 2 ? 'toits' : 'toit', t.homes >= 1 && roofless(t) > t.population / 2 ? 'bad' : '')}
        ${vital('users', t.capacity > 0 ? pct(t.population / t.capacity) : '–', 'du pays rempli', t.population > t.capacity ? 'bad' : '')}
      </ul>`
    : '';
  const tabs: Record<Tab, string> = {
    apercu: `
      ${trials.length ? `<ul class="trials">${trials.join('')}</ul>` : ''}
      ${vitals}
      ${veinStrip(t)}
      ${chief >= 0 ? `<div class="chief"><button class="person-link face-btn" data-person="${v.leaders[id]}" aria-label="La fiche de ${v.names[chief]}">${portrait({ id: v.id[chief], tribe: id, color: t.color, male: v.sex[chief] === 1, age: v.age[chief], leader: true, era: eraOf(t) }, 52)}</button><p><button class="person-link" data-person="${v.leaders[id]}"><b>${v.names[chief]}</b></button><span>${cap(titleOf(t, v.sex[chief] === 1))}, ${Math.floor(v.age[chief])} ans</span></p></div>` : ''}
      ${ageBlock}
      ${list('apercu')}
      ${members.length ? `<h3>En ce moment</h3><ul class="doing-now">${doingNow(v, members, modern(t), t.modern.classes)}</ul>` : ''}`,
    village: `${t.modern.open ? `<button class="link-btn" data-lore="economie">${icon('factory', 15)}Toute son économie, ses ateliers, ses métiers</button>` : ''}${veinBlock(t, v)}${stockBlock(t, world)}${list('village') ? '<h3>Sa terre et ses murs</h3>' : ''}${list('village')}`,
    gens: `${
      members.length
        ? `<p class="people-mix">${icon('users', 15)}<span>${adults} adulte${adults > 1 ? 's' : ''}, ${kids} enfant${kids > 1 ? 's' : ''}, ${elders} ancien${elders > 1 ? 's' : ''} · ${men} homme${men > 1 ? 's' : ''} et ${womenAll} femme${womenAll > 1 ? 's' : ''}</span></p>
      <ul class="res meters">
        ${gauge('Santé', health, health < 0.5 ? 'bad' : 'good', 'Santé moyenne de ses gens')}
        ${gauge('Faim', hunger, hunger > 0.6 ? 'bad' : '', 'Faim moyenne : plus c’est haut, plus ils ont faim')}
        ${gauge('Soif', thirst, thirst > 0.6 ? 'bad' : '', 'Soif moyenne')}
        ${cold > 0.1 ? gauge('Froid', cold, cold > 0.5 ? 'bad' : '', 'Froid moyen') : ''}
      </ul>`
        : ''
    }${list('gens')}${skills ? `<h3>${modern(t) ? 'Ce qui entre dans la vie' : 'Ce qu’elle sait faire'}</h3><ul class="skills">${skills}</ul>` : ''}`,
    monde: `${rivalBlock(v, t)}${postBlock(v, t)}<h3>Ses voisines</h3>
    ${neighbours ? `<ul class="ties">${neighbours}</ul>` : `<p class="sub">Elle n'a encore rencontré personne.</p>`}${list('monde')}`,
    histoire: `${
      saga.ai
        ? `<h3>Le conteur raconte</h3>${
            saga.text
              ? `<div class="saga">${saga.text.split(/\n+/).map((l) => `<p>${escapeHtml(l)}</p>`).join('')}</div>`
              : saga.loading
                ? `<p class="sub">Le conteur rassemble ses souvenirs…</p>`
                : `${saga.error ? `<p class="sub">${escapeHtml(saga.error)}</p>` : ''}<button class="saga-btn link-btn" data-saga="${id}">${icon('book-open', 14)}Écouter son histoire</button>`
          }`
        : ''
    }${history.length ? `<ol class="story">${history.map((e) => `<li><time>${dateLabel(e.tick)}</time>${escapeHtml(e.text)}</li>`).join('')}</ol>` : '<p class="sub">Rien de marquant pour l’instant.</p>'}`,
  };
  // (Ce qui est écrit dans l'histoire l'a été avec les mots de son temps : on n'y touche pas.)
  const nations = nationsOf(v.tribes);
  for (const k of ['apercu', 'village', 'gens', 'monde'] as const) tabs[k] = nationWords(tabs[k], nations);
  const shown = t.population ? tab : 'histoire';
  el.innerHTML = `
    <button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2><span class="mark" style="background:rgb(${t.color.join(',')})"></span>${elide(t.city || `Tribu ${t.name}`)}</h2>
    <p class="sub">${t.population ? `${t.population} personne${t.population > 1 ? 's' : ''}${trendText ? ` <span class="trend ${trend && trend.delta < 0 ? 'down' : ''}">${trendIcon}${trendText}</span>` : ''}${modern(t) ? (t.realm.empire ? ' · un empire' : '') : t.realm.empire ? ' · un empire' : t.realm.kingdom ? (r.rank === 'royaume' ? ' · un royaume de seigneurs' : g.rule === 'chef' ? ' · un royaume' : ' · une république') : t.realm.bond === 'province' ? ' · une province' : r.rank && r.rank !== 'royaume' ? ` · ${r.rank === 'seigneurie' ? 'une' : 'un'} ${r.rank}` : ''}${t.sea.power ? ' · puissance de la mer' : ''}${t.city ? elide(` · ${rungOf(t.stature).name.replace(/^une? /, '')}${modern(t) ? `, autrefois la tribu ${t.name}` : ` de la tribu ${t.name}`}`) : t.village ? ` · ${rungOf(Math.max(1, t.stature)).name}` : ''}` : t.into >= 0 ? `N’est plus un peuple à part : ses gens vivent à ${elide(escapeHtml(v.tribes[t.into].city || v.tribes[t.into].name))}` : 'Disparue'}</p>
    ${
      t.population
        ? `<div class="acts">
        <button class="act" data-act="camp" title="Centrer la carte sur ${t.city ? 'la ville' : 'son camp'}">${icon('locate', 16)}${t.city ? 'La ville' : t.village ? 'Le village' : 'Le camp'}</button>
        <button class="act" data-act="land" title="Voir toutes ses terres">${icon('scan', 16)}Ses terres</button>
        ${v.leaders[id] >= 0 ? `<button class="act" data-act="chief" aria-pressed="${followingChief}" title="La caméra suit la personne qui la mène">${icon('eye', 16)}${followingChief ? 'Suivi' : 'Suivre'}</button>` : ''}
        <button class="act" data-act="spy" aria-pressed="${spied}" title="La lunette, dans le coin, montre cette ville pendant que l’on regarde ailleurs">${icon('telescope', 16)}${spied ? 'À l’œil' : 'Garder à l’œil'}</button>
        <button class="act" data-act="mine" aria-pressed="${!!mine}" title="${mine ? 'Ses ambitions, et ce que l’on peut lui souffler' : 'Espérer pour lui : une ambition, et des idées à souffler à qui le mène'}">${icon('flag', 16)}${mine ? `Mon peuple${typeof mine === 'string' ? ` : ${mine}` : ''}` : 'Choisir ce peuple'}</button>
      </div>
      <div class="tabs" role="tablist">${TABS.map((x) => `<button role="tab" data-tab="${x.id}" aria-selected="${x.id === shown}">${icon(x.icon, 17)}<span>${x.label}</span></button>`).join('')}</div>`
        : ''
    }
    <div class="tab-body" role="tabpanel">${tabs[shown]}</div>`;
  el.hidden = false;
}

const COUNT = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six'];
/** « Deux pour les peaux et une mine de cuivre » : les hameaux d'une tribu, ceux de même sorte ensemble. */
function hamletList(hamlets: PeopleView['tribes'][number]['hamlets']): string {
  const kinds = new Map<string, number>();
  for (const h of hamlets) {
    const what = h.ore && (h.need === 'métal' || h.need === 'sel') ? MINE_TEXT[h.ore] : HAMLET_TEXT[h.need];
    kinds.set(what, (kinds.get(what) ?? 0) + 1);
  }
  return cap(listFr([...kinds].map(([what, n]) => (n === 1 ? `${what.startsWith('mine') ? 'une' : 'un'} ${what}` : `${COUNT[n] ?? n} ${what.replace(/^mine/, 'mines')}`))));
}

const NEED_TEXT: Record<Need, string> = { nourriture: 'la nourriture', eau: 'l’eau', toit: 'de quoi bâtir des maisons', vêtements: 'les peaux contre le froid', outils: 'de quoi faire des outils', bois: 'le bois', sel: 'le sel', métal: 'le métal pour ses forges' };
const HAMLET_TEXT: Record<Need, string> = { nourriture: 'pour chasser et cueillir', eau: 'près de l’eau', toit: 'pour couper du bois', vêtements: 'pour les peaux', outils: 'pour la pierre', bois: 'de bûcherons', sel: 'pour le sel', métal: 'pour le métal' };
const MINE_TEXT: Record<Ore, string> = { copper: 'mine de cuivre', tin: 'mine d’étain', iron: 'mine de fer', salt: 'où l’on récolte le sel' };

const days = (n: number) => `${Math.max(1, n)} jour${n > 1 ? 's' : ''}`;

/** Ce que fait une armée, pour la fiche de sa tribu. */
function armyText(a: ArmyView, v: PeopleView): string {
  const target = v.tribes[a.target], where = target.city || `le village de la tribu ${target.name}`;
  const who = `${a.men} des siens${a.mounted ? `, dont ${a.mounted} à cheval` : ''}, menés par ${a.captain}`;
  const by = a.air ? ' par les airs' : a.fleet.length ? ' par la mer' : '';
  const doing = {
    marche: a.aid ? `vont au secours de la tribu ${target.name}${by}` : a.air ? `volent vers ${where}` : `marchent sur ${where}${by}`,
    attente: `campent devant ${where}`,
    siège: `assiègent ${where} depuis ${days(a.days)}`,
    bataille: `se battent devant ${where}`,
    garnison: `défendent ${where}`,
    retour: `rentrent de la guerre contre la tribu ${v.tribes[a.enemy].name}`,
  }[a.state];
  return `${cap(who)}, ${doing}. Il leur reste ${days(a.food)} de vivres.`;
}

/** « a, b et c ». */

/** Ce que veulent dire les signes de la carte et de la barre du haut. */
export function renderLegend(): string {
  const row = (sign: string, text: string) => `<li><span class="sign">${sign}</span><span>${text}</span></li>`;
  const line = (color: string, dash: boolean) =>
    `<svg width="28" height="10" aria-hidden="true"><line x1="2" y1="5" x2="26" y2="5" stroke="${color}" stroke-width="2" stroke-linecap="round" ${dash ? 'stroke-dasharray="5 4"' : ''}/></svg>`;
  const dot = (c: string) => `<svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="rgb(${c})" stroke="rgba(20,17,13,.8)" stroke-width="1.5"/></svg>`;
  const veil = (c: string) => `<span class="veil" style="background:radial-gradient(circle, rgba(${c},.7), rgba(${c},0) 70%)"></span>`;
  return `
    <button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2>Légende</h2>
    <h3>Ce qu'a une tribu</h3>
    <ul class="legend">
      ${row(icon('flame', 16), 'Un feu brûle au camp.')}
      ${row(icon('beef', 16), 'Assez de réserves pour tenir plusieurs jours.')}
      ${row(icon('wheat', 16), 'Un champ semé.')}
      ${row(icon('paw-print', 16), 'Un troupeau.')}
    </ul>
    <h3>Ce qu'elle traverse</h3>
    <ul class="legend warn">
      ${row(icon('swords', 16), 'En guerre.')}
      ${row(icon('flame', 16), 'Un incendie court dans ses rues.')}
      ${row(icon('biohazard', 16), 'Une fièvre court dans le camp.')}
      ${row(icon('thermometer-sun', 16), 'Une grande sécheresse.')}
      ${row(icon('thermometer-snowflake', 16), 'Un hiver terrible.')}
    </ul>
    <h3>Sur la carte</h3>
    <ul class="legend">
      ${row(dot('86,204,242'), 'Un habitant, à la couleur de sa tribu (plus petit : un enfant). Touchez-le pour sa fiche.')}
      ${row(icon('flame', 16), 'Le camp d’une tribu et son feu, son nom écrit au-dessus.')}
      ${row('<span class="terr"></span>', 'Les terres d’une tribu, à sa couleur : là où ses gens chassent et cueillent tous les jours.')}
      ${row(line('rgba(86,204,242,0.8)', true), 'Le pays qu’elle parcourt de temps en temps.')}
      ${row(line('rgb(143,179,106)', false), 'Deux tribus alliées.')}
      ${row(line('rgb(217,105,74)', true), 'Deux tribus en guerre.')}
      ${row(line('rgb(222,178,92)', false), 'Une vassale et sa suzeraine (la flèche va vers celle qui reçoit le tribut).')}
      ${row(icon('crown', 16), 'Une grande flèche entre deux villes : ce que l’on prépare. Une couronne, c’est un seigneur qui ne veut plus obéir ; des épées, une ville qui en veut une autre. Elle est pleine le jour où l’on se bat.')}
      ${row(icon('footprints', 16), 'Une charrette bâchée, ou une voile, et un chemin en pointillé : des familles parties fonder une ville. Le petit drapeau dit où.')}
      ${row(line('rgb(176,146,106)', false), 'Un chemin, ou une route s’il est large.')}
      ${row(line('rgb(150,116,74)', false), 'Sur une rivière, un pont de planches ou une arche de pierre. On le coupe quand une armée arrive.')}
      ${row(icon('paw-print', 16), 'Un chien qui suit les chasseurs, un chat près du grenier.')}
      ${row(icon('wheat', 16), 'Un champ semé près du camp ; plus tard, des maisons : un village.')}
      ${row(icon('house', 16), 'Chaque peuple bâtit à sa façon : maisons rondes, longues maisons, terrasses, pilotis, tentes de feutre ou toits d’herbe. Le pays donne les matériaux, la tribu ses motifs et sa couleur, et une tribu qui se sépare garde la manière de ses parents.')}
      ${row(icon('wheat', 16), 'Dans un village : le grenier sur pilotis, le puits, puis un temple ou la grande maison du chef.')}
      ${row(icon('box', 16), 'Une cité : des maisons plus hautes, un rempart et sa porte, des scribes. Avec l’écriture, elle entre dans l’Antiquité.')}
      ${row(icon('scale', 16), 'Une pierre dressée devant le temple ou la grande maison : ses lois écrites, une ligne de signes par loi.')}
      ${row(icon('coins', 16), 'Devant la porte d’un village : les étals de son marché, plus nombreux quand on y commerce beaucoup. Sur les chemins, les marchands et leurs ânes chargés.')}
      ${row(icon('wheat', 16), 'Au bord d’une rivière : un moulin à eau, dont la roue s’arrête quand l’eau est basse ou gelée. Près du grenier : une meule tournée par un âne. Sur les chemins, des charrettes tirées par des bœufs, une fois la roue inventée.')}
      ${row(line('rgb(74,132,158)', false), 'Autour des champs, les canaux qui partent de la rivière, bruns quand ils sont à sec. Une terre trop arrosée blanchit de sel. Sur des arches de pierre : un aqueduc, d’une source à la cité.')}
      ${row(icon('shield', 16), 'À l’écart d’un village : le château de son seigneur. D’abord une butte et une tour de bois, puis des murs qui durent, à la façon du pays : donjon de pierre, brique, tours de terre, coupoles, toits relevés. Si le village tombe, le seigneur peut encore y tenir.')}
      ${row(icon('swords', 16), 'Un cavalier casqué, sur un cheval couvert d’une housse aux couleurs de sa tribu : un chevalier. Il s’exerce autour du village, et part en tête à la guerre.')}
      ${row(icon('flag', 16), 'Une cape et un panache à bout blanc, plus tard un plumet, une écharpe ou un béret : la troupe d’un peuple connu pour son talent. Les siens la montrent du doigt, et ceux d’en face aussi.')}
      ${row('<span class="medal r1 tiny"></span>', 'Un médaillon au-dessus de quelqu’un : une grande figure, avec le signe de ce qu’elle fait. Un second filet quand on la connaît partout, du laurier pour une légende. Touchez-le pour lire sa vie.')}
      ${row(icon('landmark', 16), 'Près d’une grande cité : un monument, bâti en plusieurs années. Tombeau, maison d’un dieu, phare, lieu d’assemblée ou gardien, selon ce qui compte pour elle ; sa forme vient du pays : pyramides et sphinx au désert, kourganes dans la steppe, temples de bois au nord… Il reste en ruine quand elle disparaît.')}
      ${row(line('rgb(158,138,84)', false), 'Autour d’une grande ville, une clairière et des souches : on a coupé plus vite que la forêt ne repousse. Elle revient si on la laisse tranquille, et plus vite si l’on replante.')}
      ${row(icon('house', 16), 'Des toits rouges parmi les toits de paille : des tuiles, que l’on apprend à cuire après un grand incendie.')}
      ${row(icon('landmark', 16), 'Un stade, un hippodrome ou un cercle de lutte : là où se tiennent de grands jeux, tous les quatre ans.')}
      ${row(icon('flame', 16), 'Des gens qui tournent autour du feu, le soir : la fête des moissons, une fois le grain rentré.')}
      ${row(icon('users', 16), 'Des gens assis en demi-cercle près du feu, le matin : un conseil, ou l’assemblée des citoyens.')}
      ${row(icon('sailboat', 16), 'Au bord de la mer : le ponton d’un port, ses pirogues, puis ses navires à voile, à la couleur de leur tribu. Une coque basse, avec des rames et des boucliers, est un navire de guerre.')}
      ${row(line('rgb(233,226,208)', true), 'Une route de mer entre deux rivages (vue de loin).')}
      ${row(icon('swords', 16), 'Une armée en marche (le nombre dit combien ils sont) et son chemin en pointillés ; au milieu d’un cercle, le lieu d’une bataille.')}
      ${row(icon('tent', 16), 'Une armée qui campe devant un village pour l’assiéger.')}
      ${row(icon('paw-print', 16), 'Les bêtes gardées en troupeau, ou le gibier sauvage.')}
      ${row('<span class="burn"></span>', 'Un incendie : flammes, fumée, puis la terre noircie qui repousse lentement.')}
      ${row(veil('214,160,80'), 'Une région frappée par la sécheresse (vue de loin).')}
      ${row(veil('190,215,240'), 'Une région prise par le grand froid (vue de loin).')}
  </ul>
    <h3>Les cartes</h3>
    <ul class="legend">
      ${row(icon('mountain', 16), 'Paysage : la planète telle qu’elle est.')}
      ${row(icon('flag', 16), 'Territoires : qui tient quelles terres.')}
      ${row(icon('handshake', 16), 'Diplomatie : guerres, alliances, amitiés et méfiances. Touchez une tribu pour voir le monde à travers elle.')}
      ${row(icon('crown', 16), 'Royaumes : une couleur par royaume, une nuance pour chaque duc ou seigneur et ceux qui lui ont juré.')}
      ${row(icon('amphora', 16), 'Produits : le vin, l’ambre, l’ivoire ou les étoffes, et leur chemin de marché en marché. Une tribu est plus claire quand la vie y est plus douce.')}
      ${row(icon('pickaxe', 16), 'Ressources : où se trouvent le cuivre, l’étain, le fer et le sel. Qui n’en a pas doit en échanger, fonder un hameau de mineurs, ou se battre.')}
      ${row(icon('milestone', 16), 'Âges : plus c’est clair, plus la tribu est avancée.')}
    </ul>
    <h3>Les âges</h3>
    <ol class="ages">
      ${AGE_STEPS.map((a, k) => `<li><b>${a.name}</b><span>${k ? `Il faut ${listFr(a.needs.map(([n]) => n))}.` : 'Le point de départ : on taille la pierre, on cueille, on chasse.'}</span></li>`).join('')}
    </ol>
    <p class="sub">Une tribu peut sauter un âge (cultiver sans avoir connu l'arc) et redescendre si elle perd ses savoirs.</p>
    <h3>Les batailles</h3>
    <p class="sub">En accéléré, une bataille dure moins d’un clin d’œil. Le temps peut ralentir quelques secondes quand il s’en prépare une.</p>
    <h3>Les boutons</h3>
    <ul class="legend">
      ${row(icon('play', 16), 'Lecture, pause et vitesses : de 1 heure par seconde jusqu’à ×20.')}
      ${row(icon('skip-forward', 16), 'Avance vite jusqu’au prochain grand moment, puis s’arrête.')}
      ${row(icon('book-open', 16), 'La chronique : tout ce qui s’est passé, tribu par tribu.')}
      ${row(icon('chart-line', 16), 'L’histoire : la population, les terres et les savoirs de chaque tribu, ensemble ou une par une.')}
      ${row(icon('milestone', 16), 'Sur la courbe, une tribu qui entre dans un nouvel âge.')}
      ${row(icon('globe', 16), 'Une nouvelle planète.')}
      ${row(icon('notebook-pen', 16), 'Le carnet : tout ce qu’il y a à voir naître. Chaque page remplie donne du souffle.')}
      ${row(icon('wind', 16), 'Les pouvoirs : dépenser ce souffle pour agir sur la nature, à un endroit de la carte.')}
      ${row(icon('clapperboard', 16), 'Le cinéma : la caméra raconte toute seule. Toucher l’écran pour en sortir.')}
      ${row(icon('settings', 16), 'Les réglages : la vue à plat ou en relief, son style, sa qualité, le partage.')}
      ${row(icon('cpu', 16), 'L’IA locale (Ollama), pour des chefs qui réfléchissent eux-mêmes.')}
    </ul>
    <p class="sub">Touchez le nom d'une tribu pour ouvrir sa fiche, un habitant pour la sienne, une case pour ce qu'elle contient.</p>`;
}
