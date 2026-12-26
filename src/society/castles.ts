import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { isCaptive, moveTo, Status } from './bondage';
import { isVillage } from './cohesion';
import { atWar, remember } from './diplomacy';
import { around, STONY } from './materials';
import { countryAt, dressOf, ground, type Country, type Monument, type MonumentForm } from './monuments';
import { title, will } from './polity';
import { metalOf } from './ores';
import { honor } from './prestige';
import { vassalsOf } from './realm';
import { Job, countJob } from './trades';
import { bygone, over } from '../modern/state';

/**
 * Châteaux et chevaliers.
 *
 * Un rempart antique protège une cité. Un château protège une famille : c'est ce qui n'existait pas avant.
 *
 * Lois du monde :
 * - quand la terre se donne contre un serment, celui qui la tient craint ses voisins, son roi, et parfois ses propres paysans.
 *   Il fait lever une butte de terre et une tour de bois en quelques semaines ; des années plus tard, s'il a la pierre
 *   ou la terre qu'il faut et de quoi payer, un donjon. Ce sont ses paysans qui portent, et cela ne leur plaît pas ;
 * - derrière ses murs, un seigneur tient tête à bien plus fort que lui. Le village peut être pris sans que le château tombe :
 *   le vainqueur pille et s'en va, il ne règne pas. Et un vassal bien logé obéit moins ;
 * - se battre à cheval en cuirasse demande des années d'exercice, des bêtes et du grain : une terre nourrit un chevalier.
 *   Ses enfants apprennent près de lui, et prennent souvent sa suite ;
 * - un vassal doit quarante jours. Après, il rentre moissonner, sauf si on le paie ;
 * - un chevalier à terre vaut plus cher vivant que mort : on le garde, et l'on écrit aux siens.
 */

const YEAR = 360 * TICKS_PER_DAY;
/** Ce qu'une heure de travail ajoute à la motte, puis au donjon. */
const WOOD_HOUR = 0.0004;
const STONE_HOUR = 0.00003;
/** On ne refait pas un château en pierre avant tant d'années. */
const SETTLED = 4 * YEAR;
/** Service dû par un vassal. */
export const SERVICE_DUE = 40 * TICKS_PER_DAY;
/** Ce que coûte un homme qui reste après ses quarante jours. */
const SCUTAGE = 0.4;
/** Rançon d'un chevalier, en argent, et en grain pour qui n'a pas d'argent. */
const RANSOM = 25;
const RANSOM_GRAIN = 180;
/** Au bout de tant d'années sans argent, on le laisse partir sur sa parole. */
const PAROLE = 5 * YEAR;
/** L'âge où l'enfant d'un chevalier commence à porter ses armes, et celui où il devient chevalier. */
const SQUIRE = 14;
const DUBBED = 20;

/** La première forme, vite levée, puis celle qui dure : chaque pays a la sienne. */
const FIRST: Record<Country, MonumentForm> = { foret: 'motte', froid: 'motte', maquis: 'motte', steppe: 'motte', jungle: 'motte', desert: 'ribat', savane: 'ribat', roche: 'tourguet' };
const LASTING: Record<Country, MonumentForm> = { foret: 'donjon', froid: 'briques', maquis: 'courtines', steppe: 'kochk', jungle: 'tenshu', desert: 'casbah', savane: 'coupoles', roche: 'nidaigle' };

export interface HeldKnight {
  who: number;
  home: number;
  holder: number;
  since: number;
}

export function freshCastles() {
  return {
    /** Son château dans la liste de ce qui est bâti (-1 : aucun), et ce qu'il vaut : 0 rien, 1 du bois, 2 de la pierre. */
    castle: -1,
    keep: 0 as 0 | 1 | 2,
    /** Des remparts bas, épais et en pointe, pour le temps des canons. */
    bastions: false,
    castleAt: -1e9,
    /** La dernière fois qu'on a dit combien ses chevaliers étaient, et si l'on a raconté l'adoubement d'un enfant. */
    knightTold: 0,
  };
}

export const castleOf = (p: People, t: Tribe): Monument | null => (t.castle >= 0 ? (p.monuments[t.castle] ?? null) : null);
/** Ce que vaut son château derrière ses murs, comme un rempart (0..1). */
export const keepWorth = (t: Tribe) => (t.keep === 2 ? 1 : t.keep ? 0.45 : 0);
export const knights = (p: People, t: Tribe) => countJob(p, t, Job.Knight);
/** L'enfant d'un chevalier, assez grand pour porter ses armes et le suivre. */
export function squireOf(p: People, i: number): number {
  if (p.age[i] < SQUIRE || p.age[i] >= DUBBED || p.job[i]) return -1;
  for (const k of [p.father[i], p.mother[i]]) if (k >= 0 && p.alive[k] && p.tribe[k] === p.tribe[i] && p.job[k] === Job.Knight) return k;
  return -1;
}
export const bornToIt = (p: People, i: number) => [p.father[i], p.mother[i]].some((k) => k >= 0 && p.job[k] === Job.Knight);

/** Tient-on sa terre d'un serment, ou en reçoit-on ? C'est là que naissent châteaux et chevaliers. */
const lordly = (t: Tribe) => t.rule === 'chef' && t.rank !== '' && isVillage(t);

/** De quoi un seigneur a-t-il peur ? (0 : de rien) */
function fear(p: People, t: Tribe, W: number, tick: number): number {
  let f = t.atWar.length ? 1 : tick - t.attackedAt < 20 * YEAR ? 0.7 : 0;
  // Le roi est loin, et chacun se garde lui-même.
  if (t.overlord >= 0 || t.lords) f = Math.max(f, 0.3);
  // Des vassaux mécontents, un roi que l'on n'aime plus, des paysans en colère.
  for (const v of vassalsOf(p, t)) f = Math.max(f, v.strain);
  f = Math.max(f, t.strain, t.grudge);
  // Et le voisin qui vient de lever le sien.
  for (const o of p.tribes) if (o !== t && o.population > 0 && o.keep && dist(t.campX, t.campY, o.campX, o.campY, W) < 12) f = Math.max(f, 0.4 + 0.2 * o.keep);
  return f;
}

/** Ses chevaliers ont-ils des chevaux ? Loin des prairies, il n'y en a pas : on se bat à pied, en fer, mais avec le même serment. */
export const mounted = (t: Tribe) => t.found.includes('horse') && t.horses >= 3;
/** Combien de chevaliers cette terre peut-elle nourrir et armer ? Un cheval mange autant qu'une famille, mais il fait la guerre à moitié. */
export function knightPlaces(t: Tribe): number {
  if (!lordly(t) || !t.found.includes('iron') || over(t, 'chevaliers')) return 0;
  // Un tisserand avec un mousquet vaut un chevalier : la terre n'en nourrit plus que pour la parade et le commandement.
  const shine = t.found.includes('matchlock') ? 0.35 : 1;
  return Math.floor(shine * (mounted(t) ? Math.max(Math.min(t.horses / 1.5, t.population / (t.keep ? 14 : 24)), t.population / 60) : t.population / (t.keep ? 22 : 40)));
}

/** Le chantier du château attend-il des bras ? */
export const castleWaits = (p: People, t: Tribe): boolean => {
  const m = castleOf(p, t);
  return !!m && !m.ruin && m.built < 1 && t.besieged < 0 && t.grain > 7 * t.population;
};

/** Une heure de travail au château. */
export function raiseCastle(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const m = castleOf(p, t);
  if (!m || m.built >= 1) return;
  const wooden = Object.values(FIRST).includes(m.form);
  m.built = Math.min(1, m.built + (wooden ? WOOD_HOUR : STONE_HOUR));
  t.grain = Math.max(0, t.grain - (wooden ? 0.001 : 0.003));
  if (m.built < 1) return;
  t.site = '';
  m.done = t.castleAt = tick;
  t.keep = wooden ? 1 : 2;
  const chief = leaderOf(p, t);
  if (wooden) {
    if (p.monuments.some((o) => o !== m && o.kind === 'chateau' && o.done > 0)) return void chronicle.add(tick, `${title(p, t)} a maintenant son château, à l’écart des maisons. On en fait le tour en une minute, mais personne n’y entre sans être invité.`, t.id);
    chronicle.add(tick, `${title(p, t)} a son château : ${m.form === 'motte' ? 'une butte de terre, une palissade et une tour de bois tout en haut' : m.form === 'ribat' ? 'quatre murs de terre et une tour à chaque coin' : 'une haute tour de pierres sèches, dont la porte est au premier étage'}. De là-haut, on voit venir de loin, et l’on dort tranquille.`, t.id);
    return;
  }
  if (chief >= 0) honor(p, chief, 0.6, `a achevé ${m.name}`);
  const years = Math.max(1, Math.round((tick - m.began) / YEAR));
  chronicle.add(tick, `Après ${years} an${years > 1 ? 's' : ''} de travaux, ${m.name} est achevé : ${SAID[m.form] ?? 'ses murs ne craignent plus le feu'}. Il faudrait maintenant une année entière pour le prendre.`, t.id);
}

const SAID: Partial<Record<MonumentForm, string>> = {
  donjon: 'un donjon carré, haut comme dix hommes, au milieu de sa cour',
  briques: 'quatre ailes de brique rouge autour d’une cour, sous de grands toits raides',
  courtines: 'deux enceintes l’une dans l’autre et des tours rondes, d’où l’on tire de tous les côtés',
  kochk: 'des murs plissés comme une étoffe, si épais qu’il y fait frais l’été',
  tenshu: 'une tour blanche à quatre toits, posée sur un socle de pierres en pente',
  casbah: 'des tours de terre qui se resserrent vers le ciel, couvertes de dessins',
  coupoles: 'des tours rondes coiffées de coupoles, et une grande salle entre elles',
  nidaigle: 'des murs accrochés au rocher, là où même les chèvres hésitent',
};

/** Une fois par jour, après les rangs (voir crown.ts). */
export function dailyCastles(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  dailyRansoms(p, rng, chronicle, tick, day);
  for (const t of p.tribes) {
    const m = castleOf(p, t);
    // Qui a vu des canons, ou en a, rebâtit ses murs autrement.
    if (!t.bastions && t.city && t.wall >= 0.7 && t.opus < 0 && t.stone >= 30 && t.population >= 120 && (day + t.id * 7) % 30 === 0 && t.found.includes('powder') && p.tribes.some((o) => o !== t && o.population > 0 && o.kit.cannons >= 1) && rng.chance(0.03)) {
      t.bastions = true;
      t.stone -= 30;
      const first = !p.tribes.some((o) => o !== t && o.bastions);
      chronicle.add(tick, `${t.city} abat ses hautes tours, qui ne servaient plus qu’à tomber. À leur place, des murs bas, épais comme une maison et pointus comme une étoile : les boulets s’y enfoncent dans la terre${first ? '. Personne n’avait encore fortifié ainsi' : ''}.`, t.id);
    }
    if (m?.ruin || (m && t.population <= 0)) (t.castle = -1), (t.keep = 0);
    if (t.population <= 0 || (day + t.id * 7) % 30 || bygone(t)) continue;
    dub(p, t, chronicle, tick);
    // Porter la terre d'un autre pendant que son propre champ attend.
    if (t.site === 'château') t.grudge = Math.min(1, t.grudge + 0.005);
    if (!lordly(t) || t.besieged >= 0 || leaderOf(p, t) < 0) continue;
    if (t.castle < 0) begin(p, world, t, rng, chronicle, tick);
    else if (m && t.keep === 1 && m.built >= 1) rebuild(p, world, t, m, rng, chronicle, tick);
  }
}

function begin(p: People, world: World, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.population < 50 || t.grain < 10 * t.population || !(metalOf(t) || t.found.includes('writing'))) return;
  const f = fear(p, t, world.width, tick);
  if (f < 0.25 || !rng.chance(0.12 * f)) return;
  const at = ground(p, world, t);
  if (!at) return;
  const country = countryAt(world, t.campX, t.campY), chief = leaderOf(p, t);
  t.castle = p.monuments.length;
  t.castleAt = tick;
  const place = t.city || t.name;
  p.monuments.push({ kind: 'chateau', form: FIRST[country], tribe: t.id, x: at[0], y: at[1], built: 0, began: tick, done: 0, name: `le château de ${place}`, who: -1, culture: dressOf(FIRST[country], t.culture), wonder: false, closed: false, ruin: false });
  chronicle.add(tick, `${title(p, t)} ne se sent plus en sécurité au milieu des siens. À l’écart du village, ${p.sex[chief] ? 'il' : 'elle'} fait lever une forteresse pour sa famille : chacun doit y donner des journées.`, t.id);
}

function rebuild(p: People, world: World, t: Tribe, m: Monument, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.population < 90 || t.grain < 14 * t.population || tick - t.castleAt < SETTLED || t.atWar.length) return;
  const stony = around(world, t, 'stone') >= STONY;
  // Loin de toute carrière, on bâtit en brique : c'est plus long à décider.
  if (!rng.chance((0.05 + 0.02 * Math.min(4, vassalsOf(p, t).length)) * (stony ? 1 : 0.4))) return;
  m.form = LASTING[countryAt(world, t.campX, t.campY)];
  m.culture = dressOf(m.form, t.culture);
  m.built = 0.12;
  m.began = tick;
  t.castleAt = tick;
  chronicle.add(tick, `Le bois brûle et pourrit. ${title(p, t)} fait venir des ${stony ? 'tailleurs de pierre' : 'briquetiers'} : ${m.name} sera refait pour durer, et le chantier prendra des années.`, t.id);
}

/** Les enfants des chevaliers deviennent chevaliers, si la terre peut encore en nourrir un. */
function dub(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  if (knights(p, t) >= knightPlaces(t)) return;
  const young = (p.members[t.id] ?? []).filter((i) => p.alive[i] && !p.job[i] && !p.serf[i] && p.age[i] >= DUBBED && p.age[i] < 30 && p.army[i] < 0 && i !== t.chief && p.status[i] === Status.Free && p.health[i] > 0.6 && p.caution[i] < 0.7 && bornToIt(p, i));
  if (!young.length) return;
  const i = young.reduce((a, b) => (p.caution[b] < p.caution[a] ? b : a));
  p.job[i] = Job.Knight;
  honor(p, i, 0.2, 'a été adoubé' + (p.sex[i] ? '' : 'e'));
  if (t.knightTold) return;
  t.knightTold = 1;
  const parent = [p.father[i], p.mother[i]].find((k) => k >= 0 && p.job[k] === Job.Knight)!;
  chronicle.add(tick, `${p.names[i]} a servi des années auprès de ${p.names[parent]} : ${mounted(t) ? 'soigné ses chevaux' : 'porté son bouclier'}, poli ses armes, appris à tomber. Ce matin, on lui remet une épée, et ${p.sex[i] ? 'le voilà chevalier' : 'la voilà chevalière'}.`, t.id);
}

/** Une heure d'exercice : le tour du village au galop, lance en main. */
export function rideOut(p: People, i: number, t: Tribe, W: number, tick: number): void {
  // Sans cheval : deux par deux dans un coin du pré, à l'épée de bois.
  if (!mounted(t)) {
    const pair = i >> 1, b = pair * 2.4 + 0.7, side = i % 2 ? 1 : -1, d = 0.02 + 0.006 * Math.sin(tick * 1.7 + pair);
    p.targetX[i] = p.x[i] = (((t.campX + Math.cos(b) * (t.reach + 0.12) + side * d) % W) + W) % W;
    p.targetY[i] = p.y[i] = t.campY + Math.sin(b) * (t.reach + 0.12) * 0.86;
    return;
  }
  const a = i * 2.4 + tick * 0.55, r = t.reach + 0.1;
  p.targetX[i] = p.x[i] = (((t.campX + Math.cos(a) * r) % W) + W) % W;
  p.targetY[i] = p.y[i] = t.campY + Math.sin(a) * r * 0.86;
}

// --- À la guerre ---

/** Le village est pris : le château tient-il encore ? */
export function holdsOut(B: Tribe, ram: boolean, rng: Rng, engine: 0 | 1 | 2 = 0): boolean {
  if (!B.keep) return false;
  return rng.chance(B.keep === 2 ? (engine === 2 ? (B.bastions ? 0.5 : 0.08) : engine ? 0.35 : ram ? 0.6 : 0.85) : engine === 2 ? 0 : engine ? 0.03 : ram ? 0.15 : 0.35);
}

/** Le vainqueur est dans la place : une tour de bois brûle, des murs de pierre changent seulement de maître. */
export function sackCastle(p: People, B: Tribe): string {
  const m = castleOf(p, B);
  if (!m || !B.keep) return '';
  if (B.keep === 2) return '';
  m.ruin = true;
  B.castle = -1;
  B.keep = 0;
  return ` La tour de bois du château brûle toute la nuit.`;
}

/** Un vassal a fait ses quarante jours. Renvoie vrai si quelqu'un paie pour qu'il reste. */
export function paysToStay(L: Tribe, V: Tribe, men: number): boolean {
  const due = SCUTAGE * men;
  if (L.silver < 2 * due) return false;
  L.silver -= due;
  V.silver += due;
  return true;
}

/** Les vaincus à cheval restés à terre : on les relève, on leur ôte leur casque, et l'on demande leur nom. */
export function takeKnights(p: People, losers: number[], winner: Tribe, tick: number): number[] {
  // Il faut être de ce monde-là pour y penser : ailleurs, un vaincu est un captif comme un autre.
  if (!lordly(winner) || !knightPlaces(winner)) return [];
  const taken = losers.filter((i) => p.alive[i] && p.health[i] > 0 && p.health[i] <= 0.3 && p.job[i] === Job.Knight && p.tribe[i] !== winner.id);
  for (const i of taken) p.heldKnights.push({ who: i, home: p.tribe[i], holder: winner.id, since: tick });
  return taken;
}
export const heldForRansom = (p: People, i: number) => p.heldKnights.some((r) => r.who === i);

function dailyRansoms(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  if (!p.heldKnights.length) return;
  p.heldKnights = p.heldKnights.filter((r) => p.alive[r.who] && p.tribe[r.who] === r.holder && isCaptive(p, r.who) && p.tribes[r.home].population > 0);
  for (const r of [...p.heldKnights]) {
    if ((day + r.who) % 30 || p.army[r.who] >= 0) continue;
    const H = p.tribes[r.home], L = p.tribes[r.holder], n = p.names[r.who], he = p.sex[r.who] === 1;
    const months = Math.max(1, Math.round((tick - r.since) / (30 * TICKS_PER_DAY)));
    const long = months < 24 ? `${months} mois` : `${Math.round(months / 12)} ans`;
    const silver = H.silver >= 1.5 * RANSOM, grain = !silver && H.grain - 10 * H.population > RANSOM_GRAIN && !H.atWar.length;
    const parole = !silver && !grain && tick - r.since > PAROLE;
    if (!parole && !((silver || grain) && rng.chance(0.25 + 0.4 * will(p, H).generosity))) continue;
    if (silver) (H.silver -= RANSOM), (L.silver += RANSOM);
    else if (grain) (H.grain -= RANSOM_GRAIN), (L.grain += RANSOM_GRAIN);
    p.heldKnights = p.heldKnights.filter((o) => o !== r);
    moveTo(p, r.who, H);
    p.job[r.who] = Job.Knight;
    if (parole) {
      honor(p, r.who, 0.3, 'a été libre sur parole');
      chronicle.add(tick, `Personne n’a jamais pu payer pour ${n}, ${he ? 'gardé' : 'gardée'} ${long} chez la tribu ${L.name}. On ${he ? 'le' : 'la'} laisse partir contre sa parole de ne plus se battre contre ceux qui l’ont ${he ? 'nourri' : 'nourrie'}.`, H.id);
      if (!atWar(H, L)) remember(H, L, 'parole', 0.2, 'ils ont rendu l’un des nôtres sur parole', tick, 1);
    } else chronicle.add(tick, `La tribu ${H.name} paie la rançon de ${n}, ${he ? 'chevalier pris' : 'chevalière prise'} à la bataille : ${silver ? 'un plein coffre d’argent' : 'des charrettes de grain'}, après ${long} à la table de l’ennemi.`, H.id);
  }
}
