import { giveBack, robbedOf } from './throne';
import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { learn } from '../mind/learning';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { atWar, avgHunger, remember } from './diplomacy';
import { type Faith, faithName, followers, mainFaith, sameFaith } from './faith';
import type { Monument } from './monuments';
import { title, will } from './polity';
import { honor } from './prestige';
import { roadBetween, vassalsOf } from './realm';
import { Job, countJob } from './trades';
import { beginWork, hasWork, worksOf } from './works';
import { bygone, over } from '../modern/state';
import { troops } from '../events/news';

/**
 * La foi au Moyen Âge : monastères, grands sanctuaires, reliques, paix de Dieu, exclusion, universités.
 *
 * Un dieu antique appartient à sa cité. Ici, une même foi couvre des dizaines de villages que personne ne gouverne ensemble :
 * elle devient un pouvoir à côté de celui des rois, et parfois au-dessus.
 *
 * Lois du monde (aucune religion d'ici n'en copie une de la Terre) :
 * - un seigneur qui vieillit ou qui a du sang sur les mains donne une terre à ceux qui veulent vivre à l'écart. Ils défrichent, recopient,
 *   soignent, et gardent de quoi nourrir les affamés. Un monastère essaime chez les voisins de même foi ;
 * - une ville riche veut le plus haut sanctuaire, et y met une génération. Ceux qui l'ont commencé n'en verront pas la fin ;
 * - on y garde des **reliques**. Elles attirent des pèlerins, donc de l'argent, et un vainqueur pieux les vole ;
 * - à force de voir brûler les récoltes des siens, l'assemblée des prêtres proclame une **paix** : entre gens de même foi,
 *   on ne se bat plus qu'une partie de l'année (synode de Charroux, 989 ; trêve de Dieu, 1027) ;
 * - qui la viole, ou touche au sanctuaire, est **exclu** : personne ne lui doit plus son serment, jusqu'à ce qu'il vienne demander pardon ;
 * - là où il y a une école, une ville libre et des livres, maîtres et élèves fondent leur propre guilde : une **université**.
 */
const YEAR = 360 * TICKS_PER_DAY;
const MONKS = 40;
/** Ce qu'un monastère garde pour les mauvais jours, par habitant. */
const ALMS = 4;
/** Une paix : au moins tant de monastères et de sanctuaires dans la même foi. */
const HOUSES = 3;

export function freshCloister() {
  return {
    /** Du grain donné, gardé par les moines pour ceux qui n'ont rien. */
    alms: 0,
    almsAt: -1e9,
    /** Ce que garde son sanctuaire ('' : rien). */
    relic: '',
    /** La foi l'a exclue depuis ce tick (-1 : non), et par la voix de quelle tribu. */
    outcast: -1,
    outcastBy: -1,
    university: false,
  };
}

/** Un pays de serments, de seigneurs et de chartes. */
export const feudal = (p: People, t: Tribe) => t.rank !== '' || t.chartered || (t.overlord >= 0 && p.tribes[t.overlord].rank !== '');
export const cloisterOf = (p: People, t: Tribe): Monument | undefined => p.monuments.find((m) => m.tribe === t.id && m.kind === 'monastere' && m.built >= 1 && !m.ruin);
export const monkPlaces = (p: People, t: Tribe) => (hasWork(p, t, 'monastere') && !over(t, 'moines') ? Math.max(3, Math.min(12, Math.floor(t.population / MONKS))) : 0);

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const at = (t: Tribe) => (t.city ? `à ${t.city}` : `dans la tribu ${t.name}`);

/** Une heure de moine : marcher sous la galerie, recopier, bêcher. */
export function cloisterHour(p: People, i: number, t: Tribe, W: number, tick: number): void {
  const m = cloisterOf(p, t);
  if (!m) return void (p.job[i] = Job.None);
  // Il y va à pied, sans courir, puis tourne lentement autour du jardin.
  const a = i * 2.4 + tick * 0.12, wrap = (x: number) => x - Math.round(x / W) * W;
  const dx = wrap(m.x + Math.cos(a) * 0.17 - p.x[i]), dy = m.y + 0.04 + Math.sin(a) * 0.12 - p.y[i], d = Math.hypot(dx, dy), k = Math.min(1, 0.35 / (d || 1));
  p.targetX[i] = p.x[i] = (((p.x[i] + dx * k) % W) + W) % W;
  p.targetY[i] = p.y[i] = p.y[i] + dy * k;
  if (i % 2) learn(p, i, 'writing', 0.002);
  else learn(p, i, 'heal', 0.001);
}

/** Un seigneur qui sent venir la mort, ou qui a la guerre sur la conscience, pense à ce qu'il laissera. */
export function dailyCloister(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id * 23) % 30) continue;
    if (!isVillage(t)) {
      t.alms = 0;
      t.relic = '';
      t.university = false;
      continue;
    }
    const f = mainFaith(t);
    alms(p, t, chronicle, tick);
    if (bygone(t)) t.outcast = -1;
    if (t.outcast >= 0) penance(p, t, rng, chronicle, tick);
    if (f < 0 || !feudal(p, t) || t.besieged >= 0 || bygone(t)) continue;
    if (t.opus < 0) (found(p, world, t, p.faiths[f], rng, chronicle, tick) || cathedral(p, world, t, p.faiths[f], rng, chronicle, tick));
    relics(p, t, p.faiths[f], chronicle, tick);
    university(p, t, rng, chronicle, tick);
  }
  for (const f of p.faiths) if ((day + f.id * 31) % 30 === 0) peace(p, f, rng, chronicle, tick);
}

function found(p: People, world: World, t: Tribe, f: Faith, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  if (worksOf(p, t, 'monastere').length || t.population < 70 || t.grain < 10 * t.population || !t.found.includes('writing')) return false;
  const chief = leaderOf(p, t);
  if (chief < 0) return false;
  // Une maison déjà grande envoie quelques-uns des siens chez les voisins de même foi.
  const mother = p.tribes.find((o) => o !== t && o.population > 0 && sameFaith(o, t) && countJob(p, o, Job.Monk) >= 3 && (roadBetween(o, t) > 0.2 || o.overlord === t.id || t.overlord === o.id));
  const old = Math.max(0, p.age[chief] - 40) / 30, blood = t.atWar.length ? 0.4 : 0;
  if (!rng.chance(0.006 * (0.4 + old + blood + will(p, t).generosity) * (mother ? 2.5 : 1) * (f.form === 'parole' ? 1.5 : 1))) return false;
  const first = !p.monuments.some((m) => m.kind === 'monastere');
  const place = t.city || t.name;
  const why = mother
    ? `Quelques-uns de ceux qui vivent à l’écart ${at(mother)} prennent la route avec un sac de graines et trois livres : ${title(p, t).replace(/^./, (c) => c.toLowerCase())} leur donne une terre pour bâtir une maison comme la leur.`
    : `${p.names[chief]} ${blood ? 'compte ses morts et dort mal' : old > 0.3 ? 'sent venir la vieillesse' : 'pense à ce qu’il restera de son nom'}. ${p.sex[chief] ? 'Il' : 'Elle'} donne une terre à ceux qui veulent vivre à l’écart, en silence, pour ${faithName(f)}${first ? '. Ce sera le premier monastère' : ''}.`;
  return !!beginWork(p, world, t, 'monastere', (what) => `${what} de ${place}`, `Le monastère de ${place} est achevé. On s’y lève avant le jour, on y bêche, on y recopie des livres, et l’on n’y ferme jamais la porte à qui a faim.`, chronicle, tick, why);
}

function cathedral(p: People, world: World, t: Tribe, f: Faith, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  if (worksOf(p, t, 'sanctuaire').length || !t.city || t.population < 130 || t.hall < 0.8 || t.grain < 18 * t.population || t.atWar.length || countJob(p, t, Job.Priest) < 2) return false;
  // Une ville riche, ou celle où l'on vient déjà en pèlerinage.
  const drive = (f.shrine === t.id ? 0.03 : 0.01) * (1 + t.market + (t.chartered ? 0.5 : 0)) * (followers(p, f).length >= 3 ? 1.5 : 0.7);
  if (!rng.chance(drive)) return false;
  const rival = p.monuments.find((m) => m.kind === 'sanctuaire' && m.tribe !== t.id && !m.ruin);
  return !!beginWork(p, world, t, 'sanctuaire', () => `le grand sanctuaire de ${t.city}`, '', chronicle, tick,
    `${t.city} veut le plus haut toit du pays pour ${faithName(f)}${rival ? `, plus haut que celui de ${nameOf(p.tribes[rival.tribe])}` : ''}. Tout le monde donne quelque chose : les uns leur argent, les autres leurs bras. Ceux qui posent la première pierre savent qu’ils n’en verront pas la fin.`);
}

/** Le grand sanctuaire est achevé (voir works.ts). */
export function consecrated(p: People, t: Tribe, m: Monument, chronicle: Chronicle, tick: number): void {
  const years = Math.max(1, Math.round((tick - m.began) / YEAR)), f = mainFaith(t);
  if (f >= 0) p.faiths[f].shrine = t.id;
  t.grudge *= 0.5;
  const chief = leaderOf(p, t);
  if (chief >= 0) honor(p, chief, 0.8, `a vu achever ${m.name}`);
  chronicle.add(tick, `Après ${years} an${years > 1 ? 's' : ''}, ${t.city || nameOf(t)} achève ${m.name}. ${GRAND[m.form] ?? ''}${m.wonder ? ' Personne n’avait jamais rien bâti de tel.' : ''}`, t.id);
}
const GRAND: Record<string, string> = {
  nefs: 'Des colonnes de pierre montent se rejoindre dans l’ombre, et le soleil fait des taches de couleur sur le sol.',
  bardeaux: 'Pas un clou de fer : des mâts de sapin entiers, et des toits de bois qui grimpent les uns sur les autres.',
  grandecoupole: 'Sous la coupole, la lumière entre par quarante fenêtres, et l’on ne voit pas ce qui la tient en l’air.',
  colonnades: 'On s’y perd entre des centaines de colonnes, comme dans une palmeraie de pierre.',
  banco: 'Des tours de terre hérissées de bois : à chaque saison des pluies, toute la ville y remettra de la boue fraîche.',
  pagode: 'Cinq toits l’un sur l’autre autour d’un seul mât : quand la terre tremble, la tour danse et ne tombe pas.',
  iwans: 'Sa porte est couverte de carreaux bleus, du sol jusqu’au ciel.',
  monolithe: 'On n’a rien apporté, on a seulement enlevé : il était déjà dans la roche.',
};

/** Ce que l'on montre aux pèlerins. */
function relics(p: People, t: Tribe, f: Faith, chronicle: Chronicle, tick: number): void {
  if (t.relic || !hasWork(p, t, 'sanctuaire')) return;
  t.relic = f.form === 'parole'
    ? [`un doigt de ${f.name}`, `le manteau de ${f.name}`, `une dent de ${f.name}`, `le bâton de ${f.name}`][f.id % 4]
    : [`une pierre tombée du ciel de ${f.name}`, `l’eau d’une source que ${f.name} a ouverte`, `le rameau d’un arbre planté par ${f.name}`, `la pierre où ${f.name} a posé le pied`][f.id % 4];
  chronicle.add(tick, `On montre maintenant aux pèlerins, dans une boîte d’argent, ${t.relic}. Les malades la touchent, et certains repartent en marchant.`, t.id);
}

/** Un vainqueur pieux ne vole pas : il « met à l'abri ». */
export function takeRelic(p: People, B: Tribe, A: Tribe, chronicle: Chronicle, tick: number): void {
  if (!B.relic || mainFaith(A) < 0) return;
  const what = B.relic;
  B.relic = '';
  if (!A.relic) robbedOf(B, A, what);
  remember(B, A, 'relique', -0.6, `ils ont pris ${what}`, tick, 1);
  if (!A.relic) A.relic = what;
  chronicle.add(tick, `Dans le sanctuaire ouvert, les ${troops(A)} de la tribu ${A.name} trouvent ${what}. « Ce n’est pas un vol », jurent-ils en repartant avec, « c’est une mise à l’abri. »`, A.id);
  giveBack(p, A, B);
}

/** On donne aux moines dans les bonnes années ; ils rendent dans les mauvaises. */
function alms(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  if (!cloisterOf(p, t)) return void (t.alms = 0);
  const hungry = avgHunger(p, t);
  if (hungry < 0.3 && t.grain > 12 * t.population && t.alms < ALMS * t.population) {
    const gift = Math.min(0.01 * t.grain, ALMS * t.population - t.alms);
    t.grain -= gift;
    t.alms += gift;
  } else if (hungry > 0.4 && t.grain < 3 * t.population && t.alms > 0) {
    const out = Math.min(t.alms, 1.5 * t.population);
    t.alms -= out;
    t.store += out;
    t.grudge = Math.max(0, t.grudge - 0.03);
    if (tick - t.almsAt < 3 * YEAR) return;
    t.almsAt = tick;
    chronicle.add(tick, `La faim est ${at(t)}. Chaque matin, devant la porte du monastère, les moines remplissent les bols jusqu’à ce que la marmite soit vide.`, t.id);
  }
}

/** Les prêtres se réunissent dans un pré, avec leurs reliques, devant une foule qui en a assez. */
function peace(p: People, f: Faith, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (f.peace) return;
  const all = followers(p, f);
  const houses = all.filter((t) => hasWork(p, t, 'monastere') || hasWork(p, t, 'sanctuaire'));
  if (houses.length < HOUSES) return;
  const fights = all.reduce((s, A) => s + A.atWar.filter((id) => sameFaith(A, p.tribes[id])).length, 0) / 2;
  if (!fights || !rng.chance(0.05 * Math.min(4, fights))) return;
  f.peace = tick;
  const host = houses.reduce((a, b) => (b.population > a.population ? b : a));
  for (const A of all) for (const m of Object.values(A.memory).flat()) if (m.w < 0 && m.key !== 'relique') m.w *= 0.85;
  const priests = `Tous les prêtres ${f.form === 'dieu' ? `de ${f.name}` : `qui suivent la parole de ${f.name}`}`, by = host.city ? `de ${host.city}` : `de la tribu ${host.name}`;
  chronicle.add(tick, bygone(host)
    ? `${priests} arrivent à pied, en charrette, à dos d’âne, dans un champ près ${by}. Une foule immense les y attend et crie « Paix ! » jusqu’à ce que les ministres présents baissent les yeux. Entre gens de même foi, on ne se battra plus qu’au cœur de l’été, et jamais contre ceux qui ne portent pas d’arme. Qui jurera et mentira sera exclu.`
    : `${priests} se retrouvent dans un pré, près ${by}, devant une foule immense qui crie « Paix ! ». Entre gens de même foi, on ne se battra plus ni l’hiver, ni aux semailles, ni pendant les fêtes, et jamais contre un paysan, un marchand ou un moine. Qui jurera et mentira sera exclu.`, host.id);
}

/** Ces deux-là ont juré la même paix ; `day` : il ne reste pour se battre que le cœur de l'été. */
export function holyTruce(p: People, A: Tribe, B: Tribe, day: number, south: boolean): boolean {
  const f = mainFaith(A);
  if (f < 0 || !p.faiths[f].peace || !sameFaith(A, B) || A.outcast >= 0 || B.outcast >= 0) return false;
  const d = (((day + (south ? 180 : 0)) % 360) + 360) % 360;
  return d < 150 || d > 230;
}
/** Se battre entre gens de même foi après la paix coûte cher. */
export const holyFear = (p: People, A: Tribe, B: Tribe) => (A.outcast < 0 && sameFaith(A, B) && p.faiths[mainFaith(A)].peace ? 0.35 : 0);

/** Il a attaqué un frère, ou forcé un sanctuaire : on éteint les lampes et l'on ferme les portes. */
export function banish(p: People, A: Tribe, because: string, chronicle: Chronicle, tick: number, odds: number, rng: Rng): void {
  const f = mainFaith(A);
  if (f < 0 || A.outcast >= 0 || !p.faiths[f].peace || A.rule !== 'chef' || !rng.chance(odds)) return;
  const seat = p.faiths[f].shrine >= 0 && p.faiths[f].shrine !== A.id ? p.tribes[p.faiths[f].shrine] : followers(p, p.faiths[f]).find((t) => t !== A && (hasWork(p, t, 'monastere') || hasWork(p, t, 'sanctuaire')));
  const chief = leaderOf(p, A);
  if (!seat || chief < 0) return;
  A.outcast = tick;
  A.outcastBy = seat.id;
  A.grudge = Math.min(1, A.grudge + 0.15);
  const under = vassalsOf(p, A);
  for (const v of under) v.strain = Math.min(1, v.strain + 0.35);
  for (const t of followers(p, p.faiths[f])) if (t !== A) remember(t, A, 'exclu', -0.25, 'la foi les a exclus', tick, 0.6);
  chronicle.add(tick, `${title(p, A)} ${because}. ${seat.city ? `À ${seat.city}` : `Dans la tribu ${seat.name}`}, les prêtres éteignent les lampes une à une : ${p.sex[chief] ? 'le voilà exclu' : 'la voilà exclue'}. Personne ne doit plus manger à sa table, et ${under.length ? 'ses vassaux ne lui doivent plus leur serment' : 'nul ne lui doit plus rien'}.`, A.id);
}

/** Pieds nus, devant une porte fermée. */
function penance(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const chief = leaderOf(p, t), seat = p.tribes[t.outcastBy];
  const lift = () => ((t.outcast = -1), (t.outcastBy = -1));
  if (!seat || seat.population <= 0 || mainFaith(t) < 0 || t.rule !== 'chef') return void lift();
  if (chief < 0 || tick - t.outcast < YEAR || p.army[chief] >= 0) return;
  // Un prudent plie vite ; un orgueilleux attend que ses vassaux s'en aillent.
  const loss = Math.max(t.grudge, ...vassalsOf(p, t).map((v) => v.strain), 0);
  if (!rng.chance(0.02 + 0.08 * will(p, t).caution + 0.1 * loss)) return;
  lift();
  const gift = 0.3 * t.silver;
  t.silver -= gift;
  seat.silver += gift;
  p.prestige[chief] *= 0.7;
  for (const v of vassalsOf(p, t)) v.strain = Math.max(0, v.strain - 0.25);
  for (const o of p.tribes) if (o.memory[t.id]) o.memory[t.id] = o.memory[t.id].filter((m) => m.key !== 'exclu');
  chronicle.add(tick, `Trois jours durant, ${p.names[chief]} reste pieds nus dans la neige ou la poussière, devant la porte ${seat.city ? `de ${seat.city}` : `du sanctuaire de la tribu ${seat.name}`}, sans couronne et sans manger. Le quatrième, on lui ouvre : ${p.sex[chief] ? 'il est pardonné' : 'elle est pardonnée'}.`, t.id);
}

/** Maîtres et élèves s'entendent, comme les potiers et les tisserands avant eux. */
function university(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.university) {
    if (t.school < 0.3) t.university = false;
    return;
  }
  if (!t.city || !t.chartered || t.school < 0.8 || countJob(p, t, Job.Scholar) < 2 || !(hasWork(p, t, 'sanctuaire') || hasWork(p, t, 'monastere') || t.guilds.length >= 2) || !rng.chance(0.04)) return;
  t.university = true;
  const first = !p.tribes.some((o) => o !== t && o.university);
  chronicle.add(tick, first
    ? `${t.city} a trop d’élèves pour ses maîtres. Ils louent des salles, élisent un recteur et jurent de ne plus obéir qu’à leurs propres règles : c’est la première université. On y vient de loin, on y discute de tout, et l’on y fait beaucoup de bruit la nuit.`
    : `${t.city} a maintenant son université.`, t.id);
}

/** Pour la fiche et l'affichage. */
export interface CloisterView {
  monks: number;
  relic: string;
  outcast: boolean;
  university: boolean;
  /** Entre gens de sa foi, une paix est jurée. */
  peace: boolean;
  /** Tribus dont des pèlerins marchent jusqu'ici. */
  pilgrims: number[];
}
export const NO_CLOISTER: CloisterView = { monks: 0, relic: '', outcast: false, university: false, peace: false, pilgrims: [] };
export function cloisterView(p: People, t: Tribe): CloisterView {
  const f = mainFaith(t);
  if (f < 0) return NO_CLOISTER;
  const F = p.faiths[f];
  return {
    monks: countJob(p, t, Job.Monk), relic: t.relic, outcast: t.outcast >= 0, university: t.university, peace: !!F.peace,
    pilgrims: F.shrine === t.id && hasWork(p, t, 'sanctuaire') ? followers(p, F).filter((o) => o !== t && !atWar(o, t) && roadBetween(o, t) > 0.12).slice(0, 8).map((o) => o.id) : [],
  };
}
