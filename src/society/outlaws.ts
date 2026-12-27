import { awake } from '../borders/state';
import { bygone } from '../modern/state';
import { Action, dist, leaderOf, type People, type Tribe } from '../agents/people';
import { localHour } from '../climate/sun';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { Biome } from '../world/biomes';
import type { World } from '../world/world';
import { isBound } from './bondage';
import { isVillage } from './cohesion';
import { feudal } from './cloister';
import { avgHunger, remember } from './diplomacy';
import { markets } from './money';
import type { MonumentForm } from './monuments';
import { title, will } from './polity';
import { honor } from './prestige';
import { Job, countJob } from './trades';
import { anew } from '../events/news';
import { toldDeath } from '../events/telling';

/**
 * Les hors-la-loi : ceux que la ville a chassés, ou qui l'ont quittée avant.
 *
 * Lois du monde :
 * - une dette, un cerf tué dans la forêt du seigneur, une bagarre qui finit mal : quelqu'un ne se présente pas devant le juge. Plus aucune loi
 *   ne le protège, alors il part là où personne ne vient le chercher, et il y trouve des gens comme lui ;
 * - dans les bois, on vit de gibier et des marchands qui passent. Le commerce en souffre, et les voisins le reprochent à la ville ;
 * - une bande que mène quelqu'un de généreux donne une part aux pauvres. On ne la trouve jamais : personne n'a rien vu. L'autre fait peur ;
 * - on la chasse avec des chevaliers et des gardes, on pend celui qui la mène, ou bien on a besoin de bras pour la guerre et l'on pardonne.
 *   En Angleterre, les Folville et les Coterel ont tué, enlevé et volé pendant des années, puis servi le roi à la guerre.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** Une ville n'a pas une bande tous les ans. */
const REST = 9 * YEAR;
const FAR = 4;

export function freshOutlaws() {
  return {
    /** Ceux qui vivent dans les bois ; le premier les mène. */
    outlaws: [] as number[],
    outlawAt: -1e9,
    /** Leur cachette : une case de la carte, et ce qu'ils y ont bâti dans la liste des ouvrages (-1 : rien). */
    den: -1,
    denWork: -1,
    /** Ils donnent aux pauvres une part de ce qu'ils prennent. */
    kindly: false,
    /** Marchands dévalisés depuis qu'ils sont là. */
    robbed: 0,
  };
}

export const isOutlaw = (t: Tribe, i: number) => t.outlaws.length > 0 && t.outlaws.includes(i);
const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const him = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);

export function dailyOutlaws(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.outlaws.length) {
      const lead = t.outlaws[0];
      t.outlaws = t.outlaws.filter((i) => p.alive[i] && p.tribe[i] === t.id && p.army[i] < 0);
      if (t.population <= 0 || !isVillage(t) || t.outlaws.length < 2) {
        if (t.population > 0 && !p.alive[lead] && t.outlaws.length) chronicle.add(tick, `${p.names[lead]} n’est plus, et la bande de la forêt se défait. Un par un, les autres rentrent à ${nameOf(t).replace(/^la /, 'la ')} et baissent la tête.`, t.id);
        disband(p, t);
      } else t.grain = Math.max(0, t.grain - 0.4 * t.outlaws.length);
    }
    if (t.population <= 0 || !isVillage(t) || (day + t.id * 29) % 30) continue;
    if (t.outlaws.length) month(p, t, rng, chronicle, tick);
    else flee(p, t, world, rng, chronicle, tick);
  }
}

/** La case la plus sauvage des environs, loin de tout village. */
function hideout(p: People, t: Tribe, world: World): number {
  const W = world.width, cx = Math.floor(t.campX), cy = Math.floor(t.campY);
  let best = -1, top = 0;
  for (let dy = -FAR; dy <= FAR; dy++) for (let dx = -FAR; dx <= FAR; dx++) {
    const y = cy + dy, d = Math.hypot(dx, dy);
    if (y < 1 || y >= world.height - 1 || d < 1.8 || d > FAR) continue;
    const j = y * W + ((cx + dx + W) % W), rock = world.biome[j] === Biome.Mountain ? 0.45 : 0, s = world.wood[j] / 255 + rock + 0.04 * d;
    if (world.biome[j] <= Biome.Coast || (world.wood[j] < 60 && !rock)) continue;
    if (s <= top || p.tribes.some((o) => o.population > 0 && (dist(o.campX, o.campY, cx + dx + 0.5, y + 0.5, W) < 1.5 || o.farms.some((f) => f.tile === j) || o.hamlets.some((h) => h.tile === j)))) continue;
    (top = s), (best = j);
  }
  return best;
}

/** Quand ni la faim, ni la solde, ni l'impôt n'expliquent rien : des affaires d'hommes et de femmes, comme partout. */
const CAUSES = [
  'devait de l’argent, puis un coup est parti trop fort',
  'a perdu un procès pour un champ, et la grange du voisin a brûlé',
  'a rogné des pièces, et le changeur l’a vu',
  'était l’enfant cadet d’une bonne maison, sans terre et sans rien à faire',
  'a vengé un frère, le jour du marché, devant tout le monde',
];

/** On part de nuit, à quelques-uns. */
function flee(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!t.found.includes('iron') || t.population < 100 || !(t.city || feudal(p, t)) || t.besieged >= 0 || t.pest || tick - t.outlawAt < REST) return;
  const hunger = avgHunger(p, t), unpaid = t.standing && t.silver < 0.1 * t.population ? 0.06 : 0;
  if (!rng.chance(0.004 + 0.08 * t.grudge + 0.08 * Math.max(0, hunger - 0.35) + (t.chase >= 0 ? 0.006 : 0) + unpaid)) return;
  const able = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 17 && p.age[i] <= 42 && !p.job[i] && i !== t.chief && i !== t.ruler && p.army[i] < 0 && !isBound(p, i) && !p.joust[i] && p.health[i] > 0.6 && p.sick[i] <= 0 && p.pregnantSince[i] < 0);
  const den = able.length < 14 ? -1 : hideout(p, t, world);
  if (den < 0) return;
  const daring = (i: number) => p.drive[i] - p.caution[i] + 0.4 * p.prestige[i];
  const band = able.sort((a, b) => daring(b) - daring(a)).slice(0, Math.min(9, 4 + Math.floor(t.population / 90))), lead = band[0];
  t.outlaws = band;
  t.outlawAt = tick;
  t.robbed = 0;
  t.kindly = p.generosity[lead] > 0.52;
  t.den = den;
  for (const i of band) p.post[i] = -1;
  camp(p, t, world, tick);
  const first = !p.tribes.some((o) => o !== t && o.outlawAt > 0);
  const why = unpaid ? 'n’a pas touché sa solde depuis des mois, et a pris ce qu’on lui devait' : t.chase >= 0 && hunger > 0.3 ? 'a tué un cerf dans la forêt du seigneur' : hunger > 0.4 ? 'a vidé une grange, l’hiver, pour nourrir les siens' : t.grudge > 0.3 ? 'a frappé un collecteur, et le collecteur est mort' : anew(p, 'hors-la-loi', CAUSES);
  chronicle.add(tick, `${p.names[lead]} ${why}. ${him(p, lead, 'Il', 'Elle')} n’attend pas le juge : au matin, ${band.length} personnes manquent à ${nameOf(t)}${first ? '. On crie leurs noms trois fois sur la place, et personne ne répond. Les voilà hors la loi : n’importe qui peut les tuer, s’il ose entrer dans la forêt' : ' et une fumée monte de la forêt'}.`, t.id);
}

/** Quelques abris de branches, ou une grotte et des peaux tendues. */
function camp(p: People, t: Tribe, world: World, tick: number): void {
  const W = world.width, form: MonumentForm = world.biome[t.den] === Biome.Mountain || world.wood[t.den] < 60 ? 'grotte' : 'repaire', x = (t.den % W) + 0.5, y = Math.floor(t.den / W) + 0.5;
  const was = p.monuments[t.denWork], m = { kind: 'repaire' as const, form, tribe: t.id, x, y, built: 1, began: tick, done: tick, name: form === 'grotte' ? 'la grotte des hors-la-loi' : 'la cachette des hors-la-loi', who: -1, culture: t.culture, wonder: false, closed: true, ruin: false };
  // (On garde la même place dans la liste : d'autres chantiers y sont désignés par leur rang.)
  if (was) Object.assign(was, m);
  else (t.denWork = p.monuments.length), p.monuments.push(m);
}

export function disband(p: People, t: Tribe): void {
  t.outlaws = [];
  t.den = -1;
  const m = p.monuments[t.denWork];
  if (m) (m.built = 0), (m.ruin = true);
}

function month(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const lead = t.outlaws[0], n = t.outlaws.length, L = leaderOf(p, t);
  const said = nameOf(t);
  // La guerre a besoin de tout le monde.
  if (t.atWar.length && L >= 0 && rng.chance(0.25)) {
    honor(p, lead, 0.3, 'est revenu des bois pour se battre');
    chronicle.add(tick, `La guerre a besoin de bras. ${title(p, t)} fait crier à la lisière que ceux qui viendront se battre seront pardonnés. ${p.names[lead]} sort des arbres avec ${n - 1} autre${n > 2 ? 's' : ''}, et des arcs qui ont beaucoup servi.`, t.id);
    return disband(p, t);
  }
  // Les marchands passent, et ils n'ont pas le choix du chemin.
  const links = markets(p, t);
  // (Une tour à la lisière : il faut s'y prendre à plusieurs fois, et l'on se fait prendre plus souvent.)
  const post = p.borders.list.find((o) => o.tribe === t.id && o.why === 'route' && awake(o));
  if (links.length && rng.chance(post ? 0.25 : 0.6)) {
    const [o] = links[rng.int(links.length)], take = Math.min(0.05 * o.silver + 0.02 * t.silver, 0.12 * (o.population + t.population));
    o.silver = Math.max(0, o.silver - 0.7 * take);
    t.silver = Math.max(0, t.silver - 0.3 * take);
    t.market *= 0.93;
    t.robbed++;
    remember(o, t, 'brigands', -0.05, 'leurs routes ne sont pas sûres', tick, 0.3);
    if (t.kindly) {
      t.grudge = Math.max(0, t.grudge - 0.04);
      p.prestige[lead] += 0.05;
    } else t.grudge = Math.min(1, t.grudge + 0.015);
    if (t.robbed === 1) {
      honor(p, lead, t.kindly ? 0.6 : 0.2, t.kindly ? 'prend aux riches et donne aux pauvres' : 'mène une bande dans la forêt');
      chronicle.add(tick, t.kindly
        ? `Un marchand de la tribu ${o.name} arrive à ${said} en chemise. Le lendemain, trois familles pauvres trouvent des pièces devant leur porte, et personne n’a rien vu. Les enfants jouent déjà à être ${p.names[lead]}.`
        : `Un marchand de la tribu ${o.name} n’arrive jamais à ${said}. On retrouve sa mule, et la bourse vide pendue à une branche. On ne traverse plus la forêt de ${p.names[lead]} à moins de dix.`, t.id);
    }
  }
  // Quand on a faim ou que l'on en a assez, on les rejoint.
  if (n < 12 && rng.chance(0.15 * (t.grudge + avgHunger(p, t)))) {
    const one = (p.members[t.id] ?? []).find((i) => p.alive[i] && p.age[i] >= 17 && p.age[i] < 40 && !p.job[i] && p.army[i] < 0 && !isBound(p, i) && i !== t.chief && i !== t.ruler && p.caution[i] < 0.35 && !t.outlaws.includes(i) && p.pregnantSince[i] < 0 && !p.joust[i]);
    if (one !== undefined) t.outlaws.push(one), (p.post[one] = -1);
  }
  if (L < 0 || t.besieged >= 0) return;
  const force = countJob(p, t, Job.Knight) + countJob(p, t, Job.Guard) + 0.7 * countJob(p, t, Job.Soldier) + (t.watch ? 2 : 0) + (post ? 5 : 0);
  if (rng.chance(Math.min(0.2, 0.012 * force) * (t.kindly ? 0.45 : 1))) return beat(p, t, lead, rng, chronicle, tick);
  // Vieillir dans la boue, cela lasse.
  if (tick - t.outlawAt > 5 * YEAR && rng.chance(0.04 + 0.08 * will(p, t).generosity)) {
    p.job[lead] = Job.Guard;
    chronicle.add(tick, `${p.names[lead]} en a assez de dormir dans les feuilles, et ${title(p, t).replace(/^./, (c) => c.toLowerCase())} en a assez de payer pour ${him(p, lead, 'le', 'la')} chercher. On s’entend sans témoin : ${him(p, lead, 'il', 'elle')} garde maintenant la route de ${said}, et personne ne la connaît mieux.`, t.id);
    disband(p, t);
  }
}

/** La battue : des chiens, des cors, et une corde. */
function beat(p: People, t: Tribe, lead: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const L = leaderOf(p, t), said = nameOf(t), mercy = p.generosity[L] > 0.6 && rng.chance(0.6), il = him(p, lead, 'il', 'elle');
  if (mercy) {
    chronicle.add(tick, `On prend ${p.names[lead]} au petit jour, avec toute sa bande. ${title(p, t)} ${him(p, lead, 'le', 'la')} regarde longtemps, puis dit que la corde peut attendre : ${il} rendra ce qu’${il} a pris, en travaillant.`, t.id);
    return disband(p, t);
  }
  toldDeath(p, lead, tick);
  const rest = t.outlaws.filter((i) => i !== lead);
  // Un ou deux tombent en se battant.
  for (const i of rest) if (rng.chance(0.2)) p.health[i] = 0.3;
  t.grudge = t.kindly ? Math.min(1, t.grudge + 0.2) : Math.max(0, t.grudge - 0.05);
  honor(p, lead, t.kindly ? 1.5 : 0.1);
  chronicle.add(tick, t.kindly
    ? `Quelqu’un a parlé. ${p.names[lead]} est pend${him(p, lead, 'u', 'ue')} à ${said} un jour de marché, devant une foule qui se tait. Le soir même, on raconte ${him(p, lead, 'qu’il', 'qu’elle')} s’est échappé${him(p, lead, '', 'e')}, et que ce n’était pas ${him(p, lead, 'lui', 'elle')}.`
    : bygone(t) ? `Des barrages sur toutes les routes, une lampe dans les yeux, et trois mots : « C’est fini. » ${p.names[lead]} est pris${him(p, lead, '', 'e')} dans une grange. Au procès, à ${said}, on se bat pour une place assise.`
    : `Des chiens, des cors, et une aube entière à courir sous les arbres : ${p.names[lead]} est pris${him(p, lead, '', 'e')}, jug${him(p, lead, 'é', 'ée')} avant midi et pend${him(p, lead, 'u', 'ue')} au bord de la route. Les marchands de ${said} dorment mieux.`, t.id);
  disband(p, t);
}

/** Une heure dans les bois : le guet au bord du chemin le jour, le feu la nuit. */
export function outlawHour(p: People, i: number, t: Tribe, W: number, tick: number, hours: number): void {
  const k = t.outlaws.indexOf(i), hour = localHour(tick, t.campX, W), day = hour >= 7 && hour < 19, sleeps = hour >= 23 || hour < 6;
  p.hunger[i] = Math.min(p.hunger[i], 0.4);
  p.thirst[i] = Math.min(p.thirst[i], 0.3);
  p.boredom[i] = p.loneliness[i] = 0;
  p.cold[i] = Math.min(p.cold[i], 0.5);
  p.fatigue[i] = sleeps ? Math.max(0, p.fatigue[i] - 0.1 * hours) : 0.3;
  const cx = (t.den % W) + 0.5, cy = Math.floor(t.den / W) + 0.5, scout = day && k % 3 !== 2;
  p.action[i] = sleeps && k ? Action.Sleep : scout ? Action.Hunt : Action.Idle;
  p.reason[i] = sleeps ? (k ? 'dort sous des branches, une arme à portée de main' : 'veille près du feu, l’oreille tendue') : scout ? 'guette la route entre les feuilles, l’arc à la main' : !day && t.kindly ? 'compte ce qui ira aux pauvres' : 'fait cuire un cerf qui n’était pas à lui';
  // Le jour, vers la route ; le soir, en rond autour du feu.
  let ax = t.campX - cx;
  ax -= Math.round(ax / W) * W;
  const ay = t.campY - cy, l = Math.hypot(ax, ay) || 1, a = k * 2.4 + 0.5, r = 0.055 + 0.012 * (k % 3), side = (k % 2 ? 1 : -1) * (0.08 + 0.05 * k);
  const gx = scout ? cx + (ax / l) * 0.42 - (ay / l) * side : cx + Math.cos(a) * r, gy = scout ? cy + (ay / l) * 0.42 + (ax / l) * side : cy + 0.03 + Math.sin(a) * r;
  let dx = gx - p.x[i];
  dx -= Math.round(dx / W) * W;
  const dy = gy - p.y[i], d = Math.hypot(dx, dy), f = Math.min(1, (0.4 * hours) / Math.max(1e-6, d));
  p.x[i] = (((p.x[i] + dx * f) % W) + W) % W;
  p.y[i] += dy * f;
  p.targetX[i] = p.x[i];
  p.targetY[i] = p.y[i];
}

export interface OutlawView {
  /** Combien vivent dans les bois, et qui les mène. */
  band: number;
  lead: string;
  kindly: boolean;
  robbed: number;
}
export const NO_OUTLAWS: OutlawView = { band: 0, lead: '', kindly: false, robbed: 0 };
export const outlawView = (p: People, t: Tribe): OutlawView => (t.outlaws.length ? { band: t.outlaws.length, lead: p.names[t.outlaws[0]], kindly: t.kindly, robbed: t.robbed } : NO_OUTLAWS);
